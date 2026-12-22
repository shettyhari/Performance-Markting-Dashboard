// Embedded PostgreSQL (PGlite) + PostgREST-compatible /rest/v1/* adapter for local / AI Studio runtime
// when an external PostgREST API_URL is not configured.
const fs = require("fs");
const path = require("path");
const D = require("./_db");
const A = require("./auth");

const ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(ROOT, ".local-pgdata");
const IDENT = /^[a-z_][a-z0-9_]*$/i;

let db = null;
let initPromise = null;
let mutex = Promise.resolve();
let colMeta = {};   // table -> { col -> { data_type, udt_name } }
let rpcMeta = {};   // fn -> { proretset, args: [{ name, type }] }

function serialize(fn) {
  const next = mutex.then(fn, fn);
  mutex = next.catch(() => {});
  return next;
}

function assertIdent(name, label) {
  if (!IDENT.test(String(name || ""))) throw new Error("Invalid " + (label || "identifier") + ": " + name);
  return name;
}

function qIdent(name) {
  return '"' + assertIdent(name) + '"';
}

async function loadMetadata() {
  const cols = await db.query(
    "SELECT table_name, column_name, data_type, udt_name " +
    "FROM information_schema.columns WHERE table_schema = 'public'"
  );
  colMeta = {};
  for (const r of cols.rows) {
    if (!colMeta[r.table_name]) colMeta[r.table_name] = {};
    colMeta[r.table_name][r.column_name] = { data_type: r.data_type, udt_name: r.udt_name };
  }

  const procs = await db.query(
    "SELECT p.proname, p.proretset, p.proargnames, " +
    "  array(SELECT format_type(t, null) FROM unnest(p.proargtypes) WITH ORDINALITY AS x(t, i) ORDER BY i) AS arg_types " +
    "FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace " +
    "WHERE n.nspname = 'public'"
  );
  rpcMeta = {};
  for (const r of procs.rows) {
    const names = Array.isArray(r.proargnames) ? r.proargnames : [];
    const types = Array.isArray(r.arg_types) ? r.arg_types : [];
    const entry = {
      proretset: !!r.proretset,
      args: types.map((t, i) => ({ name: names[i] || "", type: t }))
    };
    if (!rpcMeta[r.proname]) rpcMeta[r.proname] = [];
    rpcMeta[r.proname].push(entry);
  }
}

async function seedDemoData() {
  const uCount = await db.query("SELECT count(*)::int AS c FROM auth.users");
  if (uCount.rows[0].c > 0) return;

  const pwHash = await A.hashPassword("demo1234");
  const insUser = await db.query(
    "INSERT INTO auth.users (email, encrypted_password, email_confirmed_at, confirmation_sent_at, raw_user_meta_data) " +
    "VALUES ('demo@qlarity.online', $1, now(), now(), '{\"full_name\":\"Demo User\"}'::jsonb) " +
    "ON CONFLICT (email) DO NOTHING RETURNING id",
    [pwHash]
  );
  if (!insUser.rows[0]) return;
  const uid = insUser.rows[0].id;

  const claims = JSON.stringify({ sub: uid, role: "authenticated", email: "demo@qlarity.online", tv: 0 });
  const orgId = await db.transaction(async (tx) => {
    await tx.query("SELECT set_config('request.jwt.claims', $1, true)", [claims]);
    await tx.query("SET LOCAL ROLE authenticated");
    const r = await tx.query(
      "SELECT public.create_organization('Acme Demo Co', 'INR', 330, 'TeleCRM', ARRAY['Brand A', 'Brand B']) AS id"
    );
    return r.rows[0].id;
  });

  await db.query("UPDATE public.organizations SET plan = 'business', plan_ends_at = NULL WHERE id = $1", [orgId]);

  const settings = {
    brands: ["Brand A", "Brand B"],
    keywords: [["Brand A", "Brand A"], ["Brand B", "Brand B"]],
    qlStatuses: ["Interested", "Qualified", "Site Visit", "Converted"],
    wonStatuses: ["Converted"],
    dealValue: { "Brand A": 25000, "Brand B": 18000 },
    workHours: { start: 10, end: 21, days: [1, 2, 3, 4, 5, 6] },
    slaMin: 15
  };
  await db.query(
    "UPDATE public.org_settings SET settings = $1::jsonb, updated_by = 'demo@qlarity.online' WHERE org_id = $2",
    [JSON.stringify(settings), orgId]
  );

  const dayStr = (offsetDays) => {
    const d = new Date(Date.now() + 330 * 60000 + offsetDays * 864e5);
    return d.toISOString().slice(0, 10);
  };

  const up = await db.query(
    "INSERT INTO public.uploads (org_id, uploaded_by, meta_files, crm_file, meta_rows, crm_rows, date_from, date_to) " +
    "VALUES ($1, 'demo@qlarity.online', ARRAY['Demo Meta Report.csv'], 'Demo CRM Leads.csv', 42, 36, $2::date, $3::date) RETURNING id",
    [orgId, dayStr(-13), dayStr(0)]
  );
  const uploadId = up.rows[0].id;

  const campaigns = [
    { name: "Lead Gen · Brand A", adset: "Lookalike 2%", ad: "Carousel Offer", brand: "Brand A", spendBase: 4800, resBase: 22, impBase: 14200, clkBase: 280 },
    { name: "Retargeting · Brand A", adset: "Website Visitors 30d", ad: "Testimonial Video", brand: "Brand A", spendBase: 2600, resBase: 14, impBase: 6900, clkBase: 165 },
    { name: "Search Leads · Brand B", adset: "Broad Interest", ad: "Static Offer B", brand: "Brand B", spendBase: 3700, resBase: 16, impBase: 11200, clkBase: 205 }
  ];

  for (let d = -13; d <= 0; d++) {
    const day = dayStr(d);
    for (let ci = 0; ci < campaigns.length; ci++) {
      const c = campaigns[ci];
      const wave = 0.85 + ((Math.abs(d * 7 + ci * 3) % 5) * 0.08);
      const spend = Math.round(c.spendBase * wave);
      const results = Math.max(1, Math.round(c.resBase * wave));
      const imp = Math.round(c.impBase * wave);
      const clk = Math.round(c.clkBase * wave);
      await db.query(
        "INSERT INTO public.meta_ad_rows (org_id, campaign, adset, ad, day, day_end, spend, results, result_indicator, currency, brand, impressions, clicks, reach, upload_id, source_file) " +
        "VALUES ($1, $2, $3, $4, $5::date, $5::date, $6, $7, 'actions:leadgen.other', 'INR', $8, $9, $10, $11, $12, 'Demo Meta Report.csv') " +
        "ON CONFLICT (org_id, campaign, adset, ad, day, day_end) DO NOTHING",
        [orgId, c.name, c.adset, c.ad, day, spend, results, c.brand, imp, clk, Math.round(imp * 0.78), uploadId]
      );
    }
  }

  const statuses = ["Interested", "Follow-up", "Not reachable", "Converted", "Qualified", "Not interested", "New"];
  const owners = ["Aarav Mehta", "Priya Nair", "Rohan Kapoor"];
  const leadIds = [];
  for (let i = 1; i <= 36; i++) {
    const dOff = -((i * 13) % 14);
    const day = dayStr(dOff);
    const c = campaigns[i % campaigns.length];
    const st = statuses[i % statuses.length];
    const isQl = ["Interested", "Qualified", "Site Visit", "Converted"].includes(st);
    const owner = owners[i % owners.length];
    const createdHour = 10 + (i % 9);
    const createdOn = day + " " + String(createdHour).padStart(2, "0") + ":15:00";
    const tatMin = (i % 7 === 0) ? null : 6 + (i % 25);
    const firstCall = tatMin === null ? null : day + " " + String(createdHour).padStart(2, "0") + ":" + String(15 + tatMin).padStart(2, "0") + ":00";
    const lid = "DEMO-" + String(1000 + i);
    leadIds.push({ lid, phone: "98000" + String(10000 + i) });
    await db.query(
      "INSERT INTO public.crm_leads (org_id, lead_id, created_on, lead_source, campaign, adset, ad, status, crm_brand, first_call, owner, manager, brand, is_ql, tat_min, upload_id, source_file, lead_name, phone, email) " +
      "VALUES ($1, $2, $3::timestamp, 'Facebook', $4, $5, $6, $7, $8, $9::timestamp, $10, 'Neha Verma', $8, $11, $12, $13, 'Demo CRM Leads.csv', $14, $15, $16) " +
      "ON CONFLICT (org_id, lead_id) DO NOTHING",
      [orgId, lid, createdOn, c.name, c.adset, c.ad, st, c.brand, firstCall, owner, isQl, tatMin, uploadId, "Sample Lead " + i, "98000" + String(10000 + i), "lead" + i + "@example.test"]
    );
  }
}

async function init() {
  if (db) return db;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const { PGlite } = await import("@electric-sql/pglite");
    const { pgcrypto } = await import("@electric-sql/pglite/contrib/pgcrypto");
    try {
      db = new PGlite(DATA_DIR, { extensions: { pgcrypto } });
      await db.query("SELECT 1");
    } catch (e) {
      console.warn("[localpg] Falling back to in-memory PGlite:", e.message);
      db = new PGlite({ extensions: { pgcrypto } });
    }

    const chk = await db.query("SELECT to_regclass('public.organizations') AS t");
    if (!chk.rows[0].t) {
      for (const f of ["00-platform.sql", "10-schema.sql", "20-auth.sql", "30-platform.sql"]) {
        await db.exec(fs.readFileSync(path.join(ROOT, "db", f), "utf8"));
      }
    }
    await loadMetadata();
    await seedDemoData();
    return db;
  })();
  return initPromise;
}

/* ---------- PostgREST query parsing helpers ---------- */
function splitTopLevel(str, sep) {
  const out = [];
  let cur = "", depth = 0, inQ = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inQ) {
      if (ch === "\\" && i + 1 < str.length) { cur += ch + str[++i]; continue; }
      if (ch === '"') inQ = false;
      cur += ch;
    } else {
      if (ch === '"') { inQ = true; cur += ch; }
      else if (ch === "(" || ch === "{" || ch === "[") { depth++; cur += ch; }
      else if (ch === ")" || ch === "}" || ch === "]") { depth = Math.max(0, depth - 1); cur += ch; }
      else if (ch === sep && depth === 0) { out.push(cur); cur = ""; }
      else cur += ch;
    }
  }
  if (cur !== "" || str.endsWith(sep)) out.push(cur);
  return out;
}

function unquote(s) {
  const t = String(s || "");
  if (t.length >= 2 && t[0] === '"' && t[t.length - 1] === '"') {
    return t.slice(1, -1).replace(/\\(.)/g, "$1");
  }
  return t;
}

function parseArrayLiteral(val) {
  const s = String(val || "").trim();
  if (s.startsWith("[")) {
    try { const arr = JSON.parse(s); return Array.isArray(arr) ? arr.map(String) : []; } catch (e) {}
  }
  if (s.startsWith("{") && s.endsWith("}")) {
    const inner = s.slice(1, -1);
    if (!inner) return [];
    return splitTopLevel(inner, ",").map((x) => unquote(x.trim()));
  }
  return [s];
}

function castExpr(paramSql, meta) {
  if (!meta) return paramSql;
  if (meta.data_type === "jsonb") return paramSql + "::jsonb";
  if (meta.data_type === "ARRAY") return paramSql + "::text[]";
  if (meta.udt_name === "uuid") return paramSql + "::uuid";
  if (meta.udt_name === "date") return paramSql + "::date";
  if (meta.udt_name === "timestamp") return paramSql + "::timestamp";
  if (meta.udt_name === "timestamptz") return paramSql + "::timestamptz";
  if (meta.udt_name === "numeric") return paramSql + "::numeric";
  if (meta.udt_name === "int4") return paramSql + "::integer";
  if (meta.udt_name === "int8") return paramSql + "::bigint";
  if (meta.udt_name === "bool") return paramSql + "::boolean";
  return paramSql;
}

function encodeParam(val, meta) {
  if (val === undefined || val === null) return null;
  if (meta && meta.data_type === "jsonb") return typeof val === "string" ? val : JSON.stringify(val);
  if (meta && meta.data_type === "ARRAY") return Array.isArray(val) ? val : parseArrayLiteral(val);
  return val;
}

function parseSelect(sel, tableCols) {
  const s = String(sel || "*").trim();
  if (!s || s === "*") return "*";
  const parts = splitTopLevel(s, ",").map((p) => p.trim()).filter(Boolean);
  return parts.map((p) => {
    // Support alias:col->key or alias:col->>key (used in api/admin.js)
    const m = /^([a-z_][a-z0-9_]*):([a-z_][a-z0-9_]*)((?:->>?|->)[a-z0-9_']+)$/i.exec(p);
    if (m) {
      const alias = qIdent(m[1]), col = qIdent(m[2]);
      const pathOps = m[3].replace(/(->|->->?|->>)([a-z0-9_']+)/gi, (_, op, k) => " " + op + " '" + k.replace(/^'|'$/g, "").replace(/'/g, "''") + "'");
      return "(" + col + pathOps + ") AS " + alias;
    }
    const colon = p.indexOf(":");
    if (colon > 0) {
      const alias = p.slice(0, colon).trim(), col = p.slice(colon + 1).trim();
      return qIdent(col) + " AS " + qIdent(alias);
    }
    if (!tableCols || tableCols[p]) return qIdent(p);
    return qIdent(p);
  }).join(", ");
}

function buildFilterExpr(col, expr, params, tableCols) {
  let neg = false;
  let rest = String(expr || "");
  if (rest.startsWith("not.")) { neg = true; rest = rest.slice(4); }
  const dot = rest.indexOf(".");
  if (dot < 0) throw new Error("Invalid filter for " + col + ": " + expr);
  const op = rest.slice(0, dot);
  const val = rest.slice(dot + 1);
  const colSql = qIdent(col);
  const meta = tableCols && tableCols[col];

  let sql = "";
  if (op === "eq") {
    params.push(val);
    sql = colSql + " = " + castExpr("$" + params.length, meta);
  } else if (op === "neq") {
    params.push(val);
    sql = colSql + " <> " + castExpr("$" + params.length, meta);
  } else if (op === "gt" || op === "gte" || op === "lt" || op === "lte") {
    const sym = { gt: ">", gte: ">=", lt: "<", lte: "<=" }[op];
    params.push(val);
    sql = colSql + " " + sym + " " + castExpr("$" + params.length, meta);
  } else if (op === "is") {
    const v = val.toLowerCase();
    if (v === "null") sql = colSql + " IS NULL";
    else if (v === "true") sql = colSql + " IS TRUE";
    else if (v === "false") sql = colSql + " IS FALSE";
    else throw new Error("Unsupported is value: " + val);
  } else if (op === "in") {
    const inner = val.startsWith("(") && val.endsWith(")") ? val.slice(1, -1) : val;
    const arr = inner ? splitTopLevel(inner, ",").map((x) => unquote(x.trim())) : [];
    if (!arr.length) {
      sql = "FALSE";
    } else {
      params.push(arr);
      sql = colSql + "::text = ANY($" + params.length + "::text[])";
    }
  } else if (op === "like" || op === "ilike") {
    params.push(val.replace(/\*/g, "%"));
    sql = colSql + " " + (op === "ilike" ? "ILIKE" : "LIKE") + " $" + params.length;
  } else if (op === "cs") {
    if (meta && meta.data_type === "ARRAY") {
      params.push(parseArrayLiteral(val));
      sql = colSql + " @> $" + params.length + "::text[]";
    } else {
      params.push(val);
      sql = colSql + " @> $" + params.length + "::jsonb";
    }
  } else {
    throw new Error("Unsupported filter operator: " + op);
  }
  return neg ? "NOT (" + sql + ")" : sql;
}

function buildLogicGroup(kind, rawVal, params, tableCols) {
  const s = String(rawVal || "").trim();
  const inner = s.startsWith("(") && s.endsWith(")") ? s.slice(1, -1) : s;
  const items = splitTopLevel(inner, ",").map((x) => x.trim()).filter(Boolean);
  if (!items.length) return "TRUE";
  const parts = items.map((item) => {
    if (item.startsWith("or(") || item.startsWith("and(")) {
      const k = item.startsWith("or(") ? "OR" : "AND";
      return buildLogicGroup(k, item.slice(k.length), params, tableCols);
    }
    const dot = item.indexOf(".");
    if (dot < 1) throw new Error("Invalid logic filter: " + item);
    return buildFilterExpr(item.slice(0, dot), item.slice(dot + 1), params, tableCols);
  });
  return "(" + parts.join(" " + kind + " ") + ")";
}

const RESERVED = new Set(["select", "order", "limit", "offset", "on_conflict", "columns"]);

function parseWhere(searchParams, params, tableCols) {
  const clauses = [];
  for (const [k, v] of searchParams.entries()) {
    if (RESERVED.has(k)) continue;
    if (k === "or" || k === "and") {
      clauses.push(buildLogicGroup(k.toUpperCase(), v, params, tableCols));
    } else {
      clauses.push(buildFilterExpr(k, v, params, tableCols));
    }
  }
  return clauses.length ? " WHERE " + clauses.join(" AND ") : "";
}

function parseOrder(orderStr) {
  if (!orderStr) return "";
  const parts = splitTopLevel(orderStr, ",").map((p) => p.trim()).filter(Boolean).map((p) => {
    const segs = p.split(".");
    const col = qIdent(segs[0]);
    let dir = "ASC";
    let nulls = "";
    for (let i = 1; i < segs.length; i++) {
      const s = segs[i].toLowerCase();
      if (s === "desc") dir = "DESC";
      else if (s === "asc") dir = "ASC";
      else if (s === "nullsfirst") nulls = " NULLS FIRST";
      else if (s === "nullslast") nulls = " NULLS LAST";
    }
    return col + " " + dir + nulls;
  });
  return parts.length ? " ORDER BY " + parts.join(", ") : "";
}

function parsePrefer(hdr) {
  const tokens = String(hdr || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return {
    countExact: tokens.includes("count=exact"),
    returnRep: tokens.includes("return=representation"),
    returnMin: tokens.includes("return=minimal"),
    mergeDup: tokens.includes("resolution=merge-duplicates"),
    ignoreDup: tokens.includes("resolution=ignore-duplicates")
  };
}

function parseRange(headers, queryLimit, queryOffset) {
  let limit = queryLimit !== null && queryLimit !== undefined ? Number(queryLimit) : null;
  let offset = queryOffset !== null && queryOffset !== undefined ? Number(queryOffset) : 0;
  const range = String(headers.range || "");
  const m = /^(\d+)-(\d*)$/.exec(range.trim());
  if (m) {
    offset = Number(m[1]);
    if (m[2] !== "") limit = Math.max(0, Number(m[2]) - offset + 1);
  }
  return { limit, offset };
}

function sendJson(res, status, data, extraHeaders) {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-expose-headers", "content-range");
  if (extraHeaders) Object.keys(extraHeaders).forEach((k) => res.setHeader(k, extraHeaders[k]));
  res.end(data === undefined ? "" : JSON.stringify(data));
}

async function runAs(claims, orgId, fn) {
  const role = claims && claims.role ? String(claims.role) : "anon";
  if (!["anon", "authenticated", "service_role"].includes(role)) throw new Error("Invalid role");
  return serialize(() => db.transaction(async (tx) => {
    await tx.query(
      "SELECT set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true)",
      [JSON.stringify(claims || {}), JSON.stringify(orgId ? { "x-org-id": orgId } : {})]
    );
    if (role === "authenticated") {
      await tx.query("SELECT private.check_session()");
    }
    await tx.query("SET LOCAL ROLE " + role);
    return fn(tx);
  }));
}

function pickRpcSig(fnName, argNames) {
  const sigs = rpcMeta[fnName];
  if (!sigs || !sigs.length) return null;
  const want = new Set(argNames);
  // Pick signature where every provided arg matches a named parameter
  return sigs.find((s) => argNames.every((k) => s.args.some((a) => a.name === k))) || sigs[0];
}

async function handle(req, res, rawUrl, rawBody) {
  await init();

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "authorization, apikey, content-type, x-org-id, prefer, range, range-unit, accept");
    res.setHeader("access-control-allow-methods", "GET, HEAD, POST, PATCH, DELETE, OPTIONS");
    res.setHeader("access-control-expose-headers", "content-range");
    return res.end();
  }

  const u = new URL(rawUrl, "http://127.0.0.1");
  const restPath = u.pathname.replace(/^\/rest\/v1\/?/, "");
  const headers = req.headers || {};
  const authHdr = String(headers.authorization || "");
  let claims = {};
  if (authHdr.toLowerCase().startsWith("bearer ")) {
    const tok = authHdr.slice(7).trim();
    if (tok && tok !== "own-login") {
      const verified = D.jwtVerify(tok);
      if (!verified) return sendJson(res, 401, { message: "JWT expired or invalid" });
      claims = verified;
    }
  }
  const orgId = String(headers["x-org-id"] || "");
  const prefer = parsePrefer(headers.prefer);
  const acceptObj = String(headers.accept || "").includes("application/vnd.pgrst.object+json");

  let parsedBody = null;
  if (rawBody) {
    try { parsedBody = JSON.parse(rawBody); } catch (e) { return sendJson(res, 400, { message: "Invalid JSON body" }); }
  }

  try {
    // RPC call: /rest/v1/rpc/<fn>
    if (restPath.startsWith("rpc/")) {
      const fnName = assertIdent(restPath.slice(4).split("/")[0], "function");
      const argsObj = parsedBody && typeof parsedBody === "object" && !Array.isArray(parsedBody) ? parsedBody : {};
      for (const [k, v] of u.searchParams.entries()) {
        if (!RESERVED.has(k) && !(k in argsObj)) argsObj[k] = v;
      }
      const keys = Object.keys(argsObj).map((k) => assertIdent(k, "argument"));
      const sig = pickRpcSig(fnName, keys);
      if (!sig) return sendJson(res, 404, { message: "Function not found: " + fnName });

      const params = [];
      const argSql = keys.map((k) => {
        const metaArg = sig.args.find((a) => a.name === k);
        let val = argsObj[k];
        if (metaArg && metaArg.type === "jsonb" && val !== null && val !== undefined && typeof val !== "string") {
          val = JSON.stringify(val);
        }
        params.push(val);
        const cast = metaArg && metaArg.type ? "::" + metaArg.type : "";
        return qIdent(k) + " => $" + params.length + cast;
      }).join(", ");

      const callSql = "public." + qIdent(fnName) + "(" + argSql + ")";
      const out = await runAs(claims, orgId, async (tx) => {
        if (sig.proretset) {
          const sel = parseSelect(u.searchParams.get("select"), null);
          const ord = parseOrder(u.searchParams.get("order"));
          const { limit, offset } = parseRange(headers, u.searchParams.get("limit"), u.searchParams.get("offset"));
          let sql = "SELECT " + sel + " FROM " + callSql + ord;
          if (limit !== null && isFinite(limit)) sql += " LIMIT " + Math.max(0, Math.floor(limit));
          if (offset > 0 && isFinite(offset)) sql += " OFFSET " + Math.max(0, Math.floor(offset));
          const r = await tx.query(sql, params);
          return { set: true, rows: r.rows };
        }
        const r = await tx.query("SELECT " + callSql + " AS v", params);
        return { set: false, val: r.rows[0] ? r.rows[0].v : null };
      });

      if (out.set) {
        if (acceptObj) {
          if (out.rows.length !== 1) return sendJson(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" });
          return sendJson(res, 200, out.rows[0]);
        }
        return sendJson(res, 200, out.rows);
      }
      return sendJson(res, 200, out.val);
    }

    // Table / View call: /rest/v1/<table>
    const table = assertIdent(restPath.split("/")[0], "table");
    const tableCols = colMeta[table];
    if (!tableCols) return sendJson(res, 404, { message: "Table or view not found: " + table });
    const tableSql = "public." + qIdent(table);

    if (req.method === "GET" || req.method === "HEAD") {
      const sel = parseSelect(u.searchParams.get("select"), tableCols);
      const params = [];
      const whereSql = parseWhere(u.searchParams, params, tableCols);
      const ordSql = parseOrder(u.searchParams.get("order"));
      const { limit, offset } = parseRange(headers, u.searchParams.get("limit"), u.searchParams.get("offset"));

      const result = await runAs(claims, orgId, async (tx) => {
        let total = null;
        if (prefer.countExact || req.method === "HEAD") {
          const cr = await tx.query("SELECT count(*)::int AS total FROM " + tableSql + whereSql, params);
          total = cr.rows[0].total;
        }
        if (req.method === "HEAD") return { rows: [], total };
        let sql = "SELECT " + sel + " FROM " + tableSql + whereSql + ordSql;
        if (limit !== null && isFinite(limit)) sql += " LIMIT " + Math.max(0, Math.floor(limit));
        if (offset > 0 && isFinite(offset)) sql += " OFFSET " + Math.max(0, Math.floor(offset));
        const r = await tx.query(sql, params);
        return { rows: r.rows, total };
      });

      const respHeaders = {};
      if (result.total !== null) {
        respHeaders["content-range"] = result.rows.length
          ? `${offset}-${offset + result.rows.length - 1}/${result.total}`
          : `*/${result.total}`;
      }
      if (req.method === "HEAD") {
        res.statusCode = 200;
        Object.keys(respHeaders).forEach((k) => res.setHeader(k, respHeaders[k]));
        res.setHeader("access-control-allow-origin", "*");
        res.setHeader("access-control-expose-headers", "content-range");
        return res.end();
      }
      if (acceptObj) {
        if (result.rows.length !== 1) {
          return sendJson(res, 406, { code: "PGRST116", details: `The result contains ${result.rows.length} rows`, message: "JSON object requested, multiple (or no) rows returned" }, respHeaders);
        }
        return sendJson(res, 200, result.rows[0], respHeaders);
      }
      return sendJson(res, 200, result.rows, respHeaders);
    }

    if (req.method === "POST") {
      const rowsIn = Array.isArray(parsedBody) ? parsedBody : (parsedBody ? [parsedBody] : []);
      if (!rowsIn.length) return sendJson(res, 201, prefer.returnRep ? [] : undefined);

      const keysSet = new Set();
      for (const row of rowsIn) {
        if (row && typeof row === "object") Object.keys(row).forEach((k) => keysSet.add(assertIdent(k, "column")));
      }
      const cols = Array.from(keysSet);
      const params = [];
      const valuesSql = rowsIn.map((row) => {
        const tuple = cols.map((c) => {
          if (!Object.prototype.hasOwnProperty.call(row, c) || row[c] === undefined) return "DEFAULT";
          const meta = tableCols[c];
          params.push(encodeParam(row[c], meta));
          return castExpr("$" + params.length, meta);
        });
        return "(" + tuple.join(", ") + ")";
      }).join(", ");

      let conflictSql = "";
      const onConflictRaw = u.searchParams.get("on_conflict");
      if (prefer.mergeDup || prefer.ignoreDup || onConflictRaw) {
        const conflictCols = onConflictRaw
          ? onConflictRaw.split(",").map((c) => qIdent(c.trim()))
          : [];
        const target = conflictCols.length ? " (" + conflictCols.join(", ") + ")" : "";
        if (prefer.ignoreDup || !conflictCols.length) {
          conflictSql = " ON CONFLICT" + target + " DO NOTHING";
        } else {
          const conflictSet = new Set(onConflictRaw.split(",").map((c) => c.trim()));
          const updCols = cols.filter((c) => !conflictSet.has(c));
          if (updCols.length) {
            conflictSql = " ON CONFLICT" + target + " DO UPDATE SET " +
              updCols.map((c) => qIdent(c) + " = EXCLUDED." + qIdent(c)).join(", ");
          } else {
            conflictSql = " ON CONFLICT" + target + " DO NOTHING";
          }
        }
      }

      const sel = parseSelect(u.searchParams.get("select"), tableCols);
      const retSql = prefer.returnRep ? " RETURNING " + sel : "";
      const sql = "INSERT INTO " + tableSql + " (" + cols.map(qIdent).join(", ") + ") VALUES " + valuesSql + conflictSql + retSql;
      const inserted = await runAs(claims, orgId, (tx) => tx.query(sql, params));

      if (prefer.returnRep) {
        if (acceptObj) {
          if (inserted.rows.length !== 1) return sendJson(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" });
          return sendJson(res, 201, inserted.rows[0]);
        }
        return sendJson(res, 201, inserted.rows);
      }
      res.statusCode = 201;
      res.setHeader("access-control-allow-origin", "*");
      return res.end();
    }

    if (req.method === "PATCH") {
      if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
        return sendJson(res, 400, { message: "PATCH expects a JSON object" });
      }
      const cols = Object.keys(parsedBody).map((k) => assertIdent(k, "column"));
      if (!cols.length) return sendJson(res, 204);
      const params = [];
      const setSql = cols.map((c) => {
        const meta = tableCols[c];
        params.push(encodeParam(parsedBody[c], meta));
        return qIdent(c) + " = " + castExpr("$" + params.length, meta);
      }).join(", ");
      const whereSql = parseWhere(u.searchParams, params, tableCols);
      const sel = parseSelect(u.searchParams.get("select"), tableCols);
      const retSql = prefer.returnRep ? " RETURNING " + sel : "";
      const sql = "UPDATE " + tableSql + " SET " + setSql + whereSql + retSql;
      const updated = await runAs(claims, orgId, (tx) => tx.query(sql, params));

      if (prefer.returnRep) {
        if (acceptObj) {
          if (updated.rows.length !== 1) return sendJson(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned" });
          return sendJson(res, 200, updated.rows[0]);
        }
        return sendJson(res, 200, updated.rows);
      }
      res.statusCode = 204;
      res.setHeader("access-control-allow-origin", "*");
      return res.end();
    }

    if (req.method === "DELETE") {
      const params = [];
      const whereSql = parseWhere(u.searchParams, params, tableCols);
      const sel = parseSelect(u.searchParams.get("select"), tableCols);
      const retSql = prefer.returnRep ? " RETURNING " + sel : "";
      const sql = "DELETE FROM " + tableSql + whereSql + retSql;
      const deleted = await runAs(claims, orgId, (tx) => tx.query(sql, params));

      if (prefer.returnRep) return sendJson(res, 200, deleted.rows);
      res.statusCode = 204;
      res.setHeader("access-control-allow-origin", "*");
      return res.end();
    }

    return sendJson(res, 405, { message: "Method not allowed" });
  } catch (e) {
    const code = e && e.code ? String(e.code) : "";
    const status = code === "PT401" ? 401 : code === "42501" ? 403 : 400;
    return sendJson(res, status, { message: (e && e.message) || String(e), code: code || undefined });
  }
}

module.exports = { init, handle };
