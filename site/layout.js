// Shared page shell for the marketing site: <head> (SEO, Open Graph, Twitter, JSON-LD, GTM), header, footer.
// Pages are written by site/build.js; edit here, then run `npm run build:site`.
"use strict";
const LOGOS = require("./logos.json");

const ORIGIN = "https://www.getqlarity.online";   /* the primary domain in Vercel (getqlarity.online redirects here) */
const GTM = "GTM-TVJXDRJR";
/* search engine ownership checks (public codes, not secrets): paste the content="…" value from Google Search Console /
   Bing Webmaster Tools here, then npm run build:site. Leave empty when verifying another way (e.g. a DNS TXT record). */
const VERIFY = { google: "", bing: "" };
/* official profiles (LinkedIn, X, YouTube, Crunchbase…): listed as sameAs so search and AI engines connect them to Qlarity */
const SAME_AS = [];
const SIGNUP = "/app?signup=1";
const LOGIN = "/app";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/* line icons (24×24, stroke) */
const ICON_PATHS = {
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  bars: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  funnel: '<path d="M3 4h18l-7 8v6l-4 2v-8z"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  spark: '<path d="M12 3l1.8 4.6L18 9.4l-4.2 1.8L12 16l-1.8-4.8L6 9.4l4.2-1.8z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  plug: '<path d="M9 2v6M15 2v6M6 8h12v3a6 6 0 0 1-12 0z"/><path d="M12 17v5"/>',
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  grid: '<rect x="3" y="3" width="7" height="8" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="15" width="7" height="6" rx="1.5"/>',
  brands: '<rect x="3" y="4" width="7" height="7" rx="2"/><rect x="14" y="4" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  crown: '<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',
  megaphone: '<path d="M3 11l15-6v14L3 13z"/><path d="M7 13v5a2 2 0 0 0 4 0v-4"/>',
  rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2"/><path d="M9 15l-3-3c2-6 7-9 14-9 0 7-3 12-9 14z"/><circle cx="15" cy="9" r="1.5"/>',
  agency: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
  analyst: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M8 13v-2M11 13V9M14 13v-3"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.5A8 8 0 1 1 21 12z"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2h6"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  webhook: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  code: '<path d="M8 6l-6 6 6 6M16 6l6 6-6 6"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  book: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.3 3.1-6 7-6s7 2.7 7 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M22 20c0-2.7-2-5-4.8-5.8"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
};
const icon = (name, cls) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : "") + ">" + ICON_PATHS[name] + "</svg>";
const iconBox = (name, tone) => '<span class="icon' + (tone ? " " + tone : "") + '">' + icon(name) + "</span>";

/* brand logos: Simple Icons paths (CC0) in each brand's colour; TeleCRM / LeadSquared are their own icons */
function logo(key, label) {
  if (key === "telecrm" || key === "leadsquared") return '<img src="/brand/partners/' + key + '.png" alt="' + esc(label) + ' logo" width="192" height="192" loading="lazy" decoding="async">';
  const L = LOGOS[key];
  if (!L) return null;
  const paths = L.parts ? L.parts.map((p) => '<path d="' + p[0] + '" fill="' + p[1] + '"/>').join("") : '<path d="' + L.d + '" fill="' + L.fill + '"/>';
  return '<svg viewBox="0 0 24 24" role="img" aria-label="' + esc(label) + ' logo">' + paths + "</svg>";   /* no <title>: SEO tools read it as a second page title */
}
const logoTile = (key, label, generic) => {
  const l = key ? logo(key, label) : null;
  return '<span class="logo-tile' + (l ? "" : " generic") + '">' + (l || icon(generic || "plug")) + "</span>";
};

const NAV = [["/platform", "Platform"], ["/features", "Features"], ["/solutions", "Solutions"], ["/integrations", "Integrations"], ["/pricing", "Pricing"], ["/resources", "Resources"]];

function header(path) {
  const cur = (href) => (path === href || (href !== "/" && path.indexOf(href + "/") === 0) ? ' aria-current="page"' : "");
  return '<a class="skip" href="#main">Skip to content</a>\n' +
    '<header class="site-head"><div class="wrap head-in">' +
    '<a class="logo" href="/" aria-label="Qlarity home"><img src="/brand/qlarity-logo-web.webp" alt="Qlarity" width="906" height="326"></a>' +
    '<nav class="nav" aria-label="Main">' + NAV.map((n) => '<a href="' + n[0] + '"' + cur(n[0]) + ">" + n[1] + "</a>").join("") + "</nav>" +
    '<div class="head-cta"><a class="login" href="' + LOGIN + '">Login</a><a class="btn btn-primary btn-sm" href="' + SIGNUP + '" data-cta="header_trial">Start Free Trial</a></div>' +
    '<button class="menu-btn" id="menu-btn" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-nav">' + icon("menu") + "</button>" +
    "</div></header>\n" +
    /* outside <header>: its backdrop-filter would make the fixed menu position against the header instead of the page */
    '<nav class="mobile-nav" id="mobile-nav" aria-label="Mobile" aria-hidden="true">' +
    NAV.map((n) => '<a class="m-link" href="' + n[0] + '"' + cur(n[0]) + ">" + n[1] + "</a>").join("") +
    '<a class="m-link" href="/about">About</a><a class="m-link" href="/contact">Contact</a>' +
    '<div class="m-cta"><a class="btn btn-primary btn-lg" href="' + SIGNUP + '" data-cta="mobile_trial">Start Free Trial</a><a class="btn btn-ghost btn-lg" href="' + LOGIN + '">Login</a></div>' +
    "</nav>";
}

function footer() {
  const col = (title, links) => '<div><p class="foot-h">' + title + "</p><ul>" + links.map((l) => '<li><a href="' + l[0] + '">' + l[1] + "</a></li>").join("") + "</ul></div>";
  return '<footer class="site-foot"><div class="wrap">' +
    '<div class="foot-top">' +
    '<div class="foot-brand"><a href="/" aria-label="Qlarity home"><img src="/brand/qlarity-logo-dark-web.webp" alt="Qlarity" width="906" height="326" loading="lazy"></a>' +
    '<div class="tl">Your Business. Your Data. Complete Clarity.</div><p>Unify marketing, sales and business data with intelligent analytics and AI-powered insights.</p></div>' +
    col("Platform", [["/platform", "Overview"], ["/features", "Features"], ["/integrations", "Integrations"], ["/pricing", "Pricing"]]) +
    col("Solutions", [["/solutions#ceos", "CEOs &amp; Business Owners"], ["/solutions#marketing-teams", "Marketing Teams"], ["/solutions#performance-marketers", "Performance Marketers"], ["/solutions#agencies", "Digital Agencies"], ["/solutions#analysts", "Business Analysts"]]) +
    col("Resources", [["/blog", "Blog"], ["/glossary", "Glossary"], ["/faq", "FAQs"], ["/contact", "Contact Us"], ["/contact?topic=demo", "Book a Demo"]]) +
    col("Legal", [["/privacy", "Privacy Policy"], ["/terms", "Terms &amp; Conditions"], ["/privacy#security", "Data Protection"]]) +
    "</div>" +
    '<div class="foot-bot"><span>© 2026 Qlarity. All rights reserved.</span><span class="tag">From Data to Decisions.</span></div>' +
    "</div></footer>";
}

function head(p) {
  const url = ORIGIN + (p.path === "/" ? "/" : p.path);
  const img = ORIGIN + "/brand/qlarity-og.png";
  const ld = [{
    "@context": "https://schema.org", "@type": "Organization", "@id": ORIGIN + "/#org", name: "Qlarity", url: ORIGIN + "/",
    logo: ORIGIN + "/brand/qlarity-icon-512.png", slogan: "From Data to Decisions.",
    description: "Qlarity is a marketing, sales and business analytics platform powered by AI. It connects ad, CRM and sales data so businesses and agencies see spend, leads, qualified leads, sales and revenue in one place.",
    knowsAbout: ["Marketing analytics", "Business intelligence", "Cost per qualified lead (CPQL)", "Lead quality", "Marketing attribution", "Meta Ads", "Google Ads", "CRM analytics", "AI-powered reporting"],
    sameAs: SAME_AS.length ? SAME_AS : undefined,
  }, {
    "@context": "https://schema.org", "@type": "WebSite", "@id": ORIGIN + "/#site", url: ORIGIN + "/", name: "Qlarity", inLanguage: "en-IN", publisher: { "@id": ORIGIN + "/#org" },
  }, {
    "@context": "https://schema.org", "@type": p.pageType || "WebPage", "@id": url + "#page", url, name: p.title, description: p.description, dateModified: p.modified, inLanguage: "en-IN", isPartOf: { "@id": ORIGIN + "/#site" }, about: p.path === "/" ? { "@id": ORIGIN + "/#app" } : undefined,
    breadcrumb: p.path === "/" ? undefined : { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Home", item: ORIGIN + "/" }].concat(p.crumbs || [{ "@type": "ListItem", position: 2, name: p.name || p.title, item: url }]) },
  }].concat(p.ld || []);
  return '<!DOCTYPE html>\n<html lang="en" class="no-js">\n<head>\n' +
    '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    "<title>" + esc(p.title) + "</title>\n" +
    '<meta name="description" content="' + esc(p.description) + '">\n' +
    (p.noindex ? "" : '<link rel="canonical" href="' + url + '">\n') +
    '<meta name="robots" content="' + (p.noindex ? "noindex, follow" : "index, follow, max-image-preview:large") + '">\n' +
    '<meta name="theme-color" content="#14213D">\n' +
    (VERIFY.google ? '<meta name="google-site-verification" content="' + esc(VERIFY.google) + '">\n' : "") +
    (VERIFY.bing ? '<meta name="msvalidate.01" content="' + esc(VERIFY.bing) + '">\n' : "") +
    '<meta property="og:type" content="' + (p.ogType || "website") + '">\n<meta property="og:site_name" content="Qlarity">\n' +
    '<meta property="og:title" content="' + esc(p.ogTitle || p.title) + '">\n<meta property="og:description" content="' + esc(p.description) + '">\n' +
    '<meta property="og:url" content="' + url + '">\n<meta property="og:image" content="' + img + '">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n' +
    '<meta property="og:image:alt" content="Qlarity — Your Business. Your Data. Complete Clarity.">\n<meta property="og:locale" content="en_IN">\n' +
    '<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="' + esc(p.ogTitle || p.title) + '">\n<meta name="twitter:description" content="' + esc(p.description) + '">\n<meta name="twitter:image" content="' + img + '">\n' +
    '<link rel="icon" href="/favicon.ico" sizes="any">\n<link rel="icon" type="image/png" sizes="192x192" href="/brand/qlarity-icon-192.png">\n<link rel="apple-touch-icon" sizes="180x180" href="/brand/qlarity-icon-180.png">\n<link rel="manifest" href="/site.webmanifest">\n' +
    '<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' +
    '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&amp;family=Playfair+Display:wght@700;800&amp;display=swap">\n' +
    '<link rel="stylesheet" href="/site.css">\n' +
    (p.extraHead || "") +
    '<script type="application/ld+json">' + JSON.stringify(ld).replace(/</g, "\\u003c") + "</script>\n" +
    "<!-- Google Tag Manager -->\n<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','" + GTM + "');</script>\n<!-- End Google Tag Manager -->\n" +
    "</head>\n";
}

function page(p) {
  return head(p) + "<body>\n" +
    '<noscript><iframe src="https://www.googletagmanager.com/ns.html?id=' + GTM + '" height="0" width="0" style="display:none;visibility:hidden" title="Google Tag Manager"></iframe></noscript>\n' +
    header(p.path) + '\n<main id="main">\n' + p.body + "\n</main>\n" + footer() + '\n<script src="/site.js" defer></script>\n' + (p.extraBody || "") + "</body>\n</html>\n";
}

/* the closing call to action used on most pages */
function ctaBand(title, text, opts) {
  opts = opts || {};
  return '<section class="sec' + (opts.alt ? " sec-alt" : "") + '"><div class="wrap"><div class="cta-band reveal"><h2>' + title + "</h2>" + (text ? "<p>" + text + "</p>" : "") +
    '<div class="hero-cta"><a class="btn btn-primary btn-lg" href="' + SIGNUP + '" data-cta="band_trial">' + (opts.primary || "Start Your Free Trial") + "</a>" +
    (opts.noDemo ? "" : '<a class="btn btn-outline-light btn-lg" href="/contact?topic=demo" data-cta="band_demo">' + (opts.secondary || "Book a Demo") + "</a>") + "</div>" +
    '<div class="tag-line">Qlarity — From Data to Decisions.</div></div></div></section>';
}

module.exports = { ORIGIN, SIGNUP, LOGIN, esc, icon, iconBox, logo, logoTile, page, ctaBand };
