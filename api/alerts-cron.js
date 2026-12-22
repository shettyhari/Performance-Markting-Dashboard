// Alerts schedule for one workspace, called once per workspace by the database server's schedule (ec2/fanout.sh, x-cron-secret)
// or any scheduler with x-cron-secret = CRON_SECRET.
//   POST /api/alerts-cron?org=<id>&mode=activity   every 5 minutes: Meta ad account changes (who changed what)
//   POST /api/alerts-cron?org=<id>&mode=summary    every 30 minutes: CPL events (dashboard) + monitoring (alerts with open / resolved tracking, daily / weekly reports)
const D = require("./_db");
const A = require("./_alertlib");
const M = require("./_monitor");
const C = require("./_crmlib");

module.exports = D.logged("alerts-cron", async function handler(req, res) {
  try {
    if (!(await D.cronAllowed(req))) return D.send(res, 401, { error: "Not allowed" });
    const org = await D.orgById(req.query && req.query.org);
    if (!org) return D.send(res, 404, { error: "Unknown workspace" });
    if (D.planOf(org).expired) return D.send(res, 200, { skipped: "Plan or trial has ended: the workspace is read-only until it is renewed." });
    return await D.withOrg(org, async () => {
      const S = await D.orgSettings(), sbFetch = D.sbFetch;
      const mode = String((req.query && req.query.mode) || "summary");
      const hasMeta = !!(await D.orgSecret("meta_access_token"));
      if (mode === "activity") {
        if (!hasMeta) return D.send(res, 200, { skipped: "No Meta token for this workspace." });
        return D.send(res, 200, await A.runActivity(S, sbFetch));
      }
      if (!hasMeta) {
        let hasCrm = false;
        try { hasCrm = (await C.crmAccountStatus(S)).some((a) => a.configured); } catch (e) {}
        if (!hasCrm) {
          try { const r = await sbFetch("crm_leads?select=lead_id&limit=1"); hasCrm = Array.isArray(r) && r.length > 0; } catch (e) {}
        }
        if (!hasCrm) return D.send(res, 200, { skipped: "No Meta token or CRM leads for this workspace." });
      }
      // without Telegram, changes and CPL moves are still recorded for the dashboard
      let mon, cpl;
      try {
        mon = await M.run(S, sbFetch, { noMeta: !hasMeta });
        cpl = hasMeta ? await A.runSummary(S, sbFetch, { recordOnly: true }) : { skipped: "No Meta token (CRM-only mode)." };
      } catch (e) {   // monitoring failed: fall back to the simple 30-minute update + CPL alerts so nothing goes silent
        mon = { error: String((e && e.message) || e) };
        try { cpl = await A.runSummary(S, sbFetch, { noMeta: !hasMeta }); } catch (x) { mon.fallbackError = x.message; }
      }
      return D.send(res, 200, { monitor: mon, cpl });
    });
  } catch (e) { return D.send(res, 502, { error: String((e && e.message) || e) }); }
});
