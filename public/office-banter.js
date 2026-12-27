import { getCastFor, pickBanter } from "./office-cast.js?v=16";

const SHOW_MS = 5200;
const FADE_MS = 280;
const BREATH_MS = 2300;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function overlap(a, b, pad = 0) {
  const w = Math.min(a.right, b.right + pad) - Math.max(a.left, b.left - pad);
  const h = Math.min(a.bottom, b.bottom + pad) - Math.max(a.top, b.top - pad);
  return w > 0 && h > 0 ? w * h : 0;
}

export function createOfficeBanter(studio, getFeed) {
  const toggle = document.getElementById("banterToggle");
  const next = document.getElementById("banterNext");
  const inspector = document.getElementById("inspectorCard");
  const schedule = document.getElementById("scheduleDrawer");
  const header = document.querySelector(".top-overlay");
  const dock = document.querySelector(".bottom-handoff-dock");
  const tray = document.getElementById("handoffTray");

  const root = document.createElement("div");
  root.id = "officeBanter";
  root.className = "office-banter";
  root.hidden = true;
  root.setAttribute("aria-hidden", "true");
  const card = document.createElement("div");
  card.className = "office-banter-card";
  const speaker = document.createElement("span");
  speaker.className = "office-banter-speaker";
  const text = document.createElement("span");
  text.className = "office-banter-text";
  card.append(speaker, text);
  root.appendChild(card);
  studio.labelLayer.appendChild(root);

  let enabled = true;
  try { enabled = localStorage.getItem("office-banter") !== "off"; } catch {}
  let current = null;
  let hovered = null;
  let leaveTimer = null;
  let nextAt = null;
  let lastKey = null;
  let queue = [];
  let paused = false;
  let placement = null;
  let lastPositionKey = "";
  const histories = new Map();

  const blocked = () => Boolean(inspector?.classList.contains("open") || (schedule && !schedule.hidden));

  function available() {
    return [...studio.stations.keys()].filter((key) => {
      const a = studio.getBanterAnchor(key);
      return a && a.x >= 0 && a.x <= innerWidth && a.headY >= 0 && a.headY <= innerHeight;
    });
  }

  function nextCharacter() {
    const keys = available();
    if (!keys.length) return null;
    queue = queue.filter((k) => keys.includes(k));
    if (!queue.length) {
      queue = [...keys];
      for (let i = queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [queue[i], queue[j]] = [queue[j], queue[i]];
      }
      if (queue.length > 1 && queue[0] === lastKey) {
        const j = 1 + Math.floor(Math.random() * (queue.length - 1));
        [queue[0], queue[j]] = [queue[j], queue[0]];
      }
    }
    return queue.shift();
  }

  function hide(immediate = false) {
    if (!current) return;
    if (immediate) {
      root.hidden = true;
      root.classList.remove("is-leaving");
      current = null;
      return;
    }
    if (!current.leaving) {
      const leaving = current;
      leaving.leaving = true;
      leaving.hideAt = performance.now() + FADE_MS;
      root.classList.add("is-leaving");
      setTimeout(() => {
        if (current === leaving && leaving.leaving) hide(true);
      }, FADE_MS);
    }
  }

  function show(key, mode) {
    const feed = getFeed();
    if (!key || !feed || !enabled || blocked()) return false;
    const st = studio.stations.get(key);
    if (!st) return false;
    if (!histories.has(key)) histories.set(key, []);
    const line = pickBanter(st.type, st.id, feed, histories.get(key));
    if (!line) return false;
    const cast = getCastFor(st.type, st.id);
    speaker.textContent = cast.character;
    card.style.setProperty("--speaker-accent", cast.accent);
    text.textContent = line;
    root.dataset.key = key;
    root.dataset.mode = mode;
    root.hidden = false;
    root.classList.remove("is-leaving");
    card.style.animation = "none";
    void card.offsetWidth;
    card.style.animation = "";
    current = { key, mode, shownAt: performance.now(), leaving: false, hideAt: 0 };
    lastKey = key;
    placement = null;
    lastPositionKey = "";
    position();
    return true;
  }

  function showNext(mode = "ambient") {
    const key = nextCharacter();
    if (key && show(key, mode)) {
      nextAt = null;
      return true;
    }
    nextAt = performance.now() + 500;
    return false;
  }

  function position() {
    if (!current) return;
    const anchor = studio.getBanterAnchor(current.key);
    if (!anchor) {
      hide(true);
      nextAt = performance.now() + BREATH_MS;
      return;
    }
    const w = innerWidth;
    const h = innerHeight;
    const bw = root.offsetWidth;
    const bh = root.offsetHeight;
    const margin = 12;
    let topSafe = margin;
    if (header) {
      for (const child of header.children) {
        const r = child.getBoundingClientRect();
        if (r.height) topSafe = Math.max(topSafe, r.bottom + 10);
      }
    }
    let bottomSafe = h - margin;
    if (dock) {
      const r = dock.getBoundingClientRect();
      if (r.height) bottomSafe = Math.min(bottomSafe, r.top - 10);
    }

    const label = anchor.label;
    const targetX = anchor.x;
    const baseX = clamp(targetX - bw / 2, margin, Math.max(margin, w - bw - margin));
    const aboveY = Math.min(label.top, anchor.headY) - bh - 12;

    const obstacles = [];
    for (const key of studio.stations.keys()) {
      const a = studio.getBanterAnchor(key);
      if (!a) continue;
      obstacles.push({ rect: a.label, weight: key === current.key ? 100 : 8 });
      obstacles.push({ rect: a.face, weight: 20 });
    }
    if (tray && !tray.hidden) obstacles.push({ rect: tray.getBoundingClientRect(), weight: 100 });
    // Skip candidate scoring and DOM writes when the layout has not changed.
    let positionKey = [w, h, bw, bh, topSafe, bottomSafe, targetX, anchor.headY, anchor.face.bottom,
      label.left, label.right, label.top, label.bottom].join(",");
    for (const o of obstacles) {
      const r = o.rect;
      positionKey += "|" + r.left + "," + r.right + "," + r.top + "," + r.bottom + "," + o.weight;
    }
    if (tray && !tray.hidden) {
      const r = tray.getBoundingClientRect();
      positionKey += "|tray," + r.left + "," + r.right + "," + r.top + "," + r.bottom;
    }
    if (positionKey === lastPositionKey) return;
    lastPositionKey = positionKey;

    const candidates = [];
    const add = (x, y, penalty, side = "above") => {
      const cx = clamp(x, margin, Math.max(margin, w - bw - margin));
      const cy = clamp(y, topSafe, Math.max(topSafe, bottomSafe - bh));
      candidates.push({ x: cx, y: cy, penalty: penalty + Math.abs(cx - x) * 0.2 + Math.abs(cy - y) * 2, side });
    };
    for (const dy of [0, -24, -48, -76, -104, -132, -160]) {
      for (const dx of [0, -60, 60, -100, 100]) {
        add(baseX + dx, aboveY + dy, Math.abs(dx) * 0.35 - dy * 0.8);
      }
    }
    // Fallback for close-up camera views where the character is near the top bar.
    add(label.right + 14, label.top - bh / 2, 1800, "side");
    add(label.left - bw - 14, label.top - bh / 2, 1800, "side");
    add(baseX, anchor.face.bottom + 18, 2200, "below");

    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const rect = { left: c.x, top: c.y, right: c.x + bw, bottom: c.y + bh + (c.side === "above" ? 9 : 0) };
      let score = c.penalty;
      for (const o of obstacles) score += overlap(rect, o.rect, 3) * o.weight;
      if (placement !== null && i === placement) score -= 35;
      if (score < bestScore) {
        bestScore = score;
        best = { ...c, i };
      }
    }
    placement = best.i;
    const transform = `translate3d(${best.x.toFixed(1)}px, ${best.y.toFixed(1)}px, 0)`;
    if (root.style.transform !== transform) root.style.transform = transform;
    if (root.dataset.side !== best.side) root.dataset.side = best.side;
    const tail = clamp(targetX - best.x, 18, bw - 18);
    const tailValue = `${tail.toFixed(1)}px`;
    if (card.style.getPropertyValue("--tail-x") !== tailValue) card.style.setProperty("--tail-x", tailValue);
    const origin = `${tail.toFixed(1)}px 100%`;
    if (card._tailOrigin !== origin) { card._tailOrigin = origin; card.style.transformOrigin = origin; }
  }

  function syncPause() {
    const nowBlocked = blocked();
    if (nowBlocked) {
      clearTimeout(leaveTimer);
      hovered = null;
      studio._hoveredCharacter = null;
      hide(true);
      paused = true;
    } else if (paused) {
      paused = false;
      nextAt = performance.now() + 900;
    }
  }

  const observer = new MutationObserver(syncPause);
  if (inspector) observer.observe(inspector, { attributes: true, attributeFilter: ["class"] });
  if (schedule) observer.observe(schedule, { attributes: true, attributeFilter: ["hidden"] });

  function onHover(key) {
    clearTimeout(leaveTimer);
    if (!enabled || blocked()) return;
    if (key && studio.stations.has(key)) {
      if (hovered === key && current?.key === key && !current.leaving) return;
      hovered = key;
      queue = queue.filter((k) => k !== key);
      show(key, "hover");
      nextAt = null;
    } else if (hovered) {
      leaveTimer = setTimeout(() => {
        hovered = null;
        if (current?.mode === "hover") hide();
        nextAt = performance.now() + BREATH_MS;
      }, 120);
    }
  }

  function syncToggle() {
    if (toggle) {
      toggle.setAttribute("aria-pressed", String(enabled));
      toggle.title = enabled ? "Turn off office banter" : "Turn on office banter";
    }
    if (next) next.hidden = !enabled;
  }

  toggle?.addEventListener("click", () => {
    enabled = !enabled;
    try { localStorage.setItem("office-banter", enabled ? "on" : "off"); } catch {}
    clearTimeout(leaveTimer);
    hovered = null;
    studio._hoveredCharacter = null;
    syncToggle();
    if (enabled) {
      if (!blocked()) showNext();
    } else {
      hide();
      nextAt = null;
    }
  });

  next?.addEventListener("click", () => {
    if (!enabled || blocked()) return;
    clearTimeout(leaveTimer);
    hovered = null;
    studio._hoveredCharacter = null;
    showNext();
  });

  syncToggle();

  function frame() {
    syncPause();
    const now = performance.now();
    if (current) {
      if (!studio.stations.has(current.key)) {
        if (hovered === current.key) hovered = null;
        hide(true);
        nextAt = now + BREATH_MS;
      } else {
        if (current.leaving && now >= current.hideAt) {
          hide(true);
        } else if (enabled && current.mode === "ambient" && !current.leaving && now - current.shownAt >= SHOW_MS - FADE_MS) {
          hide();
          nextAt = current.shownAt + SHOW_MS + BREATH_MS;
        }
      }
    }
    if (paused) return;
    if (!enabled) {
      if (current) position();
      return;
    }
    if (nextAt === null && !current) {
      if (window.__GLBS_READY && getFeed()) nextAt = now + 1500;
    }
    if (!hovered && nextAt !== null && now >= nextAt && window.__GLBS_READY && getFeed()) {
      if (!current || current.leaving) showNext();
    }
    position();
  }

  return { frame, onHover };
}
