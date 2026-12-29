#!/usr/bin/env node
/**
 * Automated Live Bot Map 3D Scene Verification Gate.
 *
 * Usage:
 *   node scripts/verify_scene.mjs --local --version v34
 *   node scripts/verify_scene.mjs --url https://ddudhatr-live-bot-map.vercel.app --version live
 *
 * Exits 0 only if every character, navigation check, flow check (when present),
 * and page error check (index, list, flow) passes.
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { spawn, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");
const SPEC_PATH = path.join(__dirname, "scene-spec.json");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".glb": "model/gltf-binary",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

function parseArgs(argv) {
  const args = { local: false, url: null, version: "local", out: null, skipCrops: false, fixtureBuilders: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--local") args.local = true;
    else if (a === "--url" && argv[i + 1]) args.url = argv[++i].replace(/\/+$/, "");
    else if (a === "--version" && argv[i + 1]) args.version = argv[++i];
    else if (a === "--out" && argv[i + 1]) args.out = argv[++i];
    else if (a === "--skip-crops") args.skipCrops = true;
    else if (a === "--fixture-builders" && argv[i + 1]) args.fixtureBuilders = Number(argv[++i]);
  }
  if (!args.local && !args.url) args.local = true;
  if (!args.out) args.out = path.join("/tmp/verify", args.version);
  return args;
}

function startStaticServer(dir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (urlPath === "/api/owner") {
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        return res.end(JSON.stringify({ unlocked: false }));
      }
      if (urlPath === "/board-data.json" || urlPath === "/api/board") {
        // The production route is serverless; serve an empty public board locally.
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        return res.end(JSON.stringify({ schema_version: 1, tickets: [] }));
      }
      let rel = decodeURIComponent(urlPath === "/" ? "/index.html" : urlPath);
      const filePath = path.resolve(dir, "." + rel);
      if (!filePath.startsWith(dir)) {
        res.writeHead(403);
        return res.end("Forbidden");
      }
      fs.stat(filePath, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404);
          return res.end("Not found");
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
          "Content-Type": MIME[ext] || "application/octet-stream",
          "Content-Length": String(st.size),
          "Access-Control-Allow-Origin": "*",
          "Cache-Control": "no-store",
        });
        fs.createReadStream(filePath).pipe(res);
      });
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        const ls = this.listeners.get(msg.method);
        if (ls) for (const fn of ls) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression, awaitPromise = true) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise,
    });
    if (res.exceptionDetails) {
      throw new Error("Eval exception: " + (res.exceptionDetails.exception?.description || res.exceptionDetails.text));
    }
    return res.result?.value;
  }
  async screenshot(filePath) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, Buffer.from(data, "base64"));
  }
  close() {
    try { this.ws?.close(); } catch {}
  }
}

async function launchChrome() {
  const userDataDir = fs.mkdtempSync("/tmp/verify-chrome-");
  const chrome = spawn("/usr/bin/google-chrome", [
    "--headless=new",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu-sandbox",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--window-size=1280,800",
    "--remote-debugging-port=0",
    `--user-data-dir=${userDataDir}`,
    "about:blank",
  ], { stdio: ["ignore", "pipe", "pipe"] });

  let stderrBuf = "";
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Chrome startup timeout: " + stderrBuf)), 20000);
    chrome.stderr.on("data", (chunk) => {
      stderrBuf += chunk.toString();
      const m = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
    chrome.on("exit", (code) => { clearTimeout(timer); reject(new Error("Chrome exited " + code + ": " + stderrBuf)); });
  });

  // Get first page target WebSocket
  const port = new URL(wsUrl).port;
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === "page") || targets[0];
  return {
    chrome,
    userDataDir,
    pageWsUrl: pageTarget.webSocketDebuggerUrl,
    cleanup() {
      try { chrome.kill("SIGKILL"); } catch {}
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeoutMs = 25000, intervalMs = 250) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const v = await fn();
    if (v) return v;
    await sleep(intervalMs);
  }
  return null;
}

function evaluateCharacter(id, charSpec, data, spec) {
  const failures = [];
  if (!data) {
    return { id, label: charSpec.label, pass: false, failures: ["character missing from scene"] };
  }
  const [lx, ly, lz] = data.localPos;
  const z = charSpec.zone;

  // 1. Zone check
  if (lx < z.minX || lx > z.maxX || lz < z.minZ || lz > z.maxZ) {
    failures.push(`out of zone (got [${lx.toFixed(2)}, ${lz.toFixed(2)}], expected x[${z.minX}..${z.maxX}] z[${z.minZ}..${z.maxZ}])`);
  }

  // 2. Real 3D GLB figure check (never flat billboard sprite or procedural doll)
  if (data.isBillboardSprite) {
    failures.push("flat billboard sprite (rotates with camera, not a 3D seated figure)");
  }
  if (charSpec.realism) {
    if (charSpec.realism.assetType && data.assetType !== charSpec.realism.assetType) {
      failures.push(`realism assetType mismatch (got ${data.assetType}, expected ${charSpec.realism.assetType})`);
    }
    if (charSpec.realism.requireLoaded && !data.loaded) {
      failures.push("3D GLB model did not finish loading");
    }
  }

  // 3. Facing check
  if (charSpec.expectedFacing) {
    const [efx, efz] = charSpec.expectedFacing;
    const len = Math.hypot(efx, efz) || 1;
    const [fx, fz] = data.forward || [0, 0];
    const dot = (fx * efx + fz * efz) / len;
    const minDot = charSpec.minFacingDot ?? spec.facingDotMin ?? 0.80;
    if (dot < minDot) {
      failures.push(`not facing target (dot=${dot.toFixed(2)} < ${minDot})`);
    }
  }

  // 4. Posture check (seated vs standing)
  if (id === "creed" && charSpec.posture !== "seated") {
    failures.push("Creed must be specified as seated");
  }
  if ((id === "creed" || id.startsWith("dwight")) && charSpec.posture === "seated") {
    const reach = data.legForwardReach;
    if (!(reach >= 0.20)) {
      failures.push(`${charSpec.label} is standing or not seated (lower-leg forward reach ${Number(reach ?? -1).toFixed(2)}m < 0.20m)`);
    }
    if (!data.nearestMonitor || data.nearestMonitor.dist > (spec.maxMonitorDist ?? 1.2)) {
      failures.push(`${charSpec.label} has no monitor in front (nearest ${data.nearestMonitor ? data.nearestMonitor.dist.toFixed(2) + "m" : "none"})`);
    }
  }
  if (id === "creed") {
    const gap = data.headNeck?.gap;
    if (!(gap <= 0.15)) {
      failures.push(`Creed head detached from neck (head-to-neck gap ${gap == null ? "missing" : Number(gap).toFixed(3) + "m"} > 0.15m)`);
    }
  }
  if (charSpec.posture === "seated") {
    if (!data.chairId) {
      failures.push(`no chair under seated character (nearest chair ${(data.chairDist ?? 99).toFixed(2)}m away)`);
    } else if (data.chairSeatY != null) {
      const diff = Math.abs(data.seatContactY - data.chairSeatY);
      if (diff > spec.seatHeightTolerance) {
        failures.push(`seat height off (contact=${data.seatContactY.toFixed(2)}, chair=${data.chairSeatY.toFixed(2)}, diff=${diff.toFixed(2)}m)`);
      }
    }
  } else if (charSpec.posture === "standing") {
    if (data.bbox) {
      const floorBase = data.space === "ny" ? (data.worldPos[1] - data.localPos[1]) : 0;
      const footOffset = Math.abs(data.bbox.min[1] - floorBase);
      if (footOffset > spec.standingFloorTolerance) {
        failures.push(`standing feet off floor (minY=${data.bbox.min[1].toFixed(2)}, diff=${footOffset.toFixed(2)}m)`);
      }
    }
  }

  // 5. Wall / glass collision & clearance
  if (data.wallIntersections && data.wallIntersections.length > 0) {
    failures.push(`intersects wall/glass: ${data.wallIntersections.join(",")}`);
  }
  if (data.nearestWallDist < charSpec.minWallClearance) {
    failures.push(`too close to wall/glass (${data.nearestWallDist.toFixed(2)}m < ${charSpec.minWallClearance}m, ${data.nearestWallId})`);
  }

  // 6. Desk torso collision
  if (data.deskIntersections && data.deskIntersections.length > 0) {
    failures.push(`torso clips desk: ${data.deskIntersections.join(",")}`);
  }

  // 7. Partner desk check (Creed)
  if (charSpec.requirePartnerDesk && !data.partnerDeskPresent) {
    failures.push("no partner desk across from Creed");
  }

  // 8. Pill visibility rule
  if (Boolean(data.hasPill) !== Boolean(charSpec.hasPill)) {
    failures.push(charSpec.hasPill ? "missing required live-bot pill" : "ambient coworker has forbidden status pill");
  }

  return {
    id,
    label: charSpec.label,
    pass: failures.length === 0,
    failures,
    metrics: {
      localPos: data.localPos.map((n) => Number(n.toFixed(3))),
      forward: data.forward.map((n) => Number(n.toFixed(3))),
      isBillboardSprite: data.isBillboardSprite,
      chairId: data.chairId,
      chairDist: Number((data.chairDist ?? 99).toFixed(3)),
      seatContactY: Number((data.seatContactY ?? 0).toFixed(3)),
      chairSeatY: data.chairSeatY != null ? Number(data.chairSeatY.toFixed(3)) : null,
      nearestWallDist: Number((data.nearestWallDist ?? 99).toFixed(3)),
      nearestWallId: data.nearestWallId,
      hasPill: data.hasPill,
      ...(id === "creed" ? { legForwardReach: data.legForwardReach ?? null, headNeckGap: data.headNeck?.gap ?? null } : {}),
    },
  };
}

async function checkSubpage(cdp, url) {
  const errs = { console: [], page: [], network: [] };
  const onConsole = (p) => { if (p.type === "error") errs.console.push(p.args?.map((a) => a.value || a.description).join(" ") || "console.error"); };
  const onExc = (p) => errs.page.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || "exception");
  const onFail = (p) => { if (!p.canceled) errs.network.push(`FAILED ${p.errorText}`); };
  const onResp = (p) => { if (p.response?.status >= 400 && !p.response.url.includes("favicon")) errs.network.push(`HTTP ${p.response.status} ${p.response.url}`); };

  cdp.on("Runtime.consoleAPICalled", onConsole);
  cdp.on("Runtime.exceptionThrown", onExc);
  cdp.on("Network.loadingFailed", onFail);
  cdp.on("Network.responseReceived", onResp);

  await cdp.send("Page.navigate", { url });
  await sleep(2200);
  // Remove listeners by filtering
  for (const [m, fn] of [
    ["Runtime.consoleAPICalled", onConsole],
    ["Runtime.exceptionThrown", onExc],
    ["Network.loadingFailed", onFail],
    ["Network.responseReceived", onResp],
  ]) {
    const arr = cdp.listeners.get(m);
    if (arr) cdp.listeners.set(m, arr.filter((f) => f !== fn));
  }
  return errs;
}

async function mouseDrag(cdp, x1, y1, x2, y2, { button = "left", modifiers = 0, steps = 12 } = {}) {
  const btnMask = button === "left" ? 1 : button === "right" ? 2 : 0;
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: x1, y: y1, modifiers });
  await cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", x: x1, y: y1, button, buttons: btnMask, clickCount: 1, modifiers });
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await cdp.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: x1 + (x2 - x1) * t,
      y: y1 + (y2 - y1) * t,
      button,
      buttons: btnMask,
      modifiers,
    });
    await sleep(20);
  }
  await cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: x2, y: y2, button, buttons: 0, clickCount: 1, modifiers });
  await sleep(250);
}

async function run() {
  const args = parseArgs(process.argv);
  const spec = JSON.parse(fs.readFileSync(SPEC_PATH, "utf-8"));
  fs.mkdirSync(path.join(args.out, "crops"), { recursive: true });

  let staticSrv = null;
  let baseUrl = args.url;
  if (args.local) {
    staticSrv = await startStaticServer(PUBLIC_DIR);
    baseUrl = staticSrv.baseUrl;
  }
  console.log(`[verify] target=${baseUrl} version=${args.version} out=${args.out}`);

  const browser = await launchChrome();
  const cdp = new CDPClient(browser.pageWsUrl);
  const report = {
    version: args.version,
    baseUrl,
    timestamp: new Date().toISOString(),
    pass: false,
    totalErrors: 0,
    pages: {},
    characters: [],
    liveBotPills: [],
    navigation: {},
    flow: null,
    globalFailures: [],
  };

  try {
    await cdp.connect();
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });

    const indexErrs = { console: [], page: [], network: [] };
    cdp.on("Runtime.consoleAPICalled", (p) => {
      if (p.type === "error") indexErrs.console.push(p.args?.map((a) => a.value || a.description).join(" ") || "console.error");
    });
    cdp.on("Runtime.exceptionThrown", (p) => {
      indexErrs.page.push(p.exceptionDetails?.exception?.description || p.exceptionDetails?.text || "exception");
    });
    cdp.on("Network.loadingFailed", (p) => {
      if (!p.canceled) indexErrs.network.push(`FAILED ${p.errorText}`);
    });
    cdp.on("Network.responseReceived", (p) => {
      if (p.response?.status >= 400 && !p.response.url.includes("favicon")) {
        indexErrs.network.push(`HTTP ${p.response.status} ${p.response.url}`);
      }
    });

    await cdp.send("Page.navigate", { url: `${baseUrl}/index.html?verify=1` });
    const ready = await waitFor(() => cdp.eval("Boolean(window.__GLBS_READY && window.__VERIFY_SCENE__)"), 35000, 300);
    if (!ready) report.globalFailures.push("GLBs did not finish loading within 25s");
    await sleep(1200);

    const hasHook = await cdp.eval("Boolean(window.__VERIFY_SCENE__)");
    if (!hasHook) {
      report.globalFailures.push("window.__VERIFY_SCENE__ debug hook missing (not deployed with ?verify=1 support)");
    } else {
      // Take overview screenshot
      await cdp.screenshot(path.join(args.out, "overview.png"));

      if (args.fixtureBuilders != null && Number.isFinite(args.fixtureBuilders)) {
        const n = Math.max(0, Math.min(8, Math.floor(args.fixtureBuilders)));
        await cdp.eval(`(() => {
          const s = window.__studio3d;
          const baseFeed = s.lastFeed ? structuredClone(s.lastFeed) : { bots: [], cloud_agents: [] };
          baseFeed.cloud_agents = Array.from({ length: ${n} }, (_, i) => ({
            id: "bc-fix0000" + (i + 1),
            title: i === 2 ? "Checker: verify layout" : "Fixture builder task #" + (i + 1),
            room: "cloud_active",
            status: "running",
            pr_status: i % 2 === 1 ? "open" : null,
            doing_now: "Coding",
            owner_bot: "7f85b4f3",
            last_active_pt: "1:45 PM PST",
            pr_url: null,
            agent_url: null,
          }));
          s.updateFromFeed(baseFeed);
        })()`);
        if (n > 0) {
          await waitFor(() => cdp.eval(`Boolean(window.__GLBS_READY && window.__studio3d.cloudEntries.length === ${n} && window.__studio3d.cloudEntries.every(e => e.rig?.typingBones))`), 45000, 300);
        } else {
          await waitFor(() => cdp.eval("Boolean(window.__studio3d.idleDwight?.active && window.__studio3d.idleDwight?.loaded)"), 45000, 300);
        }
        await sleep(800);
      }
      const snap = await cdp.eval("window.__VERIFY_SCENE__.snapshot()");
      report.liveBotPills = snap.liveBotPills || [];
      if (report.liveBotPills.length < 4) {
        report.globalFailures.push(`expected >= 4 live-bot pills, got ${report.liveBotPills.length}`);
      }
      // v36.1: no ceiling meshes in any mode
      report.ceiling = { overviewPresent: Boolean(snap.ceiling?.present), overviewVisible: Boolean(snap.ceiling?.visible), meshCount: snap.ceiling?.meshCount || 0 };
      if ((snap.ceiling?.meshCount || 0) > 0 || snap.ceiling?.present) {
        report.globalFailures.push("ceiling meshes must be absent, found " + (snap.ceiling?.meshCount || 0));
      }
      report.partitions = snap.partitions || null;
      if (!snap.partitions || snap.partitions.freestanding !== 0) {
        report.globalFailures.push("freestanding partitions must be 0 except the accounting half-wall, found " + JSON.stringify(snap.partitions));
      }
      const allowHalfWall = spec.partitions?.allowAccountingHalfWall !== false;
      if (allowHalfWall && (!snap.partitions || snap.partitions.accountingHalfWall < 1)) {
        report.globalFailures.push("accounting half-wall missing");
      } else if (!allowHalfWall && (snap.partitions?.accountingHalfWall || 0) > 0) {
        report.globalFailures.push("accounting half-wall must be removed, found " + snap.partitions.accountingHalfWall);
      }
      // v39: Creed keeps the single red pen in his hand. The old runtime cleanup
      // repainted that pen to skin, so the gate now fails if the cleanup ran.
      report.creedHandPen = snap.creedHandPen || { cleaned: false };
      if (snap.creedHandPen?.cleaned) {
        report.globalFailures.push("Creed's hand pen was removed by the runtime cleanup");
      }

      // Per-character evaluation + crops (core 3 + either idle Dwight or every active seated Dwight)
      const activeDwightIds = Object.keys(snap.characters).filter((k) => /^dwight-\d+$/.test(k)).sort((a, b) => Number(a.split("-")[1]) - Number(b.split("-")[1]));
      const charEntries = [];
      for (const [id, charSpec] of Object.entries(spec.characters)) {
        if (id === "dwight" && activeDwightIds.length > 0) {
          activeDwightIds.forEach((did, idx) => {
            const slot = (spec.dwightWorkingSlots || [])[idx] || { sitX: -2.78, sitZ: -1.55, expectedFacing: [1, 0] };
            charEntries.push([did, {
              label: "Dwight Schrute #" + (idx + 1),
              role: "live-bot",
              deskId: "desk-dwight-" + (idx + 1),
              posture: "seated",
              space: "scranton",
              zone: { minX: slot.sitX - 0.35, maxX: slot.sitX + 0.35, minZ: slot.sitZ - 0.35, maxZ: slot.sitZ + 0.35 },
              expectedFacing: slot.expectedFacing || [1, 0],
              minFacingDot: 0.7,
              minWallClearance: 0.3,
              hasPill: true,
              realism: { assetType: "glb", requireLoaded: true },
            }]);
          });
        } else {
          charEntries.push([id, charSpec]);
        }
      }
      for (const [id, charSpec] of charEntries) {
        const data = snap.characters[id];
        const res = evaluateCharacter(id, charSpec, data, spec);
        report.characters.push(res);

        if (!args.skipCrops && data) {
          // Dwight moves during idle animations. Hold and use his current position
          // for both captures, then resume the animation.
          let data = snap.characters[id];
          let pausedDwight = false;
          if (id === "dwight") {
            const current = await cdp.eval(`(() => {
              const v = window.__VERIFY_SCENE__;
              const d = v.getStudio().idleDwight;
              let paused = false;
              if (d?.active && !d._previewLock) {
                d._previewLock = { mode: d.mode, harness: true };
                paused = true;
              }
              return { paused, character: v.snapshot().characters.dwight };
            })()`);
            pausedDwight = current.paused;
            if (current.character) data = current.character;
          }
          try {
          const [wx, wy, wz] = data.worldPos;
          const [efx, efz] = charSpec.expectedFacing || [0.3, 0.95];
          const elen = Math.hypot(efx, efz) || 1;
          const ux = efx / elen, uz = efz / elen;
          // Angle eye-level camera 22 deg off expected facing so we see character + monitor + chair
          const ang = 0.38;
          const cx = ux * Math.cos(ang) - uz * Math.sin(ang);
          const cz = ux * Math.sin(ang) + uz * Math.cos(ang);
          const bx = data.bbox ? (data.bbox.min[0] + data.bbox.max[0]) * 0.5 : wx;
          const bz = data.bbox ? (data.bbox.min[2] + data.bbox.max[2]) * 0.5 : wz;
          const eyeDist = id === "dwight" ? 2.85 : (id === "david" ? 2.4 : 2.15);
          const eyePos = [bx + cx * eyeDist, wy + 1.48, bz + cz * eyeDist];
          const eyeTgt = [bx, wy + 0.88, bz];
          await cdp.eval(`window.__VERIFY_SCENE__.setCamera(${JSON.stringify(eyePos)}, ${JSON.stringify(eyeTgt)})`);
          await sleep(140);
          const framing = await cdp.eval(`window.__VERIFY_SCENE__.projectCharacterFraming(${JSON.stringify(id)})`);
          res.metrics.framing = framing;
          if (!framing || framing.onScreenFrac < 0.70) {
            res.failures.push(`eye-level framing off-screen (onScreenFrac=${framing?.onScreenFrac ?? 0} < 0.70)`);
            res.pass = false;
          }
          if (framing && framing.occludedFrac > 0.50) {
            res.failures.push(`eye-level framing occluded >50% (occludedFrac=${framing.occludedFrac})`);
            res.pass = false;
          }
          await cdp.screenshot(path.join(args.out, "crops", `eye-${id}.png`));

          const topPos = [wx, wy + 4.2, wz + 0.75];
          const topTgt = [wx, wy + 0.45, wz];
          await cdp.eval(`window.__VERIFY_SCENE__.setCamera(${JSON.stringify(topPos)}, ${JSON.stringify(topTgt)})`);
          await sleep(120);
          await cdp.screenshot(path.join(args.out, "crops", `top-${id}.png`));
          } finally {
            if (pausedDwight) {
              await cdp.eval("window.__VERIFY_SCENE__.getStudio().idleDwight.setPhaseForPreview(null)");
            }
          }
        }
      }

      // Reset camera and run navigation tests
      await cdp.eval("window.__VERIFY_SCENE__.resetCamera()");
      await sleep(300);

      // 1. Zoom test (+ button)
      const navBeforeZoom = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
      const zoomed = await cdp.eval(`(() => {
        const btn = document.querySelector('button[data-camera-zoom="1"]');
        if (!btn) return false;
        btn.click();
        setTimeout(() => btn.click(), 200);
        return true;
      })()`);
      await waitFor(async () => {
        const st = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
        return st.dist < navBeforeZoom.dist * 0.90;
      }, 15000, 200);
      const navAfterZoom = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
      report.navigation.zoom = {
        pass: Boolean(zoomed && navAfterZoom.dist < navBeforeZoom.dist * 0.90),
        beforeDist: Number(navBeforeZoom.dist.toFixed(2)),
        afterDist: Number(navAfterZoom.dist.toFixed(2)),
      };

      // 2. Rotate test (Shift + left drag)
      await cdp.eval("window.__VERIFY_SCENE__.resetCamera()");
      await sleep(300);
      const navBeforeRot = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
      await mouseDrag(cdp, 640, 400, 820, 400, { button: "left", modifiers: 8 /* Shift */ });
      const navAfterRot = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
      const rotDelta = Math.abs(navAfterRot.azimuth - navBeforeRot.azimuth);
      report.navigation.rotate = {
        pass: rotDelta > 0.12,
        deltaRad: Number(rotDelta.toFixed(3)),
      };

      // 3. Pan clamp test (huge drag stays inside bounds)
      await cdp.eval("window.__VERIFY_SCENE__.resetCamera()");
      await sleep(250);
      await mouseDrag(cdp, 200, 400, 1180, 400, { button: "left" });
      await mouseDrag(cdp, 200, 400, 1180, 400, { button: "left" });
      const navAfterPan = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
      report.navigation.panClamp = {
        pass: Math.abs(navAfterPan.target[0]) < 24 && Math.abs(navAfterPan.target[2]) < 24,
        target: navAfterPan.target.map((n) => Number(n.toFixed(2))),
      };

      // 4. Pill click test (David Wallace)
      await cdp.eval("window.__VERIFY_SCENE__.resetCamera()");
      await sleep(250);
      const clickedDavid = await cdp.eval(`(() => {
        const els = Array.from(document.querySelectorAll('#labelLayer button, #labelLayer [data-station-key], #labelLayer .station-pill, #labelLayer .label-pill, #labelLayer div'));
        const el = els.find(e => e.textContent && e.textContent.includes('David Wallace') && e.offsetWidth > 0 && e.offsetWidth < 360);
        if (!el) return false;
        el.click();
        return true;
      })()`);
      await sleep(1100);
      // Software-rendered frames can take longer than the fixed 1.1 s to finish the transition.
      if (clickedDavid) {
        await waitFor(async () => cdp.eval(`(() => {
          const s = window.__VERIFY_SCENE__.getStudio();
          return !s.camAnim && s.controls.target.x > 4;
        })()`), 15000, 200);
      }
      const navAfterPill = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
      report.navigation.pillClick = {
        pass: Boolean(clickedDavid && navAfterPill.target[0] > 4),
        clicked: clickedDavid,
        target: navAfterPill.target.map((n) => Number(n.toFixed(2))),
      };

      // 5. Walk mode test (if available)
      if (snap.walkModeAvailable) {
        // Start in wide-open north aisle facing +X (east along aisle)
        const entered = await cdp.eval(`window.__VERIFY_SCENE__.enterWalkMode([${snap.ox - 3.65}, 1.62, ${snap.oz - 3.15}], 1.55, -0.05)`);
        await sleep(300);
        const w0 = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
        // Drag to look around
        await mouseDrag(cdp, 640, 400, 720, 400, { button: "left" });
        const wLook = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
        const lookDelta = Math.abs((wLook.walkYaw ?? 0) - (w0.walkYaw ?? 0));

        // Walk look grabs the scene: drag right (+X) turns the view left; drag up (-Y) looks down.
        await cdp.eval(`window.__VERIFY_SCENE__.enterWalkMode([${snap.ox - 3.65}, 1.62, ${snap.oz - 3.15}], 1.57, -0.05)`);
        await sleep(200);
        const look0 = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
        await mouseDrag(cdp, 640, 420, 780, 420, { button: "left" });
        await sleep(200);
        const lookRight = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
        const rightDot = lookRight.forward[0] * look0.right[0] + lookRight.forward[1] * look0.right[1] + lookRight.forward[2] * look0.right[2];
        const beforeRightDot = look0.forward[0] * look0.right[0] + look0.forward[1] * look0.right[1] + look0.forward[2] * look0.right[2];
        await mouseDrag(cdp, 640, 420, 640, 300, { button: "left" });
        await sleep(200);
        const lookUp = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
        const pitchUp = lookUp.forward[1] - lookRight.forward[1];
        report.navigation.walkLookDirection = {
          pass: rightDot - beforeRightDot < -0.08 && pitchUp < -0.05,
          rightTurnTowardScreenRight: Number((rightDot - beforeRightDot).toFixed(3)),
          pitchUpDelta: Number(pitchUp.toFixed(3)),
          beforeForward: look0.forward.map((n) => Number(n.toFixed(3))),
          afterRightForward: lookRight.forward.map((n) => Number(n.toFixed(3))),
          afterUpForward: lookUp.forward.map((n) => Number(n.toFixed(3))),
        };
        // Face east along clear aisle and test WASD + wheel + click-to-walk
        await cdp.eval(`window.__VERIFY_SCENE__.enterWalkMode([${snap.ox - 3.65}, 1.62, ${snap.oz - 3.15}], 1.57, -0.05)`);
        await sleep(150);
        const wStart = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
        await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
        await waitFor(async () => {
          const st = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
          return Math.hypot(st.pos[0] - wStart.pos[0], st.pos[2] - wStart.pos[2]) > 0.25;
        }, 4000, 200);
        await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
        await sleep(150);
        const wMove = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
        const moveDist = Math.hypot(wMove.pos[0] - wStart.pos[0], wMove.pos[2] - wStart.pos[2]);
        // Wall collision check: try walking straight north into Michael's glass wall (z = -3.75)
        await cdp.eval(`window.__VERIFY_SCENE__.enterWalkMode([${snap.ox - 3.65}, 1.62, ${snap.oz - 3.15}], Math.PI, -0.05)`);
        await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
        await sleep(600);
        await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
        await sleep(150);
        const wWall = await cdp.eval("window.__VERIFY_SCENE__.getNavState()");
        const stoppedByWall = (wWall.pos[2] - snap.oz) > -3.75;
        const walkSnap = await cdp.eval("window.__VERIFY_SCENE__.snapshot()");
        const ceilingMeshesInWalk = (walkSnap.ceiling?.meshCount || 0) + (walkSnap.ceiling?.present ? 1 : 0);
        const noCeilingInWalk = ceilingMeshesInWalk === 0;
        const walkZoneLabels = walkSnap.visibleZoneLabels || [];
        report.ceiling.walkMeshCount = walkSnap.ceiling?.meshCount || 0;
        report.ceiling.noCeilingInWalk = noCeilingInWalk;
        report.walkZoneLabels = walkZoneLabels;
        if (!noCeilingInWalk) {
          report.globalFailures.push("ceiling meshes must be absent in Walk Mode");
        }
        if (walkZoneLabels.length > 0) {
          report.globalFailures.push(`zone labels floating in Walk Mode: ${walkZoneLabels.map(z => z.text).join(", ")}`);
        }
        report.navigation.walkMode = {
          pass: Boolean(entered && w0.walkMode && w0.pos[1] >= 1.45 && w0.pos[1] <= 1.80 && lookDelta > 0.08 && moveDist > 0.15 && stoppedByWall && noCeilingInWalk && walkZoneLabels.length === 0),
          eyeY: Number(w0.pos[1].toFixed(2)),
          lookDelta: Number(lookDelta.toFixed(3)),
          moveDist: Number(moveDist.toFixed(2)),
          stoppedByWall,
          noCeilingInWalk,
          floatingZoneLabels: walkZoneLabels.length,
        };
      }

      // 5b. v37b Navigation, Label, Pathfinding, NY Walk & Flow Round-Trip checks
      await cdp.eval("window.__VERIFY_SCENE__.resetCamera()");
      await sleep(350);

      // (a) Cursor-anchored wheel zoom (<= 12px drift) + zero inertia on reversal
      const anchorTest = await cdp.eval(`(() => {
        const s = window.__VERIFY_SCENE__.getStudio();
        const rect = s.renderer.domElement.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.36;
        const cy = rect.top + rect.height * 0.48;
        const nx = ((cx - rect.left) / rect.width) * 2 - 1;
        const ny = -((cy - rect.top) / rect.height) * 2 + 1;
        const THREE = s.camera.position.constructor ? null : null;
        s.camera.updateMatrixWorld(true);
        // Raycast floor y=0 manually
        const p0 = s.camera.position.clone();
        const p1 = s.camera.position.clone();
        const ndc = p1.set(nx, ny, 0.5).unproject(s.camera);
        const dir = ndc.sub(p0).normalize();
        const t = -p0.y / dir.y;
        const worldPt = p0.clone().addScaledVector(dir, t);
        window.__v37bAnchor = { worldPt, cx, cy };
        return { cx, cy, distBefore: s.camera.position.distanceTo(s.controls.target) };
      })()`);
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: anchorTest.cx, y: anchorTest.cy, deltaX: 0, deltaY: -180 });
      await sleep(180);
      const afterZoomIn = await cdp.eval(`(() => {
        const s = window.__VERIFY_SCENE__.getStudio();
        const rect = s.renderer.domElement.getBoundingClientRect();
        const { worldPt, cx, cy } = window.__v37bAnchor;
        const v = worldPt.clone().project(s.camera);
        const sx = rect.left + (v.x * 0.5 + 0.5) * rect.width;
        const sy = rect.top + (-v.y * 0.5 + 0.5) * rect.height;
        return {
          driftPx: Number(Math.hypot(sx - cx, sy - cy).toFixed(2)),
          distAfterIn: Number(s.camera.position.distanceTo(s.controls.target).toFixed(3)),
        };
      })()`);
      await cdp.send("Input.dispatchMouseEvent", { type: "mouseWheel", x: anchorTest.cx, y: anchorTest.cy, deltaX: 0, deltaY: 180 });
      await sleep(120);
      const afterRev = await cdp.eval(`(() => {
        const s = window.__VERIFY_SCENE__.getStudio();
        return Number(s.camera.position.distanceTo(s.controls.target).toFixed(3));
      })()`);
      report.navigation.cursorZoom = {
        pass: afterZoomIn.driftPx <= 12 && afterZoomIn.distAfterIn < anchorTest.distBefore,
        driftPx: afterZoomIn.driftPx,
        distBefore: Number(anchorTest.distBefore.toFixed(2)),
        distAfterIn: afterZoomIn.distAfterIn,
      };
      report.navigation.zoomReversal = {
        pass: afterRev > afterZoomIn.distAfterIn,
        distAfterIn: afterZoomIn.distAfterIn,
        distAfterRev: afterRev,
      };

      // (b) Door-aware walk pathfinding into Michael's office & Conference room with 0 wall penetration
      const pathCheck = await cdp.eval(`(() => {
        const s = window.__VERIFY_SCENE__.getStudio();
        const ox = s._blueprintMeta?.ox ?? -0.35;
        const oz = s._blueprintMeta?.oz ?? 0;
        const startX = ox - 0.15, startZ = oz + 1.85;
        const pMichael = s._planWalkPath ? s._planWalkPath(startX, startZ, ox - 2.6, oz - 4.2) : null;
        const pConf = s._planWalkPath ? s._planWalkPath(startX, startZ, ox - 0.15, oz - 4.3) : null;
        const checkPath = (pts) => {
          if (!pts || pts.length < 3) return { ok: false, len: 0, blockedPts: -1 };
          let blocked = 0;
          for (const pt of pts) { if (s._isWalkBlocked && s._isWalkBlocked(pt.x, pt.z, "scranton")) blocked++; }
          return { ok: blocked === 0, len: pts.length, blockedPts: blocked };
        };
        return { michael: checkPath(pMichael), conference: checkPath(pConf) };
      })()`);
      report.navigation.walkPathfinding = {
        pass: Boolean(pathCheck.michael.ok && pathCheck.conference.ok),
        ...pathCheck,
      };

      // (c) Label duplicates = 0, overlaps = 0, off-screen = 0 in Overview
      await cdp.eval("window.__VERIFY_SCENE__.resetCamera()");
      await sleep(300);
      const labelAudit = await cdp.eval(`(() => {
        const w = window.innerWidth, h = window.innerHeight;
        const pills = Array.from(document.querySelectorAll('#labelLayer .station-label, #labelLayer .station-pill, #labelLayer button')).filter((el) => {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
          const r = el.getBoundingClientRect();
          return r.width > 10 && r.height > 10;
        });
        const texts = pills.map((el) => el.textContent.trim().replace(/\s+/g, ' '));
        const dups = texts.length - new Set(texts).size;
        const rects = pills.map((el) => el.getBoundingClientRect());
        let offscreen = 0;
        for (const r of rects) {
          if (r.left < -2 || r.top < -2 || r.right > w + 2 || r.bottom > h + 2) offscreen++;
        }
        let overlaps = 0;
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i], b = rects[j];
            if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) overlaps++;
          }
        }
        return { count: pills.length, dups, overlaps, offscreen, texts };
      })()`);
      report.navigation.labels = {
        pass: labelAudit.dups === 0 && labelAudit.overlaps === 0 && labelAudit.offscreen === 0,
        ...labelAudit,
      };

      // (d) New York view hides Scranton labels & Walk Inside from NY enters NY HQ
      const nyCheck = await cdp.eval(`(() => {
        const s = window.__VERIFY_SCENE__.getStudio();
        s.setCameraView("newyork");
        return true;
      })()`);
      await sleep(850);
      const nyLabels = await cdp.eval(`(() => {
        const pills = Array.from(document.querySelectorAll('#labelLayer .station-label, #labelLayer .station-pill, #labelLayer button')).filter((el) => {
          const cs = getComputedStyle(el);
          return cs.display !== 'none' && parseFloat(cs.opacity) >= 0.05 && el.getBoundingClientRect().width > 10;
        });
        const scrantonVisible = pills.filter((el) => !el.textContent.includes('David Wallace')).map((el) => el.textContent.trim());
        const s = window.__VERIFY_SCENE__.getStudio();
        s.setCameraView("walk");
        return { scrantonVisible, walkZone: s._walkZone, walkMode: s._walkMode };
      })()`);
      await sleep(250);
      await cdp.eval("window.__VERIFY_SCENE__.getStudio().setWalkMode(false, { immediate: true }); window.__VERIFY_SCENE__.resetCamera();");
      report.navigation.nyWalk = {
        pass: Boolean(nyCheck && nyLabels.scrantonVisible.length === 0 && nyLabels.walkMode && nyLabels.walkZone === "ny"),
        ...nyLabels,
      };

      // (e) Floor -> Flow -> Floor round-trip without page reload
      await cdp.eval("window.__lbmNoReloadToken = 'alive-37b';");
      await cdp.eval(`document.querySelector('a.nav-link[data-tab="flow"]')?.click();`);
      await sleep(450);
      const flowOpen = await cdp.eval(`(() => {
        const ov = document.getElementById('flowOverlay');
        return { open: Boolean(ov && !ov.hidden), token: window.__lbmNoReloadToken };
      })()`);
      await cdp.eval(`document.querySelector('a.nav-link[data-tab="floor"]')?.click();`);
      await sleep(250);
      const flowBack = await cdp.eval(`(() => {
        const ov = document.getElementById('flowOverlay');
        return { closed: Boolean(!ov || ov.hidden), token: window.__lbmNoReloadToken };
      })()`);
      report.navigation.flowRoundTrip = {
        pass: Boolean(flowOpen.open && flowOpen.token === 'alive-37b' && flowBack.closed && flowBack.token === 'alive-37b'),
        flowOpen,
        flowBack,
      };

      // (f) Measure headless FPS (reported for profiling)
      const fpsVal = await cdp.eval(`new Promise((resolve) => {
        let frames = 0;
        const t0 = performance.now();
        function step() {
          frames++;
          const dt = performance.now() - t0;
          if (dt >= 900) resolve(Number(((frames * 1000) / dt).toFixed(1)));
          else requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      })`);
      const drawCalls = await cdp.eval("window.__VERIFY_SCENE__.getStudio().renderer.info.render.calls"); report.navigation.fps = { pass: drawCalls < 900 && fpsVal > 0, fps: fpsVal, drawCalls };

      // 6. Flow v35 check (if available)
      if (snap.flowV35Available) {
        const fs = snap.flowState || {};
        report.flow = {
          pass: Boolean(fs.hudPresent && fs.countsMatchFeed && fs.wallClips === 0),
          ...fs,
        };
      }
    }

    report.pages.index = indexErrs;

    // Check /list.html and /flow.html (and /constellation.html)
    report.pages.list = await checkSubpage(cdp, `${baseUrl}/list.html`);
    report.pages.flow = await checkSubpage(cdp, `${baseUrl}/flow.html`);

    // Tally errors
    let totalErrors = 0;
    for (const p of Object.values(report.pages)) {
      totalErrors += p.console.length + p.page.length + p.network.length;
    }
    report.totalErrors = totalErrors;

    const allCharsPass = report.characters.length > 0 && report.characters.every((c) => c.pass);
    const allNavPass = Object.values(report.navigation).every((n) => n.pass);
    const flowPass = report.flow ? report.flow.pass : true;
    report.pass = (
      report.globalFailures.length === 0 &&
      totalErrors === 0 &&
      allCharsPass &&
      allNavPass &&
      flowPass
    );

    const reportPath = path.join(args.out, "report.json");
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");

    if (!args.skipCrops && report.characters.length > 0) {
      execFileSync("python3", [path.join(__dirname, "compose_contact_sheet.py"), reportPath, path.join(args.out, "contact-sheet.png")], { stdio: "inherit" });
    }

    // Print concise summary
    console.log(`\n=== SCENE VERIFICATION (${args.version}) : ${report.pass ? "PASS" : "FAIL"} ===`);
    if (report.globalFailures.length) console.log("Global failures:", report.globalFailures);
    for (const c of report.characters) {
      console.log(`  [${c.pass ? "PASS" : "FAIL"}] ${c.label.padEnd(16)} ${c.pass ? "" : "-> " + c.failures.join("; ")}`);
    }
    console.log("Navigation:", JSON.stringify(report.navigation));
    if (report.flow) console.log("Flow:", JSON.stringify(report.flow));
    console.log(`Page errors: total=${totalErrors} (index=${indexErrs.console.length + indexErrs.page.length + indexErrs.network.length}, list=${report.pages.list.console.length + report.pages.list.page.length + report.pages.list.network.length}, flow=${report.pages.flow.console.length + report.pages.flow.page.length + report.pages.flow.network.length})`);
    console.log(`Report: ${reportPath}`);
    if (!args.skipCrops) console.log(`Contact sheet: ${path.join(args.out, "contact-sheet.png")}`);
  } finally {
    cdp.close();
    browser.cleanup();
    if (staticSrv) staticSrv.server.close();
  }

  process.exit(report.pass ? 0 : 1);
}

run().catch((err) => {
  console.error("[verify] FATAL:", err);
  process.exit(1);
});
