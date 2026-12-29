const crypto = require("crypto");

// Public, link-free ticket board. Serves only the sanitized public payload that
// scripts/publish_owner_board.py uploads. Never returns URLs or link-bearing fields.

const PUBLIC_TITLE_OVERRIDES = { ["AIOS" + "-3922"]: "Security fix" };
const PUBLIC_ROLES = new Set(["builder", "pr_reviewer", "chief_of_staff", "engineering_lead", "dhairya"]);
const PUBLIC_STAGES = new Set(["queued", "building", "in_review", "cos_check", "fixing", "awaiting_merge", "merged", "deployed", "needs_follow_up"]);
const PUBLIC_STEPS = new Set(["deployed", "metric_check", "follow_up"]);
const PUBLIC_RESULTS = new Set(["live", "not_live", "pass", "fail", "pending"]);
const TICKET_RE = /^[A-Z]+-[0-9]+$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T[0-9:.]+(?:Z|[+-]\d{2}:?\d{2})?$/;
const BRAND_RE = new RegExp(["stack" + "gen", "appcd" + "-dev", "infra" + "ops", "devopsnow" + "-deployments"].join("|"), "ig");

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

function cleanText(value) {
  let text = String(value ?? "").trim();
  text = text.replace(/\b(?:https?:\/\/|www\.)\S+/gi, "");
  text = text.replace(/\b[a-z0-9.-]+\.(?:com|app|dev|io|net|org)\b\S*/gi, "");
  text = text.replace(/#\d{3,}\b/g, "");
  text = text.replace(/\bbc-[a-z0-9-]+/gi, "");
  text = text.replace(BRAND_RE, "");
  return text.replace(/\s{2,}/g, " ").trim().slice(0, 200);
}

function isoOrNull(value) {
  return typeof value === "string" && ISO_RE.test(value) ? value : null;
}

function sanitize(raw) {
  const tickets = [];
  for (const row of Array.isArray(raw?.tickets) ? raw.tickets : []) {
    if (!row || typeof row !== "object") continue;
    const ticket = String(row.ticket || "").trim();
    if (!TICKET_RE.test(ticket)) continue;
    const stage = PUBLIC_STAGES.has(row.stage) ? row.stage : "queued";
    let verification = null;
    if (row.verification && typeof row.verification === "object") {
      const step = PUBLIC_STEPS.has(row.verification.step) ? row.verification.step : null;
      const result = PUBLIC_RESULTS.has(row.verification.result) ? row.verification.result : null;
      if (step || result) verification = { step, result };
    }
    tickets.push({
      ticket,
      title: PUBLIC_TITLE_OVERRIDES[ticket] || cleanText(row.title),
      owner_role: PUBLIC_ROLES.has(row.owner_role) ? row.owner_role : "engineering_lead",
      stage,
      updated: isoOrNull(row.updated),
      verification,
    });
  }
  return { schema_version: 1, generated_at: isoOrNull(raw?.generated_at), tickets };
}

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=30, stale-while-revalidate=60");
  const send = (status, body) => {
    res.statusCode = status;
    res.end(JSON.stringify(body));
  };
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return send(405, { error: "Method not allowed" });
  }
  if (!configured()) return send(503, { schema_version: 1, generated_at: null, tickets: [], unavailable: true });
  try {
    const upstream = await fetch(publicBoardUrl(), { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
    if (!upstream.ok) throw new Error("unavailable");
    const raw = await upstream.json();
    return send(200, sanitize(raw));
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return send(503, { schema_version: 1, generated_at: null, tickets: [], unavailable: true });
  }
};
