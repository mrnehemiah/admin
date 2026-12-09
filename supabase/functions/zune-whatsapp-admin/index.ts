import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://mrnehemiah.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});
const normalizePhone = (value: string) => value.replace(/[\\s()-]/g, "");
const graphVersion = () => Deno.env.get("WHATSAPP_GRAPH_API_VERSION")?.trim();
async function sendCloudMessage(phone: string, payload: Record<string, unknown>) {
  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const phoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  const version = graphVersion();
  if (!token || !phoneId || !version) throw new Error("WHATSAPP_PROVIDER_NOT_CONFIGURED");
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: phone, ...payload }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`WHATSAPP_API_${response.status}:${JSON.stringify(result).slice(0, 700)}`);
  return result;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST required" }, 405);
  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return json({ error: "Authentication required" }, 401);
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
    if (!url || !anon || !service) return json({ error: "Server configuration incomplete" }, 503);
    const auth = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error: authError } = await auth.auth.getUser(token);
    if (authError || !user) return json({ error: "Invalid session" }, 401);
    const db = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: profile, error: profileError } = await db.from("profiles")
      .select("role,account_status,removed_at").eq("id", user.id).maybeSingle();
    if (profileError) throw profileError;
    if (profile?.role !== "admin" || profile.removed_at || (profile.account_status && profile.account_status !== "active")) {
      return json({ error: "Admin only" }, 403);
    }
    const input = await req.json();
    const action = String(input.action || "");
    if (action === "list") {
      const { data, error } = await db.from("whatsapp_conversations")
        .select("id,user_id,phone_e164,display_name,status,last_message_at,window_expires_at")
        .order("last_message_at", { ascending: false, nullsFirst: false }).limit(150);
      if (error) throw error;
      return json({ conversations: data || [] });
    }
    if (action === "messages") {
      const id = String(input.conversation_id || "");
      if (!id) return json({ error: "conversation_id required" }, 400);
      const { data, error } = await db.from("whatsapp_messages")
        .select("id,direction,message_type,body,template_name,status,error_message,created_at")
        .eq("conversation_id", id).order("created_at", { ascending: true }).limit(300);
      if (error) throw error;
      return json({ messages: data || [] });
    }
    if (action === "send") {
      const conversationId = String(input.conversation_id || "");
      const body = String(input.body || "").trim();
      const templateName = String(input.template_name || "").trim();
      const language = String(input.language || "sw");
      if (!conversationId || (!body && !templateName) || body.length > 4096) return json({ error: "Invalid message" }, 400);
      const { data: conversation, error: ce } = await db.from("whatsapp_conversations").select("*").eq("id", conversationId).single();
      if (ce) throw ce;
      const windowOpen = !!conversation.window_expires_at && new Date(conversation.window_expires_at).getTime() > Date.now();
      if (!windowOpen && !templateName) return json({ error: "CUSTOMER_SERVICE_WINDOW_CLOSED_TEMPLATE_REQUIRED" }, 409);
      if (templateName && conversation.user_id) {
        const { data: consent, error: consentError } = await db.from("whatsapp_contact_preferences")
          .select("marketing_opt_in,consent_at,revoked_at").eq("user_id", conversation.user_id).maybeSingle();
        if (consentError) throw consentError;
        if (!consent?.marketing_opt_in || !consent.consent_at || consent.revoked_at) {
          return json({ error: "WHATSAPP_MARKETING_CONSENT_REQUIRED" }, 403);
        }
      }
      const payload = templateName
        ? { type: "template", template: { name: templateName, language: { code: language }, ...(Array.isArray(input.components) ? { components: input.components } : {}) } }
        : { type: "text", text: { preview_url: false, body } };
      const result = await sendCloudMessage(conversation.phone_e164, payload);
      const providerId = result?.messages?.[0]?.id || null;
      const { error: me } = await db.from("whatsapp_messages").insert({
        conversation_id: conversationId, user_id: conversation.user_id, direction: "outbound",
        message_type: templateName ? "template" : "text", body: body || null, template_name: templateName || null,
        provider_message_id: providerId, status: "sent", sent_by: user.id,
      });
      if (me) throw me;
      await db.from("whatsapp_conversations").update({ last_message_at: new Date().toISOString() }).eq("id", conversationId);
      await db.from("whatsapp_admin_audit").insert({ actor_id: user.id, action: "message_sent", target_phone: conversation.phone_e164, details: { conversation_id: conversationId, template: !!templateName } });
      return json({ ok: true, provider_message_id: providerId });
    }
    if (action === "broadcast") {
      const role = String(input.role || "");
      if (!["buyer", "vendor", "driver", "all"].includes(role)) return json({ error: "Invalid audience segment" }, 400);
      const templateName = String(input.template_name || "").trim();
      if (!templateName) return json({ error: "Approved WhatsApp template required for campaigns" }, 400);
      const languageCode = String(input.language || "sw").trim();
      if (!/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(languageCode)) return json({ error: "Invalid template language code" }, 400);
      const campaignName = String(input.campaign_name || "").trim();
      if (campaignName.length < 2 || campaignName.length > 120) return json({ error: "Campaign name must be 2-120 characters" }, 400);
      const { data: prefs, error: pe } = await db.from("whatsapp_contact_preferences")
        .select("user_id,phone_e164").eq("marketing_opt_in", true).not("consent_at", "is", null).is("revoked_at", null).limit(500);
      if (pe) throw pe;
      const userIds = (prefs || []).map((p: any) => p.user_id);
      if (!userIds.length) return json({ ok: true, sent: 0, failed: 0, note: "No opted-in recipients" });
      const { data: profiles, error: pr } = await db.from("profiles").select("id,role").in("id", userIds);
      if (pr) throw pr;
      const allowed = new Set((profiles || []).filter((p: any) => role === "all" || p.role === role).map((p: any) => p.id));
      const targets = (prefs || []).filter((p: any) => allowed.has(p.user_id)).slice(0, 100);
      const { data: campaign, error: campaignError } = await db.from("whatsapp_campaigns").insert({
        name: campaignName, audience_role: role, template_name: templateName, language_code: languageCode,
        status: "sending", recipient_count: targets.length, created_by: user.id,
      }).select("id").single();
      if (campaignError) throw campaignError;
      let sent = 0, failed = 0;
      for (const target of targets) {
        try {
          const result = await sendCloudMessage(target.phone_e164, {
            type: "template", template: { name: templateName, language: { code: languageCode } },
          });
          const providerId = result?.messages?.[0]?.id || null;
          let { data: conv } = await db.from("whatsapp_conversations").upsert({
            user_id: target.user_id, phone_e164: target.phone_e164, last_message_at: new Date().toISOString(),
          }, { onConflict: "phone_e164" }).select("id").single();
          if (conv?.id) await db.from("whatsapp_messages").insert({
            conversation_id: conv.id, campaign_id: campaign.id, user_id: target.user_id, direction: "outbound", message_type: "template",
            template_name: templateName, provider_message_id: providerId, status: "sent", sent_by: user.id,
          });
          sent++;
        } catch { failed++; }
      }
      const { error: updateCampaignError } = await db.from("whatsapp_campaigns").update({
        status: failed === 0 ? "completed" : sent === 0 ? "failed" : "partial",
        sent_count: sent, failed_count: failed, completed_at: new Date().toISOString(),
      }).eq("id", campaign.id);
      if (updateCampaignError) throw updateCampaignError;
      await db.from("whatsapp_admin_audit").insert({
        actor_id: user.id, action: "broadcast_sent", details: { campaign_id: campaign.id, role, template_name: templateName, sent, failed, recipient_count: targets.length },
      });
      return json({ ok: true, campaign_id: campaign.id, sent, failed, total: targets.length, capped: targets.length === 100 });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (error) {
    console.error("zune-whatsapp-admin", error);
    return json({ error: error instanceof Error ? error.message : "Internal error" }, 500);
  }
});
