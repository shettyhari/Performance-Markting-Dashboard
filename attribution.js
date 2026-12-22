/* Qlarity — attribution suite pages (loaded after app.html's main script; ES5 like the rest).
   Pages: Attribution (models, channels, AI search, conversion paths), Lead journeys, Report builder, Sync & tracking.
   Ask Qlarity: a floating assistant on every page (AIW below), using the page's dates and brand as context.
   Settings sections: Attribution & sync (deal values, Conversions API, website tracking, channel costs, audiences, AI digest, MCP / Chrome extension),
   Workspace, and AI (owners only: provider, model and keys for Ask Qlarity).
   Server: /api/suite (api/_suite.js and friends). Numbers follow the dashboard's definitions; N/A, never 0, when data is missing. */
(function(){
  var X = {cache: {}, busy: {}, err: {}, model: "last", by: "channel", chat: [], asking: false, jq: "", found: null, lead: null, cmp: null};
  try { var m0 = localStorage.getItem("lp-attr-model"); if (m0) X.model = m0; } catch (e) {}
  var MODELS = [["first", "First click"], ["last", "Last click"], ["linear", "Linear"], ["position", "Position-based"], ["decay", "Time decay"]];

  /* ---------- server calls ---------- */
  function api(op, params, body){
    if (!sb.client) return Promise.reject(new Error("Connect the workspace database first (Saved data › Workspace database)."));
    return Promise.resolve(lpAuth.token()).then(function(tok){
      if (!tok) throw new Error("Sign in first");
      var q = Object.keys(params || {}).filter(function(k){ return params[k] !== "" && params[k] !== null && params[k] !== undefined; })
        .map(function(k){ return encodeURIComponent(k) + "=" + encodeURIComponent(params[k]); }).join("&");
      return fetch("/api/suite?op=" + op + (q ? "&" + q : ""), {method: body ? "POST" : "GET", headers: {authorization: "Bearer " + tok, "content-type": "application/json", "x-org-id": sb.org ? sb.org.id : ""}, body: body ? JSON.stringify(body) : undefined}); })
      .then(function(res){ return res.text().then(function(t){ var b = null; try { b = JSON.parse(t); } catch (e) {}
        if (!b) throw new Error(res.status === 404 ? "The attribution API isn't deployed yet (api/suite.js)." : "Unexpected answer (" + res.status + ")");
        if (!res.ok) throw new Error(b.error || ("Error " + res.status)); return b; }); });
  }
  /* cached GET: returns the data, or null while it loads (render() runs again when it arrives) */
  function load(op, params, force){
    var key = op + "|" + JSON.stringify(params);
    if (!force && X.cache[key]) return X.cache[key];
    if (X.busy[key] || (!force && X.err[key])) return null;   /* a failed call waits for "Try again", it doesn't retry on every render */
    X.busy[key] = true; delete X.err[key];
    api(op, params).then(function(d){ X.cache[key] = d; }).catch(function(e){ X.err[key] = e.message || String(e); })
      .then(function(){ delete X.busy[key]; render(); });
    return null;
  }
  function provKey(pk, op, params){ return "prov:" + pk + "|" + op + "|" + JSON.stringify(params || {}); }
  function loadProv(pk, op, params, force){
    var key = provKey(pk, op, params);
    if (!force && X.cache[key]) return X.cache[key];
    if (X.busy[key] || (!force && X.err[key])) return null;
    X.busy[key] = true; delete X.err[key];
    provApi(pk, op, params).then(function(d){ X.cache[key] = d; }).catch(function(e){ X.err[key] = e.message === "NOAPI" ? "This works on the live dashboard." : (e.message || String(e)); })
      .then(function(){ delete X.busy[key]; render(); });
    return null;
  }
  function errOf(op, params){ return X.err[op + "|" + JSON.stringify(params)]; }
  function ready(){ return sb.cfg && sb.status === "ready"; }
  function needDb(){ return el("section", {cls: "panel"}, el("div", {cls: "banner warn", text: "These pages read the workspace database. Sign in with your team account (Saved data › Workspace database) to use them."})); }
  function rangeParams(){ var r = rangeOf(state.range), t = todayDay();
    if (!r || state.range.preset === "max") r = {from: t - 29, to: t};
    var from = r.from, to = Math.min(r.to, t); if (to - from > 91) from = to - 91;
    return {from: isoDay(from), to: isoDay(to), brand: state.brand !== "All" ? state.brand : ""}; }
  function waiting(op, params, what){ var e = errOf(op, params);
    return e ? el("div", {cls: "banner warn"}, el("span", {text: "Couldn't load " + what + ": " + e + " "}), el("button", {cls: "btn ghost", type: "button", onclick: function(){ load(op, params, true); render(); }}, "Try again"))
      : el("div", {cls: "empty", text: "Loading " + what + "…"}); }
  function waitingProv(pk, op, params, what){ var e = X.err[provKey(pk, op, params)];
    return e ? el("div", {cls: "banner warn"}, el("span", {text: "Couldn't load " + what + ": " + e + " "}), el("button", {cls: "btn ghost", type: "button", onclick: function(){ loadProv(pk, op, params, true); render(); }}, "Try again"))
      : el("div", {cls: "empty", text: "Loading " + what + "…"}); }
  function fmtCallSec(sec){
    if (!isNum(sec) || sec < 0) return "";
    var s = Math.round(sec);
    if (s < 60) return s + "s";
    var m = Math.floor(s / 60), r = s % 60;
    if (m < 60) return m + "m" + (r ? " " + r + "s" : "");
    var h = Math.floor(m / 60), rm = m % 60;
    return h + "h" + (rm ? " " + rm + "m" : "");
  }
  var f1 = function(v){ return isNum(v) ? (Math.round(v * 10) / 10).toLocaleString("en-IN") : "N/A"; };
  var xRoas = function(v){ return isNum(v) ? v.toFixed(2) + "×" : "N/A"; };
  function head(title, note){ return el("div", {cls: "sec-head"}, el("h2", {text: title}), note ? el("span", {cls: "note", text: note}) : null); }
  function chips(list, cur, on, label){ return el("div", {cls: "chips", role: "group", "aria-label": label}, list.map(function(x){
    return el("button", {cls: "chip", type: "button", "aria-pressed": x[0] === cur ? "true" : "false", onclick: function(){ on(x[0]); }}, x[1]); })); }
  function canEdit(){ return typeof sbCanWrite === "function" && sbCanWrite(); }
  function pre(text){ return el("pre", {cls: "code-box", style: "white-space:pre-wrap;word-break:break-all;margin:0;padding:12px;border:1px solid var(--line);background:var(--panel);font-size:12px;max-width:100%;overflow:auto"}, text); }

  /* ================= Attribution ================= */
  function viewAttribution(){
    if (!ready()) return needDb();
    var P = rangeParams(), q = {from: P.from, to: P.to, brand: P.brand, model: X.model, by: X.by}, A = load("attribution", q);
    var box = el("section", {cls: "panel"},
      head("Who gets credit for each lead", "Every CRM lead is followed back through its recorded touches (Meta ads, website visits from Google, ChatGPT, WhatsApp…). The model decides how the credit is split. Dates: " + P.from + " → " + P.to + (P.brand ? " · " + P.brand : "") + "."),
      el("div", {cls: "filters", style: "display:flex;flex-wrap:wrap;gap:10px"},
        chips(MODELS, X.model, function(k){ X.model = k; try { localStorage.setItem("lp-attr-model", k); } catch (e) {} render(); }, "Attribution model"),
        chips([["channel", "By channel"], ["campaign", "By campaign"]], X.by, function(k){ X.by = k; render(); }, "Group by")));
    if (!A){ box.appendChild(waiting("attribution", q, "attribution")); return box; }
    var ai = A.rows.filter(function(r){ return r.aiSearch; }).reduce(function(s, r){ return s + r.leads; }, 0);
    box.appendChild(el("div", {cls: "kpis"},
      kpi("CRM leads", fInt(A.leads), A.modelName),
      kpi("With a website journey", A.leads ? fPct(A.leadsWithWebJourney / A.leads) : "N/A", fInt(A.leadsWithWebJourney) + " leads linked to site visits"),
      kpi("From AI search", f1(ai), "credited leads (ChatGPT, Perplexity, Gemini…)"),
      kpi("Channels", fInt(A.rows.length), X.by === "campaign" ? "channel · campaign rows" : "with credited leads"),
      kpi("Sales tracking", A.salesConfigured ? "On" : "Off", A.salesConfigured ? "statuses ticked as Sale" : "tick Sale statuses on the QL statuses page")));
    var cols = [{k: "key", label: X.by === "campaign" ? "Channel · campaign" : "Channel", t: "text", cls: "name", render: function(r){
        return el("span", null, r.key, r.aiSearch ? el("span", {cls: "pill good", style: "margin-left:6px", text: "AI search"}) : null); }},
      {k: "leads", label: "Leads (credited)", t: "text", get: function(r){ return f1(r.leads); }},
      {k: "ql", label: "QL (credited)", t: "text", get: function(r){ return f1(r.ql); }},
      {k: "qlRate", label: "QL rate", t: "pct"},
      {k: "spend", label: "Amount spent", t: "inr"}, {k: "cpl", label: "Cost per credited lead", t: "inr"}, {k: "cpql", label: "Cost per credited QL", t: "inr"}];
    if (A.salesConfigured) cols = cols.concat([{k: "won", label: "Sales (credited)", t: "text", get: function(r){ return f1(r.won); }}, {k: "costPerSale", label: "Cost per sale", t: "inr"},
      {k: "estRevenue", label: "Est. revenue", t: "inr"}, {k: "estRoas", label: "Est. ROAS", t: "text", get: function(r){ return xRoas(r.estRoas); }}]);
    box.appendChild(table("attr-" + X.by, cols, A.rows, {empty: "No CRM leads in these dates."}));
    box.appendChild(el("p", {cls: "small", text: A.note}));
    /* compare models */
    box.appendChild(head("Compare models", "Same leads, five ways of splitting the credit. Big differences show which channels start journeys and which close them."));
    if (!X.cmp || X.cmp.key !== JSON.stringify([P, X.by])) box.appendChild(el("button", {cls: "btn ghost", type: "button", onclick: function(){ compareModels(P); }}, "Compare all five models"));
    else if (X.cmp.busy) box.appendChild(el("div", {cls: "empty", text: "Loading the five models…"}));
    else {
      var keys = {}; X.cmp.res.forEach(function(r){ r.rows.forEach(function(x){ keys[x.key] = 1; }); });
      var rows = Object.keys(keys).map(function(k){ var o = {key: k}; X.cmp.res.forEach(function(r, i){ var x = r.rows.filter(function(y){ return y.key === k; })[0]; o["m" + i] = x ? x.leads : 0; }); return o; });
      box.appendChild(table("attr-cmp", [{k: "key", label: "Channel", t: "text", cls: "name"}].concat(MODELS.map(function(m, i){ return {k: "m" + i, label: m[1], t: "text", get: function(r){ return f1(r["m" + i]); }}; })), rows.sort(function(a, b){ return b.m1 - a.m1; })));
    }
    box.appendChild(head("Top conversion paths", "The order of channels before the lead arrived (repeat visits from the same source counted once)."));
    box.appendChild(table("attr-paths", [{k: "path", label: "Path", t: "text", cls: "name"}, {k: "steps", label: "Touches", t: "int"}, {k: "leads", label: "Leads", t: "int"}, {k: "ql", label: "QL", t: "int"},
      {k: "qlRate", label: "QL rate", t: "pct", get: function(r){ return r.leads ? r.ql / r.leads : null; }}].concat(A.salesConfigured ? [{k: "won", label: "Sales", t: "int"}] : []), A.paths));
    return box;
  }
  function compareModels(P){
    X.cmp = {key: JSON.stringify([P, X.by]), busy: true, res: []}; render();
    var chain = Promise.resolve();
    MODELS.forEach(function(m, i){ chain = chain.then(function(){ return api("attribution", {from: P.from, to: P.to, brand: P.brand, model: m[0], by: X.by}).then(function(d){ X.cmp.res[i] = d; }); }); });
    chain.then(function(){ X.cmp.busy = false; }).catch(function(e){ X.cmp = null; toast("Couldn't compare: " + e.message); }).then(render);
  }

  /* ================= Lead journeys ================= */
  function viewJourneys(){
    if (!ready()) return needDb();
    var inp = el("input", {type: "search", cls: "search", placeholder: "Lead id, phone number or name", "aria-label": "Find a lead", value: X.jq});
    var go = function(){ X.jq = inp.value.trim(); if (!X.jq) return; X.found = {busy: true}; render();
      api("find", {q: X.jq}).then(function(d){ X.found = d; if (d.leads.length === 1) openLead(d.leads[0].lead_id); }).catch(function(e){ X.found = {error: e.message}; }).then(render); };
    inp.addEventListener("keydown", function(e){ if (e.key === "Enter"){ e.preventDefault(); go(); } });
    var box = el("section", {cls: "panel"}, head("Where did this lead come from?", "Every recorded touch of one lead, from the first ad click or site visit to the CRM, and what was sent back to Meta."),
      el("div", {style: "display:flex;gap:8px;flex-wrap:wrap"}, inp, el("button", {cls: "btn", type: "button", onclick: go}, "Find")));
    var F = X.found;
    if (F && F.busy) box.appendChild(el("div", {cls: "empty", text: "Searching…"}));
    else if (F && F.error) box.appendChild(el("div", {cls: "banner warn", text: F.error}));
    else if (F && F.leads && F.leads.length !== 1) box.appendChild(table("jr-found", [{k: "lead_id", label: "Lead id", t: "text", cls: "name", render: function(r){ return el("button", {cls: "btn ghost", type: "button", onclick: function(){ openLead(r.lead_id); }}, r.lead_id); }},
      {k: "created_on", label: "Created", t: "text"}, {k: "lead_name", label: "Name", t: "text"}, {k: "brand", label: "Brand", t: "text"}, {k: "campaign", label: "Campaign", t: "text"}, {k: "status", label: "Status", t: "text"}], F.leads, {empty: "No lead matches."}));
    var J = X.lead;
    if (J && J.busy) box.appendChild(el("div", {cls: "empty", text: "Loading the journey…"}));
    else if (J && J.error) box.appendChild(el("div", {cls: "banner warn", text: J.error}));
    else if (J && J.lead){
      var L = J.lead;
      box.appendChild(el("div", {cls: "kpis"}, kpi("Lead", L.id, L.created + " " + tzLabel()), kpi("Brand", L.brand || "N/A", L.campaign || L.source || ""), kpi("Status", L.status || "N/A", L.qualified ? "Qualified" : "Not qualified"),
        kpi("Sale", L.sale === null ? "N/A" : L.sale ? "Yes" : "No", L.sale === null ? "no Sale statuses ticked" : ""), kpi("First call", isNum(L.tatMin) ? fDur(L.tatMin) : "N/A", L.owner || "")));
      box.appendChild(el("ol", {cls: "journey jr-touches", id: "jr-touches", style: "list-style:none;margin:0;padding:0;display:grid;gap:0;border-left:2px solid var(--line)"}, J.touches.map(function(t, i){
        var isCall = t.kind === "call" || t.from === "Call" || !!t.callId;
        var durVal = isNum(t.durationSec) ? t.durationSec : (isNum(t.duration_sec) ? t.duration_sec : null);
        var durTxt = durVal !== null ? fmtCallSec(durVal) : "";
        var metaParts = [
          isCall && t.direction ? t.direction : "",
          durTxt ? "duration " + durTxt : "",
          t.disposition ? "disposition " + t.disposition : "",
          t.adset, t.ad,
          t.source && "source " + t.source,
          t.medium && "medium " + t.medium,
          t.page
        ].filter(Boolean);
        return el("li", {style: "padding:10px 14px;position:relative;border-bottom:1px solid var(--line)"},
          el("div", {cls: "eyebrow", text: (i + 1) + " · " + (t.at ? t.at.replace("T", " ").slice(0, 16) + " UTC" : "") + (t.from ? " · " + t.from : "")}),
          el("div", {style: "font-weight:600;display:flex;align-items:center;gap:6px;flex-wrap:wrap"},
            el("span", {text: (t.channel || (isCall ? "Phone call" : "")) + (t.campaign ? " · " + t.campaign : "")}),
            isCall ? el("span", {cls: "pill mut", text: t.direction ? "Call · " + t.direction : "Call"}) : null),
          metaParts.length ? el("div", {cls: "small", text: metaParts.join(" · ")}) : null,
          t.recordingUrl && /^https?:\/\//i.test(String(t.recordingUrl)) ? el("div", {cls: "small"}, el("a", {href: t.recordingUrl, target: "_blank", rel: "noopener", cls: "linkbtn", text: "Recording ↗"})) : null); })));
      if (J.touches.length === 1 && J.touches[0].from === "CRM") box.appendChild(el("p", {cls: "small", text: "Only the CRM's own source is known for this lead. Website visits appear here once lp-track.js is on the site and the visitor submits a form with the same phone or email."}));
      box.appendChild(head("Sent to Meta", null));
      box.appendChild(table("jr-capi", [{k: "stage", label: "Stage", t: "text", get: function(r){ return r.stage === "won" ? "Sale" : "Qualified"; }}, {k: "event_name", label: "Event", t: "text"}, {k: "status", label: "Result", t: "text"},
        {k: "match_keys", label: "Matched with", t: "text"}, {k: "sent_at", label: "Sent at", t: "text"}, {k: "detail", label: "Detail", t: "text", cls: "remarks"}], J.sentToMeta || [], {empty: "Nothing sent to Meta for this lead."}));
    }
    return box;
  }
  function openLead(id){ X.lead = {busy: true}; render(); api("journey", {id: id}).then(function(d){ X.lead = d; }).catch(function(e){ X.lead = {error: e.message}; }).then(render); }

  /* ================= Report builder (works on the loaded data, like every other page) ================= */
  var DIMS = [["brand", "Brand", "ad"], ["campaign", "Campaign", "ad"], ["adset", "Ad set", "ad"], ["ad", "Ad", "ad"], ["owner", "Lead owner", "lead"], ["manager", "Leader (manager)", "lead"],
    ["status", "CRM status", "lead"], ["source", "Lead source", "lead"], ["day", "Day", "lead"], ["week", "Week", "lead"], ["month", "Month", "lead"]];
  var METS = [["spend", "Amount spent", "inr", "ad"], ["ui", "Leads in UI", "int", "ad"], ["crm", "Leads in CRM", "int"], ["ql", "Qualified leads", "int"], ["qlRate", "QL rate", "pct"],
    ["cpl", "CPL", "inr", "ad"], ["cpql", "CPQL", "inr", "ad"], ["wonN", "Sales", "int"], ["saleRate", "Sale rate", "pct"], ["cps", "Cost per sale", "inr", "ad"],
    ["estRev", "Est. revenue", "inr", "ad"], ["estRoas", "Est. ROAS", "text", "ad"], ["imp", "Impressions", "int", "ad"], ["clk", "Clicks", "int", "ad"], ["ctr", "CTR", "pct", "ad"],
    ["cpc", "CPC", "inr2", "ad"], ["tat", "Avg TAT (overall)", "min"], ["sla", "SLA %", "pct"], ["pend", "Not Contacted", "int"]];
  function bState(){ if (!state.builder) state.builder = {dims: ["brand"], mets: ["spend", "crm", "ql", "cpql", "wonN", "cps"], name: ""}; return state.builder; }
  function weekKey(day){ var w = ymd(day).w; return isoDay(day - ((w + 6) % 7)); }
  function builderRows(B){
    var R = state.R, adLevel = B.dims.every(function(d){ return DIMS.filter(function(x){ return x[0] === d; })[0][2] === "ad"; });
    var groups = {}, order = [];
    var keyOf = function(r){ return B.dims.map(function(d){ return d === "day" ? isoDay(dayOf(r.created)) : d === "week" ? weekKey(dayOf(r.created)) : d === "month" ? isoDay(dayOf(r.created)).slice(0, 7) : (r[d] || "—"); }); };
    if (adLevel){
      R.allAds.forEach(function(a){ if (!a.shown || !brandOK(a.brand)) return; var k = keyOf(a), ks = k.join("|~|"); if (!groups[ks]){ groups[ks] = {k: k, rows: []}; order.push(ks); } groups[ks].rows.push(a); });
      return {adLevel: true, rows: order.map(function(ks){ var g = groups[ks], o = sumRows(g.rows); B.dims.forEach(function(d, i){ o[d] = g.k[i]; }); return o; })};
    }
    (R.leadRows || []).forEach(function(L){ if (!brandOK(L.brand) || !isNum(L.created)) return; var k = keyOf(L), ks = k.join("|~|");
      var g = groups[ks] || (groups[ks] = (order.push(ks), {k: k, o: newAcc({spend: null, ui: null, imp: null, clk: null})}));
      addLead(g.o, {isQL: !!L.ql, isWon: !!L.won, brand: L.brand, tat: L.tat, wh: L.wh, sla: L.sla, created: L.created}); });
    return {adLevel: false, rows: order.map(function(ks){ var g = groups[ks], o = derive(g.o); B.dims.forEach(function(d, i){ o[d] = g.k[i]; }); return o; })};
  }
  function viewBuilder(){
    if (typeof planAllows === "function" && !planAllows("builder")) return planLock("The report builder", "Growth");
    var B = bState(), S = state.settings, saved = S.customReports || [];
    var toggle = function(arr, k){ var i = arr.indexOf(k); if (i >= 0) arr.splice(i, 1); else arr.push(k); render(); };
    var box = el("section", {cls: "panel"}, head("Build your own report", "Pick how to group the data and which numbers to show. Uses the data and dates loaded at the top, with the dashboard's own definitions. Grouping by owner, status, source or date shows CRM numbers only (spend isn't known per lead)."));
    box.appendChild(el("div", {cls: "group"}, el("h3", {text: "Group by (in order)"}), el("div", {cls: "chips", style: "flex-wrap:wrap"}, DIMS.map(function(d){
      var on = B.dims.indexOf(d[0]); return el("button", {cls: "chip", "aria-pressed": on >= 0 ? "true" : "false", type: "button", onclick: function(){ toggle(B.dims, d[0]); }}, (on >= 0 ? (on + 1) + ". " : "") + d[1]); }))),
      el("div", {cls: "group"}, el("h3", {text: "Numbers"}), el("div", {cls: "chips", style: "flex-wrap:wrap"}, METS.map(function(m){
      var on = B.mets.indexOf(m[0]) >= 0; return el("button", {cls: "chip", "aria-pressed": on ? "true" : "false", type: "button", onclick: function(){ toggle(B.mets, m[0]); }}, m[1]); }))));
    if (!state.R){ box.appendChild(el("div", {cls: "empty", text: "Load data first."})); return box; }
    if (!B.dims.length){ box.appendChild(el("div", {cls: "empty", text: "Pick at least one way to group."})); return box; }
    var res = builderRows(B);
    var cols = B.dims.map(function(d){ return {k: d, label: DIMS.filter(function(x){ return x[0] === d; })[0][1], t: "text", cls: "name"}; })
      .concat(B.mets.map(function(k){ var m = METS.filter(function(x){ return x[0] === k; })[0];
        return {k: k, label: m[1], t: m[2], get: k === "estRoas" ? function(r){ return xRoas(r.estRoas); } : (!res.adLevel && m[3] === "ad") ? function(){ return null; } : undefined}; }));
    var total = res.adLevel ? sumRows(state.R.allAds.filter(function(a){ return a.shown && brandOK(a.brand); })) : null;
    if (total) B.dims.forEach(function(d, i){ total[d] = i === 0 ? "TOTAL" : ""; });
    box.appendChild(table("builder", cols, res.rows, {total: total, empty: "No data for this grouping."}));
    if (!res.adLevel && B.mets.some(function(k){ return (METS.filter(function(x){ return x[0] === k; })[0] || [])[3] === "ad"; }))
      box.appendChild(el("p", {cls: "small", text: "Spend-based numbers show N/A here because this grouping is per lead. Group only by brand / campaign / ad set / ad to see them."}));
    var name = el("input", {type: "text", placeholder: "Report name", value: B.name || "", "aria-label": "Report name"});
    box.appendChild(el("div", {style: "display:flex;gap:8px;flex-wrap:wrap;align-items:center"},
      el("button", {cls: "btn ghost", type: "button", onclick: function(){ csv(cols, res.rows, (name.value || "lead-report")); }}, "Download CSV"), name,
      el("button", {cls: "btn ghost", type: "button", onclick: function(){ var n = name.value.trim(); if (!n){ toast("Name the report first"); return; }
        var L = (S.customReports || []).filter(function(r){ return r.name !== n; }); L.push({name: n, dims: B.dims.slice(), mets: B.mets.slice()}); S.customReports = L; B.name = n; provSave(); toast("Saved “" + n + "”" + (canEdit() ? " for the team" : " in this browser")); render(); }}, "Save report")));
    if (saved.length) box.appendChild(el("div", {cls: "group"}, el("h3", {text: "Saved reports"}), el("div", {cls: "chips", style: "flex-wrap:wrap"}, saved.map(function(r){
      return el("span", {style: "display:inline-flex;gap:4px"}, el("button", {cls: "chip", type: "button", onclick: function(){ state.builder = {dims: r.dims.slice(), mets: r.mets.slice(), name: r.name}; render(); }}, r.name),
        el("button", {cls: "icon-mini", type: "button", "aria-label": "Delete " + r.name, onclick: function(){ if (!confirm("Delete the saved report “" + r.name + "”?")) return; S.customReports = saved.filter(function(x){ return x !== r; }); provSave(); render(); }}, "✕")); }))));
    return box;
  }
  function csv(cols, rows, name){
    var esc = function(v){ var s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var lines = [cols.map(function(c){ return esc(c.label); }).join(",")].concat(rows.map(function(r){ return cols.map(function(c){ var v = c.get ? c.get(r) : r[c.k]; return esc(isNum(v) ? Math.round(v * 100) / 100 : v); }).join(","); }));
    var a = el("a", {href: URL.createObjectURL(new Blob(["﻿" + lines.join("\n")], {type: "text/csv"})), download: name.replace(/[^\w\- ]+/g, "") + ".csv"}); document.body.appendChild(a); a.click(); a.remove();
  }

  /* ================= Ask Qlarity: a floating assistant on every page ================= */
  var AI_LABEL = {anthropic: "Anthropic Claude", openai: "OpenAI", gemini: "Google Gemini", compatible: "OpenAI-compatible"};
  /* on / off and which provider · model answers (every member may see this; keys and addresses stay with the owner) */
  function aiStatus(force){
    var k = sb.org ? sb.org.id : ""; if (!force && X.aiFor === k) return X.ai; X.aiFor = k; X.ai = null;
    sb.client.rpc("ai_status").then(function(r){ if (X.aiFor !== k) return; X.ai = r.error ? {err: r.error.message} : ((r.data || [])[0] || {enabled: false}); render(); });
    return null;
  }
  var NS = "http://www.w3.org/2000/svg";
  var ICONS = {spark: ["M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z", "M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"],
    close: ["M6 6l12 12", "M18 6L6 18"], expand: ["M15 3h6v6", "M9 21H3v-6", "M21 3l-7 7", "M3 21l7-7"], shrink: ["M4 14h6v6", "M20 10h-6V4", "M14 10l7-7", "M3 21l7-7"],
    edit: ["M12 20h9", "M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"], send: ["M12 19V5", "M5 12l7-7 7 7"], arrow: ["M5 12h14", "M13 6l6 6-6 6"]};
  function ico(k){ var s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor");
    s.setAttribute("stroke-width", "2"); s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true");
    ICONS[k].forEach(function(d){ var p = document.createElementNS(NS, "path"); p.setAttribute("d", d); s.appendChild(p); }); return s; }

  /* answers: paragraphs, lists, headings, tables, **bold** and `code`, built as DOM (never HTML from the model) */
  function mdInline(s, parent){
    var re = /(\*\*[^*]+\*\*|`[^`]+`)/g, last = 0, m;
    while ((m = re.exec(s))){ if (m.index > last) parent.appendChild(document.createTextNode(s.slice(last, m.index)));
      parent.appendChild(m[0].charAt(0) === "`" ? el("code", {text: m[0].slice(1, -1)}) : el("strong", {text: m[0].slice(2, -2)})); last = re.lastIndex; }
    if (last < s.length) parent.appendChild(document.createTextNode(s.slice(last)));
    return parent;
  }
  function md(text){
    var box = el("div", {cls: "aiw-bot"}), lines = String(text || "").replace(/\r/g, "").split("\n"), i = 0, isRow = function(x){ return /^\|.*\|$/.test(x.trim()); };
    var isItem = function(x, ord){ return ord ? /^\s*\d+[.)]\s+/.test(x) : /^\s*[-*•]\s+/.test(x); };
    while (i < lines.length){
      var t = lines[i].trim();
      if (!t){ i++; continue; }
      if (isRow(t)){ var rows = []; while (i < lines.length && isRow(lines[i])){ rows.push(lines[i].trim()); i++; }
        var tb = el("table"); rows.filter(function(r){ return !/^\|[\s:|-]+\|$/.test(r); }).forEach(function(r, k){ var tr = el("tr");
          r.slice(1, -1).split("|").forEach(function(c){ tr.appendChild(mdInline(c.trim(), el(k === 0 ? "th" : "td"))); }); tb.appendChild(tr); });
        box.appendChild(el("div", {cls: "aiw-tbl"}, tb)); continue; }
      var h = /^#{1,6}\s+(.*)$/.exec(t); if (h){ box.appendChild(mdInline(h[1], el("h4"))); i++; continue; }
      if (isItem(t, false) || isItem(t, true)){ var ord = isItem(t, true), list = el(ord ? "ol" : "ul");
        while (i < lines.length && isItem(lines[i], ord)){ list.appendChild(mdInline(lines[i].replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ""), el("li"))); i++; }
        box.appendChild(list); continue; }
      var p = el("p"), n = 0;
      while (i < lines.length && lines[i].trim() && !isRow(lines[i]) && !/^#{1,6}\s/.test(lines[i].trim()) && !isItem(lines[i], false) && !isItem(lines[i], true)){
        if (n++) p.appendChild(el("br")); mdInline(lines[i].trim(), p); i++; }
      box.appendChild(p);
    }
    return box;
  }

  var AIW = {root: null, open: false, wide: false, useCtx: true, draft: "", org: "", sig: "", fab: null};
  var AIW_SUG = {
    overview: ["How did we do in this period compared with the one before?", "Which brand has the best cost per qualified lead?", "Where is spend not turning into qualified leads?"],
    campaigns: ["Which campaigns spent the most with no qualified leads?", "Which campaigns deserve more budget, and why?", "Which campaigns' cost per lead got worse?"],
    trends: ["How did cost per lead move week by week?", "Which week had the best qualified-lead rate?", "Is spend growing faster than leads?"],
    attribution: ["Which channels bring the most qualified leads?", "How many leads came from ChatGPT or other AI search?", "Which campaigns get the most credit for sales?"],
    reports: ["Summarise this period for leadership in five points.", "Which brands are on track against their targets?", "What changed most since the last period?"]};
  AIW_SUG.adsets = AIW_SUG.ads = AIW_SUG.campaigns;
  function aiwKey(){ return "lp-aiw:" + (sb.org ? sb.org.id : ""); }
  function aiwSave(){ try { sessionStorage.setItem(aiwKey(), JSON.stringify({chat: X.chat.slice(-30), open: AIW.open, wide: AIW.wide, useCtx: AIW.useCtx})); } catch (e) {} }
  function aiwLoadOrg(){
    var id = sb.org ? sb.org.id : ""; if (AIW.org === id) return; AIW.org = id; X.chat = []; AIW.open = false; AIW.wide = false; AIW.useCtx = true; AIW.draft = "";
    try { var s = JSON.parse(sessionStorage.getItem(aiwKey()) || "null"); if (s){ X.chat = s.chat || []; AIW.open = !!s.open; AIW.wide = !!s.wide; AIW.useCtx = s.useCtx !== false; } } catch (e) {}
  }
  /* what the person is looking at: page, dates and brand (the AI uses them when the question names none) */
  function aiwCtx(){
    var page = (PAGE_INFO[state.tab] || PAGE_INFO.overview)[0], r = state.R ? rangeOf(state.range) : null, av = state.R && state.R.avail;
    if (!r && av && av.min !== null && av.min !== undefined) r = {from: av.min, to: av.max};
    var brand = state.brand && state.brand !== "All" ? state.brand : "";
    return {page: page, from: r ? isoDay(r.from) : null, to: r ? isoDay(r.to) : null, brand: brand, label: r ? spanText(r) : "", tab: state.tab};
  }
  function aiwOn(){ return !!(sb.cfg && sb.status === "ready" && sb.org && sb.client); }
  function aiwSend(text){
    var q = String(text || AIW.draft || "").trim(); if (!q || X.asking) return;
    var hist = X.chat.filter(function(m){ return !m.error; }).map(function(m){ return {role: m.role, content: m.text}; }), c = AIW.useCtx ? aiwCtx() : null;
    X.chat.push({role: "user", text: q}); AIW.draft = ""; X.asking = true; aiwSave(); aiwDraw(true);
    api("ask", {}, {question: q, history: hist, context: c ? {page: c.page, from: c.from, to: c.to, brand: c.brand} : null})
      .then(function(d){ X.chat.push({role: "assistant", text: d.answer, tools: d.tools || [], by: d.by || null, truncated: !!d.truncated}); })
      .catch(function(e){ X.chat.push({role: "assistant", text: e.message || String(e), error: true}); })
      .then(function(){ X.asking = false; aiwSave(); aiwDraw(true); });
  }
  function aiwToggle(open){ AIW.open = open; aiwSave(); aiwDraw(true);
    setTimeout(function(){ var t = open ? AIW.root.querySelector("textarea") : AIW.root.querySelector(".aiw-fab"); if (t) t.focus(); }, 30); }
  function aiwDraw(force){
    if (!AIW.root){ AIW.root = el("div", {id: "aiw"}); document.body.appendChild(AIW.root); }
    var on = aiwOn(); if (on) aiwLoadOrg();
    var st = on ? aiStatus() : null, ctx = on ? aiwCtx() : null;
    var sig = JSON.stringify([on, AIW.open, AIW.wide, AIW.useCtx, AIW.org, X.chat.length, !!X.asking, st, ctx && [ctx.page, ctx.label, ctx.brand], sb.role, sb.org && sb.org.is_owner]);
    if (!force && sig === AIW.sig) return; AIW.sig = sig;
    var R = AIW.root; R.textContent = "";
    if (!on) return;
    if (!AIW.open){
      R.appendChild(el("button", {cls: "aiw-fab", type: "button", "aria-label": "Ask Qlarity (Ctrl+K)", title: "Ask Qlarity · Ctrl+K", onclick: function(){ aiwToggle(true); }},
        ico("spark"), el("span", {text: "Ask Qlarity"}), el("kbd", {text: /Mac|iPhone|iPad/.test(navigator.platform || "") ? "⌘K" : "Ctrl K"})));
      return;
    }
    var ready = st && !st.err && st.enabled && st.model, owner = sbIsOwner();
    var sub = st === null ? "Connecting…" : st.err ? "Couldn't check the AI settings" : ready ? (AI_LABEL[st.provider] || st.provider) + " · " + st.model : "Not set up yet";
    var panel = el("section", {cls: "aiw-panel" + (AIW.wide ? " wide" : ""), role: "dialog", "aria-label": "Ask Qlarity", "aria-modal": "false"});
    panel.appendChild(el("div", {cls: "aiw-head"}, el("div", {cls: "aiw-badge"}, ico("spark")),
      el("div", {cls: "aiw-title"}, el("b", {text: "Ask Qlarity"}), el("span", null, el("i", {cls: ready ? "" : "off"}), sub)),
      X.chat.length ? el("button", {cls: "aiw-ib", type: "button", title: "New conversation", "aria-label": "New conversation", onclick: function(){ if (X.asking) return; X.chat = []; aiwSave(); aiwDraw(true); }}, ico("edit")) : null,
      el("button", {cls: "aiw-ib aiw-wide", type: "button", title: AIW.wide ? "Smaller" : "Larger", "aria-label": AIW.wide ? "Make the panel smaller" : "Make the panel larger", onclick: function(){ AIW.wide = !AIW.wide; aiwSave(); aiwDraw(true); }}, ico(AIW.wide ? "shrink" : "expand")),
      el("button", {cls: "aiw-ib", type: "button", title: "Close (Esc)", "aria-label": "Close Ask Qlarity", onclick: function(){ aiwToggle(false); }}, ico("close"))));
    if (ready) panel.appendChild(el("div", {cls: "aiw-ctx"},
      el("span", null, AIW.useCtx ? "Using " : "Not using ", el("b", {text: ctx.page}), ctx.label ? " · " + ctx.label : "", " · " + (ctx.brand || "all brands")),
      el("button", {cls: "aiw-sw", type: "button", role: "switch", "aria-checked": AIW.useCtx ? "true" : "false", title: "Use this page's dates and brand when a question doesn't name them",
        "aria-label": "Use this page's dates and brand", onclick: function(){ AIW.useCtx = !AIW.useCtx; aiwSave(); aiwDraw(true); }})));
    var body = el("div", {cls: "aiw-body", "aria-live": "polite"});
    if (!ready){
      body.appendChild(el("div", {cls: "aiw-setup"}, el("div", {cls: "aiw-badge"}, ico("spark")),
        el("h3", {text: st === null ? "Connecting…" : st.err ? "Ask Qlarity couldn't load" : "Ask Qlarity isn't set up yet"}),
        el("p", {text: st && st.err ? st.err : owner ? "Choose a provider and model, and add its API key. It takes a minute." : "Your workspace owner can switch it on in Settings › AI."}),
        owner && st && !st.err ? el("button", {cls: "btn", type: "button", onclick: function(){ aiwToggle(false); state.tab = "settings"; state.setTab = "ai"; render(); }}, "Open Settings › AI") : null));
    } else if (!X.chat.length){
      var first = String((sb.user && sb.user.user_metadata && sb.user.user_metadata.full_name) || "").trim().split(/\s+/)[0];   /* a name they set, never the email */
      var sugs = (AIW_SUG[ctx.tab] || AIW_SUG.overview).slice();
      if (ctx.brand) sugs.unshift("How is " + ctx.brand + " doing in this period?");
      body.appendChild(el("div", {cls: "aiw-hello"}, el("h3", null, "Hi" + (first ? " " + first : "") + ", ", el("em", {text: "what should we look at?"})),
        el("p", {text: "Ask about spend, leads, qualified leads, sales and campaigns. Answers come from this workspace's own numbers, with the dashboard's definitions."}),
        el("div", {cls: "aiw-sugs"}, sugs.slice(0, 4).map(function(s){ return el("button", {cls: "aiw-sug", type: "button", onclick: function(){ aiwSend(s); }}, ico("arrow"), el("span", {text: s})); }))));
    }
    X.chat.forEach(function(m){
      if (m.role === "user"){ body.appendChild(el("div", {cls: "aiw-msg me"}, el("div", {cls: "aiw-me", text: m.text}))); return; }
      var tags = (m.tools || []).map(function(t){ return el("span", {cls: "aiw-tag", text: t.tool.replace(/_/g, " ") + (t.input && t.input.from ? " · " + t.input.from + " → " + t.input.to : "") + (t.input && t.input.brand ? " · " + t.input.brand : "")}); });
      var copy = el("button", {cls: "aiw-act", type: "button", onclick: function(){ try { navigator.clipboard.writeText(m.text); copy.textContent = "Copied"; setTimeout(function(){ copy.textContent = "Copy"; }, 1500); } catch (e) {} }}, "Copy");
      body.appendChild(el("div", {cls: "aiw-msg"}, el("div", {cls: "aiw-av"}, ico("spark")),
        el("div", {style: "flex:1;min-width:0"}, m.error ? el("div", {cls: "aiw-err", role: "alert", text: m.text}) : md(m.text),
          m.truncated ? el("div", {cls: "aiw-tag", text: "The answer was cut short. Ask for less at once."}) : null,
          m.error ? null : el("div", {cls: "aiw-meta"}, tags.length ? el("span", {cls: "aiw-lbl", text: "Looked up"}) : null, tags, copy,
            m.by ? el("span", {cls: "aiw-lbl", text: "· " + m.by.model}) : null))));
    });
    if (X.asking) body.appendChild(el("div", {cls: "aiw-msg"}, el("div", {cls: "aiw-av"}, ico("spark")),
      el("div", {cls: "aiw-typing"}, el("span", {cls: "aiw-dots"}, el("i"), el("i"), el("i")), el("span", {text: "Reading your numbers…"}))));
    panel.appendChild(body);
    if (ready){
      var ta = el("textarea", {rows: 1, placeholder: "Ask about spend, leads, QL, campaigns…", "aria-label": "Your question", spellcheck: "true"});
      ta.value = AIW.draft;
      var go = el("button", {cls: "aiw-send", type: "button", "aria-label": "Send", disabled: X.asking || !AIW.draft.trim() ? true : null, onclick: function(){ aiwSend(); }}, ico("send"));
      var fit = function(){ if (!ta.scrollHeight) return; ta.style.height = "auto"; ta.style.height = Math.min(160, ta.scrollHeight) + "px"; ta.style.overflowY = ta.scrollHeight > 160 ? "auto" : "hidden"; };
      ta.addEventListener("input", function(){ AIW.draft = ta.value; go.disabled = X.asking || !ta.value.trim(); fit(); });
      ta.addEventListener("keydown", function(e){ if (e.key === "Enter" && !e.shiftKey && !e.isComposing){ e.preventDefault(); aiwSend(); } });
      panel.appendChild(el("div", {cls: "aiw-foot"}, el("div", {cls: "aiw-box"}, ta, go),
        el("div", {cls: "aiw-note", text: "Enter to send · Shift+Enter for a new line"})));
      setTimeout(fit, 0);
    }
    R.appendChild(panel);
    setTimeout(function(){ body.scrollTop = body.scrollHeight; }, 0);
  }
  document.addEventListener("keydown", function(e){
    if ((e.ctrlKey || e.metaKey) && !e.altKey && String(e.key).toLowerCase() === "k" && aiwOn()){ e.preventDefault(); aiwToggle(!AIW.open); return; }
    if (e.key === "Escape" && AIW.open && AIW.root && AIW.root.contains(document.activeElement)) aiwToggle(false);
  });
  /* the assistant follows every page change, sign-in and workspace switch */
  var baseRender = render;
  render = function(){ var r = baseRender.apply(this, arguments); try { aiwDraw(false); } catch (e) { if (window.console) console.warn("Ask Qlarity:", e); } return r; };

  /* ================= Sync & tracking (Conversions API log, Google OCI, signal health, audiences, website tracking) ================= */
  function viewSync(){
    if (!ready()) return needDb();
    var box = el("section", {cls: "panel"});
    var C = load("capi-status", {days: 7});
    box.appendChild(head("Sent to Meta (Conversions API)", "Qualified leads and sales from your CRM sent back to Meta, so its delivery looks for people like your real buyers. Last 7 days."));
    if (!C) box.appendChild(waiting("capi-status", {days: 7}, "the Conversions API log"));
    else {
      var cf = C.config;
      box.appendChild(el("div", {cls: "kpis"}, kpi("Status", cf.enabled ? "On" : "Off", cf.enabled ? "every 30 minutes" : "Settings › Attribution & sync"), kpi("Token", C.tokenSet ? "Set" : "Missing", "Settings › Workspace › Tokens"),
        kpi("Sent", fInt(C.events.filter(function(e){ return e.status === "sent"; }).length), cf.testCode ? "TEST mode (" + cf.testCode + ")" : "events"),
        kpi("Failed", fInt(C.events.filter(function(e){ return e.status === "failed"; }).length), "retried up to 3 times", C.events.some(function(e){ return e.status === "failed"; }) ? "bad" : ""),
        kpi("Skipped", fInt(C.events.filter(function(e){ return e.status === "skipped"; }).length), "no dataset or no match key")));
      if (canEdit()) box.appendChild(el("div", null, el("button", {cls: "btn ghost", type: "button", id: "capi-run", onclick: function(){ var b = document.getElementById("capi-run"); b.disabled = true; b.textContent = "Sending…";
        api("capi-run", {}, {}).then(function(d){ toast(d.skipped || ("Sent " + (d.sent || 0) + ", failed " + (d.failed || 0) + ", skipped " + (d.skipped || 0))); load("capi-status", {days: 7}, true); }).catch(function(e){ toast(e.message); render(); }); }}, "Send now")));
      box.appendChild(table("capi-sum", [{k: "brand", label: "Brand", t: "text", cls: "name"}, {k: "stage", label: "Stage", t: "text", get: function(r){ return r.stage === "won" ? "Sale" : "Qualified"; }},
        {k: "sent", label: "Sent", t: "int"}, {k: "failed", label: "Failed", t: "int"}, {k: "skipped", label: "Skipped", t: "int"}], C.summary, {empty: "Nothing sent in the last 7 days."}));
      box.appendChild(table("capi-ev", [{k: "created_at", label: "When", t: "text", get: function(r){ return (r.sent_at || r.created_at || "").replace("T", " ").slice(0, 16); }}, {k: "lead_id", label: "Lead", t: "text"},
        {k: "brand", label: "Brand", t: "text"}, {k: "event_name", label: "Event", t: "text"}, {k: "status", label: "Result", t: "text", render: function(r){ return el("span", {cls: "pill " + (r.status === "sent" ? "good" : r.status === "failed" ? "bad" : "mut"), text: r.status}); }},
        {k: "match_keys", label: "Matched with", t: "text"}, {k: "detail", label: "Detail", t: "text", cls: "remarks"}], C.events, {empty: "No events yet."}));
    }

    var G = loadProv("google", "offline-status", {days: 7});
    box.appendChild(head("Sent to Google Ads (Offline Conversions)", "Qualified leads, calls and sales with a Google click id (GCLID) sent back to Google Ads, with optional value restatement on Won deals. Last 7 days."));
    if (!G) box.appendChild(waitingProv("google", "offline-status", {days: 7}, "the Google Ads offline conversions log"));
    else {
      var gf = G.config || {}, gev = G.events || [], gsum = G.summary || [];
      var gSent = gev.filter(function(e){ return e.status === "sent"; }).length;
      var gFail = gev.filter(function(e){ return e.status === "failed"; }).length;
      var gSkip = gev.filter(function(e){ return e.status === "skipped"; }).length;
      var gRest = gev.filter(function(e){ return e.adjustment_status === "restated" || e.adjustment_status === "sent"; }).length;
      box.appendChild(el("div", {cls: "kpis"},
        kpi("Status", gf.enabled ? "On" : "Off", gf.enabled ? "runs with Google Ads sync" : "Settings › Attribution & sync"),
        kpi("Token", G.tokenSet || G.configured ? "Set" : "Missing", "Settings › Workspace › Tokens"),
        kpi("Sent", fInt(gSent), gf.useRestatement && gRest ? fInt(gRest) + " restated" : "events"),
        kpi("Failed", fInt(gFail), "retried up to 3 times", gFail ? "bad" : ""),
        kpi("Skipped", fInt(gSkip), "no account/action or no GCLID")));
      if (canEdit()) box.appendChild(el("div", null, el("button", {cls: "btn ghost", type: "button", id: "gads-oci-run", onclick: function(){
        var b = document.getElementById("gads-oci-run"); b.disabled = true; b.textContent = "Sending…";
        provApi("google", "offline-conversions", {force: "1"}).then(function(d){
          toast(d.skipped || d.note || (d.error ? "Error: " + d.error : ("Sent " + (d.sent || 0) + (d.restated ? ", restated " + d.restated : "") + (d.failed ? ", failed " + d.failed : ""))));
          loadProv("google", "offline-status", {days: 7}, true);
          render();
        }).catch(function(e){ toast(e.message); render(); });
      }}, "Send now")));
      box.appendChild(table("gads-sum", [
        {k: "brand", label: "Brand", t: "text", cls: "name"},
        {k: "stage", label: "Stage", t: "text", get: function(r){ return r.stage === "won" ? "Sale" : r.stage === "call" ? "Call" : "Qualified"; }},
        {k: "sent", label: "Sent", t: "int"},
        {k: "failed", label: "Failed", t: "int"},
        {k: "skipped", label: "Skipped", t: "int"},
        {k: "restated", label: "Restated", t: "int", get: function(r){ return isNum(r.restated) ? r.restated : 0; }}
      ], gsum, {empty: "Nothing sent in the last 7 days."}));
      box.appendChild(table("gads-ev", [
        {k: "created_at", label: "When", t: "text", get: function(r){ return (r.sent_at || r.created_at || "").replace("T", " ").slice(0, 16); }},
        {k: "lead_id", label: "Lead", t: "text"},
        {k: "brand", label: "Brand", t: "text"},
        {k: "event_name", label: "Event", t: "text", get: function(r){ return r.event_name || (r.stage === "won" ? "Sale" : r.stage === "call" ? "Call" : "Qualified"); }},
        {k: "status", label: "Result", t: "text", render: function(r){ return el("span", {cls: "pill " + (r.status === "sent" ? "good" : r.status === "failed" ? "bad" : "mut"), text: r.status}); }},
        {k: "gclid", label: "GCLID", t: "text", get: function(r){ return r.gclid ? (r.gclid.length > 16 ? r.gclid.slice(0, 14) + "…" : r.gclid) : ""; }},
        {k: "adjustment_status", label: "Restatement", t: "text", get: function(r){ return r.adjustment_status ? r.adjustment_status + (isNum(r.adjusted_value) ? " (" + fINR(r.adjusted_value) + ")" : "") : ""; }},
        {k: "detail", label: "Detail", t: "text", cls: "remarks"}
      ], gev, {empty: "No events yet."}));
    }

    var SH = load("signal-health", {days: 30});
    box.appendChild(head("Signal health & rollout readiness", "Match-key coverage and 30-day conversion volume per brand. Platforms generally need 25–30 qualified leads or sales per month before switching primary campaign optimization from raw Leads to QL/Sale."));
    if (!SH) box.appendChild(waiting("signal-health", {days: 30}, "signal health"));
    else {
      var sigPct = function(pct, count, total){
        if (!total || !isNum(total)) return "N/A";
        if (isNum(pct)) return (pct > 1 ? pct.toFixed(1) + "%" : fPct(pct));
        if (isNum(count)) return fPct(count / total);
        return "N/A";
      };
      var sigSub = function(count, total){ return isNum(count) && isNum(total) ? fInt(count) + " of " + fInt(total) + " leads" : ""; };
      box.appendChild(el("div", {cls: "kpis"},
        kpi("% GCLID", sigPct(SH.gclidPct, SH.withGclid, SH.totalLeads), sigSub(SH.withGclid, SH.totalLeads)),
        kpi("% FBC / Lead ID", sigPct(SH.fbPct, SH.withFb, SH.totalLeads), sigSub(SH.withFb, SH.totalLeads)),
        kpi("% Phone", sigPct(SH.phonePct, SH.withPhone, SH.totalLeads), sigSub(SH.withPhone, SH.totalLeads)),
        kpi("% Email", sigPct(SH.emailPct, SH.withEmail, SH.totalLeads), sigSub(SH.withEmail, SH.totalLeads)),
        isNum(SH.callsLogged) ? kpi("Calls logged", fInt(SH.callsLogged), isNum(SH.callsMatched) ? fInt(SH.callsMatched) + " matched to click/visitor" : "last 30 days") : null,
        isNum(SH.slaPending) ? kpi("Untouched today", fInt(SH.slaPending), "without first call", SH.slaPending > 0 ? "warn" : "good") : null));
      box.appendChild(el("div", {cls: "banner warn", style: "margin:8px 0 12px"},
        el("div", null,
          el("b", {text: "24-hour reporting lag advisory: "}),
          el("span", {text: SH.lagNote || "Allow at least 24 hours for Meta and Google Ads offline conversion reporting and match rates to settle before evaluating performance or switching optimization goals."}))));
      var brandRows = (SH.brands || []).map(function(b){
        var ql = isNum(b.ql) ? b.ql : 0, won = isNum(b.won) ? b.won : 0, best = Math.max(ql, won);
        var readyFlag = typeof b.readyForPrimary === "boolean" ? b.readyForPrimary : best >= 25;
        return Object.assign({}, b, {readyForPrimary: readyFlag});
      });
      box.appendChild(table("sig-brands", [
        {k: "brand", label: "Brand", t: "text", cls: "name"},
        {k: "leads", label: "30d Leads", t: "int"},
        {k: "ql", label: "30d QL", t: "int"},
        {k: "won", label: "30d Sales", t: "int"},
        {k: "readyForPrimary", label: "Rollout readiness (25–30/mo)", t: "text", render: function(r){
          var best = Math.max(r.ql || 0, r.won || 0);
          var cls = r.readyForPrimary ? "good" : best >= 15 ? "warn" : "mut";
          var txt = r.readyForPrimary ? "Ready for QL/Sale optimization" : best >= 15 ? "Approaching (" + best + "/25)" : "Keep raw Leads (< 25/mo)";
          return el("span", {cls: "pill " + cls, text: txt});
        }}
      ], brandRows, {empty: "No brands with CRM leads in the last 30 days."}));
    }
    var T = load("tracking-status", {days: 7});
    box.appendChild(head("Website tracking", "Visits and form fills recorded by lp-track.js on your sites (last 7 days)."));
    if (!T) box.appendChild(waiting("tracking-status", {days: 7}, "website tracking"));
    else if (!T.setup) box.appendChild(el("div", {cls: "banner warn", text: "The database isn't set up for this yet: whoever runs the site re-runs ec2/setup.sh on the database server (it applies db/*.sql; data stays). (" + (T.error || "") + ")"}));
    else {
      box.appendChild(el("div", {cls: "kpis"}, kpi("Visitors", fInt(T.visitors), "anonymous"), kpi("Events", fInt(T.events), T.lastEvent ? "last " + T.lastEvent.replace("T", " ").slice(0, 16) + " UTC" : "none yet"),
        kpi("Form fills", fInt(T.forms), fInt(T.identified) + " with phone / email"), kpi("WhatsApp clicks", fInt(T.whatsappClicks), ""), kpi("Allowed sites", fInt(T.allowedDomains.length), T.allowedDomains.join(", ") || "none — add them in Settings")));
      box.appendChild(table("trk-ch", [{k: "channel", label: "Channel", t: "text", cls: "name", render: function(r){ return el("span", null, r.channel, r.aiSearch ? el("span", {cls: "pill good", style: "margin-left:6px", text: "AI search"}) : null); }}, {k: "touches", label: "Visits with a source", t: "int"}], T.channels, {empty: "No visits recorded yet."}));
    }
    var Au = load("audiences-status", {});
    box.appendChild(head("Meta audiences", "CRM lists synced daily to Meta custom audiences (hashed phone and email only), for lookalikes and exclusions."));
    if (!Au) box.appendChild(waiting("audiences-status", {}, "audiences"));
    else {
      box.appendChild(el("div", {cls: "kpis"}, kpi("Status", Au.config.enabled ? "On" : "Off", "daily, early morning"), kpi("Token", Au.tokenSet ? "Set" : "Missing", "needs ads_management"), kpi("Audiences", fInt((Au.lists || []).length), "")));
      if (canEdit()) box.appendChild(el("div", null, el("button", {cls: "btn ghost", type: "button", id: "aud-run", onclick: function(){ var b = document.getElementById("aud-run"); b.disabled = true; b.textContent = "Syncing…";
        api("audiences-run", {}, {}).then(function(d){ toast(d.skipped || "Audience sync finished"); load("audiences-status", {}, true); }).catch(function(e){ toast(e.message); render(); }); }}, "Sync now")));
      box.appendChild(table("aud", [{k: "name", label: "Audience", t: "text", cls: "name"}, {k: "account_id", label: "Ad account", t: "text"}, {k: "members", label: "People sent", t: "int"},
        {k: "last_sync", label: "Last sync", t: "text", get: function(r){ return (r.last_sync || "").replace("T", " ").slice(0, 16); }}, {k: "last_error", label: "Last error", t: "text", cls: "remarks"}], Au.lists || [], {empty: Au.error ? "Couldn't load audiences: " + Au.error : "No audiences yet."}));
    }
    return box;
  }

  /* ================= Settings › Attribution & sync ================= */
  function setGrowth(h){
    var S = state.settings, ed = canEdit() || !sb.cfg;
    var cap = S.capi || {}, gads = S.googleConversions || {}, trk = S.tracking || {}, aud = S.audiences || {}, ai = S.ai || {}, dv = S.dealValue || {};
    var wrap = el("div", {style: "display:grid;gap:18px"});
    var inputs = {};
    var num = function(id, label, v, hint){ var i = el("input", {type: "number", id: id, min: "0", step: "1", value: isNum(Number(v)) && v !== "" && v !== undefined ? v : "", disabled: ed ? null : true}); inputs[id] = i;
      return el("div", {cls: "field"}, el("label", {"for": id, text: label}), i, hint ? el("span", {cls: "small", text: hint}) : null); };
    var txt = function(id, label, v, hint, type){ var i = el("input", {type: type || "text", id: id, value: v || "", disabled: ed ? null : true}); inputs[id] = i;
      return el("div", {cls: "field"}, el("label", {"for": id, text: label}), i, hint ? el("span", {cls: "small", text: hint}) : null); };
    var chk = function(id, label, v, hint){ var i = el("input", {type: "checkbox", id: id, checked: v ? true : null, disabled: ed ? null : true}); inputs[id] = i;
      return el("label", {cls: "toggle", "for": id}, i, el("span", null, el("span", {text: label}), hint ? el("span", {cls: "small tog-hint", text: hint}) : null)); };
    var ta = function(id, label, v, hint){ var i = el("textarea", {id: id, rows: 4, spellcheck: "false", disabled: ed ? null : true}, v || ""); inputs[id] = i;
      return el("div", {cls: "field"}, el("label", {"for": id, text: label}), i, hint ? el("span", {cls: "small", text: hint}) : null); };
    var brands = (S.brands || []).filter(function(b){ return String(b).trim(); });
    var grid = function(nodes){ return el("div", {style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px"}, nodes); };

    wrap.appendChild(h.card("Sales and deal values", "Sales = statuses ticked as “Counts as a sale” on the QL statuses page (" + ((S.wonStatuses || []).length ? (S.wonStatuses || []).join(", ") : "none ticked yet") + "). " +
      "Most CRMs don't send deal amounts here, so estimated revenue = sales × the average deal value you enter per brand. Leave a brand empty and its revenue and ROAS show N/A.",
      grid(brands.map(function(b, i){ return num("dv-" + i, b + " · average deal value (₹)", dv[b]); }))));

    wrap.appendChild(h.card("Conversions API (send qualified leads and sales to Meta)", "Every 30 minutes, leads that became qualified or a sale are sent to Meta's dataset for the brand, matched by Facebook lead id, phone, email and the ad click id. Each lead and stage is sent once. In Meta Events Manager › your dataset › Settings, create a Conversions API access token and paste it in Settings › Workspace › Tokens (without one, the Meta token is used).",
      chk("capi-on", "Send to Meta", cap.enabled), grid([txt("capi-since", "Send leads created from", cap.since || "", "Older leads are never sent.", "date"),
        num("capi-win", "Look back (days)", cap.windowDays || 28, "Leads older than this are not sent (Meta ignores very old leads)."),
        txt("capi-qlev", "Event name for qualified", cap.qlEvent || "Qualified Lead"), txt("capi-wonev", "Event name for a sale", cap.wonEvent || "Converted"),
        txt("capi-ds", "Default dataset (pixel) id", cap.dataset || "", "Used for brands without their own."), txt("capi-test", "Test event code (optional)", cap.testCode || "", "From Events Manager › Test events. Remove it to go live.")]),
      chk("capi-ql", "Send qualified leads", cap.sendQl !== false), chk("capi-won", "Send sales", cap.sendWon !== false, "Needs statuses ticked as Sale."),
      grid(brands.map(function(b, i){ return txt("capi-b-" + i, b + " · dataset id", (cap.datasets || {})[b] || ""); }))));

    var gadsBrandNodes = brands.length ? [el("div", {cls: "small", style: "margin-top:4px;font-weight:600", text: "Per-brand Google Ads customer ID & conversion action IDs (optional overrides)"})].concat(brands.map(function(b, i){
      var ac = (gads.accounts || {})[b];
      var acVal = ac && typeof ac === "object" ? (ac.id || "") : (ac || "");
      var act = (gads.actions || {})[b];
      var actQl = act && typeof act === "object" ? (act.ql || "") : (typeof act === "string" ? act : "");
      var actWon = act && typeof act === "object" ? (act.won || "") : "";
      return el("div", {style: "border-top:1px solid var(--line-soft);padding-top:10px;margin-top:4px"},
        grid([
          txt("gads-acc-" + i, b + " · Google Ads customer ID", acVal),
          txt("gads-aql-" + i, b + " · Qualified Lead action ID", actQl),
          txt("gads-awon-" + i, b + " · Converted Sale action ID", actWon)
        ]));
    })) : [];
    wrap.appendChild(h.card("Google Ads Offline Conversions (OCI)", "Along with Google Ads sync, qualified leads and sales with a Google click id (GCLID) are sent back to Google Ads so Smart Bidding optimizes for real buyers. Configure imported click conversion actions in Google Ads › Goals › Conversions.",
      chk("gads-on", "Send to Google Ads", gads.enabled),
      grid([
        txt("gads-since", "Send leads created from", gads.since || "", "Older leads are never sent (defaults to last 28 days if blank).", "date"),
        txt("gads-ql-id", "Qualified Lead conversion action ID", gads.actionQl || "", "Numeric ID or customers/{cid}/conversionActions/{id}."),
        txt("gads-won-id", "Converted Sale conversion action ID", gads.actionWon || "", "Numeric ID or customers/{cid}/conversionActions/{id}.")
      ]),
      chk("gads-ql", "Send qualified leads", gads.sendQl !== false),
      chk("gads-won", "Send sales", gads.sendWon !== false, "Needs statuses ticked as Sale."),
      chk("gads-restate", "Use conversion value restatement on Won deals", !!gads.useRestatement, "When an uploaded Qualified Lead later becomes a Sale with a deal value, adjust its value in Google Ads."),
      gadsBrandNodes.length ? el("div", null, gadsBrandNodes) : null));

    var origin = location.origin;
    wrap.appendChild(h.card("Website tracking", "Add the snippet to every page of each of your websites (before </body>). It records where visits come from — ads, Google, ChatGPT and other AI search, WhatsApp — and links them to the CRM lead by the phone or email typed in the form. Only the sites listed here are accepted. Tell visitors about it in your privacy notice; set window.LP_TRACK_CONSENT = false to switch it off for someone who declines.",
      chk("trk-on", "Accept tracking data", trk.enabled), ta("trk-dom", "Allowed sites (one per line)", (trk.domains || []).join("\n"), "For example yourbrand.com — subdomains are included."),
      ta("trk-cust", "Your own channels (utm_source values, one per line)", (trk.customChannels || []).join("\n"), "For example newsletter, podcast, influencer-raj. Each becomes a channel of its own."),
      el("div", {cls: "field"}, el("label", {text: "Snippet"}), pre(brands.map(function(b){ return "<!-- " + b + " -->\n<script src=\"" + origin + "/lp-track.js\" data-org=\"" + (sb.org ? sb.org.public_id : "") + "\" data-brand=\"" + b + "\" async></script>"; }).join("\n\n")))));

    wrap.appendChild(h.card("Costs of channels without an ad account", "So cost per lead covers everything you spend: SEO retainers, influencers, print, events. One line per month: channel | YYYY-MM | amount | brand (optional). The channel must match the name on the Attribution page (for example Organic search, ChatGPT, Referral · newsletter).",
      ta("costs", "Channel costs", (S.channelCosts || []).map(function(c){ return [c.channel, c.month, c.amount, c.brand || ""].join(" | ").replace(/ \| $/, ""); }).join("\n"))));

    wrap.appendChild(h.card("Meta audiences", "Daily, CRM lists become Meta custom audiences per brand (hashed phone and email only), in the brand's first ticked ad account. Use them for lookalikes of buyers and to exclude existing leads. The token (audience token or Meta token in Settings › Workspace › Tokens) needs ads_management, and each ad account must have accepted Meta's Custom Audience terms.",
      chk("aud-on", "Sync audiences", aud.enabled), chk("aud-ql", "Qualified leads", (aud.lists || ["ql", "won"]).indexOf("ql") >= 0), chk("aud-won", "Customers (sales)", (aud.lists || ["ql", "won"]).indexOf("won") >= 0),
      chk("aud-all", "All CRM leads (for exclusions)", (aud.lists || []).indexOf("all") >= 0), num("aud-days", "Leads from the last (days)", aud.lookbackDays || 180)));

    wrap.appendChild(h.card("AI analyst", "Ask Qlarity and the digest use the provider and model your workspace owner picks in Settings › AI. The daily digest goes to the Telegram chat connected in Settings › Alerts, every morning.",
      chk("ai-digest", "Send a daily AI digest to Telegram", ai.digest)));

    wrap.appendChild(h.card("Use the data in Claude, ChatGPT and the Chrome extension", "Create an API key in Settings › Workspace › API keys. Anyone with it can read this workspace's numbers, so keep it private and revoke it when it's no longer used.",
      el("div", {cls: "field"}, el("label", {text: "MCP server URL (Claude › Settings › Connectors › Add custom connector, or any MCP client)"}), pre(origin + "/api/mcp")),
      el("p", {cls: "small", text: "Clients that can't send an Authorization header can use " + origin + "/api/mcp?key=<API key>. The Chrome extension is in the chrome-extension folder of the repo: load it unpacked in chrome://extensions, then enter " + origin + " and the API key in its options."})));

    if (ed) wrap.appendChild(el("div", {style: "display:flex;gap:10px;align-items:center;flex-wrap:wrap"}, el("button", {cls: "btn", type: "button", onclick: function(){ saveGrowth(inputs, brands); }}, "Save attribution settings"),
      el("span", {cls: "small", text: sb.cfg ? "Shared with the team." : "Saved in this browser."})));
    else wrap.appendChild(el("p", {cls: "small", text: "Only admins and editors can change these settings."}));
    return wrap;
  }
  function saveGrowth(I, brands){
    var S = state.settings, v = function(id){ return I[id] ? String(I[id].value || "").trim() : ""; }, on = function(id){ return !!(I[id] && I[id].checked); };
    var bad = [];
    var dv = {}; brands.forEach(function(b, i){ var x = v("dv-" + i); if (x !== ""){ var n = Number(x); if (isFinite(n) && n > 0) dv[b] = n; else bad.push(b + " deal value"); } });
    var ds = {}; brands.forEach(function(b, i){ var x = v("capi-b-" + i).replace(/\D+/g, ""); if (x) ds[b] = x; });
    if (on("capi-on") && !/^\d{4}-\d{2}-\d{2}$/.test(v("capi-since"))) bad.push("“Send leads created from” date");
    var gAcc = {}, gAct = {};
    brands.forEach(function(b, i){
      var ac = v("gads-acc-" + i).replace(/\D+/g, "");
      if (ac) gAcc[b] = ac;
      var aql = v("gads-aql-" + i), awon = v("gads-awon-" + i);
      if (aql || awon){ gAct[b] = {}; if (aql) gAct[b].ql = aql; if (awon) gAct[b].won = awon; }
    });
    if (v("gads-since") && !/^\d{4}-\d{2}-\d{2}$/.test(v("gads-since"))) bad.push("Google Ads “Send leads created from” date");
    var lines = function(id){ return v(id).split(/\n+/).map(function(s){ return s.trim(); }).filter(Boolean); };
    var costs = []; lines("costs").forEach(function(l){ var p = l.split("|").map(function(s){ return s.trim(); }), amt = Number(String(p[2] || "").replace(/[₹,\s]/g, ""));
      if (p[0] && /^\d{4}-\d{2}$/.test(p[1] || "") && isFinite(amt) && amt > 0) costs.push({channel: p[0], month: p[1], amount: amt, brand: p[3] || ""}); else bad.push("cost line “" + l + "”"); });
    if (bad.length){ toast("Check: " + bad.slice(0, 3).join(", ")); return; }
    S.dealValue = dv;
    S.capi = {enabled: on("capi-on"), since: v("capi-since"), windowDays: Number(v("capi-win")) || 28, qlEvent: v("capi-qlev") || "Qualified Lead", wonEvent: v("capi-wonev") || "Converted",
      dataset: v("capi-ds").replace(/\D+/g, ""), testCode: v("capi-test"), sendQl: on("capi-ql"), sendWon: on("capi-won"), datasets: ds};
    S.googleConversions = {enabled: on("gads-on"), since: v("gads-since"), actionQl: v("gads-ql-id"), actionWon: v("gads-won-id"),
      sendQl: on("gads-ql"), sendWon: on("gads-won"), useRestatement: on("gads-restate"), accounts: gAcc, actions: gAct};
    S.tracking = {enabled: on("trk-on"), domains: lines("trk-dom").map(function(d){ return d.toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""); }), customChannels: lines("trk-cust").map(function(d){ return d.toLowerCase(); })};
    S.channelCosts = costs;
    S.audiences = {enabled: on("aud-on"), lists: ["ql", "won", "all"].filter(function(k){ return on("aud-" + k); }), lookbackDays: Number(v("aud-days")) || 180};
    S.ai = Object.assign({}, S.ai || {}, {digest: on("ai-digest")});
    provSave(); if (state.raw) recompute(); else render(); toast("Attribution settings saved");
  }

  /* ================= Settings › Workspace: name, logo, currency, time zone, CRM, tokens, API keys ================= */
  var TOKENS = [["meta_access_token", "Meta System User token", "Reads ad accounts, spend and results (ads_read). Meta Business Settings › Users › System users › Generate new token; give the system user your ad accounts under Assigned assets."],
    ["meta_capi_token", "Meta Conversions API token (optional)", "Events Manager › your dataset › Settings › Conversions API › Generate access token. Without it, the Meta token above is used."],
    ["meta_audience_token", "Meta audience token (optional)", "Needs ads_management, for Meta audiences. Without it, the Meta token above is used."],
    ["google_refresh_token", "Google Ads refresh token (optional)", "From the site's Google OAuth client (ask whoever runs the site for the client id), scope adwords."],
    ["google_login_customer_id", "Google Ads manager (MCC) id (optional)", "Digits only, when your accounts sit under a manager account."],
    ["crm_api_key", "CRM API key / token (optional)", "API key or access token from your CRM (TeleCRM, HubSpot, Zoho, LeadSquared, Salesforce, etc.) for direct integrations."]];
  var W = {secrets: null, keys: null, newKey: null, busy: false};
  function wsLoad(force){
    if (W.busy || (!force && W.secrets)) return; W.busy = true;
    Promise.all([sb.client.from("org_secrets").select("key,last4,updated_by,updated_at"),
      sbRole() === "admin" ? sb.client.from("org_api_keys").select("id,kind,name,last4,created_by,created_at,revoked_at").order("created_at", {ascending: false}) : Promise.resolve({data: []})])
      .then(function(r){ W.secrets = {}; (r[0].data || []).forEach(function(x){ W.secrets[x.key] = x; }); W.keys = r[1].data || []; })
      .catch(function(e){ W.err = e.message; }).then(function(){ W.busy = false; render(); });
  }
  function sbRole(){ return sb.org ? sb.org.role : null; }
  function resizeLogo(file){ return new Promise(function(res, rej){
    if (!/^image\//.test(file.type)) return rej(new Error("Pick an image file."));
    var img = new Image(), url = URL.createObjectURL(file);
    img.onload = function(){ var k = Math.min(1, 96 / img.height, 320 / img.width), c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); var d = c.toDataURL("image/png"); d.length > 280000 ? rej(new Error("That logo is too detailed; try a simpler image.")) : res(d); };
    img.onerror = function(){ rej(new Error("Couldn't read that image.")); }; img.src = url; }); }
  function setWorkspace(h){
    var admin = sbRole() === "admin", o = sb.org || {}, S = state.settings, wrap = el("div", {style: "display:grid;gap:18px"});
    if (!sb.org){ wrap.appendChild(el("p", {cls: "small", text: "Sign in to a workspace first."})); return wrap; }
    wsLoad();
    /* identity */
    var F = orgFields(o, "ws"); [F.name, F.cur, F.tz, F.crm, F.obj].forEach(function(n){ if (n) n.disabled = !admin; });
    var logo = o.logo || null, prev = el("img", {alt: "", src: logo || null, hidden: logo ? null : true, style: "max-height:48px;max-width:200px;border:1px solid var(--line);padding:4px;background:#fff"});
    var file = el("input", {type: "file", accept: "image/png,image/jpeg,image/svg+xml,image/webp", disabled: admin ? null : true, "aria-label": "Logo"});
    file.addEventListener("change", function(){ if (!file.files[0]) return; resizeLogo(file.files[0]).then(function(d){ logo = d; prev.src = d; prev.hidden = false; }).catch(function(e){ toast(e.message); }); });
    var pfx = el("textarea", {id: "ws-pfx", rows: 2, disabled: admin ? null : true, placeholder: "e.g. Agency name | (one per line)"}, (S.campaignPrefixes || []).join("\n"));
    var cc = el("input", {type: "text", id: "ws-cc", maxlength: "4", disabled: admin ? null : true, value: S.phoneCountryCode || "", placeholder: "e.g. 91"});
    wrap.appendChild(h.card("Workspace", "Shown in the header, page title, reports, Excel files and Telegram messages. Only admins can change it.",
      el("div", {style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px"}, F.nodes,
        el("div", {cls: "field"}, el("label", {"for": "ws-cc", text: "Phone country code"}), cc, el("span", {cls: "small", text: "Added to CRM phone numbers saved without one, for matching with Meta and website forms."}))),
      el("div", {cls: "field"}, el("label", {text: "Logo (optional)"}), el("div", {style: "display:flex;gap:12px;align-items:center;flex-wrap:wrap"}, prev, file,
        admin && logo ? el("button", {cls: "linkbtn", type: "button", onclick: function(){ logo = null; prev.hidden = true; }}, "Remove logo") : null)),
      el("div", {cls: "field"}, el("label", {"for": "ws-pfx", text: "Campaign name prefixes to ignore"}), pfx,
        el("span", {cls: "small", text: "When the CRM keeps a campaign's old name with a prefix that was later removed in Meta, the lead still matches."})),
      admin ? el("button", {cls: "btn", type: "button", onclick: function(){
        var n = F.name.value.trim(); if (!n){ toast("Give the workspace a name."); return; }
        sb.client.from("organizations").update({name: n, currency: F.cur.value, tz_offset_min: Number(F.tz.value), crm_name: F.crm.value.trim() || "CRM", logo: logo}).eq("id", sb.org.id)
          .then(function(r){ if (r.error) throw r.error;
            if (F.obj) {
              state.settings.objective = F.obj.value;
              state.objective = F.obj.value;
            }
            state.settings.campaignPrefixes = pfx.value.split(/\n+/).map(function(x){ return x.trim(); }).filter(Boolean);
            state.settings.phoneCountryCode = cc.value.replace(/\D+/g, ""); provSave();
            return sbLoadOrgs(); })
          .then(function(list){ var me = list.filter(function(x){ return x.id === sb.org.id; })[0]; sbUseOrg(me); if (state.raw) recompute(); else render(); toast("Workspace saved"); })
          .catch(function(e){ toast("Not saved: " + (e.message || e)); }); }}, "Save workspace") : null));
    /* tokens */
    var tokCard = h.card("Tokens", "Kept encrypted in the database vault for this workspace only. Nobody can read them back from here, not even admins: paste a new one to replace it.");
    if (!W.secrets) tokCard.appendChild(el("div", {cls: "small", text: W.err ? "Couldn't load: " + W.err : "Loading…"}));
    else TOKENS.forEach(function(t){
      var cur = W.secrets[t[0]] || (t[0] === "crm_api_key" && S && S.crmApiKey ? { last4: String(S.crmApiKey).slice(-4), updated_at: (S._crmKeyUpdatedAt || new Date().toISOString()) } : null);
      var inp = el("input", {type: "password", autocomplete: "off", placeholder: cur ? "Set · ends …" + cur.last4 : "Not set", disabled: admin ? null : true, "aria-label": t[1]});
      var save = function(v){
        var triggerSync = function(){
          if (t[0] === "crm_api_key" && v){
            S.crmAutoSync = true; provSave();
            toast("CRM API key saved · Starting initial lead sync…");
            provApi("crm", "sync").then(function(res){
              var msg = res && res.error ? "CRM sync: " + res.error : "CRM sync complete: " + ((res && (res.saved != null ? res.saved : res.received)) || 0) + " leads updated";
              toast(msg);
              return typeof dbRefreshLists === "function" ? dbRefreshLists().catch(function(){}) : Promise.resolve();
            }).catch(function(err){ toast("CRM sync: " + (err.message || err)); });
          } else {
            toast(v ? t[1] + " saved" : t[1] + " removed");
          }
        };
        sb.client.rpc("set_org_secret", {p_key: t[0], p_value: v}).then(function(r){
          if (r && r.error) throw r.error;
          if (t[0] === "crm_api_key" && S && S.crmApiKey) {
            delete S.crmApiKey; delete S._crmKeyUpdatedAt; provSave();
          }
          triggerSync();
          inp.value = ""; state.prov = {}; wsLoad(true);
        }).catch(function(e){
          if (t[0] === "crm_api_key" && admin) {
            if (v) { S.crmApiKey = v; S._crmKeyUpdatedAt = new Date().toISOString(); }
            else { delete S.crmApiKey; delete S._crmKeyUpdatedAt; }
            provSave();
            inp.value = ""; state.prov = {};
            triggerSync();
            render();
            return;
          }
          toast("Not saved: " + (e.message || e));
        });
      };
      tokCard.appendChild(el("div", {cls: "field"}, el("label", {text: t[1] + (cur ? " · set " + String(cur.updated_at || "").slice(0, 10) + (cur.updated_by ? " by " + cur.updated_by : "") : "")}),
        el("div", {style: "display:flex;gap:8px;flex-wrap:wrap"}, inp, admin ? el("button", {cls: "btn ghost", type: "button", onclick: function(){ if (inp.value.trim()) save(inp.value.trim()); }}, "Save") : null,
          admin && cur ? el("button", {cls: "linkbtn", type: "button", onclick: function(){ if (confirm("Remove the " + t[1] + "? Syncs that use it stop.")) save(""); }}, "Remove") : null),
        el("span", {cls: "small", text: t[2]})));
    });
    wrap.appendChild(tokCard);
    /* API keys */
    if (admin){
      var kc = h.card("API keys", "A CRM push key lets n8n or your CRM's webhook send leads to " + location.origin + "/api/crm-push. An API key lets Claude / ChatGPT (MCP) and the Chrome extension read this workspace's numbers. Each key is shown once.");
      if (W.newKey) kc.appendChild(el("div", {cls: "banner"}, el("div", null, el("b", {text: "Copy it now — it won't be shown again: "}), pre(W.newKey),
        el("button", {cls: "btn ghost", type: "button", onclick: function(){ try { navigator.clipboard.writeText(W.newKey); toast("Copied"); } catch (e) {} }}, "Copy"),
        el("button", {cls: "linkbtn", type: "button", onclick: function(){ W.newKey = null; render(); }}, "Done"))));
      var kind = el("select", {"aria-label": "Key type"}, [["crm_push", "CRM push"], ["api", "API (MCP / Chrome extension)"]].map(function(x){ return el("option", {value: x[0], text: x[1]}); }));
      var kname = el("input", {type: "text", placeholder: "Name, e.g. n8n TeleCRM", maxlength: "60", "aria-label": "Key name"});
      kc.appendChild(el("div", {style: "display:flex;gap:8px;flex-wrap:wrap"}, kind, kname, el("button", {cls: "btn", type: "button", onclick: function(){
        sb.client.rpc("create_api_key", {p_kind: kind.value, p_name: kname.value.trim()}).then(function(r){ if (r.error) throw r.error; W.newKey = r.data; wsLoad(true); })
          .catch(function(e){ toast("Couldn't create: " + (e.message || e)); }); }}, "Create key")));
      kc.appendChild(table("ws-keys", [{k: "kind", label: "Type", t: "text", get: function(r){ return r.kind === "api" ? "API" : "CRM push"; }}, {k: "name", label: "Name", t: "text"},
        {k: "last4", label: "Ends", t: "text", get: function(r){ return "…" + r.last4; }}, {k: "created_at", label: "Created", t: "text", get: function(r){ return String(r.created_at || "").slice(0, 10) + (r.created_by ? " · " + r.created_by : ""); }},
        {k: "revoked_at", label: "", t: "text", nosort: true, render: function(r){ return r.revoked_at ? el("span", {cls: "pill mut", text: "Revoked"}) : el("button", {cls: "linkbtn", type: "button", onclick: function(){
          if (!confirm("Revoke this key? Anything using it stops working.")) return;
          sb.client.from("org_api_keys").update({revoked_at: new Date().toISOString()}).eq("id", r.id).then(function(x){ if (x.error) throw x.error; toast("Key revoked"); wsLoad(true); }).catch(function(e){ toast(e.message); }); }}, "Revoke"); }}],
        W.keys || [], {empty: "No keys yet."}));
      wrap.appendChild(kc);
    }
    wrap.appendChild(el("p", {cls: "small", text: "Members and invitations: Saved data › Workspace database. Workspace id for website tracking: " + (o.public_id || "")}));
    return wrap;
  }

  /* ================= Settings › AI (owners): provider, model, address and keys for Ask Qlarity and the digest ================= */
  var AI_KEYS = [["anthropic", "console.anthropic.com › Settings › API keys"], ["openai", "platform.openai.com › API keys"],
    ["gemini", "aistudio.google.com › Get API key"], ["compatible", "Your service's dashboard (OpenRouter, DeepSeek, Groq, Mistral, a self-hosted model…)"]];
  var AIS = {cfg: null, keys: null, d: null, models: {}, busy: "", msg: null, org: ""};
  function aiLoad(force){
    var k = sb.org ? sb.org.id : ""; if (!force && AIS.org === k && (AIS.cfg || AIS.busy === "load")) return; AIS.org = k; AIS.busy = "load";
    Promise.all([sb.client.from("org_ai_config").select("enabled,provider,model,base_url").maybeSingle(), sb.client.from("org_secrets").select("key,last4,updated_by,updated_at").in("key", AI_KEYS.map(function(p){ return "ai_" + p[0] + "_key"; }))])
      .then(function(r){ if (r[0].error) throw r[0].error; AIS.cfg = r[0].data || {enabled: false, provider: "anthropic", model: "", base_url: ""};
        AIS.keys = {}; (r[1].data || []).forEach(function(x){ AIS.keys[x.key.replace(/^ai_|_key$/g, "")] = x; });
        AIS.d = {enabled: !!AIS.cfg.enabled, provider: AIS.cfg.provider, model: AIS.cfg.model || "", base_url: AIS.cfg.base_url || ""}; })
      .catch(function(e){ AIS.msg = {kind: "err", text: "Couldn't load: " + (e.message || e)}; }).then(function(){ AIS.busy = ""; render(); });
  }
  function aiSaveCfg(){
    var d = AIS.d; AIS.busy = "save"; AIS.msg = null; render();
    return sb.client.rpc("set_ai_config", {p_enabled: d.enabled, p_provider: d.provider, p_model: d.model.trim(), p_base_url: d.provider === "compatible" ? d.base_url.trim() : ""})
      .then(function(r){ if (r.error) throw r.error; AIS.msg = {kind: "ok", text: "AI settings saved."}; aiStatus(true); return aiLoad(true); })
      .catch(function(e){ AIS.msg = {kind: "err", text: "Not saved: " + (e.message || e)}; }).then(function(){ AIS.busy = ""; render(); });
  }
  function setAI(h){
    var wrap = el("div", {style: "display:grid;gap:18px"});
    if (!sbIsOwner()){ wrap.appendChild(el("p", {cls: "small", text: "Only the workspace owner manages AI settings."})); return wrap; }
    aiLoad(); if (!AIS.d){ wrap.appendChild(el("p", {cls: "small", text: AIS.msg ? AIS.msg.text : "Loading…"})); return wrap; }
    var d = AIS.d, saved = AIS.cfg, dirty = d.enabled !== !!saved.enabled || d.provider !== saved.provider || d.model !== (saved.model || "") || d.base_url !== (saved.base_url || "");
    var prov = el("select", {id: "ai-prov"}, AI_KEYS.map(function(p){ return el("option", {value: p[0], selected: p[0] === d.provider ? true : null, text: AI_LABEL[p[0]] + (AIS.keys[p[0]] ? "" : " (no key yet)")}); }));
    prov.addEventListener("change", function(){ d.provider = prov.value; d.model = d.provider === saved.provider ? (saved.model || "") : ""; render(); });
    var list = AIS.models[d.provider] || [], model = el("input", {type: "text", id: "ai-model", value: d.model, list: "ai-models", placeholder: "Model name, or Load models", autocomplete: "off"});
    model.addEventListener("input", function(){ d.model = model.value; });
    var base = el("input", {type: "url", id: "ai-base", value: d.base_url, placeholder: "https://openrouter.ai/api/v1"});
    base.addEventListener("input", function(){ d.base_url = base.value; });
    var on = el("input", {type: "checkbox", id: "ai-on", checked: d.enabled ? true : null}); on.addEventListener("change", function(){ d.enabled = on.checked; render(); });
    var loadModels = function(){ if (!AIS.keys[d.provider]){ AIS.msg = {kind: "err", text: "Save a " + AI_LABEL[d.provider] + " key below first."}; render(); return; }
      if (d.provider === "compatible" && (saved.provider !== "compatible" || d.base_url !== (saved.base_url || ""))){ AIS.msg = {kind: "err", text: "Save the address first (Save AI settings), then load its models."}; render(); return; }
      AIS.busy = "models"; AIS.msg = null; render();
      api("ai-models", {}, {provider: d.provider}).then(function(r){ AIS.models[d.provider] = r.models || []; AIS.msg = {kind: "ok", text: (r.models || []).length + " models available with this key."}; })
        .catch(function(e){ AIS.msg = {kind: "err", text: e.message}; }).then(function(){ AIS.busy = ""; render(); }); };
    var testIt = function(){ AIS.busy = "test"; AIS.msg = null; render();
      api("ai-test", {}, {}).then(function(r){ AIS.msg = {kind: "ok", text: "Works: " + r.provider + " · " + r.model + " answered “" + (r.reply || "…") + "” in " + (r.ms / 1000).toFixed(1) + " s."}; })
        .catch(function(e){ AIS.msg = {kind: "err", text: e.message}; }).then(function(){ AIS.busy = ""; render(); }); };
    var B = AIS.busy;
    wrap.appendChild(h.card("Ask Qlarity", "Pick which AI answers questions in Ask Qlarity and writes the morning digest, for this workspace. Every member can use Ask Qlarity; only owners see this page. The AI only ever gets the dashboard's numbers, never names, phone numbers or emails.",
      el("label", {cls: "toggle", "for": "ai-on"}, on, el("span", null, el("span", {text: "Ask Qlarity is on for this workspace"}), el("span", {cls: "small tog-hint", text: "Off: members see that it isn't set up, and the digest is skipped."}))),
      el("div", {cls: "form compact"},
        el("div", {cls: "field"}, el("label", {"for": "ai-prov", text: "Provider"}), prov),
        el("div", {cls: "field"}, el("label", {"for": "ai-model", text: "Model"}), el("div", {style: "display:flex;gap:8px;flex-wrap:wrap"}, model,
          el("button", {cls: "btn ghost", type: "button", disabled: B ? true : null, onclick: loadModels}, B === "models" ? "Loading…" : "Load models")),
          el("datalist", {id: "ai-models"}, list.map(function(m){ return el("option", {value: m}); })),
          el("span", {cls: "small", text: list.length ? list.length + " models loaded: start typing to pick one." : "Load models lists what your key can use, straight from the provider."})),
        d.provider === "compatible" ? el("div", {cls: "field"}, el("label", {"for": "ai-base", text: "Service address (OpenAI-style API, https)"}), base,
          el("span", {cls: "small", text: "For example https://openrouter.ai/api/v1, https://api.deepseek.com/v1, https://api.groq.com/openai/v1, https://api.mistral.ai/v1."})) : null),
      el("div", {style: "display:flex;gap:8px;flex-wrap:wrap;align-items:center"},
        el("button", {cls: "btn", type: "button", disabled: B || !dirty ? true : null, onclick: aiSaveCfg}, B === "save" ? "Saving…" : "Save AI settings"),
        el("button", {cls: "btn ghost", type: "button", disabled: B || dirty || !saved.model ? true : null, onclick: testIt}, B === "test" ? "Testing…" : "Test connection"),
        dirty ? el("span", {cls: "small", text: "Unsaved changes"}) : null),
      AIS.msg ? el("div", {cls: "msg " + AIS.msg.kind, role: AIS.msg.kind === "err" ? "alert" : "status", text: AIS.msg.text}) : null));
    var kc = h.card("API keys", "Each key is stored encrypted in this workspace's vault. Nobody can read it back, not even owners: paste a new one to replace it. Usage is billed by the provider to whoever owns the key.");
    AI_KEYS.forEach(function(p){
      var cur = AIS.keys[p[0]], inp = el("input", {type: "password", autocomplete: "off", placeholder: cur ? "Set · ends …" + cur.last4 : "Not set", "aria-label": AI_LABEL[p[0]] + " key"});
      var put = function(v){ sb.client.rpc("set_org_secret", {p_key: "ai_" + p[0] + "_key", p_value: v}).then(function(r){ if (r.error) throw r.error;
        toast(v ? AI_LABEL[p[0]] + " key saved" : AI_LABEL[p[0]] + " key removed"); inp.value = ""; delete AIS.models[p[0]]; aiLoad(true); }).catch(function(e){ toast("Not saved: " + (e.message || e)); }); };
      kc.appendChild(el("div", {cls: "field"}, el("label", {text: AI_LABEL[p[0]] + (cur ? " · set " + String(cur.updated_at || "").slice(0, 10) + (cur.updated_by ? " by " + cur.updated_by : "") : "")}),
        el("div", {style: "display:flex;gap:8px;flex-wrap:wrap"}, inp, el("button", {cls: "btn ghost", type: "button", onclick: function(){ if (inp.value.trim()) put(inp.value.trim()); }}, "Save"),
          cur ? el("button", {cls: "linkbtn", type: "button", onclick: function(){ if (confirm("Remove the " + AI_LABEL[p[0]] + " key?" + (saved.provider === p[0] && saved.enabled ? " Ask Qlarity stops working until another key is saved." : ""))) put(""); }}, "Remove") : null),
        el("span", {cls: "small", text: "Get one: " + p[1]})));
    });
    wrap.appendChild(kc);
    return wrap;
  }

  /* ---------- mobile app (Android APK download & release info) ---------- */
  var MOB = { loading: false, info: null, err: "" };
  function mobFmtBytes(n){
    if (!n || !isFinite(n)) return "";
    var mb = n / (1024 * 1024);
    return mb >= 1 ? mb.toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB";
  }
  function mobLoad(force){
    if (MOB.loading || (MOB.info && !force)) return;
    MOB.loading = true; MOB.err = "";
    fetch("/api/suite?op=app-version", { cache: "no-store" })
      .then(function(r){ return r.json().then(function(j){ if (!r.ok) throw new Error(j.error || ("HTTP " + r.status)); return j; }); })
      .then(function(j){ MOB.info = j; MOB.loading = false; if (state.tab === "settings" && state.setTab === "mobile") render(); })
      .catch(function(e){ MOB.err = e.message || String(e); MOB.loading = false; if (state.tab === "settings" && state.setTab === "mobile") render(); });
  }
  function mobTriggerDownload(info){
    if (!info || !info.apkAvailable || !info.downloadUrl) return false;
    var a = document.createElement("a");
    a.href = info.downloadUrl;
    a.setAttribute("download", "Qlarity-v" + (info.versionName || "latest") + ".apk");
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast("Downloading " + (info.appName || "Qlarity") + " Android APK (v" + (info.versionName || "latest") + ")…");
    return true;
  }
  function mobOpenSettings(){
    state.tab = "settings"; state.setTab = "mobile";
    try { localStorage.setItem("lp-set-tab", "mobile"); } catch (e) {}
    render(); window.scrollTo(0, 0);
  }
  function setMobileApp(h){
    mobLoad(false);
    var wrap = el("div", {cls: "set-stack"});
    var info = MOB.info;
    var dlCard;
    if (MOB.loading && !info){
      dlCard = h.card("Qlarity for Android", "Checking the latest Android release on this server…");
    } else if (MOB.err && !info){
      dlCard = h.card("Qlarity for Android", "Could not read release info right now: " + MOB.err,
        el("button", {cls: "btn ghost", type: "button", onclick: function(){ mobLoad(true); render(); }}, "Retry"));
    } else if (info){
      var metaParts = ["Version " + (info.versionName || "1.0") + " (build " + (info.versionCode || 1) + ")"];
      if (info.fileSizeBytes) metaParts.push(mobFmtBytes(info.fileSizeBytes));
      if (info.updatedAt) metaParts.push("Updated " + String(info.updatedAt).slice(0, 10));
      var btns = el("div", {style: "display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:8px"});
      if (info.apkAvailable && info.downloadUrl){
        btns.appendChild(el("button", {cls: "btn", type: "button", onclick: function(){ mobTriggerDownload(info); }}, "Download Android APK"));
      } else {
        btns.appendChild(el("div", {cls: "banner warn", style: "margin:0;width:100%", text: "No APK is published on this server yet. Set ANDROID_APK_URL (HTTPS link to your release APK) in your hosting environment variables, or place the built file at downloads/qlarity-android.apk."}));
      }
      btns.appendChild(el("button", {cls: "btn ghost", type: "button", onclick: function(){ mobLoad(true); render(); }}, "Refresh release info"));
      var feats = Array.isArray(info.features) && info.features.length
        ? el("ul", {style: "margin:8px 0 0 18px;padding:0;line-height:1.7"}, info.features.map(function(f){ return el("li", {cls: "small", text: f}); }))
        : null;
      dlCard = h.card("Qlarity for Android", metaParts.join(" · "),
        info.releaseNotes ? el("p", {cls: "small", style: "margin:4px 0 0", text: info.releaseNotes}) : null,
        feats,
        btns);
    } else {
      dlCard = h.card("Qlarity for Android", "Install the Android app to view live workspace metrics, trends, and Ask Qlarity on your phone.");
    }
    wrap.appendChild(dlCard);
    wrap.appendChild(h.card("Live sync & updates", "How the Android app stays connected to this web dashboard.",
      el("ul", {style: "margin:4px 0 0 18px;padding:0;line-height:1.7"},
        el("li", {cls: "small", text: "Sign in on the app's Live tab using your Qlarity web email and password."}),
        el("li", {cls: "small", text: "Brand lists, CRM definitions, plan features, and ad/CRM totals sync directly from this server — no sample data."}),
        el("li", {cls: "small", text: "Open Settings › App & Updates inside the Android app anytime to sync new workspace changes and check for newer APK releases."}),
        el("li", {cls: "small", text: "Only aggregate brand, campaign, and status counts are sent to mobile — never lead names, phones, or emails."}))));
    return wrap;
  }

  var apkBtn = document.getElementById("btn-apk");
  if (apkBtn){
    apkBtn.addEventListener("click", function(){
      apkBtn.disabled = true;
      fetch("/api/suite?op=app-version", { cache: "no-store" })
        .then(function(r){ return r.json().then(function(j){ if (!r.ok) throw new Error(j.error || ("HTTP " + r.status)); return j; }); })
        .then(function(j){
          MOB.info = j; apkBtn.disabled = false;
          if (!mobTriggerDownload(j)){ mobOpenSettings(); }
        })
        .catch(function(){ apkBtn.disabled = false; mobOpenSettings(); });
    });
  }

  /* ---------- register ---------- */
  SET_TABS.unshift(["workspace", "Workspace", "Your workspace's name, logo, currency, time zone and CRM, the tokens it uses for Meta, Google and CRM, and API keys."]);
  EXTRA_SET.workspace = setWorkspace;
  PAGE_INFO.attribution = ["Attribution", "Which channels and campaigns really produce leads, qualified leads and sales, under the attribution model you pick."];
  PAGE_INFO.journeys = ["Lead journeys", "Every touch of one lead, from the first click to the CRM, and what was sent to Meta."];
  PAGE_INFO.builder = ["Report builder", "Group and count the loaded data any way you need; save reports for the team."];
  PAGE_INFO.capi = ["Sync & tracking", "Conversions sent to Meta and Google Ads, signal health, website tracking and Meta audiences."];
  EXTRA_VIEWS.attribution = viewAttribution; EXTRA_VIEWS.journeys = viewJourneys; EXTRA_VIEWS.builder = viewBuilder; EXTRA_VIEWS.capi = viewSync;
  SET_TABS.splice(SET_TABS.length - 1, 0, ["growth", "Attribution & sync", "Deal values, Meta and Google Ads offline conversions, website tracking, channel costs, audiences, the AI digest and API access."]);
  EXTRA_SET.growth = setGrowth;
  SET_TABS.splice(SET_TABS.length - 1, 0, ["ai", "AI", "Owners only: which AI provider and model answer Ask Qlarity and write the digest, and their API keys."]);
  EXTRA_SET.ai = setAI;
  SET_TABS.splice(SET_TABS.length - 1, 0, ["mobile", "Mobile app", "Download the Qlarity Android APK, check the latest release notes, and see how mobile sync works."]);
  EXTRA_SET.mobile = setMobileApp;
  try { var saved = localStorage.getItem("lp-lead-dash-tab"); if (saved && EXTRA_VIEWS[saved]) state.tab = saved; } catch (e) {}
  try { render(); } catch (e) {}
})();
