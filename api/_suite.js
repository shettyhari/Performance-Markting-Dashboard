// Attribution suite: shared helpers and data functions for /api/suite (team, cron, MCP, extension) and /api/collect.
// Everything runs inside one workspace (api/_db.js withOrg): sbFetch only ever reads and writes that workspace.
// Numbers follow the dashboard's agreed definitions (CLAUDE.md): Meta leads = lead / chat Results (excluded campaigns left out),
// CRM leads by created day (workspace time zone) with repeat leads left out, QL = qualified statuses, sale = statuses ticked as "Sale" on the QL statuses page,
// ratios from summed totals, totals = listed brands only (Unmapped shown on its own), N/A (null) when a denominator is 0 or data is missing.
const crypto = require("crypto");
const D = require("./_db");
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 92;
const { send, same, sbFetch, sbAll, cronAllowed } = D;
/* machine access (MCP server, Chrome extension): the workspace's API key, as a Bearer header or ?key= → that workspace, or null */
const orgFromApiKey = (req) => D.orgFromKey(D.bearer(req) || (req.query && req.query.key) || "", "api");
const loadSettings = () => D.orgSettings();

/* ---------- small helpers ---------- */
const clean = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const lc = (v) => clean(v).toLowerCase();
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const phone10 = (v) => { const d = String(v == null ? "" : v).replace(/\D+/g, ""); return d.length >= 10 ? d.slice(-10) : ""; };
const phHash = (v) => { const p = phone10(v); return p ? sha(D.phoneCC() + p) : ""; };   // E.164 digits (country code + number), as Meta expects
const emHash = (v) => { const e = lc(v); return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? sha(e) : ""; };
const isNum = (x) => typeof x === "number" && isFinite(x);
const div = (a, b) => (isNum(a) && isNum(b) && b > 0 ? a / b : null);
const istDay = (off) => D.orgDay(off);
const addDays = (iso, d) => new Date(Date.parse(iso + "T00:00:00Z") + d * 864e5).toISOString().slice(0, 10);
const daysIn = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5) + 1;
const istToMs = (s) => { if (!s) return NaN; const x = String(s).replace(" ", "T").slice(0, 19); return Date.parse(x + "Z") - D.tzMs(); };   // workspace wall-clock → UTC ms
const callMs = (s) => { if (!s) return NaN; const x = String(s).trim(); return /([Zz]|[+-]\d{2}:?\d{2})$/.test(x) ? Date.parse(x) : istToMs(x); };
const isLeadInd = (ind) => { const t = String(ind || ""); return t === "" || /lead|form|messag|conversation|whatsapp/i.test(t); };
function range(from, to) {
  to = DAY_RE.test(to || "") ? to : istDay(0);
  from = DAY_RE.test(from || "") ? from : addDays(to, -29);
  if (from > to) { const x = from; from = to; to = x; }
  if (daysIn(from, to) > MAX_DAYS) from = addDays(to, -(MAX_DAYS - 1));
  return { from, to };
}
/* lead status → "ql" | "junk" | "other": the dashboard's own rule (app.html classifyStatus / statusKind, same default word lists),
   so the app and the website agree. Negative words win over buying-intent words; a manual override wins over both. */
const QL_POS_DEF = ["qualified","interested","details shared","shared details","site visit","visit scheduled","visit done","meeting","discussion scheduled","proposal","negotiation","token","payment","booked","booking","converted","closed won","won","hot","ready to invest","agreement"];
const QL_NEG_DEF = ["not interested","not qualified","unqualified","disqualified","lost","junk","invalid","wrong","duplicate","spam","fake","not reachable","unreachable","no response","dnd","rejected","cold","dead","not eligible","below budget","low budget","no budget","not connected"];
function statusKinder(S) {
  S = S || {}; const ov = S.qlOverride || {}, memo = new Map();
  const words = (a, d) => (Array.isArray(a) ? a : d).map((w) => (w ? String(w).toLowerCase() : "")).filter(Boolean);
  const pos = words(S.qlPos, QL_POS_DEF), neg = words(S.qlNeg, QL_NEG_DEF), negJunk = Array.isArray(S.qlNeg) && S.qlNeg.length ? neg : QL_NEG_DEF;
  const exact = new Set((Array.isArray(S.qlStatuses) ? S.qlStatuses : []).map((x) => String(x || "").trim().toLowerCase()).filter(Boolean));
  const hit = (list, l, ln) => list.some((w) => l.indexOf(w) >= 0 || ln.indexOf(w.replace(/[-_]+/g, " ")) >= 0);
  return (status) => {
    if (!status || status === "(no status)") return "other";
    const l = String(status).toLowerCase(); if (memo.has(l)) return memo.get(l);
    const ln = l.replace(/[-_]+/g, " "), o = ov[l];
    const k = o === "Junk" ? "junk" : o === "QL" ? "ql" : o !== "Not QL" && !hit(neg, l, ln) && (hit(pos, l, ln) || exact.has(l)) ? "ql" : hit(negJunk, l, ln) ? "junk" : "other";
    memo.set(l, k); return k;
  };
}
function brander(S) {
  const kws = (S.keywords || []).filter((k) => k && k[0] && k[1]).map((k) => [String(k[0]).toLowerCase(), k[1]]);
  return (t) => { const s = String(t || "").toLowerCase(); if (!s) return "Unmapped"; for (const k of kws) if (s.indexOf(k[0]) >= 0) return k[1]; return "Unmapped"; };
}
const wonSet = (S) => new Set((S.wonStatuses || []).map(lc).filter(Boolean));
const isWon = (status, W) => W.size > 0 && W.has(lc(status));
const dealValue = (S, brand) => { const v = Number(((S.dealValue || {})[brand])); return isFinite(v) && v > 0 ? v : null; };

/* ---------- traffic channels (website tracking) ---------- */
const AI_ENGINES = [["ChatGPT", /(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$|^openai$|^chatgpt/],
  ["Perplexity", /(^|\.)perplexity\.ai$|^perplexity/], ["Gemini", /(^|\.)gemini\.google\.com$|(^|\.)bard\.google\.com$|^gemini/],
  ["Claude", /(^|\.)claude\.ai$|^claude/], ["Copilot", /(^|\.)copilot\.microsoft\.com$|^copilot/], ["Grok", /(^|\.)grok\.com$|^grok/],
  ["DeepSeek", /(^|\.)deepseek\.com$|^deepseek/]];
const SEARCH = /(^|\.)(google\.[a-z.]+|bing\.com|yahoo\.com|duckduckgo\.com|yandex\.[a-z.]+|ecosia\.org)$/;
const SOCIAL = [["Facebook", /(^|\.)(facebook\.com|fb\.com|m\.facebook\.com|l\.facebook\.com)$|^(facebook|fb)$/], ["Instagram", /(^|\.)instagram\.com$|^(instagram|ig)$/],
  ["LinkedIn", /(^|\.)(linkedin\.com|lnkd\.in)$|^linkedin/], ["YouTube", /(^|\.)(youtube\.com|youtu\.be)$|^youtube/], ["X", /(^|\.)(twitter\.com|x\.com|t\.co)$|^(twitter|x)$/],
  ["WhatsApp", /(^|\.)(whatsapp\.com|wa\.me)$|^whatsapp/]];
const AI_NAMES = new Set(AI_ENGINES.map((x) => x[0]));
/* one touch → channel name, as LeadJourney does: click ids first, then UTMs, then the referrer */
function channelOf(t) {
  const src = lc(t.source), med = lc(t.medium), ref = lc(t.referrer);
  const paid = /^(cpc|ppc|paid|paidsocial|paid_social|paid-social|cpm|display|ads?)$/.test(med);
  if (t.fbclid && (paid || !src || /facebook|instagram|fb|ig|meta/.test(src))) return "Meta Ads";
  if (t.gclid) return "Google Ads";
  if (t.msclkid) return "Microsoft Ads";
  for (const a of AI_ENGINES) if (a[1].test(src) || a[1].test(ref)) return a[0];
  if (paid && /facebook|instagram|fb|ig|meta/.test(src)) return "Meta Ads";
  if (paid && /google/.test(src)) return "Google Ads";
  if (paid) return "Paid · " + (src || "other");
  if (/e-?mail|newsletter/.test(med) || /newsletter|mailchimp|klaviyo/.test(src)) return "Email";
  if (/whatsapp/.test(src) || /whatsapp/.test(med)) return "WhatsApp";
  if (src && (t.custom || (Array.isArray(t.customChannels) && t.customChannels.indexOf(src) >= 0))) return src;
  for (const s of SOCIAL) if (s[1].test(src) || s[1].test(ref)) return "Organic social";
  if (SEARCH.test(ref) || /^(google|bing|yahoo|duckduckgo)$/.test(src) || med === "organic") return "Organic search";
  if (src) return "Referral · " + src;
  if (ref) return "Referral";
  return "Direct";
}
/* a CRM lead with no web touch: where the CRM says it came from */
function channelOfLead(L) {
  if (clean(L.campaign)) return "Meta Ads";
  const s = lc(L.lead_source);
  if (!s) return "Unknown";
  if (/whatsapp/.test(s)) return "WhatsApp (no campaign)";
  if (/google/.test(s)) return "Google Ads";
  if (/facebook|instagram|meta/.test(s)) return "Meta Ads";
  if (/web|site|landing|form/.test(s)) return "Website (source unknown)";
  if (/call|phone|ivr/.test(s)) return "Phone call";
  if (/referr|walk/.test(s)) return "Referral / walk-in";
  return "CRM · " + clean(L.lead_source);
}

/* ---------- data loaders ---------- */
async function metaRows(from, to) {
  return sbAll("meta_ad_rows?select=brand,campaign,adset,ad,day,spend,results,result_indicator,impressions,clicks&day=gte." + from + "&day_end=lte." + to + "&order=id");
}
async function googleRows(from, to) {
  try { return await sbAll("google_ad_rows?select=brand,campaign,day,spend,conversions,impressions,clicks&day=gte." + from + "&day=lte." + to + "&order=id"); } catch (e) { return []; }
}
async function crmLeads(from, to, extra) {
  const cols = "lead_id,created_on,lead_source,campaign,adset,ad,status,brand,is_ql,owner,manager,prev_lead" + (extra ? "," + extra : "");
  const rows = await sbAll("crm_leads?select=" + cols + "&created_on=gte." + from + "&created_on=lt." + addDays(to, 1) + "&prev_lead=is.null&order=lead_id");   // paged by lead id (see _db.js sbAll)
  return rows.sort((a, b) => (a.created_on < b.created_on ? -1 : a.created_on > b.created_on ? 1 : 0));
}

/* brand and campaign numbers with the dashboard's definitions */
function newAcc(k) { return { key: k, spend: 0, metaLeads: 0, imp: 0, clicks: 0, crm: 0, ql: 0, junk: 0, won: 0 }; }
function finish(o, S, wonOn) {
  o.cpl = div(o.spend, o.metaLeads); o.cpql = div(o.spend, o.ql); o.qlRate = div(o.ql, o.crm); o.junkRate = div(o.junk, o.crm);
  o.ctr = div(o.clicks, o.imp); o.cpc = div(o.spend, o.clicks); o.cpm = isNum(div(o.spend, o.imp)) ? div(o.spend, o.imp) * 1000 : null;
  if (!wonOn) { o.won = null; o.saleRate = null; o.costPerSale = null; o.estRevenue = null; o.estRoas = null; return o; }
  o.saleRate = div(o.won, o.crm); o.costPerSale = div(o.spend, o.won);
  o.estRoas = isNum(o.estRevenue) ? div(o.estRevenue, o.spend) : null;
  return o;
}
function round(o) { const r = {}; Object.keys(o).forEach((k) => { const v = o[k]; r[k] = isNum(v) ? Math.round(v * 100) / 100 : v; }); return r; }

async function performance(S, opt) {
  const R = range(opt.from, opt.to), brandOf = brander(S), W = wonSet(S), wonOn = W.size > 0;
  const excl = new Set((S.excludedCampaigns || []).map(lc));
  const [meta, leads] = opt.pre ? [opt.pre.meta, opt.pre.leads] : await Promise.all([metaRows(R.from, R.to), crmLeads(R.from, R.to)]);
  const kind = statusKinder(S);
  const listed = (S.brands || []).slice(), isListed = (b) => listed.indexOf(b) >= 0;
  const campBrand = {};
  const by = {}, camps = {};
  const get = (m, k) => m[k] || (m[k] = newAcc(k));
  meta.forEach((r) => {
    const b = r.brand || brandOf(r.campaign); campBrand[lc(r.campaign)] = b;
    if (opt.brand && opt.brand !== b) return;
    const lead = isLeadInd(r.result_indicator) && !excl.has(lc(r.campaign)) ? Number(r.results) || 0 : 0;
    [get(by, b), get(camps, b + "|" + r.campaign)].forEach((o) => { o.spend += Number(r.spend) || 0; o.metaLeads += lead; o.imp += Number(r.impressions) || 0; o.clicks += Number(r.clicks) || 0; });
    camps[b + "|" + r.campaign].brand = b; camps[b + "|" + r.campaign].campaign = r.campaign;
  });
  leads.forEach((L) => {
    const b = L.campaign ? (campBrand[lc(L.campaign)] || L.brand || brandOf(L.campaign)) : (L.brand || "No campaign");
    if (opt.brand && opt.brand !== b) return;
    const w = isWon(L.status, W), targets = [get(by, b)];
    if (L.campaign) { const c = get(camps, b + "|" + L.campaign); c.brand = b; c.campaign = L.campaign; targets.push(c); }
    const junk = !L.is_ql && kind(L.status) === "junk";
    targets.forEach((o) => { o.crm++; if (L.is_ql) o.ql++; if (junk) o.junk++; if (w) { o.won++; const v = dealValue(S, b); if (v === null) o.revMissing = true; else o.rev = (o.rev || 0) + v; } });
  });
  const valueOn = Object.keys(S.dealValue || {}).some((b) => dealValue(S, b) !== null);
  const fin = (o) => { o.estRevenue = valueOn && wonOn ? (o.won === 0 ? 0 : o.revMissing ? null : o.rev || 0) : null; delete o.rev; delete o.revMissing; return round(finish(o, S, wonOn)); };
  const brands = listed.map((b) => fin(Object.assign(by[b] || newAcc(b), { brand: b })));
  const total = newAcc("TOTAL"); let revOk = true, rev = 0;
  brands.forEach((o) => { ["spend", "metaLeads", "imp", "clicks", "crm", "ql", "junk"].forEach((k) => { total[k] += o[k] || 0; }); if (wonOn) total.won += o.won || 0;
    if (isNum(o.estRevenue)) rev += o.estRevenue; else if (o.won) revOk = false; });
  total.estRevenue = valueOn && wonOn && revOk ? rev : null;
  const totalRow = round(finish(Object.assign(total, { brand: "TOTAL (listed brands)" }), S, wonOn));
  const outside = Object.keys(by).filter((b) => !isListed(b)).map((b) => fin(Object.assign(by[b], { brand: b })));
  const campaigns = Object.values(camps).map(fin).filter((c) => !opt.brand || c.brand === opt.brand);
  return { from: R.from, to: R.to, definitions: DEFINITIONS, salesConfigured: wonOn, dealValuesConfigured: valueOn, total: totalRow, brands, outsideListedBrands: outside, campaigns };
}
const DEFINITIONS = "Meta leads = Ads Manager lead/chat Results (excluded campaigns left out). CRM leads = leads in the workspace's CRM by created day (workspace time zone), repeat leads left out. QL = qualified statuses. " +
  "Sales = statuses ticked as Sale (null when none are ticked). Est. revenue = sales × the brand's average deal value from Settings (null when a value is missing). " +
  "CPL = spend ÷ Meta leads, CPQL = spend ÷ QL, cost per sale = spend ÷ sales, est. ROAS = est. revenue ÷ spend. Totals = listed brands only. null = not available.";

/* ---------- attribution ---------- */
const MODELS = { first: "First click", last: "Last click", linear: "Linear", position: "Position-based (40/20/40)", decay: "Time decay (7-day half-life)" };
function credits(touches, model, endMs) {
  const n = touches.length; if (!n) return [];
  if (n === 1) return [1];
  if (model === "first") return touches.map((_, i) => (i === 0 ? 1 : 0));
  if (model === "last") return touches.map((_, i) => (i === n - 1 ? 1 : 0));
  if (model === "linear") return touches.map(() => 1 / n);
  if (model === "position") { if (n === 2) return [0.5, 0.5]; return touches.map((_, i) => (i === 0 || i === n - 1 ? 0.4 : 0.2 / (n - 2))); }
  const w = touches.map((t) => Math.pow(0.5, Math.max(0, (endMs - t.at) / (7 * 864e5)))), s = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / s);
}
async function inChunks(list, size, fn) { const out = []; for (let i = 0; i < list.length; i += size) out.push(...(await fn(list.slice(i, i + size)))); return out; }
const inList = (arr) => encodeURIComponent("(" + arr.map((s) => '"' + String(s).replace(/"/g, '\\"') + '"').join(",") + ")");
/* touches per lead: website touches and call events of the visitors / phone keys for this lead, then the CRM's own source as the closing touch */
async function journeys(S, leads) {
  const keyOf = {}, hashes = { ph: new Set(), em: new Set() }, phoneKeys = new Set();
  leads.forEach((L) => { const p = phHash(L.phone), e = emHash(L.email), pk = clean(L.phone_key); keyOf[L.lead_id] = { p, e, pk };
    if (p) hashes.ph.add(p); if (e) hashes.em.add(e); if (pk) phoneKeys.add(pk); });
  let ids = [];
  try {
    for (const t of ["ph", "em"]) if (hashes[t].size)
      ids = ids.concat(await inChunks(Array.from(hashes[t]), 80, (c) => sbFetch("web_identities?select=vid,key_type,key_hash&key_type=eq." + t + "&key_hash=in." + inList(c))));
  } catch (e) { ids = []; }   // tracking tables not created yet
  const vidsByKey = {}; ids.forEach((r) => { (vidsByKey[r.key_type + r.key_hash] = vidsByKey[r.key_type + r.key_hash] || new Set()).add(r.vid); });
  const allVids = Array.from(new Set(ids.map((r) => r.vid)));
  let ev = [];
  try {
    ev = allVids.length ? await inChunks(allVids, 80, (c) => sbFetch("web_events?select=vid,at,kind,channel,source,medium,campaign,content,term,path,host,referrer,fbclid,gclid,msclkid&kind=in.(touch,form,whatsapp,call)&vid=in." + inList(c) + "&order=at&limit=5000")) : [];
  } catch (e) { ev = []; }
  const evByVid = {}; ev.forEach((e) => { (evByVid[e.vid] = evByVid[e.vid] || []).push(e); });
  let calls = [];
  const callCols = "call_id,vid,phone_key,brand,campaign,gclid,fbclid,utm_source,utm_medium,utm_campaign,duration_sec,disposition,direction,recording_url,started_at";
  try {
    const byCall = new Map();
    if (phoneKeys.size) {
      const r1 = await inChunks(Array.from(phoneKeys), 80, (c) => sbFetch("call_events?select=" + callCols + "&phone_key=in." + inList(c) + "&order=started_at&limit=5000"));
      (r1 || []).forEach((c) => byCall.set(c.call_id || (c.started_at + "|" + c.phone_key + "|" + c.vid), c));
    }
    if (allVids.length) {
      const r2 = await inChunks(allVids, 80, (c) => sbFetch("call_events?select=" + callCols + "&vid=in." + inList(c) + "&order=started_at&limit=5000"));
      (r2 || []).forEach((c) => byCall.set(c.call_id || (c.started_at + "|" + c.phone_key + "|" + c.vid), c));
    }
    calls = Array.from(byCall.values());
  } catch (e) { calls = []; }   // call_events table not created yet in older DBs
  const callsByPk = {}, callsByVid = {};
  calls.forEach((c) => {
    if (c.phone_key) (callsByPk[c.phone_key] = callsByPk[c.phone_key] || []).push(c);
    if (c.vid) (callsByVid[c.vid] = callsByVid[c.vid] || []).push(c);
  });
  const out = {};
  leads.forEach((L) => {
    const k = keyOf[L.lead_id], vids = new Set();
    if (k.p) (vidsByKey["ph" + k.p] || []).forEach((v) => vids.add(v));
    if (k.e) (vidsByKey["em" + k.e] || []).forEach((v) => vids.add(v));
    const end = istToMs(L.created_on), start = end - 90 * 864e5;
    let t = [];
    vids.forEach((v) => (evByVid[v] || []).forEach((e) => { const at = Date.parse(e.at);
      if (!isFinite(at) || at > end + 5 * 60000 || at < start) return;
      if (e.kind === "touch") t.push({ at, channel: e.channel || "Direct", campaign: e.campaign || "", source: e.source, medium: e.medium, path: e.path, host: e.host, web: true, kind: "touch", fbclid: e.fbclid, gclid: e.gclid });
      else if (e.kind === "call") {
        const hasSrc = !!(e.fbclid || e.gclid || e.msclkid || e.source || e.medium || e.referrer);
        t.push({ at, channel: hasSrc ? channelOf(e) : "Phone call", campaign: e.campaign || "", source: e.source, medium: e.medium, path: e.path, host: e.host, web: true, kind: "call", fbclid: e.fbclid, gclid: e.gclid });
      }
    }));
    const leadCallMap = new Map();
    if (k.pk) (callsByPk[k.pk] || []).forEach((c) => leadCallMap.set(c.call_id || (c.started_at + "|" + c.phone_key + "|" + c.vid), c));
    vids.forEach((v) => (callsByVid[v] || []).forEach((c) => leadCallMap.set(c.call_id || (c.started_at + "|" + c.phone_key + "|" + c.vid), c)));
    const leadCalls = [];
    leadCallMap.forEach((c) => {
      const at = callMs(c.started_at);
      if (!isFinite(at)) return;
      const hasSrc = !!(c.gclid || c.fbclid || c.utm_source || c.utm_medium);
      const ch = hasSrc ? channelOf({ source: c.utm_source, medium: c.utm_medium, fbclid: c.fbclid, gclid: c.gclid }) : "Phone call";
      const item = { at, channel: ch, campaign: c.campaign || c.utm_campaign || "", source: c.utm_source || "", medium: c.utm_medium || "", fbclid: c.fbclid || "", gclid: c.gclid || "",
        kind: "call", call: true, callId: c.call_id || "", durationSec: Number(c.duration_sec) || 0, disposition: c.disposition || "", direction: c.direction || "inbound", recordingUrl: c.recording_url || "" };
      leadCalls.push(item);
      if (at <= end + 5 * 60000 && at >= start) t.push(item);
    });
    leadCalls.sort((a, b) => a.at - b.at);
    t.sort((a, b) => a.at - b.at);
    if (L.campaign) t.push({ at: end, channel: "Meta Ads", campaign: L.campaign, adset: L.adset, ad: L.ad, crm: true, kind: "crm" });
    else if (!t.length) t.push({ at: end, channel: channelOfLead(L), campaign: "", crm: true, kind: "crm" });
    t = t.filter((x, i) => i === 0 || x.kind === "call" || t[i - 1].kind === "call" || !(x.channel === t[i - 1].channel && x.campaign === t[i - 1].campaign));   // repeat visits from the same source count once
    out[L.lead_id] = { touches: t, web: vids.size > 0, calls: leadCalls };
  });
  return out;
}
async function attribution(S, opt) {
  const R = range(opt.from, opt.to), model = MODELS[opt.model] ? opt.model : "last", level = opt.by === "campaign" ? "campaign" : "channel";
  const brandOf = brander(S), W = wonSet(S), wonOn = W.size > 0;
  const [leadsAll, meta, goog] = await Promise.all([crmLeads(R.from, R.to, "phone,email,phone_key"), metaRows(R.from, R.to), googleRows(R.from, R.to)]);
  const campBrand = {}; meta.forEach((r) => { campBrand[lc(r.campaign)] = r.brand || brandOf(r.campaign); });
  const listed = new Set(S.brands || []), keep = (b) => (opt.brand ? b === opt.brand : listed.has(b));   // like every total: listed brands only
  const leads = leadsAll.filter((L) => { L.b = L.campaign ? (campBrand[lc(L.campaign)] || L.brand || brandOf(L.campaign)) : (L.brand || "No campaign"); return keep(L.b); });
  const J = await journeys(S, leads);
  const rows = {}, paths = {};
  const row = (k, ch) => rows[k] || (rows[k] = { key: k, channel: ch, leads: 0, ql: 0, won: 0, rev: 0, revMissing: false, spend: null });
  let withWeb = 0;
  leads.forEach((L) => {
    const j = J[L.lead_id], t = j.touches, c = credits(t, model, istToMs(L.created_on)), w = isWon(L.status, W), v = dealValue(S, L.b);
    if (j.web) withWeb++;
    t.forEach((x, i) => { if (!c[i]) return; const k = level === "campaign" ? x.channel + " · " + (x.campaign || "(no campaign)") : x.channel, o = row(k, x.channel);
      if (level === "campaign") o.campaign = x.campaign || "";
      o.leads += c[i]; if (L.is_ql) o.ql += c[i]; if (w) { o.won += c[i]; if (v === null) o.revMissing = true; else o.rev += c[i] * v; } });
    const p = t.map((x) => x.channel).join(" → "), P = paths[p] || (paths[p] = { path: p, steps: t.length, leads: 0, ql: 0, won: 0 });
    P.leads++; if (L.is_ql) P.ql++; if (w) P.won++;
  });
  // spend: Meta from synced Ads Manager rows, Google from google_ad_rows, other channels from Settings › Attribution › channel costs
  const metaBy = {}, googBy = {}; let metaSpend = 0, googSpend = 0;
  meta.forEach((r) => { const b = r.brand || brandOf(r.campaign); if (!keep(b)) return; const s = Number(r.spend) || 0; metaSpend += s; metaBy[lc(r.campaign)] = (metaBy[lc(r.campaign)] || 0) + s; });
  goog.forEach((r) => { if (!keep(r.brand || brandOf(r.campaign))) return; const s = Number(r.spend) || 0; googSpend += s; googBy[lc(r.campaign)] = (googBy[lc(r.campaign)] || 0) + s; });
  const custom = {};
  (S.channelCosts || []).forEach((c) => { if (!c || !c.channel || !/^\d{4}-\d{2}$/.test(c.month || "") || !(Number(c.amount) > 0)) return; if (opt.brand && c.brand && c.brand !== opt.brand) return;
    const m0 = c.month + "-01", m1 = addDays(addDays(m0, 32).slice(0, 8) + "01", -1), a = R.from > m0 ? R.from : m0, b = R.to < m1 ? R.to : m1; if (a > b) return;
    custom[c.channel] = (custom[c.channel] || 0) + Number(c.amount) * daysIn(a, b) / daysIn(m0, m1); });
  const valueOn = Object.keys(S.dealValue || {}).some((b) => dealValue(S, b) !== null);
  const list = Object.values(rows).map((o) => {
    if (level === "channel") o.spend = o.channel === "Meta Ads" ? metaSpend : o.channel === "Google Ads" ? googSpend : isNum(custom[o.channel]) ? custom[o.channel] : null;
    else o.spend = o.channel === "Meta Ads" && o.campaign ? (metaBy[lc(o.campaign)] || 0) : o.channel === "Google Ads" && o.campaign ? (googBy[lc(o.campaign)] || 0) : null;
    const r = { key: o.key, channel: o.channel, campaign: o.campaign, aiSearch: AI_NAMES.has(o.channel), leads: o.leads, ql: o.ql, spend: o.spend,
      cpl: div(o.spend, o.leads), cpql: div(o.spend, o.ql), qlRate: div(o.ql, o.leads) };
    if (wonOn) { r.won = o.won; r.costPerSale = div(o.spend, o.won); r.estRevenue = valueOn ? (o.revMissing ? null : o.rev) : null; r.estRoas = div(r.estRevenue, o.spend); }
    return round(r);
  }).sort((a, b) => b.leads - a.leads);
  const pathList = Object.values(paths).sort((a, b) => b.leads - a.leads).slice(0, 25);
  return { from: R.from, to: R.to, model, modelName: MODELS[model], by: level, leads: leads.length, leadsWithWebJourney: withWeb, salesConfigured: wonOn,
    note: "Credit is split across each lead's touches; a lead with one touch gives that touch full credit. Website touches come from lp-track.js and are linked by the phone or email the visitor submitted. " +
      "Spend: Meta and Google from the synced ad accounts; other channels only where a cost is entered in Settings › Attribution & sync. Credited numbers can be fractional.",
    rows: list, paths: pathList, models: MODELS };
}
async function journey(S, leadId) {
  const rows = await sbFetch("crm_leads?select=lead_id,created_on,lead_source,campaign,adset,ad,status,brand,is_ql,owner,manager,first_call,tat_min,phone,email,phone_key,fb_lead_id&lead_id=eq." + encodeURIComponent(leadId));
  const L = rows && rows[0]; if (!L) return null;
  const J = await journeys(S, [L]);
  let capi = []; try { capi = await sbFetch("capi_events?select=stage,event_name,status,detail,match_keys,sent_at,created_at&lead_id=eq." + encodeURIComponent(leadId) + "&order=id"); } catch (e) {}
  const W = wonSet(S), end = istToMs(L.created_on), j = J[L.lead_id];
  const postCalls = (j.calls || []).filter((c) => c.at > end + 5 * 60000);
  const allTouches = j.touches.concat(postCalls).sort((a, b) => a.at - b.at);
  return { lead: { id: L.lead_id, created: L.created_on, source: L.lead_source, brand: L.brand, campaign: L.campaign, adset: L.adset, ad: L.ad, status: L.status, qualified: !!L.is_ql,
    sale: W.size ? isWon(L.status, W) : null, owner: L.owner, manager: L.manager, firstCall: L.first_call, tatMin: L.tat_min, hasPhone: !!L.phone, hasEmail: !!L.email, hasFacebookLeadId: !!L.fb_lead_id },
    touches: allTouches.map((t) => Object.assign({ at: new Date(t.at).toISOString(), channel: t.channel, campaign: t.campaign || "", adset: t.adset || "", ad: t.ad || "", source: t.source || "", medium: t.medium || "",
      page: t.host ? t.host + (t.path || "") : "", from: t.call ? "Call" : t.crm ? "CRM" : "Website", kind: t.kind || (t.crm ? "crm" : "touch") },
      t.kind === "call" ? { durationSec: t.durationSec != null ? t.durationSec : null, disposition: t.disposition || "", direction: t.direction || "", recordingUrl: t.recordingUrl || "", callId: t.callId || "" } : {})),
    sentToMeta: capi };
}
async function findLeads(q) {
  const s = clean(q); if (!s) return [];
  const p = phone10(s);
  const filt = p ? "phone=like." + encodeURIComponent("*" + p) : /^\d+$/.test(s) ? "lead_id=eq." + encodeURIComponent(s) : "or=" + encodeURIComponent("(lead_id.eq." + s + ",lead_name.ilike.*" + s.replace(/[*,()]/g, "") + "*)");
  return sbFetch("crm_leads?select=lead_id,created_on,lead_name,brand,campaign,status,is_ql&" + filt + "&order=created_on.desc&limit=20");
}
async function trend(S, opt) {
  const R = range(opt.from, opt.to), gran = opt.granularity === "week" ? "week" : opt.granularity === "month" ? "month" : "day";
  const keyOf = (d) => gran === "month" ? d.slice(0, 7) : gran === "week" ? addDays(d, -((new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7)) : d;
  const brandOf = brander(S), W = wonSet(S), excl = new Set((S.excludedCampaigns || []).map(lc));
  const listed = new Set(S.brands || []);
  const [meta, leads] = opt.pre ? [opt.pre.meta, opt.pre.leads] : await Promise.all([metaRows(R.from, R.to), crmLeads(R.from, R.to)]);
  const kind = statusKinder(S);
  const by = {}, campBrand = {}, get = (k) => by[k] || (by[k] = newAcc(k));
  meta.forEach((r) => { const b = r.brand || brandOf(r.campaign); campBrand[lc(r.campaign)] = b; if (opt.brand ? b !== opt.brand : !listed.has(b)) return;
    const o = get(keyOf(r.day)); o.spend += Number(r.spend) || 0; if (isLeadInd(r.result_indicator) && !excl.has(lc(r.campaign))) o.metaLeads += Number(r.results) || 0; o.imp += Number(r.impressions) || 0; o.clicks += Number(r.clicks) || 0; });
  leads.forEach((L) => { const b = L.campaign ? (campBrand[lc(L.campaign)] || L.brand || brandOf(L.campaign)) : (L.brand || "No campaign"); if (opt.brand ? b !== opt.brand : !listed.has(b)) return;
    const o = get(keyOf(String(L.created_on).slice(0, 10))); o.crm++; if (L.is_ql) o.ql++; else if (kind(L.status) === "junk") o.junk++; if (isWon(L.status, W)) o.won++; });
  const total = newAcc("TOTAL");
  Object.values(by).forEach((o) => ["spend", "metaLeads", "imp", "clicks", "crm", "ql", "junk", "won"].forEach((k) => { total[k] += o[k]; }));
  const rows = Object.keys(by).sort().map((k) => round(finish(Object.assign(by[k], { period: k, estRevenue: null }), S, W.size > 0)));
  return { from: R.from, to: R.to, granularity: gran, brand: opt.brand || "All listed brands", rows, total: round(finish(Object.assign(total, { estRevenue: null }), S, W.size > 0)) };
}

const SOURCE_BUCKETS = [
  { key: "leadform", label: "Lead form" },
  { key: "landing", label: "Landing page" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "other", label: "Other" }
];

const WA_META_RE = /whatsapp|ctwa|click[_\s-]*to[_\s-]*wa|messag|conversation|wtsp|wapp|(?:^|[^a-z0-9])(wa|msg|chat|chats)(?:[^a-z0-9]|$)/i;

function isMetaWhatsAppRow(r) {
  return WA_META_RE.test(clean(r && r.result_indicator)) ||
    WA_META_RE.test(clean(r && r.campaign)) ||
    WA_META_RE.test(clean(r && r.adset)) ||
    WA_META_RE.test(clean(r && r.ad));
}

function sourceBucketOf(L, campInd) {
  const src = lc(L && L.lead_source), camp = lc(L && L.campaign), ind = lc(campInd || "");
  if (/whatsapp|\bwa\b|ctwa|cloud\s*api|aisensy|interakt|wati/.test(src)) return "whatsapp";
  if (/lead\s*form|instant\s*form|fb\s*lead|leadgen|lead\s*ad/.test(src)) return "leadform";
  if (/landing|\blp\b|website|\bweb\b|microsite|wordpress|webflow|unbounce|organic|seo|direct|google/.test(src)) return "landing";
  if (WA_META_RE.test(ind) || /whatsapp|\bwa\b|ctwa|click\s*to\s*wa/.test(camp)) return "whatsapp";
  if (/landing|\blp\b|website|\bweb\b|microsite/.test(camp) && !/lead\s*form|instant\s*form/.test(camp)) return "landing";
  if (/leadgen|lead_grouped/.test(ind) || /lead\s*form|instant\s*form|\bform\b/.test(camp)) return "leadform";
  if (/facebook|instagram|\bfb\b|\big\b|meta/.test(src)) return "leadform";
  if (src && !/unknown|crm|call|phone|ivr|walk|referr/.test(src) && /form|page|site|web/.test(src)) return "landing";
  return "other";
}

function round4(v) {
  return isNum(v) ? Math.round(v * 10000) / 10000 : v;
}

function round2(v) {
  return isNum(v) ? Math.round(v * 100) / 100 : v;
}

/* sharePct = the source's CRM leads ÷ all CRM leads, the same count for every source. Meta's WhatsApp conversations are a figure of their own
   (leads / metaLeads of the WhatsApp row, dataSource "meta": the app reads the row by these) and never go into a share. WhatsApp's share is
   N/A when Meta reports conversations but no CRM lead is recognised as WhatsApp: missing, not 0. */
function buildSourceRows(bucketMap, wonOn, metaWaCount) {
  const waLeads = isNum(metaWaCount) && metaWaCount > 0 ? metaWaCount : 0;
  const totalCrm = SOURCE_BUCKETS.reduce((s, b) => s + ((bucketMap[b.key] && bucketMap[b.key].crm) || 0), 0);
  return SOURCE_BUCKETS
    .filter((b) => b.key !== "other" || ((bucketMap[b.key] && bucketMap[b.key].crm) || 0) > 0)
    .map((b) => {
      const o = bucketMap[b.key] || { crm: 0, ql: 0, junk: 0, won: 0, raw: new Set() };
      const isWa = b.key === "whatsapp";
      const leads = isWa ? round2(waLeads) : o.crm;
      return {
        key: b.key,
        label: b.label,
        dataSource: isWa ? "meta" : "crm",
        leads,
        metaLeads: isWa ? round2(waLeads) : null,
        crm: o.crm,
        ql: o.ql,
        junk: o.junk,
        won: wonOn ? o.won : null,
        sharePct: isWa && !o.crm && waLeads > 0 ? null : round4(div(o.crm, totalCrm)),
        qlRate: round4(div(o.ql, o.crm)),
        junkRate: round4(div(o.junk, o.crm)),
        rawSources: Array.from(o.raw).slice(0, 5)
      };
    });
}

/* ---------- the Android app: one call with everything its dashboard shows ----------
   Meta / CRM rows are read once; qualified and junk come from each lead's status with the dashboard's rule (statusKinder), so the
   phone shows what the website shows. Counts and names of brands / campaigns / statuses / sources only: no lead names, phones or emails.
   Source shares are all of CRM leads; Meta's WhatsApp conversations are given beside them as a separate count. */
async function mobile(S, opt) {
  const days = Math.round(Number(opt.days) || 0);   // "last N days" in the workspace's time zone (the phone's own date may differ)
  const R = days > 0 && !opt.from ? range(addDays(istDay(0), -(Math.min(MAX_DAYS, days) - 1)), istDay(0)) : range(opt.from, opt.to), kind = statusKinder(S);
  const [meta, leads, ups] = await Promise.all([metaRows(R.from, R.to), crmLeads(R.from, R.to),
    sbFetch("uploads?select=meta_files,crm_file,uploaded_at&order=uploaded_at.desc&limit=40").catch(() => [])]);
  leads.forEach((L) => { L.is_ql = kind(L.status) === "ql"; });
  const pre = { meta, leads }, base = { from: R.from, to: R.to, brand: opt.brand || "", pre };
  const [P, T] = await Promise.all([performance(S, base), trend(S, Object.assign({ granularity: "day" }, base))]);
  /* status and source breakdown for the same leads the totals count (listed brands, or the chosen brand) */
  const brandOf = brander(S), W = wonSet(S), excl = new Set((S.excludedCampaigns || []).map(lc));
  const campBrand = {}, campInd = {}, listed = new Set(S.brands || []), st = {};
  const srcAll = {}, srcByBrand = {}, metaWaByBrand = {};
  let metaWaAll = 0;
  const addSrc = (map, L, k, w, junk) => {
    const o = map[k] || (map[k] = { crm: 0, ql: 0, junk: 0, won: 0, raw: new Set() });
    o.crm++; if (L.is_ql) o.ql++; if (junk) o.junk++; if (w) o.won++;
    const rawLabel = clean(L.lead_source); if (rawLabel) o.raw.add(rawLabel);
  };
  meta.forEach((r) => {
    const ck = lc(r.campaign);
    const b = r.brand || brandOf(r.campaign);
    campBrand[ck] = b;
    const ind = clean(r.result_indicator);
    if (ind && (!campInd[ck] || isLeadInd(ind))) campInd[ck] = ind;
    if (opt.brand ? b !== opt.brand : !listed.has(b)) return;
    if (!excl.has(ck) && isLeadInd(ind) && isMetaWhatsAppRow(r)) {
      const cnt = Number(r.results) || 0;
      metaWaAll += cnt;
      metaWaByBrand[b] = (metaWaByBrand[b] || 0) + cnt;
    }
  });
  leads.forEach((L) => {
    const ck = lc(L.campaign);
    const b = L.campaign ? (campBrand[ck] || L.brand || brandOf(L.campaign)) : (L.brand || "No campaign");
    if (opt.brand ? b !== opt.brand : !listed.has(b)) return;
    const s = clean(L.status) || "(no status)"; st[s] = (st[s] || 0) + 1;
    const bucket = sourceBucketOf(L, campInd[ck]);
    const w = isWon(L.status, W);
    const junk = !L.is_ql && kind(L.status) === "junk";
    addSrc(srcAll, L, bucket, w, junk);
    const bm = srcByBrand[b] || (srcByBrand[b] = {});
    addSrc(bm, L, bucket, w, junk);
  });
  const statuses = Object.keys(st).map((s) => ({ status: s, n: st[s], kind: kind(s) })).sort((a, b) => b.n - a.n);
  const sources = buildSourceRows(srcAll, P.salesConfigured, metaWaAll);
  const sourcesByBrand = (opt.brand ? [opt.brand] : (S.brands || []).slice())
    .filter((b) => srcByBrand[b] || metaWaByBrand[b] > 0)
    .map((b) => ({ brand: b, sources: buildSourceRows(srcByBrand[b] || {}, P.salesConfigured, metaWaByBrand[b] || 0) }));
  let metaSync = null, crmSync = null;
  (ups || []).forEach((u) => { const m = Array.isArray(u.meta_files) ? u.meta_files.join(" ") : String(u.meta_files || "");
    if (!metaSync && /meta api/i.test(m)) metaSync = u.uploaded_at; if (!crmSync && /crm api/i.test(String(u.crm_file || ""))) crmSync = u.uploaded_at; });
  return { from: R.from, to: R.to, maxDays: MAX_DAYS, brand: opt.brand || "", listedBrands: (S.brands || []).slice(), salesConfigured: P.salesConfigured,
    total: P.total, brands: P.brands, outsideListedBrands: P.outsideListedBrands, campaigns: P.campaigns.filter((c) => c.spend > 0 || c.crm > 0).sort((a, b) => b.spend - a.spend || b.crm - a.crm),
    trend: T.rows, statuses: statuses.slice(0, 40), sources, sourcesByBrand, lastSync: { meta: metaSync, crm: crmSync },
    definitions: DEFINITIONS + " Junk = not-qualified statuses (Settings › QL statuses). Qualified and junk follow each lead's current status. Source shares = the source's CRM leads ÷ all CRM leads; the WhatsApp conversations / leads count from Meta Ads is separate and not part of the shares." };
}

async function signalHealth(S, days) {
  const d = Math.min(MAX_DAYS, Math.max(1, Math.round(Number(days) || 30)));
  const to = istDay(0), from = addDays(to, -(d - 1));
  const brandOf = brander(S), W = wonSet(S);
  const [leads, calls] = await Promise.all([
    crmLeads(from, to, "phone,email,phone_key,email_key,fb_lead_id,first_call,extra"),
    sbAll("call_events?select=call_id,vid,phone_key,gclid,fbclid,started_at&started_at=gte." + from + "&started_at=lt." + addDays(to, 1) + "&order=started_at", 50000).catch(() => [])
  ]);
  const J = leads.length ? await journeys(S, leads) : {};
  let withGclid = 0, withFb = 0, withPhone = 0, withEmail = 0, slaPending = 0;
  const byBrand = {}, listed = (S.brands || []).slice();
  listed.forEach((b) => { byBrand[b] = { brand: b, leads: 0, ql: 0, won: 0, readyForPrimary: false }; });
  const leadPhoneKeys = new Set();
  leads.forEach((L) => {
    if (L.phone_key) leadPhoneKeys.add(L.phone_key);
    const j = J[L.lead_id] || { touches: [] };
    const touches = j.touches || [];
    const ex = (L.extra && typeof L.extra === "object") ? L.extra : {};
    if (touches.some((t) => !!t.gclid) || !!(ex.gclid || ex.GCLID)) withGclid++;
    if (clean(L.fb_lead_id) || touches.some((t) => !!t.fbclid) || !!(ex.fbclid || ex.fbc)) withFb++;
    if (phHash(L.phone) || L.phone_key) withPhone++;
    if (emHash(L.email) || L.email_key) withEmail++;
    if (String(L.created_on || "").slice(0, 10) === to && (L.first_call === null || L.first_call === undefined || L.first_call === "")) slaPending++;
    const b = L.brand || (L.campaign ? brandOf(L.campaign) : "Unmapped");
    if (!byBrand[b]) byBrand[b] = { brand: b, leads: 0, ql: 0, won: 0, readyForPrimary: false };
    byBrand[b].leads++;
    if (L.is_ql) byBrand[b].ql++;
    if (isWon(L.status, W)) byBrand[b].won++;
  });
  const totalLeads = leads.length;
  const pct = (n) => (totalLeads > 0 ? Math.round((n / totalLeads) * 1000) / 10 : null);
  const callsLogged = calls.length;
  const callsMatched = calls.filter((c) => (c.phone_key && leadPhoneKeys.has(c.phone_key)) || !!c.vid).length;
  const brands = listed.map((b) => byBrand[b]).concat(Object.keys(byBrand).filter((b) => listed.indexOf(b) < 0 && byBrand[b].leads > 0).map((b) => byBrand[b]));
  brands.forEach((b) => { b.readyForPrimary = b.ql >= 25 || b.won >= 25; });
  return {
    days: d,
    totalLeads,
    withGclid,
    withFb,
    withPhone,
    withEmail,
    gclidPct: pct(withGclid),
    fbPct: pct(withFb),
    phonePct: pct(withPhone),
    emailPct: pct(withEmail),
    callsLogged,
    callsMatched,
    slaPending,
    brands,
    lagNote: "Meta and Google Ads conversion reporting can lag up to 24 hours; allow 24 hours before judging recent match rates or offline conversion counts."
  };
}

function monthDays(ym) {
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function buildTargetSide(targetLeads, actualLeads, targetBudget, actualSpend, crm, ql) {
  const leadAchPct = div(actualLeads, targetLeads);
  const spendPct = div(actualSpend, targetBudget);
  const syncPct = actualLeads > 0 ? div(crm, actualLeads) : null;
  const cpl = div(actualSpend, actualLeads);
  return {
    leadTarget: isNum(targetLeads) ? round2(targetLeads) : null,
    leadAchieved: round2(actualLeads),
    leadAchPct: round4(leadAchPct),
    budgetAllocated: isNum(targetBudget) ? round2(targetBudget) : null,
    actualSpend: round2(actualSpend),
    spendPct: round4(spendPct),
    crm,
    ql,
    syncPct: round4(syncPct),
    cpl: isNum(cpl) ? round2(cpl) : null
  };
}

/* ---------- MTD & FTD Target vs Achieved report (same formula as app.html Master Report) ----------
   Targets come from S.report.months[YYYY-MM].brands[brand]: { leads, cpl, budget } (whole month totals).
   Daily target = monthly ÷ days in month; MTD target = daily × day of month.
   Missing targets stay null (N/A), never 0. Total ratios use summed numerators/denominators for brands with that target. */
async function targetReport(S, opt) {
  opt = opt || {};
  const cutoff = DAY_RE.test(opt.day || "") ? opt.day : istDay(0);
  const month = cutoff.slice(0, 7);
  const monthStart = month + "-01";
  const daysInMonth = monthDays(month);
  const daysElapsed = Math.max(1, Math.min(daysInMonth, Number(cutoff.slice(8, 10)) || 1));
  const brandOf = brander(S);
  const excl = new Set((S.excludedCampaigns || []).map(lc));
  const kind = statusKinder(S);
  const listed = (S.brands || []).slice();
  const listedSet = new Set(listed);
  const selectedBrands = opt.brand ? [opt.brand] : listed;
  const monthTargets = ((((S.report || {}).months || {})[month] || {}).brands) || {};

  const [meta, leads] = opt.pre
    ? [opt.pre.meta, opt.pre.leads]
    : await Promise.all([metaRows(monthStart, cutoff), crmLeads(monthStart, cutoff)]);

  const ftdAcc = {}, mtdAcc = {}, outside = { ftdSpend: 0, mtdSpend: 0, ftdCrm: 0, mtdCrm: 0, names: new Set() };
  const campBrand = {};
  const get = (map, b) => map[b] || (map[b] = { spend: 0, metaLeads: 0, crm: 0, ql: 0 });

  meta.forEach((r) => {
    const day = String(r.day || "").slice(0, 10);
    if (day < monthStart || day > cutoff) return;
    const ck = lc(r.campaign);
    const b = r.brand || brandOf(r.campaign);
    campBrand[ck] = b;
    const sp = Number(r.spend) || 0;
    const ml = isLeadInd(r.result_indicator) && !excl.has(ck) ? Number(r.results) || 0 : 0;
    if (!listedSet.has(b) && !opt.brand) {
      outside.mtdSpend += sp;
      if (day === cutoff) outside.ftdSpend += sp;
      if (sp > 0) outside.names.add(b || "Unmapped");
      return;
    }
    if (opt.brand && b !== opt.brand) return;
    const m = get(mtdAcc, b);
    m.spend += sp;
    m.metaLeads += ml;
    if (day === cutoff) {
      const f = get(ftdAcc, b);
      f.spend += sp;
      f.metaLeads += ml;
    }
  });

  leads.forEach((L) => {
    const day = String(L.created_on || "").slice(0, 10);
    if (day < monthStart || day > cutoff) return;
    const b = L.campaign ? (campBrand[lc(L.campaign)] || L.brand || brandOf(L.campaign)) : (L.brand || "No campaign");
    const ql = L.is_ql !== undefined ? !!L.is_ql : kind(L.status) === "ql";
    if (!listedSet.has(b) && !opt.brand) {
      outside.mtdCrm++;
      if (day === cutoff) outside.ftdCrm++;
      return;
    }
    if (opt.brand && b !== opt.brand) return;
    const m = get(mtdAcc, b);
    m.crm++;
    if (ql) m.ql++;
    if (day === cutoff) {
      const f = get(ftdAcc, b);
      f.crm++;
      if (ql) f.ql++;
    }
  });

  const posNum = (v) => { const x = Number(v); return isFinite(x) && x > 0 ? x : null; };
  const rows = selectedBrands.map((b) => {
    const tg = monthTargets[b] || {};
    const mLeadsTgt = posNum(tg.leads);
    const mBudgetTgt = posNum(tg.budget);
    const tCpl = posNum(tg.cpl);
    const ftdLeadsTgt = mLeadsTgt !== null ? mLeadsTgt / daysInMonth : null;
    const mtdLeadsTgt = mLeadsTgt !== null ? (mLeadsTgt / daysInMonth) * daysElapsed : null;
    const ftdBudgetTgt = mBudgetTgt !== null ? mBudgetTgt / daysInMonth : null;
    const mtdBudgetTgt = mBudgetTgt !== null ? (mBudgetTgt / daysInMonth) * daysElapsed : null;

    const f = ftdAcc[b] || { spend: 0, metaLeads: 0, crm: 0, ql: 0 };
    const m = mtdAcc[b] || { spend: 0, metaLeads: 0, crm: 0, ql: 0 };
    const mtdCpl = div(m.spend, m.metaLeads);
    const cplAchPct = tCpl !== null && isNum(mtdCpl) && mtdCpl > 0 ? tCpl / mtdCpl : null;
    const projectedLeads = daysElapsed > 0 ? (m.metaLeads / daysElapsed) * daysInMonth : null;
    const leadPacePct = mLeadsTgt !== null && isNum(projectedLeads) ? projectedLeads / mLeadsTgt : null;

    return {
      brand: b,
      hasTargets: mLeadsTgt !== null || mBudgetTgt !== null || tCpl !== null,
      monthlyLeadTarget: mLeadsTgt !== null ? round2(mLeadsTgt) : null,
      monthlyBudget: mBudgetTgt !== null ? round2(mBudgetTgt) : null,
      targetCpl: tCpl !== null ? round2(tCpl) : null,
      actualMtdCpl: isNum(mtdCpl) ? round2(mtdCpl) : null,
      cplAchPct: round4(cplAchPct),
      projectedMonthLeads: isNum(projectedLeads) ? round2(projectedLeads) : null,
      leadPacePct: round4(leadPacePct),
      ftd: buildTargetSide(ftdLeadsTgt, f.metaLeads, ftdBudgetTgt, f.spend, f.crm, f.ql),
      mtd: buildTargetSide(mtdLeadsTgt, m.metaLeads, mtdBudgetTgt, m.spend, m.crm, m.ql)
    };
  });

  // Totals: achieved totals sum all listed brands; achievement % denominators sum ONLY brands with that target set
  const sumField = (fn) => { let s = 0, any = false; rows.forEach((r) => { const v = fn(r); if (isNum(v)) { s += v; any = true; } }); return any ? s : null; };
  const ftdT = sumField((r) => r.ftd.leadTarget);
  const ftdA = sumField((r) => r.ftd.leadAchieved) || 0;
  const ftdAForT = sumField((r) => r.ftd.leadTarget !== null ? r.ftd.leadAchieved : null);
  const ftdB = sumField((r) => r.ftd.budgetAllocated);
  const ftdS = sumField((r) => r.ftd.actualSpend) || 0;
  const ftdSForB = sumField((r) => r.ftd.budgetAllocated !== null ? r.ftd.actualSpend : null);
  const ftdC = sumField((r) => r.ftd.crm) || 0;
  const ftdQ = sumField((r) => r.ftd.ql) || 0;

  const mtdT = sumField((r) => r.mtd.leadTarget);
  const mtdA = sumField((r) => r.mtd.leadAchieved) || 0;
  const mtdAForT = sumField((r) => r.mtd.leadTarget !== null ? r.mtd.leadAchieved : null);
  const mtdB = sumField((r) => r.mtd.budgetAllocated);
  const mtdS = sumField((r) => r.mtd.actualSpend) || 0;
  const mtdSForB = sumField((r) => r.mtd.budgetAllocated !== null ? r.mtd.actualSpend : null);
  const mtdC = sumField((r) => r.mtd.crm) || 0;
  const mtdQ = sumField((r) => r.mtd.ql) || 0;

  const mLeadTgtSum = sumField((r) => r.monthlyLeadTarget);
  const mBudgetSum = sumField((r) => r.monthlyBudget);
  const tCpls = rows.map((r) => r.targetCpl).filter((v) => isNum(v));
  const commonTCpl = tCpls.length && tCpls.every((x) => x === tCpls[0]) ? tCpls[0] : null;
  const totalMtdCpl = div(mtdS, mtdA);
  const totalCplAch = commonTCpl !== null && isNum(totalMtdCpl) && totalMtdCpl > 0 ? commonTCpl / totalMtdCpl : null;
  const totalProj = daysElapsed > 0 ? (mtdA / daysElapsed) * daysInMonth : null;
  // pace compares like with like: only the brands that have a monthly lead target
  const mtdAForPace = sumField((r) => r.monthlyLeadTarget !== null ? r.mtd.leadAchieved : null);
  const paceProj = mtdAForPace !== null ? (mtdAForPace / daysElapsed) * daysInMonth : null;

  const total = {
    brand: opt.brand || "Total",
    hasTargets: rows.some((r) => r.hasTargets),
    monthlyLeadTarget: mLeadTgtSum !== null ? round2(mLeadTgtSum) : null,
    monthlyBudget: mBudgetSum !== null ? round2(mBudgetSum) : null,
    targetCpl: commonTCpl !== null ? round2(commonTCpl) : null,
    actualMtdCpl: isNum(totalMtdCpl) ? round2(totalMtdCpl) : null,
    cplAchPct: round4(totalCplAch),
    projectedMonthLeads: isNum(totalProj) ? round2(totalProj) : null,
    leadPacePct: round4(div(paceProj, mLeadTgtSum)),
    ftd: {
      leadTarget: ftdT !== null ? round2(ftdT) : null,
      leadAchieved: round2(ftdA),
      leadAchPct: ftdT !== null ? round4(div(ftdAForT, ftdT)) : null,
      budgetAllocated: ftdB !== null ? round2(ftdB) : null,
      actualSpend: round2(ftdS),
      spendPct: ftdB !== null ? round4(div(ftdSForB, ftdB)) : null,
      crm: ftdC,
      ql: ftdQ,
      syncPct: ftdA > 0 ? round4(div(ftdC, ftdA)) : null,
      cpl: isNum(div(ftdS, ftdA)) ? round2(div(ftdS, ftdA)) : null
    },
    mtd: {
      leadTarget: mtdT !== null ? round2(mtdT) : null,
      leadAchieved: round2(mtdA),
      leadAchPct: mtdT !== null ? round4(div(mtdAForT, mtdT)) : null,
      budgetAllocated: mtdB !== null ? round2(mtdB) : null,
      actualSpend: round2(mtdS),
      spendPct: mtdB !== null ? round4(div(mtdSForB, mtdB)) : null,
      crm: mtdC,
      ql: mtdQ,
      syncPct: mtdA > 0 ? round4(div(mtdC, mtdA)) : null,
      cpl: isNum(totalMtdCpl) ? round2(totalMtdCpl) : null
    }
  };

  const missingBrands = rows.filter((r) => !r.hasTargets).map((r) => r.brand);
  return {
    month,
    monthStart,
    cutoff,
    daysInMonth,
    daysElapsed,
    brand: opt.brand || "",
    listedBrands: listed,
    updatedAt: new Date().toISOString(),
    missingTargetBrands: missingBrands,
    outsideListedBrands: {
      ftdSpend: round2(outside.ftdSpend),
      mtdSpend: round2(outside.mtdSpend),
      ftdCrm: outside.ftdCrm,
      mtdCrm: outside.mtdCrm,
      names: Array.from(outside.names)
    },
    total,
    brands: rows.sort((a, b) => (b.mtd.actualSpend - a.mtd.actualSpend) || ((b.monthlyLeadTarget || 0) - (a.monthlyLeadTarget || 0)))
  };
}

/* ---------- Campaign → Ad set → Ad drill-down (performance + qualification) ----------
   Uses the same agreed definitions as performance() and mobile():
   Meta leads = lead/chat Results (excluded campaigns left out), CRM leads by created day (repeat leads left out),
   QL = qualified status rule, Junk = not-QL junk statuses, Sale = wonStatuses, ratios from summed totals, null = N/A. */
async function campaignDrill(S, opt) {
  opt = opt || {};
  const days = Math.round(Number(opt.days) || 0);
  const R = days > 0 && !opt.from ? range(addDays(istDay(0), -(Math.min(MAX_DAYS, days) - 1)), istDay(0)) : range(opt.from, opt.to);
  const targetCamp = clean(opt.campaign || "");
  if (!targetCamp) return { from: R.from, to: R.to, campaign: "", adset: null, level: "adset", salesConfigured: wonSet(S).size > 0, total: null, rows: [] };
  const hasAdset = opt.adset !== undefined && opt.adset !== null;
  const rawAdset = hasAdset ? String(opt.adset) : null;
  const targetCampKey = lc(targetCamp);
  const targetAdsetKey = hasAdset ? (lc(rawAdset) === "(not set)" ? "" : lc(rawAdset)) : null;
  const level = hasAdset ? "ad" : "adset";

  const brandOf = brander(S), W = wonSet(S), wonOn = W.size > 0;
  const excl = new Set((S.excludedCampaigns || []).map(lc));
  const kind = statusKinder(S);
  const [meta, leads] = opt.pre ? [opt.pre.meta, opt.pre.leads] : await Promise.all([metaRows(R.from, R.to), crmLeads(R.from, R.to)]);
  const valueOn = Object.keys(S.dealValue || {}).some((b) => dealValue(S, b) !== null);

  const buckets = {};
  const totalAcc = newAcc("TOTAL");
  const getBucket = (k, label, adsetLabel) => {
    if (!buckets[k]) {
      const o = newAcc(k);
      o.campaign = targetCamp;
      o.adset = adsetLabel;
      if (level === "ad") o.ad = label;
      else o._ads = new Set();
      buckets[k] = o;
    }
    return buckets[k];
  };
  const labelOf = (v) => clean(v) || "(Not set)";
  const keyOf = (v) => lc(v);

  meta.forEach((r) => {
    if (lc(r.campaign) !== targetCampKey) return;
    const b = r.brand || brandOf(r.campaign);
    if (opt.brand && opt.brand !== b) return;
    const lead = isLeadInd(r.result_indicator) && !excl.has(targetCampKey) ? Number(r.results) || 0 : 0;
    const sp = Number(r.spend) || 0, imp = Number(r.impressions) || 0, clicks = Number(r.clicks) || 0;
    if (level === "ad") {
      if (keyOf(r.adset) !== targetAdsetKey) return;
      const o = getBucket(keyOf(r.ad), labelOf(r.ad), labelOf(rawAdset));
      [totalAcc, o].forEach((t) => { t.spend += sp; t.metaLeads += lead; t.imp += imp; t.clicks += clicks; });
    } else {
      const o = getBucket(keyOf(r.adset), labelOf(r.adset), labelOf(r.adset));
      const adName = clean(r.ad); if (adName) o._ads.add(lc(adName));
      [totalAcc, o].forEach((t) => { t.spend += sp; t.metaLeads += lead; t.imp += imp; t.clicks += clicks; });
    }
  });

  leads.forEach((L) => {
    if (lc(L.campaign) !== targetCampKey) return;
    const b = L.brand || brandOf(L.campaign);
    if (opt.brand && opt.brand !== b) return;
    const isQl = kind(L.status) === "ql";
    const isJunk = !isQl && kind(L.status) === "junk";
    const w = isWon(L.status, W);
    const v = w ? dealValue(S, b) : null;
    const apply = (t) => {
      t.crm++; if (isQl) t.ql++; if (isJunk) t.junk++;
      if (w) { t.won++; if (v === null) t.revMissing = true; else t.rev = (t.rev || 0) + v; }
    };
    if (level === "ad") {
      if (keyOf(L.adset) !== targetAdsetKey) return;
      const o = getBucket(keyOf(L.ad), labelOf(L.ad), labelOf(rawAdset));
      apply(totalAcc); apply(o);
    } else {
      const o = getBucket(keyOf(L.adset), labelOf(L.adset), labelOf(L.adset));
      const adName = clean(L.ad); if (adName) o._ads.add(lc(adName));
      apply(totalAcc); apply(o);
    }
  });

  const fin = (o) => {
    o.estRevenue = valueOn && wonOn ? (o.won === 0 ? 0 : o.revMissing ? null : o.rev || 0) : null;
    delete o.rev; delete o.revMissing;
    if (o._ads) { o.adCount = o._ads.size; delete o._ads; }
    o.level = level;
    return round(finish(o, S, wonOn));
  };

  const rows = Object.values(buckets)
    .map(fin)
    .filter((r) => r.spend > 0 || r.metaLeads > 0 || r.crm > 0)
    .sort((a, b) => (b.spend - a.spend) || (b.crm - a.crm));

  return {
    from: R.from,
    to: R.to,
    campaign: targetCamp,
    adset: hasAdset ? labelOf(rawAdset) : null,
    level,
    salesConfigured: wonOn,
    total: fin(Object.assign(totalAcc, { campaign: targetCamp, adset: hasAdset ? labelOf(rawAdset) : "" })),
    rows
  };
}

module.exports = { DAY_RE, send, same, sbFetch, sbAll, cronAllowed, orgFromApiKey, loadSettings, clean, lc, sha, phone10, phHash, emHash, isNum, div,
  istDay, addDays, istToMs, range, brander, wonSet, isWon, dealValue, channelOf, channelOfLead, AI_NAMES, MODELS, crmLeads, metaRows, performance, attribution, journey, journeys,
  findLeads, trend, mobile, targetReport, campaignDrill, statusKinder, sourceBucketOf, isMetaWhatsAppRow, signalHealth, DEFINITIONS, inList, inChunks, credits };
