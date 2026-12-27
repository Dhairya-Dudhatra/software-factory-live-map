import { OrbitalStudio3D } from "./studio3d.js";
import { strip, handoffById, nodeById } from "./factory-flow-data.js";
import { openHandoff, closeFactoryInspector, updateFactoryFeed } from "./factory-inspector.js";
import { renderFactoryFlow } from "./factory-flow.js";
import { getCastFor } from "./office-cast.js";

const FEED_URL = window.FEED_URL || "./status.json";
const DISPLAY_TZ = window.DISPLAY_TZ || "America/Los_Angeles";
const POLL_MS = window.POLL_INTERVAL_MS || 60000;

const params = new URLSearchParams(window.location.search);
const demoCount = Math.max(0, Math.min(12, parseInt(params.get("demo") || "0", 10) || 0));

const SHORT_NODE = {
  COS: "David Wallace",
  EL: "Michael Scott",
  PRR: "Creed Bratton",
  CA: "Dwight Schrute",
  RCA: "Rev Agent",
  VCA: "Verifier",
  CG: "Context Graph",
  MAIN: "Main CI",
  U: "Dhairya",
};

let currentFeed = null;
let lastSig = "";
let studio3d = null;
const quoteIndexByKey = new Map();

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatPtClock(ms) {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: DISPLAY_TZ,
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(ms));
  } catch {
    return "--";
  }
}

function applyOptionalDemoCloudAgents(feed) {
  if (!demoCount || !feed) return feed;
  const titles = [
    "Builder · Auth Flow",
    "Builder · UI Polish",
    "Builder · API Schema",
    "Builder · E2E Checks",
    "Builder · Vault Sync",
    "Builder · Catalog Sync",
    "Builder · Metrics",
    "Builder · Docs",
    "Builder · Worker",
    "Builder · CLI",
    "Builder · Infra",
    "Builder · Eval Suite",
  ];
  const states = ["Writing code", "Running tests", "Capturing demo", "Draft PR ready"];
  const demoAgents = Array.from({ length: demoCount }, (_, i) => ({
    id: `demo-${i + 1}`,
    title: titles[i % titles.length],
    status: "running",
    doing_now: states[i % states.length],
    pr_status: i % 2 === 0 ? "draft" : null,
    last_active_pt: "Demo preview",
  }));
  return {
    ...feed,
    cloud_agents: demoAgents,
    stats: {
      ...feed.stats,
      total_cloud: demoAgents.length,
    },
  };
}

function renderTopPill(feed) {
  const s = feed.stats;
  const ageMs = Date.now() - feed.generated_at_ms;
  const isStale = ageMs > 45 * 60 * 1000;

  const liveEl = document.getElementById("livePill");
  if (liveEl) {
    liveEl.classList.toggle("stale", isStale && !demoCount);
    liveEl.innerHTML = demoCount
      ? '<span class="live-dot"></span>DEMO'
      : `<span class="live-dot"></span>${isStale ? "STALE" : "LIVE"}`;
  }
  const countEl = document.getElementById("countPill");
  if (countEl) {
    countEl.textContent = `${s.core_bots} Core · ${s.total_cloud} Cloud`;
  }
  const timeEl = document.getElementById("timePill");
  if (timeEl) {
    timeEl.textContent = `${formatPtClock(feed.generated_at_ms)} ${feed.tz_abbr}`;
  }
}

function setTrayOpen(open) {
  const tray = document.getElementById("handoffTray");
  const trigger = document.getElementById("handoffTrigger");
  if (!tray || !trigger) return;
  tray.hidden = !open;
  trigger.setAttribute("aria-expanded", String(open));
}

function renderHandoffDock() {
  const tray = document.getElementById("handoffTray");
  const trigger = document.getElementById("handoffTrigger");
  if (!tray || !trigger || tray.dataset.ready) return;
  tray.dataset.ready = "true";

  const primaryIds = strip.slice(0, 8);
  const auxIds = strip.slice(8);

  const primaryHtml = primaryIds
    .map((id) => {
      const h = handoffById[id];
      const src = SHORT_NODE[h.source] || nodeById[h.source]?.name || h.source;
      const dst = SHORT_NODE[h.target] || nodeById[h.target]?.name || h.target;
      return `
        <button type="button" class="handoff-item" data-strip-handoff="${esc(id)}" aria-pressed="false">
          <span class="handoff-item-route">${esc(src)} → ${esc(dst)}</span>
          <span class="handoff-item-name">${esc(h.label)}</span>
        </button>
      `;
    })
    .join("");

  const auxHtml = auxIds
    .map((id) => {
      const h = handoffById[id];
      return `
        <button type="button" class="handoff-aux-btn" data-strip-handoff="${esc(id)}" aria-pressed="false">
          ${esc(h.label)}
        </button>
      `;
    })
    .join("");

  tray.innerHTML = `
    <div class="handoff-tray-head">
      <span class="handoff-tray-title">Software Factory Handoffs</span>
      <span class="handoff-tray-hint">Click any route or 3D golden arc</span>
    </div>
    <div class="handoff-tray-grid">${primaryHtml}</div>
    <div class="handoff-tray-aux">${auxHtml}</div>
  `;

  trigger.addEventListener("click", (ev) => {
    ev.stopPropagation();
    setTrayOpen(tray.hidden);
  });

  tray.addEventListener("click", (ev) => {
    const button = ev.target.closest("[data-strip-handoff]");
    if (!button) return;
    const id = button.dataset.stripHandoff;
    const choices = id === "context_graph_sync" ? [id, "context_review", "context_health"] : [id];
    setTrayOpen(false);
    openHandoff(id, choices);
  });

  document.addEventListener("click", (ev) => {
    if (tray.hidden) return;
    if (!ev.target.closest(".bottom-handoff-dock")) {
      setTrayOpen(false);
    }
  });
}

function renderQuoteRibbon(cast, key) {
  const idx = (quoteIndexByKey.get(key) || 0) % cast.quotes.length;
  const q = cast.quotes[idx];
  return `
    <div class="office-quote-card" data-quote-key="${esc(key)}">
      <div class="office-quote-top">
        <span class="office-ep-badge">${esc(q.episode)}</span>
        <button type="button" class="office-quote-next" data-next-quote="${esc(key)}" title="Cycle quote">Next quote ↻</button>
      </div>
      <blockquote class="office-quote-text">“${esc(q.text)}”</blockquote>
    </div>
  `;
}

function openInspector(type, id, choices) {
  if (type === "handoff") {
    setTrayOpen(false);
    openHandoff(id, choices || [id]);
    return;
  }
  closeFactoryInspector();
  const card = document.getElementById("inspectorCard");
  if (!card) return;
  if (!type || !id || !currentFeed) {
    card.classList.remove("open");
    return;
  }

  const titleEl = document.getElementById("inspTitle");
  const subEl = document.getElementById("inspSub");
  const bodyEl = document.getElementById("inspBody");
  const cast = getCastFor(type, id);
  const quoteKey = `${type}:${id}`;

  if (type === "bot") {
    const bot = currentFeed.bots.find((b) => b.id === id);
    if (!bot) return;
    titleEl.textContent = cast.character;
    subEl.textContent = `${cast.officeTitle} · ${bot.name}`;
    const maxV = Math.max(1, ...bot.activity_24h);
    const bars = bot.activity_24h
      .map((v) => `<div class="insp-bar" style="height:${Math.max(4, Math.round((v / maxV) * 30))}px"></div>`)
      .join("");
    bodyEl.innerHTML = `
      <div class="insp-cast-hero">
        <img class="insp-avatar" src="${esc(cast.avatar)}" alt="${esc(cast.character)}" style="--ring:${esc(cast.accent)}">
        <div class="insp-cast-meta">
          <div class="insp-cast-role">${esc(bot.role)}</div>
          <div class="insp-summary">${esc(bot.summary)}</div>
        </div>
      </div>
      ${renderQuoteRibbon(cast, quoteKey)}
      <div class="insp-grid">
        <div class="insp-cell"><div class="insp-lbl">Status</div><div class="insp-val">${esc(bot.doing_now)}</div></div>
        <div class="insp-cell"><div class="insp-lbl">Last Active</div><div class="insp-val">${esc(bot.last_active_pt)}</div></div>
        <div class="insp-cell"><div class="insp-lbl">24h Events</div><div class="insp-val">${bot.messages_24h}</div></div>
        <div class="insp-cell"><div class="insp-lbl">Routines</div><div class="insp-val">${bot.routine_count}</div></div>
      </div>
      <div class="insp-cell">
        <div class="insp-lbl">24h Activity Rhythm</div>
        <div class="insp-spark">${bars}</div>
      </div>
    `;
  } else {
    const ca = currentFeed.cloud_agents.find((c) => c.id === id);
    if (!ca) return;
    titleEl.textContent = cast.character;
    subEl.textContent = `${cast.officeTitle} · ${ca.id}`;
    bodyEl.innerHTML = `
      <div class="insp-cast-hero">
        <img class="insp-avatar" src="${esc(cast.avatar)}" alt="${esc(cast.character)}" style="--ring:${esc(cast.accent)}">
        <div class="insp-cast-meta">
          <div class="insp-cast-role">${esc(ca.title)}</div>
          <div class="insp-summary">Active Cloud Agent on the outer orbital ring.</div>
        </div>
      </div>
      ${renderQuoteRibbon(cast, quoteKey)}
      <div class="insp-grid">
        <div class="insp-cell"><div class="insp-lbl">Status</div><div class="insp-val">${esc(ca.doing_now)}</div></div>
        <div class="insp-cell"><div class="insp-lbl">PR Status</div><div class="insp-val">${ca.pr_status ? esc(ca.pr_status.toUpperCase()) : "NONE"}</div></div>
        <div class="insp-cell"><div class="insp-lbl">Updated</div><div class="insp-val">${esc(ca.last_active_pt)}</div></div>
        <div class="insp-cell"><div class="insp-lbl">Orbit</div><div class="insp-val">Outer Ring</div></div>
      </div>
    `;
  }
  card.dataset.openType = type;
  card.dataset.openId = id;
  card.classList.add("open");
}

function renderListPage(feed) {
  const root = document.getElementById("rosterRoot");
  if (!root) return;
  const botCards = (feed.bots || [])
    .map((b) => {
      const cast = getCastFor("bot", b.id);
      const q = cast.quotes[0];
      return `
        <div class="roster-card" data-pick-type="bot" data-pick-id="${esc(b.id)}">
          <div class="roster-cast-row">
            <img class="roster-avatar" src="${esc(cast.avatar)}" alt="${esc(cast.character)}" style="--ring:${esc(cast.accent)}">
            <div style="min-width:0;flex:1;">
              <div class="roster-card-top">
                <strong>${esc(cast.character)}</strong>
                <span class="roster-badge">${esc(b.doing_now)}</span>
              </div>
              <div style="font-size:11.5px;color:var(--brass);margin-bottom:3px;">${esc(cast.officeTitle)} · ${esc(b.name)}</div>
              <div style="font-size:11px;color:var(--text-muted);font-family:var(--font-mono);">${b.messages_24h} events (24h) · ${b.routine_count} routines · ${esc(b.last_active_pt)}</div>
            </div>
          </div>
          <div class="roster-quote">“${esc(q.text)}” <span class="roster-ep">${esc(q.episode)}</span></div>
        </div>
      `;
    })
    .join("");

  const cloudCards = (feed.cloud_agents || [])
    .map((c, i) => {
      const cast = getCastFor("cloud", c.id);
      const q = cast.quotes[i % cast.quotes.length];
      return `
        <div class="roster-card" data-pick-type="cloud" data-pick-id="${esc(c.id)}">
          <div class="roster-cast-row">
            <img class="roster-avatar" src="${esc(cast.avatar)}" alt="${esc(cast.character)}" style="--ring:${esc(cast.accent)}">
            <div style="min-width:0;flex:1;">
              <div class="roster-card-top">
                <strong>${esc(c.title)}</strong>
                <span class="roster-badge">${esc(c.doing_now)}</span>
              </div>
              <div style="font-size:11.5px;color:var(--brass);margin-bottom:3px;">${esc(cast.character)} · ${esc(cast.officeTitle)}</div>
              <div style="font-size:11px;color:var(--text-muted);font-family:var(--font-mono);">${esc(c.id)} · ${esc(c.last_active_pt)}</div>
            </div>
          </div>
          <div class="roster-quote">“${esc(q.text)}” <span class="roster-ep">${esc(q.episode)}</span></div>
        </div>
      `;
    })
    .join("");

  root.innerHTML = `
    <section class="sub-section">
      <h2 class="sub-heading">Core Studio Cast (${feed.bots.length})</h2>
      <div class="roster-grid">${botCards}</div>
    </section>
    <section class="sub-section">
      <h2 class="sub-heading">Live Cloud Agents · Dwight Schrute (${feed.cloud_agents.length})</h2>
      ${cloudCards ? `<div class="roster-grid">${cloudCards}</div>` : '<div class="empty-note">Orbital ring in standby — 0 active cloud agents right now.</div>'}
    </section>
  `;
}

function renderAll() {
  if (!currentFeed) return;
  updateFactoryFeed(currentFeed);
  renderTopPill(currentFeed);
  renderHandoffDock();
  const page = document.body.dataset.page;
  if (page === "floor" && studio3d) studio3d.updateFromFeed(currentFeed);
  else if (page === "list") renderListPage(currentFeed);
  else if (page === "constellation") renderFactoryFlow(currentFeed);
}

async function pollFeed() {
  try {
    const sep = FEED_URL.includes("?") ? "&" : "?";
    const res = await fetch(FEED_URL + sep + "_t=" + Math.floor(Date.now() / 30000), { cache: "no-store" });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const text = await res.text();
    if (text === lastSig) return;
    lastSig = text;
    currentFeed = applyOptionalDemoCloudAgents(JSON.parse(text));
    renderAll();
  } catch (err) {
    console.warn("[OrbitalStudio] feed poll failed:", err);
  }
}

function init() {
  const page = document.body.dataset.page;
  if (page === "floor") {
    const wrap = document.getElementById("studioCanvasWrap");
    const labels = document.getElementById("labelLayer");
    if (wrap && labels) {
      studio3d = new OrbitalStudio3D(wrap, labels, {
        onSelect: (type, id, choices) => openInspector(type, id, choices),
      });
    }
    const resetBtn = document.getElementById("resetViewBtn");
    if (resetBtn && studio3d) {
      resetBtn.addEventListener("click", () => {
        setTrayOpen(false);
        closeFactoryInspector();
        document.getElementById("inspectorCard")?.classList.remove("open");
        studio3d.resetView();
      });
    }

    document.addEventListener("factory:selection", (ev) => {
      if (!studio3d) return;
      const detail = ev.detail;
      if (detail && detail.kind === "handoff" && detail.handoff) {
        studio3d.focusHandoff(detail.handoff);
      } else {
        studio3d.clearHandoffFocus();
      }
    });
  }

  document.getElementById("inspClose")?.addEventListener("click", () => {
    document.getElementById("inspectorCard")?.classList.remove("open");
  });

  // Interactive "Next quote" cycling inside the character inspector drawer
  document.getElementById("inspectorCard")?.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-next-quote]");
    if (!btn) return;
    const key = btn.dataset.nextQuote;
    const card = document.getElementById("inspectorCard");
    const type = card?.dataset.openType;
    const id = card?.dataset.openId;
    if (!type || !id) return;
    const cast = getCastFor(type, id);
    const nextIdx = ((quoteIndexByKey.get(key) || 0) + 1) % cast.quotes.length;
    quoteIndexByKey.set(key, nextIdx);
    const oldBox = card.querySelector(".office-quote-card");
    if (oldBox) {
      oldBox.outerHTML = renderQuoteRibbon(cast, key);
    }
  });

  document.getElementById("rosterRoot")?.addEventListener("click", (ev) => {
    const card = ev.target.closest("[data-pick-type]");
    if (!card) return;
    openInspector(card.dataset.pickType, card.dataset.pickId);
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      setTrayOpen(false);
      closeFactoryInspector(true);
      document.getElementById("inspectorCard")?.classList.remove("open");
    }
  });

  renderHandoffDock();
  pollFeed();
  setInterval(pollFeed, POLL_MS);
}

init();
