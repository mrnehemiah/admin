import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGIN = "https://mrnehemiah.github.io";
const headers = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
};
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
});
const str = (v: unknown, max: number) => typeof v === "string" ? v.trim().slice(0, max) : "";
const allowedCategories = new Set(["system", "security", "orders", "delivery", "account", "promotion"]);
const allowedAudiences = new Set(["all_linked", "customers", "sellers", "drivers"]);
const safePath = (v: string) => v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") && !/[\r\n]/.test(v);
const encoder = new TextEncoder();
function hex(bytes: Uint8Array) { return [...bytes].map(v => v.toString(16).padStart(2, "0")).join(""); }
async function signature(secret: string, value: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}
function getRequired(name: string) {
  const value = Deno.env.get(name) || "";
  if (!value) throw new Error("Missing server secret: " + name);
  return value;
}
async function ingest(url: string, secret: string, event: Record<string, unknown>) {
  const raw = JSON.stringify(event);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const sig = await signature(secret, timestamp + "." + raw);
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-zune-event-timestamp": timestamp, "x-zune-event-signature": "sha256=" + sig },
    body: raw,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.accepted !== true) throw new Error("Smart Chat ingest rejected event (" + response.status + ")");
  return data;
}
async function inBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>) {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...await Promise.all(items.slice(i, i + size).map(fn)));
  return out;
}
function clients() {
  const adminUrl = getRequired("SUPABASE_URL");
  const adminAnon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
  const adminService = getRequired("SUPABASE_SERVICE_ROLE_KEY");
  if (!adminAnon) throw new Error("Admin Supabase publishable key is not configured server-side.");
  const auth = createClient(adminUrl, adminAnon, { auth: { persistSession: false, autoRefreshToken: false } });
  const db = createClient(adminUrl, adminService, { auth: { persistSession: false, autoRefreshToken: false } });
  return { auth, db };
}
function eventFor(dispatch: Record<string, any>, recipient: Record<string, any>) {
  return {
    source_app: "admin",
    source_event_id: dispatch.id + ":" + recipient.zune_user_id,
    recipient_zune_user_id: recipient.zune_user_id,
    event_type: "admin.broadcast",
    category: dispatch.category === "promotion" ? "promotions" : dispatch.category,
    priority: dispatch.priority === "urgent" ? "important" : dispatch.priority,
    title_sw: dispatch.title, body_sw: dispatch.message,
    title_en: dispatch.title_en || dispatch.title, body_en: dispatch.message_en || dispatch.message,
    action_path: dispatch.action_path || "/smart-chat/home.html",
    occurred_at: new Date().toISOString(),
  };
}
async function sendRecipients(db: any, chat: any, dispatch: Record<string, any>, recipients: Record<string, any>[], ingestUrl: string, eventSecret: string) {
  const results = await inBatches(recipients, 10, async (recipient) => {
    try {
      const result = await ingest(ingestUrl, eventSecret, eventFor(dispatch, recipient));
      return {
        dispatch_id: dispatch.id, zune_user_id: recipient.zune_user_id,
        smart_chat_user_id: recipient.smart_chat_user_id || null,
        status: result.pending_link ? "pending_link" : "accepted",
        notification_id: result.notification_id || null, error_message: null,
        attempts: recipient.attempts || 1, last_attempt_at: new Date().toISOString(),
      };
    } catch {
      return {
        dispatch_id: dispatch.id, zune_user_id: recipient.zune_user_id,
        smart_chat_user_id: recipient.smart_chat_user_id || null,
        status: "failed", notification_id: null, error_message: "Smart Chat ingest failed.",
        attempts: recipient.attempts || 1, last_attempt_at: new Date().toISOString(),
      };
    }
  });
  const { error } = await db.from("admin_smart_chat_dispatch_recipients").upsert(results, { onConflict: "dispatch_id,zune_user_id" });
  if (error) throw error;
  return {
    accepted: results.filter(x => x.status === "accepted").length,
    pending: results.filter(x => x.status === "pending_link").length,
    failed: results.filter(x => x.status === "failed").length,
  };
}
async function refreshDispatch(db: any, dispatchId: string) {
  const { data: rows, error } = await db.from("admin_smart_chat_dispatch_recipients").select("status").eq("dispatch_id", dispatchId);
  if (error) throw error;
  const counts = { accepted: 0, pending: 0, failed: 0 };
  for (const row of rows || []) {
    if (row.status === "accepted") counts.accepted++;
    else if (row.status === "pending_link") counts.pending++;
    else counts.failed++;
  }
  const total = (rows || []).length;
  const status = counts.failed === 0 && counts.pending === 0 ? "accepted" : counts.accepted + counts.pending === 0 ? "failed" : "partial";
  const { error: updateError } = await db.from("admin_smart_chat_dispatches")
    .update({ total_count: total, accepted_count: counts.accepted, failed_count: counts.failed, status, completed_at: new Date().toISOString() })
    .eq("id", dispatchId);
  if (updateError) throw updateError;
  return { ...counts, total, status };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.headers.get("origin") && req.headers.get("origin") !== ORIGIN) return json({ error: "Origin not allowed." }, 403);
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] || "";
    if (!token) return json({ error: "Admin session required." }, 401);
    const { auth, db } = clients();
    const { data: { user }, error: authError } = await auth.auth.getUser(token);
    if (authError || !user?.id) return json({ error: "Invalid or expired Admin session." }, 401);
    const { data: profile, error: profileError } = await db.from("profiles")
      .select("role,account_status,removed_at").eq("id", user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || String(profile.role).toLowerCase() !== "admin" ||
        (profile.account_status && String(profile.account_status).toLowerCase() !== "active") || profile.removed_at) {
      return json({ error: "Admin Mkuu access required." }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const action = str(body.action, 24);
    const required = ["SMART_CHAT_SUPABASE_URL", "SMART_CHAT_SUPABASE_SERVICE_ROLE_KEY", "ZUNE_EVENT_INGEST_SECRET", "SMART_CHAT_EVENT_INGEST_URL"];
    if (action === "status") {
      const missing = required.filter(name => !Deno.env.get(name));
      if (missing.length) return json({ success: false, ready: false, missing });
    }
    const chatUrl = getRequired("SMART_CHAT_SUPABASE_URL");
    const chatService = getRequired("SMART_CHAT_SUPABASE_SERVICE_ROLE_KEY");
    const eventSecret = getRequired("ZUNE_EVENT_INGEST_SECRET");
    const ingestUrl = getRequired("SMART_CHAT_EVENT_INGEST_URL");
    const chat = createClient(chatUrl, chatService, { auth: { persistSession: false, autoRefreshToken: false } });

    if (action === "status") {
      const checks = await Promise.all([
        chat.from("zune_identity_links").select("id").limit(1),
        db.from("admin_smart_chat_dispatches").select("id").limit(1),
        db.from("admin_smart_chat_dispatch_recipients").select("id").limit(1),
        db.from("admin_smart_chat_templates").select("id").limit(1),
      ]);
      if (checks.some(x => x.error)) return json({ success: false, ready: false, missing: [], detail: "Management migrations or Smart Chat identity storage are not fully available." });
      return json({ success: true, ready: true });
    }

    if (action === "overview") {
      const [links, dispatches, notifications, read] = await Promise.all([
        chat.from("zune_identity_links").select("id", { count: "exact", head: true }).is("revoked_at", null),
        db.from("admin_smart_chat_dispatches").select("id", { count: "exact", head: true }),
        chat.from("zune_system_notifications").select("id", { count: "exact", head: true }).eq("source_app", "admin"),
        chat.from("zune_system_notifications").select("id", { count: "exact", head: true }).eq("source_app", "admin").not("read_at", "is", null),
      ]);
      for (const x of [links, dispatches, notifications, read]) if (x.error) throw x.error;
      const total = notifications.count || 0, readCount = read.count || 0;
      return json({ success: true, metrics: {
        active_links: links.count || 0, dispatches: dispatches.count || 0,
        notifications: total, read: readCount, unread: Math.max(0, total - readCount),
      }});
    }

    if (action === "history") {
      const { data, error } = await db.from("admin_smart_chat_dispatches")
        .select("id,audience,category,priority,title,title_en,message,message_en,action_path,total_count,accepted_count,failed_count,status,created_at,completed_at")
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      const ids = (data || []).map((x: any) => x.id);
      const [recipientResult, notificationResult] = ids.length ? await Promise.all([
        db.from("admin_smart_chat_dispatch_recipients").select("dispatch_id,status").in("dispatch_id", ids),
        chat.from("zune_system_notifications").select("source_event_id,read_at").eq("source_app", "admin").limit(5000),
      ]) : [{ data: [], error: null }, { data: [], error: null }];
      if (recipientResult.error) throw recipientResult.error;
      if (notificationResult.error) throw notificationResult.error;
      const byId: Record<string, any> = {};
      for (const id of ids) byId[id] = { accepted: 0, failed: 0, pending: 0, read: 0, unread: 0 };
      for (const row of recipientResult.data || []) {
        if (!byId[row.dispatch_id]) continue;
        if (row.status === "accepted") byId[row.dispatch_id].accepted++;
        else if (row.status === "pending_link") byId[row.dispatch_id].pending++;
        else byId[row.dispatch_id].failed++;
      }
      for (const row of notificationResult.data || []) {
        const id = String(row.source_event_id || "").split(":")[0];
        if (!byId[id]) continue;
        if (row.read_at) byId[id].read++; else byId[id].unread++;
      }
      return json({ success: true, dispatches: (data || []).map((x: any) => ({ ...x, recipient_stats: byId[x.id] })) });
    }

    if (action === "templates") {
      const operation = str(body.operation, 12);
      if (operation === "list") {
        const { data, error } = await db.from("admin_smart_chat_templates").select("*").order("updated_at", { ascending: false }).limit(100);
        if (error) throw error;
        return json({ success: true, templates: data || [] });
      }
      if (operation === "save") {
        const t = body.template || {};
        const values = {
          created_by: user.id, name: str(t.name, 80), category: str(t.category, 30),
          priority: str(t.priority || "normal", 20), title_sw: str(t.title_sw, 140),
          body_sw: str(t.body_sw, 1200), title_en: str(t.title_en, 140) || str(t.title_sw, 140),
          body_en: str(t.body_en, 1200) || str(t.body_sw, 1200),
          action_path: str(t.action_path || "/smart-chat/home.html", 500),
          updated_at: new Date().toISOString(),
        };
        if (values.name.length < 2 || !allowedCategories.has(values.category) ||
            !["normal","important","urgent"].includes(values.priority) || !values.title_sw || !values.body_sw ||
            !values.title_en || !values.body_en || !safePath(values.action_path)) return json({ error: "Invalid template." }, 400);
        const id = str(t.id, 64);
        const query = id
          ? db.from("admin_smart_chat_templates").update(values).eq("id", id).select("*").single()
          : db.from("admin_smart_chat_templates").insert(values).select("*").single();
        const { data, error } = await query;
        if (error) throw error;
        return json({ success: true, template: data });
      }
      if (operation === "delete") {
        const id = str(body.id, 64);
        if (!id) return json({ error: "Template id required." }, 400);
        const { error } = await db.from("admin_smart_chat_templates").delete().eq("id", id);
        if (error) throw error;
        return json({ success: true });
      }
      return json({ error: "Unsupported template operation." }, 400);
    }

    if (action === "retry") {
      const dispatchId = str(body.dispatch_id, 64);
      if (!dispatchId) return json({ error: "Dispatch id required." }, 400);
      const { data: dispatch, error: dispatchError } = await db.from("admin_smart_chat_dispatches").select("*").eq("id", dispatchId).maybeSingle();
      if (dispatchError) throw dispatchError;
      if (!dispatch) return json({ error: "Dispatch not found." }, 404);
      const { data: failedRows, error: rowsError } = await db.from("admin_smart_chat_dispatch_recipients")
        .select("zune_user_id,smart_chat_user_id,attempts").eq("dispatch_id", dispatchId).eq("status", "failed").limit(1000);
      if (rowsError) throw rowsError;
      if (!failedRows?.length) return json({ success: true, retried: 0, message: "Hakuna recipients walioshindwa." });
      const { data: links, error: linksError } = await chat.from("zune_identity_links")
        .select("zune_user_id,smart_chat_user_id").in("zune_user_id", failedRows.map((x: any) => x.zune_user_id)).is("revoked_at", null);
      if (linksError) throw linksError;
      const linked = new Map((links || []).map((x: any) => [x.zune_user_id, x.smart_chat_user_id]));
      const retryRows = failedRows.map((x: any) => ({
        ...x, smart_chat_user_id: linked.get(x.zune_user_id) || null, attempts: Number(x.attempts || 1) + 1,
      }));
      const counts = await sendRecipients(db, chat, dispatch, retryRows, ingestUrl, eventSecret);
      const totals = await refreshDispatch(db, dispatchId);
      return json({ success: true, retried: retryRows.length, ...counts, totals });
    }

    if (action !== "dispatch") return json({ error: "Unsupported action." }, 400);
    const audience = str(body.audience, 30), category = str(body.category, 30), priorityInput = str(body.priority, 20);
    const title = str(body.title, 140), message = str(body.message, 1200);
    const actionPath = str(body.action_path || "/smart-chat/home.html", 500);
    if (!allowedAudiences.has(audience) || !allowedCategories.has(category) ||
        !["normal", "important", "urgent"].includes(priorityInput) || !title || !message || !safePath(actionPath)) {
      return json({ error: "Invalid dispatch payload." }, 400);
    }
    if (body.schedule_at) return json({ error: "Scheduling is not enabled for central ZUNE notifications yet." }, 409);
    const { data: links, error: linkError } = await chat.from("zune_identity_links")
      .select("zune_user_id,smart_chat_user_id").is("revoked_at", null).limit(10000);
    if (linkError) throw linkError;
    const linked = links || [];
    if (!linked.length) return json({ success: true, total: 0, accepted: 0, failed: 0, pending: 0, message: "Hakuna akaunti zilizounganishwa." });
    const ids = linked.map((x: any) => x.zune_user_id);
    const roleRows: Array<{ id: string; role: string; account_status?: string; removed_at?: string | null }> = [];
    for (let i = 0; i < ids.length; i += 500) {
      const { data, error } = await db.from("profiles").select("id,role,account_status,removed_at").in("id", ids.slice(i, i + 500));
      if (error) throw error;
      roleRows.push(...(data || []) as typeof roleRows);
    }
    const wantedRole = audience === "customers" ? "buyer" : audience === "sellers" ? "vendor" : audience === "drivers" ? "driver" : null;
    const eligible = new Set(roleRows.filter(x =>
      (!x.account_status || String(x.account_status).toLowerCase() === "active") && !x.removed_at &&
      (!wantedRole || String(x.role).toLowerCase() === wantedRole)
    ).map(x => x.id));
    const recipients = linked.filter((x: any) => eligible.has(x.zune_user_id));
    if (recipients.length > 1000) return json({ error: "Audience exceeds the 1,000-recipient safety limit. Narrow the audience and retry." }, 413);
    const dispatchId = crypto.randomUUID();
    const dispatch = {
      id: dispatchId, initiated_by: user.id, audience, category, priority: priorityInput,
      title, message, title_en: str(body.title_en, 140) || title, message_en: str(body.message_en, 1200) || message,
      action_path: actionPath, total_count: recipients.length, accepted_count: 0, failed_count: 0, status: "sending",
    };
    const { error: auditInsertError } = await db.from("admin_smart_chat_dispatches").insert(dispatch);
    if (auditInsertError) throw auditInsertError;
    const results = await sendRecipients(db, chat, dispatch, recipients, ingestUrl, eventSecret);
    const totals = await refreshDispatch(db, dispatchId);
    return json({ success: true, dispatch_id: dispatchId, ...totals, pending_link: results.pending });
  } catch (error) {
    console.error("zune-smart-chat-dispatch:", error instanceof Error ? error.message : "unknown error");
    return json({ error: error instanceof Error ? error.message : "Dispatch failed." }, 500);
  }
});
