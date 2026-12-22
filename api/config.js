// Tells the page where the database API is (API_URL in Vercel: the EC2 server set up by ec2/setup.sh). Nothing secret is sent:
// the page signs in through /api/auth, and every table is protected by row level security per workspace (db/10-schema.sql).
module.exports = function handler(req, res) {
  let url = String(process.env.API_URL || "").replace(/\/+$/, "");
  const ready = !!(url && process.env.JWT_SECRET);
  if (ready && process.env.LOCAL_PG === "1" && req && req.headers) {
    const origin = String(req.headers.origin || "").trim();
    if (/^https?:\/\/[^/\s]+$/i.test(origin)) {
      url = origin;
    } else {
      const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
      const xfProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
      const refHttps = /^https:\/\//i.test(String(req.headers.referer || ""));
      const proto = xfProto || (refHttps || (req.socket && req.socket.encrypted) ? "https" : "http");
      if (host) url = proto + "://" + host;
    }
  }
  res.statusCode = ready ? 200 : 503;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.end(JSON.stringify(ready ? { apiUrl: url, appName: process.env.APP_NAME || "Qlarity", mail: !!(process.env.SMTP_HOST && process.env.MAIL_FROM) }
    : { error: "API_URL and JWT_SECRET are not set on this site yet." }));
};
