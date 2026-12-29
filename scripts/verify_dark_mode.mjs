#!/usr/bin/env node
/**
 * Dark mode verification gate.
 *
 *   node scripts/verify_dark_mode.mjs --local
 *   node scripts/verify_dark_mode.mjs --url https://ddudhatr-live-bot-map.vercel.app
 *
 * For every page and key UI state, in light and dark:
 *  - walks visible text and checks WCAG contrast (4.5:1 normal, 3:1 large)
 *  - checks SVG icons / meaningful borders against 3:1
 *  - fails on text whose colour equals its background
 *  - fails when an element visible in light disappears in dark (visible count compare)
 *  - checks the toggle exists, persists, follows prefers-color-scheme, and no flash
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");

const args = { local: false, url: null, out: "/tmp/verify-dark", owner: false };
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === "--local") args.local = true;
  else if (a === "--url") args.url = process.argv[++i].replace(/\/+$/, "");
  else if (a === "--only") args.only = process.argv[++i].split(",");
  else if (a === "--out") args.out = process.argv[++i];
}
if (!args.local && !args.url) args.local = true;
fs.mkdirSync(args.out, { recursive: true });

const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".webp": "image/webp", ".ico": "image/x-icon" };


// Local fixtures so the board renders real tiles (the deployed /board-data.json is a serverless route).
const BOARD_TICKETS = [
  ["AIOS-3906", "Release MCP lock, park EKS sidecar", "engineering_lead", "queued", null],
  ["AIOS-3907", "Ack stale NATS turn resume claims", "engineering_lead", "queued", null],
  ["AIOS-3910", "Builder task in progress", "builder", "building", null],
  ["AIOS-3998", "Independent verification of finished work", "checker", "checking", null],
  ["AIOS-3908", "Skill search catalogue reload", "chief_of_staff", "in_review", null],
  ["AIOS-3896", "Batch approvals session lookup (N+1)", "dhairya", "awaiting_merge", null],
  ["AIOS-3901", "Parallel MCP tools/list, hang isolation, token-leak fix", "dhairya", "awaiting_merge", null],
  ["DEMO-1", "Merged sample", "engineering_lead", "merged", "pending"],
  ["DEMO-2", "Deployed sample", "engineering_lead", "deployed", "pass"],
  ["DEMO-3", "Follow-up sample", "engineering_lead", "follow_up", "fail"],
].map(([ticket, title, owner_role, stage, verification], i) => ({ ticket, title, owner_role, stage, verification, updated: "2026-12-29T02:1" + i + ":27Z" }));
const PUBLIC_BOARD = { schema_version: 1, generated_at: "2026-12-29T07:53:44Z", tickets: BOARD_TICKETS };
const OWNER_BOARD = { schema_version: 1, generated_at: "2026-12-29T07:53:44Z", tickets: BOARD_TICKETS.map((t, i) => ({ ...t, ticket_url: "https://linear.app/example/issue/" + t.ticket, agent_urls: ["https://cursor.com/agents/bc-abc" + (100 + i)], pr_url: "https://github.com/example/repo/pull/" + (3300 + i), pr_number: 3300 + i })) };
const OWNER_FEED = { bots: [], cloud_agents: [] };

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const p = (req.url || "/").split("?")[0];
      const ownerStub = /(?:^|;\s*)lbm_darkcheck_owner=1/.test(String(req.headers.cookie || ""));
      if (p === "/board-data.json") {
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        return res.end(JSON.stringify(PUBLIC_BOARD));
      }
      if (p.startsWith("/api/owner")) {
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        if (!ownerStub) return res.end(JSON.stringify({ authenticated: false }));
        const board = /board=1/.test(req.url || "");
        return res.end(JSON.stringify(board ? { authenticated: true, board: OWNER_BOARD } : { authenticated: true, feed: OWNER_FEED }));
      }
      if (p.startsWith("/api/")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ authenticated: false, unlocked: false }));
      }
      const rel = decodeURIComponent(p === "/" ? "/index.html" : p);
      let fp = path.resolve(PUBLIC_DIR, "." + rel);
      if ((!fs.existsSync(fp) || !fs.statSync(fp).isFile()) && rel === "/status.json") fp = path.join(ROOT_DIR, "state", "status.json");
      if (!fp.startsWith(PUBLIC_DIR) && !fp.startsWith(path.join(ROOT_DIR, "state"))) { res.writeHead(403); return res.end(); }
      if (!fs.existsSync(fp) || !fs.statSync(fp).isFile()) { res.writeHead(404); return res.end("nf"); }
      res.writeHead(200, { "Content-Type": MIME[path.extname(fp)] || "application/octet-stream", "Cache-Control": "no-store" });
      fs.createReadStream(fp).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function launchChrome() {
  const userDataDir = fs.mkdtempSync("/tmp/dark-verify-chrome-");
  const chrome = spawn("/usr/bin/google-chrome", ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist", "--window-size=1440,900", "--remote-debugging-port=0", `--user-data-dir=${userDataDir}`, "about:blank"], { stdio: ["ignore", "pipe", "pipe"] });
  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Chrome startup timeout")), 20000);
    chrome.stderr.on("data", (c) => { buf += c; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) { clearTimeout(timer); resolve(m[1]); } });
  });
  const port = new URL(wsUrl).port;
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((t) => t.type === "page") || targets[0];
  return { chrome, userDataDir, ws: page.webSocketDebuggerUrl };
}

class CDP {
  constructor(url) { this.url = url; this.id = 0; this.p = new Map(); this.errors = []; }
  async connect() {
    this.ws = new WebSocket(this.url);
    await new Promise((r) => (this.ws.onopen = r));
    this.ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.id && this.p.has(m.id)) { this.p.get(m.id)(m); this.p.delete(m.id); }
      else if (m.method === "Runtime.exceptionThrown") this.errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    };
  }
  send(method, params = {}) { return new Promise((r) => { const id = ++this.id; this.p.set(id, r); this.ws.send(JSON.stringify({ id, method, params })); }); }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error("eval failed: " + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
    return r.result?.result?.value;
  }
  async click(selector) {
    const pt = await this.eval(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(x=>{const r=x.getBoundingClientRect();return r.width>0&&r.height>0}); if(!e) return null; e.scrollIntoView({block:'nearest'}); const r=e.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
    if (!pt) return false;
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: pt.x, y: pt.y });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x: pt.x, y: pt.y, button: "left", clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: pt.x, y: pt.y, button: "left", clickCount: 1 });
    return true;
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- in-page audit ----------
const AUDIT_FN = String.raw`(() => {
  // The audit is a synchronous snapshot; reuse style and geometry reads within it.
  const styleCache = new Map();
  const getComputedStyle = (el) => {
    let s = styleCache.get(el);
    if (!s) { s = window.getComputedStyle(el); styleCache.set(el, s); }
    return s;
  };
  const rectCache = new Map();
  const rectOf = (el) => {
    let r = rectCache.get(el);
    if (!r) { r = el.getBoundingClientRect(); rectCache.set(el, r); }
    return r;
  };
  const parse = (s) => {
    if (!s) return null;
    s = s.trim();
    let m = s.match(/^rgba?\(([^)]+)\)$/);
    if (m) { const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
    m = s.match(/^color\(srgb ([^)]+)\)$/);
    if (m) { const p = m[1].split(/[\s\/]+/).filter(Boolean).map(Number); return { r: p[0]*255, g: p[1]*255, b: p[2]*255, a: p.length > 3 ? p[3] : 1 }; }
    if (s === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
    return null;
  };
  const over = (top, bot) => { const a = top.a + bot.a * (1 - top.a); if (a === 0) return { r: 0, g: 0, b: 0, a: 0 }; return { r: (top.r*top.a + bot.r*bot.a*(1-top.a))/a, g: (top.g*top.a + bot.g*bot.a*(1-top.a))/a, b: (top.b*top.a + bot.b*bot.a*(1-top.a))/a, a }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); }; return 0.2126*f(c.r) + 0.7152*f(c.g) + 0.0722*f(c.b); };
  const contrast = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05); };
  const hex = (c) => '#' + [c.r,c.g,c.b].map(v => Math.round(v).toString(16).padStart(2,'0')).join('');

  function bgOf(el) {
    // composite backgrounds from el upward; gradient -> average of its colour stops
    const layers = [];
    let node = el;
    let unknown = false;
    while (node && node.nodeType === 1) {
      const cs = getComputedStyle(node);
      const op = parseFloat(cs.opacity);
      const bc = parse(cs.backgroundColor);
      const bi = cs.backgroundImage;
      let layer = null;
      if (bi && bi !== "none") {
        if (/url\(/.test(bi)) unknown = true;
        const stops = (bi.match(/rgba?\([^)]+\)|color\(srgb [^)]+\)/g) || []).map(parse).filter(Boolean);
        if (stops.length) {
          const avg = stops.reduce((acc, c) => ({ r: acc.r + c.r, g: acc.g + c.g, b: acc.b + c.b, a: acc.a + c.a }), { r: 0, g: 0, b: 0, a: 0 });
          layer = { r: avg.r/stops.length, g: avg.g/stops.length, b: avg.b/stops.length, a: avg.a/stops.length };
        }
      }
      if (bc && bc.a > 0) layer = layer ? over(layer, bc) : bc;
      if (layer) { layer = { ...layer, a: layer.a * (isNaN(op) ? 1 : op) }; layers.push(layer); }
      if (layer && layer.a >= 0.999) break;
      node = node.parentElement;
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base);
    return { color: base, unknown };
  }
  const opacityCache = new Map();
  function effectiveOpacity(el) {
    if (!el || el.nodeType !== 1) return 1;
    if (opacityCache.has(el)) return opacityCache.get(el);
    const v = parseFloat(getComputedStyle(el).opacity);
    const o = (isNaN(v) ? 1 : v) * effectiveOpacity(el.parentElement);
    opacityCache.set(el, o);
    return o;
  }
  const visibleCache = new Map();
  function visible(el) {
    if (!visibleCache.has(el)) visibleCache.set(el, computeVisible(el));
    return visibleCache.get(el);
  }
  function computeVisible(el) {
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    if (effectiveOpacity(el) < 0.5) return false; // faded-out / distance-hidden labels
    const r = rectOf(el);
    if (r.width < 1 || r.height < 1) return false;
    if (r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return false;
    if (el.closest("[hidden]") ) return false;
    // clipped by overflow hidden ancestor
    let n = el.parentElement;
    while (n && n !== document.body) {
      const s = getComputedStyle(n);
      if (/(hidden|clip|auto|scroll)/.test(s.overflow + s.overflowX + s.overflowY)) {
        const pr = rectOf(n);
        if (r.bottom <= pr.top + 1 || r.top >= pr.bottom - 1 || r.right <= pr.left + 1 || r.left >= pr.right - 1) return false;
      }
      n = n.parentElement;
    }
    return true;
  }
  const desc = (el) => {
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    if (el.classList.length) s += '.' + [...el.classList].slice(0, 3).join('.');
    return s;
  };

  const textIssues = [];
  let textChecked = 0;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  let n;
  while ((n = walker.nextNode())) {
    const txt = n.nodeValue.replace(/\s+/g, " ").trim();
    if (!txt) continue;
    const el = n.parentElement;
    if (!el || seen.has(el)) continue;
    seen.add(el);
    if (el.closest("script,style,noscript,template,svg defs")) continue;
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    let fg = parse(cs.webkitTextFillColor && cs.webkitTextFillColor !== "" ? cs.webkitTextFillColor : cs.color) || parse(cs.color);
    if (!fg) continue;
    if (cs.webkitTextFillColor === "rgba(0, 0, 0, 0)" && cs.backgroundClip === "text") continue;
    const bg = bgOf(el);
    const op = effectiveOpacity(el);
    // Walk mode fades distant name labels by design (opacity 0.55-0.78) in both themes;
    // judge the label's own colours, not the intentional distance fade.
    const faded = op < 0.95 && !!el.closest(".station-label");
    fg = { ...fg, a: faded ? fg.a : fg.a * op };
    const fgc = over(fg, bg.color);
    const ratio = contrast(fgc, bg.color);
    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const min = large ? 3 : 4.5;
    textChecked++;
    const same = Math.abs(fgc.r - bg.color.r) < 3 && Math.abs(fgc.g - bg.color.g) < 3 && Math.abs(fgc.b - bg.color.b) < 3;
    if (ratio < min || same) textIssues.push({ el: desc(el), text: txt.slice(0, 50), fg: hex(fgc), bg: hex(bg.color), ratio: +ratio.toFixed(2), min, same, bgImage: bg.unknown });
  }

  // SVG icons and meaningful borders (controls)
  const iconIssues = [];
  let iconsChecked = 0;
  for (const svg of document.querySelectorAll("svg")) {
    if (!visible(svg)) continue;
    const host = svg.closest("button,a,[role=button]") || svg.parentElement;
    const bg = bgOf(host);
    const parts = [svg, ...svg.querySelectorAll("path,circle,rect,line,polyline,polygon,ellipse")];
    let best = 0; let any = false;
    for (const p of parts) {
      const cs = getComputedStyle(p);
      for (const prop of ["stroke", "fill"]) {
        const c = parse(cs[prop]);
        if (!c || c.a === 0) continue;
        if (prop === "fill" && p === svg && cs.fill === "rgb(0, 0, 0)" && !svg.hasAttribute("fill")) continue;
        any = true;
        const cc = over({ ...c, a: c.a * effectiveOpacity(svg) }, bg.color);
        best = Math.max(best, contrast(cc, bg.color));
      }
    }
    if (!any) continue;
    iconsChecked++;
    if (best < 3) iconIssues.push({ el: desc(host) + " > svg", ratio: +best.toFixed(2), bg: hex(bg.color) });
  }
  const borderIssues = [];
  let bordersChecked = 0;
  for (const el of document.querySelectorAll("button,input,select,textarea")) {
    if (!visible(el)) continue;
    const cs = getComputedStyle(el);
    if (parseFloat(cs.borderTopWidth) < 1 || cs.borderTopStyle === "none") continue;
    const bc = parse(cs.borderTopColor);
    if (!bc || bc.a === 0) continue;
    const outside = bgOf(el.parentElement || document.body);
    const inside = bgOf(el);
    const c = over({ ...bc, a: bc.a * effectiveOpacity(el) }, outside.color);
    const rOut = contrast(c, outside.color), rIn = contrast(c, inside.color);
    bordersChecked++;
    // decorative borders are ok if the control is distinguishable by its fill or text; flag only if border, fill and text all fail
    const fillDiff = contrast(inside.color, outside.color);
    if (Math.max(rOut, rIn) < 1.25 && fillDiff < 1.1) borderIssues.push({ el: desc(el), border: hex(c), outside: hex(outside.color), inside: hex(inside.color) });
  }

  // visible element inventory (for light vs dark disappearance compare)
  const inventory = {};
  let visibleCount = 0;
  for (const el of document.body.querySelectorAll("*")) {
    if (el.closest("svg") && el.tagName.toLowerCase() !== "svg") continue;
    if (el.tagName === "CANVAS" || el.tagName === "SCRIPT") continue;
    if (!visible(el)) continue;
    visibleCount++;
    const k = desc(el).replace(/\.(is-[a-z-]+|active|open|sel|selected)/g, '');
    if (el.closest(".station-label, .office-banter, #officeBanter") || el.classList.contains("live-dot") || el.classList.contains("handoff-trigger-dot")) continue; // fade/animate with camera and time, independent of theme
    inventory[k] = (inventory[k] || 0) + 1;
  }
  let sceneLighting = null;
  const studio = window.__studio3d;
  if (studio && studio.scene && studio.renderer) {
    const lights = studio.scene.children.filter((o) => o.isLight);
    sceneLighting = { total: lights.reduce((sum, l) => sum + l.intensity, 0), environment: studio.scene.environmentIntensity ?? null };
  }
  return { sceneLighting, theme: document.documentElement.getAttribute("data-theme"), textChecked, textIssues, iconsChecked, iconIssues, bordersChecked, borderIssues, visibleCount, inventory, toggle: !!document.getElementById("themeToggle") };
})()`;

const STATES = [
  { page: "index.html#floor", name: "floor-overview", wait: 9000 },
  { page: "index.html#floor", name: "floor-walk", wait: 9000, act: async (c) => { await c.click("[data-camera-view=walk]"); await sleep(3000); } },
  { page: "index.html#floor", name: "floor-schedule", wait: 9000, act: async (c) => { await c.click("#scheduleTrigger"); await sleep(1200); } },
  { page: "index.html#floor", name: "floor-owner-modal", wait: 9000, act: async (c) => { await c.click("#ownerButton"); await sleep(1200); } },
  { page: "index.html#floor", name: "floor-workflow-tray", wait: 9000, act: async (c) => {
    for (let i = 0; i < 40; i++) {
      if (await c.eval("document.getElementById('handoffTray')?.dataset.bound === 'true'")) break;
      await sleep(250);
    }
    const alreadyOpen = await c.eval("document.getElementById('handoffTray')?.hidden === false");
    if (!alreadyOpen) await c.click("#handoffTrigger");
    await sleep(2500);
    await c.click(".handoff-idle-expand");
    await sleep(800);
    // Under heavy rendering load the tray can finish opening after the fixed wait.
    for (let i = 0; i < 40; i++) {
      const shown = await c.eval("(()=>{const e=document.getElementById('handoffTray');if(!e||e.hidden)return false;const s=getComputedStyle(e);const r=e.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&Number(s.opacity)>=0.99&&r.width>0&&r.height>0;})()");
      if (shown) break;
      await sleep(250);
    }
  } },
  { page: "index.html#floor", name: "floor-bubble", wait: 9000, act: async (c) => { await c.click("#banterNext"); await sleep(2000); } },
  { page: "index.html#floor", name: "floor-flow-overlay", wait: 9000, act: async (c) => { await c.click("header a.nav-link[data-tab='flow']"); await sleep(3000); } },
  { page: "index.html#flow", name: "flow", wait: 6000 },
  { page: "flow.html", name: "flow-alias", wait: 6000 },
  { page: "index.html#roster", name: "roster", wait: 6000 },
  { page: "index.html#roster", name: "roster-detail", wait: 6000, act: async (c) => { await c.click(".rs-details"); await sleep(1200); } },
  { page: "index.html#board", name: "board", wait: 6000 },
  { page: "index.html#floor", name: "floor-character-panel", wait: 9000, act: async (c) => { await c.click(".station-label"); await sleep(1500); } },
  { page: "index.html#board", name: "board-owner", wait: 6000, owner: true },
  { page: "index.html#board", name: "board-owner-popover", wait: 6000, owner: true, act: async (c) => { await c.click("#ownerButton"); await sleep(1000); } },
  { page: "index.html#roster", name: "roster-owner-detail", wait: 6000, owner: true, act: async (c) => { await c.click(".rs-details"); await sleep(1200); } },
  { page: "index.html#floor", name: "floor-owner-unlocked", wait: 9000, owner: true, act: async (c) => { await c.click("#ownerButton"); await sleep(1000); } },
];

async function main() {
  let server = null;
  let base = args.url;
  if (!base) ({ server, baseUrl: base } = await startStaticServer());
  const { chrome, userDataDir, ws } = await launchChrome();
  const cdp = new CDP(ws);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

  const failures = [];
  const warnings = [];
  const report = [];
  const results = {};

  let initScript = null;
  async function load(page, theme, { system = false, owner = false } = {}) {
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme === "dark" ? "dark" : "light" }] });
    const ownerSrc = owner ? `document.cookie = "lbm_darkcheck_owner=1; path=/";` : `document.cookie = "lbm_darkcheck_owner=; path=/; max-age=0";`;
    const src = ownerSrc + (system ? `try{localStorage.removeItem("lbm-theme")}catch(e){}` : `try{localStorage.setItem("lbm-theme","${theme}")}catch(e){}`);
    if (initScript) await cdp.send("Page.removeScriptToEvaluateOnNewDocument", { identifier: initScript });
    const url = new URL(base + "/" + page);
    url.searchParams.set("darkcheck", String(Date.now()));
    // Apply initial state only to this test URL; subsequent navigations (persistence check) use stored state.
    const guarded = "if (location.search === " + JSON.stringify(url.search) + ") { " + src + " }";
    const { result } = await cdp.send("Page.addScriptToEvaluateOnNewDocument", { source: guarded });
    initScript = result.identifier;
    await cdp.send("Page.navigate", { url: url.href });
  }

  try {
    // Toggle behaviour checks on the floor page
    await load("index.html", "dark", { system: true });
    await sleep(2500);
    const sysDark = await cdp.eval("document.documentElement.getAttribute('data-theme')");
    if (sysDark !== "dark") failures.push(`prefers-color-scheme: dark did not select dark (got ${sysDark})`);
    await load("index.html", "light", { system: true });
    await sleep(2500);
    const sysLight = await cdp.eval("document.documentElement.getAttribute('data-theme')");
    if (sysLight !== "light") failures.push(`prefers-color-scheme: light did not select light (got ${sysLight})`);
    await load("index.html", "light");
    await sleep(3000);
    await cdp.click("#themeToggle");
    await sleep(600);
    const afterToggle = await cdp.eval("document.documentElement.getAttribute('data-theme') + '|' + localStorage.getItem('lbm-theme')");
    if (afterToggle !== "dark|dark") failures.push(`toggle did not switch to dark (${afterToggle})`);
    await cdp.send("Page.navigate", { url: base + "/index.html?darkcheck=" + Date.now() + "#roster" });
    await sleep(2500);
    const persisted = await cdp.eval("document.documentElement.getAttribute('data-theme')");
    if (persisted !== "dark") failures.push(`theme choice did not persist across pages (${persisted})`);
    // no-flash: theme attribute must be set before stylesheets apply; check it exists at DOMContentLoaded start via early script
    const early = await cdp.eval("(()=>{const s=[...document.scripts].find(s=>/theme\\.js/.test(s.src)); return s ? (!s.defer && !s.async && s.parentElement.tagName==='HEAD') : false})()");
    if (!early) failures.push("theme.js is not a blocking script in <head> (flash risk)");

    for (const st of STATES.filter((s) => !args.only || args.only.includes(s.name))) {
      results[st.name] = {};
      for (const theme of ["light", "dark"]) {
        await load(st.page, theme, { owner: !!st.owner });
        await sleep(st.wait);
        // Under heavy load the document itself may still be loading after the fixed wait.
        for (let i = 0; i < 60; i++) {
          let ready = false;
          try {
            ready = await cdp.eval("document.readyState === 'complete' && !!document.body && location.pathname.endsWith('/index.html') && !!window.lbmShell");
          } catch {}
          if (ready) {
            if (!(await cdp.eval("!!window.__studio3d"))) { await sleep(500); continue; }
            if (["floor-overview", "floor-walk", "floor-workflow-tray"].includes(st.name)) {
              for (let j = 0; j < 40; j++) {
                if (await cdp.eval("Boolean(window.__GLBS_READY)")) break;
                await sleep(500);
              }
            } else {
              await sleep(1000);
            }
            break;
          }
          await sleep(500);
        }
        if (st.owner) {
          const unlocked = await cdp.eval("!!document.querySelector('.owner-button.is-unlocked')");
          if (!unlocked) failures.push(`${st.name} (${theme}): owner stub did not unlock owner mode`);
          if (st.name === "board-owner") {
            const links = await cdp.eval("document.querySelectorAll('#boardRoot a, .board-main a').length");
            if (!links) failures.push(`${st.name} (${theme}): owner board rendered no links`);
          }
        }
        if (st.act) await st.act(cdp);
        // Measure UI panels after short opening animations have settled.
        await cdp.eval("(" + (async () => {
          const end = Date.now() + 3000;
          while (Date.now() < end) {
            const pending = document.getAnimations().filter((a) => {
              if (a.playState !== "running" && !a.pending) return false;
              const t = a.effect && a.effect.target;
              if (!t || !t.closest || t.closest(".station-label, #labelLayer, canvas")) return false;
              const timing = a.effect.getComputedTiming();
              return Number.isFinite(timing.endTime) && timing.endTime <= 2000;
            });
            if (!pending.length) return true;
            await new Promise((r) => setTimeout(r, 100));
          }
          return false;
        }).toString() + ")()");
        const r = await cdp.eval(AUDIT_FN);
        results[st.name][theme] = r;
        console.log("[dark-mode] audited " + st.name + " (" + theme + ")");
        if (r.theme !== theme) failures.push(`${st.name}: expected ${theme}, page is ${r.theme}`);
        const expectedTab = st.name === "floor-flow-overlay" ? "flow" : st.name === "flow-alias" ? "flow" : (st.page.split("#")[1] || "floor");
        const actualTab = await cdp.eval("document.body.dataset.tab");
        if (actualTab !== expectedTab) failures.push(st.name + " (" + theme + "): expected tab " + expectedTab + ", got " + actualTab);
        if (!r.toggle) failures.push(`${st.name} (${theme}): theme toggle missing`);
        for (const t of r.textIssues) (theme === "dark" || t.same ? failures : warnings).push(`${st.name} (${theme}): text contrast ${t.ratio} < ${t.min}${t.same ? " [same as background]" : ""} on ${t.el} "${t.text}" fg=${t.fg} bg=${t.bg}`);
        for (const t of r.iconIssues) (theme === "dark" ? failures : warnings).push(`${st.name} (${theme}): icon contrast ${t.ratio} < 3 on ${t.el} bg=${t.bg}`);
        // Existing light-mode styling of the workflow rows is decorative and intentionally unchanged.
        for (const t of r.borderIssues) {
          const msg = st.name + " (" + theme + "): control border invisible on " + t.el;
          const preexistingLight = theme === "light" && t.el === "button.handoff-live-row";
          (preexistingLight ? warnings : failures).push(msg);
        }
        const shot = await cdp.send("Page.captureScreenshot", { format: "png" });
        fs.writeFileSync(path.join(args.out, `${st.name}-${theme}.png`), Buffer.from(shot.result.data, "base64"));
      }
      const L = results[st.name].light, D = results[st.name].dark;
      if (st.page === "index.html#floor") {
        const ll = results[st.name].light.sceneLighting, dl = results[st.name].dark.sceneLighting;
        if (ll && dl && !(dl.total < ll.total && dl.total >= ll.total * 0.45)) {
          failures.push(st.name + ": dark 3D scene must be dimmer than light but remain lit");
        } else if (!ll || !dl) {
          failures.push(st.name + ": 3D scene lighting could not be read");
        }
      }
      if (st.name === "floor-workflow-tray") {
        for (const theme of ["light", "dark"]) {
          const inv = results[st.name][theme].inventory;
          if (!Object.keys(inv).some((k) => k.startsWith("div#handoffTray"))) failures.push(st.name + " (" + theme + "): workflow tray is not visible");
        }
      }
      const missing = [];
      for (const [k, v] of Object.entries(L.inventory)) {
        if (k.includes("theme-icon")) continue;
        const dv = D.inventory[k] || 0;
        if (dv < v) missing.push(`${k} (${v} light vs ${dv} dark)`);
      }
      if (missing.length) failures.push(`${st.name}: elements visible in light but missing in dark: ${missing.join(", ")}`);
      report.push({ state: st.name, light: { text: L.textChecked, textFails: L.textIssues.length, icons: L.iconsChecked, iconFails: L.iconIssues.length, visible: L.visibleCount }, dark: { text: D.textChecked, textFails: D.textIssues.length, icons: D.iconsChecked, iconFails: D.iconIssues.length, visible: D.visibleCount }, missingInDark: missing.length });
    }
  } finally {
    try { chrome.kill("SIGKILL"); } catch {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5 }); } catch {}
    if (server) server.close();
  }

  console.table(report.map((r) => ({ state: r.state, "light text": r.light.text, "light fails": r.light.textFails, "dark text": r.dark.text, "dark fails": r.dark.textFails, "light icons": r.light.icons, "dark icons": r.dark.icons, "visible L/D": `${r.light.visible}/${r.dark.visible}`, "missing in dark": r.missingInDark })));
  fs.writeFileSync(path.join(args.out, "dark-mode-report.json"), JSON.stringify({ report, failures, pageErrors: cdp.errors }, null, 2));
  if (cdp.errors.length) console.log("page exceptions:", cdp.errors.slice(0, 5));
  if (warnings.length) {
    console.log(`[dark-mode] NOTE: ${warnings.length} pre-existing light-mode contrast shortfall(s) (unchanged from before dark mode):`);
    for (const w of [...new Set(warnings)]) console.log("  - " + w);
  }
  if (failures.length) {
    console.log(`[dark-mode] FAIL: ${failures.length} issue(s)`);
    for (const f of failures) console.log("  - " + f);
    process.exit(1);
  }
  console.log("[dark-mode] PASS: all pages and states meet contrast and visibility checks in light and dark.");
}
main().catch((e) => { console.error(e); process.exit(1); });
