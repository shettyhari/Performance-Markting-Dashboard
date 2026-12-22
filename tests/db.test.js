// Database test: db/00-platform.sql + db/10-schema.sql in PGlite (real Postgres compiled to WebAssembly), then the workspace isolation
// checks, run the way PostgREST runs them: per request, a transaction with the JWT claims and headers set and the JWT's role switched on.
// Run: node tests/db.test.js   (needs the @electric-sql/pglite dev dependency; no network, nothing kept)
const fs = require("fs"), path = require("path"), assert = require("assert");

let passed = 0; const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const sql = (f) => fs.readFileSync(path.join(__dirname, "..", "db", f), "utf8");
const U = { alice: "aaaaaaaa-0000-4000-8000-00000000000a", bob: "bbbbbbbb-0000-4000-8000-00000000000b", carol: "cccccccc-0000-4000-8000-00000000000c" };
const EMAIL = { alice: "alice@alpha.example", bob: "bob@beta.example", carol: "carol@alpha.example" };
let db, A, B;

/* one PostgREST-style request: claims + headers + role, inside a transaction */
async function as(who, org, fn) {
  return db.transaction(async (tx) => {
    const claims = who === "service" ? { role: "service_role" } : { sub: U[who], role: "authenticated", email: EMAIL[who] };
    await tx.query("select set_config('request.jwt.claims', $1, true), set_config('request.headers', $2, true)", [JSON.stringify(claims), JSON.stringify(org ? { "x-org-id": org } : {})]);
    await tx.query("set local role " + (who === "service" ? "service_role" : "authenticated"));
    return fn(tx);
  });
}
const count = async (tx, q, p) => Number((await tx.query("select count(*)::int as n from (" + q + ") x", p || [])).rows[0].n);
async function fails(p) { try { await p; return false; } catch (e) { return true; } }

test("both SQL files install cleanly, twice (safe to re-run)", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { pgcrypto } = await import("@electric-sql/pglite/contrib/pgcrypto");
  db = new PGlite({ extensions: { pgcrypto } });
  for (let i = 0; i < 2; i++) { await db.exec(sql("00-platform.sql")); await db.exec(sql("10-schema.sql")); await db.exec(sql("20-auth.sql")); }
  await db.query("insert into auth.users (id, email, encrypted_password, email_confirmed_at, confirmation_sent_at) values ($1, $2, 'x', now(), now()), ($3, $4, 'x', now(), now()), ($5, $6, 'x', now(), null)",
    [U.alice, EMAIL.alice, U.bob, EMAIL.bob, U.carol, EMAIL.carol]);
});
test("a confirmed user creates a workspace and becomes its admin; data, token and key stay in it", async () => {
  A = (await as("alice", null, (tx) => tx.query("select public.create_organization('Alpha Co', 'INR', 330, 'CRM', array['A1']) as id"))).rows[0].id;
  await as("alice", A, async (tx) => {
    await tx.query("insert into public.crm_leads (lead_id, created_on, status, brand) values ('L-A1', now(), 'New', 'A1')");
    await tx.query("insert into public.org_members (org_id, email, role, invited_by) values ($1, $2, 'viewer', $3)", [A, EMAIL.carol, EMAIL.alice]);
    assert.strictEqual(await count(tx, "select 1 from public.crm_leads"), 1);
    assert.ok(/^lp_api_/.test((await tx.query("select public.create_api_key('api', 'test') as k")).rows[0].k));
    await tx.query("select public.set_org_secret('meta_access_token', 'TEST-TOKEN-1234')");
    assert.strictEqual((await tx.query("select last4 from public.org_secrets")).rows[0].last4, "1234");
    // a second TeleCRM workspace keeps its token as crm_api_key_<id>; other made-up names stay refused
    assert.strictEqual((await tx.query("select public.set_org_secret('crm_api_key_2', 'TELE-TWO-5678') as r")).rows[0].r, "saved");
    assert.strictEqual((await tx.query("select last4 from public.org_secrets where key = 'crm_api_key_2'")).rows[0].last4, "5678");
    assert.strictEqual((await tx.query("select public.set_org_secret('crm_api_key_2', '') as r")).rows[0].r, "cleared");
    for (const k of ["alert_tg_token", "alert_wa_key", "alert_webhook_url"])   // alert channels (Settings › Alerts)
    { assert.strictEqual((await tx.query("select public.set_org_secret($1, 'ALERT-KEY-9999') as r", [k])).rows[0].r, "saved", k);
      assert.strictEqual((await tx.query("select public.set_org_secret($1, '') as r", [k])).rows[0].r, "cleared", k); }
    for (const bad of ["crm_api_key_", "crm_api_key_X", "crm_api_key_2;drop", "crm_api_key_12345678901234567", "crm_token"])
      assert.ok(await fails(tx.query("savepoint s").then(() => tx.query("select public.set_org_secret($1, 'v')", [bad])).finally(() => tx.query("rollback to savepoint s"))), bad);
  });
  B = (await as("bob", null, (tx) => tx.query("select public.create_organization('Beta Ltd', 'AED', 240, 'Zoho', array['B1']) as id"))).rows[0].id;
});
test("another workspace's member gets nothing from Alpha, even claiming Alpha's id", async () => {
  await as("bob", A, async (tx) => {
    for (const t of ["crm_leads", "org_members", "org_secrets", "org_settings", "uploads", "data_days"]) assert.strictEqual(await count(tx, "select 1 from public." + t), 0, t);
    assert.strictEqual(await count(tx, "select 1 from public.organizations where id = $1", [A]), 0);
    assert.strictEqual(await count(tx, "select 1 from public.my_orgs()"), 1);
  });
});
test("…and can't write to it, set its tokens, create its keys or run its functions", async () => {
  const blocked = async (q, p) => assert.ok(await fails(as("bob", A, (tx) => tx.query(q, p || []))), q);
  await blocked("insert into public.crm_leads (lead_id, org_id, status) values ('X', $1, 'x')", [A]);
  await blocked("select public.set_org_secret('meta_access_token', 'X')");
  await blocked("select public.create_api_key('api', 'x')");
  await blocked("select public.lead_keys(array['x'])");
  await blocked("select public.meta_replace_days('[{\"c\":\"x\",\"d\":\"2026-10-01\"}]')");
  await blocked("select public.refresh_lead_dupes()");
  await blocked("select public.get_org_secret($1, 'meta_access_token')", [A]);
  await blocked("select * from public.alert_log");
  await blocked("select * from vault.decrypted_secrets");
  await blocked("select * from auth.users");
  await as("bob", A, async (tx) => {
    assert.strictEqual((await tx.query("update public.crm_leads set status = 'hacked'")).affectedRows || 0, 0);
    assert.strictEqual(await count(tx, "select 1 from public.owner_name_map(array['x@y.z'])"), 0);
  });
  assert.ok(await fails(as("bob", B, (tx) => tx.query("insert into public.crm_leads (lead_id, org_id, status) values ('Y', $1, 'x')", [A]))), "row claiming Alpha from Beta");
  const tok = await as("service", A, (tx) => tx.query("select public.get_org_secret($1, 'meta_access_token') as v", [A]));
  assert.strictEqual(tok.rows[0].v, "TEST-TOKEN-1234", "only the server reads the token back, decrypted");
});
test("column grants: key hashes unreadable; admins can't switch a workspace off or change its public id", async () => {
  await as("alice", A, async (tx) => { assert.ok(await fails(tx.query("select key_hash from public.org_api_keys"))); });
  assert.ok(await fails(as("alice", A, (tx) => tx.query("update public.organizations set active = false where id = $1", [A]))));
  assert.ok(await fails(as("alice", A, (tx) => tx.query("update public.organizations set public_id = 'x' where id = $1", [A]))));
  await as("alice", A, (tx) => tx.query("update public.organizations set name = 'Alpha Company' where id = $1", [A]));
});
test("an invite counts only after the email is proven; then the viewer reads but can't write", async () => {
  await as("carol", A, async (tx) => {
    assert.strictEqual(await count(tx, "select 1 from public.crm_leads"), 0);
    assert.strictEqual((await tx.query("select public.accept_invites() as n")).rows[0].n, 0);
  });
  await db.query("update auth.users set confirmation_sent_at = now() where id = $1", [U.carol]);
  await as("carol", A, async (tx) => {
    assert.strictEqual((await tx.query("select public.accept_invites() as n")).rows[0].n, 1);
    assert.strictEqual(await count(tx, "select 1 from public.crm_leads"), 1);
  });
  assert.ok(await fails(as("carol", A, (tx) => tx.query("insert into public.crm_leads (lead_id, status) values ('C', 'x')"))));
});
test("the last admin can't be removed; people's changes are logged", async () => {
  assert.ok(await fails(as("alice", A, (tx) => tx.query("delete from public.org_members where email = $1", [EMAIL.alice]))));
  await as("alice", A, async (tx) => assert.ok(await count(tx, "select 1 from public.change_log") >= 2));
});
test("owners: the creator is owner; an admin who isn't can't touch AI settings, AI keys or owners", async () => {
  const mine = async (who, org) => (await as(who, null, (tx) => tx.query("select name, role, is_owner from public.my_orgs()"))).rows.filter((r) => r.name === org)[0];
  assert.strictEqual((await mine("alice", "Alpha Company")).is_owner, true);
  await as("alice", A, (tx) => tx.query("update public.org_members set role = 'admin' where email = $1", [EMAIL.carol]));
  const c = await mine("carol", "Alpha Company"); assert.strictEqual(c.role, "admin"); assert.strictEqual(c.is_owner, false);
  const blocked = async (q, p) => assert.ok(await fails(as("carol", A, (tx) => tx.query(q, p || []))), q);
  await blocked("select public.set_ai_config(true, 'openai', 'x', '')");
  await blocked("select public.set_org_secret('ai_openai_key', 'sk-test-1234')");
  await blocked("select public.set_member_owner($1, true)", [EMAIL.carol]);
  await blocked("update public.org_members set is_owner = true where email = $1", [EMAIL.carol]);
  await blocked("update public.org_members set role = 'viewer' where email = $1", [EMAIL.alice]);
  await blocked("delete from public.org_members where email = $1", [EMAIL.alice]);
  await blocked("insert into public.org_members (org_id, email, role, is_owner) values ($1, 'x@alpha.example', 'admin', true)", [A]);
  await as("carol", A, (tx) => tx.query("select public.set_org_secret('meta_capi_token', 'CAPI-5678')"));   // admins still manage the other tokens
  assert.strictEqual(await as("carol", A, (tx) => count(tx, "select 1 from public.org_ai_config")), 0);
});
test("owners: AI settings and keys; members see only on/off, provider and model; private addresses refused", async () => {
  await as("alice", A, async (tx) => {
    await tx.query("select public.set_org_secret('ai_openai_key', 'sk-test-9999')");
    await tx.query("select public.set_ai_config(true, 'openai', 'model-a', 'https://ignored.example')");
    assert.deepStrictEqual((await tx.query("select enabled, provider, model, base_url from public.org_ai_config")).rows[0], { enabled: true, provider: "openai", model: "model-a", base_url: "" });
  });
  for (const u of ["http://api.example.com/v1", "https://localhost/v1", "https://10.0.0.5/v1", "https://192.168.1.2", "https://169.254.169.254/latest"])
    assert.ok(await fails(as("alice", A, (tx) => tx.query("select public.set_ai_config(true, 'compatible', 'm', $1)", [u]))), u);
  await as("alice", A, (tx) => tx.query("select public.set_ai_config(true, 'compatible', 'm', 'https://openrouter.ai/api/v1')"));
  assert.deepStrictEqual((await as("carol", A, (tx) => tx.query("select * from public.ai_status()"))).rows[0], { enabled: true, provider: "compatible", model: "m" });
  assert.strictEqual(await as("bob", A, (tx) => count(tx, "select 1 from public.ai_status()")), 0, "another workspace sees nothing");
  const k = await as("service", A, (tx) => tx.query("select public.get_org_secret($1, 'ai_openai_key') as v", [A]));
  assert.strictEqual(k.rows[0].v, "sk-test-9999", "only the server reads the AI key back");
});
test("owners: an owner makes another admin owner; the last owner can't step down or leave", async () => {
  await as("alice", A, (tx) => tx.query("select public.set_member_owner($1, true)", [EMAIL.carol]));
  await as("carol", A, (tx) => tx.query("select public.set_ai_config(false, 'anthropic', '', '')"));
  await as("carol", A, (tx) => tx.query("select public.set_member_owner($1, false)", [EMAIL.alice]));
  assert.ok(await fails(as("carol", A, (tx) => tx.query("select public.set_member_owner($1, false)", [EMAIL.carol]))), "last owner");
  assert.ok(await fails(as("carol", A, (tx) => tx.query("update public.org_members set role = 'editor' where email = $1", [EMAIL.carol]))), "owner stays admin");
  await as("carol", A, (tx) => tx.query("select public.set_member_owner($1, true)", [EMAIL.alice]));
});
test("workspaces from before owners: re-running the schema makes their first admin owner", async () => {
  const o = (await db.query("insert into public.organizations (name) values ('Old Co') returning id")).rows[0].id;
  await db.query("insert into public.org_members (org_id, email, role, created_at) values ($1, 'first@old.example', 'admin', now() - interval '1 day'), ($1, 'second@old.example', 'admin', now())", [o]);
  await db.exec(sql("10-schema.sql"));
  const r = (await db.query("select email from public.org_members where org_id = $1 and is_owner", [o])).rows.map((x) => x.email);
  assert.deepStrictEqual(r, ["first@old.example"]);
});
test("server role with a workspace header: monitoring numbers for that workspace only", async () => {
  await as("service", A, async (tx) => assert.strictEqual(await count(tx, "select 1 from public.alerts_brand_daily(current_date - 1)"), 1));
  await as("service", B, async (tx) => assert.strictEqual(await count(tx, "select 1 from public.alerts_brand_daily(current_date - 1)"), 0));
});

/* ---------- plans ---------- */
const DBJS = (() => { process.env.API_URL = process.env.API_URL || "https://db.test"; process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret-" + "p".repeat(40); return require("../api/_db"); })();
const setPlan = (org, plan, ends) => db.query("update public.organizations set plan = $2, plan_ends_at = $3 where id = $1", [org, plan, ends || null]);
const settingsOf = async (org) => (await db.query("select settings from public.org_settings where org_id = $1", [org])).rows[0].settings;
test("plans: the limits in the database and in api/_db.js are the same", async () => {
  for (const plan of ["trial", "starter", "growth", "business", "agency", "custom"])
    assert.deepStrictEqual((await db.query("select private.plan_limits($1) as l", [plan])).rows[0].l, DBJS.PLANS[plan], plan);
});
test("plans: a new workspace starts a 14-day trial; my_orgs shows the plan; one trial workspace per login", async () => {
  const r = (await db.query("select plan, plan_ends_at from public.organizations where id = $1", [A])).rows[0];
  assert.strictEqual(r.plan, "trial");
  const days = (new Date(r.plan_ends_at) - Date.now()) / 864e5; assert.ok(days > 13.9 && days <= 14, String(days));
  const mine = (await as("alice", null, (tx) => tx.query("select plan, plan_expired, plan_limits from public.my_orgs() where id = $1", [A]))).rows[0];
  assert.strictEqual(mine.plan, "trial"); assert.strictEqual(mine.plan_expired, false); assert.strictEqual(mine.plan_limits.label, "Free trial");
  await assert.rejects(as("alice", null, (tx) => tx.query("select public.create_organization('Alpha Two')")), /Free trial plan includes 1 workspace\./);
});
test("plans: Starter / Growth limit brands and ticked ad accounts; going down is always allowed", async () => {
  await setPlan(A, "starter");
  const base = await settingsOf(A);
  const save = (st) => as("alice", A, (tx) => tx.query("update public.org_settings set settings = $1 where org_id = $2", [JSON.stringify(st), A]));
  await save(Object.assign({}, base, { brands: ["A1"] }));
  await assert.rejects(save(Object.assign({}, base, { brands: ["A1", "A2"] })), /Starter plan includes 1 brand\./);
  const acc = (n, on) => Array.from({ length: n }, (_, i) => ({ id: "act_" + i, name: "Acc " + i, on }));
  await save(Object.assign({}, base, { brands: ["A1"], metaAccounts: acc(2, true), googleAccounts: acc(5, false) }));   // unticked Google accounts don't count
  await assert.rejects(save(Object.assign({}, base, { brands: ["A1"], metaAccounts: acc(3, true) })), /Starter plan includes 2 connected ad accounts/);
  await setPlan(A, "growth");
  await save(Object.assign({}, base, { brands: ["A1"], metaAccounts: acc(2, true), googleAccounts: [{ id: "1", name: "G", on: true }] }));
  await setPlan(A, "starter");   // now above Starter (3 accounts): still works, can go down, can't go up
  await save(Object.assign({}, base, { brands: ["A1"], metaAccounts: acc(2, true), googleAccounts: [{ id: "1", name: "G", on: true }], other: 1 }));
  await save(Object.assign({}, base, { brands: ["A1"], metaAccounts: acc(1, true), googleAccounts: [] }));
  await setPlan(A, "business");
  await save(Object.assign({}, base, { brands: ["A1", "A2", "A3"], metaAccounts: acc(9, true) }));
  await save(base);
});
test("plans: an ended plan makes the workspace read-only for everyone; renewing restores it", async () => {
  await setPlan(A, "growth", new Date(Date.now() - 864e5).toISOString());
  const mine = (await as("alice", null, (tx) => tx.query("select role, plan_expired from public.my_orgs() where id = $1", [A]))).rows[0];
  assert.strictEqual(mine.role, "viewer"); assert.strictEqual(mine.plan_expired, true);
  await as("alice", A, async (tx) => assert.ok(await count(tx, "select 1 from public.crm_leads") >= 1, "data still readable"));
  assert.ok(await fails(as("alice", A, (tx) => tx.query("insert into public.crm_leads (lead_id, created_on, status, brand) values ('L-ENDED', now(), 'New', 'A1')"))), "no writes");
  assert.ok(await fails(as("alice", A, (tx) => tx.query("select public.set_org_secret('meta_access_token', 'X-1234')"))), "no token changes");
  await assert.rejects(as("alice", null, (tx) => tx.query("select public.create_organization('Alpha Again')")), /has ended/);   // no fresh trial after one ends
  await setPlan(A, "growth", new Date(Date.now() + 30 * 864e5).toISOString());
  assert.strictEqual((await as("alice", null, (tx) => tx.query("select role from public.my_orgs() where id = $1", [A]))).rows[0].role, "admin");
});
test("plans: an Agency owner's new workspace is on the Agency plan, up to 15", async () => {
  await setPlan(A, "agency", new Date(Date.now() + 365 * 864e5).toISOString());
  const c = (await as("alice", null, (tx) => tx.query("select public.create_organization('Client One', 'INR', 330, 'CRM', array['C1','C2']) as id"))).rows[0].id;
  const r = (await db.query("select plan, plan_ends_at from public.organizations where id = $1", [c])).rows[0];
  assert.strictEqual(r.plan, "agency"); assert.strictEqual(String(r.plan_ends_at), String((await db.query("select plan_ends_at from public.organizations where id = $1", [A])).rows[0].plan_ends_at));
  await db.query("delete from public.organizations where id = $1", [c]);
  await setPlan(A, "trial", new Date(Date.now() + 14 * 864e5).toISOString());
});

test("plans: workspaces that existed before plans get Custom (no limits, no end date) when the schema is applied", async () => {
  await db.exec("alter table public.organizations drop constraint if exists organizations_plan_check; alter table public.organizations drop column plan; alter table public.organizations drop column plan_ends_at");
  await db.exec(sql("10-schema.sql"));
  const r = (await db.query("select distinct plan, plan_ends_at from public.organizations")).rows;
  assert.deepStrictEqual(r, [{ plan: "custom", plan_ends_at: null }]);
  assert.strictEqual((await db.query("select column_default from information_schema.columns where table_name = 'organizations' and column_name = 'plan'")).rows[0].column_default, "'trial'::text");
});

test("gads_offline_events & call_events: columns, indexes, idempotent re-run, and server-only RLS isolation", async () => {
  const cols = async (t) => (await db.query("select column_name from information_schema.columns where table_schema = 'public' and table_name = $1 order by ordinal_position", [t])).rows.map((r) => r.column_name);
  assert.deepStrictEqual(await cols("gads_offline_events"), [
    "id", "org_id", "lead_id", "stage", "brand", "campaign", "customer_id", "conversion_action", "event_name",
    "gclid", "status", "detail", "conversion_time", "sent_at", "attempts", "adjusted_value", "adjusted_at", "adjustment_status", "created_at"
  ]);
  assert.deepStrictEqual(await cols("call_events"), [
    "id", "org_id", "call_id", "vid", "phone_key", "brand", "campaign", "gclid", "fbclid", "utm_source",
    "utm_medium", "utm_campaign", "duration_sec", "disposition", "direction", "recording_url", "started_at", "created_at"
  ]);
  const idxs = (await db.query("select indexname from pg_indexes where schemaname = 'public' and tablename in ('gads_offline_events', 'call_events')")).rows.map((r) => r.indexname);
  for (const ix of ["gads_offline_events_key", "gads_offline_events_created", "call_events_key", "call_events_phone", "call_events_started"])
    assert.ok(idxs.includes(ix), "missing index " + ix);
  const rls = (await db.query("select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and relname in ('gads_offline_events', 'call_events') order by relname")).rows;
  assert.deepStrictEqual(rls, [{ relname: "call_events", relrowsecurity: true }, { relname: "gads_offline_events", relrowsecurity: true }]);

  // service_role writes per workspace; unique keys scope by org_id
  await as("service", A, async (tx) => {
    await tx.query("insert into public.gads_offline_events (org_id, lead_id, stage, status, gclid) values ($1, 'L1', 'ql', 'sent', 'g-a')", [A]);
    await tx.query("insert into public.call_events (org_id, call_id, phone_key, duration_sec) values ($1, 'C1', 'pk-a', 42)", [A]);
  });
  await as("service", B, async (tx) => {
    await tx.query("insert into public.gads_offline_events (org_id, lead_id, stage, status, gclid) values ($1, 'L1', 'ql', 'pending', 'g-b')", [B]);
    await tx.query("insert into public.call_events (org_id, call_id, phone_key, duration_sec) values ($1, 'C1', 'pk-b', 15)", [B]);
  });
  assert.ok(await fails(as("service", A, (tx) => tx.query("insert into public.gads_offline_events (org_id, lead_id, stage, status) values ($1, 'L1', 'ql', 'sent')", [A]))), "duplicate (org_id, lead_id, stage) blocked");
  assert.ok(await fails(as("service", A, (tx) => tx.query("insert into public.call_events (org_id, call_id) values ($1, 'C1')", [A]))), "duplicate (org_id, call_id) blocked");

  // re-running schema is non-destructive and keeps existing rows
  await db.exec(sql("10-schema.sql"));
  assert.strictEqual(await count(db, "select 1 from public.gads_offline_events where org_id = $1", [A]), 1);
  assert.strictEqual(await count(db, "select 1 from public.call_events where org_id = $1", [B]), 1);

  // authenticated users (even workspace owner or cross-tenant user) cannot read or write server-only tables directly
  for (const who of ["alice", "bob"]) {
    for (const q of [
      "select * from public.gads_offline_events",
      "select * from public.call_events",
      "insert into public.gads_offline_events (org_id, lead_id, stage, status) values ($1, 'L2', 'ql', 'sent')",
      "insert into public.call_events (org_id, call_id) values ($1, 'C2')",
      "update public.gads_offline_events set status = 'hacked' where org_id = $1",
      "delete from public.call_events where org_id = $1"
    ]) {
      const p = q.includes("$1") ? [A] : [];
      assert.ok(await fails(as(who, A, (tx) => tx.query(q, p))), who + ": " + q);
    }
  }
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; console.log("✓ " + name); } catch (e) { console.log("✗ " + name + "\n   " + (e && e.message || e)); }
  }
  console.log("\n" + passed + "/" + tests.length + " passed");
  if (passed !== tests.length) process.exit(1);
  process.exit(0);
})();
