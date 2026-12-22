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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.headers.get("origin") && req.headers.get("origin") !== ORIGIN) return json({ error: "Origin not allowed." }, 403);
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] || "";
    if (!token) return json({ error: "Admin session required." }, 401);
    const adminUrl = getRequired("SUPABASE_URL");
    const adminAnon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || "";
    const adminService = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!adminAnon || !adminService) throw new Error("Admin Supabase server keys are not configured.");
    const auth = createClient(adminUrl, adminAnon, { auth: { persistSession: false, autoRefreshToken: false } });
    const db = createClient(adminUrl, adminService, { auth: { persistSession: false, autoRefreshToken: false } });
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
    const action = str(body.action, 20);
    if (action === "status") {
      const required = ["SMART_CHAT_SUPABASE_URL", "SMART_CHAT_SUPABASE_SERVICE_ROLE_KEY", "ZUNE_EVENT_INGEST_SECRET", "SMART_CHAT_EVENT_INGEST_URL"];
      const missing = required.filter(name => !Deno.env.get(name));
      if (missing.length) return json({ success: false, ready: false, missing });
      const chat = createClient(Deno.env.get("SMART_CHAT_SUPABASE_URL")!, Deno.env.get("SMART_CHAT_SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
      const { error } = await chat.from("zune_identity_links").select("id").limit(1);
      if (error) return json({ success: false, ready: false, missing: [], detail: "Smart Chat identity-link storage is unavailable." });
      const { error: auditError } = await db.from("admin_smart_chat_dispatches").select("id").limit(1);
      if (auditError) return json({ success: false, ready: false, missing: [], detail: "Admin dispatch audit migration is not applied." });
      return json({ success: true, ready: true });
    }
    if (action === "history") {
      const { data, error } = await db.from("admin_smart_chat_dispatches")
        .select("id,audience,category,priority,title,title_en,total_count,accepted_count,failed_count,status,created_at")
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return json({ success: true, dispatches: data || [] });
    }
    if (action !== "dispatch") return json({ error: "Unsupported action." }, 400);

    const audience = str(body.audience, 30);
    const category = str(body.category, 30);
    const priorityInput = str(body.priority, 20);
    const title = str(body.title, 140);
    const message = str(body.message, 1200);
    const actionPath = str(body.action_path || "/smart-chat/home.html", 500);
    if (!allowedAudiences.has(audience) || !allowedCategories.has(category) ||
        !["normal", "important", "urgent"].includes(priorityInput) ||
        !title || !message || !safePath(actionPath)) return json({ error: "Invalid dispatch payload." }, 400);
    if (body.schedule_at) {
      const scheduled = Date.parse(String(body.schedule_at));
      if (!Number.isFinite(scheduled) || scheduled > Date.now() + 60_000) {
        return json({ error: "Scheduled dispatch is not enabled yet. Send immediately or wait for the scheduler integration." }, 409);
      }
    }
    const chatUrl = getRequired("SMART_CHAT_SUPABASE_URL");
    const chatService = getRequired("SMART_CHAT_SUPABASE_SERVICE_ROLE_KEY");
    const eventSecret = getRequired("ZUNE_EVENT_INGEST_SECRET");
    const ingestUrl = getRequired("SMART_CHAT_EVENT_INGEST_URL");
    const chat = createClient(chatUrl, chatService, { auth: { persistSession: false, autoRefreshToken: false } });

    const { data: links, error: linkError } = await chat.from("zune_identity_links")
      .select("zune_user_id,smart_chat_user_id").is("revoked_at", null).limit(10000);
    if (linkError) throw linkError;
    const linked = links || [];
    if (!linked.length) return json({ success: true, total: 0, accepted: 0, failed: 0, pending: 0, message: "Hakuna akaunti zilizounganishwa." });
    const ids = linked.map(x => x.zune_user_id);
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
    const recipients = linked.filter(x => eligible.has(x.zune_user_id));
    if (recipients.length > 1000) return json({ error: "Audience exceeds the 1,000-recipient safety limit. Narrow the audience and retry." }, 413);
    const dispatchId = crypto.randomUUID();
    const { error: auditInsertError } = await db.from("admin_smart_chat_dispatches").insert({
      id: dispatchId, initiated_by: user.id, audience, category, priority: priorityInput,
      title, message, title_en: str(body.title_en, 140) || title, message_en: str(body.message_en, 1200) || message,\n      total_count: recipients.length, accepted_count: 0, failed_count: 0, status: "sending",
    });
    if (auditInsertError) throw auditInsertError;
    const eventCategory = category === "promotion" ? "promotions" : category;
    const eventPriority = priorityInput === "urgent" ? "important" : priorityInput;
    const results = await inBatches(recipients, 10, async (recipient) => {
      const event = {
        source_app: "admin", source_event_id: dispatchId + ":" + recipient.zune_user_id,
        recipient_zune_user_id: recipient.zune_user_id, event_type: "admin.broadcast",
        category: eventCategory, priority: eventPriority, title_sw: title, body_sw: message,
        title_en: str(body.title_en, 140) || title, body_en: str(body.message_en, 1200) || message, action_path: actionPath,
        occurred_at: new Date().toISOString(),
      };
      try {
        const result = await ingest(ingestUrl, eventSecret, event);
        return { ok: true, pending: Boolean(result.pending_link) };
      } catch {
        return { ok: false, pending: false };
      }
    });
    const accepted = results.filter(x => x.ok).length;
    const failed = results.length - accepted;
    const pending = results.filter(x => x.ok && x.pending).length;
    const status = failed === 0 ? "accepted" : accepted === 0 ? "failed" : "partial";
    const { error: auditUpdateError } = await db.from("admin_smart_chat_dispatches").update({
      accepted_count: accepted, failed_count: failed, status, completed_at: new Date().toISOString(),
    }).eq("id", dispatchId);
    if (auditUpdateError) throw auditUpdateError;
    return json({ success: true, dispatch_id: dispatchId, total: results.length, accepted, failed, pending, status });
  } catch (error) {
    console.error("zune-smart-chat-dispatch:", error instanceof Error ? error.message : "unknown error");
    return json({ error: error instanceof Error ? error.message : "Dispatch failed." }, 500);
  }
});
