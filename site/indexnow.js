#!/usr/bin/env node
// Tells IndexNow search engines (Bing, Yandex, Seznam, Naver…) that the site's pages changed, so they recrawl them soon.
// Google doesn't use IndexNow: it reads sitemap.xml (submit it once in Google Search Console).
// Run after a deploy that changes pages:  npm run indexnow          (all URLs in sitemap.xml)
//                                          npm run indexnow -- /pricing /blog   (just these)
// The key is public by design: it is served at https://getqlarity.online/<key>.txt so engines can check the request is ours.
"use strict";
const fs = require("fs"), path = require("path");
const ORIGIN = "https://www.getqlarity.online", KEY = "de619f2c52ea0433a2779007152da7e0";
const args = process.argv.slice(2);
const urls = args.length ? args.map((p) => ORIGIN + (p.startsWith("/") ? p : "/" + p))
  : Array.from(fs.readFileSync(path.join(__dirname, "..", "sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1]);
fetch("https://api.indexnow.org/indexnow", {
  method: "POST", headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(ORIGIN).host, key: KEY, keyLocation: ORIGIN + "/" + KEY + ".txt", urlList: urls }),
}).then((r) => {
  // 200 / 202 = accepted; 403 = key file not found on the live site yet (deploy first); 422 = a URL isn't on this host
  console.log("IndexNow answered " + r.status + " for " + urls.length + " URL" + (urls.length === 1 ? "" : "s") + (r.status === 200 || r.status === 202 ? " (accepted)" : ""));
  if (r.status >= 300) process.exitCode = 1;
}).catch((e) => { console.error("IndexNow request failed: " + e.message); process.exitCode = 1; });
