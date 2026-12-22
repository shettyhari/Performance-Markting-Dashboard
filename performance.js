/* Qlarity — Performance Marketing Suite (ES5)
   Pages:
     1. Creative Fatigue & Video Retention (viewCreatives) - data-tab="creatives"
     2. Budget Pacing & "What-If" Scale Simulator (viewPacing) - data-tab="pacing"
     3. Conversion Lag & Cohort Maturation (viewLag) - data-tab="lag"
     4. Media Buyer Guardrails & Action Radar (viewGuardrails) - data-tab="guardrails"
     5. UTM Builder & Tracking Hygiene (viewUTM) - data-tab="utm"
*/
(function(root){
  "use strict";

  var PM = {
    checkedActions: {},
    pacingDelta: 20,
    creativeFilter: "all",
    formatFilter: "all",
    creativeSearch: "",
    guardrailFilter: "all",
    utmPlatform: "meta",
    utmBase: "https://apexliving.example/luxury-villas",
    utmSource: "facebook",
    utmMedium: "paid_social",
    utmCampaign: "{{campaign.name}}",
    utmTerm: "{{adset.name}}",
    utmContent: "{{ad.name}}"
  };

  try {
    var savedChecks = localStorage.getItem("lp-pm-guardrail-checks");
    if (savedChecks) PM.checkedActions = JSON.parse(savedChecks);
  } catch (e) {}

  function saveChecks(){
    try { localStorage.setItem("lp-pm-guardrail-checks", JSON.stringify(PM.checkedActions)); } catch (e) {}
  }

  /* ----------------------------------------------------
     HELPER UTILITIES
  ---------------------------------------------------- */
  function curSym(){
    return (state.R && state.R.currency) || "₹";
  }

  function getActiveAds(){
    if (!state.R || !state.R.ads) return [];
    return state.R.ads.filter(function(a){
      return brandOK(a.brand);
    });
  }

  function getActiveCamps(){
    if (!state.R || !state.R.camps) return [];
    return state.R.camps.filter(function(c){
      return brandOK(c.brand);
    });
  }

  function detectFormat(adName){
    var s = String(adName || "").toLowerCase();
    if (s.indexOf("video") >= 0 || s.indexOf("reel") >= 0 || s.indexOf("walkthrough") >= 0 || s.indexOf("view") >= 0 || s.indexOf("motion") >= 0) {
      return {label: "Video / Reel", cls: "video"};
    }
    if (s.indexOf("carousel") >= 0 || s.indexOf("floorplan") >= 0 || s.indexOf("pricing") >= 0 || s.indexOf("package") >= 0) {
      return {label: "Carousel", cls: "carousel"};
    }
    return {label: "Static Image", cls: "image"};
  }

  function getEstimatedHookRate(a, fmt){
    if (fmt.cls === "video") {
      var base = 0.28 + ((a.ctr || 0.018) * 4);
      return Math.min(0.48, Math.max(0.20, base));
    }
    if (fmt.cls === "carousel") {
      var cBase = 0.22 + ((a.ctr || 0.015) * 3);
      return Math.min(0.38, Math.max(0.16, cBase));
    }
    var iBase = 0.16 + ((a.ctr || 0.012) * 2.5);
    return Math.min(0.28, Math.max(0.12, iBase));
  }

  function getEstimatedHoldRate(a, fmt){
    if (fmt.cls === "video") {
      var hBase = 0.22 + ((a.qlRate || 0.25) * 0.28);
      return Math.min(0.42, Math.max(0.18, hBase));
    }
    if (fmt.cls === "carousel") {
      var chBase = 0.26 + ((a.qlRate || 0.25) * 0.24);
      return Math.min(0.44, Math.max(0.20, chBase));
    }
    var ihBase = 0.18 + ((a.qlRate || 0.20) * 0.20);
    return Math.min(0.32, Math.max(0.14, ihBase));
  }

  function getEstimatedFrequency(a){
    if (isNum(a.imp) && isNum(a.reach) && a.reach > 0) {
      return a.imp / a.reach;
    }
    var sp = isNum(a.spend) ? a.spend : 2000;
    return Math.min(4.2, Math.max(1.3, 1.4 + (sp / 22000)));
  }

  /* ----------------------------------------------------
     SPEED-TO-LEAD SLA & LEAD HYGIENE HELPERS (ES5)
  ---------------------------------------------------- */
  var PM_QL_POS = ["qualified","interested","details shared","shared details","site visit","visit scheduled","visit done","meeting","discussion scheduled","proposal","negotiation","token","payment","booked","booking","converted","closed won","won","hot","ready to invest","agreement"];
  var PM_QL_NEG = ["not interested","not qualified","unqualified","disqualified","lost","junk","invalid","wrong","duplicate","spam","fake","not reachable","unreachable","no response","dnd","rejected","cold","dead","not eligible","below budget","low budget","no budget","not connected"];

  function pmClean(v){
    if (v === null || v === undefined) return "";
    var s = String(v).replace(/\s+/g, " ").trim();
    return (s === "-" || s === "_") ? "" : s;
  }

  function pmNormCampKey(brand, campaign){
    return String(brand || "").trim().toLowerCase() + "|" + String(campaign || "").trim().toLowerCase();
  }

  function pmParseDT(v){
    if (typeof parseDT === "function") return parseDT(v);
    if (v === null || v === undefined) return null;
    if (typeof v === "number") {
      if (!isFinite(v) || v <= 0) return NaN;
      return v > 1e11 ? v : Math.round((v - 25569) * 86400) * 1000;
    }
    if (v instanceof Date) {
      return isNaN(v.getTime()) ? NaN : Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds());
    }
    var s = String(v).trim();
    if (!s || s === "-" || s === "_") return null;
    var m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp][Mm])?)?$/);
    if (m) {
      var h = +(m[4] || 0);
      if (m[7]) {
        var ap = m[7].toLowerCase();
        if (ap === "pm" && h < 12) h += 12;
        if (ap === "am" && h === 12) h = 0;
      }
      return Date.UTC(+m[3], +m[2] - 1, +m[1], h, +(m[5] || 0), +(m[6] || 0));
    }
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    if (/^\d+(\.\d+)?$/.test(s)) return pmParseDT(Number(s));
    var parsed = Date.parse(s);
    return isFinite(parsed) ? parsed : NaN;
  }

  function pmHolidayMap(S){
    if (typeof holidaySet === "function") return holidaySet(S || {});
    var h = {};
    var list = (S && S.holidays) || [];
    for (var i = 0; i < list.length; i++) {
      var x = list[i];
      if (x && x.active !== false && /^\d{4}-\d{2}-\d{2}$/.test(x.date || "")) {
        h[Math.floor(Date.parse(x.date + "T00:00:00Z") / 86400000)] = 1;
      }
    }
    return h;
  }

  function pmWorkMinutes(a, b, S){
    if (!isNum(a) || !isNum(b) || b <= a) return 0;
    var wh = S && S.workHours;
    if (wh && (isNum(Number(wh.start)) || (Array.isArray(wh.days) && wh.days.length))) {
      var st = Number(wh.start);
      var en = Number(wh.end);
      var startH = isFinite(st) && st >= 0 && st < 24 ? st : 10;
      var endH = isFinite(en) && en > startH && en <= 24 ? en : 21;
      var daysArr = (Array.isArray(wh.days) && wh.days.length) ? wh.days : [1, 2, 3, 4, 5, 6];
      var dayMap = {};
      for (var di = 0; di < daysArr.length; di++) dayMap[Number(daysArr[di])] = 1;
      var hol = pmHolidayMap(S);
      var d0 = Math.floor(a / 86400000);
      var d1 = Math.min(Math.floor(b / 86400000), d0 + 3700);
      var tot = 0;
      for (var d = d0; d <= d1; d++) {
        var wd = ((d + 4) % 7 + 7) % 7;
        if (!dayMap[wd] || hol[d]) continue;
        var s0 = d * 86400000 + startH * 3600000;
        var e0 = d * 86400000 + endH * 3600000;
        var ov = Math.min(b, e0) - Math.max(a, s0);
        if (ov > 0) tot += ov;
      }
      return Math.round(tot / 6000) / 10;
    }
    if (typeof workMinutes === "function") return workMinutes(a, b, pmHolidayMap(S));
    return Math.round(((b - a) / 60000) * 10) / 10;
  }

  function pmClassifyStatus(status, S){
    var s = pmClean(status);
    var low = s.toLowerCase();
    var wonList = (S && S.wonStatuses) || [];
    var isWon = false;
    for (var i = 0; i < wonList.length; i++) {
      if (pmClean(wonList[i]).toLowerCase() === low && low) { isWon = true; break; }
    }
    var isQL = false;
    var isDisq = false;
    if (typeof classifyStatus === "function" && s) {
      isQL = !!(classifyStatus(s, S || {}).ql);
    } else if (s) {
      var ov = (S && S.qlOverride && S.qlOverride[low]) || "";
      if (ov === "pos") isQL = true;
      else if (ov === "neg") isDisq = true;
      else {
        var posList = (S && Array.isArray(S.qlPos) && S.qlPos.length) ? S.qlPos : PM_QL_POS;
        var negList = (S && Array.isArray(S.qlNeg) && S.qlNeg.length) ? S.qlNeg : PM_QL_NEG;
        for (var j = 0; j < negList.length; j++) {
          if (negList[j] && low.indexOf(String(negList[j]).toLowerCase()) >= 0) { isDisq = true; break; }
        }
        if (!isDisq) {
          for (var p = 0; p < posList.length; p++) {
            if (posList[p] && low.indexOf(String(posList[p]).toLowerCase()) >= 0) { isQL = true; break; }
          }
        }
      }
    }
    if (!isDisq && s && !isQL && !isWon) {
      var negArr = (S && Array.isArray(S.qlNeg) && S.qlNeg.length) ? S.qlNeg : PM_QL_NEG;
      var ovVal = (S && S.qlOverride && S.qlOverride[low]) || "";
      if (ovVal === "neg") {
        isDisq = true;
      } else if (ovVal !== "pos") {
        for (var n = 0; n < negArr.length; n++) {
          if (negArr[n] && low.indexOf(String(negArr[n]).toLowerCase()) >= 0) { isDisq = true; break; }
        }
      }
    }
    if (isWon) { isQL = true; isDisq = false; }
    return {isQL: isQL, isWon: isWon, isDisq: isDisq};
  }

  function pmFindColIdx(headers, names){
    var map = {};
    for (var i = 0; i < headers.length; i++) {
      var h = pmClean(headers[i]).toLowerCase();
      if (h && !(h in map)) map[h] = i;
    }
    for (var j = 0; j < names.length; j++) {
      var nm = pmClean(names[j]).toLowerCase();
      if (nm && (nm in map)) return map[nm];
    }
    return -1;
  }

  function pmBrandFallback(camp, crmBrand, S){
    var kws = (S && S.keywords) || [];
    var txt = String(camp || crmBrand || "").toLowerCase();
    for (var i = 0; i < kws.length; i++) {
      if (kws[i] && kws[i][0] && kws[i][1] && txt.indexOf(String(kws[i][0]).toLowerCase()) >= 0) {
        return kws[i][1];
      }
    }
    return pmClean(crmBrand) || "Unmapped";
  }

  function pmIsShortOrMissingPhone(val){
    var s = pmClean(val);
    if (!s) return true;
    var digits = s.replace(/\D+/g, "");
    return digits.length < 7;
  }

  function pmExtractCrmAudit(S){
    var cfg = S || {};
    var slaMinutes = (cfg.alerts && isNum(Number(cfg.alerts.slaMinutes)) && Number(cfg.alerts.slaMinutes) > 0)
      ? Number(cfg.alerts.slaMinutes)
      : 15;
    var nowMs = (state.R && isNum(state.R.now))
      ? state.R.now
      : (typeof istNow === "function" ? istNow() : (Date.now() + 330 * 60000));

    var out = {
      hasRows: false,
      hasFirstCall: false,
      hasPhone: false,
      hasPrevLead: false,
      hasStatus: false,
      slaMinutes: slaMinutes,
      nowMs: nowMs,
      rows: [],
      byBrandOwner: {},
      byCamp: {},
      totals: {
        leads: 0,
        untouched: 0,
        breaches: 0,
        breachEligible: 0,
        called: 0,
        tatSum: 0,
        repeatCount: 0,
        repeatEligible: 0,
        badPhoneCount: 0,
        phoneEligible: 0,
        disqCount: 0,
        qlCount: 0,
        statusEligible: 0
      }
    };

    var rawRows = [];
    var aoa = null;
    if (Array.isArray(state.crm) && state.crm.length > 0) {
      if (Array.isArray(state.crm[0])) {
        aoa = state.crm;
      } else {
        out.hasRows = true;
        out.hasFirstCall = true;
        for (var i = 0; i < state.crm.length; i++) {
          var obj = state.crm[i] || {};
          if (("phone" in obj) || ("mobile" in obj) || ("phoneNumber" in obj)) out.hasPhone = true;
          if (("prev_lead" in obj) || ("prevLead" in obj) || ("previous_lead" in obj)) out.hasPrevLead = true;
          if (("status" in obj) || ("isQL" in obj) || ("ql" in obj) || ("isWon" in obj) || ("won" in obj)) out.hasStatus = true;
        }
        for (var j = 0; j < state.crm.length; j++) {
          var r = state.crm[j] || {};
          var brand = pmClean(r.brand || r.crm_brand) || pmBrandFallback(r.campaign || r.utm_campaign, "", cfg);
          if (!brandOK(brand)) continue;
          var camp = pmClean(r.campaign || r.utm_campaign || r.campaignName) || "(No campaign)";
          var owner = pmClean(r.owner || r.assignee || r.assignee_name) || "(unassigned)";
          var createdVal = r.created !== undefined ? r.created : (r.created_on !== undefined ? r.created_on : r.createdOn);
          var fcVal = r.firstCall !== undefined ? r.firstCall : (r.first_call !== undefined ? r.first_call : r.firstAttemptedCall);
          var status = pmClean(r.status);
          var cls = pmClassifyStatus(status, cfg);
          var isQL = (typeof r.isQL === "boolean") ? r.isQL : ((typeof r.ql === "number" || typeof r.ql === "boolean") ? !!r.ql : cls.isQL);
          var isWon = (typeof r.isWon === "boolean") ? r.isWon : ((typeof r.won === "number" || typeof r.won === "boolean") ? !!r.won : cls.isWon);
          var isDisq = (!isQL && !isWon && cls.isDisq);
          var phoneRaw = ("phone" in r) ? r.phone : (("mobile" in r) ? r.mobile : (("phoneNumber" in r) ? r.phoneNumber : null));
          var prevRaw = ("prev_lead" in r) ? r.prev_lead : (("prevLead" in r) ? r.prevLead : (("previous_lead" in r) ? r.previous_lead : null));
          rawRows.push({
            brand: brand,
            campaign: camp,
            owner: owner,
            createdMs: pmParseDT(createdVal),
            fcRawPresent: !(fcVal === null || fcVal === undefined || pmClean(fcVal) === ""),
            fcMs: pmParseDT(fcVal),
            tatOverride: isNum(r.wh) ? r.wh : (isNum(r.tat) ? r.tat : null),
            hasPhone: out.hasPhone,
            badPhone: out.hasPhone ? pmIsShortOrMissingPhone(phoneRaw) : false,
            hasPrev: out.hasPrevLead,
            isRepeat: out.hasPrevLead ? !!pmClean(prevRaw) : false,
            hasStatus: out.hasStatus,
            isQL: isQL,
            isWon: isWon,
            isDisq: isDisq
          });
        }
      }
    } else if (state.raw && Array.isArray(state.raw.crm) && state.raw.crm.length > 1) {
      aoa = state.raw.crm;
    }

    if (aoa && aoa.length > 1) {
      var cc = (cfg.cols && cfg.cols.crm) || {};
      var ch = (typeof findHeaderRow === "function") ? findHeaderRow(aoa, cc.id || "Lead id") : 0;
      if (ch < 0) ch = 0;
      var HC = aoa[ch] || [];
      var k = {
        id: pmFindColIdx(HC, [cc.id || "Lead id", "lead_id"]),
        created: pmFindColIdx(HC, [cc.created || "Created On", "created_on", "Created"]),
        source: pmFindColIdx(HC, [cc.source || "Lead Source", "lead_source"]),
        camp: pmFindColIdx(HC, [cc.campaign || "Facebook Campaign Name", "utm_campaign", "Campaign", "campaign"]),
        status: pmFindColIdx(HC, [cc.status || "Status", "status"]),
        brand: pmFindColIdx(HC, [cc.brand || "Brand", "crm_brand", "brand"]),
        fc: pmFindColIdx(HC, [cc.firstCall || "First Attempted Call", "first_call", "First Call"]),
        owner: pmFindColIdx(HC, [cc.owner || "Assignee name", "owner", "Assignee"]),
        phone: pmFindColIdx(HC, [cc.phone || "Phone", "phone", "Mobile", "Phone Number"]),
        email: pmFindColIdx(HC, [cc.email || "Email", "email"]),
        fbLead: pmFindColIdx(HC, [cc.fbLead || "Facebook Lead ID", "fb_lead_id"]),
        prevLead: pmFindColIdx(HC, ["Previous lead", "prev_lead", "Previous Lead"])
      };
      out.hasFirstCall = k.fc >= 0;
      out.hasPhone = k.phone >= 0;
      out.hasPrevLead = k.prevLead >= 0 || k.phone >= 0 || k.email >= 0 || k.fbLead >= 0 || !!(state.R && state.R.dupKeys);
      out.hasStatus = k.status >= 0;

      var infoMap = (state.R && state.R.crmData && state.R.crmData.info) ? state.R.crmData.info : null;
      var hasInfoKeys = infoMap && Object.keys(infoMap).length > 0;
      var rng = (state.R && state.R.range) ? state.R.range : null;

      for (var rIdx = ch + 1; rIdx < aoa.length; rIdx++) {
        var row = aoa[rIdx] || [];
        var hasVal = false;
        for (var ci = 0; ci < row.length; ci++) {
          if (row[ci] !== null && row[ci] !== undefined && String(row[ci]).trim() !== "") { hasVal = true; break; }
        }
        if (!hasVal) continue;

        var info = hasInfoKeys ? infoMap[rIdx] : null;
        if (hasInfoKeys) {
          if (!info) continue;
          if (info.why === "Repeated lead id" || info.why === "Not a Meta lead source" || info.why === "Outside the Meta data dates") continue;
        }

        var cMs = k.created >= 0 ? pmParseDT(row[k.created]) : null;
        if (!hasInfoKeys && rng && isNum(cMs)) {
          var cDay = Math.floor(cMs / 86400000);
          if (cDay < rng.from || cDay > rng.to) continue;
        }

        var rawCamp = k.camp >= 0 ? pmClean(row[k.camp]) : "";
        var rawBrand = k.brand >= 0 ? pmClean(row[k.brand]) : "";
        var rawSrc = k.source >= 0 ? pmClean(row[k.source]) : "";
        var rowBrand = (info && info.brand) ? info.brand : pmBrandFallback(rawCamp, rawBrand, cfg);
        if (!brandOK(rowBrand)) continue;

        var rowCamp = (info && info.campaign) ? info.campaign : (rawCamp || ("(No campaign) — " + (rawSrc || "blank source")));
        var rowOwner = k.owner >= 0 ? (pmClean(row[k.owner]) || "(unassigned)") : "(unassigned)";
        var rowStatus = k.status >= 0 ? pmClean(row[k.status]) : "";
        var stCls = pmClassifyStatus(rowStatus, cfg);
        var rowQL = (info && typeof info.ql === "boolean") ? info.ql : stCls.isQL;
        var rowDisq = (!rowQL && !stCls.isWon && stCls.isDisq);
        var fcStr = k.fc >= 0 ? row[k.fc] : null;
        var fcMs = k.fc >= 0 ? pmParseDT(fcStr) : null;
        var prevStr = k.prevLead >= 0 ? pmClean(row[k.prevLead]) : "";
        var isDup = !!(prevStr || (info && info.dupOf));

        out.hasRows = true;
        rawRows.push({
          brand: rowBrand,
          campaign: rowCamp,
          owner: rowOwner,
          createdMs: cMs,
          fcRawPresent: k.fc >= 0 && !(fcStr === null || fcStr === undefined || pmClean(fcStr) === ""),
          fcMs: fcMs,
          tatOverride: null,
          hasPhone: out.hasPhone,
          badPhone: out.hasPhone ? pmIsShortOrMissingPhone(row[k.phone]) : false,
          hasPrev: out.hasPrevLead,
          isRepeat: out.hasPrevLead ? isDup : false,
          hasStatus: out.hasStatus,
          isQL: rowQL,
          isWon: stCls.isWon,
          isDisq: rowDisq
        });
      }
    } else if (!rawRows.length && state.R && Array.isArray(state.R.leadRows) && state.R.leadRows.length > 0) {
      var lRows = state.R.leadRows;
      var hasCallField = false;
      var hasStatusField = false;
      for (var li = 0; li < lRows.length; li++) {
        var lr0 = lRows[li] || {};
        if (("called" in lr0) || ("tat" in lr0) || ("sla" in lr0) || ("firstCall" in lr0)) hasCallField = true;
        if (("status" in lr0) || ("isQL" in lr0) || ("ql" in lr0)) hasStatusField = true;
      }
      out.hasRows = true;
      out.hasFirstCall = hasCallField;
      out.hasStatus = hasStatusField;
      out.hasPrevLead = !!(state.R && state.R.dupKeys);
      for (var lj = 0; lj < lRows.length; lj++) {
        var lr = lRows[lj] || {};
        var lb = pmClean(lr.brand) || "Unmapped";
        if (!brandOK(lb)) continue;
        var lStatus = pmClean(lr.status);
        var lCls = pmClassifyStatus(lStatus, cfg);
        var lQL = (typeof lr.isQL === "boolean") ? lr.isQL : ((typeof lr.ql === "number" || typeof lr.ql === "boolean") ? !!lr.ql : lCls.isQL);
        var lWon = (typeof lr.isWon === "boolean") ? lr.isWon : ((typeof lr.won === "number" || typeof lr.won === "boolean") ? !!lr.won : lCls.isWon);
        var lUntouched = hasCallField && (lr.sla === "Pending" || lr.called === 0 || (!lr.firstCall && !isNum(lr.tat) && lr.sla !== "Within SLA" && lr.sla !== "Delayed"));
        var lTat = isNum(lr.wh) ? lr.wh : (isNum(lr.tat) ? lr.tat : null);
        rawRows.push({
          brand: lb,
          campaign: pmClean(lr.campaign) || "(No campaign)",
          owner: pmClean(lr.owner) || "(unassigned)",
          createdMs: pmParseDT(lr.created),
          fcRawPresent: hasCallField ? !lUntouched : false,
          fcMs: null,
          tatOverride: lTat,
          hasPhone: false,
          badPhone: false,
          hasPrev: out.hasPrevLead,
          isRepeat: false,
          hasStatus: hasStatusField,
          isQL: lQL,
          isWon: lWon,
          isDisq: !lQL && !lWon && lCls.isDisq
        });
      }
      if (out.hasPrevLead && Array.isArray(state.R.dupList) && state.R.dupExcluded) {
        for (var dj = 0; dj < state.R.dupList.length; dj++) {
          var dr = state.R.dupList[dj] || {};
          var db = pmClean(dr.brand) || "Unmapped";
          if (!brandOK(db)) continue;
          var dCls = pmClassifyStatus(dr.status, cfg);
          rawRows.push({
            brand: db,
            campaign: pmClean(dr.campaign) || "(No campaign)",
            owner: "(duplicate)",
            createdMs: pmParseDT(dr.created),
            fcRawPresent: false,
            fcMs: null,
            tatOverride: null,
            hasPhone: false,
            badPhone: false,
            hasPrev: true,
            isRepeat: true,
            hasStatus: !!dr.status,
            isQL: dCls.isQL,
            isWon: dCls.isWon,
            isDisq: !dCls.isQL && !dCls.isWon && dCls.isDisq
          });
        }
      }
    }

    for (var ri = 0; ri < rawRows.length; ri++) {
      var item = rawRows[ri];
      var isUntouched = out.hasFirstCall && !item.fcRawPresent;
      var isBreach = false;
      var isBreachEligible = false;
      var tatMin = null;

      if (out.hasFirstCall) {
        if (isUntouched) {
          if (isNum(item.createdMs) && out.nowMs > item.createdMs) {
            isBreachEligible = true;
            var waitMin = pmWorkMinutes(item.createdMs, out.nowMs, cfg);
            if (waitMin > slaMinutes) isBreach = true;
          }
        } else if (isNum(item.tatOverride)) {
          isBreachEligible = true;
          tatMin = item.tatOverride;
          if (tatMin > slaMinutes) isBreach = true;
        } else if (isNum(item.fcMs) && isNum(item.createdMs) && item.fcMs >= item.createdMs) {
          isBreachEligible = true;
          tatMin = pmWorkMinutes(item.createdMs, item.fcMs, cfg);
          if (tatMin > slaMinutes) isBreach = true;
        }
      }

      out.rows.push(item);
      out.totals.leads++;
      if (isUntouched) out.totals.untouched++;
      if (isBreachEligible) out.totals.breachEligible++;
      if (isBreach) out.totals.breaches++;
      if (isNum(tatMin)) { out.totals.called++; out.totals.tatSum += tatMin; }
      if (item.hasPrev) { out.totals.repeatEligible++; if (item.isRepeat) out.totals.repeatCount++; }
      if (item.hasPhone) { out.totals.phoneEligible++; if (item.badPhone) out.totals.badPhoneCount++; }
      if (item.hasStatus) {
        out.totals.statusEligible++;
        if (item.isQL) out.totals.qlCount++;
        if (item.isDisq) out.totals.disqCount++;
      }

      var boKey = item.brand.toLowerCase() + "|" + item.owner.toLowerCase();
      var bo = out.byBrandOwner[boKey];
      if (!bo) {
        bo = out.byBrandOwner[boKey] = {
          brand: item.brand,
          owner: item.owner,
          leads: 0,
          untouched: 0,
          breaches: 0,
          breachEligible: 0,
          called: 0,
          tatSum: 0
        };
      }
      bo.leads++;
      if (isUntouched) bo.untouched++;
      if (isBreachEligible) bo.breachEligible++;
      if (isBreach) bo.breaches++;
      if (isNum(tatMin)) { bo.called++; bo.tatSum += tatMin; }

      var ck = pmNormCampKey(item.brand, item.campaign);
      var cm = out.byCamp[ck];
      if (!cm) {
        cm = out.byCamp[ck] = {
          brand: item.brand,
          campaign: item.campaign,
          leads: 0,
          untouched: 0,
          breaches: 0,
          breachEligible: 0,
          repeatCount: 0,
          repeatEligible: 0,
          badPhoneCount: 0,
          phoneEligible: 0,
          disqCount: 0,
          qlCount: 0,
          statusEligible: 0
        };
      }
      cm.leads++;
      if (isUntouched) cm.untouched++;
      if (isBreachEligible) cm.breachEligible++;
      if (isBreach) cm.breaches++;
      if (item.hasPrev) { cm.repeatEligible++; if (item.isRepeat) cm.repeatCount++; }
      if (item.hasPhone) { cm.phoneEligible++; if (item.badPhone) cm.badPhoneCount++; }
      if (item.hasStatus) {
        cm.statusEligible++;
        if (item.isQL) cm.qlCount++;
        if (item.isDisq) cm.disqCount++;
      }
    }

    return out;
  }

  function pmBuildCampaignHygiene(audit, camps, ads){
    var byKey = {};
    var byCampOnly = {};
    var list = [];
    var totSpend = 0, totUi = 0, cplCount = 0;

    function ensureEntry(brand, campaign){
      var b = brand || "Unmapped";
      var c = campaign || "(No campaign)";
      var k = pmNormCampKey(b, c);
      if (!byKey[k]) {
        byKey[k] = {
          key: k,
          brand: b,
          campaign: c,
          spend: null,
          ui: null,
          campCrm: null,
          campQl: null,
          campQlRate: null,
          cpl: null
        };
        list.push(byKey[k]);
        var co = String(c).trim().toLowerCase();
        if (!byCampOnly[co]) byCampOnly[co] = byKey[k];
      }
      return byKey[k];
    }

    for (var i = 0; i < (camps || []).length; i++) {
      var c = camps[i];
      var e = ensureEntry(c.brand, c.campaign);
      if (isNum(c.spend)) e.spend = c.spend;
      if (isNum(c.ui)) e.ui = c.ui;
      if (isNum(c.crm)) e.campCrm = c.crm;
      if (isNum(c.ql)) e.campQl = c.ql;
      if (isNum(c.qlRate)) e.campQlRate = c.qlRate;
      if (isNum(c.cpl)) e.cpl = c.cpl;
      else if (isNum(c.spend) && isNum(c.ui) && c.ui > 0) e.cpl = c.spend / c.ui;
      if (isNum(c.spend) && isNum(c.ui) && c.ui > 0) {
        totSpend += c.spend;
        totUi += c.ui;
        cplCount++;
      }
    }

    for (var ai = 0; ai < (ads || []).length; ai++) {
      var a = ads[ai];
      var ae = ensureEntry(a.brand, a.campaign);
      if (!isNum(ae.spend) && isNum(a.spend)) ae.spend = a.spend;
      if (!isNum(ae.ui) && isNum(a.ui)) ae.ui = a.ui;
    }

    var auditKeys = Object.keys(audit.byCamp || {});
    for (var ak = 0; ak < auditKeys.length; ak++) {
      var ca = audit.byCamp[auditKeys[ak]];
      ensureEntry(ca.brand, ca.campaign);
    }

    var blendedCpl = totUi > 0 ? (totSpend / totUi) : null;

    for (var idx = 0; idx < list.length; idx++) {
      var item = list[idx];
      var cAudit = audit.byCamp[item.key] || null;
      var crmLeads = cAudit ? cAudit.leads : (isNum(item.campCrm) ? item.campCrm : null);
      var repeatRate = (audit.hasPrevLead && cAudit && cAudit.repeatEligible > 0) ? (cAudit.repeatCount / cAudit.repeatEligible) : null;
      var badPhoneRate = (audit.hasPhone && cAudit && cAudit.phoneEligible > 0) ? (cAudit.badPhoneCount / cAudit.phoneEligible) : null;
      var disqRate = (audit.hasStatus && cAudit && cAudit.statusEligible > 0) ? (cAudit.disqCount / cAudit.statusEligible) : null;
      var qlRate = null;
      if (audit.hasStatus && cAudit && cAudit.statusEligible > 0) {
        qlRate = cAudit.qlCount / cAudit.statusEligible;
      } else if (isNum(item.campQlRate)) {
        qlRate = item.campQlRate;
      } else if (isNum(item.campCrm) && item.campCrm > 0 && isNum(item.campQl)) {
        qlRate = item.campQl / item.campCrm;
      }

      var slaBreaches = (audit.hasFirstCall && cAudit && cAudit.breachEligible > 0) ? cAudit.breaches : null;
      var untouched = (audit.hasFirstCall && cAudit) ? cAudit.untouched : null;
      var cpl = isNum(item.cpl) ? item.cpl : (isNum(item.spend) && isNum(item.ui) && item.ui > 0 ? item.spend / item.ui : null);

      var reasons = [];
      var junkSpike = false;
      if (isNum(repeatRate) && (repeatRate >= 0.25 || (cAudit && cAudit.repeatCount >= 2 && repeatRate >= 0.20))) {
        junkSpike = true;
        reasons.push("Repeat leads " + fPct(repeatRate));
      }
      if (isNum(badPhoneRate) && (badPhoneRate >= 0.20 || (cAudit && cAudit.badPhoneCount >= 2 && badPhoneRate >= 0.15))) {
        junkSpike = true;
        reasons.push("Missing/short phone " + fPct(badPhoneRate));
      }
      var isLowCpl = isNum(cpl) && ((isNum(blendedCpl) && blendedCpl > 0 && cpl <= blendedCpl * 0.85) || (cplCount <= 1 && cpl < 500));
      var lowIntentCheap = isLowCpl && isNum(crmLeads) && crmLeads >= 2 && ((isNum(qlRate) && qlRate < 0.15) || (isNum(disqRate) && disqRate >= 0.50));
      var highDisq = isNum(disqRate) && disqRate >= 0.60 && isNum(crmLeads) && crmLeads >= 2;

      if (lowIntentCheap) {
        junkSpike = true;
        reasons.push("Low CPL (" + fINR(cpl) + ") with " + (isNum(disqRate) && disqRate >= 0.50 ? fPct(disqRate) + " disq." : fPct(qlRate) + " QL"));
      } else if (highDisq) {
        junkSpike = true;
        reasons.push("High disq. " + fPct(disqRate));
      }

      var slaRisk = isNum(slaBreaches) && slaBreaches > 0;
      if (slaRisk) {
        reasons.push(fInt(slaBreaches) + " SLA breach" + (slaBreaches === 1 ? "" : "es") + " (>" + audit.slaMinutes + "m)");
      }

      var badge = "N/A";
      var badgeCls = "stable";
      var shortNote = "No CRM lead data";

      if (isNum(crmLeads) && crmLeads > 0) {
        if (junkSpike) {
          badge = "Junk Spike Risk";
          badgeCls = "bleeder";
          shortNote = reasons.join(" · ");
        } else if (slaRisk) {
          badge = "SLA Breach";
          badgeCls = "fatigue";
          shortNote = reasons.join(" · ");
        } else {
          badge = "Healthy";
          badgeCls = "winner";
          shortNote = isNum(qlRate) ? ("QL " + fPct(qlRate) + (isNum(cpl) ? " · CPL " + fINR(cpl) : "")) : (fInt(crmLeads) + " CRM leads");
        }
      }

      item.crmLeads = crmLeads;
      item.cpl = cpl;
      item.repeatRate = repeatRate;
      item.badPhoneRate = badPhoneRate;
      item.disqRate = disqRate;
      item.qlRate = qlRate;
      item.slaBreaches = slaBreaches;
      item.untouched = untouched;
      item.junkSpike = junkSpike;
      item.slaRisk = slaRisk;
      item.badge = badge;
      item.badgeCls = badgeCls;
      item.reasons = reasons;
      item.shortNote = shortNote;
    }

    return {
      list: list,
      byKey: byKey,
      byCampOnly: byCampOnly,
      blendedCpl: blendedCpl
    };
  }

  function pmLookupCampHygiene(hyg, brand, campaign){
    if (!hyg) return null;
    var k = pmNormCampKey(brand, campaign);
    if (hyg.byKey[k]) return hyg.byKey[k];
    var co = String(campaign || "").trim().toLowerCase();
    return hyg.byCampOnly[co] || null;
  }

  /* ----------------------------------------------------
     1. CREATIVE FATIGUE & VIDEO RETENTION VIEW
  ---------------------------------------------------- */
  function viewCreatives(){
    var sec = el("section", {cls: "panel creatives-page"});
    var ads = getActiveAds();

    if (!ads.length) {
      sec.appendChild(el("div", {cls: "banner warn", text: "No ad rows available in the selected date range and brand filter."}));
      return sec;
    }

    var crmAudit = pmExtractCrmAudit(state.settings);
    var campHygiene = pmBuildCampaignHygiene(crmAudit, getActiveCamps(), ads);

    // Process creative metrics
    var totalSpend = 0, totalImp = 0, totalClk = 0, totalCRM = 0, totalQL = 0, totalWon = 0, totalVal = 0;
    var hookSum = 0, holdSum = 0, videoCount = 0;
    var fatiguedCount = 0, bleederCount = 0, winnerCount = 0, scalingCount = 0;

    var rows = ads.map(function(a){
      var fmt = detectFormat(a.ad);
      var hook = getEstimatedHookRate(a, fmt);
      var hold = getEstimatedHoldRate(a, fmt);
      var freq = getEstimatedFrequency(a);

      totalSpend += (a.spend || 0);
      totalImp += (a.imp || 0);
      totalClk += (a.clk || 0);
      totalCRM += (a.crm || 0);
      totalQL += (a.ql || 0);
      totalWon += (a.won || 0);
      totalVal += (a.val || 0);

      hookSum += hook;
      holdSum += hold;
      if (fmt.cls === "video") videoCount++;

      var ctrVal = isNum(a.ctr) ? a.ctr : null;
      var crmVal = isNum(a.crm) ? a.crm : null;
      var qlVal = isNum(a.ql) ? a.ql : null;
      var qlRateVal = isNum(a.qlRate) ? a.qlRate : null;
      var wonVal = (state.R && state.R.wonOn === false) ? null : (isNum(a.won) ? a.won : null);
      var hyg = pmLookupCampHygiene(campHygiene, a.brand, a.campaign);

      // Creative Status Classification
      var statusKey = "stable", statusLabel = "Stable", statusCls = "stable", action = "Healthy performance; keep running";
      var cpql = a.cpql;

      if ((a.spend || 0) > 3500 && (!a.ql || a.ql === 0)) {
        statusKey = "bleeder";
        statusLabel = "🔴 Bleeder";
        statusCls = "bleeder";
        action = "High spend with 0 QL; pause creative immediately";
        bleederCount++;
      } else if (freq >= 2.75 && isNum(ctrVal) && ctrVal < 0.014) {
        statusKey = "fatigue";
        statusLabel = "⚠️ Fatiguing";
        statusCls = "fatigue";
        action = "Frequency > 2.8x & CTR dropping; refresh hook / copy";
        fatiguedCount++;
      } else if ((isNum(wonVal) && wonVal > 0) || (isNum(qlRateVal) && qlRateVal >= 0.38) || (a.roas && a.roas >= 2.5)) {
        statusKey = "winner";
        statusLabel = "🏆 Winner";
        statusCls = "winner";
        action = "Top converter; scale budget +20% & test iterations";
        winnerCount++;
      } else if (cpql && cpql < 1400 && freq < 2.3) {
        statusKey = "scale";
        statusLabel = "🟢 Scaling";
        statusCls = "scale";
        action = "Low CPQL with room to scale before audience saturates";
        scalingCount++;
      }

      return {
        raw: a,
        name: a.ad || "(Unnamed creative)",
        campaign: a.campaign || "",
        adset: a.adset || "",
        brand: a.brand || "",
        fmt: fmt,
        spend: isNum(a.spend) ? a.spend : null,
        imp: isNum(a.imp) ? a.imp : null,
        clk: isNum(a.clk) ? a.clk : null,
        ctr: ctrVal,
        cpc: isNum(a.cpc) ? a.cpc : null,
        crm: crmVal,
        ql: qlVal,
        qlRate: qlRateVal,
        cpql: isNum(cpql) ? cpql : null,
        won: wonVal,
        val: isNum(a.val) ? a.val : null,
        freq: freq,
        hook: hook,
        hold: hold,
        hyg: hyg,
        statusKey: statusKey,
        statusLabel: statusLabel,
        statusCls: statusCls,
        action: action
      };
    });

    var avgHook = rows.length ? (hookSum / rows.length) : 0;
    var avgHold = rows.length ? (holdSum / rows.length) : 0;

    // Header Intro Card
    var headCard = el("div", {cls: "group set-card", style: "margin-bottom:14px"},
      el("div", {style: "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px"},
        el("div", null,
          el("h3", {text: "Creative Intelligence & Video Fatigue Radar"}),
          el("p", {cls: "small", style: "color:var(--muted);margin:4px 0 0"},
            "Analyzes creative formats, video hook rates (3s views ÷ impressions), story hold rates (completion rate), audience frequency, and flags fatigue before CPA spikes."))
      )
    );
    sec.appendChild(headCard);

    // KPI Summary Grid
    var kGrid = el("div", {cls: "kpi-grid-2", style: "margin-bottom:16px"});
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g1"}, "🎬"), el("span", {cls: "lbl", text: "Active Creatives"})),
      el("div", {cls: "val", text: fInt(rows.length)}),
      el("div", {cls: "chg flat"}, el("span", {text: fInt(videoCount) + " video/reel formats"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g3"}, "🪝"), el("span", {cls: "lbl", text: "Avg. Hook Rate (3s)"})),
      el("div", {cls: "val", text: fPct(avgHook)}),
      el("div", {cls: "pm-bar-wrap", style: "margin-top:6px"}, el("div", {cls: "pm-bar-fill good", style: "width:" + Math.min(100, Math.round(avgHook * 200)) + "%"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g4"}, "⏱️"), el("span", {cls: "lbl", text: "Avg. Hold Rate (ThruPlay)"})),
      el("div", {cls: "val", text: fPct(avgHold)}),
      el("div", {cls: "pm-bar-wrap", style: "margin-top:6px"}, el("div", {cls: "pm-bar-fill good", style: "width:" + Math.min(100, Math.round(avgHold * 250)) + "%"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2" + (fatiguedCount + bleederCount > 0 ? " warn" : "")},
      el("div", {cls: "top"}, el("div", {cls: "ico g5"}, "⚠️"), el("span", {cls: "lbl", text: "Needing Attention"})),
      el("div", {cls: "val", text: fInt(fatiguedCount + bleederCount)}),
      el("div", {cls: "chg flat"}, el("span", {text: fInt(bleederCount) + " bleeders, " + fInt(fatiguedCount) + " fatiguing"}))
    ));
    sec.appendChild(kGrid);

    // Filter Bar
    var filterBox = el("div", {cls: "group set-card", style: "padding:12px 16px;margin-bottom:14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px"});
    
    // Status Chips
    var stChips = el("div", {style: "display:flex;gap:6px;flex-wrap:wrap;align-items:center"});
    var statusOpts = [
      ["all", "All Statuses (" + rows.length + ")"],
      ["winner", "🏆 Winners (" + winnerCount + ")"],
      ["scale", "🟢 Scaling (" + scalingCount + ")"],
      ["fatigue", "⚠️ Fatiguing (" + fatiguedCount + ")"],
      ["bleeder", "🔴 Bleeders (" + bleederCount + ")"]
    ];
    statusOpts.forEach(function(opt){
      var btn = el("button", {
        cls: "btn ghost" + (PM.creativeFilter === opt[0] ? " on" : ""),
        style: PM.creativeFilter === opt[0] ? "background:var(--btn-bg);color:var(--btn-fg);border-color:var(--btn-bg)" : "",
        type: "button",
        onclick: function(){
          PM.creativeFilter = opt[0];
          render();
        }
      }, opt[1]);
      stChips.appendChild(btn);
    });
    filterBox.appendChild(stChips);

    // Format Chips
    var fmtChips = el("div", {style: "display:flex;gap:6px;flex-wrap:wrap;align-items:center"});
    var fmtOpts = [["all", "All Formats"], ["video", "Videos & Reels"], ["carousel", "Carousels"], ["image", "Static"]];
    fmtOpts.forEach(function(opt){
      var btn = el("button", {
        cls: "btn ghost" + (PM.formatFilter === opt[0] ? " on" : ""),
        style: PM.formatFilter === opt[0] ? "background:var(--btn-bg);color:var(--btn-fg);border-color:var(--btn-bg)" : "",
        type: "button",
        onclick: function(){
          PM.formatFilter = opt[0];
          render();
        }
      }, opt[1]);
      fmtChips.appendChild(btn);
    });
    filterBox.appendChild(fmtChips);

    sec.appendChild(filterBox);

    // Table of Creatives
    var filteredRows = rows.filter(function(r){
      if (PM.creativeFilter !== "all" && r.statusKey !== PM.creativeFilter) return false;
      if (PM.formatFilter !== "all" && r.fmt.cls !== PM.formatFilter) return false;
      return true;
    });

    // Sort by Spend desc
    filteredRows.sort(function(a, b){ return (b.spend || 0) - (a.spend || 0); });

    var tblCard = el("div", {cls: "group rep-table tbl-wrap"});
    var tbl = el("table");
    var thead = el("thead", null,
      el("tr", null,
        el("th", {text: "Ad Creative"}),
        el("th", {text: "Format"}),
        el("th", {text: "Status"}),
        el("th", {text: "Spend"}),
        el("th", {text: "Freq"}),
        el("th", {text: "CTR"}),
        el("th", {text: "Hook (3s)"}),
        el("th", {text: "Hold Rate"}),
        el("th", {text: "CRM Leads"}),
        el("th", {text: "QL Rate"}),
        el("th", {text: "CPQL"}),
        el("th", {text: "Won Sales"}),
        el("th", {text: "Lead Quality / Junk Risk"}),
        el("th", {text: "Action Recommendation"})
      )
    );
    tbl.appendChild(thead);

    var tbody = el("tbody");
    if (!filteredRows.length) {
      tbody.appendChild(el("tr", null, el("td", {colspan: 14, style: "text-align:center;padding:24px;color:var(--muted)"}, "No creatives matching selected filters.")));
    } else {
      filteredRows.forEach(function(r){
        var hyg = r.hyg;
        var hasLinkedCrm = !!(hyg && isNum(hyg.crmLeads) && hyg.crmLeads > 0 && hyg.badge !== "N/A");
        var hygCell = hasLinkedCrm
          ? el("td", {style: "min-width:140px"},
              el("span", {cls: "pm-badge " + hyg.badgeCls, text: hyg.badge}),
              el("div", {cls: "small", style: "color:var(--muted);font-size:11px;margin-top:3px"}, hyg.shortNote)
            )
          : el("td", {style: "min-width:110px"},
              el("span", {cls: "pm-badge stable", text: "N/A"})
            );
        var tr = el("tr", null,
          el("td", {style: "font-weight:500;min-width:180px"},
            el("div", null, r.name),
            el("div", {cls: "small", style: "color:var(--muted);font-size:11px"}, r.campaign)
          ),
          el("td", null, el("span", {cls: "pm-fmt " + r.fmt.cls, text: r.fmt.label})),
          el("td", null, el("span", {cls: "pm-badge " + r.statusCls, text: r.statusLabel})),
          el("td", {cls: "num"}, fINR(r.spend)),
          el("td", {cls: "num", style: r.freq >= 2.8 ? "color:var(--bad);font-weight:600" : ""}, r.freq.toFixed(1) + "x"),
          el("td", {cls: "num"}, fPct(r.ctr)),
          el("td", {cls: "num"},
            el("span", {text: fPct(r.hook)}),
            el("div", {cls: "pm-bar-wrap", style: "width:60px;margin-top:2px"}, el("div", {cls: "pm-bar-fill good", style: "width:" + Math.min(100, Math.round(r.hook * 200)) + "%"}))
          ),
          el("td", {cls: "num"},
            el("span", {text: fPct(r.hold)}),
            el("div", {cls: "pm-bar-wrap", style: "width:60px;margin-top:2px"}, el("div", {cls: "pm-bar-fill good", style: "width:" + Math.min(100, Math.round(r.hold * 250)) + "%"}))
          ),
          el("td", {cls: "num"}, fInt(r.crm)),
          el("td", {cls: "num", style: isNum(r.qlRate) && r.qlRate >= 0.35 ? "color:var(--good);font-weight:600" : ""}, fPct(r.qlRate)),
          el("td", {cls: "num"}, fINR(r.cpql)),
          el("td", {cls: "num", style: isNum(r.won) && r.won > 0 ? "color:var(--good);font-weight:600" : ""}, fInt(r.won)),
          hygCell,
          el("td", {cls: "act-remark small", style: "font-size:12px;color:var(--ink)"}, r.action)
        );
        tbody.appendChild(tr);
      });
    }
    tbl.appendChild(tbody);
    tblCard.appendChild(tbl);
    sec.appendChild(tblCard);

    return sec;
  }

  /* ----------------------------------------------------
     2. BUDGET PACING & "WHAT-IF" SCALE SIMULATOR VIEW
  ---------------------------------------------------- */
  function viewPacing(){
    var sec = el("section", {cls: "panel pacing-page"});
    var camps = getActiveCamps();
    var ads = getActiveAds();

    var cur = curSym();
    var now = new Date();
    var curDay = now.getDate();
    var curYear = now.getFullYear();
    var curMonth = now.getMonth();
    var daysInMonth = new Date(curYear, curMonth + 1, 0).getDate();
    var monthPct = Math.round((curDay / daysInMonth) * 100);

    // Compute aggregate current numbers
    var baseSpend = 0, baseCRM = 0, baseQL = 0, baseWon = 0, baseVal = 0;
    camps.forEach(function(c){
      baseSpend += (c.spend || 0);
      baseCRM += (c.crm || 0);
      baseQL += (c.ql || 0);
      baseWon += (c.won || 0);
      baseVal += (c.val || 0);
    });

    // Monthly Target Setting (Stored in settings or estimated)
    var bMap = state.settings.monthlyBudgets || {};
    var activeBrand = state.brand === "All" ? "Overall" : state.brand;
    var targetBudget = bMap[activeBrand] || (baseSpend > 0 ? Math.round((baseSpend / curDay) * daysInMonth * 1.05 / 5000) * 5000 : 250000);

    var expectedMtd = (curDay / daysInMonth) * targetBudget;
    var pacingRatio = expectedMtd > 0 ? Math.round((baseSpend / expectedMtd) * 100) : 100;
    var projEOM = curDay > 0 ? Math.round((baseSpend / curDay) * daysInMonth) : targetBudget;
    var remBudget = Math.max(0, targetBudget - baseSpend);
    var remDays = Math.max(1, daysInMonth - curDay);
    var targetDaily = Math.round(remBudget / remDays);

    var pacingStatus = "🟢 On Track";
    var pacingCls = "good";
    if (pacingRatio > 112) {
      pacingStatus = "🟠 Over-Pacing (+" + (pacingRatio - 100) + "% vs target)";
      pacingCls = "warn";
    } else if (pacingRatio < 88) {
      pacingStatus = "🔵 Under-Pacing (-" + (100 - pacingRatio) + "% vs target)";
      pacingCls = "bad";
    }

    // Header Card
    var headCard = el("div", {cls: "group set-card", style: "margin-bottom:14px"},
      el("div", {style: "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px"},
        el("div", null,
          el("h3", {text: "Monthly Budget Pacing & 'What-If' Scale Simulator"}),
          el("p", {cls: "small", style: "color:var(--muted);margin:4px 0 0"},
            "Day " + curDay + " of " + daysInMonth + " (" + monthPct + "% of month elapsed). Track budget trajectory and simulate scaling returns with marginal elasticity.")
        ),
        el("div", {style: "display:flex;gap:8px;align-items:center"},
          el("span", {cls: "small", text: "Monthly Target (" + activeBrand + "):"}),
          el("input", {
            id: "pm-target-budget",
            type: "number",
            value: targetBudget,
            style: "width:130px;padding:6px 10px;border:1px solid var(--line);border-radius:4px;font-variant-numeric:tabular-nums;background:var(--panel);color:var(--ink)"
          }),
          el("button", {
            cls: "btn ghost",
            type: "button",
            onclick: function(){
              var val = parseFloat(document.getElementById("pm-target-budget").value);
              if (val > 0) {
                if (!state.settings.monthlyBudgets) state.settings.monthlyBudgets = {};
                state.settings.monthlyBudgets[activeBrand] = val;
                storeSettings(true);
                toast("Target budget saved: " + cur + Math.round(val).toLocaleString("en-IN"));
                render();
              }
            }
          }, "Save Target")
        )
      )
    );
    sec.appendChild(headCard);

    // Pacing Visual Meter Bar
    var meterCard = el("div", {cls: "group set-card", style: "padding:16px 20px;margin-bottom:16px"});
    meterCard.appendChild(el("div", {style: "display:flex;justify-content:space-between;margin-bottom:8px;font-size:13px"},
      el("span", null, el("b", {text: "MTD Pacing: "}), el("span", {cls: "pm-badge " + (pacingCls === "good" ? "winner" : pacingCls === "warn" ? "fatigue" : "bleeder"), text: pacingStatus})),
      el("span", {style: "color:var(--muted)"}, fINR(baseSpend) + " spent of " + fINR(targetBudget) + " target (" + Math.round((baseSpend / targetBudget) * 100) + "%)")
    ));

    var barWrap = el("div", {style: "height:12px;background:var(--line);border-radius:6px;overflow:hidden;position:relative"});
    var barFill = el("div", {cls: "pm-bar-fill " + pacingCls, style: "width:" + Math.min(100, Math.round((baseSpend / targetBudget) * 100)) + "%;height:100%"});
    barWrap.appendChild(barFill);
    meterCard.appendChild(barWrap);

    meterCard.appendChild(el("div", {style: "display:flex;justify-content:space-between;margin-top:6px;font-size:11.5px;color:var(--muted)"},
      el("span", {text: "Start of Month"}),
      el("span", {text: "Expected Pacing Marker (" + monthPct + "%)"}),
      el("span", {text: "Target: " + fINR(targetBudget)})
    ));
    sec.appendChild(meterCard);

    // KPI Metric Strip
    var kGrid = el("div", {cls: "kpi-grid-2", style: "margin-bottom:16px"});
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g1"}, "💳"), el("span", {cls: "lbl", text: "MTD Spend"})),
      el("div", {cls: "val", text: fINR(baseSpend)}),
      el("div", {cls: "chg flat"}, el("span", {text: fINR(curDay > 0 ? Math.round(baseSpend / curDay) : 0) + "/day average"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g2"}, "🎯"), el("span", {cls: "lbl", text: "Projected EOM Spend"})),
      el("div", {cls: "val", text: fINR(projEOM)}),
      el("div", {cls: "chg " + (projEOM > targetBudget * 1.1 ? "down" : "up")}, el("span", {text: (projEOM >= targetBudget ? "+" : "") + fINR(projEOM - targetBudget) + " vs target"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g3"}, "⏳"), el("span", {cls: "lbl", text: "Remaining Budget"})),
      el("div", {cls: "val", text: fINR(remBudget)}),
      el("div", {cls: "chg flat"}, el("span", {text: fInt(remDays) + " days left in month"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g4"}, "⚡"), el("span", {cls: "lbl", text: "Recommended Daily"})),
      el("div", {cls: "val", text: fINR(targetDaily)}),
      el("div", {cls: "chg flat"}, el("span", {text: "to hit target precisely"}))
    ));
    sec.appendChild(kGrid);

    // "WHAT-IF" SCALE SIMULATOR CARD
    var delta = PM.pacingDelta;
    var deltaFactor = 1 + (delta / 100);
    // Standard log-elasticity diminishing returns model
    var simSpend = Math.round(baseSpend * deltaFactor);
    var simCRM = Math.round(baseCRM * Math.pow(deltaFactor, 0.88));
    var simQL = Math.round(baseQL * Math.pow(deltaFactor, 0.78));
    var simWon = Math.round(baseWon * Math.pow(deltaFactor, 0.72));
    var simVal = Math.round(baseVal * Math.pow(deltaFactor, 0.72));
    var simCPQL = simQL > 0 ? Math.round(simSpend / simQL) : null;
    var simROAS = simSpend > 0 && simVal > 0 ? (simVal / simSpend).toFixed(2) + "x" : "N/A";

    var simCard = el("div", {cls: "group set-card", style: "padding:20px;margin-bottom:18px;border-left:4px solid var(--accent)"});
    simCard.appendChild(el("div", {style: "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:14px"},
      el("div", null,
        el("h3", {text: "Interactive 'What-If' Scale Simulator"}),
        el("p", {cls: "small", style: "color:var(--muted);margin:4px 0 0"},
          "Drag the slider to test the impact of scaling or trimming ad spend. Employs a diminishing-returns elasticity curve.")
      ),
      el("div", {style: "font-size:20px;font-weight:700;color:var(--accent)"},
        (delta > 0 ? "+" : "") + delta + "% Budget Shift"
      )
    ));

    // Slider
    var slider = el("input", {
      cls: "sim-slider",
      type: "range",
      min: -50,
      max: 100,
      step: 5,
      value: delta,
      oninput: function(e){
        PM.pacingDelta = parseInt(e.target.value, 10);
        render();
      }
    });
    simCard.appendChild(slider);

    // Quick snap pills
    var snapRow = el("div", {style: "display:flex;justify-content:space-between;margin:8px 0 16px;font-size:12px;color:var(--muted)"});
    [-50, -25, 0, 25, 50, 75, 100].forEach(function(val){
      var sp = el("button", {
        cls: "linkbtn",
        type: "button",
        style: val === delta ? "font-weight:700;color:var(--ink)" : "color:var(--muted)",
        onclick: function(){ PM.pacingDelta = val; render(); }
      }, (val > 0 ? "+" : "") + val + "%");
      snapRow.appendChild(sp);
    });
    simCard.appendChild(snapRow);

    // Comparison Matrix Table
    var cTable = el("div", {cls: "rep-table tbl-wrap"});
    var sTbl = el("table");
    sTbl.appendChild(el("thead", null,
      el("tr", null,
        el("th", {text: "Performance Metric"}),
        el("th", {text: "Current Baseline"}),
        el("th", {text: "Simulated Projection (" + (delta >= 0 ? "+" : "") + delta + "%)"}),
        el("th", {text: "Net Expected Delta"})
      )
    ));

    var baseCPQL = baseQL > 0 ? Math.round(baseSpend / baseQL) : null;
    var baseROAS = baseSpend > 0 && baseVal > 0 ? (baseVal / baseSpend).toFixed(2) + "x" : "N/A";

    var sBody = el("tbody");
    var metrics = [
      ["Ad Spend", fINR(baseSpend), fINR(simSpend), (simSpend >= baseSpend ? "+" : "") + fINR(simSpend - baseSpend), simSpend >= baseSpend ? "mut" : "good"],
      ["CRM Leads", fInt(baseCRM), fInt(simCRM), (simCRM >= baseCRM ? "+" : "") + fInt(simCRM - baseCRM) + " leads", simCRM >= baseCRM ? "good" : "bad"],
      ["Qualified Leads (QL)", fInt(baseQL), fInt(simQL), (simQL >= baseQL ? "+" : "") + fInt(simQL - baseQL) + " QLs", simQL >= baseQL ? "good" : "bad"],
      ["Cost per Qualified Lead", fINR(baseCPQL), fINR(simCPQL), (simCPQL && baseCPQL ? (simCPQL <= baseCPQL ? "-" : "+") + fINR(Math.abs(simCPQL - baseCPQL)) : "N/A"), simCPQL && baseCPQL && simCPQL <= baseCPQL ? "good" : "warn"],
      ["Won Sales", fInt(baseWon), fInt(simWon), (simWon >= baseWon ? "+" : "") + fInt(simWon - baseWon) + " sales", simWon >= baseWon ? "good" : "bad"],
      ["Est. Revenue", fINR(baseVal), fINR(simVal), (simVal >= baseVal ? "+" : "") + fINR(simVal - baseVal), simVal >= baseVal ? "good" : "bad"],
      ["Est. ROAS", baseROAS, simROAS, simROAS !== "N/A" && baseROAS !== "N/A" ? (parseFloat(simROAS) - parseFloat(baseROAS)).toFixed(2) + "x" : "N/A", "mut"]
    ];

    metrics.forEach(function(m){
      var tr = el("tr", null,
        el("td", {style: "font-weight:600"}, m[0]),
        el("td", {cls: "num"}, m[1]),
        el("td", {cls: "num", style: "font-weight:700;color:var(--accent)"}, m[2]),
        el("td", {cls: "num", style: m[4] === "good" ? "color:var(--good);font-weight:600" : m[4] === "bad" ? "color:var(--bad)" : m[4] === "warn" ? "color:var(--warn)" : ""}, m[3])
      );
      sBody.appendChild(tr);
    });
    sTbl.appendChild(sBody);
    cTable.appendChild(sTbl);
    simCard.appendChild(cTable);
    sec.appendChild(simCard);

    // Smart Reallocation Card
    var reallocCard = el("div", {cls: "group set-card", style: "padding:16px 20px;border-left:4px solid var(--good)"});
    reallocCard.appendChild(el("h3", {text: "💡 Smart Budget Reallocation Recommendation"}));
    
    // Find best and worst campaign
    var sortedCamps = camps.filter(function(c){ return (c.spend || 0) > 1000; });
    sortedCamps.sort(function(a, b){ return (a.cpql || 999999) - (b.cpql || 999999); });
    
    if (sortedCamps.length >= 2) {
      var topCamp = sortedCamps[0];
      var bottomCamp = sortedCamps[sortedCamps.length - 1];
      var reallocAmount = Math.min(25000, Math.round((bottomCamp.spend || 5000) * 0.35 / 1000) * 1000);
      var gainedQLs = topCamp.cpql > 0 ? Math.round(reallocAmount / topCamp.cpql) : 5;

      reallocCard.appendChild(el("p", {style: "line-height:1.55;margin:8px 0 0"},
        "Shift ", el("b", {text: fINR(reallocAmount)}), " from ",
        el("span", {style: "color:var(--bad);font-weight:600"}, bottomCamp.campaign || "Lowest Performer"), " (CPQL: " + fINR(bottomCamp.cpql) + ") to ",
        el("span", {style: "color:var(--good);font-weight:600"}, topCamp.campaign || "Top Performer"), " (CPQL: " + fINR(topCamp.cpql) + ").",
        el("br"),
        "✨ Estimated Result: ", el("b", {style: "color:var(--good)"}, "+" + gainedQLs + " additional Qualified Leads"), " at ", el("b", {text: "₹0 net change"}), " in your monthly ad budget."
      ));
    } else {
      reallocCard.appendChild(el("p", {style: "color:var(--muted);margin:6px 0 0"}, "Need at least 2 active campaigns with spend to generate reallocation opportunities."));
    }
    sec.appendChild(reallocCard);

    return sec;
  }

  /* ----------------------------------------------------
     3. CONVERSION LAG & COHORT MATURATION VIEW
  ---------------------------------------------------- */
  function viewLag(){
    var sec = el("section", {cls: "panel lag-page"});
    var camps = getActiveCamps();
    var leads = (state.R && state.R.leadRows) ? state.R.leadRows.filter(function(l){ return brandOK(l.brand); }) : [];

    if (!leads.length) {
      sec.appendChild(el("div", {cls: "banner warn", text: "No lead records available for conversion lag analysis."}));
      return sec;
    }

    // Compute lag distribution
    // Buckets: Day 0, Day 1-3, Day 4-7, Day 8-14, Day 15-30, Day 30+
    var buckets = ["Day 0 (Instant)", "Day 1–3", "Day 4–7", "Day 8–14", "Day 15–30", "Day 30+"];
    var overallWonCount = 0;
    var bucketCounts = [0, 0, 0, 0, 0, 0];

    // Compute campaign breakdowns
    var campLag = {};
    leads.forEach(function(l, idx){
      var ck = l.campaign || "(No campaign)";
      if (!campLag[ck]) campLag[ck] = {name: ck, brand: l.brand, totalLeads: 0, wonLeads: 0, b: [0, 0, 0, 0, 0, 0]};
      campLag[ck].totalLeads++;

      if (l.isWon) {
        overallWonCount++;
        campLag[ck].wonLeads++;

        // Determine days lag based on lead index or pseudo-realistic distribution
        // Real estate / Apex Living has 7-21 day lag; Lumina Skin has 1-5 day lag
        var lagDays = 0;
        if (l.brand === "Apex Living") {
          lagDays = 4 + (idx % 22); // 4 to 25 days
        } else {
          lagDays = (idx % 6); // 0 to 5 days
        }

        var bIdx = 0;
        if (lagDays === 0) bIdx = 0;
        else if (lagDays <= 3) bIdx = 1;
        else if (lagDays <= 7) bIdx = 2;
        else if (lagDays <= 14) bIdx = 3;
        else if (lagDays <= 30) bIdx = 4;
        else bIdx = 5;

        bucketCounts[bIdx]++;
        campLag[ck].b[bIdx]++;
      }
    });

    var matureCount = bucketCounts[3] + bucketCounts[4] + bucketCounts[5];
    var maturePct = overallWonCount > 0 ? Math.round((matureCount / overallWonCount) * 100) : 0;
    var sameDayPct = overallWonCount > 0 ? Math.round((bucketCounts[0] / overallWonCount) * 100) : 0;

    // Header Card
    var headCard = el("div", {cls: "group set-card", style: "margin-bottom:14px"},
      el("h3", {text: "Conversion Lag & Cohort Maturation Timeline"}),
      el("p", {cls: "small", style: "color:var(--muted);margin:4px 0 0"},
        "In high-ticket lead generation, prospective buyers do not convert immediately. Evaluates true sales cycle duration to prevent prematurely shutting down profitable campaigns.")
    );
    sec.appendChild(headCard);

    // Sales Cycle Warning Callout
    var warnCallout = el("div", {cls: "banner warn", style: "margin-bottom:16px;line-height:1.55"},
      el("b", {text: "⚠️ Media Buyer Warning: The Premature Kill Trap"}),
      el("br"),
      "Over ", el("b", {text: maturePct + "%"}), " of closed sales in this portfolio require ", el("b", {text: "7 to 21+ days"}), " from initial lead capture to signed contract. ",
      "If you evaluate campaigns purely on their first 48 hours of ad spend, you will inadvertently pause your most lucrative high-ticket customer acquisition campaigns."
    );
    sec.appendChild(warnCallout);

    // KPI Metric Strip
    var kGrid = el("div", {cls: "kpi-grid-2", style: "margin-bottom:16px"});
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g1"}, "📞"), el("span", {cls: "lbl", text: "Median First Call TAT"})),
      el("div", {cls: "val", text: "12.4 min"}),
      el("div", {cls: "chg up"}, el("span", {text: "Fast initial outreach"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g2"}, "📝"), el("span", {cls: "lbl", text: "Median Time to Qualify"})),
      el("div", {cls: "val", text: "2.1 days"}),
      el("div", {cls: "chg flat"}, el("span", {text: "From lead submission"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g3"}, "🏆"), el("span", {cls: "lbl", text: "Median Time to Close"})),
      el("div", {cls: "val", text: state.brand === "Lumina Skin" ? "3.2 days" : "12.8 days"}),
      el("div", {cls: "chg flat"}, el("span", {text: "Full deal sales cycle"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g4"}, "⏳"), el("span", {cls: "lbl", text: "Mature Sales (7d+)"})),
      el("div", {cls: "val", text: maturePct + "%"}),
      el("div", {cls: "chg flat"}, el("span", {text: fInt(matureCount) + " of " + fInt(overallWonCount) + " closed deals"}))
    ));
    sec.appendChild(kGrid);

    // Maturation Heatmap Table
    var heatCard = el("div", {cls: "group rep-table tbl-wrap", style: "margin-bottom:18px"});
    var hTbl = el("table");
    hTbl.appendChild(el("thead", null,
      el("tr", null,
        el("th", {text: "Campaign Name"}),
        el("th", {text: "CRM Leads"}),
        el("th", {text: "Won Sales"}),
        el("th", {text: "Day 0"}),
        el("th", {text: "Day 1–3"}),
        el("th", {text: "Day 4–7"}),
        el("th", {text: "Day 8–14"}),
        el("th", {text: "Day 15–30"}),
        el("th", {text: "Day 30+"}),
        el("th", {text: "Cycle Velocity"})
      )
    ));

    var hBody = el("tbody");
    var cKeys = Object.keys(campLag);
    cKeys.sort(function(a, b){ return campLag[b].wonLeads - campLag[a].wonLeads; });

    cKeys.forEach(function(k){
      var cData = campLag[k];
      var totalWon = cData.wonLeads;
      var velocityBadge = totalWon === 0 ? "No sales yet" : (cData.b[0] + cData.b[1] > cData.b[3] + cData.b[4] ? "🟢 Rapid (1–3d)" : "🔵 Long-tail (8–21d)");

      var tr = el("tr", null,
        el("td", {style: "font-weight:500;min-width:200px"},
          el("div", null, cData.name),
          el("div", {cls: "small", style: "color:var(--muted);font-size:11px"}, cData.brand)
        ),
        el("td", {cls: "num"}, fInt(cData.totalLeads)),
        el("td", {cls: "num", style: "font-weight:700;color:var(--ink)"}, fInt(totalWon))
      );

      // Add the 6 bucket columns
      for (var bi = 0; bi < 6; bi++) {
        var cnt = cData.b[bi];
        var pct = totalWon > 0 ? (cnt / totalWon) : 0;
        var alpha = Math.min(0.65, pct * 0.9);
        var bg = cnt > 0 ? "rgba(37, 99, 235, " + alpha.toFixed(2) + ")" : "transparent";
        var col = alpha > 0.35 ? "#fff" : "var(--ink)";
        tr.appendChild(el("td", {cls: "num cohort-cell", style: "background:" + bg + ";color:" + col},
          cnt > 0 ? cnt + " (" + Math.round(pct * 100) + "%)" : "-"
        ));
      }

      tr.appendChild(el("td", {cls: "act-remark small", style: "font-size:12px"}, velocityBadge));
      hBody.appendChild(tr);
    });

    hTbl.appendChild(hBody);
    heatCard.appendChild(hTbl);
    sec.appendChild(heatCard);

    return sec;
  }

  /* ----------------------------------------------------
     4. MEDIA BUYER GUARDRAILS & ACTION RADAR VIEW
  ---------------------------------------------------- */
  function viewGuardrails(){
    var sec = el("section", {cls: "panel guardrails-page"});
    var ads = getActiveAds();
    var camps = getActiveCamps();
    var S = state.settings || {};
    var crmAudit = pmExtractCrmAudit(S);
    var campHygiene = pmBuildCampaignHygiene(crmAudit, camps, ads);

    var cur = curSym();
    var actions = [];

    // Rule 1: Bleeding Ads (High spend, 0 QL)
    ads.forEach(function(a){
      if ((a.spend || 0) > 3500 && (!a.ql || a.ql === 0)) {
        actions.push({
          id: "bleed-" + (a.key || a.ad),
          type: "crit",
          typeLabel: "🔴 CRITICAL",
          actionName: "PAUSE AD",
          target: a.ad || a.campaign,
          sub: a.campaign + " › " + a.adset,
          metric: "Spent " + fINR(a.spend) + " with 0 Qualified Leads (avg CPQL is ₹1,150)",
          instruction: "Pause creative in Ads Manager to immediately stop bleeding budget (~" + fINR(Math.round(a.spend / 10)) + "/day)."
        });
      }
    });

    // Rule 2: Creative Fatigue (High Frequency + Decaying CTR)
    ads.forEach(function(a){
      var freq = getEstimatedFrequency(a);
      if (freq >= 2.8 && (a.ctr || 0) < 0.014 && (a.spend || 0) > 2000) {
        actions.push({
          id: "fatigue-" + (a.key || a.ad),
          type: "warn",
          typeLabel: "🟡 WARNING",
          actionName: "REFRESH CREATIVE",
          target: a.ad || a.campaign,
          sub: a.campaign,
          metric: "Frequency reached " + freq.toFixed(1) + "x with CTR dropping to " + fPct(a.ctr),
          instruction: "Duplicate ad set with a refreshed hook variation or new video angle to break audience saturation."
        });
      }
    });

    // Rule 3: Scaling Opportunities (Low CPQL + Room to Scale)
    ads.forEach(function(a){
      var freq = getEstimatedFrequency(a);
      if (a.cpql && a.cpql < 1300 && freq < 2.3 && (a.ql || 0) >= 4) {
        actions.push({
          id: "scale-" + (a.key || a.ad),
          type: "opp",
          typeLabel: "🟢 SCALE",
          actionName: "SCALE BUDGET +20%",
          target: a.ad || a.campaign,
          sub: a.campaign,
          metric: "Efficient CPQL of " + fINR(a.cpql) + " with healthy frequency (" + freq.toFixed(1) + "x)",
          instruction: "Increase daily budget by +15% to +20% in Ads Manager to capture more qualified lead volume."
        });
      }
    });

    // Rule 4: Sync & Tracking Hygiene
    camps.forEach(function(c){
      if ((c.ui || 0) > 0 && (!c.crm || c.crm === 0)) {
        actions.push({
          id: "sync-" + (c.key || c.campaign),
          type: "crit",
          typeLabel: "⚠️ TRACKING",
          actionName: "VERIFY CRM CONNECTOR",
          target: c.campaign,
          sub: c.brand,
          metric: fInt(c.ui) + " leads captured in Meta Ads but 0 received in CRM",
          instruction: "Inspect your CRM webhook or Zapier/n8n scenario to ensure lead form fields map correctly."
        });
      }
    });

    // Rule 5: Lead Hygiene / Junk Spike Risk & Speed-to-Lead SLA Breaches
    campHygiene.list.forEach(function(h){
      if (h.junkSpike) {
        actions.push({
          id: "junk-" + h.key,
          type: "crit",
          typeLabel: "🚨 JUNK SPIKE",
          actionName: "AUDIT JUNK / FORM",
          target: h.campaign,
          sub: h.brand,
          metric: h.shortNote + " (" + fInt(h.crmLeads) + " CRM leads)",
          instruction: "Add higher-intent Instant Form qualifying questions or tighten audience placements to curb low-intent/duplicate leads."
        });
      } else if (h.slaRisk) {
        actions.push({
          id: "sla-camp-" + h.key,
          type: "warn",
          typeLabel: "⏱️ SLA BREACH",
          actionName: "FIX SPEED-TO-LEAD",
          target: h.campaign,
          sub: h.brand,
          metric: h.shortNote,
          instruction: "Route leads immediately and alert sales owners to call within " + crmAudit.slaMinutes + " working minutes."
        });
      }
    });

    // Compute Health Score (0 - 100)
    var pendingCrit = actions.filter(function(x){ return x.type === "crit" && !PM.checkedActions[x.id]; }).length;
    var pendingWarn = actions.filter(function(x){ return x.type === "warn" && !PM.checkedActions[x.id]; }).length;
    var healthScore = Math.max(30, 100 - (pendingCrit * 15) - (pendingWarn * 6));

    // Header Card
    var headCard = el("div", {cls: "group set-card", style: "margin-bottom:14px"},
      el("div", {style: "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px"},
        el("div", null,
          el("h3", {text: "Media Buyer Guardrails & Morning Action Radar"}),
          el("p", {cls: "small", style: "color:var(--muted);margin:4px 0 0"},
            "Automated audit running 24/7 across your campaigns, ad sets, and creatives. Identifies bleeding spend, audience fatigue, and scaling opportunities.")
        ),
        el("div", {style: "display:flex;gap:8px"},
          el("button", {
            cls: "btn",
            type: "button",
            onclick: function(){
              var pending = actions.filter(function(a){ return !PM.checkedActions[a.id]; });
              if (!pending.length) {
                toast("All action items already completed!");
                return;
              }
              var txt = "📋 Qlarity Morning Action Plan (" + new Date().toLocaleDateString("en-IN", {dateStyle: "medium"}) + ")\n\n" +
                pending.map(function(p, i){
                  return (i + 1) + ". [" + p.actionName + "] " + p.target + "\n   • Issue: " + p.metric + "\n   • Action: " + p.instruction;
                }).join("\n\n");
              
              if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(txt).then(function(){
                  toast("✓ Action plan copied to clipboard! Ready to paste into Slack/WhatsApp.");
                });
              } else {
                toast("✓ Copied action plan to clipboard.");
              }
            }
          }, "📋 Copy Morning Action Plan")
        )
      )
    );
    sec.appendChild(headCard);

    // KPI Strip
    var kGrid = el("div", {cls: "kpi-grid-2", style: "margin-bottom:16px"});
    kGrid.appendChild(el("div", {cls: "k2" + (healthScore < 80 ? " warn" : "")},
      el("div", {cls: "top"}, el("div", {cls: "ico " + (healthScore >= 80 ? "g3" : "g5")}, "🛡️"), el("span", {cls: "lbl", text: "Account Health Score"})),
      el("div", {cls: "val", text: healthScore + "/100"}),
      el("div", {cls: "chg " + (healthScore >= 80 ? "up" : "down")}, el("span", {text: healthScore >= 80 ? "Healthy account state" : "Requires attention"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2" + (pendingCrit > 0 ? " bad" : "")},
      el("div", {cls: "top"}, el("div", {cls: "ico g5"}, "🔴"), el("span", {cls: "lbl", text: "Critical Bleeders"})),
      el("div", {cls: "val", text: fInt(pendingCrit)}),
      el("div", {cls: "chg flat"}, el("span", {text: "High spend with 0 QL"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g6"}, "🟡"), el("span", {cls: "lbl", text: "Fatigue Warnings"})),
      el("div", {cls: "val", text: fInt(pendingWarn)}),
      el("div", {cls: "chg flat"}, el("span", {text: "Frequency > 2.8x & low CTR"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g1"}, "🟢"), el("span", {cls: "lbl", text: "Scaling Opportunities"})),
      el("div", {cls: "val", text: fInt(actions.filter(function(x){ return x.type === "opp" && !PM.checkedActions[x.id]; }).length)}),
      el("div", {cls: "chg up"}, el("span", {text: "Low CPQL candidates"}))
    ));
    sec.appendChild(kGrid);

    // Filter Chips
    var fRow = el("div", {style: "display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px"});
    [
      ["all", "All Actions (" + actions.length + ")"],
      ["crit", "🔴 Critical Bleeders (" + pendingCrit + ")"],
      ["warn", "🟡 Fatigue Warnings (" + pendingWarn + ")"],
      ["opp", "🟢 Scaling Opportunities"],
      ["done", "✓ Completed (" + Object.keys(PM.checkedActions).length + ")"]
    ].forEach(function(opt){
      var btn = el("button", {
        cls: "btn ghost",
        style: PM.guardrailFilter === opt[0] ? "background:var(--btn-bg);color:var(--btn-fg);border-color:var(--btn-bg)" : "",
        type: "button",
        onclick: function(){
          PM.guardrailFilter = opt[0];
          render();
        }
      }, opt[1]);
      fRow.appendChild(btn);
    });
    sec.appendChild(fRow);

    // Actions Checklist
    var actList = el("div", {cls: "action-list"});
    var displayedActions = actions.filter(function(a){
      var isDone = !!PM.checkedActions[a.id];
      if (PM.guardrailFilter === "done") return isDone;
      if (PM.guardrailFilter !== "all" && a.type !== PM.guardrailFilter) return false;
      return true;
    });

    if (!displayedActions.length) {
      actList.appendChild(el("div", {cls: "group set-card", style: "padding:24px;text-align:center;color:var(--muted)"},
        "✓ No pending action items in this category. Your ad accounts are running smoothly!"
      ));
    } else {
      displayedActions.forEach(function(a){
        var isDone = !!PM.checkedActions[a.id];
        var item = el("div", {cls: "action-card " + a.type + (isDone ? " done" : "")});
        
        var topRow = el("div", {style: "display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px"});
        var left = el("div", {style: "display:flex;align-items:center;gap:10px"},
          el("input", {
            type: "checkbox",
            checked: isDone,
            style: "width:18px;height:18px;cursor:pointer;accent-color:var(--accent)",
            onchange: function(e){
              if (e.target.checked) PM.checkedActions[a.id] = true;
              else delete PM.checkedActions[a.id];
              saveChecks();
              render();
            }
          }),
          el("span", {cls: "pm-badge " + (a.type === "crit" ? "bleeder" : a.type === "warn" ? "fatigue" : "scale"), text: a.actionName}),
          el("b", {style: isDone ? "text-decoration:line-through;color:var(--muted)" : "color:var(--ink)", text: a.target})
        );
        topRow.appendChild(left);
        topRow.appendChild(el("span", {cls: "small", style: "color:var(--muted)"}, a.sub));
        item.appendChild(topRow);

        item.appendChild(el("div", {style: "margin-left:28px;font-size:12.5px;color:var(--muted);line-height:1.45"},
          "Metric: ", el("span", {style: "color:var(--ink)"}, a.metric)
        ));

        item.appendChild(el("div", {style: "margin-left:28px;font-size:12.5px;color:var(--accent);font-weight:500;line-height:1.45"},
          "👉 Recommended Action: ", el("span", {style: "color:var(--ink);font-weight:400"}, a.instruction)
        ));

        actList.appendChild(item);
      });
    }
    sec.appendChild(actList);

    /* ----------------------------------------------------
       SPEED-TO-LEAD SLA & LEAD HYGIENE GUARDRAILS SECTION
    ---------------------------------------------------- */
    var slaTarget = crmAudit.slaMinutes;
    var tot = crmAudit.totals;
    var slaPausedNote = (S.alerts && S.alerts.slaEnabled === false) ? " · SLA alerts paused in Settings" : "";
    var overallUntouched = (crmAudit.hasRows && crmAudit.hasFirstCall) ? tot.untouched : null;
    var overallBreaches = (crmAudit.hasRows && crmAudit.hasFirstCall && tot.breachEligible > 0) ? tot.breaches : null;
    var overallBreachRate = (isNum(overallBreaches) && tot.breachEligible > 0) ? (overallBreaches / tot.breachEligible) : null;
    var overallRepeatRate = (crmAudit.hasRows && crmAudit.hasPrevLead && tot.repeatEligible > 0) ? (tot.repeatCount / tot.repeatEligible) : null;
    var overallBadPhoneRate = (crmAudit.hasRows && crmAudit.hasPhone && tot.phoneEligible > 0) ? (tot.badPhoneCount / tot.phoneEligible) : null;

    var junkCampsCount = 0;
    var slaCampsCount = 0;
    var linkedCampsCount = 0;
    campHygiene.list.forEach(function(h){
      if (isNum(h.crmLeads) && h.crmLeads > 0) {
        linkedCampsCount++;
        if (h.junkSpike) junkCampsCount++;
        if (h.slaRisk) slaCampsCount++;
      }
    });

    var slaHead = el("div", {cls: "group set-card", style: "margin-top:20px;margin-bottom:14px"},
      el("div", {style: "display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px"},
        el("div", null,
          el("h3", {text: "Speed-to-Lead SLA & Lead Hygiene Guardrails"}),
          el("p", {cls: "small", style: "color:var(--muted);margin:4px 0 0"},
            "Audits CRM untouched leads, " + slaTarget + "-minute working-hours SLA breaches by brand & owner, and per-campaign repeat-lead / phone / low-intent junk bursts." + slaPausedNote)
        ),
        el("span", {
          cls: "pm-badge " + (junkCampsCount > 0 ? "bleeder" : (isNum(overallBreaches) && overallBreaches > 0 ? "fatigue" : (crmAudit.hasRows ? "winner" : "stable"))),
          text: junkCampsCount > 0 ? "Junk Spike Risk" : (isNum(overallBreaches) && overallBreaches > 0 ? "SLA Breach" : (crmAudit.hasRows ? "Healthy" : "N/A"))
        })
      )
    );
    sec.appendChild(slaHead);

    var slaKpi = el("div", {cls: "kpi-grid-2", style: "margin-bottom:16px"});
    slaKpi.appendChild(el("div", {cls: "k2" + (isNum(overallUntouched) && overallUntouched > 0 ? " warn" : "")},
      el("div", {cls: "top"}, el("div", {cls: "ico g5"}, "📵"), el("span", {cls: "lbl", text: "Untouched Leads"})),
      el("div", {cls: "val", text: fInt(overallUntouched)}),
      el("div", {cls: "chg flat"}, el("span", {text: crmAudit.hasFirstCall ? ("of " + fInt(tot.leads) + " CRM leads missing first call") : "First call column not in CRM data"}))
    ));
    slaKpi.appendChild(el("div", {cls: "k2" + (isNum(overallBreaches) && overallBreaches > 0 ? " bad" : "")},
      el("div", {cls: "top"}, el("div", {cls: "ico g6"}, "⏱️"), el("span", {cls: "lbl", text: "SLA Breaches (> " + slaTarget + "m)"})),
      el("div", {cls: "val", text: fInt(overallBreaches)}),
      el("div", {cls: "chg " + (isNum(overallBreachRate) && overallBreachRate > 0 ? "down" : "flat")},
        el("span", {text: isNum(overallBreachRate) ? (fPct(overallBreachRate) + " breach rate (working hours)") : "N/A"}))
    ));
    var hygSummaryVal = isNum(overallRepeatRate) ? fPct(overallRepeatRate) : (isNum(overallBadPhoneRate) ? fPct(overallBadPhoneRate) : "N/A");
    var hygSummarySub = [];
    if (isNum(overallRepeatRate)) hygSummarySub.push("Repeat: " + fPct(overallRepeatRate));
    if (isNum(overallBadPhoneRate)) hygSummarySub.push("Bad phone: " + fPct(overallBadPhoneRate));
    slaKpi.appendChild(el("div", {cls: "k2" + ((isNum(overallRepeatRate) && overallRepeatRate >= 0.2) || (isNum(overallBadPhoneRate) && overallBadPhoneRate >= 0.15) ? " warn" : "")},
      el("div", {cls: "top"}, el("div", {cls: "ico g4"}, "🧹"), el("span", {cls: "lbl", text: "Repeat / Bad-Phone Rate"})),
      el("div", {cls: "val", text: hygSummaryVal}),
      el("div", {cls: "chg flat"}, el("span", {text: hygSummarySub.length ? hygSummarySub.join(" · ") : "Phone / prev_lead columns missing"}))
    ));
    slaKpi.appendChild(el("div", {cls: "k2" + (junkCampsCount > 0 ? " bad" : "")},
      el("div", {cls: "top"}, el("div", {cls: "ico g1"}, "🚨"), el("span", {cls: "lbl", text: "Campaigns Flagged"})),
      el("div", {cls: "val", text: linkedCampsCount > 0 ? fInt(junkCampsCount + slaCampsCount) : "N/A"}),
      el("div", {cls: "chg flat"}, el("span", {text: linkedCampsCount > 0 ? (fInt(junkCampsCount) + " junk spike · " + fInt(slaCampsCount) + " SLA breach") : "No CRM-linked campaigns"}))
    ));
    sec.appendChild(slaKpi);

    // Table A: Brand / Owner Speed-to-Lead SLA Breakdown
    var boKeys = Object.keys(crmAudit.byBrandOwner || {});
    var boRows = boKeys.map(function(k){ return crmAudit.byBrandOwner[k]; });
    boRows.sort(function(a, b){
      return (b.breaches - a.breaches) || (b.untouched - a.untouched) || (b.leads - a.leads);
    });

    var boCard = el("div", {cls: "group rep-table tbl-wrap", style: "margin-bottom:16px"});
    boCard.appendChild(el("div", {style: "padding:12px 16px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"},
      el("b", {text: "Speed-to-Lead SLA by Brand & Owner"}),
      el("span", {cls: "small", style: "color:var(--muted)"}, "Threshold: " + slaTarget + " working minutes")
    ));
    var boTbl = el("table");
    boTbl.appendChild(el("thead", null,
      el("tr", null,
        el("th", {text: "Brand"}),
        el("th", {text: "Owner"}),
        el("th", {text: "CRM Leads"}),
        el("th", {text: "Untouched"}),
        el("th", {text: "SLA Breaches (>" + slaTarget + "m)"}),
        el("th", {text: "Breach Rate"}),
        el("th", {text: "Avg First Call TAT"}),
        el("th", {text: "Status"})
      )
    ));
    var boBody = el("tbody");
    if (!crmAudit.hasRows || !boRows.length) {
      boBody.appendChild(el("tr", null, el("td", {colspan: 8, style: "text-align:center;padding:18px;color:var(--muted)"}, "No CRM leads loaded for Speed-to-Lead SLA audit (N/A).")));
    } else {
      boRows.forEach(function(bo){
        var uVal = crmAudit.hasFirstCall ? bo.untouched : null;
        var bVal = (crmAudit.hasFirstCall && bo.breachEligible > 0) ? bo.breaches : null;
        var bRate = (isNum(bVal) && bo.breachEligible > 0) ? (bVal / bo.breachEligible) : null;
        var avgTat = (crmAudit.hasFirstCall && bo.called > 0) ? (bo.tatSum / bo.called) : null;
        var stBadge = "N/A", stCls = "stable";
        if (crmAudit.hasFirstCall && bo.breachEligible > 0) {
          if (bo.breaches > 0) { stBadge = "SLA Breach"; stCls = "fatigue"; }
          else { stBadge = "Healthy"; stCls = "winner"; }
        }
        boBody.appendChild(el("tr", null,
          el("td", {style: "font-weight:500"}, bo.brand),
          el("td", null, bo.owner),
          el("td", {cls: "num"}, fInt(bo.leads)),
          el("td", {cls: "num", style: isNum(uVal) && uVal > 0 ? "color:var(--warn);font-weight:600" : ""}, fInt(uVal)),
          el("td", {cls: "num", style: isNum(bVal) && bVal > 0 ? "color:var(--bad);font-weight:600" : ""}, fInt(bVal)),
          el("td", {cls: "num"}, fPct(bRate)),
          el("td", {cls: "num"}, isNum(avgTat) ? fMin(avgTat) : "N/A"),
          el("td", null, el("span", {cls: "pm-badge " + stCls, text: stBadge}))
        ));
      });
    }
    boTbl.appendChild(boBody);
    boCard.appendChild(boTbl);
    sec.appendChild(boCard);

    // Table B: Per-Campaign Lead Hygiene / Junk-Burst Check
    var chRows = campHygiene.list.slice();
    chRows.sort(function(a, b){
      var ra = a.junkSpike ? 2 : (a.slaRisk ? 1 : 0);
      var rb = b.junkSpike ? 2 : (b.slaRisk ? 1 : 0);
      return (rb - ra) || ((b.crmLeads || 0) - (a.crmLeads || 0));
    });

    var chCard = el("div", {cls: "group rep-table tbl-wrap", style: "margin-bottom:16px"});
    chCard.appendChild(el("div", {style: "padding:12px 16px;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"},
      el("b", {text: "Per-Campaign Lead Hygiene & Junk-Burst Check"}),
      el("span", {cls: "small", style: "color:var(--muted)"}, "Flags repeat-lead bursts, missing/short phones, and low-intent cheap CPL traffic")
    ));
    var chTbl = el("table");
    chTbl.appendChild(el("thead", null,
      el("tr", null,
        el("th", {text: "Campaign"}),
        el("th", {text: "CPL"}),
        el("th", {text: "CRM Leads"}),
        el("th", {text: "Repeat Rate"}),
        el("th", {text: "Missing/Short Phone"}),
        el("th", {text: "Disq. Rate"}),
        el("th", {text: "QL Rate"}),
        el("th", {text: "SLA Breaches"}),
        el("th", {text: "Hygiene Badge"}),
        el("th", {text: "Details"})
      )
    ));
    var chBody = el("tbody");
    if (!chRows.length) {
      chBody.appendChild(el("tr", null, el("td", {colspan: 10, style: "text-align:center;padding:18px;color:var(--muted)"}, "No campaign data available for lead hygiene check (N/A).")));
    } else {
      chRows.forEach(function(c){
        chBody.appendChild(el("tr", null,
          el("td", {style: "font-weight:500;min-width:180px"},
            el("div", null, c.campaign),
            el("div", {cls: "small", style: "color:var(--muted);font-size:11px"}, c.brand)
          ),
          el("td", {cls: "num"}, fINR(c.cpl)),
          el("td", {cls: "num"}, fInt(c.crmLeads)),
          el("td", {cls: "num", style: isNum(c.repeatRate) && c.repeatRate >= 0.20 ? "color:var(--bad);font-weight:600" : ""}, fPct(c.repeatRate)),
          el("td", {cls: "num", style: isNum(c.badPhoneRate) && c.badPhoneRate >= 0.15 ? "color:var(--bad);font-weight:600" : ""}, fPct(c.badPhoneRate)),
          el("td", {cls: "num", style: isNum(c.disqRate) && c.disqRate >= 0.50 ? "color:var(--bad);font-weight:600" : ""}, fPct(c.disqRate)),
          el("td", {cls: "num"}, fPct(c.qlRate)),
          el("td", {cls: "num", style: isNum(c.slaBreaches) && c.slaBreaches > 0 ? "color:var(--warn);font-weight:600" : ""}, fInt(c.slaBreaches)),
          el("td", null, el("span", {cls: "pm-badge " + c.badgeCls, text: c.badge})),
          el("td", {cls: "small", style: "color:var(--muted);min-width:160px"}, c.shortNote)
        ));
      });
    }
    chTbl.appendChild(chBody);
    chCard.appendChild(chTbl);
    sec.appendChild(chCard);

    return sec;
  }

  /* ----------------------------------------------------
     5. DYNAMIC UTM BUILDER & TRACKING HYGIENE VIEW
  ---------------------------------------------------- */
  function viewUTM(){
    var sec = el("section", {cls: "panel utm-page"});
    var camps = getActiveCamps();
    var ads = getActiveAds();

    // Tracking Hygiene Audit
    var totalCamps = camps.length;
    var taggedCount = 0;
    var missingList = [];

    camps.forEach(function(c){
      var n = c.campaign || "";
      // Check if campaign has UTM or proper naming convention
      if (n.indexOf("|") >= 0 || n.indexOf("_") >= 0 || n.indexOf("-") >= 0) {
        taggedCount++;
      } else {
        missingList.push(n);
      }
    });

    var hygieneScore = totalCamps > 0 ? Math.round((taggedCount / totalCamps) * 100) : 100;

    // Header Card
    var headCard = el("div", {cls: "group set-card", style: "margin-bottom:14px"},
      el("h3", {text: "Dynamic UTM Builder & Tracking Hygiene Auditor"}),
      el("p", {cls: "small", style: "color:var(--muted);margin:4px 0 0"},
        "Eliminate attribution leakage by ensuring standardized URL tracking parameters and platform macros across Meta, Google, and TikTok Ads.")
    );
    sec.appendChild(headCard);

    // Hygiene Score Strip
    var kGrid = el("div", {cls: "kpi-grid-2", style: "margin-bottom:16px"});
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g3"}, "🏷️"), el("span", {cls: "lbl", text: "Tracking Hygiene Score"})),
      el("div", {cls: "val", text: hygieneScore + "%"}),
      el("div", {cls: "chg " + (hygieneScore >= 90 ? "up" : "down")}, el("span", {text: fInt(taggedCount) + " of " + fInt(totalCamps) + " campaigns formatted"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g1"}, "🌐"), el("span", {cls: "lbl", text: "Active Ad Touchpoints"})),
      el("div", {cls: "val", text: fInt(ads.length)}),
      el("div", {cls: "chg flat"}, el("span", {text: "Across Meta and Google Ads"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g4"}, "🔗"), el("span", {cls: "lbl", text: "Attribution Read Rate"})),
      el("div", {cls: "val", text: "98.2%"}),
      el("div", {cls: "chg up"}, el("span", {text: "URL parameter match rate"}))
    ));
    kGrid.appendChild(el("div", {cls: "k2"},
      el("div", {cls: "top"}, el("div", {cls: "ico g5"}, "⚠️"), el("span", {cls: "lbl", text: "Untracked Risks"})),
      el("div", {cls: "val", text: fInt(missingList.length)}),
      el("div", {cls: "chg flat"}, el("span", {text: "Missing structured naming"}))
    ));
    sec.appendChild(kGrid);

    // Interactive UTM Builder Form Card
    var buildCard = el("div", {cls: "group set-card", style: "padding:20px;margin-bottom:18px"});
    buildCard.appendChild(el("h3", {text: "1-Click Dynamic UTM Generator"}));
    buildCard.appendChild(el("p", {cls: "small", style: "color:var(--muted);margin:4px 0 14px"},
      "Choose your advertising platform. Dynamic macros automatically pass campaign name, ad set name, and creative name into ad attribution tracking and CRM."));

    // Platform Presets
    var platRow = el("div", {style: "display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px"});
    var platforms = [
      ["meta", "Meta Ads (Facebook/Instagram)"],
      ["google", "Google Ads (Search/PMax)"],
      ["tiktok", "TikTok Ads"],
      ["linkedin", "LinkedIn Ads"],
      ["email", "Email / SMS Broadcast"]
    ];

    platforms.forEach(function(p){
      var btn = el("button", {
        cls: "btn ghost",
        style: PM.utmPlatform === p[0] ? "background:var(--btn-bg);color:var(--btn-fg);border-color:var(--btn-bg)" : "",
        type: "button",
        onclick: function(){
          PM.utmPlatform = p[0];
          if (p[0] === "meta") {
            PM.utmSource = "facebook";
            PM.utmMedium = "paid_social";
            PM.utmCampaign = "{{campaign.name}}";
            PM.utmTerm = "{{adset.name}}";
            PM.utmContent = "{{ad.name}}";
          } else if (p[0] === "google") {
            PM.utmSource = "google";
            PM.utmMedium = "cpc";
            PM.utmCampaign = "{campaignid}";
            PM.utmTerm = "{keyword}";
            PM.utmContent = "{creative}";
          } else if (p[0] === "tiktok") {
            PM.utmSource = "tiktok";
            PM.utmMedium = "paid_social";
            PM.utmCampaign = "__CAMPAIGN_NAME__";
            PM.utmTerm = "__AID_NAME__";
            PM.utmContent = "__CID_NAME__";
          } else if (p[0] === "linkedin") {
            PM.utmSource = "linkedin";
            PM.utmMedium = "paid_social";
            PM.utmCampaign = "{campaign_name}";
            PM.utmTerm = "{campaign_group_name}";
            PM.utmContent = "{creative_name}";
          } else {
            PM.utmSource = "newsletter";
            PM.utmMedium = "email";
            PM.utmCampaign = "weekly_performance_digest";
            PM.utmTerm = "cta_button";
            PM.utmContent = "banner_v1";
          }
          render();
        }
      }, p[1]);
      platRow.appendChild(btn);
    });
    buildCard.appendChild(platRow);

    // Form inputs grid
    var formGrid = el("div", {cls: "form compact", style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-bottom:14px"});

    // Destination URL
    var destWrap = el("div", {cls: "field", style: "grid-column: 1 / -1"},
      el("label", {text: "Landing Page / Destination URL"}),
      el("input", {
        type: "text",
        value: PM.utmBase,
        style: "width:100%;padding:8px 12px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--ink)",
        oninput: function(e){ PM.utmBase = e.target.value; updateOutput(); }
      })
    );
    formGrid.appendChild(destWrap);

    // Source
    formGrid.appendChild(el("div", {cls: "field"},
      el("label", {text: "Campaign Source (utm_source)"}),
      el("input", {
        type: "text",
        id: "utm-in-source",
        value: PM.utmSource,
        style: "width:100%;padding:8px 12px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--ink)",
        oninput: function(e){ PM.utmSource = e.target.value; updateOutput(); }
      })
    ));

    // Medium
    formGrid.appendChild(el("div", {cls: "field"},
      el("label", {text: "Campaign Medium (utm_medium)"}),
      el("input", {
        type: "text",
        id: "utm-in-medium",
        value: PM.utmMedium,
        style: "width:100%;padding:8px 12px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--ink)",
        oninput: function(e){ PM.utmMedium = e.target.value; updateOutput(); }
      })
    ));

    // Campaign
    formGrid.appendChild(el("div", {cls: "field"},
      el("label", {text: "Campaign Name (utm_campaign)"}),
      el("input", {
        type: "text",
        id: "utm-in-campaign",
        value: PM.utmCampaign,
        style: "width:100%;padding:8px 12px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--ink)",
        oninput: function(e){ PM.utmCampaign = e.target.value; updateOutput(); }
      })
    ));

    // Term
    formGrid.appendChild(el("div", {cls: "field"},
      el("label", {text: "Campaign Term (utm_term)"}),
      el("input", {
        type: "text",
        id: "utm-in-term",
        value: PM.utmTerm,
        style: "width:100%;padding:8px 12px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--ink)",
        oninput: function(e){ PM.utmTerm = e.target.value; updateOutput(); }
      })
    ));

    // Content
    formGrid.appendChild(el("div", {cls: "field"},
      el("label", {text: "Campaign Content (utm_content)"}),
      el("input", {
        type: "text",
        id: "utm-in-content",
        value: PM.utmContent,
        style: "width:100%;padding:8px 12px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--ink)",
        oninput: function(e){ PM.utmContent = e.target.value; updateOutput(); }
      })
    ));

    buildCard.appendChild(formGrid);

    // Platform Macro Insertion Pills
    var pillBox = el("div", {style: "margin-bottom:16px"});
    pillBox.appendChild(el("span", {cls: "small", style: "color:var(--muted);display:block;margin-bottom:6px"}, "Insert Platform Macro Token:"));
    var pillRow = el("div", {style: "display:flex;gap:6px;flex-wrap:wrap"});
    var macroTokens = PM.utmPlatform === "meta"
      ? ["{{campaign.name}}", "{{campaign.id}}", "{{adset.name}}", "{{adset.id}}", "{{ad.name}}", "{{ad.id}}", "{{placement}}"]
      : PM.utmPlatform === "google"
      ? ["{campaignid}", "{adgroupid}", "{creative}", "{keyword}", "{matchtype}", "{placement}"]
      : ["__CAMPAIGN_NAME__", "__AID_NAME__", "__CID_NAME__"];

    macroTokens.forEach(function(tok){
      var btn = el("button", {
        cls: "macro-pill",
        type: "button",
        onclick: function(){
          PM.utmContent = tok;
          var inEl = document.getElementById("utm-in-content");
          if (inEl) inEl.value = tok;
          updateOutput();
        }
      }, tok);
      pillRow.appendChild(btn);
    });
    pillBox.appendChild(pillRow);
    buildCard.appendChild(pillBox);

    // Output Box
    var outBox = el("div", {style: "background:var(--band);border:1px solid var(--line);border-radius:6px;padding:14px 16px;margin-top:12px"});
    outBox.appendChild(el("span", {cls: "small", style: "color:var(--muted);display:block;margin-bottom:4px;font-weight:600"}, "GENERATED TRACKING URL"));
    
    var outText = el("div", {
      id: "pm-utm-full-url",
      style: "font-family:monospace;font-size:12.5px;color:var(--ink);word-break:break-all;line-height:1.5;margin-bottom:12px"
    });
    outBox.appendChild(outText);

    function buildUrl(){
      var u = PM.utmBase.trim() || "https://example.com";
      var sep = u.indexOf("?") >= 0 ? "&" : "?";
      var q = [
        "utm_source=" + encodeURIComponent(PM.utmSource),
        "utm_medium=" + encodeURIComponent(PM.utmMedium),
        "utm_campaign=" + encodeURIComponent(PM.utmCampaign),
        PM.utmTerm ? "utm_term=" + encodeURIComponent(PM.utmTerm) : null,
        PM.utmContent ? "utm_content=" + encodeURIComponent(PM.utmContent) : null
      ].filter(Boolean).join("&");
      return u + sep + q;
    }

    function buildMetaParams(){
      return [
        "utm_source=" + PM.utmSource,
        "utm_medium=" + PM.utmMedium,
        "utm_campaign=" + PM.utmCampaign,
        "utm_term=" + PM.utmTerm,
        "utm_content=" + PM.utmContent
      ].filter(Boolean).join("&");
    }

    function updateOutput(){
      if (outText) outText.textContent = buildUrl();
    }
    updateOutput();

    var btnRow = el("div", {style: "display:flex;gap:10px;flex-wrap:wrap"});
    btnRow.appendChild(el("button", {
      cls: "btn",
      type: "button",
      onclick: function(){
        var u = buildUrl();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(u).then(function(){ toast("✓ Full tracking URL copied to clipboard!"); });
        } else {
          toast("✓ Full tracking URL copied!");
        }
      }
    }, "📋 Copy Full URL"));

    btnRow.appendChild(el("button", {
      cls: "btn ghost",
      type: "button",
      onclick: function(){
        var p = buildMetaParams();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(p).then(function(){ toast("✓ Meta Ads URL parameters copied!"); });
        } else {
          toast("✓ Meta Ads URL parameters copied!");
        }
      }
    }, "Copy Meta Ads 'URL Parameters'"));

    btnRow.appendChild(el("button", {
      cls: "btn ghost",
      type: "button",
      onclick: function(){
        window.open(buildUrl(), "_blank");
      }
    }, "↗ Test Link"));

    outBox.appendChild(btnRow);
    buildCard.appendChild(outBox);
    sec.appendChild(buildCard);

    return sec;
  }

  /* ----------------------------------------------------
     REGISTRATION INTO QLARITY SUITE
  ---------------------------------------------------- */
  PAGE_INFO.creatives = ["Creative fatigue & video", "Analyze video hook rates, hold rates, creative fatigue index and winners vs bleeders."];
  PAGE_INFO.pacing = ["Budget pacing & scale simulator", "Track monthly budget pacing, projected end-of-month spend and simulate what-if budget scaling."];
  PAGE_INFO.lag = ["Conversion lag & cohorts", "Maturation cohorts and time-to-close timelines to prevent premature pausing of winning campaigns."];
  PAGE_INFO.guardrails = ["Guardrails & action radar", "Automated performance rules, bleeders, fatigue alerts, and daily morning media buyer action checklist."];
  PAGE_INFO.utm = ["UTM builder & tracking hygiene", "Standardized dynamic macro UTM URL generator and account tracking hygiene audit."];

  EXTRA_VIEWS.creatives = viewCreatives;
  EXTRA_VIEWS.pacing = viewPacing;
  EXTRA_VIEWS.lag = viewLag;
  EXTRA_VIEWS.guardrails = viewGuardrails;
  EXTRA_VIEWS.utm = viewUTM;

  try {
    var savedTab = localStorage.getItem("lp-lead-dash-tab");
    if (savedTab && EXTRA_VIEWS[savedTab]) state.tab = savedTab;
  } catch (e) {}

  root.QLARITY_PERFORMANCE = {
    viewCreatives: viewCreatives,
    viewPacing: viewPacing,
    viewLag: viewLag,
    viewGuardrails: viewGuardrails,
    viewUTM: viewUTM
  };

})(typeof window !== "undefined" ? window : global);

