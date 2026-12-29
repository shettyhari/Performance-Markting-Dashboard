// Tests for the attribution suite (api/_suite.js, _capi.js, _mcp.js, collect.js).
// Run: node tests/suite.test.js — no network, no real data: the database API and Meta are replaced by an in-memory fake fetch.
const assert = require("assert");
process.env.API_URL = "https://db.test"; process.env.JWT_SECRET = "test-secret-" + "x".repeat(40);
const DB = require("../api/_db");
const ORG = { id: "00000000-0000-4000-8000-0000000000aa", public_id: "abcdef012345abcdef", name: "Test Co", crm_name: "TeleCRM", currency: "INR", tz_offset_min: 330, active: true };
const API_KEY = "lp_api_" + "t".repeat(40);
const U = require("../api/_suite");

let passed = 0; const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const d = (o) => U.istDay(o);

/* ---------- fixture ---------- */
const S0 = { brands: ["Nexus", "Coastal"], keywords: [["nexus", "Nexus"], ["coastal", "Coastal"]], excludedCampaigns: ["Nexus | Traffic"] };
const META = [
  { brand: "Nexus", campaign: "Nexus | Leads", adset: "", ad: "", day: d(-2), spend: 1000, results: 10, result_indicator: "actions:lead", impressions: 10000, clicks: 100 },
  { brand: "Nexus", campaign: "Nexus | Leads", adset: "", ad: "", day: d(-1), spend: 1000, results: 10, result_indicator: "actions:lead", impressions: 10000, clicks: 100 },
  { brand: "Nexus", campaign: "Nexus | Traffic", adset: "", ad: "", day: d(-1), spend: 500, results: 300, result_indicator: "actions:landing_page_view", impressions: 9000, clicks: 300 },
  { brand: "Coastal", campaign: "Coastal | Form", adset: "", ad: "", day: d(-1), spend: 600, results: 0, result_indicator: "actions:lead", impressions: 5000, clicks: 50 },
  { brand: "Unmapped", campaign: "Misc test", adset: "", ad: "", day: d(-1), spend: 300, results: 3, result_indicator: "actions:lead", impressions: 1000, clicks: 10 }];
const ts = (o, hh) => d(o) + " " + (hh || "10:00:00");
const LEADS = [
  { lead_id: "L1", created_on: ts(-1), lead_source: "Facebook", campaign: "Nexus | Leads", status: "Interested", brand: "Nexus", is_ql: true, phone: "+91 98765 43210", email: "a@x.com", fb_lead_id: "1234567890" },
  { lead_id: "L2", created_on: ts(-1), lead_source: "Facebook", campaign: "Nexus | Leads", status: "Booked", brand: "Nexus", is_ql: true, phone: "9000000002", email: "", fb_lead_id: "" },
  { lead_id: "L3", created_on: ts(-2), lead_source: "Website", campaign: "", status: "New Lead", brand: "Nexus", is_ql: false, phone: "9000000003", email: "", fb_lead_id: "" },
  { lead_id: "L4", created_on: ts(-1), lead_source: "WhatsApp", campaign: "", status: "Not interested", brand: "Coastal", is_ql: false, phone: "", email: "", fb_lead_id: "" }];
const IDS = [{ vid: "visitor0000001", key_type: "ph", key_hash: U.phHash("9000000003") }];
const EVENTS = [
  { vid: "visitor0000001", at: new Date(Date.parse(ts(-3).replace(" ", "T") + "+05:30")).toISOString(), kind: "touch", channel: "ChatGPT", source: "", medium: "", campaign: "", path: "/", host: "nexus.example", fbclid: "", gclid: "" },
  { vid: "visitor0000001", at: new Date(Date.parse(ts(-2, "09:00:00").replace(" ", "T") + "+05:30")).toISOString(), kind: "touch", channel: "Meta Ads", source: "facebook", medium: "paid", campaign: "Nexus | Leads", path: "/offer", host: "nexus.example", fbclid: "IwAR123", gclid: "" }];

let posted = {}, metaCalls = [];
function fakeFetch(S) {
  return async (url, opt) => {
    const u = String(url), method = (opt && opt.method) || "GET";
    const json = (b, st) => ({ ok: (st || 200) < 400, status: st || 200, headers: { get: () => null }, text: async () => JSON.stringify(b), json: async () => b });
    if (u.indexOf("graph.facebook.com") >= 0) { metaCalls.push({ url: u, body: JSON.parse(opt.body) }); return json({ events_received: JSON.parse(opt.body).data.length, fbtrace_id: "TR" }); }
    const path = u.split("/rest/v1/")[1] || "", table = path.split("?")[0];
    if (method !== "GET" && method !== "HEAD" && table.indexOf("rpc/") !== 0) { (posted[table] = posted[table] || []).push(JSON.parse(opt.body)); return json(null); }
    if (table === "org_settings") return json([{ settings: S }]);
    if (table === "organizations") return json([ORG]);
    if (table === "org_api_keys") return json(path.indexOf(DB.sha256(API_KEY)) >= 0 ? [{ org_id: ORG.id, kind: "api" }] : []);
    if (table === "rpc/get_org_secret") return json(JSON.parse(opt.body).p_key === "meta_capi_token" ? "capi" : "");
    if (table === "meta_ad_rows") return json(META);
    if (table === "google_ad_rows") return json([]);
    if (table === "crm_leads") return json(LEADS);
    if (table === "web_identities") return json(IDS.filter((r) => decodeURIComponent(path).indexOf(r.key_hash) >= 0));
    if (table === "web_events") return json(EVENTS);
    if (table === "capi_events") return json([]);
    return json([]);
  };
}

/* ---------- tests ---------- */
test("performance: CPL / CPQL from summed totals, excluded campaign's results left out but its spend kept, Unmapped outside the total", async () => {
  global.fetch = fakeFetch(S0);
  const P = await U.performance(S0, { from: d(-7), to: d(0) });
  const nat = P.brands.filter((b) => b.brand === "Nexus")[0];
  assert.strictEqual(nat.spend, 2500); assert.strictEqual(nat.metaLeads, 20); assert.strictEqual(nat.cpl, 125);
  assert.strictEqual(nat.crm, 3); assert.strictEqual(nat.ql, 2); assert.strictEqual(nat.cpql, 1250);
  assert.strictEqual(P.total.spend, 3100, "total = listed brands only"); assert.strictEqual(P.outsideListedBrands.filter((b) => b.brand === "Unmapped")[0].spend, 300);
  const car = P.brands.filter((b) => b.brand === "Coastal")[0];
  assert.strictEqual(car.cpl, null, "0 Meta leads → N/A, never 0"); assert.strictEqual(car.cpql, null);
});
test("sales: N/A until a status is ticked; with values, est. revenue and ROAS; a brand without a value → N/A", async () => {
  global.fetch = fakeFetch(S0);
  let P = await U.performance(S0, { from: d(-7), to: d(0) });
  assert.strictEqual(P.salesConfigured, false); assert.strictEqual(P.brands[0].won, null); assert.strictEqual(P.brands[0].costPerSale, null);
  const S = Object.assign({}, S0, { wonStatuses: ["booked"], dealValue: { Nexus: 50000 } });
  global.fetch = fakeFetch(S);
  P = await U.performance(S, { from: d(-7), to: d(0) });
  const nat = P.brands.filter((b) => b.brand === "Nexus")[0];
  assert.strictEqual(nat.won, 1); assert.strictEqual(nat.costPerSale, 2500); assert.strictEqual(nat.estRevenue, 50000); assert.strictEqual(nat.estRoas, 20);
  const car = P.brands.filter((b) => b.brand === "Coastal")[0];
  assert.strictEqual(car.won, 0); assert.strictEqual(car.estRevenue, 0, "0 sales with values configured = 0 revenue");
  assert.strictEqual(P.total.estRevenue, 50000);
});
test("mobile (Android app): totals, junk and statuses for the listed brands; QL from the status rule; no personal data", async () => {
  global.fetch = fakeFetch(S0);
  const M = await U.mobile(S0, { from: d(-7), to: d(0) });
  assert.strictEqual(M.total.spend, 3100); assert.strictEqual(M.total.crm, 4); assert.strictEqual(M.total.ql, 2); assert.strictEqual(M.total.junk, 1);
  assert.strictEqual(M.total.junkRate, 0.25);
  const coastal = M.brands.filter((b) => b.brand === "Coastal")[0]; assert.strictEqual(coastal.junk, 1, "Not interested = junk");
  const nl = M.campaigns.filter((c) => c.campaign === "Nexus | Leads")[0]; assert.strictEqual(nl.ql, 2); assert.strictEqual(nl.junk, 0); assert.strictEqual(nl.cpql, 1000);
  assert.deepStrictEqual(M.statuses.map((x) => x.kind).sort(), ["junk", "other", "ql", "ql"]);
  assert.strictEqual(M.trend.reduce((s, r) => s + r.crm, 0), 4, "daily trend adds up to the total");
  assert.ok(!/98765|9000000|a@x\.com/.test(JSON.stringify(M)), "no phones or emails");
  const S2 = Object.assign({}, S0, { qlOverride: { "new lead": "QL" } });
  global.fetch = fakeFetch(S2);
  assert.strictEqual((await U.mobile(S2, { from: d(-7), to: d(0) })).total.ql, 3, "a status ticked as QL now counts, whatever is_ql says");
  const one = await U.mobile(S0, { from: d(-7), to: d(0), brand: "Coastal" });
  const wk = await U.mobile(S0, { days: 7 }); assert.strictEqual(wk.to, d(0)); assert.strictEqual(wk.from, d(-6), "last 7 days in workspace time");
  assert.strictEqual((await U.mobile(S0, { days: 400 })).from, d(-91), "capped at 92 days");
  assert.strictEqual(one.total.crm, 1); assert.deepStrictEqual(one.statuses.map((x) => x.status), ["Not interested"]);
});
test("paging: a sync adding leads mid-load never makes the server read a lead twice (pages by lead id, not offset)", async () => {
  const pad = (n) => String(n).padStart(5, "0");
  let rows = Array.from({ length: 2500 }, (_, i) => ({ lead_id: "L" + pad(i), status: "New" })), calls = 0, paths = [];
  global.fetch = async (url, opt) => {
    const path = decodeURIComponent(String(url).split("/rest/v1/")[1] || ""); paths.push(path); calls++;
    if (calls === 2) rows = rows.concat(Array.from({ length: 300 }, (_, i) => ({ lead_id: "A" + pad(i), status: "New" })));   // sync lands mid-load
    const sorted = rows.slice().sort((a, b) => (a.lead_id < b.lead_id ? -1 : 1));
    const gt = /lead_id=gt\.([^&]+)/.exec(path), lim = /limit=(\d+)/.exec(path), rg = opt && opt.headers && opt.headers.range;
    let out = gt ? sorted.filter((r) => r.lead_id > gt[1]) : sorted;
    if (lim) out = out.slice(0, +lim[1]); else if (rg) { const [a, b] = rg.split("-").map(Number); out = out.slice(a, b + 1); }
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(out), json: async () => out };
  };
  const got = await U.sbAll("crm_leads?select=status&order=lead_id");
  const ids = got.map((r) => r.lead_id);
  assert.strictEqual(new Set(ids).size, ids.length, "no lead read twice");
  assert.ok(ids.filter((x) => x[0] === "L").length === 2500, "every lead that was there is read");
  assert.ok(/select=status,lead_id/.test(paths[0]), "the key column is added to the select");
  rows = Array.from({ length: 2500 }, (_, i) => ({ lead_id: "L" + pad(i), status: "New" })); calls = 0;
  const old = await U.sbAll("crm_leads?select=lead_id,status");   // no unique order: offsets (kept for other tables)
  assert.ok(old.length >= 2500);
});
test("channels: click ids, AI engines, search, social, email, direct", () => {
  assert.strictEqual(U.channelOf({ fbclid: "x" }), "Meta Ads");
  assert.strictEqual(U.channelOf({ gclid: "x" }), "Google Ads");
  assert.strictEqual(U.channelOf({ referrer: "chatgpt.com" }), "ChatGPT");
  assert.strictEqual(U.channelOf({ source: "chatgpt.com" }), "ChatGPT");
  assert.strictEqual(U.channelOf({ referrer: "www.perplexity.ai" }), "Perplexity");
  assert.strictEqual(U.channelOf({ referrer: "gemini.google.com" }), "Gemini");
  assert.strictEqual(U.channelOf({ referrer: "www.google.co.in" }), "Organic search");
  assert.strictEqual(U.channelOf({ referrer: "l.instagram.com" }), "Organic social");
  assert.strictEqual(U.channelOf({ source: "facebook", medium: "paid" }), "Meta Ads");
  assert.strictEqual(U.channelOf({ source: "newsletter", medium: "email" }), "Email");
  assert.strictEqual(U.channelOf({}), "Direct");
});
test("attribution models: credit always adds up to one lead", () => {
  const t = [{ at: 0 }, { at: 864e5 }, { at: 3 * 864e5 }];
  ["first", "last", "linear", "position", "decay"].forEach((m) => {
    const c = U.credits(t, m, 4 * 864e5); assert.ok(Math.abs(c.reduce((a, b) => a + b, 0) - 1) < 1e-9, m);
  });
  assert.deepStrictEqual(U.credits(t, "first", 0), [1, 0, 0]); assert.deepStrictEqual(U.credits(t, "position", 0).map((x) => Math.round(x * 100)), [40, 20, 40]);
});
test("attribution: website journey joined by phone; first click credits ChatGPT, last click the Meta ad; totals = leads", async () => {
  global.fetch = fakeFetch(S0);
  const first = await U.attribution(S0, { from: d(-7), to: d(0), model: "first" });
  const last = await U.attribution(S0, { from: d(-7), to: d(0), model: "last" });
  assert.strictEqual(first.leadsWithWebJourney, 1);
  const sum = (A) => A.rows.reduce((s, r) => s + r.leads, 0);
  assert.strictEqual(Math.round(sum(first)), 4); assert.strictEqual(Math.round(sum(last)), 4);
  assert.ok(first.rows.some((r) => r.channel === "ChatGPT" && r.leads === 1 && r.aiSearch));
  assert.ok(!last.rows.some((r) => r.channel === "ChatGPT"));
  assert.ok(last.rows.some((r) => r.channel === "WhatsApp (no campaign)"));
  const meta = last.rows.filter((r) => r.channel === "Meta Ads")[0];
  assert.strictEqual(meta.spend, 2500 + 600, "Meta spend = listed brands only (Unmapped left out, like every total)");
});
test("Conversions API: QL + sale sent once with hashed keys, lead id and fbc; no dataset → skipped with reason", async () => {
  const S = Object.assign({}, S0, { wonStatuses: ["booked"], capi: { enabled: true, since: d(-30), datasets: { Nexus: "111" } } });
  global.fetch = fakeFetch(S); posted = {}; metaCalls = [];
  const r = await require("../api/_capi").run(S);
  assert.strictEqual(metaCalls.length, 1); const evs = metaCalls[0].body.data;
  assert.ok(metaCalls[0].url.indexOf("/111/events") > 0);
  assert.deepStrictEqual(evs.map((e) => e.event_id).sort(), ["L1-ql", "L2-ql", "L2-won"]);
  const e1 = evs.filter((e) => e.event_id === "L1-ql")[0];
  assert.strictEqual(e1.user_data.lead_id, "1234567890"); assert.strictEqual(e1.user_data.ph[0], U.phHash("9876543210")); assert.ok(!/9876543210/.test(JSON.stringify(e1)), "no raw phone");
  assert.strictEqual(e1.action_source, "system_generated"); assert.strictEqual(e1.custom_data.event_source, "crm");
  assert.strictEqual(r.sent, 3);
});
test("MCP: initialize, tools/list, auth required", async () => {
  global.fetch = fakeFetch(S0);
  const MCP = require("../api/_mcp");
  const call = async (body, auth) => { const out = {}; const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { out.body = b ? JSON.parse(b) : null; out.status = this.statusCode; } };
    await MCP.handle({ method: "POST", headers: auth === false ? {} : { authorization: "Bearer " + API_KEY }, body, query: {} }, res); return out; };
  assert.strictEqual((await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }, false)).status, 401);
  const init = await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
  assert.strictEqual(init.body.result.protocolVersion, "2025-06-18");
  const list = await call({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.ok(list.body.result.tools.some((t) => t.name === "brand_performance"));
  const note = await call({ jsonrpc: "2.0", method: "notifications/initialized" }); assert.strictEqual(note.status, 202);
});
test("collector: only listed sites; phone stored as a hash, never raw", async () => {
  const S = Object.assign({}, S0, { tracking: { enabled: true, domains: ["nexus.example"] } });
  global.fetch = fakeFetch(S); posted = {};
  Object.keys(require.cache).forEach((k) => { if (/[\\/]api[\\/]/.test(k)) delete require.cache[k]; });   // fresh settings cache
  const C = require("../api/collect");
  const call = async (origin, body) => { const out = {}; const res = { statusCode: 0, setHeader() {}, end(b) { out.status = this.statusCode; out.body = b; } };
    await C({ method: "POST", headers: { origin }, body: JSON.stringify(Object.assign({ o: ORG.public_id }, body)), query: {} }, res); return out; };
  assert.strictEqual((await call("https://evil.example", { v: "abcdefghijkl12", k: "touch" })).status, 403);
  assert.strictEqual((await call("https://www.nexus.example", { v: "abcdefghijkl12", k: "form", ph: "98765 43210" })).status, 200);
  assert.ok(posted.web_identities && posted.web_identities[0][0].key_hash === U.phHash("9876543210"));
  assert.ok(!/98765/.test(JSON.stringify(posted)), "raw phone never stored");
});

test("Android APK: downloads/qlarity-android.apk on the website is found (Vercel functions can't read site files); other hosts never asked", async () => {
  const H = require("../api/suite.js"), of = global.fetch, seen = []; let have = true;
  global.fetch = async (u, o) => { seen.push(o.method + " " + u); return { status: have ? 200 : 404, headers: { get: (k) => ({ "content-length": have ? "23500000" : "10",
    "content-type": have ? "application/vnd.android.package-archive" : "text/html", "last-modified": "Tue, 22 Dec 2026 10:00:00 GMT" })[k] } }; };
  const call = (op, host) => new Promise((ok) => { const res = { statusCode: 200, h: {}, setHeader(k, v) { this.h[k.toLowerCase()] = v; }, getHeader(k) { return this.h[k.toLowerCase()]; },
    writeHead(c, h) { this.statusCode = c; Object.assign(this.h, h || {}); }, end(b) { ok({ code: this.statusCode, h: this.h, body: b ? String(b) : "" }); } };
    H({ method: "GET", query: { op }, headers: { host } }, res); });
  const app = process.env.APP_URL, apk = process.env.ANDROID_APK_URL; delete process.env.APP_URL; delete process.env.ANDROID_APK_URL;
  try {
    const j = JSON.parse((await call("app-version", "www.getqlarity.online")).body);
    assert.ok(j.apkAvailable && j.downloadUrl === "/api/suite?op=apk" && j.fileSizeBytes === 23500000 && j.updatedAt === "2026-12-22T10:00:00.000Z");
    const r = await call("apk", "www.getqlarity.online"); assert.strictEqual(r.code, 302); assert.strictEqual(r.h.location, "/downloads/qlarity-android.apk");
    assert.deepStrictEqual(seen, ["HEAD https://www.getqlarity.online/downloads/qlarity-android.apk"], "looked up once, then remembered");
    have = false; assert.strictEqual(JSON.parse((await call("app-version", "evil.example.com")).body).apkAvailable, false); assert.strictEqual(seen.length, 1, "a foreign host is never called");
  } finally { global.fetch = of; if (app !== undefined) process.env.APP_URL = app; if (apk !== undefined) process.env.ANDROID_APK_URL = apk; }
});

test("mobile sources: every share is of CRM leads; Meta's WhatsApp count stays separate, N/A when the CRM has none", async () => {
  assert.strictEqual(U.sourceBucketOf({ lead_source: "Facebook", campaign: "Nexus | Leads" }, "actions:lead"), "leadform");
  assert.strictEqual(U.sourceBucketOf({ lead_source: "Facebook", campaign: "Nexus | LP | Leads" }, "actions:lead"), "landing");
  assert.strictEqual(U.sourceBucketOf({ lead_source: "WhatsApp Cloud API", campaign: "" }, ""), "whatsapp");
  assert.strictEqual(U.sourceBucketOf({ lead_source: "Facebook", campaign: "Nexus | CTWA" }, "actions:onsite_conversion.messaging_conversation_started_7d"), "whatsapp");
  assert.strictEqual(U.sourceBucketOf({ lead_source: "Referral", campaign: "" }, ""), "other");
  assert.strictEqual(U.isMetaWhatsAppRow({ result_indicator: "Messaging conversations started", campaign: "Nexus | Chat" }), true);
  assert.strictEqual(U.isMetaWhatsAppRow({ result_indicator: "actions:onsite_conversion.messaging_conversation_started_7d", campaign: "Nexus" }), true);
  assert.strictEqual(U.isMetaWhatsAppRow({ result_indicator: "actions:lead", campaign: "Nexus_WA_Leads" }), true);
  assert.strictEqual(U.isMetaWhatsAppRow({ result_indicator: "actions:lead", campaign: "Brand_MSG_Oct" }), true);
  assert.strictEqual(U.isMetaWhatsAppRow({ result_indicator: "actions:lead", campaign: "Coastal_Chat_01" }), true);
  assert.strictEqual(U.isMetaWhatsAppRow({ result_indicator: "actions:lead", campaign: "Nexus | Water Park" }), false);
  assert.strictEqual(U.isMetaWhatsAppRow({ result_indicator: "actions:lead", campaign: "Nexus | Launch Awareness" }), false);
  assert.strictEqual(U.isMetaWhatsAppRow({ result_indicator: "actions:lead", campaign: "Nexus | Leads" }), false);

  // Fixture with Meta WhatsApp row (2 conversations for Coastal) + CRM Lead form (2) + Landing page (1) + CRM WhatsApp (1)
  const metaWithWa = META.concat([
    { brand: "Coastal", campaign: "Coastal | WA", adset: "", ad: "", day: d(-1), spend: 400, results: 2, result_indicator: "Messaging conversations started", impressions: 4000, clicks: 80 }
  ]);
  const prevFetch = global.fetch;
  global.fetch = async (url, opt) => {
    const r = await fakeFetch(S0)(url, opt);
    if (String(url).includes("meta_ad_rows")) {
      return { ok: true, status: 200, headers: r.headers, text: async () => JSON.stringify(metaWithWa) };
    }
    return r;
  };
  try {
    const all = await U.mobile(S0, { from: d(-2), to: d(0) });
    const byKey = (arr) => Object.fromEntries(arr.map((s) => [s.key, s]));
    const sa = byKey(all.sources);
    // CRM leads = 2 (lead form) + 1 (landing page) + 1 (WhatsApp) = 4; Meta's 2 conversations are not in the shares
    assert.strictEqual(sa.leadform.dataSource, "crm"); assert.strictEqual(sa.leadform.leads, 2); assert.strictEqual(sa.leadform.sharePct, 0.5);
    assert.strictEqual(sa.landing.dataSource, "crm"); assert.strictEqual(sa.landing.leads, 1); assert.strictEqual(sa.landing.sharePct, 0.25);
    assert.strictEqual(sa.whatsapp.dataSource, "meta"); assert.strictEqual(sa.whatsapp.leads, 2); assert.strictEqual(sa.whatsapp.crm, 1); assert.strictEqual(sa.whatsapp.metaLeads, 2); assert.strictEqual(sa.whatsapp.sharePct, 0.25);
    assert.strictEqual(all.sources.reduce((s, x) => s + x.sharePct, 0), 1);

    const coastalOnly = await U.mobile(S0, { from: d(-2), to: d(0), brand: "Coastal" });
    const sc = byKey(coastalOnly.sources);
    assert.strictEqual(sc.whatsapp.leads, 2); assert.strictEqual(sc.whatsapp.sharePct, 1);
    assert.strictEqual(all.sourcesByBrand.length, 2);
    // Meta conversations for a brand whose CRM leads are never recognised as WhatsApp: N/A, not 0%
    metaWithWa.push({ brand: "Nexus", campaign: "Nexus | Chat", adset: "", ad: "", day: d(-1), spend: 100, results: 7, result_indicator: "Messaging conversations started", impressions: 100, clicks: 5 });
    const sn = byKey((await U.mobile(S0, { from: d(-2), to: d(0), brand: "Nexus" })).sources);
    assert.strictEqual(sn.whatsapp.metaLeads, 7); assert.strictEqual(sn.whatsapp.crm, 0); assert.strictEqual(sn.whatsapp.sharePct, null);
  } finally {
    global.fetch = prevFetch;
  }
});

test("targetReport: FTD & MTD target vs achieved follow Master Report math and keep missing targets null", async () => {
  const cutoff = d(-1);
  const ym = cutoff.slice(0, 7);
  const dim = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
  const elapsed = Number(cutoff.slice(8, 10));
  const S = Object.assign({}, S0, {
    report: {
      months: {
        [ym]: {
          brands: {
            Nexus: { leads: 310, cpl: 150, budget: 31000 }
          }
        }
      }
    }
  });
  global.fetch = fakeFetch(S);
  const rep = await U.targetReport(S, { day: cutoff });
  const nx = rep.brands.find((b) => b.brand === "Nexus");
  const co = rep.brands.find((b) => b.brand === "Coastal");
  assert.strictEqual(rep.daysInMonth, dim);
  assert.strictEqual(rep.daysElapsed, elapsed);
  assert.strictEqual(nx.ftd.leadTarget, Math.round((310 / dim) * 100) / 100);
  assert.strictEqual(nx.ftd.leadAchieved, 10);
  assert.strictEqual(nx.ftd.crm, 2);
  assert.strictEqual(nx.mtd.leadTarget, Math.round(((310 / dim) * elapsed) * 100) / 100);
  assert.strictEqual(nx.mtd.leadAchieved, 20);
  assert.strictEqual(nx.actualMtdCpl, 125);
  assert.strictEqual(nx.cplAchPct, 1.2);
  assert.strictEqual(co.hasTargets, false);
  assert.strictEqual(co.ftd.leadTarget, null);
  assert.strictEqual(co.ftd.leadAchPct, null);
  assert.deepStrictEqual(rep.missingTargetBrands, ["Coastal"]);
  assert.strictEqual(rep.outsideListedBrands.ftdSpend, 300);
  assert.strictEqual(rep.total.ftd.leadTarget, nx.ftd.leadTarget);
  assert.strictEqual(rep.total.ftd.leadAchPct, nx.ftd.leadAchPct, "total ach% excludes brands without targets");
  // Coastal has Meta leads but no target: in the projected leads, not in the pace against the target
  const pre = { leads: [], meta: [{ brand: "Nexus", campaign: "Nexus | Leads", day: cutoff, spend: 100, results: 20, result_indicator: "actions:lead" },
    { brand: "Coastal", campaign: "Coastal | Leads", day: cutoff, spend: 100, results: 30, result_indicator: "actions:lead" }] };
  const rp = await U.targetReport(S, { day: cutoff, pre }), np = rp.brands.find((b) => b.brand === "Nexus");
  assert.ok(rp.total.projectedMonthLeads > np.projectedMonthLeads);
  assert.strictEqual(rp.total.leadPacePct, np.leadPacePct, "total pace excludes brands without targets");
  const none = await U.targetReport(Object.assign({}, S, { report: {} }), { day: cutoff, pre });
  assert.strictEqual(none.total.leadPacePct, null);
});

test("campaignDrill: adset-level and ad-level metrics, qualification, excluded campaigns, and (Not set) buckets", async () => {
  const pre = {
    meta: [
      { brand: "Nexus", campaign: "Nexus | Leads", adset: "Lookalike 2%", ad: "Video A", day: d(-1), spend: 600, results: 6, result_indicator: "actions:lead", impressions: 6000, clicks: 60 },
      { brand: "Nexus", campaign: "Nexus | Leads", adset: "Lookalike 2%", ad: "Static B", day: d(-1), spend: 400, results: 4, result_indicator: "actions:lead", impressions: 4000, clicks: 40 },
      { brand: "Nexus", campaign: "Nexus | Leads", adset: "Broad", ad: "Carousel C", day: d(-1), spend: 500, results: 5, result_indicator: "actions:lead", impressions: 5000, clicks: 50 },
      { brand: "Nexus", campaign: "Nexus | Leads", adset: "", ad: "Legacy D", day: d(-1), spend: 200, results: 2, result_indicator: "actions:lead", impressions: 1000, clicks: 10 },
      { brand: "Nexus", campaign: "Nexus | Traffic", adset: "Retarget", ad: "Banner", day: d(-1), spend: 300, results: 90, result_indicator: "actions:landing_page_view", impressions: 3000, clicks: 90 }
    ],
    leads: [
      { lead_id: "D1", created_on: ts(-1), campaign: "Nexus | Leads", adset: "Lookalike 2%", ad: "Video A", status: "Interested", brand: "Nexus" },
      { lead_id: "D2", created_on: ts(-1), campaign: "Nexus | Leads", adset: "Lookalike 2%", ad: "Video A", status: "Not interested", brand: "Nexus" },
      { lead_id: "D3", created_on: ts(-1), campaign: "Nexus | Leads", adset: "Lookalike 2%", ad: "Static B", status: "Booked", brand: "Nexus" },
      { lead_id: "D4", created_on: ts(-1), campaign: "Nexus | Leads", adset: "Broad", ad: "Carousel C", status: "New Lead", brand: "Nexus" }
    ]
  };
  const S = Object.assign({}, S0, { wonStatuses: ["booked"], dealValue: { Nexus: 10000 } });
  const adsetsRes = await U.campaignDrill(S, { from: d(-2), to: d(0), campaign: "Nexus | Leads", pre });
  assert.strictEqual(adsetsRes.level, "adset");
  assert.strictEqual(adsetsRes.rows.length, 3);
  assert.strictEqual(adsetsRes.total.spend, 1700);
  assert.strictEqual(adsetsRes.total.crm, 4);
  assert.strictEqual(adsetsRes.total.ql, 2);
  assert.strictEqual(adsetsRes.total.junk, 1);
  assert.strictEqual(adsetsRes.total.won, 1);

  const lal = adsetsRes.rows.find((r) => r.adset === "Lookalike 2%");
  assert.strictEqual(lal.spend, 1000);
  assert.strictEqual(lal.adCount, 2);
  assert.strictEqual(lal.crm, 3);
  assert.strictEqual(lal.ql, 2);
  assert.strictEqual(lal.junk, 1);
  assert.strictEqual(lal.cpl, 100);
  assert.strictEqual(lal.cpql, 500);

  const notSet = adsetsRes.rows.find((r) => r.adset === "(Not set)");
  assert.strictEqual(notSet.spend, 200);

  const adsRes = await U.campaignDrill(S, { from: d(-2), to: d(0), campaign: "Nexus | Leads", adset: "Lookalike 2%", pre });
  assert.strictEqual(adsRes.level, "ad");
  assert.strictEqual(adsRes.rows.length, 2);
  const vidA = adsRes.rows.find((r) => r.ad === "Video A");
  assert.strictEqual(vidA.spend, 600);
  assert.strictEqual(vidA.crm, 2);
  assert.strictEqual(vidA.ql, 1);
  assert.strictEqual(vidA.junk, 1);
  assert.strictEqual(vidA.cpql, 600);

  const notSetAds = await U.campaignDrill(S, { from: d(-2), to: d(0), campaign: "Nexus | Leads", adset: "(Not set)", pre });
  assert.strictEqual(notSetAds.rows.length, 1);
  assert.strictEqual(notSetAds.rows[0].ad, "Legacy D");

  const exclRes = await U.campaignDrill(S, { from: d(-2), to: d(0), campaign: "Nexus | Traffic", pre });
  assert.strictEqual(exclRes.total.spend, 300);
  assert.strictEqual(exclRes.total.metaLeads, 0, "excluded campaign keeps spend but excludes results");
});

(async () => {
  for (const [name, fn] of tests) {
    try { await DB.withOrg(ORG, fn); passed++; console.log("✓ " + name); } catch (e) { console.log("✗ " + name + "\n   " + e.message); }
  }
  console.log("\n" + passed + "/" + tests.length + " passed");
  if (passed !== tests.length) process.exit(1);
})();
