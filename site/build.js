#!/usr/bin/env node
// Builds the marketing site: writes the public pages (index.html, platform.html, …, blog/*.html) and sitemap.xml
// from site/layout.js, site/pages.js, site/mocks.js and the article bodies in site/blog/. Run: npm run build:site
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const L = require("./layout");
const P = require("./pages");

const ROOT = path.join(__dirname, "..");
const write = (file, html) => { fs.writeFileSync(path.join(ROOT, file), html); return file; };
const out = [];

/* "last modified" dates that are true: site/dates.json keeps a hash of each page's own content and the day it last changed,
   so a rebuild without edits doesn't claim every page is new (search engines stop trusting a sitemap that does). */
const DATES_FILE = path.join(__dirname, "dates.json");
const TODAY = process.env.BUILD_DATE || new Date().toISOString().slice(0, 10);
const DATES = fs.existsSync(DATES_FILE) ? JSON.parse(fs.readFileSync(DATES_FILE, "utf8")) : {};
const seen = {};
function modified(url, title, description, body) {
  const hash = crypto.createHash("sha256").update([title, description, body].join("\n")).digest("hex").slice(0, 16), old = DATES[url];
  seen[url] = old && old.hash === hash ? old : { hash, date: TODAY };
  return seen[url].date;
}

/* articles (bodies kept from the original posts, Tailwind-styled; shown inside the new shell) */
const BLOG = path.join(__dirname, "blog");
const posts = fs.readdirSync(BLOG).filter((f) => f.endsWith(".json")).map((f) => {
  const slug = f.replace(/\.json$/, ""), meta = JSON.parse(fs.readFileSync(path.join(BLOG, f), "utf8"));
  return Object.assign({ slug, body: fs.readFileSync(path.join(BLOG, slug + ".html"), "utf8"),
    dateLabel: meta.date ? new Date(meta.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "" }, meta);
}).sort((a, b) => (b.date || "").localeCompare(a.date || "") || a.title.localeCompare(b.title));

const crumb = (name, url) => [{ "@type": "ListItem", position: 2, name, item: L.ORIGIN + url }];

const qaLd = (k) => P.faqLd(P.PAGE_QA[k]);
/* the product, described once: same @id on the home and pricing pages. No rating or review data: add it only from real reviews. */
const APP = { "@context": "https://schema.org", "@type": "SoftwareApplication", "@id": L.ORIGIN + "/#app", name: "Qlarity", applicationCategory: "BusinessApplication", operatingSystem: "Web", url: L.ORIGIN + "/",
  description: "Marketing, sales and business analytics platform that connects Meta Ads and Google Ads with CRM leads to show qualified leads, sales and what each one cost.", publisher: { "@id": L.ORIGIN + "/#org" },
  featureList: ["Meta Ads and Google Ads reporting", "CRM lead matching", "Cost per qualified lead (CPQL)", "Multi-touch attribution", "Speed to lead (TAT)", "Lead leak detection", "AI questions and answers", "Multi-brand and multi-client reporting"],
  offers: P.pricingPlans().filter((p) => !p.word).map((p) => ({ "@type": "Offer", name: p.name + " plan (monthly, excl. GST)", price: p.m.replace(/[^0-9]/g, ""), priceCurrency: "INR", url: L.ORIGIN + "/pricing", category: "subscription" })) };

const PAGES = [
  { file: "index.html", path: "/", title: "Marketing Analytics & Business Intelligence Platform | Qlarity",
    description: "Unify marketing, advertising, CRM and sales data with Qlarity. Analyse campaign performance, track ROI, uncover insights and make smarter business decisions.",
    body: P.home(), priority: "1.0",
    ld: [APP, qaLd("home")] },
  { file: "platform.html", path: "/platform", name: "Platform", title: "Business Intelligence Platform for Marketing | Qlarity",
    description: "One platform for business intelligence: connect ad, CRM and sales data, centralise reporting, monitor KPIs and analyse performance with AI-assisted insights.", body: P.platform(), ld: [qaLd("platform")] },
  { file: "features.html", path: "/features", name: "Features", title: "Marketing, Lead & AI Analytics Features | Qlarity",
    description: "Campaign, lead, sales and ROAS analytics, AI-powered reporting, custom dashboards and multi-brand views in one marketing analytics software.", body: P.features(), ld: [qaLd("features")] },
  { file: "solutions.html", path: "/solutions", name: "Solutions", title: "Analytics Solutions for CEOs, Marketers & Agencies | Qlarity",
    description: "Business analytics dashboards for CEOs, marketing heads, performance marketers, digital agencies and data analysts — each role sees the numbers it needs.", body: P.solutions(), ld: [qaLd("solutions")] },
  { file: "integrations.html", path: "/integrations", name: "Integrations", title: "Integrations: Meta Ads, Google Ads & CRMs | Qlarity",
    description: "Connect Meta Ads, Google Ads, TeleCRM, HubSpot, Zoho CRM, webhooks and file uploads to see marketing and sales performance in one connected view.", body: P.integrations(), ld: [qaLd("integrations")] },
  { file: "about.html", path: "/about", name: "About", title: "About Qlarity: Bringing Clarity to Business Data",
    description: "Qlarity helps businesses connect information, understand performance and make better decisions through intelligent, AI-powered analytics.", body: P.about(), pageType: "AboutPage" },
  { file: "contact.html", path: "/contact", name: "Contact", title: "Contact Qlarity or Book a Demo",
    description: "Book a demo or ask a question. See how Qlarity connects your marketing, sales and business data and simplifies reporting.", body: P.contact(), pageType: "ContactPage", priority: "0.7" },
  { file: "resources.html", path: "/resources", name: "Resources", title: "Resources: Marketing Analytics Guides & Help | Qlarity",
    description: "Guides on CPQL, attribution and lead quality, plus FAQs, integrations and data protection — resources to get more from your marketing and sales data.", body: P.resources(posts), priority: "0.7" },
  { file: "glossary.html", path: "/glossary", name: "Glossary", title: "Marketing Analytics Glossary: CPL, CPQL, ROAS | Qlarity",
    description: "Definitions of CPL, CPQL, cost per sale, ROAS, CTR, CPC, CPM, speed to lead, lead leaks and marketing attribution, as Qlarity calculates them.",
    body: P.glossary(), priority: "0.7", ld: [P.glossaryLd(L.ORIGIN + "/glossary")] },
  { file: "faq.html", path: "/faq", name: "FAQ", title: "FAQ: Qlarity Analytics, Integrations, AI & Pricing",
    description: "Answers about Qlarity: which platforms connect, how CPL and CPQL are calculated, how the AI analytics works, data security, the free trial and pricing.",
    body: P.faqPage(), priority: "0.7", ld: [P.faqLd([].concat.apply([], P.FAQ.map((g) => g[1])))] },
  { file: "blog.html", path: "/blog", name: "Blog", title: "Marketing Analytics & CPQL Guides | Qlarity Blog",
    description: "Practical guides on marketing analytics, cost per qualified lead, attribution and lead quality for marketers, agencies and growth teams.",
    body: P.blogIndex(posts.map((p) => Object.assign({}, p, { date: p.dateLabel }))), priority: "0.8", pageType: "CollectionPage",
    ld: [{ "@context": "https://schema.org", "@type": "ItemList", "@id": L.ORIGIN + "/blog#articles", itemListElement: posts.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.title, url: L.ORIGIN + "/blog/" + p.slug })) }] },
];
const pr = P.pricing();
PAGES.splice(5, 0, { file: "pricing.html", path: "/pricing", name: "Pricing", title: "Pricing: Analytics Plans for Businesses & Agencies | Qlarity",
  description: "Qlarity plans for small businesses, growing marketing teams, multi-brand businesses and agencies. Start with a free trial; monthly and yearly billing in INR.",
  body: pr.body, ld: [P.faqLd(pr.faq), APP] });

PAGES.forEach((p) => {
  p.crumbs = p.path === "/" ? null : crumb(p.name, p.path);
  p.modified = modified(p.path, p.title, p.description, p.body);
  out.push(write(p.file, L.page(p)));
});

/* the older posts' own Tailwind classes, compiled once (npm run build:blogcss); "plain" posts use site.css only */
const TW = '<link rel="stylesheet" href="/blog.css">\n';
fs.mkdirSync(path.join(ROOT, "blog"), { recursive: true });
posts.forEach((p) => {
  const url = "/blog/" + p.slug;
  const mod = p.modified = modified(url, p.title, p.description, p.body);
  out.push(write("blog/" + p.slug + ".html", L.page({
    path: url, modified: mod, title: (p.seoTitle || p.title).length > 50 ? (p.seoTitle || p.title) : (p.seoTitle || p.title) + " | Qlarity",   /* seoTitle = shorter one for search results, which cut at ~60 */ ogTitle: p.title, description: p.description, ogType: "article", extraHead: p.plain ? "" : TW,
    crumbs: [{ "@type": "ListItem", position: 2, name: "Blog", item: L.ORIGIN + "/blog" }, { "@type": "ListItem", position: 3, name: p.title, item: L.ORIGIN + url }],
    ld: [{ "@context": "https://schema.org", "@type": "Article", headline: p.title, description: p.description, datePublished: p.date || undefined, dateModified: mod, image: L.ORIGIN + "/brand/qlarity-og.png",
      author: /Harikrishna Shetty/.test(p.body) ? { "@type": "Person", name: "Harikrishna Shetty", jobTitle: "Performance Attribution Lead", worksFor: { "@id": L.ORIGIN + "/#org" } } : { "@id": L.ORIGIN + "/#org" },
      mainEntityOfPage: L.ORIGIN + url, publisher: { "@id": L.ORIGIN + "/#org" } }],
    body: '<article class="' + (p.plain ? "legal wrap-narrow" : "post") + '">' + p.body + "</article>\n" + L.ctaBand("See What Your Ad Spend Really Delivers.", "Bring your ads, leads and sales together in one place.", { alt: true }),
  })));
});

/* legal pages: their text lives in site/legal/*.html */
["privacy", "terms"].forEach((n) => {
  const meta = JSON.parse(fs.readFileSync(path.join(__dirname, "legal", n + ".json"), "utf8"));
  const body = fs.readFileSync(path.join(__dirname, "legal", n + ".html"), "utf8");
  out.push(write(n + ".html", L.page({ path: "/" + n, modified: modified("/" + n, meta.title, meta.description, body), name: meta.title.replace(/ · Qlarity$/, ""), title: meta.title, description: meta.description,
    body: '<article class="legal wrap-narrow">' + body + "</article>" })));
});

/* llms.txt (llmstxt.org): a plain, factual summary for AI assistants and answer engines, from the same data as the pages */
const md = (s) => String(s).replace(/&amp;/g, "&").replace(/<[^>]+>/g, "");
const plansTxt = P.pricingPlans().map((p) => "- **" + p.name + "**: " + md(p.for) + " " + (p.word ? md(p.price) + " (" + md(p.note) + ")." : p.m + " per month, or " + p.y + " per month billed yearly, excluding GST.") +
  " Includes: " + p.list.map((x) => md(x).replace(/\.$/, "")).join("; ") + ".").join("\n");
const intTxt = P.INTEGRATIONS.map((c) => "### " + c.cat + "\n" + c.items.map((it) => "- " + it[1] + " (" + { ok: "available", via: "via webhook or file upload", soon: "not available yet" }[it[2]] + "): " + md(it[3])).join("\n")).join("\n\n");
const LLMS = [
  "# Qlarity",
  "",
  "> Qlarity is a marketing, sales and business analytics platform powered by AI. It brings advertising (Meta Ads, Google Ads), CRM and sales data together so businesses and agencies can see spend, leads, qualified leads, sales and estimated revenue in one place, per brand, and ask questions about it in plain language. Tagline: \"Your Business. Your Data. Complete Clarity.\" — From Data to Decisions.",
  "",
  "Key facts:",
  "- Website: " + L.ORIGIN + "/ · Dashboard (sign-in): " + L.ORIGIN + "/app",
  "- Who it's for: CEOs and business owners, marketing heads, performance marketers, digital marketing agencies, and business / data analysts.",
  "- What it measures: ad spend, impressions, clicks, CTR, CPC, CPM, leads, cost per lead (CPL), qualified leads, cost per qualified lead (CPQL), sales, cost per sale, estimated revenue, ROAS, speed to lead (TAT), lead leaks and multi-touch attribution.",
  "- How numbers are calculated: CPL = spend ÷ leads; CPQL = spend ÷ qualified leads; cost per sale = spend ÷ sales; ROAS = estimated revenue ÷ spend (revenue = sales × the deal value set per brand, always labelled an estimate). Blended figures come from summed totals, never averages of ratios. Missing data shows as N/A, never 0.",
  "- Multi-brand and multi-client: brand rules map each campaign to a brand; totals are the sum of the brands; agencies keep one workspace per client.",
  "- AI: \"Ask Qlarity\" answers questions from the workspace's own data and shows what it looked up; it runs on the AI provider the workspace owner connects (Anthropic, OpenAI, Google Gemini or OpenAI-compatible). An AI morning digest can be sent to Telegram.",
  "- Privacy and security: each workspace's data is isolated in the database; API tokens are stored encrypted in a vault.",
  "- Pricing currency: INR, excluding GST. Free trial: 14 days on the first workspace, with Business features, no card needed. There is no online card payment yet; paid plans are set up with the Qlarity team.",
  "",
  "## Plans",
  plansTxt,
  "",
  "## Integrations",
  intTxt,
  "",
  "## Pages",
  PAGES.filter((p) => p.path !== "/").map((p) => "- [" + (p.name || p.title) + "](" + L.ORIGIN + p.path + "): " + p.description).join("\n"),
  "",
  "## Guides",
  posts.map((p) => "- [" + p.title + "](" + L.ORIGIN + "/blog/" + p.slug + "): " + p.description).join("\n"),
  "",
  "## Definitions",
  P.GLOSSARY.map((g) => "- **" + g[1] + "**: " + g[2] + (g[3] ? " (" + g[3] + ")" : "")).join("\n"),
  "",
  "## Questions and answers",
  Object.keys(P.PAGE_QA).map((k) => P.PAGE_QA[k]).concat(P.FAQ.map((g) => g[1])).map((l) => l.map((f) => "### " + f[0] + "\n" + f[1]).join("\n\n")).join("\n\n"),
  "",
  "## Optional",
  "- [Privacy policy](" + L.ORIGIN + "/privacy)",
  "- [Terms of service](" + L.ORIGIN + "/terms)",
  "- [Contact / book a demo](" + L.ORIGIN + "/contact)",
  "",
].join("\n");
out.push(write("llms.txt", LLMS));

/* 404: Vercel shows /404.html for any unknown address */
out.push(write("404.html", L.page({ path: "/404", name: "Page not found", title: "Page not found | Qlarity", description: "This page doesn't exist. Find what you need from the Qlarity home page.", noindex: true,
  body: '<section class="page-hero"><div class="wrap"><span class="eyebrow">404</span><h1>We couldn\'t find that page.</h1><p class="lead">The address may be mistyped, or the page has moved.</p>' +
    '<div class="hero-cta"><a class="btn btn-primary btn-lg" href="/">Go to the home page</a><a class="btn btn-ghost btn-lg" href="/contact">Contact us</a></div></div></section>' +
    '<section class="sec"><div class="wrap"><div class="grid g3">' + [["/platform", "Platform", "One place for marketing, sales and business data."], ["/features", "Features", "Marketing, lead, revenue and AI analytics."], ["/pricing", "Pricing", "Plans for businesses and agencies."], ["/integrations", "Integrations", "Meta Ads, Google Ads, CRMs and more."], ["/blog", "Blog", "Guides on CPQL, attribution and lead quality."], ["/faq", "FAQ", "Answers about Qlarity."]]
      .map((x) => '<a class="res-card" href="' + x[0] + '"><h3>' + x[1] + "</h3><p>" + x[2] + '</p><span class="link-arrow">Open</span></a>').join("") + "</div></div></section>" })));

/* sitemap: public pages + articles (legal pages kept) */
const urls = PAGES.map((p) => [p.path, p.priority || (p.path === "/" ? "1.0" : "0.9")])
  .concat(posts.map((p) => ["/blog/" + p.slug, "0.8"]), [["/privacy", "0.3"], ["/terms", "0.3"]]);
out.push(write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((u) => "  <url><loc>" + L.ORIGIN + u[0] + "</loc><lastmod>" + seen[u[0]].date + "</lastmod><priority>" + u[1] + "</priority></url>").join("\n") + "\n</urlset>\n"));

fs.writeFileSync(DATES_FILE, JSON.stringify(seen, null, 1) + "\n");
console.log("Built " + out.length + " files:\n  " + out.join("\n  "));
