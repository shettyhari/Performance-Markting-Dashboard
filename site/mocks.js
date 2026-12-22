// Product mockups for the marketing site. Layout follows the real dashboard (navy sidebar, KPI row, charts, tables).
// ALL FIGURES ARE ILLUSTRATIVE and are labelled so on the page. They are kept internally consistent:
//   spend ₹8,40,000 · leads 2,940 · qualified 812 · sales 96 · est. revenue ₹31,40,000
//   → CPL ₹286 · CPQL ₹1,034 · ROAS 3.74× · lead→sale 3.3% · cost per sale ₹8,750
"use strict";
const { icon } = require("./layout");

const ILL = '<span class="badge ill">Illustrative data</span>';

function frame(inner, opts) {
  opts = opts || {};
  return '<div class="frame' + (opts.compact ? " compact" : "") + '" role="img" aria-label="' + (opts.label || "Qlarity dashboard preview with illustrative data") + '">' +
    '<div class="frame-bar" aria-hidden="true"><i></i><i></i><i></i><span class="url">getqlarity.online/app</span>' + ILL + "</div>" +
    '<div class="app" aria-hidden="true">' + side(opts.active || "overview") + '<div class="app-main">' + inner + "</div></div></div>";
}

function side(active) {
  const item = (k, ic, label) => '<span' + (k === active ? ' class="on"' : "") + ">" + icon(ic) + label + "</span>";
  return '<div class="app-side"><div class="brandm"><img src="/brand/qlarity-logo-dark.png" alt="" width="906" height="326"></div>' +
    item("overview", "grid", "Overview") + item("trends", "chart", "Trends") + item("campaigns", "megaphone", "Campaigns") + item("leads", "funnel", "Lead status") +
    item("brands", "brands", "Brands") + "<small>Insights</small>" + item("ai", "spark", "Ask Qlarity") + item("alerts", "bell", "Alerts") + item("reports", "file", "Reports") + "</div>";
}

const kpi = (label, value, delta, dir) => '<div class="m-kpi"><b>' + label + "</b><strong>" + value + "</strong>" + (delta ? '<em class="' + (dir || "up") + '">' + delta + "</em>" : "") + "</div>";

/* two-series line chart (revenue vs spend), values in lakh */
function lineChart(a, b, labels) {
  const W = 520, H = 170, P = 26, max = Math.max.apply(null, a.concat(b)) * 1.12;
  const x = (i) => P + (i * (W - P * 2)) / (a.length - 1), y = (v) => H - 22 - (v / max) * (H - 40);
  const pts = (s) => s.map((v, i) => x(i).toFixed(1) + "," + y(v).toFixed(1)).join(" ");
  const grid = [0.25, 0.5, 0.75, 1].map((f) => '<line x1="' + P + '" x2="' + (W - P) + '" y1="' + y(max * f / 1.12).toFixed(1) + '" y2="' + y(max * f / 1.12).toFixed(1) + '" stroke="#EEF1F7"/>').join("");
  const area = "M" + x(0) + "," + (H - 22) + " L" + pts(a).replace(/ /g, " L") + " L" + x(a.length - 1) + "," + (H - 22) + " Z";
  return '<svg class="chart" viewBox="0 0 ' + W + " " + H + '"><defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#14213D" stop-opacity=".22"/><stop offset="1" stop-color="#14213D" stop-opacity="0"/></linearGradient></defs>' +
    grid + '<path d="' + area + '" fill="url(#ga)"/>' +
    '<polyline points="' + pts(a) + '" fill="none" stroke="#14213D" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>' +
    '<polyline points="' + pts(b) + '" fill="none" stroke="#FFB020" stroke-width="2.2" stroke-dasharray="5 4" stroke-linejoin="round" stroke-linecap="round"/>' +
    a.map((v, i) => '<circle cx="' + x(i).toFixed(1) + '" cy="' + y(v).toFixed(1) + '" r="3" fill="#fff" stroke="#14213D" stroke-width="2"/>').join("") +
    labels.map((l, i) => '<text x="' + x(i).toFixed(1) + '" y="' + (H - 4) + '" text-anchor="middle" font-size="10" fill="#94A3B8" font-family="Inter,sans-serif">' + l + "</text>").join("") + "</svg>";
}

/* vertical bars for two channels per month */
function barChart(series, labels) {
  const W = 300, H = 150, P = 14, n = labels.length, max = Math.max.apply(null, series[0].v.concat(series[1].v)) * 1.1, bw = 12, gw = (W - P * 2) / n;
  let s = "";
  labels.forEach((l, i) => {
    const cx = P + gw * i + gw / 2;
    series.forEach((se, k) => { const h = (se.v[i] / max) * (H - 34), xx = cx - bw - 1 + k * (bw + 2); s += '<rect x="' + xx.toFixed(1) + '" y="' + (H - 20 - h).toFixed(1) + '" width="' + bw + '" height="' + h.toFixed(1) + '" rx="3" fill="' + se.c + '"/>'; });
    s += '<text x="' + cx.toFixed(1) + '" y="' + (H - 5) + '" text-anchor="middle" font-size="10" fill="#94A3B8" font-family="Inter,sans-serif">' + l + "</text>";
  });
  return '<svg class="chart" viewBox="0 0 ' + W + " " + H + '">' + s + "</svg>";
}

const MONTHS = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];

/* A. Executive overview */
function executive() {
  return frame(
    '<div class="app-head"><h4>Overview · All brands</h4><span class="chip">1 – 30 Nov 2026</span><span class="chip">vs previous month</span></div>' +
    '<div class="m-kpis">' + kpi("Est. revenue", "₹31.4L", "▲ 11.7%") + kpi("Marketing spend", "₹8.40L", "▲ 5.0%") + kpi("Total leads", "2,940", "▲ 8.1%") + kpi("Qualified leads", "812", "▲ 13.2%") +
    kpi("CPL", "₹286", "▼ 2.9%", "up") + kpi("CPQL", "₹1,034", "▼ 7.2%", "up") + kpi("ROAS (est.)", "3.74×", "▲ 6.5%") + kpi("Lead → sale", "3.3%", "▲ 0.4 pt") + "</div>" +
    '<div class="m-row"><div class="m-card"><h5>Revenue vs spend (₹ lakh)<span class="lg"><span><i style="background:#14213D"></i>Est. revenue</span><span><i style="background:#FFB020"></i>Spend</span></span></h5>' +
    lineChart([18.2, 21.0, 22.4, 25.8, 28.1, 31.4], [6.1, 6.6, 7.0, 7.5, 8.0, 8.4], MONTHS) + "</div>" +
    '<div class="m-card"><h5>Channel performance</h5>' +
    '<table class="m-table"><thead><tr><th>Channel</th><th class="r">Spend</th><th class="r">QL</th><th class="r">CPQL</th></tr></thead><tbody>' +
    '<tr><td>Meta Ads</td><td class="r">₹5.10L</td><td class="r">520</td><td class="r">₹981</td></tr>' +
    '<tr><td>Google Ads</td><td class="r">₹3.30L</td><td class="r">292</td><td class="r">₹1,130</td></tr></tbody></table>' +
    '<div class="hbar"><span>Meta Ads</span><i style="width:100%"></i><em>2,050</em></div><div class="hbar"><span>Google Ads</span><i style="width:43%;background:#FFB020"></i><em>890</em></div>' +
    '<div class="tiny muted" style="margin-top:6px">Leads by channel</div></div></div>',
    { active: "overview", label: "Executive overview dashboard with illustrative data: revenue, spend, leads, qualified leads, CPL, CPQL, ROAS and channel performance" });
}

/* B. Marketing analytics */
const CAMPS = [
  ["Lead Gen · Brand A", "Meta", "₹2,40,000", "1,020", "₹235", "260", "₹923", "1.9%", "₹18.4", "ok"],
  ["Search · Brand terms", "Google", "₹1,60,000", "520", "₹308", "190", "₹842", "6.8%", "₹31.0", "ok"],
  ["Retargeting · Brand B", "Meta", "₹1,10,000", "420", "₹262", "118", "₹932", "2.6%", "₹14.2", "ok"],
  ["Video · Brand C", "Meta", "₹1,60,000", "610", "₹262", "142", "₹1,127", "1.1%", "₹9.8", "warn"],
  ["Performance Max", "Google", "₹1,70,000", "370", "₹459", "102", "₹1,667", "1.2%", "₹22.5", "bad"],
];
function marketing(compact) {
  const rows = CAMPS.map((c) => "<tr><td>" + c[0] + '</td><td>' + c[1] + '</td><td class="r">' + c[2] + '</td><td class="r">' + c[3] + '</td><td class="r">' + c[4] + '</td><td class="r">' + c[5] + '</td><td class="r"><span class="tag ' + c[9] + '">' + c[6] + '</span></td><td class="r">' + c[7] + '</td><td class="r">' + c[8] + "</td></tr>").join("");
  return frame(
    '<div class="app-head"><h4>Campaigns · Meta &amp; Google</h4><span class="chip">1 – 30 Nov 2026</span></div>' +
    '<div class="m-kpis">' + kpi("Ad spend", "₹8.40L") + kpi("Leads", "2,940") + kpi("CPL", "₹286") + kpi("CPQL", "₹1,034") + "</div>" +
    '<div class="m-card" style="margin-top:10px;overflow-x:auto"><h5>Campaign performance</h5><table class="m-table"><thead><tr><th>Campaign</th><th>Channel</th><th class="r">Spend</th><th class="r">Leads</th><th class="r">CPL</th><th class="r">QL</th><th class="r">CPQL</th><th class="r">CTR</th><th class="r">CPC</th></tr></thead><tbody>' + rows + "</tbody></table></div>",
    { active: "campaigns", compact, label: "Marketing analytics dashboard with illustrative data: campaign spend, leads, CPL, CPQL, CTR and CPC" });
}

/* C. Lead & sales analytics */
function leads(compact) {
  const f = [["Leads", 2940, "100%"], ["Contacted", 2410, "82%"], ["Qualified", 812, "28%"], ["Meeting / visit", 318, "11%"], ["Sales", 96, "3.3%"]];
  const st = [["Interested", 812, "ok"], ["Follow-up", 760, ""], ["Not reachable", 640, "warn"], ["Not interested", 632, ""], ["Junk", 96, "bad"]];
  return frame(
    '<div class="app-head"><h4>Lead status · All brands</h4><span class="chip">1 – 30 Nov 2026</span></div>' +
    '<div class="m-kpis">' + kpi("Qualified leads", "812") + kpi("Sales", "96") + kpi("Cost per sale", "₹8,750") + kpi("Median first call", "14 min") + "</div>" +
    '<div class="m-row"><div class="m-card"><h5>Lead → sale funnel</h5><div class="funnel">' +
    f.map((r) => "<div><span>" + r[0] + '</span><i style="width:' + Math.max(6, Math.round((r[1] / 2940) * 100)) + '%"></i><em>' + r[1].toLocaleString("en-IN") + "</em></div>").join("") + "</div></div>" +
    '<div class="m-card"><h5>Status distribution</h5>' +
    st.map((r) => '<div class="hbar"><span>' + r[0] + '</span><i style="width:' + Math.round((r[1] / 812) * 100) + "%;background:" + (r[2] === "ok" ? "#0E9F6E" : r[2] === "warn" ? "#E3A008" : r[2] === "bad" ? "#D92D20" : "#94A3B8") + '"></i><em>' + r[1] + "</em></div>").join("") + "</div></div>",
    { active: "leads", compact, label: "Lead and sales analytics with illustrative data: funnel, status distribution, qualified leads and sales" });
}

/* D. AI insights (a picture of Ask Qlarity, not a live chat) */
function ai() {
  return '<div class="chat" role="img" aria-label="Example of a question and answer in Ask Qlarity, with illustrative data">' +
    '<div class="chat-head" aria-hidden="true"><span class="icon grad">' + icon("spark") + "</span><b>Ask Qlarity</b>" + ILL + "</div>" +
    '<div class="chat-body" aria-hidden="true">' +
    '<div class="bubble me">Which marketing channel generates the most qualified leads?</div>' +
    '<div class="bubble ai"><b>Meta Ads</b> brought the most qualified leads in November: <b>520 of 812</b> (64%), at a cost per qualified lead of <b>₹981</b>. Google Ads brought 292 at ₹1,130.' +
    '<table><tr><td>Meta Ads · CPQL</td><td>₹981</td></tr><tr><td>Google Ads · CPQL</td><td>₹1,130</td></tr></table>' +
    '<span class="used">Looked up: totals by channel · 1 – 30 Nov 2026</span></div>' +
    '<div class="bubble me">Which campaigns need attention?</div>' +
    '<div class="bubble ai"><b>Performance Max</b> has the highest CPQL (₹1,667, 61% above average) with a 1.2% CTR. <b>Video · Brand C</b> is next at ₹1,127.<span class="used">Looked up: campaigns by CPQL · 1 – 30 Nov 2026</span></div>' +
    "</div>" +
    '<div class="chat-input" aria-hidden="true"><span>Ask about your data…</span><i>' + icon("send") + "</i></div></div>";
}

/* E. Multi-brand */
function brands(compact) {
  const B = [["Brand A Realty", "₹3.40L", "1,140", "352", "₹966", "₹14.4L", "4.22×"], ["Brand B Clinics", "₹2.60L", "1,050", "268", "₹970", "₹9.24L", "3.55×"], ["Brand C Academy", "₹2.40L", "750", "192", "₹1,250", "₹7.81L", "3.25×"]];
  return frame(
    '<div class="app-head"><h4>Brands · side by side</h4><span class="chip">1 – 30 Nov 2026</span></div>' +
    '<div class="m-card" style="overflow-x:auto"><table class="m-table"><thead><tr><th>Brand</th><th class="r">Spend</th><th class="r">Leads</th><th class="r">QL</th><th class="r">CPQL</th><th class="r">Est. revenue</th><th class="r">ROAS</th></tr></thead><tbody>' +
    B.map((b) => "<tr><td>" + b[0] + "</td>" + b.slice(1).map((v) => '<td class="r">' + v + "</td>").join("") + "</tr>").join("") +
    '<tr><td>Total (sum of brands)</td><td class="r"><b>₹8.40L</b></td><td class="r"><b>2,940</b></td><td class="r"><b>812</b></td><td class="r"><b>₹1,034</b></td><td class="r"><b>₹31.4L</b></td><td class="r"><b>3.74×</b></td></tr></tbody></table></div>' +
    '<div class="m-row"><div class="m-card"><h5>Spend vs est. revenue by brand (₹ lakh)<span class="lg"><span><i style="background:#14213D"></i>Revenue</span><span><i style="background:#FFB020"></i>Spend</span></span></h5>' +
    barChart([{ c: "#14213D", v: [14.35, 9.24, 7.81] }, { c: "#FFB020", v: [3.4, 2.6, 2.4] }], ["Brand A", "Brand B", "Brand C"]) + "</div>" +
    '<div class="m-card"><h5>Qualified leads share</h5><div class="hbar"><span>Brand A</span><i style="width:100%"></i><em>43%</em></div><div class="hbar"><span>Brand B</span><i style="width:76%;background:#FFB020"></i><em>33%</em></div><div class="hbar"><span>Brand C</span><i style="width:55%;background:#94A3B8"></i><em>24%</em></div></div></div>',
    { active: "brands", compact, label: "Multi-brand dashboard with illustrative data: spend, leads, qualified leads, CPQL, estimated revenue and ROAS per brand" });
}

/* small spark line for KPI tiles */
function spark(vals, color) {
  const W = 120, H = 34, max = Math.max.apply(null, vals), min = Math.min.apply(null, vals);
  const pts = vals.map((v, i) => ((i * W) / (vals.length - 1)).toFixed(1) + "," + (H - 4 - ((v - min) / (max - min || 1)) * (H - 8)).toFixed(1)).join(" ");
  return '<svg class="spark" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts + '" fill="none" stroke="' + (color || "#14213D") + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>';
}

module.exports = { executive, marketing, leads, ai, brands, spark, ILL };
