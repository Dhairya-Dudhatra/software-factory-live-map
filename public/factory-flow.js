import { escapeHtml as e } from "./factory-inspector.js?v=perf4";
import { plainTask } from "./floor-copy.js?v=39";
import { getStageCounts, isErrorAgent, isReviewAgent, stageOfAgent } from "./stage-counts.js?v=perf3-check1";

// v38: calm pipeline view. Chief of Staff -> Engineering Lead -> Builder -> PR Reviewer.
const STEPS = [
  { key: "plan", num: "1 · Plan", role: "Chief of Staff", person: "David Wallace", avatar: "david-wallace", botId: "2639a317", fallback: "Keeping things on track", does: "Sets priorities and routes work" },
  { key: "dispatch", num: "2 · Dispatch", role: "Engineering Lead", person: "Michael Scott", avatar: "michael-scott", botId: "7f85b4f3", fallback: "Checking progress", does: "Breaks work into tasks and assigns Builders" },
  { key: "build", num: "3 · Build", role: "Builder", person: "Dwight Schrute", avatar: "dwight-schrute", botId: null, fallback: "Standby", does: "Does the work and opens a pull request" },
  { key: "review", num: "4 · Review", role: "PR Reviewer", person: "Creed Bratton", avatar: "creed-bratton", botId: "b108bc00", fallback: "Checking finished work", does: "Checks finished work and sends fixes back" },
  { key: "checking", num: "5 · Independent check", role: "Independent Checker", person: "Dwight Schrute", avatar: "dwight-schrute", botId: null, fallback: "Standby", does: "Independently verifies the pull request before Chief of Staff review" },
];

let initialized = false;
let latest = null;
let selectedId = null;

function tasksOf(feed) {
  return (feed && Array.isArray(feed.cloud_agents) ? feed.cloud_agents : []).map((a, i) => {
    const review = isReviewAgent(a);
    const error = isErrorAgent(a);
    const stage = stageOfAgent(a);
    return {
      id: String(a.id || i),
      title: plainTask(a),
      step: stage === "checking" ? 4 : stage === "review" ? 3 : 2,
      state: error ? "Needs attention" : stage === "checking" ? "Independent check" : review ? "In review" : "Building",
      warn: error,
      updated: a.last_active_pt || "",
      detail: a.working_on && a.working_on.detail ? String(a.working_on.detail) : "",
    };
  });
}

function botNow(feed, step) {
  if (!step.botId) return null;
  const b = feed && feed.bots && feed.bots.find((x) => x.id === step.botId);
  return b && b.doing_now ? b.doing_now : null;
}

function shell() {
  return '<div class="v38-flow">' +
    '<div class="v38-head"><div class="v38-eyebrow">Work flow</div><h1>How work moves</h1>' +
    '<p class="v38-sub">Each task goes from the Chief of Staff to the Engineering Lead, then to a Builder, then to the PR Reviewer and an Independent Checker.</p></div>' +
    '<ol class="v38-pipe" aria-label="Work flow steps">' + STEPS.map((s, i) =>
      '<li class="v38-stage" data-step="' + s.key + '">' +
      '<div class="v38-num">' + s.num + '</div>' +
      '<div class="v38-who"><img class="v38-av" src="./assets/avatars/' + s.avatar + '.' + ({'michael-scott': 'webp', 'david-wallace': 'png', 'creed-bratton': 'png', 'dwight-schrute': 'png'}[s.avatar] || 'png') + '?v=perf4" alt="" width="40" height="40">' +
      '<div><div class="v38-role">' + s.role + '</div><div class="v38-person">' + s.person + '</div></div></div>' +
      '<div class="v38-now" data-now="' + s.key + '"></div>' +
      '<div class="v38-count" data-count="' + s.key + '"></div>' +
      (i < STEPS.length - 1 ? '<span class="v38-arrow" aria-hidden="true"></span>' : '') +
      '</li>').join("") + '</ol>' +
    '<div class="v38-cols"><section class="v38-card"><h2 data-tasks-title>Live tasks</h2><div data-tasks></div></section>' +
    '<section class="v38-card" data-side></section></div></div>';
}

export function renderFactoryFlow(feed) {
  latest = feed || latest;
  const root = document.getElementById("graphRoot");
  if (!root) return;
  if (!initialized || !root.querySelector(".v38-flow")) {
    initialized = true;
    root.innerHTML = shell();
    root.addEventListener("click", (ev) => {
      const t = ev.target.closest("[data-task]");
      if (!t) return;
      selectedId = t.dataset.task;
      renderFactoryFlow(latest);
    });
  }
  const tasks = tasksOf(latest);
  if (selectedId && !tasks.some((t) => t.id === selectedId)) selectedId = null;
  if (!selectedId && tasks.length) selectedId = tasks[0].id;
  const sharedCounts = getStageCounts(latest);
  const counts = STEPS.map((s) => sharedCounts[s.key]);
  const units = ["waiting", "dispatched", "building", "in review", "checking"];
  STEPS.forEach((s, i) => {
    const now = root.querySelector('[data-now="' + s.key + '"]');
    const cnt = root.querySelector('[data-count="' + s.key + '"]');
    let text = botNow(latest, s);
    if (s.key === "build") text = counts[2] ? counts[2] + (counts[2] === 1 ? " Builder working" : " Builders working") : "Standby";
    if (s.key === "checking") text = counts[i] ? counts[i] + (counts[i] === 1 ? " Checker working" : " Checkers working") : "Standby";
    now.textContent = text || s.fallback;
    cnt.textContent = counts[i] + " " + units[i];
    root.querySelector('.v38-stage[data-step="' + s.key + '"]').classList.toggle("has-work", counts[i] > 0);
  });

  const title = root.querySelector("[data-tasks-title]");
  const list = root.querySelector("[data-tasks]");
  title.textContent = tasks.length ? "Live tasks · " + tasks.length : "Live tasks";
  if (!tasks.length) {
    list.innerHTML = '<div class="v38-idle"><div class="v38-idle-ic" aria-hidden="true">✓</div><div><b>No active tasks right now</b>' +
      '<p>When a task starts, it appears here at its current step, and you can select it to see where it is.</p></div></div>';
  } else {
    list.innerHTML = tasks.map((t) =>
      '<button type="button" class="v38-task' + (t.id === selectedId ? " sel" : "") + '" data-task="' + e(t.id) + '" aria-pressed="' + (t.id === selectedId) + '">' +
      '<span class="v38-task-title">' + e(STEPS[t.step].role + " · " + t.title) + '</span>' +
      '<span class="v38-chip' + (t.warn ? " warn" : "") + '">' + e(t.state) + '</span></button>').join("");
  }

  const side = root.querySelector("[data-side]");
  const sel = tasks.find((t) => t.id === selectedId);
  if (!sel) {
    side.innerHTML = '<h2>What each step does</h2>' + STEPS.map((s) =>
      '<div class="v38-kv"><span>' + s.role + '</span><span>' + s.does + '</span></div>').join("");
  } else {
    const cur = STEPS[sel.step];
    side.innerHTML = '<h2>Task detail</h2><div class="v38-detail-title">' + e(sel.title) + '</div>' +
      '<div class="v38-steps" aria-hidden="true">' + STEPS.map((_, i) => '<i class="' + (i <= sel.step ? "on" : "") + '"></i>').join("") + '</div>' +
      '<div class="v38-kv"><span>Status</span><span>' + e(sel.state) + '</span></div>' +
      '<div class="v38-kv"><span>Current step</span><span>' + e(cur.num.replace(/^\d · /, "") + " · " + cur.person + " · " + cur.role) + '</span></div>' +
      '<div class="v38-kv"><span>Assigned by</span><span>Michael Scott · Engineering Lead</span></div>' +
      '<div class="v38-kv"><span>Next</span><span>' + (sel.step === 2 ? "Creed Bratton · PR Reviewer" : sel.step === 4 ? "David Wallace · Chief of Staff" : "Engineering Lead checks the review") + '</span></div>' +
      (sel.updated ? '<div class="v38-kv"><span>Last update</span><span>' + e(sel.updated) + '</span></div>' : "");
  }
}
