// Content of the marketing pages. Copy follows the Qlarity website brief; every product claim matches what the app does today
// (see CLAUDE.md). Integrations are marked Available / Via webhook or upload / Not available yet — never shown as connected when they aren't.
"use strict";
const { SIGNUP, LOGIN, esc, icon, iconBox, logoTile, ctaBand } = require("./layout");
const M = require("./mocks");

const trialBtn = (label, cta, cls) => '<a class="btn btn-primary' + (cls ? " " + cls : " btn-lg") + '" href="' + SIGNUP + '" data-cta="' + cta + '">' + (label || "Start Your Free Trial") + "</a>";
const demoBtn = (label, cta, cls) => '<a class="btn btn-ghost' + (cls ? " " + cls : " btn-lg") + '" href="/contact?topic=demo" data-cta="' + cta + '">' + (label || "Book a Demo") + "</a>";
const ticks = (list, cls) => '<ul class="ticks' + (cls ? " " + cls : "") + '">' + list.map((x) => "<li>" + x + "</li>").join("") + "</ul>";
const secHead = (eyebrow, title, text, opts) => '<div class="sec-head' + (opts && opts.left ? " left" : "") + ' reveal">' + (eyebrow ? '<span class="eyebrow' + (opts && opts.purple ? " purple" : "") + '">' + eyebrow + "</span>" : "") + "<h2>" + title + "</h2>" + (text ? "<p>" + text + "</p>" : "") + "</div>";
const pageHero = (eyebrow, title, text, extra) => '<section class="page-hero"><div class="wrap"><span class="eyebrow">' + eyebrow + "</span><h1>" + title + "</h1>" + (text ? '<p class="lead">' + text + "</p>" : "") + (extra || "") + "</div></section>";
/* questions and answers: shown on the page and, word for word, in its FAQPage data (answers are plain text) */
const qa = (list) => '<div class="faq">' + list.map((f) => "<details><summary>" + esc(f[0]) + '</summary><div class="a"><p>' + esc(f[1]) + "</p></div></details>").join("") + "</div>";
const qaSection = (eyebrow, title, list, alt) => '<section class="sec' + (alt ? " sec-alt" : "") + '" id="questions"><div class="wrap-narrow">' + secHead(eyebrow, title) + qa(list) +
  '<p class="center muted" style="margin-top:32px">More answers in the <a href="/faq">FAQ</a> and the <a href="/glossary">glossary</a>.</p></div></section>';
const PAGE_QA = {
  home: [
    ["What does Qlarity do?", "Qlarity connects Meta Ads and Google Ads with the leads in your CRM. For each brand and campaign it shows ad spend, leads, qualified leads, sales, cost per qualified lead and estimated ROAS in one dashboard."],
    ["What is the difference between CPL and CPQL?", "CPL is ad spend divided by all leads. CPQL is ad spend divided by qualified leads only. For example, ₹50,000 of spend that brings 200 leads has a CPL of ₹250; if 40 of them qualify, the CPQL is ₹1,250."],
    ["Can I see which Meta or Google campaign produced a sale?", "Yes, when the lead in your CRM carries its campaign name. Qlarity matches CRM leads to campaigns, and counts a sale when a lead reaches a status you have marked as a sale."],
    ["Does Qlarity replace my CRM?", "No. Your team keeps working in its CRM. Qlarity reads leads, statuses and call times from it and compares them with ad spend."],
    ["How do I start with Qlarity?", "Create an account, set up a workspace, then connect your ad accounts and CRM or upload a report. The first workspace has a 14-day free trial and needs no card."],
  ],
  platform: [
    ["What is a marketing business intelligence platform?", "It is software that combines advertising, CRM and sales data so that a business can measure results across all of them, rather than reading a separate report in each tool. Qlarity does this for companies that advertise to generate leads."],
    ["What data does Qlarity bring together?", "Ad spend and results from Meta Ads and Google Ads, leads with their statuses and call times from your CRM, and visits from an optional website tracking script."],
    ["What happens when data is missing?", "Qlarity shows N/A, never 0 or a guess. Revenue and ROAS use the deal value you set for each brand and are labelled as estimates."],
  ],
  features: [
    ["Which marketing metrics does Qlarity track?", "Spend, impressions, clicks, CTR, CPC, CPM, leads, CPL, qualified leads, CPQL, sales, cost per sale, estimated revenue, ROAS, speed to lead and lead leaks."],
    ["Which attribution models does Qlarity support?", "Five: first click, last click, linear, position-based (40/20/40) and time decay with a 7-day half-life."],
    ["Can Qlarity find leads that never reached the CRM?", "Yes. It flags paid leads that are missing from the CRM, WhatsApp leads with no campaign attached, and ad accounts that spend but aren't synced."],
    ["Can I export reports or receive alerts?", "Yes. Reports export to Excel, and alerts with daily and weekly reports can be sent to Telegram."],
  ],
  solutions: [
    ["How can an agency report on several clients?", "Keep one workspace per client. Each has its own data, currency, team and settings, and you switch between them with one login. The Agency plan includes up to 15 client workspaces."],
    ["What should a performance marketer check first?", "Compare CPL with CPQL for each campaign. A campaign with a low CPL and a high CPQL is bringing cheap leads that rarely qualify."],
    ["What can a CEO see without opening Ads Manager?", "Total ad spend, leads, qualified leads, sales, cost per sale and estimated revenue for each brand, along with trends over time."],
  ],
  integrations: [
    ["Does Qlarity integrate with TeleCRM?", "Yes, directly. Leads, statuses and call times sync on the schedule you choose, and several TeleCRM workspaces can feed one Qlarity workspace."],
    ["Can I connect a CRM that isn't listed?", "Yes. Any CRM that can send JSON to a webhook, or export CSV or Excel files, works with Qlarity. LeadSquared and Salesforce connect this way today."],
    ["What access does Qlarity need to Meta Ads?", "A Meta System User token with the ads_read permission. You can also upload Ads Manager reports without connecting an account."],
    ["Can an AI assistant read my Qlarity data?", "Yes. An assistant that supports MCP can connect to your workspace with an API key and answer questions about its data."],
  ],
};
const card = (ic, tone, title, text, more) => '<article class="card reveal">' + iconBox(ic, tone) + "<h3>" + title + "</h3><p>" + text + "</p>" + (more || "") + "</article>";

/* integrations: one list, used by the home page and /integrations */
const ST = { ok: '<span class="badge ok">Available</span>', via: '<span class="badge via">Via webhook or upload</span>', soon: '<span class="badge soon">Not available yet</span>' };
const INTEGRATIONS = [
  { cat: "Advertising Platforms", text: "Ad spend, impressions, clicks and results, synced on your schedule.", items: [
    ["meta", "Meta Ads", "ok", "Facebook and Instagram campaigns, ad sets and ads: spend, reach, clicks, CTR, CPC, CPM and lead results. Sync through the Marketing API or upload Ads Manager reports."],
    ["googleads", "Google Ads", "ok", "Search, Performance Max, Display and YouTube campaigns synced at campaign level, including accounts under a manager (MCC) account."],
    ["linkedin", "LinkedIn Ads", "soon", "Ad spend sync isn't available. LinkedIn visits can already be tracked as a source in attribution, with costs entered by hand."],
    [null, "Microsoft Advertising", "soon", "Ad spend sync isn't available. Microsoft Ads clicks are recognised by the website tracking script for attribution.", "megaphone"]] },
  { cat: "CRM & Sales Platforms", text: "Leads, statuses, owners and first-call times, matched to the ads that brought them.", items: [
    ["telecrm", "TeleCRM", "ok", "Direct sync of leads, statuses and call times on your schedule. Several TeleCRM workspaces can feed one Qlarity workspace."],
    ["hubspot", "HubSpot", "ok", "Direct sync of contacts with lead status, owner, UTM campaign and created date."],
    ["zoho", "Zoho CRM", "ok", "Direct sync of leads into Qlarity with your API token."],
    ["leadsquared", "LeadSquared", "via", "Send leads through the Qlarity webhook (for example with n8n), or upload an export."],
    ["salesforce", "Salesforce", "via", "Send leads through the Qlarity webhook, or upload an export."],
    [null, "Any other CRM", "via", "Any CRM that can send JSON or export CSV / Excel works with the webhook or file upload.", "users"]] },
  { cat: "Data Sources", text: "Bring in data that doesn't come from an API.", items: [
    [null, "CSV & Excel upload", "ok", "Upload Meta reports and CRM exports in any column layout; Qlarity finds the columns by name.", "upload"],
    [null, "Website tracking", "ok", "A first-party script that records visits and sources so leads can be attributed across channels.", "globe"],
    ["googlesheets", "Google Sheets", "soon", "A Google Sheets connector isn't available yet. Export the sheet as CSV or Excel and upload it."]] },
  { cat: "Automation & APIs", text: "Flexible ways to move data in and insights out.", items: [
    [null, "REST webhook", "ok", "Push leads as JSON with a workspace push key; new leads are added and existing ones updated.", "webhook"],
    ["n8n", "n8n", "ok", "A ready-made n8n workflow sends TeleCRM leads to Qlarity; adapt it for other sources."],
    ["zapier", "Zapier & Make", "via", "Use a Zapier or Make HTTP step to post leads to the Qlarity webhook."],
    ["telegram", "Telegram alerts", "ok", "Alerts, daily and weekly reports and the AI morning digest, sent to the person you choose."],
    ["anthropic", "AI providers", "ok", "Ask Qlarity runs on your workspace's own AI provider: Anthropic, OpenAI, Google Gemini or an OpenAI-compatible service."],
    [null, "MCP for AI assistants", "ok", "Connect an MCP-capable AI assistant to your workspace with an API key, to ask questions about your data.", "code"]] },
];
const intCard = (it) => '<article class="int' + (it[2] === "soon" ? " dim" : "") + ' reveal"><div class="int-top">' + logoTile(it[0], it[1], it[4]) + "<h4>" + it[1] + "</h4>" + ST[it[2]] + "</div><p>" + it[3] + "</p></article>";

/* ================= HOME ================= */
function home() {
  const kpis = [
    ["Total revenue", "₹31.4L", "Estimated from your deal values", [18, 21, 22, 26, 28, 31]],
    ["Marketing spend", "₹8.40L", "Meta + Google", [6.1, 6.6, 7, 7.5, 8, 8.4], "#FFB020"],
    ["Total leads", "2,940", "From your CRM", [2100, 2300, 2450, 2600, 2720, 2940]],
    ["Qualified leads", "812", "Your qualified statuses", [540, 590, 640, 690, 717, 812]],
    ["Cost per lead", "₹286", "Spend ÷ leads", [290, 287, 286, 288, 294, 286], "#FFB020"],
    ["Cost per qualified lead", "₹1,034", "Spend ÷ qualified leads", [1130, 1119, 1094, 1087, 1116, 1034], "#FFB020"],
    ["Customer acquisition cost", "₹8,750", "Spend ÷ sales", [9600, 9400, 9200, 9050, 9100, 8750], "#FFB020"],
    ["Return on ad spend", "3.74×", "Est. revenue ÷ spend", [2.98, 3.18, 3.2, 3.44, 3.51, 3.74]],
    ["Conversion rate", "3.3%", "Leads that became sales", [2.6, 2.7, 2.8, 3.0, 2.9, 3.3]],
    ["Marketing ROI", "274%", "(Est. revenue − spend) ÷ spend", [198, 218, 220, 244, 251, 274]],
  ];
  const personas = [
    ["crown", "", "CEOs & Business Owners", "Understand overall business performance, revenue trends, marketing efficiency and growth opportunities.", "ceos"],
    ["megaphone", "purple", "Marketing Heads & Managers", "Monitor campaigns, compare channels, evaluate marketing ROI and improve performance.", "marketing-teams"],
    ["rocket", "", "Performance Marketers", "Track advertising metrics, lead quality, CPL, CPQL and campaign-level results.", "performance-marketers"],
    ["agency", "purple", "Digital Marketing Agencies", "Manage multiple clients, consolidate reports and demonstrate campaign performance.", "agencies"],
    ["analyst", "", "Business & Data Analysts", "Explore business data, identify trends and generate meaningful reports.", "analysts"],
  ];
  const chips = (keys) => '<div class="logo-row">' + keys.map((k) => '<span class="logo-chip">' + logoTile(k[0], k[1], k[2]) + k[1] + "</span>").join("") + "</div>";
  return [
    '<section class="hero"><div class="wrap"><div class="hero-in">',
    '<span class="pill-tag"><b>NEW</b>AI-powered marketing, sales &amp; business analytics</span>',
    '<h1>Your Business. Your Data. <span class="grad-text">Complete Clarity.</span></h1>',
    '<p class="lead">Bring your marketing, advertising, sales and business data together in one intelligent platform. Track performance, uncover meaningful insights and make smarter decisions with AI-powered analytics.</p>',
    '<div class="hero-cta">' + trialBtn(null, "hero_trial") + demoBtn(null, "hero_demo") + "</div>",
    '<p class="hero-note">One platform to measure, analyse and understand your entire business performance.</p>',
    '</div><div class="hero-visual reveal">' + M.executive() + "</div></div></section>",

    '<section class="sec-sm"><div class="wrap"><p class="center small muted" style="margin-bottom:18px;font-weight:600">Connects with the platforms you already use</p>' +
      chips([["meta", "Meta Ads"], ["googleads", "Google Ads"], ["telecrm", "TeleCRM"], ["hubspot", "HubSpot"], ["zoho", "Zoho CRM"], [null, "Webhook & API", "webhook"], [null, "CSV & Excel", "upload"]]) + "</div></section>",

    '<section class="sec sec-alt" id="problem"><div class="wrap"><div class="split"><div class="reveal">',
    '<span class="eyebrow">The problem</span><h2>Your Business Generates Data. But Are You Getting the Full Picture?</h2>',
    '<p class="lead">Your data is everywhere. Your insights shouldn\'t be. From advertising platforms and CRM systems to sales reports and business spreadsheets, understanding the complete picture can be challenging.</p></div>',
    '<div class="grid reveal" style="gap:12px">' + ["Disconnected data across multiple platforms.", "Limited visibility into actual marketing performance.", "Difficulty connecting leads with sales and revenue.", "Time-consuming manual reporting.", "Decisions made without complete business insights."]
      .map((t) => '<div class="pain"><span class="x">' + icon("x") + "</span><p>" + t + "</p></div>").join("") +
    '<div class="callout">' + iconBox("check") + "Qlarity brings your data together, giving you the clarity to move forward.</div></div></div></div></section>",

    '<section class="sec" id="capabilities"><div class="wrap">' + secHead("Product", "Everything Connected. Everything Clear.", "Qlarity transforms scattered business data into meaningful insights through unified analytics, intelligent reporting and AI-powered analysis.") +
    '<div class="grid g4">' +
    card("bars", "", "Marketing Analytics", "Monitor advertising spend, campaign performance, leads, conversions and channel efficiency.", '<a class="link-arrow small" href="/features#marketing">Learn more</a>') +
    card("funnel", "purple", "Sales &amp; Lead Analytics", "Understand lead quality, sales pipelines, conversion rates and customer acquisition.", '<a class="link-arrow small" href="/features#leads">Learn more</a>') +
    card("layers", "", "Business Intelligence", "Get a centralized view of business performance across brands, teams and business units.", '<a class="link-arrow small" href="/features#business">Learn more</a>') +
    card("spark", "purple", "AI-Powered Insights", "Discover trends, identify performance gaps and understand your data through intelligent analysis.", '<a class="link-arrow small" href="/features#ai">Learn more</a>') +
    "</div></div></section>",

    '<section class="sec sec-alt" id="metrics"><div class="wrap">' + secHead("Key metrics", "See the Numbers That Drive Your Business.", "Get a complete view of your business performance through meaningful KPIs, calculated the same way everywhere in Qlarity.") +
    '<div class="grid g5">' + kpis.map((k) => '<div class="kpi-tile reveal"><div class="k-lbl">' + k[0] + '</div><div class="k-val">' + k[1] + '</div><div class="k-sub">' + k[2] + "</div>" + M.spark(k[3], k[4]) + "</div>").join("") + "</div>" +
    '<p class="note-box center">Illustrative figures. Metric availability depends on connected data sources and configuration: revenue, ROAS and ROI use the deal value you set for each brand and are always shown as estimates.</p></div></section>',

    '<section class="sec" id="ai"><div class="wrap"><div class="split"><div class="reveal">',
    '<span class="eyebrow purple">AI analytics</span><h2>Don\'t Just Look at Data. Understand It.</h2>',
    '<p class="lead">Turn complex reports into clear business insights. Qlarity\'s AI-powered analysis helps you explore your data, understand performance changes and identify opportunities.</p>',
    '<h3 style="margin-top:28px;font-size:1.05rem">Ask Questions. Get Insights. Make Better Decisions.</h3>',
    '<ul class="q-list">' + ["Which marketing channel generates the most qualified leads?", "Which campaign has the highest acquisition cost?", "Why did our cost per lead increase this month?", "Which brand generated the highest revenue?", "How does this month's performance compare with last month?", "Which campaigns need immediate attention?"]
      .map((q) => "<li>" + icon("chat") + q + "</li>").join("") + "</ul>",
    '<p class="small muted" style="margin-top:16px">Ask Qlarity answers from your workspace\'s own data and shows what it looked up. It runs on the AI provider your workspace owner connects.</p>',
    '<div class="hero-cta" style="justify-content:flex-start;margin-top:22px"><a class="btn btn-dark" href="/features#ai" data-cta="home_ai">Explore AI-Powered Analytics</a></div></div>',
    '<div class="reveal">' + M.ai() + "</div></div></div></section>",

    '<section class="sec sec-alt" id="how-it-works"><div class="wrap">' + secHead("How it works", "From Scattered Data to Clear Decisions.") + '<div class="steps">' +
    [["Connect Your Data", "Bring together your advertising platforms, CRM systems and business data sources."], ["Centralize Your Information", "Organize your data in one unified analytics environment."], ["Analyse Your Performance", "Explore reports, track KPIs and understand what's happening across your business."], ["Discover Intelligent Insights", "Use AI-powered analysis to identify patterns, trends and performance gaps."], ["Make Smarter Decisions", "Turn insights into actions that improve business performance."]]
      .map((s, i) => '<div class="step reveal"><span class="num">0' + (i + 1) + "</span><h3>" + s[0] + "</h3><p>" + s[1] + "</p></div>").join("") + "</div></div></section>",

    '<section class="sec" id="who"><div class="wrap">' + secHead("Who it's for", "Built for Every Decision-Maker.", "One platform, with the view each role needs.") +
    '<div class="grid g3">' + personas.map((p) => '<article class="card persona reveal">' + iconBox(p[0], p[1]) + "<h3>" + p[2] + "</h3><p>" + p[3] + '</p><a class="link-arrow small" href="/solutions#' + p[4] + '">See how</a></article>').join("") +
    '<article class="card reveal" style="background:var(--navy);border-color:var(--navy)"><span class="icon grad">' + icon("arrow") + '</span><h3 style="color:#fff">Not sure where to start?</h3><p style="color:#A9B6CC">Tell us about your business and we\'ll show you the views that matter to you.</p><a class="link-arrow small" style="color:#FFB020" href="/contact?topic=demo">Book a demo</a></article>' +
    "</div></div></section>",

    '<section class="sec sec-alt" id="integrations"><div class="wrap">' + secHead("Integrations", "Your Data. Your Platforms. One Connected View.", "Bring your business data together from the platforms you already use.") +
    '<div class="grid g3">' +
    '<div class="card reveal"><h3 style="margin-top:0">Marketing</h3><p>Ad spend and results, synced on your schedule.</p><div class="logo-row" style="justify-content:flex-start;margin-top:16px">' + [["meta", "Meta Ads"], ["googleads", "Google Ads"]].map((k) => '<span class="logo-chip">' + logoTile(k[0], k[1]) + k[1] + "</span>").join("") + "</div></div>" +
    '<div class="card reveal"><h3 style="margin-top:0">CRM &amp; Sales</h3><p>Direct sync, or any CRM through the webhook or a file upload.</p><div class="logo-row" style="justify-content:flex-start;margin-top:16px">' + [["telecrm", "TeleCRM"], ["hubspot", "HubSpot"], ["zoho", "Zoho CRM"]].map((k) => '<span class="logo-chip">' + logoTile(k[0], k[1]) + k[1] + "</span>").join("") + "</div></div>" +
    '<div class="card reveal"><h3 style="margin-top:0">Data &amp; Automation</h3><p>Files, webhooks and automation tools.</p><div class="logo-row" style="justify-content:flex-start;margin-top:16px">' + [[null, "CSV & Excel", "upload"], [null, "Webhook & API", "webhook"], ["n8n", "n8n"]].map((k) => '<span class="logo-chip">' + logoTile(k[0], k[1], k[2]) + k[1] + "</span>").join("") + "</div></div>" +
    '</div><div class="center" style="margin-top:32px"><a class="link-arrow" href="/integrations" data-cta="home_integrations">Explore Integrations</a></div></div></section>',

    '<section class="sec" id="dashboard"><div class="wrap">' + secHead("The product", "Complete Visibility. Without the Reporting Chaos.", "Monitor your business performance without switching between multiple platforms. Explore performance across marketing, sales, revenue and business operations with intuitive visualizations and customizable reporting.") +
    '<div class="grid g2"><div class="reveal">' + M.marketing(true) + '</div><div class="reveal">' + M.leads(true) + "</div></div>" +
    '<div class="center" style="margin-top:36px">' + trialBtn("Experience Qlarity", "home_experience") + "</div></div></section>",

    qaSection("Questions", "What People Ask About Qlarity.", PAGE_QA.home, true),
    ctaBand("Make Every Business Decision Count.", "Stop switching between disconnected reports. Start understanding your data with unified analytics and AI-powered intelligence.", { alt: true }),
  ].join("\n");
}

/* ================= PLATFORM ================= */
function platform() {
  const eco = [
    ["plug", "", "Data Integration", "Connect advertising, CRM, sales and business data.", ["Meta Ads and Google Ads synced on your schedule", "TeleCRM, HubSpot and Zoho CRM direct sync", "Webhook and CSV / Excel upload for everything else", "First-party website tracking for attribution"]],
    ["db", "purple", "Data Management", "Bring information together and organize it for meaningful analysis.", ["Each workspace's data kept separate and private", "Brand rules map every campaign to the right brand", "Repeat and duplicate leads detected, not double-counted", "Data checks flag gaps before they reach a report"]],
    ["chart", "", "Analytics & Reporting", "Track KPIs, compare performance and understand business outcomes.", ["Overview, trends, campaigns, ad sets and ads", "Lead status, qualified leads and speed-to-lead (TAT)", "Daily and month-to-date brand reports", "Report builder and branded Excel export"]],
    ["spark", "purple", "AI Intelligence", "Explore trends, ask questions and discover insights from your data.", ["Ask Qlarity: questions in plain language, answered from your data", "AI morning digest of yesterday's performance", "Campaign suggestions on the Campaigns page", "Uses the AI provider your workspace owner connects"]],
    ["compass", "", "Decision Support", "Use data-backed insights to prioritize business actions.", ["Alerts when CPL or CPQL rises, leads drop or spend runs without leads", "Budget pacing and what-if scale planning", "Lead leaks: leads not contacted or not matched", "Five attribution models across channels"]],
  ];
  return [
    pageHero("Platform", "One Platform. Complete Business Intelligence.", "Qlarity connects your business data, simplifies complex reporting and transforms information into actionable intelligence. Understand what's happening, why it's happening and where to focus next.",
      '<div class="hero-cta">' + trialBtn(null, "platform_trial") + demoBtn(null, "platform_demo") + "</div>"),
    '<section class="sec"><div class="wrap">' + secHead("The Qlarity ecosystem", "Your Entire Business. One Intelligent Workspace.") +
    '<div class="grid g3">' + eco.map((e) => card(e[0], e[1], e[2], e[3], ticks(e[4], e[1]))).join("") +
    '<article class="card reveal" style="display:flex;flex-direction:column;justify-content:center;background:var(--bg)"><h3 style="margin-top:0">See it with your own data</h3><p>Connect a data source in minutes and explore the platform free.</p><div style="margin-top:18px">' + trialBtn(null, "platform_eco_trial", "btn-sm") + "</div></article>" +
    "</div></div></section>",
    '<section class="sec sec-alt"><div class="wrap"><div class="split"><div class="reveal"><span class="eyebrow">Platform benefits</span><h2>Everything You Need to Understand Performance.</h2>' +
    ticks(["Unified data visibility.", "Centralized reporting.", "Cross-channel performance analysis.", "Brand-wise and business-wise insights.", "Custom KPI monitoring.", "AI-assisted data analysis.", "Simplified reporting workflows."]) +
    '</div><div class="reveal">' + M.executive() + "</div></div></div></section>",
    '<section class="sec"><div class="wrap"><div class="grid g3">' +
    card("shield", "", "Private by design", "Every query is scoped to your workspace, and tokens are stored encrypted in a vault — never in your browser or reports.") +
    card("users", "purple", "Built for teams", "Invite colleagues as viewers, editors or admins. Personal view settings stay with each login.") +
    card("clock", "", "Your working hours", "Speed-to-lead is measured in your working hours, in your time zone, with holidays skipped.") +
    "</div></div></section>",
    qaSection("Questions", "About the Platform.", PAGE_QA.platform, false),
    ctaBand("See Your Business Beyond the Numbers.", "Bring your data together and discover a clearer way to manage performance.", { alt: true }),
  ].join("\n");
}

/* ================= FEATURES ================= */
function features() {
  const kpiBoard = '<div class="grid g3" style="gap:12px">' + [["CPL", "₹286"], ["CPQL", "₹1,034"], ["CTR", "2.4%"], ["Qualified leads", "812"], ["ROAS (est.)", "3.74×"], ["First call (median)", "14 min"]]
    .map((k) => '<div class="kpi-tile"><div class="k-lbl">' + k[0] + '</div><div class="k-val">' + k[1] + "</div></div>").join("") + '</div><div style="margin-top:12px">' + M.ILL + "</div>";
  const row = (id, rev, eyebrow, h, lead, list, visual, note) => '<div class="split' + (rev ? " rev" : "") + '" id="' + id + '" style="scroll-margin-top:96px"><div class="reveal"><span class="eyebrow' + (rev ? " purple" : "") + '">' + eyebrow + "</span><h2>" + h + '</h2><p class="lead">' + lead + "</p>" + ticks(list, rev ? "purple two" : "two") + (note ? '<p class="note-box">' + note + "</p>" : "") + '</div><div class="reveal">' + visual + "</div></div>";
  return [
    pageHero("Features", "Powerful Analytics. Intelligent Insights. Better Decisions.", "Everything you need to understand performance, measure outcomes and turn business data into actionable intelligence.",
      '<div class="hero-cta">' + trialBtn(null, "features_trial") + demoBtn(null, "features_demo") + "</div>"),
    '<section class="sec"><div class="wrap">',
    row("marketing", false, "Marketing Analytics", "Know What's Working Across Your Marketing Channels.", "Track advertising performance across connected platforms, down to campaign, ad set and ad.",
      ["Advertising spend.", "Impressions and clicks.", "CTR, CPC and CPM.", "Leads and conversions.", "CPL and CPQL.", "Campaign and channel comparisons."], M.marketing()),
    row("leads", true, "Lead & Sales Analytics", "Connect Marketing Activity with Sales Outcomes.", "Understand what happens after a lead enters your business — matched back to the ad that brought it.",
      ["Lead source tracking.", "Lead qualification.", "Lead status analysis.", "Sales pipeline visibility.", "Lead-to-customer conversion.", "Customer acquisition metrics."], M.leads()),
    row("business", false, "Revenue & Business Analytics", "Understand the Business Impact of Your Decisions.", "Get visibility into business performance beyond advertising metrics.",
      ["Revenue analysis.", "Brand-wise performance.", "Sales trends.", "Business unit comparisons.", "Customer acquisition costs.", "ROI and ROAS analysis."], M.executive(),
      "Revenue is estimated from the sales you mark and the deal value you set for each brand, and is always labelled as an estimate."),
    row("ai", true, "AI-Powered Analytics", "Let Your Data Answer Your Questions.", "Explore business performance with AI-assisted analysis that works from your own numbers.",
      ["Ask questions about connected data.", "Generate performance summaries.", "Identify unusual performance changes.", "Discover trends and patterns.", "Explore optimization opportunities.", "Understand complex metrics through simple explanations."], M.ai(),
      "Ask Qlarity uses the AI provider your workspace owner connects (Anthropic, OpenAI, Google Gemini or an OpenAI-compatible service). Unusual changes are flagged by Qlarity's alerts, which can also send an AI morning digest to Telegram."),
    row("dashboards", false, "Custom Dashboards", "Your Business. Your Metrics. Your Dashboard.", "Focus on the KPIs that matter to your business.",
      ["KPI-based dashboards.", "Campaign-level reporting.", "Brand-wise performance views.", "Custom date ranges.", "Performance comparisons.", "Visual reports and charts."], kpiBoard),
    row("multi-brand", true, "Multi-Brand Analytics", "Manage Multiple Brands Without Multiple Reports.", "Bring different brands and business units into a unified reporting environment. Compare performance, track budgets and understand which areas are contributing to business growth.",
      ["Brand rules map campaigns to brands.", "Totals are the sum of your brands.", "Unmapped spend shown separately.", "Brand-wise targets and reports.", "One workspace per client for agencies.", "Switch workspaces in one click."], M.brands()),
    "</div></section>",
    qaSection("Questions", "About the Features.", PAGE_QA.features, false),
    ctaBand("Everything You Need to Make Data-Driven Decisions.", "Start understanding your business with Qlarity.", { alt: true }),
  ].join("\n");
}

/* ================= SOLUTIONS ================= */
function solutions() {
  const P = [
    { id: "ceos", ic: "crown", name: "CEOs & Business Owners", h: "See the Bigger Picture. Lead with Confidence.", lead: "Get a consolidated view of business performance without going through multiple reports.",
      problems: ["Reports arrive late, from several teams, each with its own numbers.", "Marketing spend is visible, but what it brings in isn't.", "Comparing brands or business units takes days of spreadsheet work."],
      caps: ["One overview of spend, leads, qualified leads, sales and estimated revenue", "Brand-by-brand comparison with totals that always add up", "An AI morning digest of yesterday's performance"],
      benefits: ["Monitor overall business performance.", "Understand revenue and growth trends.", "Compare brand and business unit performance.", "Evaluate marketing efficiency.", "Make informed business decisions."],
      visual: M.executive(), cta: "Explore Business Analytics", topic: "Business Intelligence" },
    { id: "marketing-teams", ic: "megaphone", name: "Marketing Heads & Managers", h: "Connect Marketing Performance with Business Growth.", lead: "Get a complete view of campaign performance and marketing outcomes.",
      problems: ["Ad platforms report leads; the sales team reports something else.", "Budgets are tracked in one place, lead quality in another.", "Proving marketing ROI to leadership is slow and manual."],
      caps: ["Meta and Google spend next to CRM leads and qualified leads", "Brand budgets, targets and pacing", "Alerts when CPL or CPQL rises or leads drop"],
      benefits: ["Monitor marketing budgets.", "Compare advertising channels.", "Track qualified leads.", "Analyse CPL and CPQL.", "Evaluate campaign performance.", "Understand marketing ROI."],
      visual: M.brands(), cta: "Explore Marketing Analytics", topic: "Marketing Performance Analytics" },
    { id: "performance-marketers", ic: "rocket", name: "Performance Marketers", h: "Every Campaign. Every Metric. Complete Visibility.", lead: "Move beyond basic advertising reports and understand campaign performance in depth.",
      problems: ["Cheap leads that never convert look like your best campaigns.", "Switching between Ads Manager, Google Ads and the CRM to answer one question.", "Creative fatigue and overspend are spotted too late."],
      caps: ["CPL and CPQL by campaign, ad set and ad", "Leads matched to the exact ad that brought them", "Creative fatigue, budget pacing and guardrail checks"],
      benefits: ["Campaign-level analysis.", "Advertising spend tracking.", "Lead performance monitoring.", "CPL and CPQL analysis.", "Channel comparisons.", "Performance trend analysis."],
      visual: M.marketing(), cta: "Explore Campaign Analytics", topic: "Marketing Performance Analytics" },
    { id: "agencies", ic: "agency", name: "Digital Marketing Agencies", h: "Manage More Clients. Simplify Your Reporting.", lead: "Bring client performance data into a centralized reporting environment.",
      problems: ["Every client needs its own report, built by hand each week.", "Client data must stay separate — and secure.", "Showing lead quality, not just lead volume, is hard to prove."],
      caps: ["One workspace per client, each with its own data, currency and team", "Switch between clients in one click", "Brand reports and branded Excel exports ready to share"],
      benefits: ["Multi-client reporting.", "Campaign performance analysis.", "Consolidated dashboards.", "Client-wise KPI monitoring.", "Simplified performance reporting.", "Better visibility into campaign outcomes."],
      visual: agencyMock(), cta: "Explore Agency Analytics", topic: "Multi-Brand / Multi-Client Reporting" },
    { id: "analysts", ic: "analyst", name: "Business & Data Analysts", h: "Turn Complex Data into Meaningful Insights.", lead: "Make business data easier to explore, understand and communicate.",
      problems: ["Data arrives in different formats from every platform.", "Definitions differ between reports, so numbers never match.", "Building the same report again every week."],
      caps: ["Every lead with all its CRM columns, searchable and filterable", "One set of definitions for CPL, CPQL, TAT and more", "Report builder, column customizer and Excel export"],
      benefits: ["Centralized data analysis.", "KPI tracking.", "Performance comparisons.", "Trend identification.", "Data visualization.", "AI-assisted insights."],
      visual: M.leads(), cta: "Explore Data Analytics", topic: "AI-Powered Data Analysis" },
  ];
  return [
    pageHero("Solutions", "Clear Insights for Every Business Role.", "Whether you're managing a company, leading a marketing team or handling multiple client accounts, Qlarity helps you understand performance with clarity.",
      '<div class="jump">' + P.map((p) => '<a href="#' + p.id + '">' + p.name + "</a>").join("") + "</div>"),
    '<section class="sec"><div class="wrap">' + P.map((p, i) => '<div class="split persona-block' + (i % 2 ? " rev" : "") + '" id="' + p.id + '"><div class="reveal">' +
      iconBox(p.ic, i % 2 ? "purple" : "") + '<span class="eyebrow' + (i % 2 ? " purple" : "") + '" style="display:block;margin-top:16px">' + p.name + "</span><h2>" + p.h + '</h2><p class="lead">' + p.lead + "</p>" +
      '<div class="sub-h">The challenge</div><ul class="problems">' + p.problems.map((x) => "<li>" + x + "</li>").join("") + "</ul>" +
      '<div class="sub-h">How Qlarity helps</div>' + ticks(p.caps, i % 2 ? "purple" : "") +
      '<div class="sub-h">Key benefits</div><p class="muted" style="margin-top:10px">' + p.benefits.map((b) => b.replace(/\.$/, "")).join(" · ") + "</p>" +
      '<div class="hero-cta" style="justify-content:flex-start;margin-top:24px"><a class="btn btn-dark" href="/contact?topic=' + encodeURIComponent(p.topic) + '" data-cta="sol_' + p.id + '">' + p.cta + "</a>" + trialBtn("Start Free Trial", "sol_trial_" + p.id, "btn-ghost") + "</div>" +
      '</div><div class="reveal">' + p.visual + "</div></div>").join("") + "</div></section>",
    qaSection("Questions", "Answers for Each Role.", PAGE_QA.solutions, false),
    ctaBand("Whatever Your Role, Make Better Decisions with Data.", "Discover what Qlarity can do for your business.", { alt: true }),
  ].join("\n").replace(/class="btn btn-primary btn-ghost"/g, 'class="btn btn-ghost"');
}
function agencyMock() {
  const C = [["Client · Realty group", "3 brands", "₹1,020", "ok", "On track"], ["Client · Clinic chain", "2 brands", "₹1,310", "warn", "CPQL up 18%"], ["Client · EdTech", "1 brand", "₹880", "ok", "On track"], ["Client · D2C skincare", "4 brands", "₹1,540", "bad", "Spend, 0 leads"]];
  return '<div class="frame compact" role="img" aria-label="Agency workspace list with illustrative data"><div class="frame-bar" aria-hidden="true"><i></i><i></i><i></i><span class="url">getqlarity.online/app</span>' + M.ILL + '</div><div class="app" aria-hidden="true"><div class="app-main">' +
    '<div class="app-head"><h4>Your client workspaces</h4><span class="chip">This month</span></div><div class="m-card"><table class="m-table"><thead><tr><th>Workspace</th><th>Brands</th><th class="r">CPQL</th><th class="r">Status</th></tr></thead><tbody>' +
    C.map((c) => "<tr><td>" + c[0] + "</td><td>" + c[1] + '</td><td class="r">' + c[2] + '</td><td class="r"><span class="tag ' + c[3] + '">' + c[4] + "</span></td></tr>").join("") +
    '</tbody></table></div><div class="m-kpis" style="margin-top:10px">' + ["4 clients", "10 brands", "1 login", "Separate data"].map((t) => '<div class="m-kpi"><strong style="font-size:14px">' + t + "</strong></div>").join("") + "</div></div></div></div>";
}

/* ================= INTEGRATIONS ================= */
function integrations() {
  return [
    pageHero("Integrations", "All Your Business Data. Connected in One Place.", "Connect your marketing, sales and business platforms to build a unified view of performance.",
      '<div class="jump" style="margin-top:26px"><span class="badge ok">Available</span><span class="badge via">Via webhook or upload</span><span class="badge soon">Not available yet</span></div>'),
    '<section class="sec"><div class="wrap">' + INTEGRATIONS.map((c) => '<div class="int-cat"><h3>' + c.cat + "</h3><p>" + c.text + '</p><div class="int-grid">' + c.items.map(intCard).join("") + "</div></div>").join("") +
    '<p class="note-box">"Available" means Qlarity connects to it today. "Via webhook or upload" means you send the data through the Qlarity webhook (for example from n8n, Zapier or Make) or upload an export. "Not available yet" integrations can\'t be connected today.</p></div></section>',
    '<section class="sec sec-alt"><div class="wrap"><div class="split"><div class="reveal"><span class="eyebrow">Why connect</span><h2>Your Data Works Better Together.</h2><p class="lead">When ads, leads and sales sit in one place, every number tells the same story.</p>' +
    ticks(["Centralized data visibility.", "Reduced manual reporting.", "Cross-platform performance analysis.", "Connected marketing and sales data.", "Consistent reporting workflows."]) +
    '</div><div class="reveal">' + M.leads() + "</div></div></div></section>",
    qaSection("Questions", "About Connecting Your Data.", PAGE_QA.integrations, false),
    ctaBand("Your Data Works Better Together.", "Connect your platforms and bring clarity to your business performance.", { primary: "Explore Qlarity" }),
  ].join("\n");
}

/* ================= PRICING ================= */
/* Prices are the existing published ones (Growth = "Growth Brand", Agency = "Performance Agency"); Business = the existing custom-quote plan.
   Starter had no published price, so it shows "Pricing on request". Yearly = the existing per-month price when billed yearly. */
function pricingPlans() {
  return [
    { name: "Starter", for: "For individuals and small businesses.", price: "On request", word: true, note: "Talk to us about Starter pricing", cta: ["Start Free Trial", SIGNUP, "price_starter"],
      list: ["Essential analytics dashboards.", "Core performance metrics: spend, leads, CPL, CPQL.", "Basic reporting.", "Limited data connections.", "Standard reporting access."] },
    { name: "Growth", pop: true, for: "For growing businesses and marketing teams.", m: "₹14,999", y: "₹11,999", mNote: "per month + GST, billed monthly", yNote: "per month + GST, billed yearly (₹1,43,988)", cta: ["Choose Growth", "/contact?topic=" + encodeURIComponent("Plan: Growth"), "price_growth"],
      list: ["Advanced analytics dashboards.", "Marketing and lead performance.", "1 brand workspace.", "Up to 3 connected ad accounts (Meta &amp; Google).", "Performance comparisons.", "Custom KPI tracking.", "AI-powered insights with your AI provider.", "Email support."] },
    { name: "Business", for: "For businesses managing multiple brands and teams.", price: "Custom", word: true, note: "Custom quote for your volume", cta: ["Choose Business", "/contact?topic=" + encodeURIComponent("Plan: Business"), "price_business"],
      list: ["Multi-brand analytics.", "Advanced reporting.", "Business performance visibility.", "Unlimited workspaces and brands.", "AI-assisted data analysis.", "Team roles: viewer, editor, admin.", "Dedicated account manager."] },
    { name: "Agency", for: "For agencies managing multiple clients.", m: "₹34,999", y: "₹27,999", mNote: "per month + GST, billed monthly", yNote: "per month + GST, billed yearly (₹3,35,988)", cta: ["Choose Agency", "/contact?topic=" + encodeURIComponent("Plan: Agency"), "price_agency"],
      list: ["Multi-client reporting.", "Up to 15 client workspaces.", "Client-wise dashboards.", "Campaign performance analysis.", "Consolidated reporting and Excel exports.", "Telegram alerts and reports.", "Priority email and WhatsApp support."] },
  ];
}
function pricing() {
  const plans = pricingPlans();
  const cardP = (p) => '<article class="plan' + (p.pop ? " pop" : "") + ' reveal">' + (p.pop ? '<span class="pop-tag">Most popular</span>' : "") + "<h3>" + p.name + '</h3><p class="for">' + p.for + "</p>" +
    '<div class="price">' + (p.word ? '<strong class="word">' + p.price + "</strong>" : '<strong data-monthly="' + p.m + '" data-yearly="' + p.y + '">' + p.m + "</strong>") + "</div>" +
    '<p class="bill-note"' + (p.word ? "" : ' data-monthly="' + p.mNote + '" data-yearly="' + p.yNote + '"') + ">" + (p.word ? p.note : p.mNote) + "</p>" +
    '<a class="btn ' + (p.pop ? "btn-primary" : "btn-ghost") + ' btn-block" href="' + p.cta[1] + '" data-cta="' + p.cta[2] + '">' + p.cta[0] + "</a>" + ticks(p.list) + "</article>";
  const Y = '<span class="y" aria-label="Included">✓</span>', N = '<span class="n" aria-label="Not included">—</span>';
  const rows = [
    ["Meta Ads &amp; Google Ads sync", Y, Y, Y, Y], ["CRM sync, webhook and file upload", Y, Y, Y, Y], ["CPL, CPQL, TAT and lead status", Y, Y, Y, Y],
    ["Custom KPI tracking", N, Y, Y, Y], ["AI-powered insights (Ask Qlarity)", N, Y, Y, Y], ["Multi-brand analytics", N, N, Y, Y],
    ["Multi-client reporting", N, N, N, Y], ["Workspaces", "On request", "1", "Unlimited", "Up to 15 clients"],
  ];
  const faq = [
    ["Can I try Qlarity before subscribing?", "Yes. Your first workspace gets a 14-day free trial with everything in the Business plan, using your own data — no card needed."],
    ["How do I start a paid plan?", "Choose a plan and our team sets it up with you, including invoicing. Online card payment isn't live yet."],
    ["Can I change my plan later?", "Yes. Plan changes are arranged with our team and take effect from your next billing period."],
    ["Are monthly and yearly subscriptions available?", "Yes. Growth and Agency are available monthly or yearly; yearly billing costs less per month. Prices are in INR and exclude GST."],
    ["Which integrations are included?", "Meta Ads, Google Ads, TeleCRM, HubSpot and Zoho CRM sync directly; any other CRM works through the webhook or a file upload. Available integrations depend on the selected plan and supported connectors."],
    ["Do I need my own AI key for AI insights?", "Yes. Ask Qlarity runs on the AI provider your workspace owner connects (Anthropic, OpenAI, Google Gemini or an OpenAI-compatible service), billed by that provider."],
  ];
  return {
    faq,
    body: [
      pageHero("Pricing", "Powerful Analytics. Plans That Fit Your Business.", "Choose a plan that matches your data needs, reporting requirements and business goals. Start with a free trial and discover the value of unified analytics.",
        '<div><div class="bill-toggle" role="group" aria-label="Billing period"><button type="button" data-billing="monthly" aria-pressed="true">Monthly</button><button type="button" data-billing="yearly" aria-pressed="false">Yearly<span class="save">Save 20%</span></button></div></div>'),
      '<section class="sec" style="padding-top:64px"><div class="wrap"><div class="plans">' + plans.map(cardP).join("") + "</div>" +
      '<div class="note-box" style="text-align:center"><b style="color:var(--navy)">Free trial:</b> your first workspace gets 14 days with everything in Business — no card needed. Paid plans are set up with our team; online card payment isn\'t live yet. Prices in INR, excluding GST. "Save 20%" applies to Growth and Agency on yearly billing.</div></div></section>',
      '<section class="sec sec-alt"><div class="wrap">' + secHead("Compare plans", "What's in each plan") +
      '<div class="table-scroll reveal"><table class="compare"><thead><tr><th scope="col">Feature</th><th scope="col">Starter</th><th scope="col">Growth</th><th scope="col">Business</th><th scope="col">Agency</th></tr></thead><tbody>' +
      rows.map((r) => '<tr><th scope="row" style="text-align:left;font-weight:500;background:#fff">' + r[0] + "</th>" + r.slice(1).map((c) => "<td>" + c + "</td>").join("") + "</tr>").join("") + "</tbody></table></div></div></section>",
      '<section class="sec" id="faq"><div class="wrap-narrow">' + secHead("Pricing FAQ", "Questions about plans") + '<div class="faq">' + faq.map((f) => "<details><summary>" + f[0] + '</summary><div class="a"><p>' + f[1] + "</p></div></details>").join("") + "</div></div></section>",
      ctaBand("Start Understanding Your Business Today.", "Create your account free, or talk to us about the right plan.", { alt: true, secondary: "Talk to Sales" }),
    ].join("\n"),
  };
}

/* ================= ABOUT ================= */
function about() {
  return [
    pageHero("About us", "Bringing Clarity to Business Data.", "Businesses generate enormous amounts of data, but making sense of it shouldn't be complicated."),
    '<section class="sec"><div class="wrap-narrow reveal"><span class="eyebrow">Our story</span><h2>Built to connect the numbers that matter.</h2><p class="lead" style="margin-top:18px">Businesses generate enormous amounts of data, but making sense of it shouldn\'t be complicated.</p><p class="lead" style="margin-top:14px">Qlarity was created to help businesses connect information, understand performance and make better decisions through intelligent analytics.</p></div></section>',
    '<section class="sec sec-alt"><div class="wrap"><div class="grid g2">' +
    '<div class="mv reveal">' + iconBox("target") + '<span class="eyebrow" style="display:block;margin-top:18px">Our mission</span><h2>Make Business Intelligence Accessible to Everyone.</h2><p>Our mission is to simplify data analytics and help organizations transform complex information into meaningful business insights.</p></div>' +
    '<div class="mv reveal">' + iconBox("compass", "purple") + '<span class="eyebrow purple" style="display:block;margin-top:18px">Our vision</span><h2>A World Where Every Decision Is Data-Informed.</h2><p>We envision a future where businesses of every size can access the insights they need to understand performance and identify opportunities.</p></div>' +
    "</div></div></section>",
    '<section class="sec"><div class="wrap">' + secHead("What we believe", "Our values") + '<div class="grid g4">' +
    [["Clarity Over Complexity", "Business data should be easy to understand."], ["Insights Over Information", "Numbers matter when they help people make better decisions."], ["Intelligence Over Guesswork", "Data-driven thinking creates better opportunities for growth."], ["Growth Through Understanding", "Better visibility creates a stronger foundation for business improvement."]]
      .map((v) => '<div class="value reveal"><h3>' + v[0] + "</h3><p>" + v[1] + "</p></div>").join("") + "</div></div></section>",
    ctaBand("Get More Clarity from Your Data.", "Discover a smarter way to understand your business.", { alt: true, primary: "Explore Qlarity" }),
  ].join("\n");
}

/* ================= CONTACT ================= */
function contact() {
  const sel = (name, label, opts) => '<div class="field"><label for="f-' + name + '">' + label + '</label><select id="f-' + name + '" name="' + name + '" required aria-describedby="e-' + name + '"><option value="">Select…</option>' + opts.map((o) => '<option value="' + esc(o) + '">' + esc(o) + "</option>").join("") + '</select><div class="msg" id="e-' + name + '" role="alert"></div></div>';
  const inp = (name, label, type, ac) => '<div class="field"><label for="f-' + name + '">' + label + '</label><input id="f-' + name + '" name="' + name + '" type="' + type + '" autocomplete="' + ac + '" required aria-describedby="e-' + name + '" maxlength="200"><div class="msg" id="e-' + name + '" role="alert"></div></div>';
  return [
    pageHero("Contact / Book a demo", "Let's Bring More Clarity to Your Business.", "Discover how Qlarity can help connect your data, simplify reporting and improve business visibility."),
    '<section class="sec"><div class="wrap"><div class="contact-grid"><div class="reveal">',
    '<h2 style="font-size:1.8rem">Let\'s explore what better analytics can do for you.</h2><p class="lead" style="margin-top:14px">Whether you\'re a business owner, marketing professional or agency, tell us what you\'re looking for.</p>',
    '<div class="grid" style="margin-top:28px;gap:14px">' +
    [["chat", "A conversation about your goals", "We start by understanding your business, data sources and reports."], ["grid", "A walkthrough of the platform", "See Qlarity with views that match your role — and your own data if you like."], ["mail", "A clear next step", "A plan recommendation and how to get started."]]
      .map((x) => '<div style="display:flex;gap:14px">' + iconBox(x[0]) + '<div><h3 style="font-size:1.02rem">' + x[1] + '</h3><p class="muted small" style="margin-top:4px">' + x[2] + "</p></div></div>").join("") + "</div>",
    '<p class="small muted" style="margin-top:26px">Prefer to explore first? <a href="' + SIGNUP + '" data-cta="contact_trial">Start your free trial</a> or <a href="/faq">read the FAQs</a>.</p></div>',
    '<div class="card reveal" style="padding:32px"><form class="form" id="enquiry-form" novalidate>',
    '<div class="row2">' + inp("name", "Full name", "text", "name") + inp("email", "Work email", "email", "email") + "</div>",
    '<div class="row2">' + inp("company", "Company name", "text", "organization") + sel("role", "Your role", ["CEO / Business Owner", "Marketing Head / Manager", "Performance Marketer", "Agency Owner", "Business / Data Analyst", "Other"]) + "</div>",
    sel("goal", "What are you looking to achieve?", ["Book a demo", "Marketing Performance Analytics", "Sales & Lead Analytics", "Business Intelligence", "AI-Powered Data Analysis", "Multi-Brand / Multi-Client Reporting", "Plan: Growth", "Plan: Business", "Plan: Agency", "Other"]),
    '<div class="field"><label for="f-message">Message <span class="opt">(optional)</span></label><textarea id="f-message" name="message" maxlength="3000" aria-describedby="e-message"></textarea><div class="msg" id="e-message" role="alert"></div></div>',
    '<div class="hp" aria-hidden="true"><label for="f-website">Website</label><input id="f-website" name="website" type="text" tabindex="-1" autocomplete="off"></div>',
    '<button class="btn btn-primary btn-lg btn-block" type="submit">Submit Enquiry</button>',
    '<p class="form-status" id="form-status" role="status" aria-live="polite" tabindex="-1" hidden></p>',
    '<p class="tiny muted">Our team will get in touch to understand your requirements. We use your details only to reply — see our <a href="/privacy">privacy policy</a>.</p>',
    "</form></div></div></div></section>",
    '<section class="sec sec-alt"><div class="wrap-narrow center reveal"><h2>Better Understanding Starts with One Conversation.</h2><p class="lead" style="margin-top:14px">Let\'s turn your business data into meaningful insights.</p></div></section>',
  ].join("\n");
}

/* ================= RESOURCES ================= */
function resources(posts) {
  return [
    pageHero("Resources", "Guides, Answers and Help.", "Learn how to measure marketing and sales performance, and get the most out of Qlarity."),
    '<section class="sec"><div class="wrap">' + secHead("Guides", "From the blog", null, { left: true }) + '<div class="grid g2">' +
    posts.map((p) => '<a class="res-card reveal" href="/blog/' + p.slug + '"><span class="kind">Guide</span><h3>' + esc(p.title) + "</h3><p>" + esc(p.description) + '</p><span class="link-arrow">Read the guide</span></a>').join("") +
    '</div><div style="margin-top:24px"><a class="link-arrow" href="/blog">All articles</a></div></div></section>',
    '<section class="sec sec-alt"><div class="wrap">' + secHead("Help", "Answers and next steps", null, { left: true }) + '<div class="grid g3">' +
    [["book", "Glossary", "CPL, CPQL, ROAS, TAT, lead leaks and more — defined exactly as Qlarity calculates them.", "/glossary", "Read the glossary"], ["help", "FAQs", "Answers about the platform, data sources, AI, security and pricing.", "/faq", "Read the FAQs"], ["plug", "Integrations", "What connects today, what works through the webhook, and what doesn't yet.", "/integrations", "See integrations"], ["shield", "Security & privacy", "How workspace data is kept separate, encrypted and private.", "/privacy#security", "Read about data protection"],
      ["calc", "Pricing", "Plans for small businesses, growing teams, multi-brand businesses and agencies.", "/pricing", "Compare plans"], ["mail", "Contact us", "Questions, partnerships or a demo — our team will get back to you.", "/contact", "Get in touch"]]
      .map((r) => '<a class="res-card reveal" href="' + r[3] + '">' + iconBox(r[0]) + '<h3 style="margin-top:16px">' + r[1] + "</h3><p>" + r[2] + '</p><span class="link-arrow">' + r[4] + "</span></a>").join("") + "</div></div></section>",
    ctaBand("Make Every Business Decision Count.", "Start understanding your data with unified analytics and AI-powered intelligence."),
  ].join("\n");
}

/* ================= FAQ ================= */
const FAQ = [
  ["About Qlarity", [
    ["What is Qlarity?", "Qlarity is a marketing, sales and business analytics platform. It brings your advertising, CRM and sales data together so you can see spend, leads, qualified leads, sales and estimated revenue in one place — and ask questions about it with AI."],
    ["Who is Qlarity for?", "CEOs and business owners, marketing heads, performance marketers, digital agencies and business analysts. Each role gets the view it needs from the same data."],
    ["Do I need technical skills to use it?", "No. Connect your ad accounts and CRM from the settings, or upload a report. Qlarity finds the columns it needs by name."],
    ["How is Qlarity different from Meta Ads Manager or Google Ads reports?", "Ad platforms count the leads their own forms and clicks produce. Qlarity matches those leads to your CRM and its statuses, so you see how many became qualified leads and sales, and what each really cost (CPQL and cost per sale), across brands and channels in one place."],
    ["Who uses Qlarity?", "Business owners and CEOs, marketing heads, performance marketers, digital marketing agencies and data analysts — mostly businesses that run Meta and Google ads for leads and track them in a CRM."],
    ["Can I manage several brands or clients?", "Yes. Brand rules map each campaign to a brand, and totals are always the sum of your brands. Agencies can keep one workspace per client and switch between them with one login."]]],
  ["Data & integrations", [
    ["Which platforms can I connect?", "Meta Ads and Google Ads sync directly. TeleCRM, HubSpot and Zoho CRM sync directly. Any other CRM can send leads through the Qlarity webhook (for example with n8n, Zapier or Make) or by uploading a CSV or Excel export."],
    ["Do you support LinkedIn Ads, Microsoft Advertising or Google Sheets?", "Not as direct integrations yet. LinkedIn and Microsoft Ads visits can be tracked as sources for attribution, and data from a spreadsheet can be uploaded as CSV or Excel."],
    ["How often is data updated?", "You choose the schedule for each source — for example every 15 or 30 minutes, hourly or daily — and can sync on demand at any time."],
    ["How are CPL and CPQL calculated?", "CPL is ad spend divided by leads; CPQL is ad spend divided by qualified leads (the lead statuses you mark as qualified). Blended figures are always calculated from summed totals, never averaged."]]],
  ["AI features", [
    ["What can Ask Qlarity do?", "Ask questions in plain language — which channel brings the most qualified leads, which campaigns need attention, how this month compares with last month — and get answers calculated from your own data, with what it looked up."],
    ["Which AI does it use?", "The AI provider your workspace owner connects: Anthropic, OpenAI, Google Gemini or an OpenAI-compatible service. Usage is billed by that provider."],
    ["Does Qlarity make up numbers?", "No. Figures come from your connected data. When data is missing, Qlarity shows N/A rather than a guess, and revenue-based figures are labelled as estimates."]]],
  ["Security & privacy", [
    ["Is my data kept separate from other companies?", "Yes. Every workspace's data is isolated in the database, and every request is checked against your workspace membership."],
    ["How are my API tokens stored?", "Encrypted in a database vault. They are never shown in full again, never stored in your browser and never included in reports."],
    ["Who can see what?", "Workspace admins invite people as viewers, editors or admins. Only the workspace owner manages AI keys."]]],
  ["Pricing & trial", [
    ["Is there a free trial?", "Yes. Your first workspace gets a 14-day free trial with everything in the Business plan — no card needed. When it ends, the workspace becomes read-only until you choose a plan; nothing is deleted."],
    ["How much does Qlarity cost?", "Growth is ₹14,999 a month (₹11,999 a month billed yearly) and Agency ₹34,999 a month (₹27,999 billed yearly), excluding GST. Starter is priced on request and Business is a custom quote."],
    ["How do I buy a plan?", "Choose a plan on the pricing page and our team sets it up with you. Online card payment isn't live yet."],
    ["Are prices in INR?", "Yes, in INR and excluding GST. Growth and Agency are available monthly or yearly."]]],
];
function faqPage() {
  return [
    pageHero("FAQ", "Frequently Asked Questions.", "Everything you need to know about Qlarity, your data and our plans."),
    '<section class="sec"><div class="wrap-narrow">' + FAQ.map((g) => '<div class="faq-group"><h2>' + g[0] + '</h2><div class="faq">' + g[1].map((f) => "<details><summary>" + f[0] + '</summary><div class="a"><p>' + f[1] + "</p></div></details>").join("") + "</div></div>").join("") +
    '<p class="center muted" style="margin-top:48px">Still have questions? <a href="/contact">Contact us</a>.</p></div></section>',
    ctaBand("Make Every Business Decision Count.", "Start understanding your data with unified analytics and AI-powered intelligence.", { alt: true }),
  ].join("\n");
}
const faqLd = (list) => ({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: list.map((f) => ({ "@type": "Question", name: f[0], acceptedAnswer: { "@type": "Answer", text: f[1] } })) });

/* ================= BLOG INDEX ================= */
function blogIndex(posts) {
  return [
    pageHero("Blog", "Insights on Marketing Analytics and Lead Quality.", "Practical guides on measuring what your ad spend really delivers."),
    '<section class="sec"><div class="wrap"><div class="grid g2">' +
    posts.map((p) => '<a class="res-card reveal" href="/blog/' + p.slug + '"><span class="kind">Guide' + (p.date ? " · " + p.date : "") + "</span><h3>" + esc(p.title) + "</h3><p>" + esc(p.description) + '</p><span class="link-arrow">Read article</span></a>').join("") +
    "</div></div></section>",
    ctaBand("See What Your Ad Spend Really Delivers.", "Bring your ads, leads and sales together in one place.", { alt: true }),
  ].join("\n");
}

/* ================= GLOSSARY (definitions exactly as Qlarity calculates them) ================= */
const GLOSSARY = [
  ["cpl", "Cost per lead (CPL)", "Ad spend divided by the number of leads the ad platform reports. In Qlarity, CPL = amount spent ÷ Meta (or Google) leads for the same campaigns and dates.", "CPL = spend ÷ leads"],
  ["qualified-lead", "Qualified lead (QL)", "A lead whose CRM status you have marked as qualified — for example “Interested” or “Site visit booked”. Each workspace chooses its own qualified statuses.", ""],
  ["cpql", "Cost per qualified lead (CPQL)", "Ad spend divided by qualified leads. It shows what a genuinely useful lead costs: a campaign with a low CPL can have a high CPQL if few of its leads qualify.", "CPQL = spend ÷ qualified leads"],
  ["cost-per-sale", "Cost per sale / customer acquisition cost (CAC)", "Ad spend divided by the leads that became sales. A sale is a lead whose CRM status you have ticked as “Counts as a sale”.", "Cost per sale = spend ÷ sales"],
  ["estimated-revenue", "Estimated revenue", "Sales multiplied by the deal value you set for each brand. Qlarity always labels it as an estimate, and shows N/A when a brand with sales has no deal value.", "Est. revenue = sales × deal value"],
  ["roas", "Return on ad spend (ROAS)", "Estimated revenue divided by ad spend. A ROAS of 3.5× means every ₹1 of ad spend brought an estimated ₹3.50 of revenue.", "ROAS = est. revenue ÷ spend"],
  ["marketing-roi", "Marketing ROI", "Estimated revenue minus ad spend, divided by ad spend, shown as a percentage.", "ROI = (est. revenue − spend) ÷ spend"],
  ["conversion-rate", "Lead-to-sale conversion rate", "The share of leads that became sales.", "Conversion rate = sales ÷ leads"],
  ["ctr", "Click-through rate (CTR)", "Link clicks divided by impressions.", "CTR = link clicks ÷ impressions"],
  ["cpc", "Cost per click (CPC)", "Ad spend divided by link clicks.", "CPC = spend ÷ link clicks"],
  ["cpm", "Cost per thousand impressions (CPM)", "Ad spend divided by impressions, times 1,000.", "CPM = spend ÷ impressions × 1,000"],
  ["tat", "Speed to lead (TAT)", "The time between a lead arriving and its first call, counted in your working hours and time zone, with holidays skipped. Faster follow-up usually means more leads qualify.", ""],
  ["lead-leak", "Lead leak", "A paid lead that never reached the CRM, a WhatsApp lead with no campaign attached, or an ad account that spends but isn't synced — money spent on leads nobody can follow up or measure.", ""],
  ["repeat-lead", "Repeat lead", "The same person enquiring again, matched by phone number or email within a brand. Qlarity counts them once so lead counts and CPL aren't inflated.", ""],
  ["attribution", "Marketing attribution", "Sharing the credit for a lead between the channels and campaigns that person interacted with. Qlarity offers five models: first click, last click, linear, position-based (40/20/40) and time decay (7-day half-life).", ""],
  ["blended-metric", "Blended metric", "A figure across several brands or channels, such as blended CPQL. Qlarity calculates it from summed totals (total spend ÷ total qualified leads), never by averaging the individual ratios.", ""],
  ["unmapped-spend", "Unmapped spend", "Ad spend on campaigns that aren't assigned to any brand. Qlarity shows it separately instead of silently adding it to a brand's totals.", ""],
];
function glossary() {
  return [
    pageHero("Glossary", "Marketing Analytics Glossary.", "Clear definitions of the metrics behind lead generation and ad performance — exactly as Qlarity calculates them.",
      '<div class="jump">' + GLOSSARY.map((g) => '<a href="#' + g[0] + '">' + g[1].replace(/ \(.*\)$/, "").replace(/ \/.*$/, "") + "</a>").join("") + "</div>"),
    '<section class="sec"><div class="wrap-narrow">' + GLOSSARY.map((g) => '<article class="gloss reveal" id="' + g[0] + '"><h2>' + esc(g[1]) + "</h2><p>" + esc(g[2]) + "</p>" +
      (g[3] ? '<p class="formula"><code>' + esc(g[3]) + "</code></p>" : "") + "</article>").join("") +
    '<p class="center muted" style="margin-top:40px">More questions? Read the <a href="/faq">FAQ</a> or the <a href="/blog/cost-per-qualified-lead-cpql-guide">CPQL guide</a>.</p></div></section>',
    ctaBand("See These Numbers for Your Own Business.", "Connect your ads and CRM and Qlarity calculates every one of them for you.", { alt: true }),
  ].join("\n");
}
const glossaryLd = (url) => ({ "@context": "https://schema.org", "@type": "DefinedTermSet", "@id": url + "#terms", name: "Marketing analytics glossary", url,
  hasDefinedTerm: GLOSSARY.map((g) => ({ "@type": "DefinedTerm", "@id": url + "#" + g[0], name: g[1], description: g[2] + (g[3] ? " " + g[3] + "." : ""), url: url + "#" + g[0], inDefinedTermSet: url + "#terms" })) });

module.exports = { PAGE_QA, glossary, glossaryLd, GLOSSARY, pricingPlans, home, platform, features, solutions, integrations, pricing, about, contact, resources, faqPage, FAQ, faqLd, blogIndex, INTEGRATIONS };
