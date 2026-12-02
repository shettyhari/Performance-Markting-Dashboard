// Shared CRM library: direct lead fetching from TeleCRM, HubSpot, Zoho, LeadSquared, etc.,
// and universal lead ingestion into crm_leads and uploads.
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

    // Call TeleCRM search API with pagination
    const pageSize = 100;
    const target = Math.min(Math.max(limit || 100, 10), 1000);
    const allLeads = [];

    for (let skip = 0; skip < target; skip += pageSize) {
      const pageLimit = Math.min(pageSize, target - skip);
      const url = "https://next.telecrm.in/autoupdate/v2/enterprise/" + encodeURIComponent(entId) + "/lead/search?limit=" + pageLimit + "&skip=" + skip;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + cleanKey
        },
        body: JSON.stringify({})
      });

      if (!res.ok) {
        const errTxt = await res.text();
        throw new Error(formatCrmApiError(res.status, errTxt, "TeleCRM"));
      }

      const data = await res.json();
      const list = Array.isArray(data) ? data : (data && (data.data || data.leads || data.result)) || [];
      if (!list.length) break;
      allLeads.push(...list);
      if (list.length < pageLimit) break;
    }

    return allLeads;
  }

  if (prov.indexOf("hubspot") >= 0) {
    const url = "https://api.hubapi.com/crm/v3/objects/contacts?limit=" + Math.min(limit, 100) +
      "&properties=firstname,lastname,email,phone,hs_lead_status,utm_campaign,utm_source,utm_medium,createdate,hubspot_owner_id";
    const res = await fetch(url, {
      headers: { Authorization: "Bearer " + apiKey, Accept: "application/json" }
    });
    if (!res.ok) throw new Error("HubSpot API returned " + res.status + " " + res.statusText);
    const data = await res.json();
    const results = (data && data.results) || [];
    return results.map((c) => {
      const p = c.properties || {};
      return {
        id: c.id,
        phone: p.phone,
        email: p.email,
        name: [p.firstname, p.lastname].filter(Boolean).join(" "),
        status: p.hs_lead_status,
        campaign: p.utm_campaign,
        source: p.utm_source,
        created: p.createdate,
        owner: p.hubspot_owner_id
      };
    });
  }

  if (prov.indexOf("zoho") >= 0) {
    const url = "https://www.zohoapis.com/crm/v3/Leads?fields=id,Full_Name,Email,Phone,Lead_Status,Lead_Source,Created_Time";
    const res = await fetch(url, {
      headers: { Authorization: "Zoho-oauthtoken " + apiKey, Accept: "application/json" }
    });
    if (!res.ok) throw new Error("Zoho CRM API returned " + res.status + " " + res.statusText);
    const data = await res.json();
    return (data && data.data) || [];
  }

  // Fallback: TeleCRM shaped / generic
  throw new Error("Direct sync for CRM provider '" + prov + "' requires CRM Enterprise ID or custom endpoint (Settings › Data connections).");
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
  const main = { id: "", label: clean(S.crmPrimaryLabel) || String(S.crmProvider || "TeleCRM"), file: PRIMARY_FILE, secret: "crm_api_key", S };
  if (!isTeleCrm(S) || !Array.isArray(S.crmExtra)) return [main];
  const seen = new Set([PRIMARY_FILE]), ids = new Set();
  const extra = S.crmExtra.filter((x) => x && EXTRA_ID.test(String(x.id || "")) && !ids.has(x.id) && ids.add(x.id)).map((x) => {
    const label = clean(x.label).slice(0, 40) || "TeleCRM " + x.id;
    let file = clean(x.file);
    if (file.indexOf("CRM API · ") !== 0 || seen.has(file)) file = "CRM API · TeleCRM " + x.id;
    seen.add(file);
    return { id: x.id, label, file, secret: "crm_api_key_" + x.id, S: Object.assign({}, S, { crmEnterpriseId: clean(x.enterpriseId), crmEndpointUrl: "" }) };
  });
  return [main].concat(extra);
}
/* which accounts have a key (status page; never returns the key itself) */
async function crmAccountStatus(S) {
  const out = [];
  for (const a of crmAccounts(S)) { const k = await D.orgSecret(a.secret); out.push({ id: a.id, label: a.label, file: a.file, enterpriseId: a.S.crmEnterpriseId || "", configured: !!k, last4: k ? String(k).slice(-4) : "" }); }
  return out;
}

/* Run full direct CRM sync: every account with a key, one after the other; one failing account doesn't stop the others */
async function syncCrm(S, options = {}) {
  const accs = crmAccounts(S), files = accs.map((a) => a.file);
  const sum = { received: 0, saved: 0, new_leads: 0, updated: 0, without_lead_id: 0, id_clashes: 0 };
  const accounts = []; let withKey = 0, ok = 0;
  for (const a of accs) {
    const key = await D.orgSecret(a.secret);
    if (!key) { if (a.id) accounts.push({ label: a.label, skipped: "No API key saved for this TeleCRM workspace." }); continue; }
    withKey++;
    try {
      const leads = await fetchCrmLeads(a.S, key, options);
      const r = leads && leads.length ? await ingestLeads(leads, a.S, Object.assign({}, options, { sourceFile: a.file, apiSources: files }))
        : { received: 0, saved: 0, new_leads: 0, updated: 0, message: "No leads returned from CRM." };
      Object.keys(sum).forEach((k) => { sum[k] += Number(r[k]) || 0; });
      accounts.push(Object.assign({ label: a.label }, r)); ok++;
    } catch (e) {
      accounts.push({ label: a.label, error: String((e && e.message) || e) });
    }
  }
  if (!withKey) return { skipped: "No CRM API key set for this workspace (Settings › Workspace › Tokens)." };
  const failed = accounts.filter((x) => x.error);
  const res = Object.assign({ done: ok > 0 }, sum, { accounts });
  if (!ok) res.error = failed.map((x) => (accs.length > 1 ? x.label + ": " : "") + x.error).join(" · ");
  else if (failed.length) res.warning = "Not synced: " + failed.map((x) => x.label + " (" + x.error + ")").join(" · ");
  if (accs.length === 1 && ok && !sum.received) res.message = "No leads returned from CRM.";
  return res;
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

  // Check working hours if enabled
  if (syncHours === "working") {
    const isWorking = curHour >= 9 && curHour < 21 && curDay >= 1 && curDay <= 6;
    if (!isWorking) return { due: false, reason: "Outside working hours (" + curHour + ":00, day " + curDay + ")" };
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
  syncCrm,
  crmAccounts,
  crmAccountStatus,
  PRIMARY_FILE,
  isDueToSync,
  classify,
  flat,
  istStamp
};
