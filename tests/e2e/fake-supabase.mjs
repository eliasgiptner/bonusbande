/* Lokaler Nachbau von Supabase für Tests: Anmeldung (GoTrue) und REST-API (PostgREST)
   auf einer echten Postgres-Datenbank mit den echten Migrationen und Zugriffsregeln.
   Kann nur den kleinen Teil der API, den Prämio benutzt. NUR FÜR TESTS.

   Jede Anfrage läuft in einer eigenen Transaktion mit der Rolle "anon" oder
   "authenticated" und der Nutzer-ID aus dem Token, genau wie bei Supabase.
   So prüfen die Tests die echten Zugriffsregeln.

   Start: startFakeSupabase({ port, db }) -> { url, close, sql } */
import http from "node:http";
import { randomUUID } from "node:crypto";
import pg from "pg";
/* Datumsspalten wie bei PostgREST als "JJJJ-MM-TT" liefern, nicht als JavaScript-Date */
pg.types.setTypeParser(1082, (v) => v);
/* Wie PostgREST: bigint kommt als Zahl, nicht als Text */
pg.types.setTypeParser(20, (v) => Number(v));

const ID = /^[a-z_][a-z0-9_]*$/;
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function token(user) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return b64({ alg: "none", typ: "JWT" }) + "." + b64({ sub: user.id, email: user.email, role: "authenticated", exp, aud: "authenticated" }) + ".test";
}
function readToken(h) {
  const m = /^Bearer (.+)$/.exec(h || "");
  if (!m) return null;
  try {
    const p = JSON.parse(Buffer.from(m[1].split(".")[1] || "", "base64url").toString());
    return p && p.sub ? p : null;
  } catch (e) { return null; }
}
function session(user) {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: token(user), token_type: "bearer", expires_in: 3600, expires_at: now + 3600,
    refresh_token: "r-" + user.id, user: userObj(user),
  };
}
function userObj(u) {
  return { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: "email" }, user_metadata: {}, identities: [], created_at: new Date().toISOString() };
}

/* PostgREST-Filter: col=eq.x, col=neq.x, col=in.(a,b), col=is.null, col=gt.x ... */
function parseFilters(params, start) {
  const where = [], vals = [];
  for (const [k, v] of params) {
    if (["select", "order", "limit", "offset", "on_conflict", "columns"].includes(k)) continue;
    if (!ID.test(k)) throw bad("Ungültige Spalte " + k);
    const m = /^(not\.)?(eq|neq|gt|gte|lt|lte|in|is|ilike|like)\.(.*)$/s.exec(v);
    if (!m) throw bad("Ungültiger Filter " + v);
    const [, not, op, raw] = m;
    let expr;
    if (op === "in") {
      const list = raw.replace(/^\(|\)$/g, "").match(/"((?:[^"\\]|\\.)*)"|[^,]+/g) || [];
      vals.push(list.map((x) => x.replace(/^"|"$/g, "")));
      expr = `"${k}" = any($${start + vals.length})`;
    } else if (op === "is") {
      expr = `"${k}" is ${raw === "null" ? "null" : raw === "true" ? "true" : "false"}`;
    } else {
      vals.push(raw);
      const sqlop = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", ilike: "ilike", like: "like" }[op];
      expr = `"${k}" ${sqlop} $${start + vals.length}`;
    }
    where.push(not ? `not (${expr})` : expr);
  }
  return { where: where.length ? " where " + where.join(" and ") : "", vals };
}
function cols(sel) {
  if (!sel || sel === "*") return "*";
  return sel.split(",").map((c) => {
    c = c.trim();
    if (!ID.test(c)) throw bad("Ungültige Auswahl " + c);
    return `"${c}"`;
  }).join(", ");
}
function order(o) {
  if (!o) return "";
  return " order by " + o.split(",").map((p) => {
    const [c, dir, nulls] = p.split(".");
    if (!ID.test(c)) throw bad("Ungültige Sortierung");
    return `"${c}" ${dir === "desc" ? "desc" : "asc"}${nulls === "nullslast" ? " nulls last" : nulls === "nullsfirst" ? " nulls first" : ""}`;
  }).join(", ");
}
function bad(m) { const e = new Error(m); e.status = 400; e.code = "PGRST100"; return e; }

export async function startFakeSupabase({ port = 54321, db = "praemio_e2e" } = {}) {
  const pool = new pg.Pool({ host: "127.0.0.1", user: "postgres", password: process.env.PGPASSWORD || "postgres", database: db, max: 8 });
  const sql = (q, v) => pool.query(q, v);
  const pk = {};
  async function primaryKey(t) {
    if (pk[t]) return pk[t];
    const r = await sql(`select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
      where i.indrelid = ('public.' || $1)::regclass and i.indisprimary`, [t]);
    return (pk[t] = r.rows.map((x) => x.attname));
  }

  async function asRole(claims, fn) {
    const c = await pool.connect();
    try {
      await c.query("begin");
      await c.query(claims ? "set local role authenticated" : "set local role anon");
      await c.query("select set_config('request.jwt.claim.sub', $1, true)", [claims ? claims.sub : ""]);
      const out = await fn(c);
      await c.query("commit");
      return out;
    } catch (e) {
      await c.query("rollback").catch(() => {});
      throw e;
    } finally { c.release(); }
  }

  async function rest(req, url, body, claims) {
    const parts = url.pathname.replace(/^\/rest\/v1\//, "").split("/");
    const P = url.searchParams, prefer = req.headers["prefer"] || "", single = /vnd\.pgrst\.object/.test(req.headers["accept"] || "");
    if (parts[0] === "rpc") {
      const fn = parts[1];
      if (!ID.test(fn)) throw bad("Ungültige Funktion");
      const args = body || {}, names = Object.keys(args);
      names.forEach((n) => { if (!ID.test(n)) throw bad("Ungültiges Argument"); });
      const info = await sql("select proretset, prorettype::regtype::text as rt from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace", [fn]);
      if (!info.rows.length) { const e = new Error("Funktion nicht gefunden"); e.status = 404; e.code = "PGRST202"; throw e; }
      const call = `public."${fn}"(${names.map((n, i) => `"${n}" => $${i + 1}`).join(", ")})`;
      const vals = names.map((n) => args[n]);
      return asRole(claims, async (c) => {
        if (info.rows[0].proretset || info.rows[0].rt === "record") return (await c.query(`select * from ${call}`, vals)).rows;
        const r = (await c.query(`select ${call} as r`, vals)).rows[0].r;
        return info.rows[0].rt === "void" ? null : r;
      });
    }
    const t = parts[0];
    if (!ID.test(t)) throw bad("Ungültige Tabelle");
    const ret = /return=representation/.test(prefer);
    const sel = cols(P.get("select"));
    if (req.method === "GET") {
      const f = parseFilters(P, 0);
      const lim = P.get("limit") ? " limit " + Math.min(10000, parseInt(P.get("limit"), 10) || 0) : "";
      const rows = await asRole(claims, (c) => c.query(`select ${sel} from public."${t}"${f.where}${order(P.get("order"))}${lim}`, f.vals)).then((r) => r.rows);
      return single ? one(rows) : rows;
    }
    if (req.method === "POST") {
      const recs = Array.isArray(body) ? body : [body];
      const keys = [...new Set(recs.flatMap((r) => Object.keys(r)))];
      keys.forEach((k) => { if (!ID.test(k)) throw bad("Ungültige Spalte"); });
      const kl = keys.map((k) => `"${k}"`).join(", ");
      let q = `insert into public."${t}" (${kl}) select ${kl} from json_populate_recordset(null::public."${t}", $1)`;
      if (/resolution=merge-duplicates/.test(prefer)) {
        const conf = P.get("on_conflict") ? P.get("on_conflict").split(",") : await primaryKey(t);
        const upd = keys.filter((k) => !conf.includes(k));
        q += ` on conflict (${conf.map((k) => `"${k}"`).join(", ")}) do ` + (upd.length ? "update set " + upd.map((k) => `"${k}" = excluded."${k}"`).join(", ") : "nothing");
      }
      q += ret ? ` returning ${sel}` : "";
      const rows = await asRole(claims, (c) => c.query(q, [JSON.stringify(recs)])).then((r) => r.rows);
      return ret ? (single ? one(rows) : rows) : undefined;
    }
    if (req.method === "PATCH") {
      const keys = Object.keys(body || {});
      keys.forEach((k) => { if (!ID.test(k)) throw bad("Ungültige Spalte"); });
      const f = parseFilters(P, 1);
      const q = `update public."${t}" set (${keys.map((k) => `"${k}"`).join(", ")}) = (select ${keys.map((k) => `"${k}"`).join(", ")} from json_populate_record(null::public."${t}", $1))${keys.length === 1 ? "" : ""}${f.where}${ret ? " returning " + sel : ""}`;
      const q1 = keys.length === 1 ? q.replace(/set \(("[a-z0-9_]+")\) = \(select ("[a-z0-9_]+") from/, "set $1 = (select $2 from") : q;
      const rows = await asRole(claims, (c) => c.query(q1, [JSON.stringify(body), ...f.vals])).then((r) => r.rows);
      return ret ? (single ? one(rows) : rows) : undefined;
    }
    if (req.method === "DELETE") {
      const f = parseFilters(P, 0);
      const rows = await asRole(claims, (c) => c.query(`delete from public."${t}"${f.where}${ret ? " returning " + sel : ""}`, f.vals)).then((r) => r.rows);
      return ret ? rows : undefined;
    }
    throw bad("Methode nicht unterstützt");
  }
  function one(rows) {
    if (rows.length !== 1) { const e = new Error("JSON object requested, multiple (or no) rows returned"); e.status = 406; e.code = "PGRST116"; throw e; }
    return rows[0];
  }

  async function auth(req, url, body) {
    const p = url.pathname.replace(/^\/auth\/v1/, "");
    if (p === "/signup" && req.method === "POST") {
      const email = String(body.email || "").toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw Object.assign(new Error("Unable to validate email address: invalid format"), { status: 400, code: "validation_failed" });
      if (String(body.password || "").length < 6) throw Object.assign(new Error("Password should be at least 6 characters."), { status: 422, code: "weak_password" });
      const ex = await sql("select 1 from auth.users where email = $1", [email]);
      if (ex.rows.length) throw Object.assign(new Error("User already registered"), { status: 422, code: "user_already_exists" });
      const u = { id: randomUUID(), email };
      await sql("insert into auth.users (id, email) values ($1, $2)", [u.id, email]);
      PW.set(email, body.password);
      return session(u);
    }
    if (p === "/token" && req.method === "POST") {
      const gt = url.searchParams.get("grant_type");
      let r;
      if (gt === "password") {
        const email = String(body.email || "").toLowerCase();
        r = await sql("select id, email from auth.users where email = $1", [email]);
        if (!r.rows.length || PW.get(email) !== body.password) throw Object.assign(new Error("Invalid login credentials"), { status: 400, code: "invalid_credentials" });
      } else {
        r = await sql("select id, email from auth.users where id::text = $1", [String(body.refresh_token || "").slice(2)]);
        if (!r.rows.length) throw Object.assign(new Error("Invalid Refresh Token"), { status: 400, code: "refresh_token_not_found" });
      }
      return session(r.rows[0]);
    }
    if (p === "/recover" && req.method === "POST") { RECOVER.push(String(body.email || "").toLowerCase()); return {}; }
    if (p === "/user" && req.method === "PUT") {
      const c = readToken(req.headers.authorization);
      const r = c ? await sql("select id, email from auth.users where id::text = $1", [c.sub]) : { rows: [] };
      if (!r.rows.length) throw Object.assign(new Error("User not found"), { status: 401, code: "user_not_found" });
      if (body.password) {
        if (String(body.password).length < 6) throw Object.assign(new Error("Password should be at least 6 characters."), { status: 422, code: "weak_password" });
        if (PW.get(r.rows[0].email) === body.password) throw Object.assign(new Error("New password should be different from the old password."), { status: 422, code: "same_password" });
        PW.set(r.rows[0].email, body.password);
      }
      return userObj(r.rows[0]);
    }
    if (p === "/user") {
      const c = readToken(req.headers.authorization);
      const r = c ? await sql("select id, email from auth.users where id::text = $1", [c.sub]) : { rows: [] };
      if (!r.rows.length) throw Object.assign(new Error("User not found"), { status: 401, code: "user_not_found" });
      return userObj(r.rows[0]);
    }
    if (p === "/logout") return undefined;
    throw Object.assign(new Error("Nicht nachgebaut: " + p), { status: 404 });
  }
  const PW = new Map(), RECOVER = [];

  const server = http.createServer(async (req, res) => {
    const cors = {
      "access-control-allow-origin": req.headers.origin || "*",
      "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
      "access-control-expose-headers": "content-range",
    };
    if (req.method === "OPTIONS") { res.writeHead(204, cors); res.end(); return; }
    let raw = "";
    for await (const ch of req) raw += ch;
    const url = new URL(req.url, "http://x");
    try {
      const body = raw ? JSON.parse(raw) : undefined;
      const claims = readToken(req.headers.authorization);
      const out = url.pathname.startsWith("/auth/v1") ? await auth(req, url, body || {}) : await rest(req, url, body, claims);
      if (out === undefined) { res.writeHead(204, cors); res.end(); return; }
      res.writeHead(200, { ...cors, "content-type": "application/json" });
      res.end(JSON.stringify(out));
    } catch (e) {
      const status = e.status || (e.code === "42501" ? 403 : e.code === "23505" ? 409 : 400);
      res.writeHead(status, { ...cors, "content-type": "application/json" });
      res.end(JSON.stringify({ code: e.code || "", message: e.message, details: e.detail || null, hint: e.hint || null, msg: e.message, error_code: e.code }));
    }
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  /* Für Tests: Link aus der "Passwort vergessen"-Mail nachbauen */
  const recoveryHash = async (email) => {
    const r = await sql("select id, email from auth.users where email = $1", [email]);
    const ss = session(r.rows[0]);
    return `#access_token=${ss.access_token}&expires_at=${ss.expires_at}&expires_in=3600&refresh_token=${ss.refresh_token}&token_type=bearer&type=recovery`;
  };
  return { url: `http://127.0.0.1:${port}`, sql, recoveryHash, recovered: RECOVER, close: () => Promise.all([new Promise((r) => server.close(r)), pool.end()]) };
}
