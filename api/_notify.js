// Alert channels a workspace admin sets up in Settings › Alerts › More ways to get alerts, beside the shared Qlarity Telegram bot:
//   own Telegram bot (vault alert_tg_token + chat ids), WhatsApp through AiSensy / Interakt / WATI (vault alert_wa_key + an approved
//   template with one variable), email (Qlarity's SMTP) and Slack / Google Chat / Microsoft Teams (vault alert_webhook_url).
// Non-secret choices live in settings.alerts.channels; tokens only in the vault. A channel that fails never stops the others.
const DB = require("./_db");
const T = require("./_tg");

const REPORT_KINDS = { summary: 1, daily: 1, weekly: 1, "ai-digest": 1 };   // "all" also gets these; "alerts" gets the rest
/* what a channel can receive (ch.what = list of these); without ch.what the old level decides: "alerts" = the first four, "all" = everything */
const GROUPS = { critical: ["critical"], performance: ["warning", "cpl"], resolved: ["resolved"], activity: ["activity"],
  summary: ["summary"], daily: ["daily"], weekly: ["weekly"], digest: ["ai-digest"] };
const GROUP_OF = {}; Object.keys(GROUPS).forEach((g) => GROUPS[g].forEach((k) => { GROUP_OF[k] = g; }));
const WA_PROVIDERS = { aisensy: "AiSensy", interakt: "Interakt", wati: "WATI" };
const HOOK_KINDS = { slack: "Slack", gchat: "Google Chat", teams: "Microsoft Teams" };

/* the HTML Telegram gets, as plain text for the other channels */
function plain(html) {
  return String(html == null ? "" : html).replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
}
/* WhatsApp template variables may not hold line breaks, tabs or more than 4 spaces in a row, and stay under 1,024 characters */
function waText(html) {
  const t = plain(html).split(/\n+/).map((l) => l.trim()).filter(Boolean).join(" · ").replace(/\s{2,}/g, " ");
  return t.length > 1000 ? t.slice(0, 997) + "…" : t;
}
const list = (v) => (Array.isArray(v) ? v : String(v || "").split(/[\n,;]+/)).map((x) => String(x).trim()).filter(Boolean);
const digits = (v) => String(v || "").replace(/\D+/g, "");

function channelsOf(S) { const c = ((S && S.alerts) || {}).channels; return c && typeof c === "object" ? c : {}; }
function wants(ch, kind) {
  if (kind === "test") return true;
  if (Array.isArray(ch.what)) return !GROUP_OF[kind] || ch.what.indexOf(GROUP_OF[kind]) >= 0;
  return (ch.level || "alerts") === "all" || !REPORT_KINDS[kind];
}

async function post(url, body, headers) {
  const r = await fetch(url, { method: "POST", headers: Object.assign({ "content-type": "application/json" }, headers || {}), body: JSON.stringify(body) });
  const txt = await r.text().catch(() => "");
  if (!r.ok) throw new Error("answered " + r.status + (txt ? ": " + txt.slice(0, 160) : ""));
  let b = null; try { b = JSON.parse(txt); } catch (e) {}
  return b;
}

/* a channel switched on but not set up (no token / key / address / recipient): kept for Settings, but not a failed delivery,
   so an unfinished channel doesn't fail every alert run (it did: every 5 minutes, 502s in the console) */
const notSetUp = (msg) => Object.assign(new Error(msg), { setup: true });

/* ---------- senders ---------- */
async function sendTelegram(ch, html) {
  const token = await DB.orgSecret("alert_tg_token"), botId = String(token || "").split(":")[0], all = list(ch.chats), chats = all.filter((c) => c !== botId);
  if (!token) throw notSetUp("no bot token saved");
  if (all.length && !chats.length) throw notSetUp("that chat id is the bot's own id (the number before the “:” in its token), and a bot can't message itself. Send /start to the bot from your Telegram, click Find chats and tick your name or group instead.");
  if (!chats.length) throw notSetUp("no chat id");
  for (const c of chats) await T.send(c, html, token);
  return chats.length;
}
/* one number, one template message; the number is the full international number, digits only (91…) */
async function waOne(ch, key, number, text) {
  const p = String(ch.provider || ""), tpl = String(ch.template || "").trim();
  if (!tpl) throw new Error("no template / campaign name");
  if (p === "aisensy") {
    return post("https://backend.aisensy.com/campaign/t1/api/v2", { apiKey: key, campaignName: tpl, destination: number, userName: DB.orgName() + " alerts", templateParams: [text] });
  }
  if (p === "interakt") {   // Interakt's key is used as given after "Basic"; the number goes as country code + national number
    const cc = digits(ch.countryCode || "91"), nat = number.indexOf(cc) === 0 && number.length > 10 ? number.slice(cc.length) : number;
    return post("https://api.interakt.ai/v1/public/message/", { countryCode: "+" + cc, phoneNumber: nat, type: "Template",
      template: { name: tpl, languageCode: String(ch.lang || "en").trim() || "en", bodyValues: [text] } }, { authorization: "Basic " + key.replace(/^Basic\s+/i, "") });
  }
  if (p === "wati") {
    const base = String(ch.endpoint || "").trim().replace(/\/+$/, "");
    if (!/^https:\/\/[^\s/]+\.wati\.io(\/\S*)?$/i.test(base)) throw new Error("the WATI API endpoint must be your https://….wati.io address");
    return post(base + "/api/v1/sendTemplateMessage?whatsappNumber=" + encodeURIComponent(number), { template_name: tpl, broadcast_name: DB.orgName() + " alerts",
      parameters: [{ name: String(ch.param || "1").trim() || "1", value: text }] }, { authorization: "Bearer " + key.replace(/^Bearer\s+/i, "") });
  }
  throw new Error("choose a WhatsApp provider");
}
async function sendWhatsApp(ch, html) {
  const key = await DB.orgSecret("alert_wa_key"), nums = list(ch.numbers).map(digits).filter((n) => n.length >= 10);
  if (!key) throw notSetUp("no API key saved");
  if (!nums.length) throw notSetUp("no WhatsApp number");
  const text = waText(html), errs = [];
  for (const n of nums) { try { await waOne(ch, key, n, text); } catch (e) { errs.push("…" + n.slice(-4) + ": " + e.message); } }
  if (errs.length === nums.length) throw new Error(errs.join("; "));
  return nums.length - errs.length;
}
async function sendEmail(ch, html, kind) {
  const M = require("./_mail"), to = list(ch.to).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
  if (!to.length) throw notSetUp("no email address");
  const text = plain(html), first = (text.split("\n")[0] || "Alert").replace(/[^\w\s·:%₹().,\-–|/&]/g, "").trim().slice(0, 90);
  await M.sendText(to.join(", "), DB.orgName() + " · " + (first || kind), text);
  return to.length;
}
async function sendHook(ch, html) {
  const url = await DB.orgSecret("alert_webhook_url"), kind = String(ch.kind || "slack");
  if (!url) throw notSetUp("no webhook URL saved");
  if (!hookAllowed(url, kind)) throw new Error("that isn't a " + HOOK_KINDS[kind] + " incoming-webhook address");
  const text = plain(html);
  if (kind === "teams") {   // Teams Workflows ("Post to a channel when a webhook request is received") takes an Adaptive Card
    await post(url, { type: "message", attachments: [{ contentType: "application/vnd.microsoft.card.adaptive", content: {
      $schema: "http://adaptivecards.io/schemas/adaptive-card.json", type: "AdaptiveCard", version: "1.4", body: [{ type: "TextBlock", text: text.slice(0, 20000), wrap: true }] } }] });
  } else await post(url, { text: text.slice(0, kind === "gchat" ? 4000 : 39000) });   // Slack and Google Chat both take { text }
  return 1;
}
/* only the chat services' own webhook hosts, so a pasted address can't make the server call anything else */
function hookAllowed(url, kind) {
  let u; try { u = new URL(url); } catch (e) { return false; }
  if (u.protocol !== "https:") return false;
  const h = u.hostname.toLowerCase();
  if (kind === "slack") return h === "hooks.slack.com";
  if (kind === "gchat") return h === "chat.googleapis.com";
  if (kind === "teams") return /(\.|^)(logic\.azure\.com|powerplatform\.com|webhook\.office\.com|office\.com)$/.test(h);
  return false;
}
const SENDERS = { tg: sendTelegram, wa: sendWhatsApp, email: sendEmail, hook: sendHook };
const LABEL = { tg: "Telegram (own bot)", wa: "WhatsApp", email: "Email", hook: "Chat webhook" };

/* send to every channel that is on and wants this kind; returns how many channels took it (sent), how many were tried and how many are
   switched on but not set up (skipped, not counted as tried). Each channel's last result is kept for Settings. */
async function broadcast(sbFetch, S, kind, html, only) {
  const C = channelsOf(S); let names = Object.keys(SENDERS).filter((k) => C[k] && C[k].on && (!only || only === k) && wants(C[k], kind));
  if (!names.length) return { sent: 0, tried: 0, results: {} };
  let prev = {}; try { const r = await sbFetch("alert_state?k=eq.channels&select=v"); prev = (r && r[0] && r[0].v) || {}; } catch (e) {}
  /* a channel may take the performance summary less often than the schedule sends it (ch.summaryEvery minutes) */
  if (kind === "summary" && !only) names = names.filter((k) => { const ev = +C[k].summaryEvery || 0, last = prev[k] && prev[k].lastSummary;
    return !(ev > 30 && last && Date.now() - Date.parse(last) < (ev - 3) * 60000); });
  if (!names.length) return { sent: 0, tried: 0, results: {} };
  const results = {}; let sent = 0, skipped = 0;
  for (const k of names) {
    const was = prev[k] && prev[k].lastSummary ? { lastSummary: prev[k].lastSummary } : {};
    try { await SENDERS[k](C[k], html, kind); results[k] = Object.assign(was, { ok: true, at: new Date().toISOString() }, kind === "summary" ? { lastSummary: new Date().toISOString() } : {}); sent++; }
    catch (e) { if (e && e.setup) skipped++;
      results[k] = Object.assign(was, { ok: false, at: new Date().toISOString(), err: String((e && e.message) || e).slice(0, 300) }, e && e.setup ? { notSetUp: true } : {}); }
  }
  try {
    await sbFetch("alert_state?on_conflict=k", { method: "POST", headers: { prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify([{ k: "channels", v: Object.assign({}, prev, results), updated_at: new Date().toISOString() }]) });
  } catch (e) { /* status only */ }
  return { sent, tried: names.length - skipped, skipped, results };
}
function anyOn(S) { const C = channelsOf(S); return Object.keys(SENDERS).some((k) => C[k] && C[k].on); }

/* own Telegram bot: the chats that wrote to it or added it lately (getUpdates; works while the bot has no webhook of its own) */
async function botChats() {
  const token = await DB.orgSecret("alert_tg_token"); if (!token) throw new Error("Save the bot token first.");
  const me = await T.tg("getMe", {}, token), ups = await T.tg("getUpdates", { limit: 100, allowed_updates: ["message", "my_chat_member", "channel_post"] }, token).catch((e) => { throw new Error(/webhook/i.test(e.message) ? "This bot already has a webhook, so its chats can't be listed here: type the chat id instead." : e.message); });
  const seen = {};
  (ups || []).forEach((u) => { const c = (u.message || u.channel_post || u.my_chat_member || {}).chat; if (c && c.id !== undefined && String(c.id) !== String(me.id)) seen[c.id] = { id: String(c.id), type: c.type, name: c.title || [c.first_name, c.last_name].filter(Boolean).join(" ") || c.username || String(c.id) }; });
  return { bot: me.username, chats: Object.keys(seen).map((k) => seen[k]) };
}

module.exports = { hookAllowed, broadcast, anyOn, channelsOf, botChats, plain, waText, wants, LABEL, WA_PROVIDERS, HOOK_KINDS, REPORT_KINDS, GROUPS };
