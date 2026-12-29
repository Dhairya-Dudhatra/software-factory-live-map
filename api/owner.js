const crypto = require("crypto");

const COOKIE = "lbm_owner";
const MAX_AGE = 2592000;
const attempts = new Map();

function digest(value) {
  return crypto.createHash("sha256").update(String(value)).digest();
}

function configured() {
  return Boolean(process.env.OWNER_PASSCODE && process.env.OWNER_SESSION_SECRET && process.env.OWNER_FEED_URL);
}

function sign(payload) {
  return crypto.createHmac("sha256", process.env.OWNER_SESSION_SECRET)
    .update(payload)
    .update("\0")
    .update(digest(process.env.OWNER_PASSCODE))
    .digest("base64url");
}

function createSession() {
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(JSON.stringify({
    role: "owner", iat: now, exp: now + MAX_AGE, nonce: crypto.randomBytes(16).toString("hex")
  })).toString("base64url");
  return payload + "." + sign(payload);
}

function authenticated(req) {
  if (!configured()) return false;
  try {
    const cookies = String(req.headers.cookie || "").split(";");
    const entry = cookies.map((c) => c.trim()).find((c) => c.startsWith(COOKIE + "="));
    if (!entry) return false;
    const token = entry.slice(COOKIE.length + 1);
    if (token.length > 1024) return false;
    const parts = token.split(".");
    if (parts.length !== 2) return false;
    const [payload, signature] = parts;
    if (!crypto.timingSafeEqual(digest(signature), digest(sign(payload)))) return false;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const now = Math.floor(Date.now() / 1000);
    return data.role === "owner" && Number.isInteger(data.exp) && data.exp > now &&
      Number.isInteger(data.iat) && data.iat <= now + 60;
  } catch {
    return false;
  }
}

function cookie(value, maxAge) {
  return COOKIE + "=" + value + "; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=" + maxAge;
}

function encryptionKey() {
  return crypto.createHmac("sha256", process.env.OWNER_SESSION_SECRET)
    .update("lbm-owner-feed-encryption-v1").digest();
}

function fallbackUrl() {
  const url = new URL(process.env.OWNER_FEED_URL);
  const name = crypto.createHmac("sha256", process.env.OWNER_SESSION_SECRET)
    .update("lbm-owner-feed-fallback-v1:" + url.pathname).digest("hex");
  url.pathname = "/owner-" + name + ".json";
  url.search = "";
  return url.href;
}

function boardUrl() {
  const url = new URL(process.env.OWNER_FEED_URL);
  const name = crypto.createHmac("sha256", process.env.OWNER_SESSION_SECRET)
    .update("lbm-owner-board-v1:" + url.pathname).digest("hex");
  url.pathname = "/owner-board-" + name + ".json";
  url.search = "";
  return url.href;
}

function decryptFallback(envelope) {
  if (!envelope || envelope.v !== 1) throw new Error("Invalid envelope");
  const iv = Buffer.from(String(envelope.iv || ""), "base64");
  const tag = Buffer.from(String(envelope.tag || ""), "base64");
  const data = Buffer.from(String(envelope.data || ""), "base64");
  if (iv.length !== 12 || tag.length !== 16) throw new Error("Invalid envelope");
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(data), decipher.final()]);
  return JSON.parse(plain.toString("utf8"));
}

async function readBody(req) {
  if (req.body !== undefined) {
    if (typeof req.body === "string") {
      if (req.body.length > (authenticated(req) ? 262144 : 4096)) throw new Error("Body too large");
      return JSON.parse(req.body);
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > (authenticated(req) ? 262144 : 4096)) throw new Error("Body too large");
      return JSON.parse(req.body.toString("utf8"));
    }
    return req.body;
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += Buffer.byteLength(chunk);
    if (size > (authenticated(req) ? 262144 : 4096)) throw new Error("Body too large");
    chunks.push(Buffer.from(chunk));
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("Vercel-CDN-Cache-Control", "no-store");
  res.setHeader("Vary", "Cookie");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const send = (status, body) => {
    res.statusCode = status;
    res.end(JSON.stringify(body));
  };

  if (req.method === "GET") {
    if (!authenticated(req)) return send(200, { authenticated: false });
    let wantBoard = false;
    try {
      const reqUrl = new URL(req.url || "/api/owner", "http://localhost");
      wantBoard = reqUrl.searchParams.get("board") === "1";
    } catch {}
    if (wantBoard) {
      try {
        const upstream = await fetch(boardUrl(), { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
        if (!upstream.ok) throw new Error("Board unavailable");
        const envelope = await upstream.json();
        const board = decryptFallback(envelope);
        return send(200, { authenticated: true, board });
      } catch {
        return send(200, { authenticated: true, boardFallback: { url: boardUrl() } });
      }
    }
    try {
      const upstream = await fetch(process.env.OWNER_FEED_URL, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
      if (!upstream.ok) throw new Error("Feed unavailable");
      const feed = await upstream.json();
      return send(200, { authenticated: true, feed });
    } catch {
      // Blob may challenge server-side requests. The authenticated browser can
      // relay an encrypted copy, which only this server can decrypt.
      return send(200, { authenticated: true, fallback: { url: fallbackUrl() } });
    }
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return send(405, { error: "Method not allowed" });
  }

  const origin = req.headers.origin;
  if (origin) {
    try {
      if (new URL(origin).host !== req.headers.host) return send(403, { authenticated: false, error: "Invalid origin" });
    } catch {
      return send(403, { authenticated: false, error: "Invalid origin" });
    }
  }
  if (req.headers["sec-fetch-site"] === "cross-site") {
    return send(403, { authenticated: false, error: "Invalid origin" });
  }

  let body;
  try {
    body = await readBody(req);
  } catch {
    return send(400, { authenticated: false, error: "Invalid request" });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return send(400, { authenticated: false, error: "Invalid request" });
  }

  if (body.action === "fallback") {
    if (!authenticated(req)) return send(403, { authenticated: false, error: "Owner session required" });
    try {
      return send(200, { authenticated: true, feed: decryptFallback(body.envelope) });
    } catch {
      return send(400, { authenticated: true, error: "Owner links are temporarily unavailable" });
    }
  }

  if (body.action === "board_fallback") {
    if (!authenticated(req)) return send(403, { authenticated: false, error: "Owner session required" });
    try {
      return send(200, { authenticated: true, board: decryptFallback(body.envelope) });
    } catch {
      return send(400, { authenticated: true, error: "Owner board is temporarily unavailable" });
    }
  }

  if (body.action === "logout") {
    res.setHeader("Set-Cookie", cookie("", 0));
    return send(200, { authenticated: false });
  }

  if (!configured()) return send(503, { authenticated: false, error: "Owner mode is unavailable" });

  const ip = String(req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
  const now = Date.now();
  for (const [key, value] of attempts) {
    if (value.until <= now) attempts.delete(key);
  }
  const record = attempts.get(ip) || { count: 0, until: now + 60000 };
  if (record.count >= 10) {
    res.setHeader("Retry-After", "60");
    return send(429, { authenticated: false, error: "Too many attempts. Try again in a minute." });
  }

  const passcode = typeof body.passcode === "string" ? body.passcode : "";
  if (passcode.length > 1024 || !crypto.timingSafeEqual(digest(passcode), digest(process.env.OWNER_PASSCODE))) {
    record.count += 1;
    if (attempts.size >= 1000 && !attempts.has(ip)) attempts.delete(attempts.keys().next().value);
    attempts.set(ip, record);
    return send(403, { authenticated: false, error: "Invalid passcode" });
  }
  attempts.delete(ip);
  res.setHeader("Set-Cookie", cookie(createSession(), MAX_AGE));
  return send(200, { authenticated: true });
};
