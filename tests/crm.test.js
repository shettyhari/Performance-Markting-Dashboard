// CRM integration tests: direct CRM sync, lead ingestion, auto-sync schedules, and endpoints.
process.env.API_URL = "https://db.test";
process.env.JWT_SECRET = "test-secret-" + "x".repeat(40);
const test = require("node:test");
const assert = require("node:assert");
const DB = require("../api/_db");
const CRMLib = require("../api/_crmlib");

const ORG = { id: "00000000-0000-4000-8000-0000000000aa", public_id: "abcdef012345abcdef", name: "Test Co", crm_name: "TeleCRM", currency: "INR", tz_offset_min: 330, active: true };

test("CRM library: flat() parses flat, TeleCRM API, and HubSpot formats", () => {
  // Flat lead
  const flatLead = { "Lead id": "L101", "Phone": "9876543210", "Email": "user@example.com", "Status": "Interested", "Created On": "2026-10-15 14:30:00" };
  const res1 = CRMLib.flat(flatLead);
  assert.strictEqual(res1.leadid[1], "L101");
  assert.strictEqual(res1.phone[1], "9876543210");
  assert.strictEqual(res1.status[1], "Interested");

  // TeleCRM format
  const teleLead = { id: "T202", fields: { "Phone": "+919876543210", "Email": "tele@example.com", "Facebook Campaign Name": "Summer Sale" }, status: "Hot Lead" };
  const res2 = CRMLib.flat(teleLead);
  assert.strictEqual(res2.id[1], "T202");
  assert.strictEqual(res2.phone[1], "+919876543210");
  assert.strictEqual(res2.facebookcampaignname[1], "Summer Sale");

  // HubSpot format
  const hsContact = { id: "HS303", properties: { phone: "9876500000", email: "hs@example.com", hs_lead_status: "CONNECTED", utm_campaign: "Search_Brand" } };
  const res3 = CRMLib.flat(hsContact);
  assert.strictEqual(res3.id[1], "HS303");
  assert.strictEqual(res3.phone[1], "9876500000");
  assert.strictEqual(res3.hsleadstatus[1], "CONNECTED");
});

test("CRM library: classify() respects qualified intent rules", () => {
  const S = { qlPos: ["interested", "site visit", "booked"], qlNeg: ["junk", "lost", "not interested"], qlOverride: { "vip client": "QL" } };
  assert.strictEqual(CRMLib.classify("Site visit scheduled", S), true);
  assert.strictEqual(CRMLib.classify("Not interested - too expensive", S), false);
  assert.strictEqual(CRMLib.classify("New lead", S), false);
  assert.strictEqual(CRMLib.classify("VIP Client", S), true);
});

test("CRM library: isDueToSync() evaluates frequency, working hours and daily hour", async () => {
  await DB.withOrg(ORG, async () => {
    // 1. 24/7 every 30 minutes (always due during periodic runs)
    const s1 = { crmSyncFrequency: "30", crmSyncHours: "all" };
    const r1 = await CRMLib.isDueToSync(s1, "crm");
    assert.strictEqual(r1.due, true);

    // 2. Daily schedule at hour 23 (assuming not currently 23:00)
    const s2 = { crmSyncFrequency: "daily", crmSyncHours: "all", crmSyncHour: "23:00" };
    const r2 = await CRMLib.isDueToSync(s2, "crm");
    const curHour = new Date(Date.now() + DB.tzMs()).getUTCHours();
    if (curHour !== 23) {
      assert.strictEqual(r2.due, false);
      assert.ok(/Daily sync/.test(r2.reason));
    }
  });
});

test("CRM library: ingestLeads() stores leads and updates upload record", async () => {
  const fakeStore = { leads: [], uploads: [] };
  const origFetch = global.fetch;
  const jsonResp = (b) => ({
    ok: true,
    status: 200,
    headers: { get: () => "0-0/1" },
    text: async () => JSON.stringify(b),
    json: async () => b
  });

  global.fetch = async (url, opts) => {
    const s = String(url);
    if (s.indexOf("/rest/v1/crm_leads?select=") >= 0) {
      return jsonResp([]);
    }
    if (s.indexOf("/rest/v1/meta_ad_rows") >= 0) {
      return jsonResp([]);
    }
    if (s.indexOf("/rest/v1/uploads?select=") >= 0) {
      return jsonResp([]);
    }
    if (s.indexOf("/rest/v1/uploads") >= 0 && opts && opts.method === "POST") {
      fakeStore.uploads.push(JSON.parse(opts.body));
      return jsonResp([{ id: 99 }]);
    }
    if (s.indexOf("/rest/v1/rpc/lead_keys") >= 0) {
      return jsonResp(["h_phone", "h_email"]);
    }
    if (s.indexOf("/rest/v1/crm_leads") >= 0 && opts && opts.method === "POST") {
      const rows = JSON.parse(opts.body);
      fakeStore.leads.push(...rows);
      return jsonResp(rows);
    }
    if (s.indexOf("/rest/v1/rpc/refresh_lead_dupes") >= 0) {
      return jsonResp(0);
    }
    if (s.indexOf("/rest/v1/crm_leads?select=lead_id") >= 0) {
      return { ok: true, status: 200, headers: { get: () => String(fakeStore.leads.length) }, text: async () => JSON.stringify(fakeStore.leads), json: async () => fakeStore.leads };
    }
    if (s.indexOf("/rest/v1/uploads?id=") >= 0 && opts && opts.method === "PATCH") {
      return jsonResp({});
    }
    return jsonResp([]);
  };

  try {
    await DB.withOrg(ORG, async () => {
      const S = { brands: ["Alpha", "Beta"], keywords: [["summer", "Alpha"]], qlPos: ["interested"] };
      const rawLeads = [
        { "Lead id": "L_TEST_1", "Phone": "9876543210", "Email": "a@example.com", "Status": "Interested", "Facebook Campaign Name": "Summer Promo", "Created On": "2026-10-20 10:00:00" },
        { "Lead id": "L_TEST_2", "Phone": "9876543211", "Email": "b@example.com", "Status": "New", "Facebook Campaign Name": "Winter Promo", "Created On": "2026-10-20 11:00:00" }
      ];
      const result = await CRMLib.ingestLeads(rawLeads, S, { sourceFile: "CRM API · auto-sync" });
      assert.strictEqual(result.received, 2);
      assert.strictEqual(result.saved, 2);
      assert.strictEqual(result.new_leads, 2);
      assert.strictEqual(fakeStore.leads.length, 2);
      assert.strictEqual(fakeStore.leads[0].lead_id, "L_TEST_1");
      assert.strictEqual(fakeStore.leads[0].brand, "Alpha");
      assert.strictEqual(fakeStore.leads[0].is_ql, true);
      assert.strictEqual(fakeStore.leads[1].is_ql, false);
    });
  } finally {
    global.fetch = origFetch;
  }
});

test("API: /api/crm?op=status returns CRM status and schedule settings", async () => {
  const handler = require("../api/crm");
  const origFetch = global.fetch;
  const jsonResp = (b) => ({ ok: true, status: 200, headers: { get: () => "0-0/1" }, text: async () => JSON.stringify(b), json: async () => b });

  global.fetch = async (url) => {
    const s = String(url);
    if (s.indexOf("/rest/v1/rpc/get_org_secret") >= 0) return jsonResp("KEY-XYZ-1234");
    if (s.indexOf("/rest/v1/org_settings") >= 0) return jsonResp([{ settings: { crmProvider: "TeleCRM", crmSyncFrequency: "15", crmSyncHours: "working" } }]);
    return jsonResp([]);
  };

  try {
    const out = {};
    const req = {
      method: "GET",
      query: { op: "status" },
      headers: { authorization: "Bearer token-owner" }
    };
    const res = {
      statusCode: 0,
      setHeader() {},
      end(b) { out.status = this.statusCode; out.body = JSON.parse(b); }
    };

    await DB.withOrg(ORG, async () => {
      // Stub auth
      const origAuth = DB.auth;
      DB.auth = async () => ({ org: ORG, role: "admin", email: "admin@test.com" });
      try {
        await handler(req, res);
      } finally {
        DB.auth = origAuth;
      }
    });

    assert.strictEqual(out.status, 200);
    assert.strictEqual(out.body.configured, true);
    assert.strictEqual(out.body.last4, "1234");
    assert.strictEqual(out.body.provider, "TeleCRM");
    assert.strictEqual(out.body.frequency, "15");
    assert.strictEqual(out.body.syncHours, "working");
  } finally {
    global.fetch = origFetch;
  }
});

/* ---------- several TeleCRM workspaces into one Qlarity workspace ---------- */
test("CRM accounts: main TeleCRM plus extra TeleCRM workspaces, each with its own vault key and source label", () => {
  const S = { crmProvider: "TeleCRM", crmEnterpriseId: "ENT-1", crmPrimaryLabel: "North", crmExtra: [
    { id: "2", label: "South", enterpriseId: "ENT-2", file: "CRM API · South" },
    { id: "3", label: "West", enterpriseId: "ENT-3", file: "CRM API · South" },   // same label file → gets its own
    { id: "Bad id!", label: "Ignored" }, { id: "2", label: "Duplicate id" }] };
  const a = CRMLib.crmAccounts(S);
  assert.deepStrictEqual(a.map((x) => [x.id, x.label, x.secret, x.file, x.S.crmEnterpriseId]), [
    ["", "North", "crm_api_key", "CRM API · auto-sync", "ENT-1"],
    ["2", "South", "crm_api_key_2", "CRM API · South", "ENT-2"],
    ["3", "West", "crm_api_key_3", "CRM API · TeleCRM 3", "ENT-3"]]);
  // other CRMs have one account only: the extra list is TeleCRM's
  assert.strictEqual(CRMLib.crmAccounts(Object.assign({}, S, { crmProvider: "HubSpot" })).length, 1);
});

function fakeDb(existing) {
  const store = { posted: [], uploads: [] };
  const jsonResp = (b, range) => ({ ok: true, status: 200, headers: { get: () => range || "0-0/1" }, text: async () => JSON.stringify(b), json: async () => b });
  const fn = async (url, opts) => {
    const s = decodeURIComponent(String(url));
    if (s.indexOf("/rest/v1/crm_leads?select=lead_id,created_on") >= 0) return jsonResp(existing.filter((r) => s.indexOf('"' + r.lead_id + '"') >= 0));
    if (s.indexOf("/rest/v1/uploads?select=") >= 0) return jsonResp([]);
    if (s.indexOf("/rest/v1/uploads") >= 0 && opts && opts.method === "POST") { store.uploads.push(JSON.parse(opts.body)[0]); return jsonResp([{ id: 100 + store.uploads.length }]); }
    if (s.indexOf("/rest/v1/rpc/lead_keys") >= 0) return jsonResp(JSON.parse(opts.body).vals.map(() => "h"));
    if (s.indexOf("/rest/v1/crm_leads?on_conflict") >= 0) { store.posted.push(...JSON.parse(opts.body)); return jsonResp([]); }
    if (s.indexOf("/rest/v1/crm_leads?select=lead_id&upload_id") >= 0) return jsonResp([], "0-0/" + store.posted.length);
    return jsonResp([]);
  };
  return { store, fn, jsonResp };
}

test("ingestLeads(): a lead id that already came from another TeleCRM workspace is skipped, never overwritten", async () => {
  const origFetch = global.fetch;
  const db = fakeDb([{ lead_id: "SAME-1", source_file: "CRM API · auto-sync", status: "Booked", campaign: "North Promo" }]);
  global.fetch = db.fn;
  try {
    await DB.withOrg(ORG, async () => {
      const S = { keywords: [["south", "Beta"]] };
      const r = await CRMLib.ingestLeads([
        { "Lead id": "SAME-1", "Status": "New", "Facebook Campaign Name": "South Promo", "Created On": "2026-11-20 10:00:00" },
        { "Lead id": "S-2", "Status": "New", "Facebook Campaign Name": "South Promo", "Created On": "2026-11-20 11:00:00" }],
        S, { sourceFile: "CRM API · South", apiSources: ["CRM API · auto-sync", "CRM API · South"] });
      assert.strictEqual(r.id_clashes, 1);
      assert.deepStrictEqual(r.id_clash_examples, ["SAME-1"]);
      assert.strictEqual(r.saved, 1);
      assert.deepStrictEqual(db.store.posted.map((x) => [x.lead_id, x.source_file]), [["S-2", "CRM API · South"]]);
    });
    // the same lead from its own workspace, or pushed / uploaded earlier, updates as before
    const db2 = fakeDb([{ lead_id: "SAME-1", source_file: "CRM push", status: "New" }]);
    global.fetch = db2.fn;
    await DB.withOrg(ORG, async () => {
      const r = await CRMLib.ingestLeads([{ "Lead id": "SAME-1", "Status": "Booked", "Created On": "2026-11-20 10:00:00" }], {},
        { sourceFile: "CRM API · South", apiSources: ["CRM API · auto-sync", "CRM API · South"] });
      assert.strictEqual(r.id_clashes, undefined);
      assert.strictEqual(r.updated, 1);
      assert.strictEqual(db2.store.posted[0].status, "Booked");
    });
  } finally { global.fetch = origFetch; }
});

test("syncCrm(): pulls every TeleCRM workspace with its own token and Enterprise ID; one failing doesn't stop the others", async () => {
  const origFetch = global.fetch;
  const db = fakeDb([]), calls = [];
  const keys = { crm_api_key: "TOKEN-NORTH", crm_api_key_2: "TOKEN-SOUTH", crm_api_key_3: "TOKEN-WEST" };
  global.fetch = async (url, opts) => {
    const s = String(url);
    if (s.indexOf("/rest/v1/rpc/get_org_secret") >= 0) return db.jsonResp(keys[JSON.parse(opts.body).p_key] || "");
    if (s.indexOf("telecrm.in") >= 0) {
      const ent = (s.match(/enterprise\/([^/]+)\/lead/) || [])[1], auth = opts.headers.Authorization;
      calls.push([ent, auth]);
      if (ent === "ENT-3") return { ok: false, status: 401, text: async () => "Unauthorized", json: async () => ({}) };
      const now = new Date(Date.now() - 600e3).toISOString().replace("T", " ").slice(0, 19), body = JSON.parse(opts.body || "{}");
      const lead = (id) => ({ id, status: "New", fields: { "Created On": now } });
      if (body.actions) return db.jsonResp({ data: [], total_count: 0 });   // no other activity since the last sync
      return db.jsonResp(s.indexOf("skip=0") >= 0 ? (ent === "ENT-1" ? [lead("N-1"), lead("N-2")] : [lead("S-1")]) : []);
    }
    return db.fn(url, opts);
  };
  try {
    await DB.withOrg(Object.assign({}, ORG, { id: "00000000-0000-4000-8000-0000000000ab" }), async () => {
      const S = { crmProvider: "TeleCRM", crmEnterpriseId: "ENT-1", crmPrimaryLabel: "North", crmExtra: [
        { id: "2", label: "South", enterpriseId: "ENT-2", file: "CRM API · South" }, { id: "3", label: "West", enterpriseId: "ENT-3", file: "CRM API · West" }] };
      const r = await CRMLib.syncCrm(S, {});
      assert.deepStrictEqual(calls.filter((c) => c[0]).map((c) => c.join(" ")).filter((v, i, a) => a.indexOf(v) === i),
        ["ENT-1 Bearer TOKEN-NORTH", "ENT-2 Bearer TOKEN-SOUTH", "ENT-3 Bearer TOKEN-WEST"]);
      assert.strictEqual(r.done, true);
      assert.strictEqual(r.saved, 3);
      assert.deepStrictEqual(r.accounts.map((a) => [a.label, a.saved === undefined ? "error" : a.saved]), [["North", 2], ["South", 1], ["West", "error"]]);
      assert.ok(/West/.test(r.warning));
      assert.deepStrictEqual(db.store.posted.map((x) => x.lead_id + "@" + x.source_file), ["N-1@CRM API · auto-sync", "N-2@CRM API · auto-sync", "S-1@CRM API · South"]);
    });
  } finally { global.fetch = origFetch; }
});

/* ---------- TeleCRM: date ranges, activity since the last sync, all pages ---------- */
test("TeleCRM: a date range asks for created_on in Unix ms and pages to total_count; a normal run also asks for leads with activity since the last sync", async () => {
  const origFetch = global.fetch;
  const db = fakeDb([]), bodies = [];
  const mk = (i, day) => ({ id: "L" + i, fields: { status: i % 3 ? "Lost" : "Details Shared", created_on: day + " 10:00:00" } });
  global.fetch = async (url, opts) => {
    const s = String(url);
    if (s.indexOf("/rest/v1/rpc/get_org_secret") >= 0) return db.jsonResp("TOKEN");
    if (s.indexOf("telecrm.in") >= 0) {
      const body = JSON.parse(opts.body), skip = +(s.match(/skip=(\d+)/) || [])[1]; bodies.push([skip, body]);
      if (body.actions) return db.jsonResp({ data: [mk(900, "2026-10-02")], total_count: 1 });   // an old lead whose status changed
      const cf = body.fields && body.fields.created_on, nov5 = Date.parse("2026-11-05T05:00:00Z");
      const all = cf && cf.from <= nov5 && cf.to >= nov5 ? Array.from({ length: 230 }, (_, i) => mk(i, "2026-11-05")) : [];   // honours the created_on filter
      return db.jsonResp({ data: all.slice(skip, skip + 100), total_count: all.length, skip, limit: 100 });
    }
    return db.fn(url, opts);
  };
  try {
    await DB.withOrg(Object.assign({}, ORG, { id: "00000000-0000-4000-8000-0000000000ac" }), async () => {
      const S = { crmProvider: "TeleCRM", crmEnterpriseId: "ENT-1" };
      const r = await CRMLib.syncCrm(S, { from: "2026-11-05", to: "2026-11-05" });
      const c = bodies[0][1].fields.created_on;
      assert.strictEqual(typeof c.from, "number"); assert.strictEqual(c.from, Date.parse("2026-11-05T00:00:00Z") - 330 * 60000, "workspace day start in Unix ms");
      assert.strictEqual(c.to, c.from + 864e5 - 1000);
      assert.deepStrictEqual(bodies.map((b) => b[0]), [0, 0, 100, 200], "first page checked, then every page to total_count");
      assert.strictEqual(r.saved, 230); assert.ok(!bodies.some((b) => b[1].actions), "a date range doesn't ask for activity");
      assert.strictEqual(db.store.posted.filter((x) => x.status === "Lost").length, 153, "statuses as TeleCRM has them now");
      bodies.length = 0;
      const realNow = Date.now; Date.now = () => realNow() + (bodies.some((b) => b[0] === 100) ? 60000 : 0);   // the time budget runs out part-way
      let half; try { half = await CRMLib.syncCrm(S, { from: "2026-11-05", to: "2026-11-05" }); } finally { Date.now = realNow; }
      assert.strictEqual(half.partial, true); assert.ok(half.next_skip === 200, "says where to carry on: " + half.next_skip);
      const before = half.saved, rest = await CRMLib.syncCrm(S, { from: "2026-11-05", to: "2026-11-05", skip: String(half.next_skip) });
      assert.strictEqual(before + rest.saved, 230, "the second call brings exactly the rest"); assert.ok(!rest.partial && !rest.next_skip);
      bodies.length = 0; db.store.posted.length = 0;
      const r2 = await CRMLib.syncCrm(S, {});
      const act = bodies.find((b) => b[1].actions);
      assert.ok(act && typeof act[1].actions.performed_at.from === "number", "activity since the last sync");
      assert.ok(db.store.posted.some((x) => x.lead_id === "L900" && x.status === "Details Shared"), "an old lead's new status is saved");
      assert.ok(r2.accounts[0].fetch && r2.accounts[0].fetch.mode === "recent");
    });
  } finally { global.fetch = origFetch; }
});

test("checkCrm(): looks at a new TeleCRM workspace without saving anything; a paused workspace is never synced", async () => {
  const origFetch = global.fetch, db = fakeDb([]), writes = [], asked = []; let phoneSearch = true;
  const day = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10) + " 10:00:00";
  const mk = (i, status) => ({ id: "W-" + i, fields: { status, created_on: day, phone: "98765432" + (10 + i), calls_count: i, facebook_campaign_name: ["", "In Meta", "Elsewhere"][i] } });
  global.fetch = async (url, opts) => {
    const s = decodeURIComponent(String(url));
    if (s.indexOf("/rest/v1/rpc/get_org_secret") >= 0) return db.jsonResp("TOKEN");
    if (s.indexOf("telecrm.in") >= 0) { const ent = (s.match(/enterprise\/([^/]+)\/lead/) || [])[1]; asked.push(ent); const ph = (JSON.parse(opts.body).fields || {}).phone; if (ph) return db.jsonResp({ data: phoneSearch ? [10, 11, 12].filter((i) => ph.indexOf("9198765432" + i) >= 0).map((i) => mk(i - 10, "Lost")) : [], total_count: 0 });
      return db.jsonResp(ent === "ENT-2" ? { data: [mk(0, "Fresh"), mk(1, "Lost"), mk(2, "Details Shared")], total_count: 3 } : { data: [], total_count: 0 }); }
    if (s.indexOf("/rest/v1/rpc/lead_keys") >= 0) return db.jsonResp(JSON.parse(opts.body).vals.map((v) => "h" + v));
    if (opts && opts.method && opts.method !== "GET" && opts.method !== "HEAD") writes.push(s);
    if (s.indexOf("crm_leads?select=phone,sent") >= 0) return opts && opts.method === "HEAD" ? db.jsonResp([], "0-0/1") : db.jsonResp([{ phone: s.indexOf("is.null") > 0 && s.indexOf("data_sent=is.null") > 0 ? "9000000000" : "+919876543212" }]);
    if (s.indexOf("meta_ad_rows?select=campaign&campaign=eq.") >= 0) return db.jsonResp(s.indexOf("In Meta") >= 0 ? [{ campaign: "In Meta" }] : []);
    if (s.indexOf("select=phone_key") >= 0) return db.jsonResp([{ phone_key: "hp:9876543211" }]);
    if (s.indexOf("select=lead_id&lead_id=in") >= 0) return db.jsonResp([{ lead_id: "W-2" }]);
    return db.fn(url, opts);
  };
  try {
    await DB.withOrg(Object.assign({}, ORG, { id: "00000000-0000-4000-8000-0000000000ad" }), async () => {
      const S = { crmProvider: "TeleCRM", crmEnterpriseId: "ENT-1", qlPos: ["details shared"], qlNeg: ["lost"], crmExtra: [{ id: "2", label: "Sales", enterpriseId: "ENT-2", file: "CRM API · Sales", paused: true }] };
      const r = await CRMLib.checkCrm(S, "2");
      assert.deepStrictEqual([r.checked, r.total, r.with_calls, r.qualified, r.same_id, r.same_lead], [3, 3, 2, 1, 1, 1]);
      assert.deepStrictEqual(r.statuses.map((x) => x.status).sort(), ["Details Shared", "Fresh", "Lost"]);
      assert.deepStrictEqual(writes, [], "nothing written");
      assert.deepStrictEqual([r.with_campaign, r.campaign_in_meta], [2, 1]);
      assert.deepStrictEqual(r.old, { checked: 2, found: 1, not_sent: 1, not_sent_found: 0 }, "one of the old leads isn't in the new workspace");
      phoneSearch = false;
      assert.strictEqual((await CRMLib.checkCrm(S, "2")).old.unknown, true, "a phone search that doesn't work is unknown, not 0");
      asked.length = 0;
      await CRMLib.syncCrm(S, {});
      assert.ok(asked.length && asked.every((e) => e === "ENT-1"), "only the main workspace is synced");
      asked.length = 0;
      const p = await CRMLib.syncCrm(Object.assign({}, S, { crmMainPaused: true }), {});
      assert.ok(/paused/.test(p.skipped) && !asked.length, "nothing syncs while both are paused");
      await assert.rejects(CRMLib.checkCrm(S, "9"), /isn't saved/);
    });
  } finally { global.fetch = origFetch; }
});

/* ---------- website (landing page) leads ---------- */
const fs = require("fs"), path = require("path"), vm = require("vm");
/* pull named top-level functions / vars out of app.html's inline script, to test them without a browser */
function fromApp(names) {
  const src = fs.readFileSync(path.join(__dirname, "..", "app.html"), "utf8");
  const grab = (name) => {
    const at = ["\nfunction " + name + "(", "\nvar " + name + " = "].map((k) => src.indexOf(k)).filter((x) => x >= 0)[0];
    const m = at === undefined ? null : { index: at }; if (!m) throw new Error("not found: " + name);
    let i = m.index + 1, depth = 0, started = false;
    for (let j = i; j < src.length; j++) { const ch = src[j];
      if (ch === "{" || ch === "[") { depth++; started = true; } else if (ch === "}" || ch === "]") { depth--; if (started && depth === 0) return src.slice(i, j + 1) + (src[j + 1] === ";" ? ";" : ""); } }
    throw new Error("unbalanced: " + name);
  };
  const ctx = {}; vm.createContext(ctx); vm.runInContext(names.map(grab).join("\n"), ctx); return ctx;
}

test("Meta leads: the dashboard and the database agree (form / WhatsApp website conversions count; page views don't)", () => {
  const { isLeadIndicator } = fromApp(["isLeadIndicator"]);
  const sqlRe = /result_indicator ~\* '([^']+)'/.exec(fs.readFileSync(path.join(__dirname, "..", "db", "10-schema.sql"), "utf8"))[1];
  const db = new RegExp(sqlRe, "i");
  const cases = { "actions:lead": true, "actions:offsite_conversion.fb_pixel_lead": true, "actions:onsite_conversion.lead_grouped": true,
    "actions:offsite_conversion.fb_pixel_custom.FormSubmit": true, "actions:onsite_conversion.messaging_conversation_started_7d": true,
    "actions:click_to_whatsapp": true, "actions:landing_page_view": false, "actions:link_click": false, "reach": false, "actions:offsite_conversion.fb_pixel_purchase": false };
  for (const [ind, want] of Object.entries(cases)) {
    assert.strictEqual(isLeadIndicator(ind), want, "dashboard: " + ind);
    assert.strictEqual(db.test(ind), want, "database: " + ind);
  }
});

test("dashboard paging: a CRM sync adding leads while the page loads never counts a lead twice", async () => {
  const { sbAll } = fromApp(["sbAll"]);
  const pad = (n) => String(n).padStart(5, "0");
  let rows = Array.from({ length: 2500 }, (_, i) => ({ lead_id: "L" + pad(i) })), calls = 0;
  const build = () => {
    const q = { _gt: null, _lim: null, _rg: null,
      gt(c, v) { q._gt = v; return q; }, limit(n) { q._lim = n; return q.run(); }, range(a, b) { q._rg = [a, b]; return q.run(); },
      run() { calls++; if (calls === 2) rows = rows.concat(Array.from({ length: 300 }, (_, i) => ({ lead_id: "A" + pad(i) })));
        const sorted = rows.slice().sort((a, b) => (a.lead_id < b.lead_id ? -1 : 1));
        let out = q._gt !== null ? sorted.filter((r) => r.lead_id > q._gt) : sorted;
        out = q._lim ? out.slice(0, q._lim) : out.slice(q._rg[0], q._rg[1] + 1);
        return Promise.resolve({ data: out, error: null }); } };
    return q;
  };
  const got = await sbAll(build, null, "lead_id");
  const ids = got.map((r) => r.lead_id);
  assert.strictEqual(new Set(ids).size, ids.length, "no lead twice");
  assert.strictEqual(ids.filter((x) => x[0] === "L").length, 2500, "every lead that was there is loaded");
  rows = Array.from({ length: 2500 }, (_, i) => ({ lead_id: "L" + pad(i) })); calls = 0;
  const off = await sbAll(build, null);   // the old offset paging shows the bug this fixes
  assert.ok(off.length > new Set(off.map((r) => r.lead_id)).size, "offsets read the shifted block twice");
});

test("qualified / junk: the server (Android app) classifies statuses exactly like the dashboard", () => {
  const ctx = fromApp(["QL_POS_DEF", "QL_NEG_DEF", "classifyStatus", "statusKind"]);
  const { statusKinder } = require("../api/_suite");
  const statuses = ["Interested", "Not Interested", "Site Visit Done", "Junk", "New Lead", "Fresh", "Attempt 1", "Not-Connected", "Booked", "Lost - Low Budget",
    "Call back", "Hot lead", "DND", "Wrong Number", "Qualified", "Unqualified", "(no status)", "", "Token Paid", "Follow up", "RNR"];
  const settings = [{}, { qlPos: ["follow up"], qlNeg: ["rnr"] }, { qlNeg: [] }, { qlOverride: { "new lead": "QL", "interested": "Not QL", "fresh": "Junk" } },
    { qlStatuses: ["Attempt 1"] }, { qlPos: [], qlNeg: ["wrong"], qlStatuses: ["Call back"] }];
  for (const S of settings) {
    const k = statusKinder(S);
    for (const st of statuses) assert.strictEqual(k(st), ctx.statusKind(st, S), JSON.stringify(S) + " · " + st);
  }
});

test("website leads: utm_campaign fills an empty campaign (dashboard upload and server sync); the CRM's campaign wins", async () => {
  const ctx = fromApp(["blank", "clean", "findCol", "UTM_CAMPAIGN_COLS", "crmUtmFill", "findHeaderRow"]);
  const S = { cols: { crm: { id: "Lead id", campaign: "Facebook Campaign Name" } } };
  const aoa = [["Lead id", "Facebook Campaign Name", "UTM Campaign"], ["L1", "", "Summer Promo"], ["L2", "Winter Promo", "Other"], ["L3", "-", ""]];
  assert.strictEqual(ctx.crmUtmFill(aoa, S), 1);
  assert.deepStrictEqual(aoa.slice(1).map((r) => r[1]), ["Summer Promo", "Winter Promo", "-"]);
  const noCol = [["Lead id", "utm_campaign"], ["L9", "Summer Promo"]];
  assert.strictEqual(ctx.crmUtmFill(noCol, S), 1);
  assert.deepStrictEqual(noCol, [["Lead id", "utm_campaign", "Facebook Campaign Name"], ["L9", "Summer Promo", "Summer Promo"]]);

  // server: the same lead pushed or synced
  const f1 = CRMLib.flat({ "Lead id": "W1", "Facebook Campaign Name": "", "utm_campaign": "Summer Promo" });
  const f2 = CRMLib.flat({ "Lead id": "W2", "Facebook Campaign Name": "Winter Promo", "utm_campaign": "Summer Promo" });
  assert.ok(f1.utmcampaign && f2.facebookcampaignname);
  const origFetch = global.fetch, posted = [];
  const jsonResp = (b, range) => ({ ok: true, status: 200, headers: { get: () => range || "0-0/1" }, text: async () => JSON.stringify(b), json: async () => b });
  global.fetch = async (url, opts) => {
    const s = String(url);
    if (s.indexOf("/rest/v1/uploads") >= 0 && opts && opts.method === "POST") return jsonResp([{ id: 7 }]);
    if (s.indexOf("/rest/v1/rpc/lead_keys") >= 0) return jsonResp(JSON.parse(opts.body).vals.map(() => "h"));
    if (s.indexOf("/rest/v1/crm_leads?on_conflict") >= 0) { posted.push(...JSON.parse(opts.body)); return jsonResp([]); }
    return jsonResp([]);
  };
  try {
    await DB.withOrg(Object.assign({}, ORG, { id: "00000000-0000-4000-8000-0000000000ac" }), async () => {
      await CRMLib.ingestLeads([{ "Lead id": "W1", "Facebook Campaign Name": "", "utm_campaign": "Summer Promo", "Created On": "2026-12-01 10:00:00" },
        { "Lead id": "W2", "Facebook Campaign Name": "Winter Promo", "utm_campaign": "Summer Promo", "Created On": "2026-12-01 11:00:00" }], { keywords: [["summer", "Alpha"], ["winter", "Beta"]] }, { sourceFile: "CRM push" });
    });
  } finally { global.fetch = origFetch; }
  assert.deepStrictEqual(posted.map((r) => [r.lead_id, r.campaign, r.brand]), [["W1", "Summer Promo", "Alpha"], ["W2", "Winter Promo", "Beta"]]);
});

/* ---------- Meta purchases (a metric of their own, never leads) ---------- */
test("purchases: a purchase result is a purchase, not a lead; Purchases columns win; old rows fall back to Results", () => {
  const ctx = fromApp(["blank", "num", "isLeadIndicator", "isPurchaseIndicator", "metaRowPurchases"]);
  assert.strictEqual(ctx.isPurchaseIndicator("actions:offsite_conversion.fb_pixel_purchase"), true);
  assert.strictEqual(ctx.isPurchaseIndicator("actions:omni_purchase"), true);
  assert.strictEqual(ctx.isPurchaseIndicator("actions:offsite_conversion.fb_pixel_lead"), false);
  assert.strictEqual(ctx.isLeadIndicator("actions:offsite_conversion.fb_pixel_purchase"), false, "never a lead");
  const c = { results: 0, lead: 0, indicator: 1, purchases: -1, purvalue: -1 };
  assert.deepStrictEqual(Array.from(ctx.metaRowPurchases([12, "actions:offsite_conversion.fb_pixel_purchase"], c)), [12, 0, true]);
  assert.deepStrictEqual(Array.from(ctx.metaRowPurchases([30, "actions:lead"], c)), [0, 0, false]);
  const c2 = { results: 0, lead: 0, indicator: 1, purchases: 2, purvalue: 3 };   // export with Purchases columns, lead campaign
  assert.deepStrictEqual(Array.from(ctx.metaRowPurchases([30, "actions:lead", 4, 5200], c2)), [4, 5200, false]);
  assert.deepStrictEqual(Array.from(ctx.metaRowPurchases([9, "actions:omni_purchase", 0, 0], c2)), [9, 0, true], "saved before the column existed");
});

test("purchases: the Meta sync records purchases once (omni first) with their value", async () => {
  const L = require("../api/_metalib");
  assert.deepStrictEqual(L.COLS.slice(-2), ["purchases", "purchase_value"]);
  const origFetch = global.fetch, jsonResp = (b) => ({ ok: true, status: 200, json: async () => b });
  global.fetch = async (url) => {
    const s = String(url);
    if (s.indexOf("/rest/v1/rpc/get_org_secret") >= 0) return jsonResp("TOKEN");
    if (s.indexOf("/insights?") >= 0) return jsonResp({ data: [{ date_start: "2026-12-01", campaign_name: "Shop · Sales", adset_name: "AS", ad_name: "Ad", ad_id: "9", objective: "OUTCOME_SALES",
      spend: "1500.5", impressions: "1000", inline_link_clicks: "40", reach: "800",
      actions: [{ action_type: "omni_purchase", value: "6" }, { action_type: "offsite_conversion.fb_pixel_purchase", value: "6" }, { action_type: "purchase", value: "6" }],
      action_values: [{ action_type: "omni_purchase", value: "18000.40" }, { action_type: "offsite_conversion.fb_pixel_purchase", value: "18000.40" }] }] });
    return jsonResp({ name: "Shop account", currency: "INR" });
  };
  try {
    const rows = await DB.withOrg(ORG, () => L.accountRows("123", "2026-12-01", "2026-12-01"));
    const r = rows[0], at = (k) => r[L.COLS.indexOf(k)];
    assert.strictEqual(at("purchases"), 6); assert.strictEqual(at("purchase_value"), 18000.4);
    assert.strictEqual(at("results"), 0, "a sales campaign has no lead results"); assert.strictEqual(at("spend"), 1500.5);
  } finally { global.fetch = origFetch; }
});

test("page conversions: an ad set optimised for a lead custom conversion counts it as Meta leads; shop conversions never do", async () => {
  const L = require("../api/_metalib");
  const { isLeadIndicator } = fromApp(["isLeadIndicator"]);
  assert.strictEqual(L.leadConversion({ custom_conversion_id: "555", custom_event_type: "PURCHASE" }), null, "a purchase custom conversion is not a lead");
  assert.strictEqual(L.leadConversion({ page_id: "1" }), null, "instant forms keep the form result");
  const origFetch = global.fetch, jsonResp = (b) => ({ ok: true, status: 200, json: async () => b }), seen = [];
  global.fetch = async (url) => {
    const s = String(url); seen.push(s);
    if (s.indexOf("/rest/v1/rpc/get_org_secret") >= 0) return jsonResp("TOKEN");
    if (s.indexOf("/insights?") >= 0) return jsonResp({ data: [
      { date_start: "2026-12-01", campaign_name: "CW Salon | LP", adset_name: "LP AS", ad_name: "Ad", ad_id: "1", adset_id: "11", objective: "OUTCOME_LEADS", spend: "900", impressions: "5000", inline_link_clicks: "120",
        actions: [{ action_type: "landing_page_view", value: "80" }, { action_type: "link_click", value: "120" }, { action_type: "offsite_conversion.custom.777", value: "7" }] },
      { date_start: "2026-12-01", campaign_name: "Shop", adset_name: "Shop AS", ad_name: "Ad", ad_id: "2", adset_id: "22", objective: "OUTCOME_SALES", spend: "500", impressions: "3000", inline_link_clicks: "60",
        actions: [{ action_type: "offsite_conversion.custom.888", value: "4" }] },
      { date_start: "2026-12-01", campaign_name: "Reg", adset_name: "Reg AS", ad_name: "Ad", ad_id: "3", adset_id: "33", objective: "OUTCOME_LEADS", spend: "300", impressions: "2000", inline_link_clicks: "30",
        actions: [{ action_type: "offsite_conversion.fb_pixel_complete_registration", value: "2" }] }] });
    if (s.indexOf("/?ids=") >= 0) return jsonResp({
      "11": { id: "11", promoted_object: { pixel_id: "9", custom_conversion_id: "777", custom_event_type: "OTHER" } },
      "22": { id: "22", promoted_object: { pixel_id: "9", custom_conversion_id: "888", custom_event_type: "PURCHASE" } },
      "33": { id: "33", promoted_object: { pixel_id: "9", custom_event_type: "COMPLETE_REGISTRATION" } } });
    return jsonResp({ name: "Main account", currency: "INR" });
  };
  try {
    const rows = await DB.withOrg(ORG, () => L.accountRows("123", "2026-12-01", "2026-12-01"));
    const at = (r, k) => r[L.COLS.indexOf(k)];
    assert.strictEqual(at(rows[0], "results"), 7); assert.ok(isLeadIndicator(at(rows[0], "result_indicator")), "the label counts as a Meta lead in the dashboard");
    assert.strictEqual(at(rows[1], "results"), 0, "a purchase custom conversion is not a lead");
    assert.strictEqual(at(rows[2], "results"), 2); assert.ok(isLeadIndicator(at(rows[2], "result_indicator")));
    assert.strictEqual(seen.filter((u) => u.indexOf("/?ids=") >= 0).length, 1, "ad set goals are fetched in one batch");
  } finally { global.fetch = origFetch; }
});
