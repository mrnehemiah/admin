import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
function toHex(buffer: ArrayBuffer) { return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
async function validSignature(raw: string, signature: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = toHex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const expected = "sha256=" + digest;
  if (expected.length !== signature.length) return false;
  let diff = 0; for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}
Deno.serve(async (req) => {
  if (req.method === "GET") {
    const url = new URL(req.url);
    const token = Deno.env.get("WHATSAPP_VERIFY_TOKEN");
    if (url.searchParams.get("hub.mode") === "subscribe" && token && url.searchParams.get("hub.verify_token") === token) {
      return new Response(url.searchParams.get("hub.challenge") || "", { status: 200 });
    }
    return new Response("Forbidden", { status: 403 });
  }
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const raw = await req.text();
  const signature = req.headers.get("x-hub-signature-256") || "";
  const appSecret = Deno.env.get("WHATSAPP_APP_SECRET");
  if (!appSecret || !signature || !(await validSignature(raw, signature, appSecret))) return new Response("Invalid signature", { status: 401 });
  try {
    const payload = JSON.parse(raw);
    const url = Deno.env.get("SUPABASE_URL")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
    if (!url || !service) return json({ error: "Server configuration incomplete" }, 503);
    const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const entries = payload?.entry || [];
    for (const entry of entries) for (const change of (entry?.changes || [])) {
      const value = change?.value || {};
      for (const msg of (value.messages || [])) {
        const phone = "+" + String(msg.from || "").replace(/^\+/, "");
        if (!/^\+[1-9][0-9]{7,14}$/.test(phone)) continue;
        const { data: profile } = await db.from("profiles").select("id,full_name").eq("phone_number", phone).maybeSingle();
        const now = new Date();
        const { data: conv, error: convError } = await db.from("whatsapp_conversations").upsert({
          user_id: profile?.id || null, phone_e164: phone, display_name: value.contacts?.[0]?.profile?.name || profile?.full_name || null,
          last_message_at: now.toISOString(), window_expires_at: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(), status: "open",
        }, { onConflict: "phone_e164" }).select("id,user_id").single();
        if (convError) throw convError;
        const messageBody = msg.text?.body || msg.button?.text || msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || "";
        await db.from("whatsapp_messages").upsert({
          conversation_id: conv.id, user_id: conv.user_id, direction: "inbound",
          message_type: String(msg.type || "unknown"), body: String(messageBody).slice(0, 4096),
          provider_message_id: msg.id, status: "received", metadata: { timestamp: msg.timestamp || null },
        }, { onConflict: "provider_message_id" });
      }
      for (const status of (value.statuses || [])) {
        const state = ["sent", "delivered", "read", "failed"].includes(status.status) ? status.status : "sent";
        await db.from("whatsapp_messages").update({
          status: state, error_code: status.errors?.[0]?.code ? String(status.errors[0].code) : null,
          error_message: status.errors?.[0]?.title ? String(status.errors[0].title) : null,
        }).eq("provider_message_id", status.id);
      }
    }
    const eventKey = entries.map((e: any) => String(e.id || "")).join(":") + ":" + crypto.randomUUID();
    await db.from("whatsapp_webhook_events").insert({ provider_event_key: eventKey, payload, processed_at: new Date().toISOString() });
    return json({ ok: true });
  } catch (error) {
    console.error("zune-whatsapp-webhook", error);
    return json({ error: "Webhook processing failed" }, 500);
  }
});
