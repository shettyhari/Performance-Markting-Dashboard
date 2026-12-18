// Shared CRM library: direct lead fetching from TeleCRM, HubSpot, Zoho, LeadSquared, etc.,
// and universal lead/call ingestion into crm_leads, call_events, and uploads.
const crypto = require("crypto");
const D = require("./_db");
const send = D.send, sbFetch = D.sbFetch;

const blank = (v) => v === null || v === undefined || (typeof v === "string" && (v.trim() === "" || v.trim() === "-"));
const clean = (v) => (blank(v) ? "" : String(v).replace(/\s+/g, " ").trim());
const nk = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const q = (s) => '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
const normPhone = (v) => { const d = String(v == null ? "" : v).replace(/\D+/g, ""); return d.length >= 7 ? d.slice(-10) : ""; };
const normEmail = (v) => { const e = clean(v).toLowerCase(); return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : ""; };
const normFbLead = (v) => { const x = clean(v).replace(/^l:/i, ""); return /^[0-9]{6,}$/.test(x) ? x : ""; };
const pad = (n) => String(n).padStart(2, "0");
const fmt = (ms) => { const d = new Date(ms); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate()) + " " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + ":" + pad(d.getUTCSeconds()); };
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/* any date/time the CRM may send → "YYYY-MM-DD HH:MM:SS" wall-clock in the workspace time zone */
function istStamp(v) {
  if (blank(v)) return null;
  if (typeof v === "number" || /^\d{10,13}$/.test(String(v).trim())) {
    let n = Number(v); if (n < 1e12) n *= 1000; if (n < 9e11) return null;
    return fmt(n + D.tzMs());
  }
  const s = String(v).trim();
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(s) && /\d{4}-\d{2}-\d{2}T/.test(s)) { const t = Date.parse(s); return isFinite(t) ? fmt(t + D.tzMs()) : null; }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return fmt(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)));
  const ampm = (h, ap) => { h = +h; if (!ap) return h; ap = ap.toLowerCase(); if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0; return h; };
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)?)?/i);
  if (m) { const y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return fmt(Date.UTC(y, +m[2] - 1, +m[1], ampm(m[4] || 0, m[7]), +(m[5] || 0), +(m[6] || 0))); }
  m = s.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*,?\s+(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]m)?)?/i);
  if (m && MON[m[2].toLowerCase()]) return fmt(Date.UTC(+m[3], MON[m[2].toLowerCase()] - 1, +m[1], ampm(m[4] || 0, m[7]), +(m[5] || 0), +(m[6] || 0)));
  return null;
}

const ALIAS = {
  id: ["leadid", "id", "leadsid", "telecrmleadid"],
  created: ["createdon", "createdat", "created", "leadcreatedon", "createdtime", "createddate", "leadcreatedat"],
  source: ["leadsource", "source"],
  campaign: ["facebookcampaignname", "facebookcampaign", "fbcampaignname", "campaignname", "campaign", "utmcampaign"],   // UTM last: website leads with no Facebook campaign
  adset: ["facebookadsetname", "facebookadset", "fbadsetname", "adsetname", "adset"],
  ad: ["facebookad", "facebookadname", "fbadname", "adname", "ad"],
  status: ["status", "leadstatus", "stage"],
  brand: ["brand"],
  firstCall: ["firstattemptedcall", "firstcall", "firstcallat", "firstcalltime", "firstattemptedcallat"],
  owner: ["assigneename", "assignee", "owner", "assignedto", "employeeid"],
  manager: ["assigneemanagername", "manager", "managername"],
  phone: ["phone", "phonenumber", "mobile", "mobilenumber", "contactnumber"],
  email: ["email", "emailid", "emailaddress"],
  name: ["name", "fullname", "leadname", "customername"],
  fbLead: ["facebookleadid", "fbleadid", "metaleadid"],
};

/* flatten one incoming lead item into { normalisedKey: [originalKey, value] } */
function flat(item) {
  if (item && item.json && typeof item.json === "object") item = item.json;
  const out = {};
  const put = (k, v) => {
    const n = nk(k); if (!n || (n in out && !blank(out[n][1]))) return;
    if (v !== null && typeof v === "object") {
      if (Array.isArray(v)) v = v.map((x) => (typeof x === "object" ? JSON.stringify(x) : x)).join(", ");
      else return;
    }
    out[n] = [String(k).trim(), v];
  };
  if (item && item.fields && typeof item.fields === "object") Object.keys(item.fields).forEach((k) => put(k, item.fields[k]));
  if (item && item.properties && typeof item.properties === "object") Object.keys(item.properties).forEach((k) => put(k, item.properties[k]));
  Object.keys(item || {}).forEach((k) => { if (k !== "fields" && k !== "properties" && k !== "actions") put(k, item[k]); });
  return out;
}

function classify(status, S) {
  const l = String(status || "").toLowerCase(); if (!l) return false;
  const ov = (S.qlOverride || {})[l]; if (ov === "QL") return true; if (ov === "Not QL") return false;
  for (const w of S.qlNeg || []) if (w && l.indexOf(String(w).toLowerCase()) >= 0) return false;
  for (const w of S.qlPos || []) if (w && l.indexOf(String(w).toLowerCase()) >= 0) return true;
  return false;
}

function formatCrmApiError(status, errTxt, provider = "TeleCRM") {
  let detail = "";
  try {
    const b = JSON.parse(errTxt);
    detail = (b && typeof b.message === "string" ? b.message : "") ||
             (b && b.error && typeof b.error === "string" ? b.error : "") ||
             (b && b.error && typeof b.error.message === "string" ? b.error.message : "") ||
             (b && typeof b.msg === "string" ? b.msg : "") ||
             (b ? JSON.stringify(b) : "");
  } catch (e) {
    detail = String(errTxt || "").slice(0, 200);
  }

  let msg = provider + " API error (" + status + ")" + (detail ? ": " + detail : "");
  if (status === 401 && provider.toLowerCase().indexOf("telecrm") >= 0) {
    msg += " — Unauthorized. In TeleCRM, please verify: 1) You copied the token from 'Integrations › Website/API › Sync APIs' (do NOT use Async APIs). 2) Your Enterprise ID matches your TeleCRM account. 3) The token is active and not expired.";
  }
  return msg;
}

/* Fetch leads directly from CRM APIs (TeleCRM, HubSpot, Zoho, LeadSquared, Custom) */
async function fetchCrmLeads(S, apiKey, options = {}) {
  const prov = String(S.crmProvider || S.crm_name || "TeleCRM").toLowerCase();
  const limit = options.limit || 500;
  const cleanKey = String(apiKey || "").trim().replace(/^Bearer\s+/i, "");

  if (S.crmEndpointUrl) {
    const r = await fetch(S.crmEndpointUrl, {
      method: "GET",
      headers: { Authorization: "Bearer " + cleanKey, Accept: "application/json" }
    });
    if (!r.ok) {
      const errTxt = await r.text();
      throw new Error(formatCrmApiError(r.status, errTxt, "Custom CRM"));
    }
    const body = await r.json();
    return Array.isArray(body) ? body : body.leads || body.data || [];
  }

  if (prov.indexOf("telecrm") >= 0 || prov === "crm") {
    let entId = clean(S.crmEnterpriseId || S.crmEnterprise || (S.crmConfig && S.crmConfig.enterpriseId) || "");
    if (!entId) {
      // Try to discover enterprise ID using user token
      try {
        const me = await fetch("https://api.telecrm.in/enterprise", { headers: { Authorization: "Bearer " + cleanKey } });
        if (me.ok) {
          const d = await me.json();
          entId = clean((d && (d.id || d.enterpriseId || d.enterprise_id)) || "");
        }
      } catch (e) {}
    }
    if (!entId) {
      throw new Error("TeleCRM Enterprise ID is required. Please enter it in Settings › Data connections › CRM Leads (found in TeleCRM › Settings › Website & API).");
    }

    return teleCrmLeads(entId, cleanKey, S, options);
  }

  if (prov.indexOf("hubspot") >= 0) {
    const target = Math.max(1, Number(limit) || 500);
    const allLeads = [];
    let after = "";
    for (let page = 0; page < 100 && allLeads.length < target; page++) {
      const pageLimit = Math.min(100, target - allLeads.length);
      const url = "https://api.hubapi.com/crm/v3/objects/contacts?limit=" + pageLimit +
        "&properties=firstname,lastname,email,phone,hs_lead_status,utm_campaign,utm_source,utm_medium,createdate,hubspot_owner_id" +
        (after ? "&after=" + encodeURIComponent(after) : "");
      const res = await fetch(url, {
        headers: { Authorization: "Bearer " + cleanKey, Accept: "application/json" }
      });
      if (!res.ok) throw new Error("HubSpot API returned " + res.status + " " + res.statusText);
      const data = await res.json();
      const results = (data && data.results) || [];
      if (!results.length) break;
      results.forEach((c) => {
        const p = c.properties || {};
        allLeads.push({
          id: c.id,
          phone: p.phone,
          email: p.email,
          name: [p.firstname, p.lastname].filter(Boolean).join(" "),
          status: p.hs_lead_status,
          campaign: p.utm_campaign,
          source: p.utm_source,
          medium: p.utm_medium,
          created: p.createdate,
          owner: p.hubspot_owner_id
        });
      });
      after = data && data.paging && data.paging.next && data.paging.next.after ? String(data.paging.next.after) : "";
      if (!after) break;
    }
    return allLeads.slice(0, target);
  }

  if (prov.indexOf("zoho") >= 0) {
    const target = Math.max(1, Number(limit) || 500);
    const allLeads = [];
    for (let page = 1; page <= 100 && allLeads.length < target; page++) {
      const perPage = Math.min(200, target - allLeads.length);
      const url = "https://www.zohoapis.com/crm/v3/Leads?fields=id,Full_Name,Email,Phone,Lead_Status,Lead_Source,Created_Time&per_page=" + perPage + "&page=" + page;
      const res = await fetch(url, {
        headers: { Authorization: "Zoho-oauthtoken " + cleanKey, Accept: "application/json" }
      });
      if (res.status === 204) break;
      if (!res.ok) throw new Error("Zoho CRM API returned " + res.status + " " + res.statusText);
      const data = await res.json();
      const list = (data && data.data) || [];
      if (!list.length) break;
      allLeads.push(...list);
      const more = data && data.info ? Boolean(data.info.more_records) : list.length >= perPage;
      if (!more) break;
    }
    return allLeads.slice(0, target);
  }

  // Fallback: TeleCRM shaped / generic
  throw new Error("Direct sync for CRM provider '" + prov + "' requires CRM Enterprise ID or custom endpoint (Settings › Data connections).");
}

/* ---------- TeleCRM (Sync API: POST /enterprise/{id}/lead/search, newest first, 1–100 per page, total_count) ----------
   Which leads a run asks for:
   - a date range (options.from / options.to, YYYY-MM-DD, workspace days): every lead created in it — "Re-sync past leads"
     in Settings calls this one day at a time, which also refreshes old statuses;
   - otherwise (schedule and "Sync now"): every lead created since the last sync, plus every lead with any activity
     (status change, call, reassignment…) since then — so statuses keep up instead of staying "Fresh".
   Pages until TeleCRM's total_count is reached or the time budget is used (then the result says partial). */
const TELE_BUDGET_MS = 38000, TELE_MAX = 20000;
async function telePage(entId, key, body, skip) {
  const url = "https://next.telecrm.in/autoupdate/v2/enterprise/" + encodeURIComponent(entId) + "/lead/search?limit=100&skip=" + skip;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + key }, body: JSON.stringify(body) });
    if (res.status === 429 && attempt < 2) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
    if (!res.ok) throw new Error(formatCrmApiError(res.status, await res.text(), "TeleCRM"));
    const data = await res.json();
    const list = Array.isArray(data) ? data : (data && (data.data || data.leads || data.result)) || [];
    return { list, total: data && isFinite(+data.total_count) ? +data.total_count : null };
  }
}
async function teleAll(entId, key, body, t0, cap, start = 0) {
  const out = []; let skip = start, total = null, partial = false;
  for (;;) {
    if (Date.now() - t0 > TELE_BUDGET_MS) { partial = true; break; }
    const pg = await telePage(entId, key, body, skip);
    if (pg.total !== null) total = pg.total;
    out.push(...pg.list); skip += pg.list.length;
    if (!pg.list.length || pg.list.length < 100 || (total !== null && skip >= total)) break;
    if (out.length >= cap) { partial = true; break; }
  }
  return { list: out, total, partial, next: skip };
}
/* workspace day "YYYY-MM-DD" → Unix ms of its start */
const dayMs = (day) => Date.parse(String(day).slice(0, 10) + "T00:00:00Z") - D.tzMs();
const ddmmyyyy = (ms) => { const d = new Date(ms + D.tzMs()); return pad(d.getUTCDate()) + "/" + pad(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear() + " " + pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()) + ":" + pad(d.getUTCSeconds()); };
const leadCreated = (item) => { const f = flat(item); for (const a of ALIAS.created) if (a in f && !blank(f[a][1])) return istStamp(f[a][1]); return null; };
/* leads created in [fromMs, toMs); TeleCRM's created_on filter takes a Unix timestamp or its own date format, so the first page is
   checked: if TeleCRM read the bounds differently, it is asked again with DD/MM/YYYY HH:mm:ss; leads outside the range are dropped */
async function teleCreated(entId, key, fromMs, toMs, t0, cap = TELE_MAX, start = 0) {
  const fromDay = fmt(fromMs + D.tzMs()), toDay = fmt(toMs - 1 + D.tzMs());
  const inside = (it) => { const c = leadCreated(it); return !c || (c >= fromDay && c <= toDay); };
  let r = null;
  for (const fmtB of [(x) => x, ddmmyyyy]) {
    const body = { fields: { created_on: { from: fmtB(fromMs), to: fmtB(toMs - 1000) } } };
    const first = await telePage(entId, key, body, start);
    const out = first.list.filter((it) => !inside(it)).length;
    if (first.list.length && out > first.list.length / 4) continue;   // bounds not understood in this format
    r = first.list.length < 100 || (first.total !== null && first.total <= start + 100) ? { list: first.list, total: first.total, partial: false } : await teleAll(entId, key, body, t0, cap, start);
    break;
  }
  if (!r) throw new Error("TeleCRM didn't apply the created-date filter, so the date range can't be synced. Nothing was changed.");
  return { list: r.list.filter(inside), total: r.total, partial: r.partial, next: r.next };
}
/* three pages spread over the range (newest, middle, oldest) instead of only the newest leads */
async function teleSpread(entId, key, fromMs, toMs) {
  const first = await teleCreated(entId, key, fromMs, toMs, Date.now(), 1);
  const total = first.total || first.list.length, list = first.list.slice(), seen = new Set(list.map((x) => JSON.stringify(x)));
  if (total > 100) {
    const lo = fmt(fromMs + D.tzMs()), hi = fmt(toMs - 1 + D.tzMs());
    for (const f of [(x) => x, ddmmyyyy]) {
      const body = { fields: { created_on: { from: f(fromMs), to: f(toMs - 1000) } } }, got = [];
      for (const skip of Array.from(new Set([Math.max(100, Math.floor(total / 2) - 50), Math.max(100, total - 100)]))) got.push(...(await telePage(entId, key, body, skip)).list);
      const ok = got.filter((it) => { const c = leadCreated(it); return !c || (c >= lo && c <= hi); });
      if (ok.length < got.length * 0.75) continue;
      ok.forEach((x) => { const k = JSON.stringify(x); if (!seen.has(k)) { seen.add(k); list.push(x); } });
      break;
    }
  }
  return { list, total };
}
/* of a sample of leads saved from the main workspace only, how many have their phone in this other workspace?
   known = a phone that is certainly there: if TeleCRM's phone search can't find it, the answer is "unknown", never 0 */
async function checkOldLeads(entId, key, known, fromMs, toMs) {
  const forms = (p) => ["91" + p, "+91" + p, p];
  const search = async (ten) => {
    const want = new Set(ten), hit = new Set(), vals = [].concat(...ten.map(forms));
    for (let skip = 0; skip < 500; skip += 100) {
      const pg = await telePage(entId, key, { fields: { phone: vals } }, skip);
      pg.list.forEach((it) => { const f = flat(it); for (const a of ALIAS.phone) if (a in f) { const p = normPhone(f[a][1]); if (want.has(p)) hit.add(p); } });
      if (pg.list.length < 100) break;
    }
    return hit;
  };
  try {
    if (!known || !(await search([known])).size) return { unknown: true };
    const base = "crm_leads?select=phone,sent:extra->>data_sent&source_file=eq." + encodeURIComponent(PRIMARY_FILE) + "&phone=not.is.null&created_on=gte." + encodeURIComponent(fmt(fromMs + D.tzMs())) + "&created_on=lt." + encodeURIComponent(fmt(toMs + D.tzMs()));
    const out = { checked: 0, found: 0, not_sent: 0, not_sent_found: 0 };
    for (const sent of [true, false]) {
      const path = base + (sent ? "&extra->>data_sent=eq.Done" : "&extra->>data_sent=is.null"), n = await D.sbCount(path);
      const people = new Set();
      for (let k = 0; k < 4; k++) (await sbFetch(path + "&order=created_on,lead_id&limit=25&offset=" + Math.floor(Math.max(0, n - 25) * k / 3)) || []).forEach((x) => { const p = normPhone(x.phone); if (p) people.add(p); });
      const list = Array.from(people); let found = 0;
      for (let i = 0; i < list.length; i += 25) found += (await search(list.slice(i, i + 25))).size;
      out.checked += list.length; out.found += found; if (!sent) { out.not_sent = list.length; out.not_sent_found = found; }
    }
    return out;
  } catch (e) { return { unknown: true, error: String((e && e.message) || e).slice(0, 200) }; }
}
async function teleCrmLeads(entId, key, S, options) {
  const t0 = Date.now(), seen = {}, all = [], info = {};
  const add = (list) => list.forEach((it) => { const id = it && (it.id || it._id || it.lead_id || (it.fields && (it.fields.id || it.fields.lead_id))); const k = id ? String(id) : JSON.stringify(it).slice(0, 200); if (!seen[k]) { seen[k] = 1; all.push(it); } });
  if (options.from) {
    const from = dayMs(options.from), to = dayMs(options.to || options.from) + 864e5;
    if (!isFinite(from) || !isFinite(to) || to <= from) throw new Error("Choose a valid date range.");
    const r = await teleCreated(entId, key, from, to, t0, TELE_MAX, Math.max(0, Math.floor(Number(options.skip) || 0))); add(r.list);
    Object.assign(info, { mode: "range", from: options.from, to: options.to || options.from, crm_total: r.total, partial: r.partial }, r.partial ? { next_skip: r.next } : {});
  } else {
    let since = null;
    try { const u = await sbFetch("uploads?select=uploaded_at&crm_file=eq." + encodeURIComponent(options.sourceFile || "CRM API · auto-sync") + "&order=id.desc&limit=1"); since = u && u[0] && Date.parse(u[0].uploaded_at); } catch (e) {}
    const floor = Date.now() - 3 * 864e5;
    since = isFinite(since) && since > floor ? since - 3600e3 : floor;   // an hour of overlap; at most 3 days back (older: Re-sync past leads)
    const nw = await teleCreated(entId, key, since, Date.now() + 60e3, t0); add(nw.list);
    let act = { list: [], partial: false, total: 0 };
    if (Date.now() - t0 < TELE_BUDGET_MS) act = await teleAll(entId, key, { actions: { performed_at: { from: since, to: Date.now() + 60e3 } } }, t0, TELE_MAX);
    else act.partial = true;
    add(act.list);
    Object.assign(info, { mode: "recent", since: fmt(since + D.tzMs()), new_in_crm: nw.list.length, with_activity: act.list.length, partial: nw.partial || act.partial });
  }
  Object.defineProperty(all, "info", { value: info, enumerable: false });
  return all;
}

/* Ingest lead records into crm_leads table and update uploads record */
async function ingestLeads(list, S, options = {}) {
  const sourceFile = options.sourceFile || "CRM API · auto-sync";
  const cc = (S.cols && S.cols.crm) || {};
  const alias = {}; Object.keys(ALIAS).forEach((f) => { alias[f] = [nk(cc[f])].filter(Boolean).concat(ALIAS[f]); });
  const kws = (S.keywords || []).filter((k) => k && k[0] && k[1]).map((k) => [String(k[0]).toLowerCase(), k[1]]);
  const kwBrand = (t) => { const s = String(t || "").toLowerCase(); if (!s) return ""; for (const k of kws) if (s.indexOf(k[0]) >= 0) return k[1]; return "Unmapped"; };
  const nowIst = fmt(Date.now() + D.tzMs());

  // read each lead
  const leads = {}; let noId = 0;
  list.forEach((item) => {
    const f = flat(item), used = {};
    const pick = (field) => { for (const a of alias[field]) if (a in f && !blank(f[a][1])) { used[a] = 1; return f[a][1]; } for (const a of alias[field]) if (a in f) used[a] = 1; return null; };
    const id = clean(pick("id")); if (!id) { noId++; return; }
    const L = { id, created: istStamp(pick("created")), firstCall: istStamp(pick("firstCall")) };
    ["source", "campaign", "adset", "ad", "status", "brand", "owner", "manager", "phone", "email", "name", "fbLead"].forEach((x) => { L[x] = clean(pick(x)); });
    const extra = {}; Object.keys(f).forEach((n) => { if (!used[n] && !blank(f[n][1])) extra[f[n][0]] = typeof f[n][1] === "string" ? f[n][1].trim() : f[n][1]; });
    L.extra = extra; leads[id] = Object.assign(leads[id] || {}, L);
  });
  let ids = Object.keys(leads);
  if (!ids.length) return { received: list.length, saved: 0, new_leads: 0, updated: 0, without_lead_id: noId, error: "None of the leads has a lead id" };

  // what is stored already (keep values the push doesn't send)
  const have = {};
  for (let i = 0; i < ids.length; i += 100) {
    const rows = await sbFetch("crm_leads?select=lead_id,created_on,first_call,lead_source,campaign,adset,ad,status,crm_brand,owner,manager,phone,email,lead_name,fb_lead_id,extra,upload_id,source_file&lead_id=in.(" + encodeURIComponent(ids.slice(i, i + 100).map(q).join(",")) + ")");
    (rows || []).forEach((r) => { have[r.lead_id] = r; });
  }

  // several accounts of one CRM (e.g. two TeleCRM workspaces) share the lead table: a lead id that already
  // belongs to another account's direct sync is never overwritten; it is skipped and reported
  const otherApi = new Set((options.apiSources || []).filter((f) => f && f !== sourceFile));
  const clashes = otherApi.size ? ids.filter((id) => have[id] && otherApi.has(have[id].source_file)) : [];
  if (clashes.length) { const skip = new Set(clashes); ids = ids.filter((id) => !skip.has(id)); }
  const clashInfo = clashes.length ? { id_clashes: clashes.length, id_clash_examples: clashes.slice(0, 5) } : {};
  if (!ids.length) return Object.assign({ received: list.length, saved: 0, new_leads: 0, updated: 0, without_lead_id: noId }, clashInfo);

  // brand: Meta "Brand" per campaign first, then keyword rules
  const camps = Array.from(new Set(ids.map((id) => leads[id].campaign || (have[id] && have[id].campaign) || "").filter(Boolean)));
  const campBrand = {};
  for (let i = 0; i < camps.length; i += 40) {
    const rows = await sbFetch("meta_ad_rows?select=campaign,brand&brand=neq.&campaign=in.(" + encodeURIComponent(camps.slice(i, i + 40).map(q).join(",")) + ")&limit=5000");
    (rows || []).forEach((r) => { if (r.brand && r.brand !== "Unmapped") campBrand[r.campaign.toLowerCase()] = r.brand; });
  }
  const brandOf = (t) => campBrand[String(t || "").toLowerCase()] || kwBrand(t);

  const ownerMap = {}, ownerEmails = Array.from(new Set(ids.map((id) => leads[id].owner).filter((x) => x && x.indexOf("@") > 0).map((x) => x.toLowerCase())));
  if (ownerEmails.length) { try { (await sbFetch("rpc/owner_name_map", { method: "POST", body: JSON.stringify({ emails: ownerEmails }) }) || []).forEach((r) => { ownerMap[r.email] = r; }); } catch (e) { /* names stay as emails */ } }

  // upload record for syncs (one, refreshed every call)
  let up = await sbFetch("uploads?select=id,date_from,date_to&crm_file=eq." + encodeURIComponent(sourceFile) + "&order=id.desc&limit=1");
  let uid;
  if (up && up[0]) uid = up[0].id;
  else {
    const ins = await sbFetch("uploads", { method: "POST", headers: { prefer: "return=representation" }, body: JSON.stringify([{ uploaded_by: sourceFile.indexOf("API") >= 0 ? "crm-auto-sync" : "crm-push", meta_files: [], crm_file: sourceFile, meta_rows: 0, crm_rows: 0 }]) });
    uid = ins[0].id;
  }

  let created = 0, updated = 0, estCreated = 0, noCreated = 0, minDay = null, maxDay = null;
  const estimate = !!options.estimateCreated;
  const out = ids.map((id) => {
    const L = leads[id], o = have[id] || null, pickV = (nv, ov) => (nv ? nv : ov || "");
    if (o) updated++; else created++;
    let createdOn = L.created || (o && o.created_on ? String(o.created_on).replace("T", " ").slice(0, 19) : null);
    const extra = Object.assign({}, (o && o.extra) || {}, L.extra);
    if (!createdOn && estimate) { createdOn = nowIst; estCreated++; extra["Created On source"] = "Time first received (no Created On sent)"; }
    if (!createdOn) noCreated++;
    const firstCall = L.firstCall || (o && o.first_call ? String(o.first_call).replace("T", " ").slice(0, 19) : null);
    const campaign = pickV(L.campaign, o && o.campaign), crmBrand = pickV(L.brand, o && o.crm_brand), status = pickV(L.status, o && o.status);
    const tA = createdOn ? Date.parse(createdOn.replace(" ", "T") + "Z") : NaN, tB = firstCall ? Date.parse(firstCall.replace(" ", "T") + "Z") : NaN;
    const day = createdOn && !(o && o.upload_id && o.upload_id !== uid) ? createdOn.slice(0, 10) : null; if (day && (!minDay || day < minDay)) minDay = day; if (day && (!maxDay || day > maxDay)) maxDay = day;
    const phone = pickV(L.phone, o && o.phone), email = pickV(L.email, o && o.email);
    let owner = L.owner, manager = L.manager;
    if (owner && owner.indexOf("@") > 0) {
      const em = owner.toLowerCase(), mp = ownerMap[em] || {}, oldEm = String((o && o.extra && o.extra["Assignee emailid"]) || "").toLowerCase(), sameAs = !!o && (!oldEm || oldEm === em);
      extra["Assignee emailid"] = em;
      owner = mp.owner || (sameAs && o.owner && o.owner.indexOf("@") < 0 ? o.owner : "") || em;
      if (!manager) manager = mp.manager || (sameAs && o.manager) || "";
    }
    return {
      lead_id: id, created_on: createdOn, first_call: firstCall, lead_source: pickV(L.source, o && o.lead_source), campaign, adset: pickV(L.adset, o && o.adset), ad: pickV(L.ad, o && o.ad),
      status, crm_brand: crmBrand, owner: pickV(owner, o && o.owner), manager: pickV(manager, o && o.manager),
      brand: campaign ? brandOf(campaign) : crmBrand ? brandOf(crmBrand) : "No campaign", is_ql: classify(status, S),
      tat_min: isFinite(tA) && isFinite(tB) && tB >= tA ? Math.round((tB - tA) / 6000) / 10 : null,
      phone: phone || null, email: email || null, lead_name: pickV(L.name, o && o.lead_name) || null, fb_lead_id: normFbLead(L.fbLead) || (o && o.fb_lead_id) || "",
      extra: Object.keys(extra).length ? extra : null,
      upload_id: o && o.upload_id ? o.upload_id : uid, source_file: o && o.source_file ? o.source_file : sourceFile, updated_at: new Date().toISOString(),
      _ph: normPhone(phone), _em: normEmail(email),
    };
  });

  // duplicate-detection keys (hashed in database)
  const vals = [], idx = [];
  out.forEach((r, i) => { if (r._ph) { vals.push("p:" + r._ph); idx.push([i, "phone_key"]); } if (r._em) { vals.push("e:" + r._em); idx.push([i, "email_key"]); } });
  for (let s = 0; s < vals.length; s += 1000) {
    const h = await sbFetch("rpc/lead_keys", { method: "POST", body: JSON.stringify({ vals: vals.slice(s, s + 1000) }) });
    (h || []).forEach((x, k) => { const t = idx[s + k]; out[t[0]][t[1]] = x || ""; });
  }
  out.forEach((r) => { delete r._ph; delete r._em; if (r.phone_key === undefined) r.phone_key = ""; if (r.email_key === undefined) r.email_key = ""; });
  for (let i = 0; i < out.length; i += 500)
    await sbFetch("crm_leads?on_conflict=lead_id", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(out.slice(i, i + 500)) });
  let dupes = null; try { dupes = await sbFetch("rpc/refresh_lead_dupes", { method: "POST", body: "{}" }); } catch (e) { dupes = "skipped: " + e.message; }

  const total = await D.sbCount("crm_leads?select=lead_id&upload_id=eq." + uid);
  const prev = up && up[0] ? up[0] : {};
  await sbFetch("uploads?id=eq." + uid, { method: "PATCH", body: JSON.stringify({ uploaded_at: new Date().toISOString(), crm_rows: total,
    date_from: prev.date_from && prev.date_from < minDay ? prev.date_from : minDay, date_to: prev.date_to && prev.date_to > maxDay ? prev.date_to : maxDay }) });
  return Object.assign({ received: list.length, saved: out.length, new_leads: created, updated, without_lead_id: noId, created_on_estimated: estCreated, without_created_on: noCreated, duplicates_refreshed: dupes, date_from: minDay, date_to: maxDay }, clashInfo);
}

/* CRM accounts this workspace syncs directly: the main one (Settings › Data connections, vault key crm_api_key) and,
   for TeleCRM, extra TeleCRM workspaces in S.crmExtra = [{id, label, enterpriseId, file}] with vault key crm_api_key_<id>.
   Each account's leads keep their own source label (uploads.crm_file / crm_leads.source_file). */
const PRIMARY_FILE = "CRM API · auto-sync";
const EXTRA_ID = /^[a-z0-9]{1,16}$/;
function isTeleCrm(S) { const p = String(S.crmProvider || S.crm_name || "TeleCRM").toLowerCase(); return p.indexOf("telecrm") >= 0 || p === "crm"; }
function crmAccounts(S) {
  S = S || {};
  const main = { id: "", label: clean(S.crmPrimaryLabel) || String(S.crmProvider || "TeleCRM"), file: PRIMARY_FILE, secret: "crm_api_key", paused: isTeleCrm(S) && S.crmMainPaused === true, S };
  if (!isTeleCrm(S) || !Array.isArray(S.crmExtra)) return [main];
  const seen = new Set([PRIMARY_FILE]), ids = new Set();
  const extra = S.crmExtra.filter((x) => x && EXTRA_ID.test(String(x.id || "")) && !ids.has(x.id) && ids.add(x.id)).map((x) => {
    const label = clean(x.label).slice(0, 40) || "TeleCRM " + x.id;
    let file = clean(x.file);
    if (file.indexOf("CRM API · ") !== 0 || seen.has(file)) file = "CRM API · TeleCRM " + x.id;
    seen.add(file);
    return { id: x.id, label, file, secret: "crm_api_key_" + x.id, paused: x.paused === true, S: Object.assign({}, S, { crmEnterpriseId: clean(x.enterpriseId), crmEndpointUrl: "" }) };
  });
  return [main].concat(extra);
}
/* which accounts have a key (status page; never returns the key itself) */
async function crmAccountStatus(S) {
  const out = [];
  for (const a of crmAccounts(S)) { const k = await D.orgSecret(a.secret); out.push({ id: a.id, label: a.label, file: a.file, enterpriseId: a.S.crmEnterpriseId || "", paused: !!a.paused, configured: !!k, last4: k ? String(k).slice(-4) : "" }); }
  return out;
}

/* Look at one extra TeleCRM workspace WITHOUT saving any lead: up to 300 leads spread over those created 3–33 days ago (old
   enough to have been worked) or in options.from–to: statuses, calls, how many are already in Qlarity, how many carry a
   campaign that is in the Meta data; and, the other way round, how many leads that only the main workspace synced
   (a sample of up to 200) exist there too. Counts and status names only. */
async function checkCrm(S, id, options = {}) {
  const a = crmAccounts(S).find((x) => x.id && x.id === String(id || ""));
  if (!a) throw new Error("That TeleCRM workspace isn't saved yet. Try again in a moment.");
  const key = clean(await D.orgSecret(a.secret)).replace(/^Bearer\s+/i, "");
  if (!key) throw new Error("No token saved for this TeleCRM workspace.");
  if (!a.S.crmEnterpriseId) throw new Error("Enter this workspace's Enterprise ID first.");
  const ent = a.S.crmEnterpriseId, isDay = (x) => /^\d{4}-\d{2}-\d{2}$/.test(String(x || ""));
  const to = isDay(options.to) ? dayMs(options.to) + 864e5 : dayMs(fmt(Date.now() + D.tzMs())) - 2 * 864e5;
  const from = isDay(options.from) ? dayMs(options.from) : to - 30 * 864e5;
  if (!(to > from)) throw new Error("Choose a valid date range.");
  const r = await teleSpread(ent, key, from, to);
  const names = {}, camps = {}, ids = [], fb = [], phones = [], alias = (f) => [nk(((S.cols && S.cols.crm) || {})[f])].filter(Boolean).concat(ALIAS[f]);
  let calls = 0, ql = 0;
  r.list.forEach((it) => {
    const f = flat(it), pick = (n) => { for (const k of alias(n)) if (k in f && !blank(f[k][1])) return clean(f[k][1]); return ""; };
    const cp = pick("campaign"); if (cp) camps[cp] = (camps[cp] || 0) + 1;
    const st = pick("status") || "(no status)"; names[st] = (names[st] || 0) + 1; if (classify(st, S)) ql++;
    if (f.callscount && Number(f.callscount[1]) > 0) calls++;
    ids.push(pick("id")); fb.push(normFbLead(pick("fbLead"))); phones.push(normPhone(pick("phone")));
  });
  const keyOf = {}, ph = Array.from(new Set(phones.filter(Boolean)));
  if (ph.length) { const h = await sbFetch("rpc/lead_keys", { method: "POST", body: JSON.stringify({ vals: ph.map((p) => "p:" + p) }) }); (h || []).forEach((x, i) => { keyOf[ph[i]] = x; }); }
  const found = async (col, vals) => {
    const out = new Set(), u = Array.from(new Set(vals.filter(Boolean)));
    for (let i = 0; i < u.length; i += 50) (await sbFetch("crm_leads?select=" + col + "&" + col + "=in.(" + encodeURIComponent(u.slice(i, i + 50).map(q).join(",")) + ")&limit=1000") || []).forEach((x) => out.add(x[col]));
    return out;
  };
  const hId = await found("lead_id", ids), hFb = await found("fb_lead_id", fb), hPh = await found("phone_key", phones.map((p) => keyOf[p]));
  let sameId = 0, sameLead = 0;
  ids.forEach((x, i) => { if (hId.has(x)) sameId++; else if ((fb[i] && hFb.has(fb[i])) || (phones[i] && hPh.has(keyOf[phones[i]]))) sameLead++; });
  const cNames = Object.keys(camps); let inMeta = 0;
  for (let i = 0; i < cNames.length; i += 10) await Promise.all(cNames.slice(i, i + 10).map(async (c) => {
    const m = await sbFetch("meta_ad_rows?select=campaign&campaign=eq." + encodeURIComponent(c) + "&limit=1"); if (m && m.length) inMeta += camps[c]; }));
  const old = await checkOldLeads(ent, key, phones.filter(Boolean)[0], from, to);
  return { with_campaign: cNames.reduce((n, c) => n + camps[c], 0), campaign_in_meta: inMeta, old, checked: r.list.length, total: r.total, from: fmt(from + D.tzMs()).slice(0, 10), to: fmt(to - 1 + D.tzMs()).slice(0, 10), with_calls: calls, qualified: ql, same_id: sameId, same_lead: sameLead,
    statuses: Object.keys(names).sort((x, y) => names[y] - names[x]).slice(0, 25).map((s) => ({ status: s, n: names[s] })) };
}

/* Run full direct CRM sync: every account with a key, one after the other; one failing account doesn't stop the others */
async function syncCrm(S, options = {}) {
  const accs = crmAccounts(S), files = accs.map((a) => a.file);
  const sum = { received: 0, saved: 0, new_leads: 0, updated: 0, without_lead_id: 0, id_clashes: 0 };
  const accounts = []; let withKey = 0, ok = 0, nextSkip = 0;   // nextSkip: where the next call for the same range carries on
  for (const a of accs) {
    if (a.paused) { accounts.push({ label: a.label, skipped: a.id ? "not syncing yet (check it, then start syncing)" : "paused" }); continue; }
    const key = await D.orgSecret(a.secret);
    if (!key) { if (a.id) accounts.push({ label: a.label, skipped: "No API key saved for this TeleCRM workspace." }); continue; }
    withKey++;
    try {
      const leads = await fetchCrmLeads(a.S, key, Object.assign({}, options, { sourceFile: a.file }));
      const r = leads && leads.length ? await ingestLeads(leads, a.S, Object.assign({}, options, { sourceFile: a.file, apiSources: files }))
        : { received: 0, saved: 0, new_leads: 0, updated: 0, message: "No leads returned from CRM." };
      if (leads && leads.info) Object.assign(r, { fetch: leads.info }); if (leads && leads.info && leads.info.partial) { sum.partial = true; if (leads.info.next_skip) nextSkip = nextSkip ? Math.min(nextSkip, leads.info.next_skip) : leads.info.next_skip; }
      Object.keys(sum).forEach((k) => { sum[k] += Number(r[k]) || 0; });
      accounts.push(Object.assign({ label: a.label }, r)); ok++;
    } catch (e) {
      accounts.push({ label: a.label, error: String((e && e.message) || e) });
    }
  }
  if (!withKey && accs.some((a) => a.paused)) return { skipped: "Syncing is paused for every TeleCRM workspace (Settings › Data connections)." };
  if (!withKey) return { skipped: "No CRM API key set for this workspace (Settings › Workspace › Tokens)." };
  const failed = accounts.filter((x) => x.error);
  if (sum.partial) sum.partial = true;
  const res = Object.assign({ done: ok > 0 }, sum, { accounts }, nextSkip ? { next_skip: nextSkip } : {});
  if (!ok) res.error = failed.map((x) => (accs.length > 1 ? x.label + ": " : "") + x.error).join(" · ");
  else if (failed.length) res.warning = "Not synced: " + failed.map((x) => x.label + " (" + x.error + ")").join(" · ");
  if (accs.length === 1 && ok && !sum.received) res.message = "No leads returned from CRM.";
  return res;
}

const CALL_ALIAS = {
  call_id: ["callid", "id", "callsid", "uuid"],
  phone: ["phone", "caller", "callerid", "from", "phonenumber", "mobile", "mobilenumber", "contactnumber", "customerphone"],
  duration_sec: ["durationsec", "duration", "callduration", "billsec", "talktime"],
  disposition: ["disposition", "status", "callstatus", "outcome", "state"],
  direction: ["direction", "calldirection", "type"],
  recording_url: ["recordingurl", "recording", "audiourl", "recordurl"],
  started_at: ["startedat", "createdat", "starttime", "timestamp", "calltime", "createdon", "date"],
  brand: ["brand"],
  campaign: ["campaign", "campaignname", "facebookcampaignname"],
  gclid: ["gclid"],
  fbclid: ["fbclid", "fbc"],
  utm_source: ["utmsource", "source"],
  utm_medium: ["utmmedium", "medium"],
  utm_campaign: ["utmcampaign"],
  vid: ["vid", "visitorid"],
};

/* Ingest inbound call webhook records into call_events, resolving web_identities + web_events */
async function ingestCalls(list, S, options = {}) {
  S = S || {};
  const items = Array.isArray(list) ? list : [];
  const errors = [];
  if (!items.length) return { received: 0, saved: 0, matched_clicks: 0, errors };

  const kws = (S.keywords || []).filter((k) => k && k[0] && k[1]).map((k) => [String(k[0]).toLowerCase(), k[1]]);
  const kwBrand = (t) => { const s = String(t || "").toLowerCase(); if (!s) return ""; for (const k of kws) if (s.indexOf(k[0]) >= 0) return k[1]; return "Unmapped"; };
  const nowIst = fmt(Date.now() + D.tzMs());
  const cc = String((S && S.phoneCountryCode) || D.phoneCC()).replace(/\D+/g, "");
  const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

  const calls = [], seenIds = new Set();
  items.forEach((item, idx) => {
    const f = flat(item);
    const pick = (field) => {
      for (const a of CALL_ALIAS[field]) if (a in f && !blank(f[a][1])) return f[a][1];
      return null;
    };
    const callId = clean(pick("call_id"));
    if (!callId) { errors.push("Call record #" + (idx + 1) + " missing call_id"); return; }
    if (seenIds.has(callId)) return;
    seenIds.add(callId);

    const rawPhone = clean(pick("phone"));
    const digits = rawPhone.replace(/\D+/g, "");
    const p10 = digits.length >= 10 ? digits.slice(-10) : "";
    const leadPh = normPhone(rawPhone);
    const dur = Math.max(0, Math.round(Number(pick("duration_sec")) || 0));
    const dir = clean(pick("direction")).toLowerCase() || "inbound";
    const startedAt = istStamp(pick("started_at")) || nowIst;
    const utmCamp = clean(pick("utm_campaign"));
    const camp = clean(pick("campaign")) || utmCamp;

    calls.push({
      call_id: callId,
      vid: clean(pick("vid")),
      phone_key: "",
      brand: clean(pick("brand")),
      campaign: camp,
      gclid: clean(pick("gclid")),
      fbclid: clean(pick("fbclid")),
      utm_source: clean(pick("utm_source")),
      utm_medium: clean(pick("utm_medium")),
      utm_campaign: utmCamp,
      duration_sec: dur,
      disposition: clean(pick("disposition")),
      direction: dir,
      recording_url: clean(pick("recording_url")),
      started_at: startedAt,
      _leadPh: leadPh,
      _phHash: p10 ? sha(cc + p10) : "",
    });
  });

  if (!calls.length) return { received: items.length, saved: 0, matched_clicks: 0, errors };

  // 1. Hash caller phones via rpc/lead_keys (p:<10digits>)
  const keyVals = [], keyIdx = [];
  calls.forEach((c, i) => { if (c._leadPh) { keyVals.push("p:" + c._leadPh); keyIdx.push(i); } });
  for (let s = 0; s < keyVals.length; s += 1000) {
    try {
      const h = await sbFetch("rpc/lead_keys", { method: "POST", body: JSON.stringify({ vals: keyVals.slice(s, s + 1000) }) });
      (h || []).forEach((x, k) => { calls[keyIdx[s + k]].phone_key = x || ""; });
    } catch (e) { errors.push("lead_keys: " + e.message); }
  }

  // 2. Look up matching web_identities & web_events to recover vid, gclid, fbclid, UTMs
  const hashes = Array.from(new Set(calls.flatMap((c) => [c._phHash, c.phone_key]).filter(Boolean)));
  const vidsByHash = {};
  if (hashes.length) {
    for (let i = 0; i < hashes.length; i += 80) {
      try {
        const rows = await sbFetch("web_identities?select=vid,key_type,key_hash&key_type=eq.ph&key_hash=in." + encodeURIComponent("(" + hashes.slice(i, i + 80).map(q).join(",") + ")"));
        (rows || []).forEach((r) => {
          if (!r.vid || !r.key_hash) return;
          (vidsByHash[r.key_hash] = vidsByHash[r.key_hash] || new Set()).add(r.vid);
        });
      } catch (e) { errors.push("web_identities: " + e.message); break; }
    }
  }

  const allVids = new Set();
  calls.forEach((c) => {
    if (c.vid) allVids.add(c.vid);
    if (c._phHash && vidsByHash[c._phHash]) vidsByHash[c._phHash].forEach((v) => allVids.add(v));
    if (c.phone_key && vidsByHash[c.phone_key]) vidsByHash[c.phone_key].forEach((v) => allVids.add(v));
  });

  const evByVid = {};
  const vidList = Array.from(allVids);
  if (vidList.length) {
    for (let i = 0; i < vidList.length; i += 80) {
      try {
        const ev = await sbFetch("web_events?select=vid,at,kind,channel,source,medium,campaign,fbclid,gclid,brand&vid=in." + encodeURIComponent("(" + vidList.slice(i, i + 80).map(q).join(",") + ")") + "&order=at.desc&limit=5000");
        (ev || []).forEach((e) => { (evByVid[e.vid] = evByVid[e.vid] || []).push(e); });
      } catch (e) { errors.push("web_events: " + e.message); break; }
    }
  }

  // 3. Brand fallback from meta_ad_rows
  const campsToBrand = Array.from(new Set(calls.map((c) => c.campaign).filter(Boolean).concat(
    Object.values(evByVid).flat().map((e) => e.campaign).filter(Boolean))));
  const campBrand = {};
  for (let i = 0; i < campsToBrand.length; i += 40) {
    try {
      const rows = await sbFetch("meta_ad_rows?select=campaign,brand&brand=neq.&campaign=in." + encodeURIComponent("(" + campsToBrand.slice(i, i + 40).map(q).join(",") + ")") + "&limit=5000");
      (rows || []).forEach((r) => { if (r.brand && r.brand !== "Unmapped") campBrand[r.campaign.toLowerCase()] = r.brand; });
    } catch (e) { /* optional */ }
  }
  const brandOf = (t) => campBrand[String(t || "").toLowerCase()] || kwBrand(t);

  let matchedClicks = 0;
  const out = calls.map((c) => {
    const vids = new Set();
    if (c.vid) vids.add(c.vid);
    if (c._phHash && vidsByHash[c._phHash]) vidsByHash[c._phHash].forEach((v) => vids.add(v));
    if (c.phone_key && vidsByHash[c.phone_key]) vidsByHash[c.phone_key].forEach((v) => vids.add(v));

    const callMs = Date.parse(c.started_at.replace(" ", "T") + "Z") - D.tzMs();
    const minMs = isFinite(callMs) ? callMs - 90 * 864e5 : -Infinity;
    const maxMs = isFinite(callMs) ? callMs + 5 * 60000 : Infinity;

    const matchedEv = [];
    vids.forEach((v) => {
      (evByVid[v] || []).forEach((e) => {
        const at = Date.parse(e.at);
        if (!isFinite(at) || (at >= minMs && at <= maxMs)) matchedEv.push({ at: isFinite(at) ? at : 0, e });
      });
    });
    matchedEv.sort((a, b) => b.at - a.at);

    const firstAttr = (fn) => { for (const x of matchedEv) { const v = clean(fn(x.e)); if (v) return v; } return ""; };
    const vid = c.vid || firstAttr((e) => e.vid) || (vids.size ? Array.from(vids)[0] : "");
    const gclid = c.gclid || firstAttr((e) => e.gclid);
    const fbclid = c.fbclid || firstAttr((e) => e.fbclid);
    const utmSource = c.utm_source || firstAttr((e) => e.source);
    const utmMedium = c.utm_medium || firstAttr((e) => e.medium);
    const utmCampaign = c.utm_campaign || firstAttr((e) => e.campaign);
    const campaign = c.campaign || utmCampaign;
    const evBrand = firstAttr((e) => e.brand);
    const brand = c.brand || (campaign ? brandOf(campaign) : evBrand) || "";

    if (matchedEv.length > 0 || gclid || fbclid) matchedClicks++;

    return {
      call_id: c.call_id,
      vid,
      phone_key: c.phone_key,
      brand,
      campaign,
      gclid,
      fbclid,
      utm_source: utmSource,
      utm_medium: utmMedium,
      utm_campaign: utmCampaign,
      duration_sec: c.duration_sec,
      disposition: c.disposition,
      direction: c.direction,
      recording_url: c.recording_url,
      started_at: c.started_at,
    };
  });

  // 4. Upsert into call_events
  let saved = 0;
  for (let i = 0; i < out.length; i += 500) {
    const chunk = out.slice(i, i + 500);
    try {
      await sbFetch("call_events?on_conflict=call_id", {
        method: "POST",
        headers: { prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(chunk)
      });
      saved += chunk.length;
    } catch (e) {
      errors.push("call_events: " + e.message);
    }
  }

  return { received: items.length, saved, matched_clicks: matchedClicks, errors };
}

/* Schedule and timing check for auto-sync */
async function isDueToSync(S, service) {
  const pfx = service === "meta" ? "meta" : service === "google" ? "google" : "crm";
  const freq = String(S[pfx + "SyncFrequency"] || "30"); // "15", "30", "60", "120", "daily"
  const syncHours = String(S[pfx + "SyncHours"] || "all"); // "all", "working"
  const syncHour = String(S[pfx + "SyncHour"] || "09:00");

  const now = Date.now() + D.tzMs();
  const d = new Date(now);
  const curHour = d.getUTCHours();
  const curMin = d.getUTCMinutes();
  const curDay = d.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat

  // Check working hours if enabled (reads S.workHours { start, end, days }, default Mon-Sat 10-21)
  if (syncHours === "working") {
    const wh = (S && S.workHours) || {};
    const a = Number(wh.start), start = isFinite(a) && a >= 0 && a < 24 ? a : 10;
    const b = Number(wh.end), end = isFinite(b) && b > start && b <= 24 ? b : 21;
    const days = Array.isArray(wh.days) && wh.days.length ? wh.days.map(Number) : [1, 2, 3, 4, 5, 6];
    const curHourDec = curHour + curMin / 60;
    const isWorking = curHourDec >= start && curHourDec < end && days.indexOf(curDay) >= 0;
    if (!isWorking) return { due: false, reason: "Outside working hours (" + curHour + ":" + pad(curMin) + ", day " + curDay + ")" };
  }

  // Check frequency schedule
  if (freq === "daily") {
    const targetHour = parseInt(syncHour.split(":")[0] || "9", 10);
    if (curHour !== targetHour) return { due: false, reason: "Daily sync scheduled at " + targetHour + ":00" };
  } else if (freq === "60") {
    if (curMin > 14) return { due: false, reason: "Hourly sync runs at the top of the hour" };
  } else if (freq === "120") {
    if (curHour % 2 !== 0 || curMin > 14) return { due: false, reason: "2-hour sync runs every 2 hours" };
  }

  return { due: true };
}

module.exports = {
  fetchCrmLeads,
  ingestLeads,
  ingestCalls,
  syncCrm,
  checkCrm,
  crmAccounts,
  crmAccountStatus,
  PRIMARY_FILE,
  isDueToSync,
  classify,
  flat,
  istStamp
};
