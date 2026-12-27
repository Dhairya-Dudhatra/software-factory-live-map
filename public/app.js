import { OrbitalStudio3D } from "./studio3d.js?v=12";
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

function formatLivePtClock() {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(new Date());
  } catch {
    return "--";
  }
}

function updateLiveClock() {
  const timeEl = document.getElementById("timePill");
  if (timeEl) {
    timeEl.textContent = formatLivePtClock();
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
  updateLiveClock();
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
  const line = cast.quotes[idx];
  return `
    <div class="office-quote-card" data-quote-key="${esc(key)}">
      <div class="office-quote-top">
        <span class="office-ep-badge">${esc(cast.officeTitle)}</span>
        <button type="button" class="office-quote-next" data-next-quote="${esc(key)}" title="Next line">Next ↻</button>
      </div>
      <blockquote class="office-quote-text">“${esc(line)}”</blockquote>
    </div>
  `;
}


function workLinks(ca) {
  if (!ca) return "";
  const links = [];
  if (typeof ca.pr_url === "string" && /^https:\/\/github\.com\/Dhairya-Dudhatra\/[A-Za-z0-9_.-]+\/pull\/[0-9]+$/i.test(ca.pr_url)) {
    links.push(`<a class="work-link work-link-primary" href="${esc(ca.pr_url)}" target="_blank" rel="noopener noreferrer">View PR ↗</a>`);
  }
  if (typeof ca.agent_url === "string" && /^https:\/\/cursor\.com\/agents\/bc-[a-f0-9-]{6,40}$/.test(ca.agent_url)) {
    links.push(`<a class="work-link ${links.length ? "" : "work-link-primary"}" href="${esc(ca.agent_url)}" target="_blank" rel="noopener noreferrer">Open Agent ↗</a>`);
  }
  return links.length ? `<div class="work-links">${links.join("")}</div>` : "";
}

function workBadge(status) {
  const labels = { running: "Running", pr_open: "PR Open", error: "Needs attention" };
  return `<span class="work-badge work-${esc(status)}"><i aria-hidden="true"></i>${esc(labels[status] || "Active")}</span>`;
}

function workItem(ca, relation = "") {
  const title = ca.working_on?.title || ca.title;
  return `
    <div class="work-item">
      <div class="work-item-top">
        ${workBadge(ca.status)}
        ${relation ? `<span class="work-relation">${esc(relation)}</span>` : ""}
      </div>
      <button type="button" class="work-item-title" data-work-type="cloud" data-work-id="${esc(ca.id)}">${esc(title)}</button>
      ${workLinks(ca)}
    </div>`;
}

function routineMeta(r) {
  if (!r.enabled) return '<span class="routine-paused">Paused</span>';
  if (r.next_run_pt) return `<span class="routine-next">Next: ${esc(r.next_run_pt)}</span>`;
  if (r.trigger_type === "event") return '<span class="routine-next">Runs when triggered</span>';
  return "";
}

function routineHtml(r) {
  return `
    <li class="routine-item ${r.enabled ? "" : "is-paused"}">
      <div class="routine-name">${esc(r.name)}${r.trigger_type === "handoff" ? '<span class="routine-kind">Team handoff</span>' : ""}</div>
      <div class="routine-schedule">${esc(r.schedule_label)}</div>
      <p>${esc(r.summary)}</p>
      ${routineMeta(r)}
    </li>`;
}

function renderFloorInspector(type, id) {
  const card = document.getElementById("inspectorCard");
  const titleEl = document.getElementById("inspTitle");
  const subEl = document.getElementById("inspSub");
  const bodyEl = document.getElementById("inspBody");
  const cast = getCastFor(type, id);
  const cloudById = new Map((currentFeed.cloud_agents || []).map((c) => [c.id, c]));

  if (type === "bot") {
    const bot = currentFeed.bots.find((b) => b.id === id);
    if (!bot) return false;
    const work = bot.working_on || { title: bot.summary, detail: "", recent: [], agents: [] };
    const routines = bot.routines || [];
    const active = routines.filter((r) => r.enabled);
    const paused = routines.filter((r) => !r.enabled);
    const related = (work.agents || []).filter((a) => cloudById.has(a.id));
    titleEl.textContent = bot.name;
    subEl.textContent = `${cast.character} · ${bot.role}`;
    bodyEl.innerHTML = `
      <section class="work-section">
        <div class="work-section-head"><h2>Working On</h2></div>
        <div class="work-lead">
          <img class="work-avatar" src="${esc(cast.avatar)}" alt="" style="--ring:${esc(cast.accent)}">
          <div>
            <h3>${esc(work.title)}</h3>
            ${work.detail ? `<p>${esc(work.detail)}</p>` : ""}
          </div>
        </div>
        ${related.length ? `<div class="work-items">${related.map((a) => workItem(cloudById.get(a.id), a.relation)).join("")}</div>` : ""}
        ${(work.recent || []).length ? `
          <div class="work-recent">
            <h4>Recent activity</h4>
            <ul>${work.recent.slice(0, 2).map((r) => `<li><span>${esc(r.text)}</span><time>${esc(r.at_pt)}</time></li>`).join("")}</ul>
          </div>` : ""}
      </section>
      <section class="work-section">
        <div class="work-section-head">
          <h2>Schedule &amp; Routines</h2>
          <button type="button" class="work-text-button" data-open-schedule>View full day →</button>
        </div>
        ${active.length ? `<ul class="routine-list">${active.map(routineHtml).join("")}</ul>` : '<p class="work-empty">No enabled routines.</p>'}
        ${paused.length ? `
          <details class="paused-routines" ${card.dataset.openId === id && bodyEl.querySelector(".paused-routines")?.open ? "open" : ""}>
            <summary>Paused routines (${paused.length})</summary>
            <ul class="routine-list">${paused.map(routineHtml).join("")}</ul>
          </details>` : ""}
      </section>`;
  } else {
    const ca = cloudById.get(id);
    if (!ca) return false;
    const work = ca.working_on || { title: ca.title, detail: "" };
    let owner = currentFeed.bots.find((b) =>
      (b.working_on?.agents || []).some((a) => a.id === ca.id && ["Overseeing", "Verifying", "Reviewing"].includes(a.relation))
    );
    if (!owner) owner = currentFeed.bots.find((b) => b.id === ca.owner_bot);
    titleEl.textContent = "Cloud Agent";
    subEl.textContent = `${cast.character}${owner ? " · " + owner.name : ""}`;
    bodyEl.innerHTML = `
      <section class="work-section">
        <div class="work-section-head"><h2>Working On</h2>${workBadge(ca.status)}</div>
        <div class="work-cloud">
          <h3>${esc(work.title)}</h3>
          ${work.detail ? `<p>${esc(work.detail)}</p>` : ""}
          ${workLinks(ca)}
        </div>
        ${owner ? `
          <div class="work-owner">
            <span>Overseen by</span>
            <button type="button" class="work-text-button" data-work-type="bot" data-work-id="${esc(owner.id)}">${esc(owner.name)} →</button>
          </div>` : ""}
      </section>`;
  }
  return true;
}

let scheduleMode = "today";

function pacificDateKey(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}

function setScheduleOpen(open) {
  const drawer = document.getElementById("scheduleDrawer");
  const trigger = document.getElementById("scheduleTrigger");
  if (!drawer || !trigger) return;
  drawer.hidden = !open;
  trigger.setAttribute("aria-expanded", String(open));
  if (open) {
    document.getElementById("inspectorCard")?.classList.remove("open");
    setTrayOpen(false);
    closeFactoryInspector();
    renderSchedule();
  }
}

function scheduleEntry(r) {
  return `
    <li class="day-entry ${r.enabled ? "" : "is-paused"}">
      <div class="day-time">${esc(r.trigger_type === "event" ? "Event" : r.time_label.replace(/ PT$/, ""))}</div>
      <div class="day-content">
        <div class="day-entry-top">
          <strong>${esc(r.name)}</strong>
          <button type="button" class="day-bot" data-work-type="bot" data-work-id="${esc(r.bot_id)}">${esc(r.bot_name)}</button>
        </div>
        <div class="routine-schedule">${esc(r.schedule_label)}${r.trigger_type === "handoff" ? " · Team handoff" : ""}</div>
        <p>${esc(r.summary)}</p>
        ${routineMeta(r)}
      </div>
    </li>`;
}

function renderSchedule() {
  const drawer = document.getElementById("scheduleDrawer");
  if (!drawer || drawer.hidden || !currentFeed) return;
  const body = document.getElementById("scheduleBody");
  const scroll = body.scrollTop;
  const pausedOpen = body.querySelector(".day-paused")?.open || false;
  const now = new Date();
  document.getElementById("scheduleDate").textContent =
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles", weekday: "long", month: "long", day: "numeric",
    }).format(now) + " · " + formatLivePtClock();

  const all = [...(currentFeed.daily_schedule || [])];
  const timed = all.filter((r) => r.enabled && r.trigger_type !== "event");
  const events = all.filter((r) => r.enabled && r.trigger_type === "event");
  const paused = all.filter((r) => !r.enabled);
  const sameDay = pacificDateKey(new Date(currentFeed.generated_at_ms)) === pacificDateKey(now);
  const today = sameDay ? timed.filter((r) => r.runs_today) : timed;

  const fallbackDay = scheduleMode === "today" && today.length === 0 && timed.length > 0;
  const shown = scheduleMode === "all" || fallbackDay ? timed : today;
  const clouds = currentFeed.cloud_agents || [];

  body.innerHTML = `
    <div class="day-toolbar">
      <div class="day-tabs" role="group" aria-label="Schedule range">
        <button type="button" data-schedule-mode="today" aria-pressed="${scheduleMode === "today"}">Today</button>
        <button type="button" data-schedule-mode="all" aria-pressed="${scheduleMode === "all"}">All recurring</button>
      </div>
      <span>California time</span>
    </div>
    ${fallbackDay ? '<p class="day-notice">No routines are scheduled for today. Below is the regular recurring schedule, with the next run for each routine.</p>' : ""}
    <div class="day-columns">
      <div>
        <section class="day-section">
          <div class="work-section-head"><h2>${scheduleMode === "today" && !fallbackDay ? "Today's timeline" : "Recurring timeline"}</h2></div>
          ${shown.length ? `<ol class="day-timeline">${shown.map(scheduleEntry).join("")}</ol>` : '<p class="work-empty">No scheduled routines.</p>'}
        </section>
        <section class="day-section">
          <div class="work-section-head"><h2>Event-driven</h2></div>
          ${events.length ? `<ol class="day-timeline">${events.map(scheduleEntry).join("")}</ol>` : '<p class="work-empty">No event-driven routines.</p>'}
        </section>
        ${paused.length ? `
          <details class="paused-routines day-paused" ${pausedOpen ? "open" : ""}>
            <summary>Paused routines (${paused.length})</summary>
            <ol class="day-timeline">${paused.map(scheduleEntry).join("")}</ol>
          </details>` : ""}
      </div>
      <div>
        <section class="day-section">
          <div class="work-section-head"><h2>Cloud agent work</h2><span class="day-count">${clouds.length}</span></div>
          ${clouds.length ? `<div class="work-items">${clouds.map((c) => workItem(c)).join("")}</div>` : '<p class="work-empty">No active cloud agents.</p>'}
        </section>
        <section class="day-section">
          <div class="work-section-head"><h2>Core team</h2></div>
          <div class="day-team">
            ${(currentFeed.bots || []).map((b) => `
              <button type="button" class="day-team-item" data-work-type="bot" data-work-id="${esc(b.id)}">
                <strong>${esc(b.name)}</strong>
                <span>${esc(b.working_on?.title || b.summary)}</span>
              </button>`).join("")}
          </div>
        </section>
      </div>
    </div>`;
  body.scrollTop = scroll;
}

function initSchedule() {
  if (document.body.dataset.page !== "floor") return;
  const trigger = document.getElementById("scheduleTrigger");
  const drawer = document.getElementById("scheduleDrawer");
  trigger?.addEventListener("click", () => setScheduleOpen(drawer.hidden));
  document.getElementById("scheduleClose")?.addEventListener("click", () => {
    setScheduleOpen(false);
    trigger?.focus();
  });

  const handle = (ev) => {
    if (ev.target.closest("[data-open-schedule]")) {
      setScheduleOpen(true);
      return;
    }
    const mode = ev.target.closest("[data-schedule-mode]");
    if (mode) {
      scheduleMode = mode.dataset.scheduleMode;
      renderSchedule();
      return;
    }
    const pick = ev.target.closest("[data-work-type]");
    if (pick) {
      setScheduleOpen(false);
      openInspector(pick.dataset.workType, pick.dataset.workId);
    }
  };
  drawer?.addEventListener("click", handle);
  document.getElementById("inspectorCard")?.addEventListener("click", handle);
  document.addEventListener("factory:selection", (ev) => {
    if (ev.detail?.kind === "handoff") setScheduleOpen(false);
  });
  document.getElementById("handoffTrigger")?.addEventListener("click", () => setScheduleOpen(false));
}


function openInspector(type, id, choices) {
  if (document.body.dataset.page === "floor") setScheduleOpen(false);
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
  if (document.body.dataset.page === "floor") {
    if (!renderFloorInspector(type, id)) return;
    card.dataset.openType = type;
    card.dataset.openId = id;
    card.classList.add("open");
    return;
  }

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
    subEl.textContent = `${cast.officeTitle} · Live Cloud Agent`;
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
  if (document.body.dataset.page === "list") {
    bodyEl.querySelectorAll(".insp-cell").forEach((cell) => {
      const label = cell.querySelector(".insp-lbl")?.textContent;
      if (["Last Active", "24h Events", "Routines", "24h Activity Rhythm", "Updated"].includes(label || "")) {
        cell.remove();
      }
    });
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
      const line = cast.quotes[0];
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
            </div>
          </div>
          <div class="roster-quote">“${esc(line)}”</div>
        </div>
      `;
    })
    .join("");

  const cloudCards = (feed.cloud_agents || [])
    .map((c, i) => {
      const cast = getCastFor("cloud", c.id);
      const line = cast.quotes[i % cast.quotes.length];
      const hasPr = Boolean(c.pr_url);
      const linkHref = hasPr ? c.pr_url : c.agent_url || "";
      const linkLabel = hasPr ? "View PR ↗" : "Open Agent ↗";
      const linkHtml = linkHref
        ? `<div class="roster-actions"><a class="roster-link-pill ${hasPr ? "is-pr" : "is-agent"}" href="${esc(linkHref)}" target="_blank" rel="noopener noreferrer">${linkLabel}</a></div>`
        : "";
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
            </div>
          </div>
          <div class="roster-quote">“${esc(line)}”</div>
          ${linkHtml}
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
  if (page === "floor") {
    const card = document.getElementById("inspectorCard");
    if (card?.classList.contains("open")) {
      const scroll = card.scrollTop;
      if (renderFloorInspector(card.dataset.openType, card.dataset.openId)) card.scrollTop = scroll;
      else card.classList.remove("open");
    }
    renderSchedule();
  }
  if (page === "floor" && studio3d) studio3d.updateFromFeed(currentFeed);
  else if (page === "list") renderListPage(currentFeed);
  else if (page === "constellation") renderFactoryFlow(currentFeed);
}

let feedRetryCount = 0;
let feedRetryTimer = null;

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
    if (feedRetryCount < 4 && !feedRetryTimer) {
      const delay = 800 * (feedRetryCount + 1);
      feedRetryCount++;
      feedRetryTimer = setTimeout(() => {
        feedRetryTimer = null;
        pollFeed();
      }, delay);
    }
    return;
  }
  feedRetryCount = 0;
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
      window.__studio3d = studio3d;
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
    if (ev.target.closest("a")) return;
    const card = ev.target.closest("[data-pick-type]");
    if (!card) return;
    openInspector(card.dataset.pickType, card.dataset.pickId);
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      setScheduleOpen(false);
      setTrayOpen(false);
      closeFactoryInspector(true);
      document.getElementById("inspectorCard")?.classList.remove("open");
    }
  });

  initSchedule();
  updateLiveClock();
  setInterval(updateLiveClock, 10000);
  renderHandoffDock();
  pollFeed();
  setInterval(pollFeed, POLL_MS);
}

// Start network-heavy scene and feed loading after the document finishes loading.
// Requests started during the initial load can be canceled by the browser.
function startAfterLoad() {
  setTimeout(init, 0);
}
if (document.readyState === "complete") startAfterLoad();
else window.addEventListener("load", startAfterLoad, { once: true });
