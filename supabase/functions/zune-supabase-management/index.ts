import { createClient } from "npm:@supabase/supabase-js@2";

const PROJECT = "rpkogiieegqgxqbzwxwo";
const ORIGIN = "https://mrnehemiah.github.io";
const headers = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
});
const safeError = (e: unknown) => e instanceof Error ? e.message.slice(0, 350) : "Request failed";
function getKey(groupedName: string, legacyName: string) {
  const legacy = Deno.env.get(legacyName);
  if (legacy) return legacy;
  const grouped = Deno.env.get(groupedName);
  if (grouped) {
    try { const keys = JSON.parse(grouped); if (keys.default) return keys.default; } catch { /* no usable grouped key */ }
  }
  return "";
}

async function management(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch("https://api.supabase.com/v1" + path, {
    ...init,
    headers: { Authorization: "Bearer " + token, Accept: "application/json", ...(init.headers ?? {}) },
  });
  const raw = await response.text();
  let data: unknown = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw.slice(0, 500); }
  if (!response.ok) throw new Error("Supabase Management API (" + response.status + "): " + (typeof data === "string" ? data : JSON.stringify(data)).slice(0, 350));
  return data;
}
async function readOnlySql(sql: string, token: string) {
  return management("/projects/" + PROJECT + "/database/query/read-only", token, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: sql }),
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.headers.get("origin") && req.headers.get("origin") !== ORIGIN) return json({ error: "Origin not allowed." }, 403);
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  try {
    const bearer = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1];
    if (!bearer) return json({ error: "Authentication required." }, 401);
    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const publishable = getKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const service = getKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !publishable || !service) return json({ error: "Supabase server configuration is incomplete." }, 500);
    const authClient = createClient(url, publishable, { auth: { persistSession: false, autoRefreshToken: false } });
    const adminClient = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error: authError } = await authClient.auth.getUser(bearer);
    if (authError || !user?.id) return json({ error: "Invalid or expired session." }, 401);
    const { data: profile, error: profileError } = await adminClient.from("profiles")
      .select("role,account_status,removed_at").eq("id", user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.role !== "admin" || (profile.account_status && profile.account_status !== "active") || profile.removed_at) {
      return json({ error: "Admin Mkuu access required." }, 403);
    }
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? "");
    const token = Deno.env.get("ZUNE_SUPABASE_MANAGEMENT_TOKEN") ?? "";
    if (action === "auth_users") {
      const page = Math.max(1, Math.min(100, Number(body.page) || 1));
      const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage: 50 });
      if (error) throw error;
      return json({ success: true, users: (data.users ?? []).map(u => ({
        id: u.id, email: u.email ?? null, phone: u.phone ?? null, created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at ?? null, confirmed_at: u.confirmed_at ?? null,
        banned_until: u.banned_until ?? null, providers: u.app_metadata?.providers ?? [],
      })) });
    }
    if (action === "storage") {
      const { data, error } = await adminClient.storage.listBuckets();
      if (error) throw error;
      return json({ success: true, buckets: (data ?? []).map(b => ({
        id: b.id, name: b.name, public: b.public, created_at: b.created_at ?? null,
        file_size_limit: b.file_size_limit ?? null, allowed_mime_types: b.allowed_mime_types ?? null,
      })) });
    }
    if (!token) return json({ error: "Missing backend secret: ZUNE_SUPABASE_MANAGEMENT_TOKEN. Add a scoped Supabase PAT in Edge Function Secrets." }, 424);
    if (action === "overview") {
      const [project, health] = await Promise.all([
        management("/projects/" + PROJECT, token),
        management("/projects/" + PROJECT + "/health", token).catch(e => ({ unavailable: safeError(e) })),
      ]);
      const p = project as Record<string, unknown>;
      return json({ success: true, project: {
        id: p.id ?? PROJECT, name: p.name ?? "ZUNE", region: p.region ?? null,
        status: p.status ?? null, inserted_at: p.inserted_at ?? null,
        db_host: p.db_host ?? null, organization_id: p.organization_id ?? null,
      }, health });
    }
    if (action === "tables") {
      const sql = `select n.nspname as schema_name, c.relname as table_name,
        c.reltuples::bigint as estimated_rows, c.relrowsecurity as rls_enabled,
        (select count(*) from information_schema.columns col
          where col.table_schema=n.nspname and col.table_name=c.relname) as column_count
        from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where c.relkind='r' and n.nspname not in ('pg_catalog','information_schema')
        order by n.nspname,c.relname limit 500`;
      return json({ success: true, tables: await readOnlySql(sql, token) });
    }
    if (action === "policies") {
      const sql = `select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
        from pg_policies where schemaname not in ('pg_catalog','information_schema')
        order by schemaname,tablename,policyname limit 1000`;
      return json({ success: true, policies: await readOnlySql(sql, token) });
    }
    if (action === "functions") return json({ success: true, functions: await management("/projects/" + PROJECT + "/functions", token) });
    if (action === "secrets") {
      const data = await management("/projects/" + PROJECT + "/secrets", token);
      const list = Array.isArray(data) ? data : [];
      return json({ success: true, secrets: list.map((x: Record<string, unknown>) => ({ name: x.name ?? x.key ?? "Secret", updated_at: x.updated_at ?? null })) });
    }
    if (action === "api_keys") {
      const data = await management("/projects/" + PROJECT + "/api-keys", token);
      const list = Array.isArray(data) ? data : [];
      return json({ success: true, keys: list.map((x: Record<string, unknown>) => ({
        name: x.name ?? x.type ?? "API key", type: x.type ?? null, created_at: x.created_at ?? null,
      })) });
    }
    if (action === "security_advisors") return json({ success: true, advisors: await management("/projects/" + PROJECT + "/advisors/security", token) });
    if (action === "logs") {
      const end = new Date(), start = new Date(end.getTime() - 60 * 60 * 1000);
      const qs = new URLSearchParams({
        iso_timestamp_start: start.toISOString(), iso_timestamp_end: end.toISOString(),
        sql: "select timestamp, event_message, metadata from logs order by timestamp desc limit 100",
      });
      return json({ success: true, logs: await management("/projects/" + PROJECT + "/analytics/endpoints/logs?" + qs.toString(), token) });
    }
    if (action === "read_query") {
      const query = String(body.query ?? "").trim();
      if (!query || query.length > 5000 || !/^(select|with)\b/i.test(query) ||
          /;|\b(insert|update|delete|drop|alter|create|truncate|grant|revoke|copy|call|do|execute|vacuum|refresh)\b/i.test(query)) {
        return json({ error: "SQL Explorer inaruhusu SELECT/WITH moja tu; hakuna statements za kubadilisha data au schema." }, 400);
      }
      return json({ success: true, rows: await readOnlySql(query, token) });
    }
    return json({ error: "Unsupported action." }, 400);
  } catch (error) {
    console.error("zune-supabase-management:", error);
    return json({ error: safeError(error) }, 500);
  }
});
