// Google Ads → google_ad_rows (database). Used by api/google-cron.js (every 30 min) and api/google.js?op=sync ("Sync now").
// For every ticked account: one query for the whole range (campaign × day), then that account's days in the range are replaced,
// so renamed campaigns never count twice and late conversions (Google adds them for days) are picked up.
const DB = require("./_db");
const { campaignDaily, digits } = require("./_gadslib");
const AUTO_FILE = "Google Ads API · auto-sync";
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const istDay = (o) => new Date(Date.now() + DB.tzMs() + (o || 0) * 864e5).toISOString().slice(0, 10);
const addDays = (iso, d) => new Date(Date.parse(iso + "T00:00:00Z") + d * 864e5).toISOString().slice(0, 10);
/* range: "2m" (default) = 1st of last month → today; "30" / "90" = last N days; "mtd" = this month */
function googleRange(S, from, to) {
  if (DAY_RE.test(from || "") && DAY_RE.test(to || "")) return { from, to, key: "custom" };
  const t = istDay(0), k = String(S.googleAutoRange || "2m");
  let f;
  if (k === "mtd") f = t.slice(0, 8) + "01";
  else if (/^\d+$/.test(k)) f = addDays(t, -(+k - 1));
  else { const d = new Date(Date.parse(t.slice(0, 8) + "01T00:00:00Z")); d.setUTCMonth(d.getUTCMonth() - 1); f = d.toISOString().slice(0, 10); }
  if (addDays(f, 120) < t) f = addDays(t, -120);
  return { from: f, to: t, key: k };
}
async function syncGoogle(S, sbFetch, opt) {
  opt = opt || {};
  const t0 = Date.now(), budget = opt.budgetMs || 50000;
  const accounts = (Array.isArray(S.googleAccounts) ? S.googleAccounts : []).filter((a) => a && digits(a.id) && a.on !== false);
  if (!accounts.length) return { skipped: "No Google Ads accounts ticked (dashboard › Settings › Data connections › Google Ads)." };
  const R = googleRange(S, opt.from, opt.to);
  const kws = (S.keywords || []).filter((k) => k && k[0] && k[1]).map((k) => [String(k[0]).toLowerCase(), k[1]]);
  const kw = (t) => { const s = String(t || "").toLowerCase(); for (const k of kws) if (s.indexOf(k[0]) >= 0) return k[1]; return "Unmapped"; };
  const errors = [], done = []; let rowsSaved = 0, idx = 0;
  const one = async (a) => {
    const id = digits(a.id), raw = await campaignDaily(id, a.via || "", R.from, R.to), now = new Date().toISOString();
    const mm = {};
    raw.forEach((x) => { const k = x.campaignId + "|" + x.date, o = mm[k];
      if (o) { o.spend = Math.round((o.spend + x.spend) * 100) / 100; o.conversions += x.conversions; o.impressions += x.impressions; o.clicks += x.clicks; return; }
      mm[k] = { account_id: id, account_name: x.account || a.name || id, campaign_id: x.campaignId, campaign: x.campaign, campaign_type: x.type, day: x.date,
        spend: x.spend, conversions: x.conversions, impressions: x.impressions, clicks: x.clicks, currency: x.currency || "INR", brand: a.brand || kw(x.campaign), updated_at: now }; });
    const rows = Object.values(mm);
    await sbFetch("google_ad_rows?account_id=eq." + id + "&day=gte." + R.from + "&day=lte." + R.to, { method: "DELETE" });
    for (let i = 0; i < rows.length; i += 500)
      await sbFetch("google_ad_rows?on_conflict=account_id,campaign_id,day", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(rows.slice(i, i + 500)) });
    rowsSaved += rows.length; done.push((a.name || id) + ": " + rows.length + " rows");
  };
  const worker = async () => { while (idx < accounts.length && Date.now() - t0 < budget) { const a = accounts[idx++];
    try { await one(a); } catch (e) { errors.push((a.name || a.id) + ": " + e.message); } } };
  await Promise.all([worker(), worker(), worker()]);
  const left = accounts.length - idx;
  // status record (shown in Settings › Data connections)
  try {
    const up = await sbFetch("uploads?select=id&meta_files=cs." + encodeURIComponent('{"' + AUTO_FILE + '"}') + "&order=id.desc&limit=1");
    const note = (errors.length ? "Last run errors: " + errors.join(" | ") : "Google sync: " + R.from + " → " + R.to + " · " + done.length + " account(s)" + (left ? " · " + left + " left for next run" : "")).slice(0, 900);
    const rec = { uploaded_at: new Date().toISOString(), meta_files: [AUTO_FILE], meta_rows: rowsSaved, crm_rows: 0, date_from: R.from, date_to: R.to, crm_file: note };
    if (up && up[0]) await sbFetch("uploads?id=eq." + up[0].id, { method: "PATCH", body: JSON.stringify(rec) });
    else await sbFetch("uploads", { method: "POST", body: JSON.stringify([Object.assign({ uploaded_by: "google-auto-sync" }, rec)]) });
  } catch (e) { /* status only */ }
  return { from: R.from, to: R.to, accounts: accounts.length, done: done.length, left, rows: rowsSaved, errors, details: done, ms: Date.now() - t0 };
}

/* Google Ads offline conversions: upload qualified leads & sales with gclid to Google Ads, plus value restatements */
const MAX_OCI_PER_RUN = 1500;
const OCI_BATCH = 1000;

async function sbAllWith(sbFetch, path, cap) {
  const fn = sbFetch || DB.sbFetch;
  let out = [];
  for (let off = 0; off < (cap || 100000); off += 1000) {
    const rows = await fn(path, { headers: { range: off + "-" + (off + 999), "range-unit": "items" } });
    out = out.concat(rows || []);
    if (!rows || rows.length < 1000) break;
  }
  return out;
}

function tzOffsetStr() {
  const mins = Math.round((typeof DB.tzMs === "function" ? DB.tzMs() : 330 * 60000) / 60000);
  const sign = mins < 0 ? "-" : "+";
  const abs = Math.abs(mins);
  return sign + String(Math.floor(abs / 60)).padStart(2, "0") + ":" + String(abs % 60).padStart(2, "0");
}

/* L.created_on is already wall-clock in workspace timezone; format as YYYY-MM-DD HH:MM:SS+HH:MM without shifting */
function formatConversionDateTime(val) {
  const s = String(val == null ? "" : val).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::(\d{2}))?)?/);
  if (!m) return "";
  return m[1] + " " + (m[2] || "00:00") + ":" + (m[3] || "00") + tzOffsetStr();
}

function nowInWorkspace() {
  const ms = Date.now() + (typeof DB.tzMs === "function" ? DB.tzMs() : 330 * 60000);
  const iso = new Date(ms).toISOString();
  return iso.slice(0, 10) + " " + iso.slice(11, 19) + tzOffsetStr();
}

function cfgOf(S) {
  const c = (S && S.googleConversions) || {};
  return {
    enabled: !!c.enabled,
    since: DAY_RE.test(c.since || "") ? c.since : "",
    actionQl: String(c.actionQl || "").trim(),
    actionWon: String(c.actionWon || "").trim(),
    sendQl: c.sendQl !== false,
    sendWon: c.sendWon !== false,
    useRestatement: !!c.useRestatement,
    accounts: (c.accounts && typeof c.accounts === "object") ? c.accounts : {},
    actions: (c.actions && typeof c.actions === "object") ? c.actions : {}
  };
}

function resolveAccount(cfg, accounts, allAccounts, brand) {
  const b = String(brand || "").trim();
  if (cfg.accounts && b && cfg.accounts[b]) {
    const entry = cfg.accounts[b];
    const cid = digits(typeof entry === "object" ? entry.id : entry);
    if (cid) {
      const matched = allAccounts.find((a) => digits(a.id) === cid);
      return { id: cid, via: (typeof entry === "object" && entry.via) || (matched && matched.via) || "" };
    }
  }
  if (b) {
    const byBrand = accounts.find((a) => String(a.brand || "").trim() === b);
    if (byBrand) return { id: digits(byBrand.id), via: byBrand.via || "" };
  }
  if (accounts[0]) return { id: digits(accounts[0].id), via: accounts[0].via || "" };
  return null;
}

function resolveAction(cfg, brand, stage, customerId) {
  const bAct = cfg.actions && brand ? cfg.actions[brand] : null;
  let raw = "";
  if (bAct && typeof bAct === "object") {
    raw = stage === "won" ? (bAct.won || bAct.actionWon || "") : (bAct.ql || bAct.actionQl || "");
  } else if (typeof bAct === "string" && bAct.trim()) {
    raw = bAct.trim();
  }
  if (!raw) raw = stage === "won" ? cfg.actionWon : cfg.actionQl;
  raw = String(raw || "").trim();
  if (!raw) return "";
  if (/^customers\/[^/]+\/conversionActions\/.+/i.test(raw)) return raw;
  if (/^\d+$/.test(raw)) return "customers/" + customerId + "/conversionActions/" + raw;
  return "customers/" + customerId + "/conversionActions/" + raw;
}

function parsePartialErrors(b, count) {
  const errByIdx = {};
  if (!b || !b.partialFailureError) return errByIdx;
  const pfe = b.partialFailureError;
  const details = Array.isArray(pfe.details) ? pfe.details : [];
  details.forEach((d) => {
    const errs = Array.isArray(d && d.errors) ? d.errors : [];
    errs.forEach((e) => {
      const fpe = e && e.location && Array.isArray(e.location.fieldPathElements) ? e.location.fieldPathElements : [];
      const elem = fpe.find((x) => x && x.index != null);
      if (elem != null) {
        const idx = Number(elem.index);
        const code = e.errorCode ? " [" + Object.values(e.errorCode).join("/") + "]" : "";
        const msg = (e.message || "Google Ads error") + code;
        errByIdx[idx] = errByIdx[idx] ? errByIdx[idx] + "; " + msg : msg;
      }
    });
  });
  if (Array.isArray(b.results)) {
    for (let i = 0; i < count && i < b.results.length; i++) {
      const r = b.results[i];
      if (r && typeof r === "object" && Object.keys(r).length === 0 && !errByIdx[i]) {
        errByIdx[i] = pfe.message || "Partial failure";
      }
    }
  } else if (!Object.keys(errByIdx).length) {
    for (let i = 0; i < count; i++) errByIdx[i] = pfe.message || "Partial failure";
  }
  return errByIdx;
}

async function syncGoogleOfflineConversions(S, sbFetch, opt) {
  sbFetch = sbFetch || DB.sbFetch;
  opt = opt || {};
  const cfg = cfgOf(S);
  if (!cfg.enabled && !opt.force) return { skipped: "Google offline conversions is disabled in Settings." };
  const allAccounts = Array.isArray(S.googleAccounts) ? S.googleAccounts : [];
  const accounts = allAccounts.filter((a) => a && digits(a.id) && a.on !== false);
  const hasCfgAccounts = Object.values(cfg.accounts || {}).some((v) => digits(typeof v === "object" ? v && v.id : v));
  if (!accounts.length && !hasCfgAccounts) return { skipped: "No Google Ads account configured." };

  const winDays = Math.min(90, Math.max(1, Number((S.googleConversions || {}).windowDays) || (cfg.since ? 90 : 28)));
  const minDay = addDays(istDay(0), -winDays);
  const from = cfg.since ? (cfg.since > minDay ? cfg.since : minDay) : minDay;
  const U = require("./_suite");
  const W = U.wonSet(S);

  const leads = await sbAllWith(sbFetch, "crm_leads?select=lead_id,created_on,campaign,status,brand,is_ql,phone,email&created_on=gte." + from + "&prev_lead=is.null&order=created_on", 30000);
  const want = [];
  leads.forEach((L) => {
    if (cfg.sendQl && L.is_ql) want.push([L, "ql"]);
    if ((cfg.sendWon || cfg.useRestatement) && U.isWon(L.status, W)) want.push([L, "won"]);
  });
  if (!want.length) return { from, candidates: 0, sent: 0, restated: 0 };

  const leadIds = Array.from(new Set(want.map((w) => w[0].lead_id)));
  const done = {};
  let logTableOk = true;
  try {
    await U.inChunks(leadIds, 100, async (c) => {
      const rows = await sbFetch("gads_offline_events?select=lead_id,stage,status,attempts,customer_id,conversion_action,gclid,conversion_time,adjusted_value,adjustment_status&lead_id=in." + U.inList(c));
      (rows || []).forEach((r) => { done[r.lead_id + "|" + r.stage] = r; });
      return [];
    });
  } catch (e) {
    logTableOk = false;
  }

  const todoUploads = [];
  const todoAdjustments = [];
  const qlQueuedSet = new Set();

  want.forEach(([L, stage]) => {
    if (stage !== "ql") return;
    const prev = done[L.lead_id + "|ql"];
    if (!prev || (prev.status === "failed" && (prev.attempts || 0) < 3)) {
      todoUploads.push([L, "ql", prev]);
      qlQueuedSet.add(L.lead_id);
    }
  });

  want.forEach(([L, stage]) => {
    if (stage !== "won") return;
    const brand = L.brand || "";
    const rawDv = S.dealValue && brand ? Number(S.dealValue[brand]) : NaN;
    const dealVal = isFinite(rawDv) && rawDv > 0 ? rawDv : null;
    const prevQl = done[L.lead_id + "|ql"];
    const prevCall = done[L.lead_id + "|call"];
    const prevSent = (prevQl && prevQl.status === "sent" && prevQl.gclid && prevQl.conversion_time && prevQl.conversion_action) ? prevQl
      : (prevCall && prevCall.status === "sent" && prevCall.gclid && prevCall.conversion_time && prevCall.conversion_action) ? prevCall
      : null;

    if (cfg.useRestatement && dealVal !== null && prevSent) {
      if (!(prevSent.adjustment_status === "sent" && Number(prevSent.adjusted_value) === dealVal)) {
        todoAdjustments.push({ L, prev: prevSent, dealVal });
      }
      return;
    }
    if (cfg.sendWon && !(cfg.useRestatement && dealVal !== null && qlQueuedSet.has(L.lead_id))) {
      const prevWon = done[L.lead_id + "|won"];
      if (!prevWon || (prevWon.status === "failed" && (prevWon.attempts || 0) < 3)) {
        todoUploads.push([L, "won", prevWon]);
      }
    }
  });

  const upSlice = todoUploads.slice(0, MAX_OCI_PER_RUN);
  const adjSlice = todoAdjustments.slice(0, Math.max(0, MAX_OCI_PER_RUN - upSlice.length));
  if (!upSlice.length && !adjSlice.length) {
    return { from, candidates: want.length, sent: 0, restated: 0, note: "Everything was sent already." };
  }

  const J = upSlice.length
    ? await U.journeys(S, Array.from(new Map(upSlice.map((w) => [w[0].lead_id, w[0]])).values()))
    : {};

  const byAcc = {};
  const log = [];
  let withGclid = 0;

  upSlice.forEach(([L, stage, prev]) => {
    const brand = L.brand || "";
    const acc = resolveAccount(cfg, accounts, allAccounts, brand);
    const rec = {
      lead_id: L.lead_id,
      stage,
      brand,
      campaign: L.campaign || "",
      customer_id: acc ? acc.id : "",
      conversion_action: "",
      event_name: stage === "won" ? "Converted Sale" : "Qualified Lead",
      gclid: "",
      status: "skipped",
      detail: "",
      conversion_time: "",
      sent_at: null,
      attempts: (prev ? (prev.attempts || 0) : 0) + 1
    };
    if (!acc || !acc.id) {
      rec.detail = "No Google Ads account mapped for brand \"" + (brand || "none") + "\".";
      log.push(rec);
      return;
    }
    const actionResource = resolveAction(cfg, brand, stage, acc.id);
    rec.conversion_action = actionResource;
    if (!actionResource) {
      rec.detail = "No conversion action ID configured for stage \"" + stage + "\" (brand \"" + (brand || "none") + "\").";
      log.push(rec);
      return;
    }
    const touches = (J[L.lead_id] || {}).touches || [];
    const gTouch = touches.filter((t) => t.gclid).pop();
    const gclid = (gTouch && gTouch.gclid) || L.gclid || "";
    rec.gclid = gclid;
    if (!gclid) {
      rec.detail = "No Google click id (gclid) found for this lead.";
      log.push(rec);
      return;
    }
    const convTime = formatConversionDateTime(L.created_on);
    rec.conversion_time = convTime;
    if (!convTime) {
      rec.detail = "Invalid or missing created_on timestamp.";
      log.push(rec);
      return;
    }
    withGclid++;
    const convObj = {
      gclid,
      conversionAction: actionResource,
      conversionDateTime: convTime
    };
    if (stage === "won" && S.dealValue && isFinite(Number(S.dealValue[brand])) && Number(S.dealValue[brand]) > 0) {
      convObj.conversionValue = Number(S.dealValue[brand]);
      convObj.currencyCode = S.currency || (typeof DB.currency === "function" ? DB.currency() : "INR") || "INR";
    }
    if (!byAcc[acc.id]) byAcc[acc.id] = { via: acc.via || "", items: [] };
    byAcc[acc.id].items.push({ convObj, rec });
  });

  const { uploadClickConversions, uploadConversionAdjustments } = require("./_gadslib");
  let sent = 0, failed = 0, restated = 0, restatementFailed = 0, firstError = "";
  const uploadResponses = [];

  for (const cid of Object.keys(byAcc)) {
    const group = byAcc[cid];
    for (let i = 0; i < group.items.length; i += OCI_BATCH) {
      const part = group.items.slice(i, i + OCI_BATCH);
      try {
        const b = await uploadClickConversions(cid, part.map((x) => x.convObj), group.via);
        uploadResponses.push(b);
        const errMap = parsePartialErrors(b, part.length);
        const sentAt = new Date().toISOString();
        part.forEach((x, idx) => {
          if (errMap[idx]) {
            if (!firstError) firstError = errMap[idx];
            log.push(Object.assign(x.rec, { status: "failed", detail: String(errMap[idx]).slice(0, 500) }));
            failed++;
          } else {
            log.push(Object.assign(x.rec, { status: "sent", sent_at: sentAt, detail: "" }));
            sent++;
          }
        });
      } catch (e) {
        if (!firstError) firstError = e.message;
        part.forEach((x) => {
          log.push(Object.assign(x.rec, { status: "failed", detail: String(e.message).slice(0, 500) }));
          failed++;
        });
      }
    }
  }

  const adjByAcc = {};
  const adjTime = nowInWorkspace();
  const adjCurrency = S.currency || (typeof DB.currency === "function" ? DB.currency() : "INR") || "INR";
  adjSlice.forEach(({ L, prev, dealVal }) => {
    const brand = L.brand || "";
    const acc = resolveAccount(cfg, accounts, allAccounts, brand);
    const cid = digits(prev.customer_id) || (acc && acc.id) || "";
    if (!cid) return;
    const matched = allAccounts.find((a) => digits(a.id) === cid);
    const via = (matched && matched.via) || (acc && acc.id === cid ? acc.via : "") || "";
    const adjObj = {
      conversionAction: prev.conversion_action,
      gclidDateTimePair: {
        gclid: prev.gclid,
        conversionDateTime: prev.conversion_time
      },
      adjustmentType: "RESTATEMENT",
      adjustmentDateTime: adjTime,
      restatementValue: {
        adjustedValue: dealVal,
        currencyCode: adjCurrency
      }
    };
    if (!adjByAcc[cid]) adjByAcc[cid] = { via, items: [] };
    adjByAcc[cid].items.push({ adjObj, prev, dealVal });
  });

  const adjUpdates = [];
  for (const cid of Object.keys(adjByAcc)) {
    const group = adjByAcc[cid];
    for (let i = 0; i < group.items.length; i += OCI_BATCH) {
      const part = group.items.slice(i, i + OCI_BATCH);
      try {
        const b = await uploadConversionAdjustments(cid, part.map((x) => x.adjObj), group.via);
        uploadResponses.push(b);
        const errMap = parsePartialErrors(b, part.length);
        const adjustedAt = new Date().toISOString();
        part.forEach((x, idx) => {
          if (errMap[idx]) {
            if (!firstError) firstError = errMap[idx];
            adjUpdates.push({ lead_id: x.prev.lead_id, stage: x.prev.stage, adjusted_value: x.dealVal, adjusted_at: adjustedAt, adjustment_status: "failed" });
            restatementFailed++;
          } else {
            adjUpdates.push({ lead_id: x.prev.lead_id, stage: x.prev.stage, adjusted_value: x.dealVal, adjusted_at: adjustedAt, adjustment_status: "sent" });
            restated++;
          }
        });
      } catch (e) {
        if (!firstError) firstError = e.message;
        const adjustedAt = new Date().toISOString();
        part.forEach((x) => {
          adjUpdates.push({ lead_id: x.prev.lead_id, stage: x.prev.stage, adjusted_value: x.dealVal, adjusted_at: adjustedAt, adjustment_status: "failed" });
          restatementFailed++;
        });
      }
    }
  }

  if (logTableOk && log.length) {
    try {
      for (let i = 0; i < log.length; i += 500) {
        await sbFetch("gads_offline_events?on_conflict=lead_id,stage", {
          method: "POST",
          headers: { prefer: "resolution=merge-duplicates,return=minimal" },
          body: JSON.stringify(log.slice(i, i + 500))
        });
      }
    } catch (e) { /* schema not migrated yet */ }
  }

  if (logTableOk && adjUpdates.length) {
    try {
      for (const u of adjUpdates) {
        await sbFetch("gads_offline_events?lead_id=eq." + encodeURIComponent(u.lead_id) + "&stage=eq." + encodeURIComponent(u.stage), {
          method: "PATCH",
          headers: { prefer: "return=minimal" },
          body: JSON.stringify({
            adjusted_value: u.adjusted_value,
            adjusted_at: u.adjusted_at,
            adjustment_status: u.adjustment_status
          })
        });
      }
    } catch (e) { /* schema not migrated yet */ }
  }

  const out = {
    from,
    candidates: want.length,
    withGclid,
    processed: log.length,
    sent,
    failed,
    skipped: log.filter((x) => x.status === "skipped").length,
    restated,
    restatementFailed,
    uploadRes: uploadResponses.length === 1 ? uploadResponses[0] : (uploadResponses.length ? uploadResponses : null)
  };
  if (!logTableOk) out.tableMissing = true;
  if (firstError && !sent && !restated) out.error = firstError;
  return out;
}

async function offlineConversionsStatus(S, sbFetch, days) {
  sbFetch = sbFetch || DB.sbFetch;
  const d = Math.min(90, Math.max(1, Number(days) || 7));
  const since = new Date(Date.now() - d * 864e5).toISOString();
  const { configured } = require("./_gadslib");
  const hasAuth = await configured();
  let rows = [];
  let tableMissing = false;
  try {
    rows = await sbAllWith(
      sbFetch,
      "gads_offline_events?select=lead_id,stage,brand,campaign,customer_id,conversion_action,event_name,gclid,status,detail,conversion_time,sent_at,attempts,adjusted_value,adjusted_at,adjustment_status,created_at&created_at=gte." + since + "&order=id.desc",
      5000
    );
  } catch (e) {
    tableMissing = true;
  }
  const sum = {};
  rows.forEach((r) => {
    const k = (r.brand || "") + "|" + r.stage;
    const o = sum[k] || (sum[k] = { brand: r.brand || "", stage: r.stage, sent: 0, failed: 0, skipped: 0, restated: 0 });
    o[r.status] = (o[r.status] || 0) + 1;
    if (r.adjustment_status === "sent") o.restated++;
  });
  const res = {
    config: cfgOf(S),
    configured: hasAuth,
    tokenSet: hasAuth,
    days: d,
    summary: Object.values(sum),
    events: rows.slice(0, 500)
  };
  if (tableMissing) res.tableMissing = true;
  return res;
}

module.exports = { syncGoogle, syncGoogleOfflineConversions, offlineConversionsStatus, cfgOf, formatConversionDateTime, googleRange, AUTO_FILE };
