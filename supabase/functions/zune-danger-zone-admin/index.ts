import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://mrnehemiah.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function getKey(name: string, legacyName?: string) {
  const grouped = Deno.env.get(name);
  if (grouped) {
    try {
      const keys = JSON.parse(grouped);
      if (keys.default) return keys.default;
    } catch { /* use legacy fallback */ }
  }
  return legacyName ? Deno.env.get(legacyName) ?? "" : "";
}

function clean(value: unknown, max = 500) {
  return String(value ?? "").trim().slice(0, max);
}

const allowedTypes = ["user", "seller", "driver", "product"] as const;
type EntityType = typeof allowedTypes[number];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed." }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const publishableKey = getKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const secretKey = getKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !publishableKey || !secretKey) {
      return response({ error: "Server configuration is incomplete." }, 500);
    }

    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return response({ error: "Authentication required." }, 401);
    }
    const token = authorization.slice(7);
    const authClient = createClient(supabaseUrl, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const adminClient = createClient(supabaseUrl, secretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: { user: adminUser }, error: authError } = await authClient.auth.getUser(token);
    if (authError || !adminUser?.id || !adminUser.email) {
      return response({ error: "Invalid login session." }, 401);
    }

    const userClient = createClient(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: sessionValid, error: sessionValidityError } = await userClient.rpc("zune_current_session_valid");
    if (sessionValidityError || sessionValid !== true) {
      return response({ error: "Admin session is no longer valid. Sign in again." }, 401);
    }

    const { data: adminProfile, error: adminProfileError } = await adminClient
      .from("profiles")
      .select("role, account_status, removed_at")
      .eq("id", adminUser.id)
      .maybeSingle();
    if (adminProfileError || !adminProfile ||
        adminProfile.role !== "admin" ||
        (adminProfile.account_status && adminProfile.account_status !== "active") ||
        adminProfile.removed_at) {
      return response({ error: "Admin access required." }, 403);
    }

    const body = await req.json();
    const action = clean(body.action, 40);
    const entityType = clean(body.entity_type, 20) as EntityType;

    if (action === "audit_history") {
      const { data: entries, error: auditHistoryError } = await adminClient
        .from("admin_activity_logs")
        .select("id,actor_id,created_at,action,target_type,target_id,reason,result")
        .like("action", "danger_zone.%")
        .order("created_at", { ascending: false })
        .limit(30);
      if (auditHistoryError) {
        console.error("Danger Zone audit history read failed:", auditHistoryError.message);
        return response({ error: "Danger Zone audit history could not be loaded." }, 500);
      }
      return response({ success: true, entries: entries ?? [] });
    }

    if (action === "list_targets") {
      if (!allowedTypes.includes(entityType)) return response({ error: "Invalid entity type." }, 400);
      const search = clean(body.search, 80).replace(/[(),%_*"\\\\]/g, " ").replace(/\s+/g, " ").trim();
      const page = Math.max(0, Math.min(10000, Number.isInteger(body.page) ? body.page : 0));
      const pageSize = Math.max(10, Math.min(100, Number.isInteger(body.page_size) ? body.page_size : 50));
      const from = page * pageSize;
      const to = from + pageSize - 1;
      let query: any;
      if (entityType === "product") {
        query = adminClient.from("products").select("id,title", { count: "exact" }).order("title", { ascending: true });
        if (search) query = query.ilike("title", `%${search}%`);
      } else {
        const expectedRole = entityType === "seller" ? "vendor" : entityType === "driver" ? "driver" : "buyer";
        query = adminClient.from("profiles")
          .select("id,zune_id,full_name,email,phone_number,role,account_status,removed_at,removal_type", { count: "exact" })
          .eq("role", expectedRole).order("full_name", { ascending: true });
        if (search) query = query.or(`full_name.ilike.%${search}%,email.ilike.%${search}%,phone_number.ilike.%${search}%,zune_id.ilike.%${search}%`);
      }
      const { data, error, count } = await query.range(from, to);
      if (error) {
        console.error("Danger Zone entity list failed:", error.message);
        return response({ error: "Orodha haikuweza kupakiwa. Hakikisha ruhusa na muundo wa data." }, 500);
      }
      const targets = (data ?? []).map((row: Record<string, unknown>) => ({
        type: entityType,
        id: row.id,
        name: entityType === "product" ? row.title : row.full_name,
        zune_id: row.zune_id ?? null,
        email: row.email ?? null,
        phone_number: row.phone_number ?? null,
        account_status: row.account_status ?? null,
        removed_at: row.removed_at ?? null,
        removal_type: row.removal_type ?? null,
      }));
      return response({
        success: true, entity_type: entityType, page, page_size: pageSize,
        total_count: count ?? 0, targets, has_more: (count ?? 0) > from + targets.length,
      });
    }

    if (action === "search_targets") {
      const identifierType = clean(body.identifier_type, 20);
      const rawIdentifiers = clean(body.identifier_value, 5000);
      const identifiers = [...new Set(rawIdentifiers.split(/\r?\n/).map((value) => value.trim()).filter(Boolean))];
      if (!allowedTypes.includes(entityType) || !identifiers.length ||
          identifiers.length > 20 || identifiers.some((value) => value.length > 254) ||
          !["auto", "uuid", "zune_id", "email", "phone", "name"].includes(identifierType)) {
        return response({ error: "Weka vitambulisho 1 hadi 20, kimoja kwa kila mstari (kila kimoja hadi herufi 254)." }, 400);
      }
      if (entityType === "product" && !["auto", "uuid", "name"].includes(identifierType)) {
        return response({ error: "Kwa Product tumia UUID au Product name." }, 400);
      }

      const targets: Record<string, unknown>[] = [];
      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const seen = new Set<string>();

      for (const identifierValue of identifiers) {
        if (entityType !== "product") {
          const expectedRole = entityType === "seller" ? "vendor" : entityType === "driver" ? "driver" : "buyer";
          const profileColumns = identifierType === "auto"
            ? (uuidPattern.test(identifierValue) ? ["id", "zune_id", "email", "phone_number", "full_name"] : ["zune_id", "email", "phone_number", "full_name"])
            : identifierType === "uuid" ? ["id"]
            : identifierType === "zune_id" ? ["zune_id"]
            : identifierType === "email" ? ["email"]
            : identifierType === "phone" ? ["phone_number"] : ["full_name"];

          for (const column of profileColumns) {
            const { data, error } = await adminClient.from("profiles")
              .select("id,zune_id,full_name,email,phone_number,role,account_status,removed_at,removal_type")
              .eq(column, identifierValue).eq("role", expectedRole).limit(20);
            if (error) {
              console.error("Danger Zone search failed for column:", column, error.message);
              continue;
            }
            for (const row of data ?? []) {
              const key = String(row.id);
              if (!seen.has(key)) {
                seen.add(key);
                targets.push({ type: entityType, id: row.id, name: row.full_name, zune_id: row.zune_id, email: row.email, phone_number: row.phone_number, account_status: row.account_status ?? null, removed_at: row.removed_at ?? null, removal_type: row.removal_type ?? null });
              }
            }
          }
        } else {
          const productColumns = identifierType === "auto"
            ? (uuidPattern.test(identifierValue) ? ["id", "title"] : ["title"])
            : identifierType === "uuid" ? ["id"] : ["title"];
          for (const column of productColumns) {
            const { data, error } = await adminClient.from("products")
              .select("id,title").eq(column, identifierValue).limit(20);
            if (error) {
              console.error("Danger Zone product search failed:", error.message);
              continue;
            }
            for (const row of data ?? []) {
              const key = String(row.id);
              if (!seen.has(key)) {
                seen.add(key);
                targets.push({ type: "product", id: row.id, name: row.title, zune_id: null, email: null, phone_number: null });
              }
            }
          }
        }
        if (targets.length >= 100) break;
      }

      return response({
        success: true,
        searched_count: identifiers.length,
        matched_count: targets.length,
        targets: targets.slice(0, 100),
        limit_reached: targets.length >= 100,
      });
    }

    const entityId = clean(body.entity_id, 50);
    if (!["delete_preview", "permanently_delete", "soft_delete", "restore_account"].includes(action)) {
      return response({ error: "Unsupported action." }, 400);
    }
    if (!allowedTypes.includes(entityType) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(entityId)) {
      return response({ error: "Invalid target." }, 400);
    }

    let targetName = "";
    let targetProfile: Record<string, any> | null = null;

    if (entityType === "product") {
      const { data, error } = await adminClient.from("products")
        .select("id,title").eq("id", entityId).maybeSingle();
      if (error || !data) return response({ error: "Product not found." }, 404);
      targetName = clean(data.title, 200);
    } else {
      const expectedRole = entityType === "seller" ? "vendor" :
        entityType === "driver" ? "driver" : "buyer";
      const { data, error } = await adminClient.from("profiles")
        .select("*").eq("id", entityId).maybeSingle();
      if (error || !data) return response({ error: "Account not found." }, 404);
      if (data.role !== expectedRole) {
        return response({ error: "Target account type does not match the selected deletion type." }, 409);
      }
      if (data.role === "admin") {
        return response({ error: "Admin accounts are protected from Danger Zone deletion." }, 403);
      }
      targetProfile = data as Record<string, any>;
      targetName = clean(data.full_name, 200);
    }

    if (action === "soft_delete" || action === "restore_account") {
      if (entityType === "product" || !targetProfile) {
        return response({ error: "Soft Delete na Restore zinatumika kwa User, Seller au Driver pekee." }, 400);
      }
      const password = clean(body.password, 200);
      const reason = clean(body.reason, 500);
      const typedConfirmation = clean(body.typed_confirmation, 260);
      const verb = action === "soft_delete" ? "SOFT DELETE" : "RESTORE";
      const expectedConfirmation = verb + " " + entityType.toUpperCase() + " " + targetName;
      if (!password) return response({ error: "Password confirmation is required." }, 400);
      if (reason.length < 10) return response({ error: "Reason must contain at least 10 characters." }, 400);
      if (typedConfirmation !== expectedConfirmation) {
        return response({ error: "Typed confirmation does not match the required phrase." }, 400);
      }
      const { error: passwordError } = await authClient.auth.signInWithPassword({
        email: adminUser.email,
        password,
      });
      if (passwordError) return response({ error: "Password confirmation failed." }, 401);

      if (action === "soft_delete" &&
          (targetProfile.account_status !== "active" || targetProfile.removed_at)) {
        return response({ error: "Ni akaunti active pekee inayoweza kuhamishwa kwenda Soft Deleted." }, 409);
      }
      if (action === "restore_account" &&
          (targetProfile.account_status !== "removed" ||
           targetProfile.removal_type !== "temporary" || !targetProfile.removed_at)) {
        return response({ error: "Restore inaruhusiwa kwa akaunti iliyowekwa Soft Delete na Admin pekee." }, 409);
      }

      let sellerAuthIds: string[] = [];
      if (entityType === "seller") {
        const { data: identities, error: identityError } = await adminClient.rpc(
          "zune_danger_zone_seller_auth_ids",
          { p_owner_id: entityId },
        );
        if (identityError) {
          return response({ error: "Seller portal identities could not be checked. No account status was changed." }, 500);
        }
        sellerAuthIds = (identities ?? [])
          .map((row: Record<string, unknown>) => String(row.auth_user_id ?? ""))
          .filter((id: string) => id && id !== entityId);
      }

      let previousDriverStatus: string | null = null;
      let revokedSessionCount = 0;
      if (entityType === "driver") {
        if (action === "soft_delete") {
          const { data: driverProfile, error: driverProfileError } = await adminClient
            .from("delivery_driver_profiles")
            .select("status")
            .eq("user_id", entityId)
            .maybeSingle();
          if (driverProfileError || !driverProfile) {
            return response({ error: "Driver profile haijapatikana. Hakuna mabadiliko yaliyofanyika." }, 404);
          }
          previousDriverStatus = String(driverProfile.status);
        } else {
          const { data: previousAudit, error: previousAuditError } = await adminClient
            .from("admin_activity_logs")
            .select("details")
            .eq("action", "danger_zone.soft_delete_completed")
            .eq("target_type", "driver")
            .eq("target_id", entityId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          const savedStatus = previousAudit?.details?.previous_driver_status;
          if (previousAuditError || !["pending", "active", "rejected", "suspended"].includes(String(savedStatus))) {
            return response({ error: "Hali ya awali ya Driver haikupatikana kwenye audit. Restore imezuiwa ili isibadilishe idhini ya dereva kimakosa." }, 409);
          }
          previousDriverStatus = String(savedStatus);
        }
      }

      const auditAction = action === "soft_delete"
        ? "danger_zone.soft_delete_requested"
        : "danger_zone.restore_requested";
      const { data: auditRow, error: auditError } = await adminClient
        .from("admin_activity_logs")
        .insert({
          actor_id: adminUser.id,
          action: auditAction,
          target_type: entityType,
          target_id: entityId,
          reason,
          details: {
            target_name: targetName,
            previous_status: targetProfile.account_status,
            previous_removal_type: targetProfile.removal_type ?? null,
            previous_driver_status: previousDriverStatus,
            seller_portal_identity_count: sellerAuthIds.length,
          },
          result: "pending",
        })
        .select("id")
        .single();
      if (auditError || !auditRow) {
        return response({ error: "Audit log could not be created. No account status was changed." }, 500);
      }

      if (action === "soft_delete") {
        const bannedIds: string[] = [];
        for (const authId of [entityId, ...sellerAuthIds]) {
          const { error: banError } = await adminClient.auth.admin.updateUserById(
            authId,
            { ban_duration: "876000h" },
          );
          if (banError) {
            for (const rollbackId of bannedIds) {
              await adminClient.auth.admin.updateUserById(rollbackId, { ban_duration: "none" });
            }
            await adminClient.from("admin_activity_logs")
              .update({ result: "failed", details: { target_name: targetName, stage: "auth_ban", failed_auth_id: authId, error: banError.message } })
              .eq("id", auditRow.id);
            return response({ error: "Auth access (ikiwa ni pamoja na Seller Portal) haikuweza kuzuiwa. Profile status haijabadilishwa." }, 409);
          }
          bannedIds.push(authId);
        }
        for (const authId of bannedIds) {
          const { data: revokedCount, error: revokeError } = await adminClient.rpc(
            "zune_danger_zone_revoke_sessions",
            { p_user_id: authId },
          );
          if (revokeError) {
            const rollbackErrors: string[] = [];
            for (const rollbackId of bannedIds) {
              const { error: unbanError } = await adminClient.auth.admin.updateUserById(rollbackId, { ban_duration: "none" });
              if (unbanError) rollbackErrors.push(rollbackId + ": " + unbanError.message);
            }
            await adminClient.from("admin_activity_logs").update({
              result: "failed",
              details: { target_name: targetName, stage: "session_revoke", error: revokeError.message, auth_unban_rollback_errors: rollbackErrors },
            }).eq("id", auditRow.id);
            return response({ error: "Sessions hazikuweza kufungwa kikamilifu. Hakuna profile status iliyobadilishwa; kagua audit log." }, 409);
          }
          revokedSessionCount += Number(revokedCount ?? 0);
        }

        const { data: updated, error: updateError } = await adminClient.from("profiles")
          .update({
            account_status: "removed",
            removed_at: new Date().toISOString(),
            removal_type: "temporary",
            status_updated_by: adminUser.id,
          })
          .eq("id", entityId)
          .eq("account_status", "active")
          .is("removed_at", null)
          .select("id")
          .maybeSingle();
        if (updateError || !updated) {
          const rollbackErrors: string[] = [];
          for (const authId of bannedIds) {
            const { error: rollbackError } = await adminClient.auth.admin.updateUserById(authId, { ban_duration: "none" });
            if (rollbackError) rollbackErrors.push(authId + ": " + rollbackError.message);
          }
          await adminClient.from("admin_activity_logs")
            .update({ result: "failed", details: { target_name: targetName, stage: "profile_update", error: updateError?.message ?? "No matching active profile", auth_unban_rollback_errors: rollbackErrors } })
            .eq("id", auditRow.id);
          return response({ error: "Soft Delete haikukamilika. Auth rollback imejaribiwa; kagua audit log." }, 409);
        }

        if (entityType === "driver") {
          const { data: driverUpdated, error: driverUpdateError } = await adminClient
            .from("delivery_driver_profiles")
            .update({ status: "suspended", updated_at: new Date().toISOString() })
            .eq("user_id", entityId)
            .select("user_id")
            .maybeSingle();
          if (driverUpdateError || !driverUpdated) {
            await adminClient.from("profiles").update({
              account_status: "active", removed_at: null, removal_type: null, status_updated_by: adminUser.id,
            }).eq("id", entityId).eq("account_status", "removed");
            const rollbackErrors: string[] = [];
            for (const authId of bannedIds) {
              const { error: rollbackError } = await adminClient.auth.admin.updateUserById(authId, { ban_duration: "none" });
              if (rollbackError) rollbackErrors.push(authId + ": " + rollbackError.message);
            }
            await adminClient.from("admin_activity_logs").update({
              result: "failed",
              details: { target_name: targetName, stage: "driver_profile_suspend", error: driverUpdateError?.message ?? "Driver profile not updated", rollback_errors: rollbackErrors },
            }).eq("id", auditRow.id);
            return response({ error: "Driver profile haikuweza kusimamishwa. Auth na profile rollback zimejaribiwa; kagua audit log." }, 409);
          }
        }
      } else {
        const { data: updated, error: updateError } = await adminClient.from("profiles")
          .update({
            account_status: "active",
            removed_at: null,
            removal_type: null,
            suspended_at: null,
            status_updated_by: adminUser.id,
          })
          .eq("id", entityId)
          .eq("account_status", "removed")
          .eq("removal_type", "temporary")
          .select("id")
          .maybeSingle();
        if (updateError || !updated) {
          await adminClient.from("admin_activity_logs")
            .update({ result: "failed", details: { target_name: targetName, stage: "profile_restore", error: updateError?.message ?? "No matching soft-deleted profile" } })
            .eq("id", auditRow.id);
          return response({ error: "Restore haikuweza kubadilisha profile. Hakuna Auth ban iliyoinuliwa." }, 409);
        }

        if (entityType === "driver") {
          const { data: driverRestored, error: driverRestoreError } = await adminClient
            .from("delivery_driver_profiles")
            .update({ status: previousDriverStatus, updated_at: new Date().toISOString() })
            .eq("user_id", entityId)
            .select("user_id")
            .maybeSingle();
          if (driverRestoreError || !driverRestored) {
            await adminClient.from("profiles").update({
              account_status: "removed",
              removed_at: targetProfile.removed_at,
              removal_type: "temporary",
              status_updated_by: adminUser.id,
            }).eq("id", entityId).eq("account_status", "active");
            await adminClient.from("admin_activity_logs").update({
              result: "failed",
              details: { target_name: targetName, stage: "driver_profile_restore", error: driverRestoreError?.message ?? "Driver profile not restored" },
            }).eq("id", auditRow.id);
            return response({ error: "Driver profile haikuweza kurejeshwa. Akaunti imeachwa Soft Deleted." }, 409);
          }
        }

        const unbannedIds: string[] = [];
        let unbanFailure: string | null = null;
        for (const authId of [entityId, ...sellerAuthIds]) {
          const { error: unbanError } = await adminClient.auth.admin.updateUserById(
            authId,
            { ban_duration: "none" },
          );
          if (unbanError) {
            unbanFailure = authId + ": " + unbanError.message;
            break;
          }
          unbannedIds.push(authId);
        }
        if (unbanFailure) {
          for (const rollbackId of unbannedIds) {
            await adminClient.auth.admin.updateUserById(rollbackId, { ban_duration: "876000h" });
          }
          if (entityType === "driver") {
            await adminClient.from("delivery_driver_profiles")
              .update({ status: "suspended", updated_at: new Date().toISOString() })
              .eq("user_id", entityId);
          }
          const { error: rollbackError } = await adminClient.from("profiles")
            .update({
              account_status: "removed",
              removed_at: targetProfile.removed_at,
              removal_type: "temporary",
              status_updated_by: adminUser.id,
            })
            .eq("id", entityId)
            .eq("account_status", "active");
          await adminClient.from("admin_activity_logs")
            .update({ result: "failed", details: { target_name: targetName, stage: "auth_unban", error: unbanFailure, profile_rollback_error: rollbackError?.message ?? null } })
            .eq("id", auditRow.id);
          return response({ error: "Auth access haikuweza kurejeshwa. Profile imejaribiwa kurudishwa Soft Deleted; kagua audit log." }, 409);
        }
      }

      const finalAction = action === "soft_delete"
        ? "danger_zone.soft_delete_completed"
        : "danger_zone.restore_completed";
      const { error: completionAuditError } = await adminClient.from("admin_activity_logs")
        .update({
          action: finalAction,
          result: "success",
          details: { target_name: targetName, entity_type: entityType, account_status: action === "soft_delete" ? "removed" : "active", previous_driver_status: previousDriverStatus, revoked_session_count: action === "soft_delete" ? revokedSessionCount : undefined },
        })
        .eq("id", auditRow.id);
      return response({
        success: true,
        message: action === "soft_delete"
          ? "Akaunti imehamishwa Soft Deleted; sessions zimefungwa na historia pamoja na rekodi za fedha zimehifadhiwa."
          : "Akaunti imerejeshwa na Auth ban imeondolewa.",
        target: { type: entityType, id: entityId, name: targetName },
        audit_id: auditRow.id,
        audit_warning: Boolean(completionAuditError),
      });
    }

    const { data: preflight, error: preflightError } = await adminClient.rpc(
      "zune_danger_delete_preflight",
      { p_entity_type: entityType, p_entity_id: entityId },
    );
    if (preflightError || !preflight) {
      console.error("Danger Zone preflight failed:", preflightError);
      return response({ error: "Unable to verify linked records. No deletion was performed." }, 500);
    }

    if (action === "delete_preview") {
      return response({
        success: true,
        target: { type: entityType, id: entityId, name: targetName },
        can_delete: preflight.can_delete === true,
        blockers: preflight.blockers ?? [],
        protection: "Orders, payments, payouts, financial ledgers and referenced records are never cascaded by this tool.",
      });
    }

    const password = clean(body.password, 200);
    const reason = clean(body.reason, 500);
    const typedConfirmation = clean(body.typed_confirmation, 260);
    const expectedConfirmation = `DELETE ${entityType.toUpperCase()} ${targetName}`;
    if (!password) return response({ error: "Password confirmation is required." }, 400);
    if (reason.length < 10) return response({ error: "Deletion reason must contain at least 10 characters." }, 400);
    if (typedConfirmation !== expectedConfirmation) {
      return response({ error: "Typed confirmation does not match the required phrase." }, 400);
    }

    const { error: passwordError } = await authClient.auth.signInWithPassword({
      email: adminUser.email,
      password,
    });
    if (passwordError) return response({ error: "Password confirmation failed." }, 401);

    const { data: auditRow, error: auditError } = await adminClient
      .from("admin_activity_logs")
      .insert({
        actor_id: adminUser.id,
        action: "danger_zone.permanent_delete_requested",
        target_type: entityType,
        target_id: entityId,
        reason,
        details: { target_name: targetName, blockers: preflight.blockers ?? [] },
        result: preflight.can_delete === true ? "pending" : "blocked",
      })
      .select("id")
      .single();
    if (auditError || !auditRow) {
      return response({ error: "Audit log could not be created. No deletion was performed." }, 500);
    }

    if (preflight.can_delete !== true) {
      await adminClient.from("admin_activity_logs")
        .update({ result: "blocked" }).eq("id", auditRow.id);
      return response({
        error: "Deletion blocked to protect linked business and financial records.",
        blockers: preflight.blockers ?? [],
      }, 409);
    }

    if (entityType === "product") {
      const { error: deleteError } = await adminClient.from("products")
        .delete().eq("id", entityId);
      if (deleteError) {
        const { error: auditUpdateError } = await adminClient.from("admin_activity_logs")
          .update({ result: "failed", details: { target_name: targetName, deletion_stage: "product_delete", error: deleteError.message } })
          .eq("id", auditRow.id);
        console.error("Danger Zone product deletion failed:", deleteError, auditUpdateError);
        return response({ error: "Product deletion failed; related records were not intentionally removed." }, 409);
      }
    } else {
      // auth.users -> profiles is ON DELETE CASCADE in this project.
      // Delete Auth first so any FK blocker leaves the account/profile intact.
      const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(entityId);
      if (authDeleteError) {
        const { error: auditUpdateError } = await adminClient.from("admin_activity_logs")
          .update({
            result: "failed",
            details: {
              target_name: targetName,
              deletion_stage: "auth_delete",
              auth_delete_error: authDeleteError.message,
              blockers: preflight.blockers ?? [],
            },
          })
          .eq("id", auditRow.id);
        console.error("Danger Zone Auth deletion failed:", authDeleteError, auditUpdateError);
        return response({
          error: "Auth deletion was blocked. The account and profile were left unchanged.",
          deletion_stage: "auth_delete",
        }, 409);
      }

      const { data: remainingProfile, error: profileCheckError } = await adminClient
        .from("profiles").select("id").eq("id", entityId).maybeSingle();
      if (profileCheckError || remainingProfile) {
        const { error: auditUpdateError } = await adminClient.from("admin_activity_logs")
          .update({
            result: "failed",
            details: {
              target_name: targetName,
              deletion_stage: "profile_cascade_verification",
              profile_check_error: profileCheckError?.message ?? null,
              profile_remains: Boolean(remainingProfile),
            },
          })
          .eq("id", auditRow.id);
        console.error("Danger Zone profile cascade verification failed:", profileCheckError, auditUpdateError);
        return response({
          error: "Auth identity was deleted, but profile cascade verification failed. Administrator review is required.",
          deletion_stage: "profile_cascade_verification",
          audit_id: auditRow.id,
        }, 500);
      }
    }

    const { error: completionAuditError } = await adminClient.from("admin_activity_logs")
      .update({
        action: "danger_zone.permanent_delete_completed",
        result: "success",
        details: { target_name: targetName, entity_type: entityType },
      })
      .eq("id", auditRow.id);

    if (completionAuditError) {
      console.error("Danger Zone completion audit update failed:", completionAuditError);
      return response({
        success: true,
        message: "Ufutaji umekamilika, lakini audit status haikuweza kusasishwa. Kagua audit log.",
        deleted: { type: entityType, id: entityId, name: targetName },
        audit_id: auditRow.id,
        audit_warning: true,
      }, 200);
    }

    return response({
      success: true,
      message: "Permanent deletion completed.",
      deleted: { type: entityType, id: entityId, name: targetName },
      audit_id: auditRow.id,
    });
  } catch (error) {
    console.error("Danger Zone admin function error:", error);
    return response({ error: "Unexpected server error. No further action was attempted." }, 500);
  }
});
