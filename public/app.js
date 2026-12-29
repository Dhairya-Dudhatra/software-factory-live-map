import { ownerLinks, mergeOwnerFeed, isOwner } from "./owner.js?v=41";
import { escapeHtml as esc } from "./factory-inspector.js?v=perf4";
import { fetchFeed, feedSignature, formatLivePtClock, pacificDateKey, startPolling, updateLiveClock } from "./feed.js?v=39";
import { getCastFor } from "./office-cast.js?v=perf4";
import { isErrorAgent, isReviewAgent, stageOfAgent } from "./stage-counts.js?v=perf3-check1";
import {
  PEOPLE, personFor, plainNode, plainHandoff, plainText, plainTask, plainWorkTitle,
  plainStatus, plainRoutine, builderStatus, FLOOR_HANDOFF_ORDER, FLOOR_EXTRA_HANDOFFS,
} from "./floor-copy.js?v=39";

let OrbitalStudio3D;
let createOfficeBanter;
let strip, handoffById, nodeById;
let openHandoff, closeFactoryInspector, updateFactoryFeed;
let renderFactoryFlow;

const isFloor = document.body.dataset.page === "floor";
const [studio, data, inspector, flow, banterModule] = await Promise.all([
  isFloor ? import("./studio3d.js?v=46-check1") : null,
  import("./factory-flow-data.js?v=39"),
  import("./factory-inspector.js?v=perf4"),
  isFloor ? null : import("./factory-flow.js?v=perf4-check1"),
  isFloor ? import("./office-banter.js?v=perf4") : null,
]);
if (studio) ({ OrbitalStudio3D } = studio);
({ strip, handoffById, nodeById } = data);
({ openHandoff, closeFactoryInspector, updateFactoryFeed } = inspector);
if (flow) ({ renderFactoryFlow } = flow);
if (banterModule) ({ createOfficeBanter } = banterModule);

const FEED_URL = window.FEED_URL || "./status.json";
const POLL_MS = window.POLL_INTERVAL_MS || 60000;

const params = new URLSearchParams(window.location.search);
const demoCount = Math.max(0, Math.min(12, parseInt(params.get("demo") || "0", 10) || 0));

let currentFeed = null;
if (window.lbmShell) window.lbmShell.demoFeed = (feed) => applyOptionalDemoCloudAgents(feed);
let lastSig = "";
let lastContentSig = "";
let studio3d = null;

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
      ? '<span class="live-dot"></span>' + (isFloor ? "SAMPLE" : "DEMO")
      : `<span class="live-dot"></span>${isStale ? (isFloor ? "NOT UPDATED" : "STALE") : "LIVE"}`;
  }
  const countEl = document.getElementById("countPill");
  if (countEl) {
    const coreCount = Array.isArray(feed.bots) ? feed.bots.length : (s?.core_bots ?? 0);
    const cloudCount = Array.isArray(feed.cloud_agents) ? feed.cloud_agents.length : (s?.total_cloud ?? 0);
    const flowPage = document.body.classList.contains("page-flow");
    countEl.textContent = (isFloor || flowPage)
      ? `${coreCount} Team ${coreCount === 1 ? "Lead" : "Leads"} · ${cloudCount} ${cloudCount === 1 ? "Builder" : "Builders"}`
      : `${coreCount} Core · ${cloudCount} Cloud`;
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
  if (!tray || !trigger) return;

  const cloud = (currentFeed && Array.isArray(currentFeed.cloud_agents)) ? currentFeed.cloud_agents : [];
  const countEl = trigger.querySelector(".handoff-trigger-count");
  if (countEl) countEl.textContent = String(cloud.length);

  const liveRows = cloud.map((a) => {
    const stage = stageOfAgent(a);
    const isChecking = stage === "checking";
    const isErr = isErrorAgent(a);
    const isReview = !isErr && stage === "review";
    const stageLabel = isErr ? "Needs Attention" : (isChecking ? "Independent check" : isReview ? "Review" : "Build");
    const route = isErr
      ? "Creed Bratton (PR Reviewer) → Michael Scott (Engineering Lead)"
      : isChecking
        ? "Dwight Schrute (Independent Checker) → David Wallace (Chief of Staff)"
      : isReview
        ? "Dwight Schrute (Builder) → Creed Bratton (PR Reviewer)"
        : "Michael Scott (Engineering Lead) → Dwight Schrute (Builder)";
    const taskId = (isErr ? "triage:" : isReview ? "review:" : "task:") + a.id;
    return '<button type="button" class="handoff-live-row" data-live-task-id="' + esc(taskId) + '">' +
      '<span class="handoff-live-badge wf-dot-' + (isChecking ? "checking" : isReview || isErr ? "review" : "build") + '"></span>' +
      '<span class="handoff-live-main"><strong>' + esc(plainTask(a)) + '</strong>' +
      '<small>' + esc(route) + '</small></span>' +
      '<span class="handoff-live-stage">' + esc(stageLabel) + '</span>' +
      '</button>';
  }).join("");

  const bodyHtml = liveRows || '<div class="handoff-empty">No active tasks moving through the floor right now. New work flows from David Wallace (Chief of Staff) → Michael Scott (Engineering Lead) → Dwight Schrute (Builder) → Creed Bratton (PR Reviewer).</div>';

  const idleCompact = cloud.length === 0 && tray.dataset.expanded !== "true";
  tray.classList.toggle("is-idle-compact", idleCompact);
  if (idleCompact) {
    tray.innerHTML = '<div class="handoff-idle-line"><span class="handoff-live-badge"></span><span>Idle · Chief of Staff → Engineering Lead → Builder → PR Reviewer</span>' +
      '<button type="button" class="handoff-idle-expand" data-idle-expand>Details</button></div>';
  } else tray.innerHTML =
    '<div class="handoff-tray-head"><div>' +
    '<h2 class="handoff-tray-title">Live Work Flow</h2>' +
    '<p class="handoff-tray-intro">Chief of Staff → Engineering Lead → Builder → PR Reviewer</p></div>' +
    '<span class="handoff-tray-hint">' + (cloud.length ? "Click a task to highlight its route" : "Idle") + '</span></div>' +
    '<div class="handoff-live-list">' + bodyHtml + '</div>';

  if (!tray.dataset.bound) {
    tray.dataset.bound = "true";
    trigger.addEventListener("click", (ev) => {
      ev.stopPropagation();
      setTrayOpen(tray.hidden);
    });
    tray.addEventListener("click", (ev) => {
      if (ev.target.closest("[data-idle-expand]")) {
        tray.dataset.expanded = "true";
        renderHandoffDock();
        return;
      }
      const btn = ev.target.closest("[data-live-task-id]");
      if (!btn) return;
      const tid = btn.dataset.liveTaskId;
      const wf = studio3d && (studio3d.workFlow || studio3d._flowV35); if (wf) wf.selectTask(tid);
      setTrayOpen(false);
    });
    document.addEventListener("click", (ev) => {
      if (tray.hidden) return;
      if (!ev.target.closest(".bottom-handoff-dock")) {
        setTrayOpen(false);
      }
    });
  }
}

function workBadge(status) {
  return '<span class="work-badge work-' + esc(status) + '"><i aria-hidden="true"></i>' + esc(builderStatus({ status })) + '</span>';
}

function workItem(ca, relation = "") {
  const title = plainTask(ca);
  return '<div class="work-item"><div class="work-item-top">' + (stageOfAgent(ca) === "checking" ? '<span class="work-badge work-pr_open"><i aria-hidden="true"></i>Independent check</span>' : workBadge(ca.status)) +
    (relation ? '<span class="work-relation">' + esc(plainStatus(relation)) + '</span>' : '') +
    '</div><button type="button" class="work-item-title" data-work-type="cloud" data-work-id="' + esc(ca.id) + '">' +
    esc(title) + '</button>' + (isFloor ? ownerLinks(ca) : '') + '</div>';
}

function routineMeta(r) {
  if (!r.enabled) return '<span class="routine-paused">Paused</span>';
  if (r.next_run_pt) return '<span class="routine-next">Next: ' + esc(r.next_run_pt) + '</span>';
  return "";
}

function routineHtml(r) {
  const copy = plainRoutine(r);
  return '<li class="routine-item ' + (r.enabled ? "" : "is-paused") + '">' +
    '<div class="routine-name">' + esc(copy.name) + '</div>' +
    '<div class="routine-schedule">' + esc(copy.when) + '</div>' +
    '<p>' + esc(copy.summary) + '</p>' + routineMeta(r) + '</li>';
}

function personIntro(person, cast, fallback) {
  return '<section class="work-section person-intro">' +
    '<img class="work-avatar" src="' + esc(cast.avatar) + '" alt="" style="--ring:' + esc(cast.accent) + '">' +
    '<p>' + esc(person?.intro || plainText(fallback)) + '</p></section>';
}

function personHandoffs(person) {
  if (!person) return "";
  const rows = (items, direction) => items.map(([name, what]) =>
    '<li><span class="person-flow-who">' + direction + ' ' + esc(name) + '</span><span>' + esc(what) + '</span></li>'
  ).join("");
  return '<section class="work-section"><div class="work-section-head"><h2>How they work with others</h2></div>' +
    '<ul class="person-flow">' + rows(person.receives, "From") + rows(person.sends, "To") + '</ul></section>';
}

function renderFloorInspector(type, id) {
  const card = document.getElementById("inspectorCard");
  const titleEl = document.getElementById("inspTitle");
  const subEl = document.getElementById("inspSub");
  const bodyEl = document.getElementById("inspBody");
  const cast = getCastFor(type, id);
  const person = personFor(type, id);
  const cloudById = new Map((currentFeed.cloud_agents || []).map((c) => [c.id, c]));

  if (type === "bot") {
    const bot = currentFeed.bots.find((b) => b.id === id);
    if (!bot) return false;
    const work = bot.working_on || { title: bot.summary, detail: "", recent: [], agents: [] };
    const routines = bot.routines || [];
    const active = routines.filter((r) => r.enabled);
    const paused = routines.filter((r) => !r.enabled);
    const related = (work.agents || []).filter((a) => cloudById.has(a.id));
    const title = plainWorkTitle(work, plainText(bot.summary));
    const detail = plainText(work.detail);
    const repeatsRole = String(work.detail || "").replace(/[.]$/, "") === String(bot.summary || "").replace(/[.]$/, "");
    const recent = [];
    for (const r of work.recent || []) {
      const text = plainText(r.text);
      if (text && text !== title && !recent.some((x) => x.text === text)) recent.push({ ...r, text });
    }
    titleEl.textContent = person?.name || plainText(bot.name, "Teammate");
    subEl.textContent = person?.role || "Team member";
    bodyEl.innerHTML = personIntro(person, cast, bot.summary) +
      '<section class="work-section"><div class="work-section-head"><h2>What they&rsquo;re working on now</h2></div>' +
      '<div class="work-cloud"><h3>' + esc(title) + '</h3>' +
      (detail && detail !== title && !repeatsRole ? '<p>' + esc(detail) + '</p>' : '') + ownerLinks(bot) + '</div>' +
      ((related.length || (isOwner() && bot.id === "7f85b4f3" && cloudById.size)) ? '<div class="work-items person-related">' +
        (isOwner() && bot.id === "7f85b4f3"
          ? [...related, ...[...cloudById.keys()].filter((cid) => !related.some((a) => a.id === cid)).map((cid) => ({ id: cid, relation: "" }))]
          : related).map((a) => workItem(cloudById.get(a.id), a.relation)).join("") + '</div>' : '') +
      (recent.length ? '<div class="work-recent"><h4>Recently</h4><ul>' +
        recent.slice(0, 2).map((r) => '<li><span>' + esc(r.text) + '</span><time>' + esc(r.at_pt) + '</time></li>').join("") +
        '</ul></div>' : '') + '</section>' +
      personHandoffs(person) +
      '<section class="work-section"><div class="work-section-head"><h2>Their daily rhythm</h2>' +
      '<button type="button" class="work-text-button" data-open-schedule>See the full day →</button></div>' +
      (active.length ? '<ul class="routine-list">' + active.map(routineHtml).join("") + '</ul>' : '<p class="work-empty">No regular check-ins are scheduled right now.</p>') +
      (paused.length ? '<details class="paused-routines" ' +
        (card.dataset.openId === id && bodyEl.querySelector(".paused-routines")?.open ? "open" : "") + '>' +
        '<summary>Paused for now (' + paused.length + ')</summary><ul class="routine-list">' +
        paused.map(routineHtml).join("") + '</ul></details>' : '') + '</section>';
  } else if (type === "idle") {
    const drill = studio3d?.idleDwight?.getStatusText?.() || "Standby · Karate Drill";
    const isParkour = studio3d?.idleDwight?.getMode?.() === "parkour";
    titleEl.textContent = cast.character;
    subEl.textContent = drill;
    bodyEl.innerHTML = personIntro(person, cast, "") +
      '<section class="work-section"><div class="work-section-head"><h2>What they&rsquo;re doing now</h2>' +
      '<span class="work-badge work-idle"><i aria-hidden="true"></i>Standby</span></div>' +
      '<div class="work-cloud"><h3>' + esc(isParkour ? "Hardcore Parkour in the Bullpen" : "Goju-Ryu Karate vs. the Backlog") + '</h3>' +
      '<p>' + esc(isParkour
        ? "Zero active cloud agents right now, so Dwight is running obstacle vaults over the bullpen coffee table and Dunder Mifflin paper boxes while waiting for Michael to assign the next ticket."
        : "Zero active cloud agents right now, so Dwight is sharpening his Goju-Ryu kata in the open bullpen floor while waiting for Michael to assign the next ticket.") +
      '</p></div></section>' +
      personHandoffs(person) +
      '<section class="work-section"><div class="work-section-head"><h2>Their daily rhythm</h2>' +
      '<button type="button" class="work-text-button" data-open-schedule>See the full day →</button></div>' +
      '<p class="person-rhythm">The moment Michael assigns a cloud agent task, Dwight clears the floor and steps straight back to his bullpen desk to build.</p></section>';
  } else {
    const ca = cloudById.get(id);
    if (!ca) return false;
    const work = ca.working_on || { title: ca.title, detail: "" };
    let owner = currentFeed.bots.find((b) =>
      (b.working_on?.agents || []).some((a) => a.id === ca.id && ["Overseeing", "Verifying", "Reviewing"].includes(a.relation))
    );
    if (!owner) owner = currentFeed.bots.find((b) => b.id === ca.owner_bot);
    titleEl.textContent = cast.character;
    subEl.textContent = PEOPLE.cloud.role;
    bodyEl.innerHTML = personIntro(person, cast, "") +
      '<section class="work-section"><div class="work-section-head"><h2>What they&rsquo;re working on now</h2>' + workBadge(ca.status) + '</div>' +
      '<div class="work-cloud"><h3>' + esc(plainTask(ca)) + '</h3>' +
      (work.detail ? '<p>' + esc(plainText(work.detail)) + '</p>' : '') + ownerLinks(ca) + '</div>' +
      (owner ? '<div class="work-owner"><span>Guided by</span><button type="button" class="work-text-button" data-work-type="bot" data-work-id="' +
        esc(owner.id) + '">' + esc(PEOPLE[owner.id]?.name || plainText(owner.name)) + ' →</button></div>' : '') + '</section>' +
      personHandoffs(person) +
      '<section class="work-section"><div class="work-section-head"><h2>Their daily rhythm</h2>' +
      '<button type="button" class="work-text-button" data-open-schedule>See the full day →</button></div>' +
      '<p class="person-rhythm">Starts when a team lead assigns a task, builds it, and hands it back for review. If changes are needed, Dwight makes the fixes and sends it back again.</p></section>';
  }
  return true;
}

let scheduleMode = "today";

function setScheduleOpen(open) {
  const drawer = document.getElementById("scheduleDrawer");
  const trigger = document.getElementById("scheduleTrigger");
  if (!drawer || !trigger) return;
  drawer.hidden = !open;
  trigger.setAttribute("aria-expanded", String(open));
  if (open) {
    if (!window.lbmShell || window.lbmShell.tab === "floor") document.getElementById("inspectorCard")?.classList.remove("open");
    setTrayOpen(false);
    closeFactoryInspector();
    renderSchedule();
  }
}

function scheduleEntry(r) {
  const copy = plainRoutine(r);
  const time = r.trigger_type === "event" ? "Anytime" : String(r.time_label || "").replace(/ PT$/, "").replace(/^Recurring$/, "Repeats");
  return '<li class="day-entry ' + (r.enabled ? "" : "is-paused") + '">' +
    '<div class="day-time">' + esc(time) + '</div><div class="day-content"><div class="day-entry-top">' +
    '<strong>' + esc(copy.name) + '</strong>' +
    '<button type="button" class="day-bot" data-work-type="bot" data-work-id="' + esc(r.bot_id) + '">' +
    esc(PEOPLE[r.bot_id]?.name || plainText(r.bot_name)) + '</button></div>' +
    '<div class="routine-schedule">' + esc(copy.when) + '</div>' +
    '<p>' + esc(copy.summary) + '</p>' + routineMeta(r) + '</div></li>';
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
        <button type="button" data-schedule-mode="all" aria-pressed="${scheduleMode === "all"}">The whole week</button>
      </div>
      <span>California time</span>
    </div>
    ${fallbackDay ? '<p class="day-notice">Nothing is on the calendar for today. Here is the usual schedule and when each activity happens next.</p>' : ""}
    <div class="day-columns">
      <div>
        <section class="day-section">
          <div class="work-section-head"><h2>${scheduleMode === "today" && !fallbackDay ? "Throughout the day" : "The usual week"}</h2></div>
          ${shown.length ? `<ol class="day-timeline">${shown.map(scheduleEntry).join("")}</ol>` : '<p class="work-empty">Nothing is scheduled.</p>'}
        </section>
        <section class="day-section">
          <div class="work-section-head"><h2>When something comes up</h2></div>
          ${events.length ? `<ol class="day-timeline">${events.map(scheduleEntry).join("")}</ol>` : '<p class="work-empty">Nothing else is set to happen automatically.</p>'}
        </section>
        ${paused.length ? `
          <details class="paused-routines day-paused" ${pausedOpen ? "open" : ""}>
            <summary>Paused for now (${paused.length})</summary>
            <ol class="day-timeline">${paused.map(scheduleEntry).join("")}</ol>
          </details>` : ""}
      </div>
      <div>
        <section class="day-section">
          <div class="work-section-head"><h2>What the builders are doing</h2><span class="day-count">${clouds.length}</span></div>
          ${clouds.length ? `<div class="work-items">${clouds.map((c) => workItem(c)).join("")}</div>` : '<p class="work-empty">No builders have a task right now.</p>'}
        </section>
        <section class="day-section">
          <div class="work-section-head"><h2>Meet the team leads</h2></div>
          <div class="day-team">
            ${(currentFeed.bots || []).map((b) => `
              <button type="button" class="day-team-item" data-work-type="bot" data-work-id="${esc(b.id)}">
                <strong>${esc(PEOPLE[b.id]?.name || plainText(b.name))}</strong>
                <span>${esc(plainWorkTitle(b.working_on, plainText(b.summary)))}</span>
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
  if (window.lbmShell && window.lbmShell.tab !== "floor" && type && id && type !== "handoff") window.lbmShell.navigate("floor");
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

  if (document.body.dataset.page !== "floor") return;
  if (!renderFloorInspector(type, id)) return;
  card.dataset.openType = type;
  card.dataset.openId = id;
  card.classList.add("open");
  if (studio3d) {
    studio3d.focusCharacterFace(type + ":" + id);
    studio3d._syncInspectorSelection();
  }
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
  else if (page === "constellation") renderFactoryFlow(currentFeed);
}

let feedRetryCount = 0;
let feedRetryTimer = null;
let polling = false;


try {
  const cached = sessionStorage.getItem("lbm-feed");
  if (cached && !currentFeed) {
    currentFeed = JSON.parse(cached);
    renderAll();
  }
} catch (e) {}

async function pollFeed() {
  if (document.hidden || polling) return;
  polling = true;
  try {
    let text = window.lbmShell?.takeInitialFeed ? await window.lbmShell.takeInitialFeed() : null;
    if (text === null) text = await fetchFeed(FEED_URL);
    if (text !== lastSig) {
      const next = mergeOwnerFeed(applyOptionalDemoCloudAgents(JSON.parse(text)));
      const signature = feedSignature(next);
      currentFeed = next;
      lastSig = text;
      window.lbmShell?.publishFeed(text);
      try { sessionStorage.setItem("lbm-feed", JSON.stringify(next)); } catch (e) {}
      if (signature !== lastContentSig) {
        renderAll();
        lastContentSig = signature;
      } else {
        renderTopPill(currentFeed);
      }
      lastSig = text;
    } else if (currentFeed) {
      window.lbmShell?.publishFeed(text);
      renderTopPill(currentFeed);
    }
  } catch (err) {
    console.warn("[Studio] feed poll failed:", err);
    if (!document.hidden && feedRetryCount < 4 && !feedRetryTimer) {
      const delay = 800 * (feedRetryCount + 1);
      feedRetryCount++;
      feedRetryTimer = setTimeout(() => {
        feedRetryTimer = null;
        pollFeed();
      }, delay);
    }
    return;
  } finally {
    polling = false;
  }
  feedRetryCount = 0;
}

// The shell can receive the feed first (direct tab visit or Roster retry).
// Keep the Floor on that same snapshot so both stage views always agree.
document.addEventListener("shell:feed", () => {
  const shell = window.lbmShell;
  if (!shell?.publicText || shell.publicText === lastSig) return;
  try {
    const next = mergeOwnerFeed(applyOptionalDemoCloudAgents(shell.publicFeed));
    const signature = feedSignature(next);
    currentFeed = next;
    lastSig = shell.publicText;
    if (signature !== lastContentSig) {
      renderAll();
      lastContentSig = signature;
    }
  } catch (err) {
    console.warn("[Studio] shared feed invalid:", err);
  }
});
if (window.lbmShell?.publicText) document.dispatchEvent(new CustomEvent("shell:feed"));

document.addEventListener("owner:change", () => {
  if (!isFloor || !currentFeed) return;
  currentFeed = mergeOwnerFeed(currentFeed);
  const card = document.getElementById("inspectorCard");
  if (card?.classList.contains("open")) {
    const scroll = card.scrollTop;
    if (renderFloorInspector(card.dataset.openType, card.dataset.openId)) card.scrollTop = scroll;
    else card.classList.remove("open");
  }
  renderSchedule();
});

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
      studio3d.setShellVisible(!window.lbmShell || window.lbmShell.tab === "floor");
      studio3d.banter = createOfficeBanter(studio3d, () => currentFeed);
      if (currentFeed) studio3d.updateFromFeed(currentFeed);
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

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      if (window.lbmShell && window.lbmShell.tab !== "floor") {
        setScheduleOpen(false);
        return;
      }
      setScheduleOpen(false);
      setTrayOpen(false);
      closeFactoryInspector(true);
      document.getElementById("inspectorCard")?.classList.remove("open");
    }
  });

  initSchedule();
  updateLiveClock();
  setInterval(() => {
    if (!document.hidden) updateLiveClock();
  }, 10000);
  renderHandoffDock();
  let pollingStarted = false;
  const beginPolling = () => {
    if (pollingStarted) return;
    pollingStarted = true;
    startPolling(pollFeed, POLL_MS);
  };
  if (!studio3d || (window.lbmShell && window.lbmShell.tab !== "floor")) beginPolling();
  else {
    studio3d.initialRender.then(beginPolling);
    document.addEventListener("shell:change", (ev) => {
      if (ev.detail.tab !== "floor") beginPolling();
    });
  }
}

// Start network-heavy scene and feed loading after the document finishes loading.
// Requests started during the initial load can be canceled by the browser.
if (document.readyState === "complete") setTimeout(init, 0);
else window.addEventListener("load", () => setTimeout(init, 0), { once: true });

window.addEventListener("lbm-feed-synced", (ev) => {
  const feed = ev.detail;
  if (!feed) return;
  currentFeed = feed;
  renderTopPill(feed);
  renderHandoffDock();
});
