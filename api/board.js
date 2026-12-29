const crypto = require("crypto");

// Public, link-free ticket board, reached as GET /board-data.json (rewritten here,
// because the project firewall denies /api/* paths other than /api/owner).
//
// scripts/publish_owner_board.py uploads the sanitized public payload (only
// ticket, title, owner_role, stage, updated, verification{step,result}) to an
// unguessable public Blob path. Server-side reads of that Blob get Vercel's
// bot checkpoint (HTTP 429), so this function answers with a redirect and the
// visitor's own browser reads the JSON. The redirect carries no body.

function configured() {
  return Boolean(process.env.OWNER_SESSION_SECRET && process.env.OWNER_FEED_URL);
}

function publicBoardUrl() {
  const url = new URL(process.env.OWNER_FEED_URL);
  const name = crypto.createHmac("sha256", process.env.OWNER_SESSION_SECRET)
    .update("lbm-public-board-v1:" + url.pathname).digest("hex");
  url.pathname = "/public-board-" + name + ".json";
  url.search = "";
  return url.href;
}

module.exports = async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    res.statusCode = 405;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ error: "Method not allowed" }));
  }
  if (!configured()) {
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ schema_version: 1, generated_at: null, tickets: [], unavailable: true }));
  }
  res.statusCode = 307;
  res.setHeader("Location", publicBoardUrl());
  res.setHeader("Referrer-Policy", "no-referrer");
  return res.end();
};
