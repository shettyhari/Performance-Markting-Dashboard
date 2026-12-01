#!/usr/bin/env node
// Builds the marketing site: writes the public pages (index.html, platform.html, …, blog/*.html) and sitemap.xml
// from site/layout.js, site/pages.js, site/mocks.js and the article bodies in site/blog/. Run: npm run build:site
"use strict";
const fs = require("fs");
const path = require("path");
const L = require("./layout");
const P = require("./pages");

const ROOT = path.join(__dirname, "..");
const write = (file, html) => { fs.writeFileSync(path.join(ROOT, file), html); return file; };
const out = [];

/* articles (bodies kept from the original posts, Tailwind-styled; shown inside the new shell) */
const BLOG = path.join(__dirname, "blog");
const posts = fs.readdirSync(BLOG).filter((f) => f.endsWith(".json")).map((f) => {
  const slug = f.replace(/\.json$/, ""), meta = JSON.parse(fs.readFileSync(path.join(BLOG, f), "utf8"));
  return Object.assign({ slug, body: fs.readFileSync(path.join(BLOG, slug + ".html"), "utf8"),
    dateLabel: meta.date ? new Date(meta.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "" }, meta);
}).sort((a, b) => (b.date || "").localeCompare(a.date || "") || a.title.localeCompare(b.title));

const crumb = (name, url) => [{ "@type": "ListItem", position: 2, name, item: L.ORIGIN + url }];

const PAGES = [
  { file: "index.html", path: "/", title: "Marketing Analytics & Business Intelligence Platform | Qlarity",
    description: "Unify marketing, advertising, CRM and sales data with Qlarity. Analyse campaign performance, track ROI, uncover insights and make smarter business decisions.",
    body: P.home(), priority: "1.0",
    ld: [{ "@context": "https://schema.org", "@type": "SoftwareApplication", name: "Qlarity", applicationCategory: "BusinessApplication", operatingSystem: "Web",
      description: "Marketing, sales and business analytics platform powered by AI.", url: L.ORIGIN + "/", publisher: { "@id": L.ORIGIN + "/#org" } }] },
  { file: "platform.html", path: "/platform", name: "Platform", title: "Business Intelligence Platform for Marketing & Sales Data | Qlarity",
    description: "One platform for business intelligence: connect ad, CRM and sales data, centralise reporting, monitor KPIs and analyse performance with AI-assisted insights.", body: P.platform() },
  { file: "features.html", path: "/features", name: "Features", title: "Features: Marketing Analytics, Lead Analytics & AI Reporting | Qlarity",
    description: "Campaign analytics, lead and sales analytics, revenue and ROAS, AI-powered reporting, custom dashboards and multi-brand analytics in one marketing analytics software.", body: P.features() },
  { file: "solutions.html", path: "/solutions", name: "Solutions", title: "Analytics Solutions for CEOs, Marketers & Agencies | Qlarity",
    description: "Business analytics dashboards for CEOs, marketing heads, performance marketers, digital agencies and data analysts — each role sees the numbers it needs.", body: P.solutions() },
  { file: "integrations.html", path: "/integrations", name: "Integrations", title: "Integrations: Meta Ads, Google Ads, TeleCRM, HubSpot & More | Qlarity",
    description: "Connect Meta Ads, Google Ads, TeleCRM, HubSpot, Zoho CRM, webhooks and file uploads to see marketing and sales performance in one connected view.", body: P.integrations() },
  { file: "about.html", path: "/about", name: "About", title: "About Qlarity: Bringing Clarity to Business Data",
    description: "Qlarity helps businesses connect information, understand performance and make better decisions through intelligent, AI-powered analytics.", body: P.about() },
  { file: "contact.html", path: "/contact", name: "Contact", title: "Contact Qlarity or Book a Demo",
    description: "Book a demo or ask a question. See how Qlarity connects your marketing, sales and business data and simplifies reporting.", body: P.contact(), priority: "0.7" },
  { file: "resources.html", path: "/resources", name: "Resources", title: "Resources: Marketing Analytics Guides & Help | Qlarity",
    description: "Guides on CPQL, attribution and lead quality, plus FAQs, integrations and data protection — resources to get more from your marketing and sales data.", body: P.resources(posts), priority: "0.7" },
  { file: "faq.html", path: "/faq", name: "FAQ", title: "FAQ: Qlarity Analytics, Integrations, AI & Pricing",
    description: "Answers about Qlarity: which platforms connect, how CPL and CPQL are calculated, how the AI analytics works, data security, the free trial and pricing.",
    body: P.faqPage(), priority: "0.7", ld: [P.faqLd([].concat.apply([], P.FAQ.map((g) => g[1])))] },
  { file: "blog.html", path: "/blog", name: "Blog", title: "Blog: Marketing Analytics, CPQL & Attribution Guides | Qlarity",
    description: "Practical guides on marketing analytics, cost per qualified lead, attribution and lead quality for marketers, agencies and growth teams.",
    body: P.blogIndex(posts.map((p) => Object.assign({}, p, { date: p.dateLabel }))), priority: "0.8" },
];
const pr = P.pricing();
PAGES.splice(5, 0, { file: "pricing.html", path: "/pricing", name: "Pricing", title: "Pricing: Analytics Plans for Businesses & Agencies | Qlarity",
  description: "Qlarity plans for small businesses, growing marketing teams, multi-brand businesses and agencies. Start with a free trial; monthly and yearly billing in INR.",
  body: pr.body, ld: [P.faqLd(pr.faq)] });

PAGES.forEach((p) => {
  p.crumbs = p.path === "/" ? null : crumb(p.name, p.path);
  out.push(write(p.file, L.page(p)));
});

/* the posts' own Tailwind classes with their original palette and fonts; preflight off so the site styles stay in charge */
const TW = '<script src="https://cdn.tailwindcss.com"></script>\n<script>tailwind.config={corePlugins:{preflight:false},theme:{extend:{colors:{' +
  "linen:{DEFAULT:'#F1ECE3',canvas:'#F1ECE3',top:'#E8E1D5',card:'#DFD7C7',soft:'#F8F5F0'},navy:{DEFAULT:'#14213D',dark:'#0C1527',light:'#1F3158',soft:'#E8EBF2'}," +
  "amber:{DEFAULT:'#FFB020',hover:'#E59A12',light:'#FFF4E0'},aubergine:{DEFAULT:'#14213D',dark:'#0C1527',light:'#1F3158'},marigold:{DEFAULT:'#FFB020',hover:'#E59A12'}," +
  "icesilver:{canvas:'#F1ECE3',top:'#E8E1D5',card:'#DFD7C7'}},fontFamily:{serif:['\"Playfair Display\"','Georgia','serif'],sans:['Inter','system-ui','sans-serif']}}}};</script>\n";
fs.mkdirSync(path.join(ROOT, "blog"), { recursive: true });
posts.forEach((p) => {
  const url = "/blog/" + p.slug;
  out.push(write("blog/" + p.slug + ".html", L.page({
    path: url, title: p.title + " | Qlarity", ogTitle: p.title, description: p.description, ogType: "article", extraHead: TW,
    crumbs: [{ "@type": "ListItem", position: 2, name: "Blog", item: L.ORIGIN + "/blog" }, { "@type": "ListItem", position: 3, name: p.title, item: L.ORIGIN + url }],
    ld: [{ "@context": "https://schema.org", "@type": "Article", headline: p.title, description: p.description, datePublished: p.date || undefined, image: L.ORIGIN + "/brand/qlarity-og.png",
      mainEntityOfPage: L.ORIGIN + url, publisher: { "@id": L.ORIGIN + "/#org" } }],
    body: '<article class="post">' + p.body + "</article>\n" + L.ctaBand("See What Your Ad Spend Really Delivers.", "Bring your ads, leads and sales together in one place.", { alt: true }),
  })));
});

/* legal pages: their text lives in site/legal/*.html */
["privacy", "terms"].forEach((n) => {
  const meta = JSON.parse(fs.readFileSync(path.join(__dirname, "legal", n + ".json"), "utf8"));
  out.push(write(n + ".html", L.page({ path: "/" + n, name: meta.title.replace(/ · Qlarity$/, ""), title: meta.title, description: meta.description,
    body: '<article class="legal wrap-narrow">' + fs.readFileSync(path.join(__dirname, "legal", n + ".html"), "utf8") + "</article>" })));
});

/* sitemap: public pages + articles (legal pages kept) */
const today = new Date().toISOString().slice(0, 10);
const urls = PAGES.map((p) => [p.path, p.priority || (p.path === "/" ? "1.0" : "0.9")])
  .concat(posts.map((p) => ["/blog/" + p.slug, "0.8"]), [["/privacy", "0.3"], ["/terms", "0.3"]]);
out.push(write("sitemap.xml", '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((u) => "  <url><loc>" + L.ORIGIN + u[0] + "</loc><lastmod>" + today + "</lastmod><priority>" + u[1] + "</priority></url>").join("\n") + "\n</urlset>\n"));

console.log("Built " + out.length + " files:\n  " + out.join("\n  "));
