// Attribution suite endpoint (one Vercel function for all of it, to stay within the plan's function limit).
// Members (sign-in token + x-org-id header, same rule as the database):
//   GET  ?op=perf|attribution|trend|mobile&from=&to=&brand=[&model=&by=&granularity=]   (mobile = the Android app's dashboard in one call)   · ?op=journey&id=   · ?op=find&q=
//   GET  ?op=capi-status[&days=7] · ?op=audiences-status · ?op=tracking-status[&days=7] · ?op=signal-health[&days=30]
//   POST ?op=capi-run · ?op=audiences-run   (admins / editors)       POST ?op=ask {question, history, context}
//   POST ?op=ai-models {provider} · ?op=ai-test   (workspace owners: Settings › AI)
// Scheduler (pg_cron Vault key or CRON_SECRET), once per workspace:  POST ?op=cron&mode=capi|audiences|digest&org=<id>
//   GET  ?op=app-version · ?op=apk   (public: Android app release info & APK download)
// Machine access (a workspace API key):  /api/mcp (MCP server)  ·  GET ?op=ext&from=&to= (Chrome extension)
const fs = require("fs");
const path = require("path");
const D = require("./_db");
const U = require("./_suite");

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
const body = (req) => { let b = req.body; if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } } return b || {}; };

const DEFAULT_ANDROID_VERSION_CODE = 2;
const DEFAULT_ANDROID_VERSION_NAME = "1.1";
const DEFAULT_ANDROID_RELEASE_NOTES = "Live workspace sync, real-time analytics without sample data, Ask Qlarity AI insights, and in-app update checking.";
const DEFAULT_ANDROID_FEATURES = ["Live workspace sync", "Real-time KPIs & trends", "Ask Qlarity AI insights", "In-app update check"];

function findLocalApk() {
  const candidates = [
    path.join(process.cwd(), "downloads", "qlarity-android.apk"),
    path.join(process.cwd(), "app", "build", "outputs", "apk", "debug", "app-debug.apk"),
    path.join(process.cwd(), ".build-outputs", "app-debug.apk")
  ];
  for (const p of candidates) {
    try {
      const st = fs.statSync(p);
      if (st.isFile() && st.size > 0) return { filePath: p, size: st.size, mtime: st.mtime.toISOString() };
    } catch (e) {}
  }
  return null;
}

/* On Vercel a function can't read the website's files, so downloads/qlarity-android.apk is looked up as a page of the site itself
   (a HEAD request to this deployment, own host only; remembered for a minute). Locally (npm start) the file is read directly. */
const APK_PATH = "/downloads/qlarity-android.apk";
let siteApkMemo = { at: 0, origin: "", v: null };
function siteOrigin(req) {
  const h = String((req && req.headers && (req.headers["x-forwarded-host"] || req.headers.host)) || "").split(",")[0].trim().toLowerCase();
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(h)) return "http://" + h;
  if (/^[a-z0-9.-]+(:\d+)?$/.test(h) && (h === "getqlarity.online" || /\.getqlarity\.online$/.test(h) || /\.vercel\.app$/.test(h))) return "https://" + h;
  const app = String(process.env.APP_URL || "").trim().replace(/\/+$/, "");
  return /^https:\/\/[^\s/]+$/i.test(app) ? app : "";
}
async function siteApk(req) {
  const origin = siteOrigin(req); if (!origin) return null;
  if (siteApkMemo.origin === origin && Date.now() - siteApkMemo.at < 60000) return siteApkMemo.v;
  let v = null;
  try {
    const r = await fetch(origin + APK_PATH, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(4000) });
    const size = +r.headers.get("content-length") || 0, type = String(r.headers.get("content-type") || "");
    if (r.status === 200 && size > 100000 && !/text\/html/i.test(type)) {
      const lm = Date.parse(r.headers.get("last-modified") || "");
      v = { url: APK_PATH, size, mtime: isFinite(lm) ? new Date(lm).toISOString() : null };
    }
  } catch (e) { v = null; }
  siteApkMemo = { at: Date.now(), origin, v };
  return v;
}

async function appReleaseInfo(req) {
  const codeRaw = parseInt(process.env.ANDROID_VERSION_CODE || "", 10);
  const versionCode = isFinite(codeRaw) && codeRaw > 0 ? codeRaw : DEFAULT_ANDROID_VERSION_CODE;
  const versionName = String(process.env.ANDROID_VERSION_NAME || DEFAULT_ANDROID_VERSION_NAME).trim() || DEFAULT_ANDROID_VERSION_NAME;
  const envUrl = String(process.env.ANDROID_APK_URL || "").trim();
  const validEnvUrl = /^https?:\/\/\S+$/i.test(envUrl) ? envUrl : "";
  const local = validEnvUrl ? null : (findLocalApk() || (await siteApk(req)));
  const apkAvailable = !!(validEnvUrl || local);
  const releaseNotes = String(process.env.ANDROID_RELEASE_NOTES || DEFAULT_ANDROID_RELEASE_NOTES).trim();
  return {
    appName: process.env.APP_NAME || "Qlarity",
    versionCode,
    versionName,
    apkAvailable,
    downloadUrl: validEnvUrl ? validEnvUrl : (local ? "/api/suite?op=apk" : null),
    source: validEnvUrl ? "external" : (local ? "local" : "none"),
    fileSizeBytes: local ? local.size : null,
    updatedAt: local ? local.mtime : null,
    releaseNotes,
    features: DEFAULT_ANDROID_FEATURES
  };
}

async function serveApk(req, res) {
  const envUrl = String(process.env.ANDROID_APK_URL || "").trim();
  if (/^https?:\/\/\S+$/i.test(envUrl)) {
    res.statusCode = 302;
    res.setHeader("location", envUrl);
    res.setHeader("cache-control", "no-store");
    return res.end();
  }
  const local = findLocalApk();
  if (!local) {
    const site = await siteApk(req);   // published with the website: send the browser / app straight to it
    if (site) { res.statusCode = 302; res.setHeader("location", site.url); res.setHeader("cache-control", "no-store"); return res.end(); }
    return D.send(res, 404, { error: "No APK file is published on this server yet. Set ANDROID_APK_URL in Vercel or place a release build at downloads/qlarity-android.apk." });
  }
  const info = await appReleaseInfo(req);
  const safeVer = info.versionName.replace(/[^a-zA-Z0-9._-]/g, "");
  res.statusCode = 200;
  res.setHeader("content-type", "application/vnd.android.package-archive");
  res.setHeader("content-disposition", 'attachment; filename="Qlarity-v' + (safeVer || "latest") + '.apk"');
  res.setHeader("content-length", String(local.size));
  res.setHeader("cache-control", "no-store");
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(local.filePath).pipe(res);
}

async function cron(req, res, mode) {
  if (!(await D.cronAllowed(req))) return D.send(res, 401, { error: "Not allowed" });
  const org = await D.orgById(req.query.org);
  if (!org) return D.send(res, 404, { error: "Unknown workspace" });
  if (D.planOf(org).expired) return D.send(res, 200, { skipped: "Plan or trial has ended: the workspace is read-only until it is renewed." });
  return D.withOrg(org, async () => {
    const S = await D.orgSettings();
    if (mode === "capi") return D.send(res, 200, await require("./_capi").run(S));
    if (mode === "audiences") return D.send(res, 200, await require("./_audiences").run(S));
    if (mode === "digest") {
      if (!D.planOf(org).limits.ai) return D.send(res, 200, { skipped: "AI insights aren't included in the " + D.planOf(org).label + " plan." });
      if (!(S.ai || {}).digest) return D.send(res, 200, { skipped: "AI digest is off (Settings › Attribution & sync)." });
      const T = require("./_tg"), A = require("./_alertlib");
      if (!(await A.targetOf(D.sbFetch, S))) return D.send(res, 200, { skipped: "No alert channel is connected (Settings › Alerts)." });
      let d; try { d = await require("./_ai").digest(S); } catch (e) { if (e.code === "AI_OFF") return D.send(res, 200, { skipped: "Ask Qlarity is off (Settings › AI)." }); throw e; }
      const sentTo = await A.deliver(D.sbFetch, "ai-digest", "🧠 <b>" + T.esc(D.orgName()) + " AI DIGEST · " + T.esc(U.istDay(-1)) + "</b>\n\n" + T.esc(d.answer) + "\n\n<i>Written by AI from the dashboard's numbers. Check the dashboard before acting on it.</i>");
      return D.send(res, 200, { sent: !!sentTo, chars: d.answer.length });
    }
    return D.send(res, 400, { error: "Unknown mode" });
  });
}
async function ext(req, res) {
  const org = await U.orgFromApiKey(req);
  if (!org) return D.send(res, 401, { error: "Wrong, revoked or missing API key." }, CORS);
  return D.withOrg(org, async () => {
    const S = await D.orgSettings(), P = await U.performance(S, { from: req.query.from, to: req.query.to });
    const by = {}; P.campaigns.forEach((c) => { by[U.lc(c.campaign)] = { brand: c.brand, campaign: c.campaign, spend: c.spend, metaLeads: c.metaLeads, crm: c.crm, ql: c.ql, won: c.won, cpl: c.cpl, cpql: c.cpql, costPerSale: c.costPerSale, qlRate: c.qlRate }; });
    return D.send(res, 200, { workspace: D.orgName(), currency: D.currency(), crm: D.crm(), from: P.from, to: P.to, salesConfigured: P.salesConfigured, campaigns: by }, Object.assign({ "cache-control": "private, max-age=300" }, CORS));
  });
}
async function trackingStatus(S, days) {
  const since = new Date(Date.now() - Math.min(90, days || 7) * 864e5).toISOString();
  let ev = [];
  try { ev = await D.sbAll("web_events?select=vid,kind,channel,host,at&at=gte." + since + "&order=id.desc", 50000); } catch (e) { return { setup: false, error: e.message }; }
  const ch = {}, hosts = {}, vids = new Set(); let forms = 0, wa = 0, calls = 0, last = null;
  ev.forEach((e) => { vids.add(e.vid); if (!last || e.at > last) last = e.at; hosts[e.host] = (hosts[e.host] || 0) + 1;
    if (e.kind === "touch") ch[e.channel] = (ch[e.channel] || 0) + 1; if (e.kind === "form") forms++; if (e.kind === "whatsapp") wa++; if (e.kind === "call") calls++; });
  let ids = 0; try { ids = await D.sbCount("web_identities?select=vid&at=gte." + since); } catch (e) {}
  return { setup: true, days: days || 7, events: ev.length, visitors: vids.size, lastEvent: last, forms, whatsappClicks: wa, callClicks: calls, identified: ids,
    channels: Object.keys(ch).map((k) => ({ channel: k, touches: ch[k], aiSearch: U.AI_NAMES.has(k) })).sort((a, b) => b.touches - a.touches),
    hosts: Object.keys(hosts).map((h) => ({ host: h, events: hosts[h] })).sort((a, b) => b.events - a.events).slice(0, 20),
    allowedDomains: ((S.tracking || {}).domains || []), publicId: D.org().public_id };
}

module.exports = D.logged("suite", async function handler(req, res) {
  const op = String((req.query && req.query.op) || "");
  try {
    if (req.method === "OPTIONS") { res.statusCode = 204; Object.keys(CORS).forEach((k) => res.setHeader(k, CORS[k])); return res.end(); }
    if (op === "cron") return await cron(req, res, String(req.query.mode || ""));
    if (op === "mcp") return await require("./_mcp").handle(req, res);
    if (op === "ext") return await ext(req, res);
    if (op === "app-version") return D.send(res, 200, await appReleaseInfo(req), Object.assign({ "cache-control": "no-store" }, CORS));
    if (op === "apk") return await serveApk(req, res);

    const me = await D.auth(req);
    if (me.error) return D.send(res, me.status, { error: me.error });
    return await D.withOrg(me.org, async () => {
      const canRun = me.role === "admin" || me.role === "editor";
      const S = await D.orgSettings(), q = req.query || {};
      const opt = { from: q.from, to: q.to, days: q.days, brand: q.brand || "", model: q.model, by: q.by, granularity: q.granularity };
      switch (op) {
        case "perf": return D.send(res, 200, await U.performance(S, opt));
        case "attribution": return D.send(res, 200, await U.attribution(S, opt));
        case "trend": return D.send(res, 200, await U.trend(S, opt));
        case "mobile": {
          const rel = await appReleaseInfo(req);
          const mob = await U.mobile(S, opt);
          return D.send(res, 200, Object.assign({
            workspace: { name: D.orgName(), currency: D.currency(), crm: D.crm(), role: me.role, plan: me.plan.label, readOnly: !!me.plan.expired },
            serverVersion: rel.versionName,
            serverVersionCode: rel.versionCode,
            features: {
              liveSync: true,
              salesTracking: !!mob.salesConfigured,
              aiInsights: !!me.plan.limits.ai,
              reportBuilder: !!me.plan.limits.builder
            }
          }, mob), { "cache-control": "private, no-store" });
        }
        case "journey": { const j = await U.journey(S, String(q.id || "")); return j ? D.send(res, 200, j) : D.send(res, 404, { error: "No lead with that id." }); }
        case "find": return D.send(res, 200, { leads: await U.findLeads(q.q) });
        case "capi-status": return D.send(res, 200, await require("./_capi").status(S, Math.min(90, +q.days || 7)));
        case "audiences-status": return D.send(res, 200, await require("./_audiences").status(S));
        case "tracking-status": return D.send(res, 200, await trackingStatus(S, +q.days || 7));
        case "signal-health": return D.send(res, 200, await U.signalHealth(S, +q.days || 30));
        case "capi-run": if (req.method !== "POST") break; if (!canRun) return D.send(res, 403, { error: "Admins and editors only." }); return D.send(res, 200, await require("./_capi").run(S, { force: true }));
        case "audiences-run": if (req.method !== "POST") break; if (!canRun) return D.send(res, 403, { error: "Admins and editors only." }); return D.send(res, 200, await require("./_audiences").run(S, { force: true }));
        case "ask": { if (req.method !== "POST") break;
          if (!me.plan.limits.ai) return D.send(res, 402, { error: "Ask Qlarity isn't included in the " + me.plan.label + " plan. Upgrade to Growth or above to use AI insights.", plan: me.plan.plan });
          if (me.plan.expired) return D.send(res, 402, { error: "Your plan or free trial has ended, so Ask Qlarity is paused. Renew your plan to continue.", plan: me.plan.plan });
          const b = body(req); if (!String(b.question || "").trim()) return D.send(res, 400, { error: "Ask a question." });
          return D.send(res, 200, await require("./_ai").ask(S, b.question, b.history, b.context)); }
        case "ai-models": { if (req.method !== "POST") break; if (!me.owner) return D.send(res, 403, { error: "Only the workspace owner manages AI settings." });
          return D.send(res, 200, { models: await require("./_ai").models(String(body(req).provider || "")) }); }
        case "ai-test": { if (req.method !== "POST") break; if (!me.owner) return D.send(res, 403, { error: "Only the workspace owner manages AI settings." });
          return D.send(res, 200, await require("./_ai").test()); }
      }
      return D.send(res, 400, { error: "Unknown op or method: " + op });
    });
  } catch (e) {
    return D.send(res, 502, { error: String((e && e.message) || e) });
  }
});
