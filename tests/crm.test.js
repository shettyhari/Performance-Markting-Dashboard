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
      const lead = (id) => ({ id, status: "New", fields: { "Created On": "2026-11-20 10:00:00" } });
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
