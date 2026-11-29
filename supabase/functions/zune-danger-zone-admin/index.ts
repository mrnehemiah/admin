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

    const { data: assurance, error: assuranceError } =
      await authClient.auth.mfa.getAuthenticatorAssuranceLevel(token);
    if (assuranceError || assurance?.currentLevel !== "aal2") {
      return response({ error: "MFA_REQUIRED", code: "MFA_REQUIRED" }, 403);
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

    if (action === "list_targets") {
      if (!allowedTypes.includes(entityType)) return response({ error: "Invalid entity type." }, 400);
      const page = Math.max(1, Math.min(10000, Number(body.page) || 1));
      const pageSize = Math.max(10, Math.min(50, Number(body.page_size) || 25));
      const search = clean(body.search, 120).replace(/[^a-zA-Z0-9@.+_\-\s]/g, " ").trim();
      const from = (page - 1) * pageSize;
      let rows: Record<string, unknown>[] = [];
      let total = 0;

      if (entityType === "product") {
        let query = adminClient.from("products").select("id,title", { count: "exact" });
        if (search) query = query.ilike("title", `%${search}%`);
        const { data, count, error } = await query.order("title", { ascending: true }).range(from, from + pageSize - 1);
        if (error) {
          console.error("Danger Zone product list failed:", error.message);
          return response({ error: "Unable to load products list." }, 500);
        }
        total = count ?? 0;
        rows = (data ?? []).map((row) => ({ type: "product", id: row.id, name: row.title, zune_id: null, email: null, phone_number: null }));
      } else {
        const expectedRole = entityType === "seller" ? "vendor" : entityType === "driver" ? "driver" : "buyer";
        let query = adminClient.from("profiles")
          .select("id,zune_id,full_name,email,phone_number,role", { count: "exact" })
          .eq("role", expectedRole);
        if (search) {
          const pattern = `%${search}%`;
          query = query.or(`full_name.ilike.${pattern},zune_id.ilike.${pattern},email.ilike.${pattern},phone_number.ilike.${pattern}`);
        }
        const { data, count, error } = await query.order("full_name", { ascending: true }).range(from, from + pageSize - 1);
        if (error) {
          console.error("Danger Zone account list failed:", error.message);
          return response({ error: "Unable to load selected accounts list." }, 500);
        }
        total = count ?? 0;
        rows = (data ?? []).map((row) => ({ type: entityType, id: row.id, name: row.full_name, zune_id: row.zune_id, email: row.email, phone_number: row.phone_number }));
      }

      return response({
        success: true, entity_type: entityType, page, page_size: pageSize,
        total, total_pages: Math.max(1, Math.ceil(total / pageSize)),
        targets: rows, has_more: from + rows.length < total,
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
              .select("id,zune_id,full_name,email,phone_number,role")
              .eq(column, identifierValue).eq("role", expectedRole).limit(20);
            if (error) {
              console.error("Danger Zone search failed for column:", column, error.message);
              continue;
            }
            for (const row of data ?? []) {
              const key = String(row.id);
              if (!seen.has(key)) {
                seen.add(key);
                targets.push({ type: entityType, id: row.id, name: row.full_name, zune_id: row.zune_id, email: row.email, phone_number: row.phone_number });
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
    if (!["delete_preview", "permanently_delete"].includes(action)) {
      return response({ error: "Unsupported action." }, 400);
    }
    if (!allowedTypes.includes(entityType) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(entityId)) {
      return response({ error: "Invalid target." }, 400);
    }

    let targetName = "";
    let profileSnapshot: Record<string, unknown> | null = null;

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
      targetName = clean(data.full_name, 200);
      profileSnapshot = data as Record<string, unknown>;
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
        await adminClient.from("admin_activity_logs")
          .update({ result: "failed", details: { target_name: targetName, error: deleteError.message } })
          .eq("id", auditRow.id);
        return response({ error: "Product deletion failed; no related records were intentionally removed." }, 409);
      }
    } else {
      const { error: profileDeleteError } = await adminClient.from("profiles")
        .delete().eq("id", entityId);
      if (profileDeleteError) {
        await adminClient.from("admin_activity_logs")
          .update({ result: "failed", details: { target_name: targetName, error: profileDeleteError.message } })
          .eq("id", auditRow.id);
        return response({ error: "Account deletion was blocked by a remaining database relationship." }, 409);
      }

      const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(entityId);
      if (authDeleteError) {
        const { error: restoreError } = await adminClient.from("profiles").insert(profileSnapshot);
        await adminClient.from("admin_activity_logs")
          .update({
            result: "failed",
            details: {
              target_name: targetName,
              auth_delete_error: authDeleteError.message,
              profile_restore_error: restoreError?.message ?? null,
            },
          })
          .eq("id", auditRow.id);
        return response({
          error: restoreError
            ? "Auth deletion failed and profile restoration needs administrator attention."
            : "Auth deletion failed; the profile was restored and the account remains.",
        }, 500);
      }
    }

    await adminClient.from("admin_activity_logs")
      .update({
        action: "danger_zone.permanent_delete_completed",
        result: "success",
        details: { target_name: targetName, entity_type: entityType },
      })
      .eq("id", auditRow.id);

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
