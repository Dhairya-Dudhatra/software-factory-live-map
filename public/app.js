import { OrbitalStudio3D } from "./studio3d.js";
import { strip, handoffById } from "./factory-flow-data.js";
import { openHandoff, closeFactoryInspector, updateFactoryFeed } from "./factory-inspector.js";
import { renderFactoryFlow } from "./factory-flow.js";

const FEED_URL = window.FEED_URL || "./status.json";
const DISPLAY_TZ = window.DISPLAY_TZ || "America/Los_Angeles";
const POLL_MS = window.POLL_INTERVAL_MS || 60000;

let currentFeed = null;
let lastSig = "";
let studio3d = null;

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

function renderTopPill(feed) {
  const s = feed.stats;
  const ageMs = Date.now() - feed.generated_at_ms;
  const isStale = ageMs > 45 * 60 * 1000;

  const liveEl = document.getElementById("livePill");
  if (liveEl) {
    liveEl.classList.toggle("stale", isStale);
    liveEl.innerHTML = `<span class="live-dot"></span>${isStale ? "STALE" : "LIVE"}`;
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

function renderHandoffStrip() {
  const el = document.getElementById("handoffPill");
  if (!el || el.dataset.ready) return;
  el.dataset.ready = "true";
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", "Software Factory handoffs");
  el.innerHTML = strip.map((id, i) =>
    (i === 8 ? '<span class="handoff-divider" aria-hidden="true"></span>' : '') +
    '<button type="button" class="handoff-button" data-strip-handoff="' + esc(id) + '" aria-pressed="false">' +
    esc(handoffById[id].label) + '</button>'
  ).join("");
  el.addEventListener("click", (ev) => {
    const button = ev.target.closest("[data-strip-handoff]");
    if (!button) return;
    const id = button.dataset.stripHandoff;
    const choices = id === "context_graph_sync" ? [id, "context_review", "context_health"] : [id];
    openHandoff(id, choices);
  });
}

function openInspector(type, id, choices) {
  if (type === "handoff") {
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

  if (type === "bot") {
    const bot = currentFeed.bots.find((b) => b.id === id);
    if (!bot) return;
    titleEl.textContent = bot.name;
    subEl.textContent = `${bot.role} · ${bot.id}`;
    const maxV = Math.max(1, ...bot.activity_24h);
    const bars = bot.activity_24h
      .map((v) => `<div class="insp-bar" style="height:${Math.max(4, Math.round((v / maxV) * 30))}px"></div>`)
      .join("");
    bodyEl.innerHTML = `
      <div class="insp-summary">${esc(bot.summary)}</div>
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
    titleEl.textContent = ca.title;
    subEl.textContent = `Cloud Agent · ${ca.id}`;
    bodyEl.innerHTML = `
      <div class="insp-grid">
        <div class="insp-cell"><div class="insp-lbl">Status</div><div class="insp-val">${esc(ca.doing_now)}</div></div>
        <div class="insp-cell"><div class="insp-lbl">PR Status</div><div class="insp-val">${ca.pr_status ? esc(ca.pr_status.toUpperCase()) : "NONE"}</div></div>
        <div class="insp-cell"><div class="insp-lbl">Updated</div><div class="insp-val">${esc(ca.last_active_pt)}</div></div>
        <div class="insp-cell"><div class="insp-lbl">Orbit</div><div class="insp-val">Outer Ring</div></div>
      </div>
    `;
  }
  card.classList.add("open");
}

function renderListPage(feed) {
  const root = document.getElementById("rosterRoot");
  if (!root) return;
  const botCards = (feed.bots || [])
    .map((b) => `
      <div class="roster-card" data-pick-type="bot" data-pick-id="${esc(b.id)}">
        <div class="roster-card-top">
          <strong>${esc(b.name)}</strong>
          <span class="roster-badge">${esc(b.doing_now)}</span>
        </div>
        <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">${esc(b.role)}</div>
        <div style="font-size:11px;color:var(--text-muted);font-family:var(--font-mono);">${b.messages_24h} events (24h) · ${b.routine_count} routines · ${esc(b.last_active_pt)}</div>
      </div>
    `)
    .join("");

  const cloudCards = (feed.cloud_agents || [])
    .map((c) => `
      <div class="roster-card" data-pick-type="cloud" data-pick-id="${esc(c.id)}">
        <div class="roster-card-top">
          <strong>${esc(c.title)}</strong>
          <span class="roster-badge">${esc(c.doing_now)}</span>
        </div>
        <div style="font-size:11px;color:var(--text-muted);font-family:var(--font-mono);">${esc(c.id)} · ${esc(c.last_active_pt)}</div>
      </div>
    `)
    .join("");

  root.innerHTML = `
    <section class="sub-section">
      <h2 class="sub-heading">Core Studio Bots (${feed.bots.length})</h2>
      <div class="roster-grid">${botCards}</div>
    </section>
    <section class="sub-section">
      <h2 class="sub-heading">Live Cloud Agents (${feed.cloud_agents.length})</h2>
      ${cloudCards ? `<div class="roster-grid">${cloudCards}</div>` : '<div class="empty-note">Orbital ring in standby — 0 active cloud agents right now.</div>'}
    </section>
  `;
}

function renderAll() {
  if (!currentFeed) return;
  updateFactoryFeed(currentFeed);
  renderTopPill(currentFeed);
  renderHandoffStrip(currentFeed);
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
    if (text === lastSig) {
      if (currentFeed) renderTopPill(currentFeed);
      return;
    }
    lastSig = text;
    currentFeed = JSON.parse(text);
    renderAll();
  } catch (err) {
    console.error("Feed poll failed:", err);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const page = document.body.dataset.page;
  if (page === "floor") {
    const wrap = document.getElementById("studioCanvasWrap");
    const labels = document.getElementById("labelLayer");
    studio3d = new OrbitalStudio3D(wrap, labels, (type, id, choices) => openInspector(type, id, choices));
    document.getElementById("resetViewBtn")?.addEventListener("click", () => studio3d.resetView());
  }

  document.getElementById("inspClose")?.addEventListener("click", () => openInspector(null, null));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") openInspector(null, null);
  });
  document.addEventListener("click", (e) => {
    const pick = e.target.closest("[data-pick-type]");
    if (pick) openInspector(pick.dataset.pickType, pick.dataset.pickId);
  });

  renderHandoffStrip();
  if (page === "constellation") renderFactoryFlow(null);
  pollFeed();
  setInterval(pollFeed, POLL_MS);
});
