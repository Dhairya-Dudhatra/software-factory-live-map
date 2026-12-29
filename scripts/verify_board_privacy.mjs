#!/usr/bin/env node
/**
 * Live privacy gate for the owner-only Ticket Board.
 * Launches headless Chrome against the deployed URL (bypassing curl 429) and asserts:
 *   1. Unauthenticated GET /api/owner and GET /api/owner?board=1 return { authenticated: false }
 *      with zero board/ticket/Linear/agent data.
 *   2. Public /status.json and /board.html contain zero ticket IDs (AIOS-\d+),
 *      zero Linear issue URLs, zero cursor.com/agents/bc- URLs, and zero private brand names.
 *   3. /board.html renders the locked state with zero ticket tiles when unauthenticated.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";

const urlIdx = process.argv.indexOf("--url");
const BASE_URL = (urlIdx !== -1 && process.argv[urlIdx + 1] ? process.argv[urlIdx + 1] : "https://ddudhatr-live-bot-map.vercel.app").replace(/\/+$/, "");

const FORBIDDEN_PATTERNS = [
  { name: "ticket ID", re: /\bAIOS-\d+\b/ },
  { name: "Linear URL", re: /https?:\/\/linear\.app\//i },
  { name: "Linear issue path", re: /linear\.app\/[A-Za-z0-9_-]+\/issue\//i },
  { name: "Cursor agent URL", re: /cursor\.com\/agents\/bc-/i },
  { name: "private brand", re: new RegExp(["stack"+"gen", "appcd"+"-dev", "infra"+"ops", "devopsnow"+"-deployments"].join("|"), "i") },
];

function findChrome() {
  for (const bin of ["google-chrome", "chromium", "chromium-browser", "/usr/bin/google-chrome", "/usr/bin/chromium"]) {
    try {
      const p = execFileSync("which", [bin], { encoding: "utf8" }).trim();
      if (p) return p;
    } catch {}
    if (bin.startsWith("/") && fs.existsSync(bin)) return bin;
  }
  throw new Error("No Chrome/Chromium binary found");
}

function assertClean(label, text) {
  for (const { name, re } of FORBIDDEN_PATTERNS) {
    if (re.test(text)) {
      throw new Error(`PRIVACY FAILURE in ${label}: matched ${name}`);
    }
  }
}

async function runCdp(port, fn) {
  const list = await new Promise((resolve, reject) => {
    http.get(`http://127.0.0.1:${port}/json/list`, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => { try { resolve(JSON.parse(data)); } catch (e) { reject(e); } });
    }).on("error", reject);
  });
  const target = list.find((t) => t.type === "page") || list[0];
  if (!target?.webSocketDebuggerUrl) throw new Error("No CDP page target");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let nextId = 1;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message));
      else res(msg.result);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = nextId++;
    pending.set(id, { res, rej });
    ws.send(JSON.stringify({ id, method, params }));
  });
  try {
    return await fn(send);
  } finally {
    ws.close();
  }
}

const chrome = findChrome();
const port = 9400 + Math.floor(Math.random() * 400);
const userData = `/tmp/lbm-privacy-chrome-${port}`;
const proc = spawn(chrome, [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${userData}`,
  "about:blank",
], { stdio: "ignore" });

try {
  for (let i = 0; i < 40; i++) {
    try {
      await new Promise((res, rej) => http.get(`http://127.0.0.1:${port}/json/version`, res).on("error", rej));
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }

  await runCdp(port, async (send) => {
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Page.navigate", { url: `${BASE_URL}/board.html` });
    await new Promise((r) => setTimeout(r, 2500));

    const evalJs = async (expression) => {
      const out = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (out.exceptionDetails) throw new Error(out.exceptionDetails.text || "JS error");
      return out.result?.value;
    };

    const result = await evalJs(`(async () => {
      const r1 = await fetch("/api/owner", { credentials: "same-origin", cache: "no-store" });
      const t1 = await r1.text();
      const r2 = await fetch("/api/owner?board=1", { credentials: "same-origin", cache: "no-store" });
      const t2 = await r2.text();
      const r3 = await fetch("/status.json", { cache: "no-store" });
      const t3 = await r3.text();
      const r4 = await fetch("/board.html", { cache: "no-store" });
      const t4 = await r4.text();
      const domText = document.body ? document.body.innerText : "";
      const tileCount = document.querySelectorAll(".kb-tile").length;
      const boardNavVisible = Boolean(document.querySelector('[data-owner-nav="board"]'));
      return { s1: r1.status, t1, s2: r2.status, t2, s3: r3.status, t3, s4: r4.status, t4, domText, tileCount, boardNavVisible };
    })()`);

    const j1 = JSON.parse(result.t1);
    const j2 = JSON.parse(result.t2);
    if (j1.authenticated !== false || "feed" in j1 || "board" in j1 || "fallback" in j1) {
      throw new Error("Unauthenticated /api/owner leaked data: " + result.t1);
    }
    if (j2.authenticated !== false || "board" in j2 || "boardFallback" in j2 || "tickets" in j2) {
      throw new Error("Unauthenticated /api/owner?board=1 leaked data: " + result.t2);
    }
    assertClean("/api/owner", result.t1);
    assertClean("/api/owner?board=1", result.t2);
    assertClean("/status.json", result.t3);
    assertClean("/board.html", result.t4);
    assertClean("locked board DOM", result.domText);
    if (result.tileCount !== 0) {
      throw new Error(`Expected 0 tiles when locked, found ${result.tileCount}`);
    }
    if (result.boardNavVisible) {
      throw new Error("Board nav tab should be hidden when Owner Mode is locked");
    }
    console.log("[postdeploy-privacy] PASS: unauthenticated /api/owner, /api/owner?board=1, /status.json, and /board.html leak 0 board data.");
  });
} finally {
  proc.kill("SIGKILL");
  fs.rmSync(userData, { recursive: true, force: true });
}
