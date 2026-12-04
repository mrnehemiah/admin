import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const allowedOrigin = "https://mrnehemiah.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64Text(value: string): string {
  return encodeBase64(new TextEncoder().encode(value));
}

async function writeAll(conn: Deno.Conn | Deno.TlsConn, value: string) {
  const bytes = new TextEncoder().encode(value);
  let offset = 0;
  while (offset < bytes.length) {
    offset += await conn.write(bytes.subarray(offset));
  }
}

async function readSmtpResponse(conn: Deno.Conn | Deno.TlsConn): Promise<{ code: number; text: string }> {
  const decoder = new TextDecoder();
  let line = "";
  let response = "";
  let code = 0;
  const one = new Uint8Array(1);

  while (response.length < 16_384) {
    const count = await conn.read(one);
    if (count === null) throw new Error("SMTP server closed the connection.");
    line += decoder.decode(one.subarray(0, count));
    if (!line.endsWith("\n")) continue;

    const current = line.replace(/[\r\n]+$/, "");
    line = "";
    response += current + "\n";
    const match = current.match(/^(\d{3})([ -])/);
    if (!match) continue;
    code = Number(match[1]);
    if (match[2] === " ") return { code, text: response.trim() };
  }

  throw new Error("SMTP response was too large.");
}

async function expect(
  conn: Deno.Conn | Deno.TlsConn,
  expected: number[],
  command?: string,
) {
  if (command) await writeAll(conn, command + "\r\n");
  const response = await readSmtpResponse(conn);
  if (!expected.includes(response.code)) {
    throw new Error("SMTP command failed with response " + response.code);
  }
  return response;
}

function parseFromAddress(value: string): string {
  const bracketed = value.match(/<([^<>]+)>/);
  return (bracketed?.[1] ?? value).trim();
}

async function sendTestEmail(to: string) {
  const host = Deno.env.get("SMTP_HOST")?.trim();
  const port = Number(Deno.env.get("SMTP_PORT") ?? "587");
  const username = Deno.env.get("SMTP_USER")?.trim();
  const password = Deno.env.get("SMTP_PASS");
  const from = Deno.env.get("SMTP_FROM")?.trim();

  if (!host || !username || !password || !from || ![465, 587].includes(port)) {
    throw new Error("SMTP configuration is incomplete or unsupported.");
  }

  const fromAddress = parseFromAddress(from);
  if (fromAddress.toLowerCase() !== username.toLowerCase()) {
    throw new Error("SMTP_FROM email must match SMTP_USER for this Gmail setup.");
  }

  let conn: Deno.Conn | Deno.TlsConn;
  if (port === 465) {
    // Gmail port 465 requires implicit TLS from the first byte.
    conn = await Deno.connectTls({ hostname: host, port });
  } else {
    // Port 587 starts in plaintext and upgrades with STARTTLS below.
    conn = await Deno.connect({ hostname: host, port });
  }
  try {

    await expect(conn, [220]);
    await expect(conn, [250], "EHLO zune.local");

    if (port === 587) {
      await expect(conn, [220], "STARTTLS");
      conn = await Deno.startTls(conn as Deno.TcpConn, { hostname: host });
      await expect(conn, [250], "EHLO zune.local");
    }

    await expect(conn, [334], "AUTH LOGIN");
    await expect(conn, [334], base64Text(username));
    await expect(conn, [235], base64Text(password));
    await expect(conn, [250], "MAIL FROM:<" + fromAddress + ">");
    await expect(conn, [250, 251], "RCPT TO:<" + to + ">");
    await expect(conn, [354], "DATA");

    const messageId = crypto.randomUUID() + "@zune.local";
    const subject = "ZUNE SMTP connection test";
    const textBody =
      "Hongera! Muunganisho wa Gmail SMTP wa ZUNE umefanikiwa.\n\n" +
      "Huu ni ujumbe wa majaribio tu. Hakuna akaunti au taarifa zako zilizobadilishwa.";
    const encodedBody = base64Text(textBody).match(/.{1,76}/g)?.join("\r\n") ?? "";
    const message = [
      "From: " + from,
      "To: <" + to + ">",
      "Subject: " + subject,
      "Message-ID: <" + messageId + ">",
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      encodedBody,
      ".",
      "",
    ].join("\r\n");

    await writeAll(conn, message);
    await expect(conn, [250]);
    await expect(conn, [221], "QUIT");
    return { messageId };
  } finally {
    try { conn.close(); } catch { /* connection may already be closed */ }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const authorization = req.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return json({ error: "Authentication required." }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ??
      Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    if (!supabaseUrl || !anonKey) {
      return json({ error: "Supabase authentication is not configured." }, 503);
    }

    const token = authorization.slice(7);
    const auth = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: { user }, error: userError } = await auth.auth.getUser(token);
    if (userError || !user?.id || !user.email) {
      return json({ error: "Valid account session required." }, 401);
    }

    const { data: profile, error: profileError } = await auth
      .from("profiles")
      .select("role, account_status, removed_at")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile || profile.role !== "admin" ||
        (profile.account_status && profile.account_status !== "active") ||
        profile.removed_at) {
      return json({ error: "Active administrator access required." }, 403);
    }

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch {
      return json({ error: "Invalid JSON body." }, 400);
    }
    if (body.action !== "send_test") {
      return json({ error: "Only the SMTP test action is enabled at this stage." }, 400);
    }

    const result = await sendTestEmail(user.email);
    return json({
      success: true,
      message: "SMTP test email accepted by the Gmail SMTP server.",
      sent_to: user.email,
      message_id: result.messageId,
    });
  } catch (error) {
    // Never log credentials or raw SMTP server responses.
    console.error("zune-send-email:", error instanceof Error ? error.message : "Unknown error");
    return json({
      error: "Email test failed. Check the SMTP Secrets and function logs for the failure category.",
    }, 502);
  }
});
