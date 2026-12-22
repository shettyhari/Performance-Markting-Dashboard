// Qlarity Local Development Server
// Serves static dashboard, demo, marketing pages and handles rewrites & local api calls.
const http = require("http");
const fs = require("fs");
const path = require("path");
const url = require("url");

// Load .env.development.local if present
const envPath = path.join(__dirname, ".env.development.local");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split("\n");
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) return;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim();
      if (!process.env[k]) process.env[k] = v;
    }
  });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".apk": "application/vnd.android.package-archive"
};

const REWRITES = {
  "/": "/index.html",
  "/app": "/app.html",
  "/platform": "/platform.html",
  "/features": "/features.html",
  "/solutions": "/solutions.html",
  "/integrations": "/integrations.html",
  "/about": "/about.html",
  "/contact": "/contact.html",
  "/resources": "/resources.html",
  "/faq": "/faq.html",
  "/glossary": "/glossary.html",
  "/pricing": "/pricing.html",
  "/admin": "/admin.html",
  "/privacy": "/privacy.html",
  "/terms": "/terms.html",
  "/blog": "/blog.html"
};

const PORT = process.env.PORT || 3000;

let localPg = null;
let localPgReady = Promise.resolve();
if (!process.env.API_URL) {
  process.env.LOCAL_PG = "1";
  process.env.JWT_SECRET = process.env.JWT_SECRET || "qlarity-local-dev-secret-change-in-production-0123456789";
  process.env.CRON_SECRET = process.env.CRON_SECRET || "qlarity-local-cron-secret";
  process.env.API_URL = "http://127.0.0.1:" + PORT;
  process.env.APP_URL = process.env.APP_URL || ("http://localhost:" + PORT);
  process.env.SUPER_ADMIN_EMAILS = process.env.SUPER_ADMIN_EMAILS || "demo@qlarity.online";
  localPg = require("./api/_localpg");
  localPgReady = localPg.init().catch((err) => {
    console.error("[localpg] Failed to initialize embedded Postgres:", err);
  });
}

const server = http.createServer((req, res) => {
  const parsed = url.parse(req.url, true);
  let pathname = parsed.pathname || "/";

  // Redirects (same as vercel.json "redirects")
  const REDIRECTS = { "/how-it-works": "/#how-it-works", "/roi-calculator": "/pricing", "/index.html": "/" };
  if (REDIRECTS[pathname]) { res.statusCode = 308; res.setHeader("location", REDIRECTS[pathname]); return res.end(); }

  // Handle embedded PostgREST (/rest/v1/*) in local mode
  if (pathname.startsWith("/rest/v1/") && localPg) {
    let bodyData = "";
    req.on("data", (chunk) => { bodyData += chunk; });
    req.on("end", async () => {
      try {
        await localPgReady;
        await localPg.handle(req, res, req.url, bodyData);
      } catch (err) {
        if (!res.headersSent) {
          res.statusCode = 500;
          res.setHeader("content-type", "application/json; charset=utf-8");
          res.end(JSON.stringify({ message: err.message }));
        }
      }
    });
    return;
  }

  // Rewrites
  if (REWRITES[pathname]) {
    pathname = REWRITES[pathname];
  } else if (!pathname.startsWith("/api/") && !pathname.endsWith(".html")) {
    const candidate = path.join(__dirname, pathname + ".html");
    if (fs.existsSync(candidate)) {
      pathname = pathname + ".html";
    }
  }

  // Handle API routes
  if (pathname.startsWith("/api/")) {
    const parts = pathname.slice(5).split("/");
    let endpoint = parts[0];
    const query = Object.assign({}, parsed.query || {});
    if (endpoint === "crm-push") { endpoint = "crm"; if (!query.op) query.op = "push"; }
    else if (endpoint === "crm-cron") { endpoint = "crm"; if (!query.op) query.op = "cron"; }
    else if (endpoint === "google-cron") { endpoint = "google"; if (!query.op) query.op = "cron"; }
    else if (endpoint === "meta-cron") { endpoint = "meta"; if (!query.op) query.op = "cron"; }
    else if (endpoint === "mcp") { endpoint = "suite"; if (!query.op) query.op = "mcp"; }
    const apiFile = path.join(__dirname, "api", endpoint + ".js");
    if (fs.existsSync(apiFile)) {
      let bodyData = "";
      req.on("data", (chunk) => { bodyData += chunk; });
      req.on("end", async () => {
        req.query = query;
        if (bodyData) {
          try { req.body = JSON.parse(bodyData); } catch (e) { req.body = bodyData; }
        } else {
          req.body = {};
        }
        try {
          await localPgReady;
          const handler = require(apiFile);
          await handler(req, res);
        } catch (err) {
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ error: err.message }));
          }
        }
      });
      return;
    }
  }

  // Handle static files
  const safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, "");
  const filePath = path.join(__dirname, safePath);

  if (!filePath.startsWith(__dirname)) {
    res.statusCode = 403;
    return res.end("Forbidden");
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      const notFoundPage = path.join(__dirname, "404.html");
      if (fs.existsSync(notFoundPage)) {
        res.statusCode = 404;
        res.setHeader("content-type", "text/html; charset=utf-8");
        return fs.createReadStream(notFoundPage).pipe(res);
      }
      res.statusCode = 404;
      res.setHeader("content-type", "text/plain; charset=utf-8");
      return res.end("Not Found: " + pathname);
    }
    const ext = path.extname(filePath).toLowerCase();
    res.statusCode = 200;
    res.setHeader("content-type", MIME[ext] || "application/octet-stream");
    fs.createReadStream(filePath).pipe(res);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("\n=======================================================");
  console.log("  Qlarity Server running at:");
  console.log(`  - Landing page:     http://localhost:${PORT}/`);
  console.log(`  - App Dashboard:    http://localhost:${PORT}/app`);
  console.log(`  - Admin Console:    http://localhost:${PORT}/admin`);
  if (localPg) {
    console.log("  - Database mode:    Embedded PGlite (demo@qlarity.online / demo1234)");
  }
  console.log("=======================================================\n");
});
