import { getCastFor, pickBanter } from "./office-cast.js?v=perf4";

const DARK_SPEAKER_ACCENTS = { "#a86f38": "#e2b77f", "#2c5282": "#93c5fd", "#1f8a5b": "#86efac" };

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

  function syncSpeakerLabel() {
    const key = current && !root.hidden ? current.key : null;
    for (const [id, st] of studio.stations) {
      const speaking = key !== null && (id === key || (st.type + ":" + st.id) === key);
      st.el.classList.toggle("is-speaking", speaking);
      st.leaderEl?.classList.toggle("is-speaking", speaking);
    }
  }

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
      syncSpeakerLabel();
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
    const shown = showBubble(key, mode);
    syncSpeakerLabel();
    return shown;
  }

  function showBubble(key, mode) {
    const feed = getFeed();
    if (!key || !feed || !enabled || blocked()) return false;
    const st = studio.stations.get(key);
    if (!st) return false;
    if (!histories.has(key)) histories.set(key, []);
    const line = pickBanter(st.type, st.id, feed, histories.get(key), { idleMode: studio.idleDwight?.getMode?.() });
    if (!line) return false;
    const cast = getCastFor(st.type, st.id);
    speaker.textContent = cast.character;
    card.style.setProperty("--speaker-accent", cast.accent);
    card.style.setProperty("--speaker-accent-dark", DARK_SPEAKER_ACCENTS[String(cast.accent).toLowerCase()] || "#e2b77f");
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
    if (!anchor || (studio._walkMode && anchor.dist > 8.5)) {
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
    // v37c: the speaker's name pill is hidden while they talk, so anchor the bubble just above the head.
    const aboveY = anchor.headY - bh - 12;

    const obstacles = [];
    for (const key of studio.stations.keys()) {
      const a = studio.getBanterAnchor(key);
      if (!a) continue;
      const self = key === current.key;
      obstacles.push({ rect: a.label, weight: self ? 500 : 300, self, isLabel: true });
      obstacles.push({ rect: a.face, weight: self ? 160 : 18, self });
    }
    if (tray && !tray.hidden) obstacles.push({ rect: tray.getBoundingClientRect(), weight: 100 });
    // Skip candidate scoring and DOM writes when the layout has not changed.
    let positionKey = [w, h, bw, bh, topSafe, bottomSafe, targetX, anchor.headY, anchor.face.bottom,
      label.left, label.right, label.top, label.bottom].join(",");
    for (const o of obstacles) {
      const r = o.rect;
      positionKey += "|" + r.left + "," + r.right + "," + r.top + "," + r.bottom + "," + o.weight;
    }
    if (positionKey === lastPositionKey) return;
    lastPositionKey = positionKey;

    const candidates = [];
    const add = (x, y, penalty, side = "above") => {
      const cx = clamp(x, margin, Math.max(margin, w - bw - margin));
      const cy = clamp(y, topSafe, Math.max(topSafe, bottomSafe - bh));
      const gapX = Math.max(0, cx - label.right, label.left - (cx + bw));
      const gapY = Math.max(0, cy - label.bottom, label.top - (cy + bh));
      const distance = Math.hypot(gapX, gapY);
      candidates.push({
        x: cx, y: cy,
        penalty: penalty + Math.abs(cx - x) * 2 + Math.abs(cy - y) * 2 + (distance > 45 ? 100000 + distance * 100 : 0),
        side,
      });
    };
    for (const dy of [0, -10, -22, -36]) {
      for (const dx of [0, -28, 28, -56, 56]) {
        add(baseX + dx, aboveY + dy, Math.abs(dx) * 3 - dy * 6);
      }
    }
    // Sit cleanly above the name pill when the projected head anchor is slightly higher.
    if (anchor.headY < label.top && label.top - anchor.headY <= 12) {
      add(baseX, label.top - bh - 12, 0);
    }
    // Tuck the bubble beside the speaker when nearby labels crowd the space above.
    const sideY = label.top - bh * 0.35;
    add(label.right + 14, sideY, 120, "right");
    add(label.left - bw - 14, sideY, 120, "left");
    add(baseX, anchor.face.bottom + 12, 2200, "below");

    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const rect = { left: c.x, top: c.y, right: c.x + bw, bottom: c.y + bh + (c.side === "above" ? 9 : 0) };
      let score = c.penalty;
      let selfOverlap = 0;
      for (const o of obstacles) {
        const pad = o.isLabel ? 8 : 3;
        const ov = overlap(rect, o.rect, pad);
        score += ov * o.weight;
        if (o.isLabel && ov > 0) score += 250000 + ov * 80;
        if (o.self) selfOverlap += overlap(rect, o.rect, pad);
      }
      if (selfOverlap > 0) score += 1000000 + selfOverlap * 120;
      if (placement !== null && i === placement) score -= 35;
      if (score < bestScore) {
        bestScore = score;
        best = { ...c, i };
      }
    }
    if (studio._walkMode) {
      const gx = Math.max(0, best.x - label.right, label.left - (best.x + bw));
      const gy = Math.max(0, best.y - label.bottom, label.top - (best.y + bh));
      if (Math.hypot(gx, gy) > 90) { hide(true); nextAt = performance.now() + BREATH_MS; return; }
    }
    {
      // v37c: never let a bubble drift far from its speaker.
      const sgx = Math.max(0, best.x - (targetX + 30), (targetX - 30) - (best.x + bw));
      const sgy = Math.max(0, best.y - anchor.headY, (anchor.headY - 70) - (best.y + bh));
      if (Math.hypot(sgx, sgy) > 60) { hide(true); nextAt = performance.now() + BREATH_MS; return; }
    }
    placement = best.i;
    const transform = `translate3d(${best.x.toFixed(1)}px, ${best.y.toFixed(1)}px, 0)`;
    if (root.style.transform !== transform) root.style.transform = transform;
    if (root.dataset.side !== best.side) root.dataset.side = best.side;
    const tail = clamp(targetX - best.x, 18, bw - 18);
    const tailValue = tail.toFixed(1) + "px";
    if (card.style.getPropertyValue("--tail-x") !== tailValue) card.style.setProperty("--tail-x", tailValue);
    const side = best.side === "left" || best.side === "right";
    const tailY = clamp((label.top + label.bottom) / 2 - best.y, 16, Math.max(16, bh - 16));
    const tailYValue = tailY.toFixed(1) + "px";
    if (card.style.getPropertyValue("--tail-y") !== tailYValue) card.style.setProperty("--tail-y", tailYValue);
    const origin = side
      ? (best.side === "right" ? "0% " : "100% ") + tailYValue
      : tailValue + (best.side === "below" ? " 0%" : " 100%");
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
