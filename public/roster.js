import { isCheckerAgent } from "./stage-counts.js?v=perf3-check1";
import { ownerLinks, mergeOwnerFeed } from "./owner.js?v=41";
import { getCastFor } from "./office-cast.js?v=perf4";
import { fetchFeed, feedSignature, startPolling, updateLiveClock as updateClock } from "./feed.js?v=39";

const shell = window.lbmShell;
const root = document.getElementById("rosterRoot");
const inspector = document.getElementById("rosterInspectorCard");
const feedUrl = window.FEED_URL || "./status.json";
const pollMs = window.POLL_INTERVAL_MS || 60000;
const demoCount = Math.max(0, Math.min(12, parseInt(new URLSearchParams(location.search).get("demo") || "0", 10) || 0));

let feed = null;
let lastText = "";
let lastContentSig = "";
let filter = "all";
let query = "";
let entries = [];
let retries = 0;
let retryTimer = null;
let polling = false;
let returnFocus = null;

function esc(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function clean(value) {
  let text = String(value ?? "");
  text = text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
  text = text.replace(/\bbc-[a-z0-9]+(?:-[a-z0-9]+)*\b/gi, "");
  text = text.replace(/https?:\/\/\S+/gi, "");
  // Keep private organization names out of the public roster.
  const blocked = new RegExp(["stack" + "gen", "appcd" + "-dev", "infra" + "ops"].join("|"), "gi");
  text = text.replace(blocked, "internal");
  text = text.replace(/\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+\d{1,2}:\d{2}\s*(?:AM|PM)?(?:\s*P[SD]?T)?/gi, "");
  text = text.replace(/\b\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:?\d{2})?/g, "");
  text = text.replace(/\b\d{1,2}:\d{2}\s*(?:AM|PM)(?:\s*P[SD]?T)?/gi, "");
  return text.replace(/\s+/g, " ").trim();
}

function statusOf(item, type) {
  const s = String(item.status || "").toLowerCase();
  if (s === "error" || s === "failed") return { key: "error", label: "Needs attention" };
  if (s === "pr_open") return { key: "pr", label: "PR Open" };
  if (s === "running") return { key: "running", label: "Running" };
  if (type === "bot" && (s === "idle" || s === "paused" || s === "offline")) return { key: "idle", label: s[0].toUpperCase() + s.slice(1) };
  return { key: "active", label: "Active" };
}
function badge(status) {
  return '<span class="rs-status rs-' + status.key + '"><i aria-hidden="true"></i>' + esc(status.label) + '</span>';
}
function isPr(e) {
  return e.type === "cloud" && (e.item.status === "pr_open" || e.item.pr_status === "open");
}
function matchesFilter(e, f = filter) {
  if (f === "core") return e.type === "bot";
  if (f === "running") return e.item.status === "running";
  if (f === "pr") return isPr(e);
  return true;
}

function buildEntries(data) {
  const bots = data.bots || [];
  const clouds = data.cloud_agents || [];
  const order = ["2639a317", "7f85b4f3", "b108bc00"];
  const sortedBots = [...bots].sort((a, b) => {
    const ai = order.indexOf(a.id), bi = order.indexOf(b.id);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
  const priority = { error: 0, failed: 0, running: 1, pr_open: 2 };
  const sortedClouds = [...clouds].sort((a, b) => (priority[a.status] ?? 3) - (priority[b.status] ?? 3));

  const core = sortedBots.map((b) => {
    const cast = getCastFor("bot", b.id);
    const title = clean(b.working_on?.title || b.summary || b.doing_now || "No current work");
    const detail = clean(b.working_on?.detail || b.summary || "");
    const name = clean(b.name);
    const role = clean(b.role);
    const related = (b.working_on?.agents || []).filter((a) => clouds.some((c) => c.id === a.id));
    return {
      key: "bot:" + b.id, type: "bot", id: b.id, item: b, cast,
      name, subtitle: clean(cast.character) + (role ? " · " + role : ""),
      title, detail: detail === title ? "" : detail,
      status: statusOf(b, "bot"),
      activity: clean(b.doing_now || "Active"),
      related,
      search: [name, role, cast.character, cast.officeTitle, title, detail].map(clean).join(" ").toLowerCase(),
    };
  });
  const cloud = sortedClouds.map((c) => {
    const cast = getCastFor("cloud", c.id);
    const owner = bots.find((b) => b.id === c.owner_bot);
    const title = clean(c.working_on?.title || c.title || "Cloud agent task");
    const detail = clean(c.working_on?.detail || "");
    const checking = isCheckerAgent(c);
    const status = checking ? { key: "running", label: "Independent check" } : statusOf(c, "cloud");
    return {
      key: "cloud:" + c.id, type: "cloud", id: c.id, item: c, cast,
      name: clean(cast.character),
      subtitle: (checking ? "Independent Checker" : "Cloud Agent") + (owner ? " · " + clean(owner.name) : ""),
      title, detail: checking ? "Independently verifying the requested changes." : (detail === title ? "" : detail),
      status, activity: checking ? "Independent check" : clean(c.doing_now || status.label),
      related: [],
      search: [cast.character, "Cloud Agent", owner?.name, title, clean(c.title), detail].map(clean).join(" ").toLowerCase(),
    };
  });
  return [...core, ...cloud];
}

function cardHtml(e) {
  const footer = e.type === "cloud"
    ? '<span class="rs-activity">' + esc(e.activity !== e.status.label ? e.activity : (e.item.pr_status === "open" ? "Awaiting review" : "Cloud Agent")) + '</span><button type="button" class="rs-details" aria-label="View details for ' + esc(e.name) + '">View details <span aria-hidden="true">→</span></button>'
    : '<span class="rs-activity">' + esc(e.activity) + (e.related.length ? '<span class="rs-activity-sep">·</span>' + e.related.length + (e.related.length === 1 ? ' linked agent' : ' linked agents') : '') + '</span><button type="button" class="rs-details" aria-label="View details for ' + esc(e.name) + '">View details <span aria-hidden="true">→</span></button>';
  return '<div class="rs-card-head">' +
    '<img class="rs-avatar" src="' + esc(e.cast.avatar) + '" alt="' + esc(e.cast.character) + '" width="52" height="52" decoding="async" style="--ring:' + esc(e.cast.accent) + '">' +
    '<div class="rs-identity"><div class="rs-name-row"><h3 title="' + esc(e.name) + '">' + esc(e.name) + '</h3>' + badge(e.status) + '</div>' +
    '<div class="rs-subtitle" title="' + esc(e.subtitle) + '">' + esc(e.subtitle) + '</div></div></div>' +
    '<div class="rs-work"><div class="rs-label">Current work</div>' +
    '<button type="button" class="rs-title" title="' + esc(e.title) + '">' + esc(e.title) + '</button>' +
    '</div>' +
    ownerLinks(e.item) +
    '<div class="rs-footer">' + footer + '</div>';
}

function reconcile(grid, list) {
  const existing = new Map([...grid.children].map((el) => [el.dataset.key, el]));
  const active = document.activeElement;
  list.forEach((e, index) => {
    let card = existing.get(e.key);
    const html = cardHtml(e);
    if (!card) {
      card = document.createElement("article");
      card.className = "roster-card rs-card";
      card.dataset.key = e.key;
      card.dataset.pickType = e.type;
      card.dataset.pickId = e.id;
      card.style.setProperty("--ring", e.cast.accent);
    }
    if (card._html !== html) {
      const focused = card.contains(active);
      const focusClass = focused ? active.className : "";
      const focusHref = focused ? active.getAttribute("href") : null;
      card.innerHTML = html;
      card._html = html;
      if (focused) {
        const candidates = [...card.querySelectorAll("a,button")];
        const target = candidates.find((el) => el.className === focusClass && el.getAttribute("href") === focusHref) || candidates[0];
        target?.focus({ preventScroll: true });
      }
    }
    if (grid.children[index] !== card) grid.insertBefore(card, grid.children[index] || null);
    existing.delete(e.key);
  });
  for (const card of existing.values()) card.remove();
}

function applyFilters() {
  if (!feed) return;
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const visible = new Set(entries.filter((e) => matchesFilter(e) && terms.every((t) => e.search.includes(t))).map((e) => e.key));
  for (const type of ["bot", "cloud"]) {
    const section = root.querySelector('[data-roster-section="' + type + '"]');
    const total = entries.filter((e) => e.type === type).length;
    const count = entries.filter((e) => e.type === type && visible.has(e.key)).length;
    for (const card of section.querySelectorAll(".rs-card")) card.hidden = !visible.has(card.dataset.key);
    section.querySelector(".rs-count").textContent = count === total ? String(total) : count + " / " + total;
    const filtered = filter !== "all" || terms.length > 0;
    section.hidden = filtered && count === 0;
    const empty = section.querySelector(".rs-section-empty");
    empty.hidden = total !== 0;
    section.querySelector(".rs-grid").hidden = total === 0;
  }
  for (const button of root.querySelectorAll("[data-roster-filter]")) {
    const f = button.dataset.rosterFilter;
    button.setAttribute("aria-pressed", String(f === filter));
    button.querySelector(".rs-filter-count").textContent = String(entries.filter((e) => matchesFilter(e, f)).length);
  }
  document.getElementById("rosterEmpty").hidden = visible.size !== 0 || entries.length === 0;
  document.getElementById("rosterClear").hidden = !query;
  document.getElementById("rosterResult").textContent = visible.size + " of " + entries.length + " shown";
}

function renderInspector() {
  if (!inspector?.classList.contains("open") || !feed) return;
  const e = entries.find((x) => x.type === inspector.dataset.openType && x.id === inspector.dataset.openId);
  if (!e) {
    closeInspector();
    return;
  }
  document.getElementById("rosterInspTitle").textContent = e.name;
  document.getElementById("rosterInspSub").textContent = e.subtitle;
  const related = e.related.map((a) => entries.find((x) => x.type === "cloud" && x.id === a.id)).filter(Boolean);
  const html = '<div class="rs-inspector-top"><img src="' + esc(e.cast.avatar) + '" alt="" width="52" height="52" style="--ring:' + esc(e.cast.accent) + '">' + badge(e.status) + '</div>' +
    '<div class="rs-label">Current work</div><h3 class="rs-inspector-title">' + esc(e.title) + '</h3>' +
    (e.detail ? '<p class="rs-inspector-detail">' + esc(e.detail) + '</p>' : '') + ownerLinks(e.item) +
    (related.length ? '<div class="rs-related"><div class="rs-label">Linked cloud agents</div>' + related.map((r) =>
      '<div class="rs-related-item"><button type="button" class="rs-related-title" data-rs-open="' + esc(r.key) + '">' + esc(r.title) + '</button><div class="rs-related-bottom">' + badge(r.status) + '</div>' + ownerLinks(r.item) + '</div></div>'
    ).join("") + '</div>' : '');
  const body = document.getElementById("rosterInspBody");
  if (body._html !== html) {
    body.innerHTML = html;
    body._html = html;
  }
}

function openInspector(e, trigger) {
  if (!e) return;
  if (!inspector.classList.contains("open")) returnFocus = trigger || document.activeElement;
  inspector.dataset.openType = e.type;
  inspector.dataset.openId = e.id;
  inspector.classList.add("open");
  renderInspector();
  inspector.scrollTop = 0;
  document.getElementById("rosterInspClose").focus({ preventScroll: true });
}
function closeInspector() {
  if (!inspector.classList.contains("open")) return;
  inspector.classList.remove("open");
  if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  returnFocus = null;
}

function renderTop() {
  if (!feed || shell) return;
  const stale = Date.now() - feed.generated_at_ms > 45 * 60 * 1000;
  const live = document.getElementById("livePill");
  live.classList.toggle("stale", stale && !demoCount);
  const label = demoCount ? "DEMO" : stale ? "STALE" : "LIVE";
  if (live.textContent !== label) live.innerHTML = '<span class="live-dot"></span>' + label;
  document.getElementById("countPill").textContent = (feed.bots || []).length + " Core · " + (feed.cloud_agents || []).length + " Cloud";
  updateClock();
}

function addDemo(data) {
  if (!demoCount) return data;
  const titles = ["Builder · Auth Flow", "Builder · UI Polish", "Builder · API Schema", "Builder · E2E Checks", "Builder · Vault Sync", "Builder · Catalog Sync", "Builder · Metrics", "Builder · Docs", "Builder · Worker", "Builder · CLI", "Builder · Infra", "Builder · Eval Suite"];
  return { ...data, cloud_agents: Array.from({ length: demoCount }, (_, i) => ({
    id: "demo-" + (i + 1), title: titles[i], status: "running", doing_now: "Writing code", owner_bot: "7f85b4f3",
  })) };
}

async function poll() {
  if (polling || document.hidden) return;
  polling = true;
  try {
    const text = await fetchFeed(feedUrl);
    if (shell) shell.publishFeed(text);
    if (text !== lastText || !feed) {
      const next = mergeOwnerFeed(addDemo(JSON.parse(text)));
      if (!Array.isArray(next.bots) || !Array.isArray(next.cloud_agents)) throw new Error("Invalid roster feed");
      const signature = feedSignature(next);
      feed = next;
      if (signature !== lastContentSig) {
        entries = buildEntries(feed);
        reconcile(document.getElementById("rosterCore"), entries.filter((e) => e.type === "bot"));
        reconcile(document.getElementById("rosterCloud"), entries.filter((e) => e.type === "cloud"));
        applyFilters();
        renderInspector();
        lastContentSig = signature;
      }
      lastText = text;
    }
    document.getElementById("rosterLoading").hidden = true;
    document.getElementById("rosterError").hidden = true;
    root.setAttribute("aria-busy", "false");
    renderTop();
    retries = 0;
  } catch (err) {
    console.warn("[Roster] feed poll failed:", err);
    if (!feed) {
      document.getElementById("rosterLoading").hidden = true;
      document.getElementById("rosterError").hidden = false;
      root.setAttribute("aria-busy", "false");
    }
    if (!document.hidden && retries < 4 && !retryTimer) {
      const delay = 800 * (retries + 1);
      retries++;
      retryTimer = setTimeout(() => { retryTimer = null; poll(); }, delay);
    }
  } finally {
    polling = false;
  }
}

function acceptSharedFeed(text) {
  if (!text || (text === lastText && feed)) return;
  try {
    const next = mergeOwnerFeed(addDemo(JSON.parse(text)));
    if (!Array.isArray(next.bots) || !Array.isArray(next.cloud_agents)) return;
    const signature = feedSignature(next);
    feed = next;
    if (signature !== lastContentSig) {
      entries = buildEntries(feed);
      reconcile(document.getElementById("rosterCore"), entries.filter((e) => e.type === "bot"));
      reconcile(document.getElementById("rosterCloud"), entries.filter((e) => e.type === "cloud"));
      applyFilters();
      renderInspector();
      lastContentSig = signature;
    }
    lastText = text;
    document.getElementById("rosterLoading").hidden = true;
    document.getElementById("rosterError").hidden = true;
    root.setAttribute("aria-busy", "false");
  } catch (err) {
    console.warn("[Roster] shared feed invalid:", err);
  }
}

document.addEventListener("owner:change", () => {
  if (!feed) return;
  feed = mergeOwnerFeed(feed);
  entries = buildEntries(feed);
  reconcile(document.getElementById("rosterCore"), entries.filter((e) => e.type === "bot"));
  reconcile(document.getElementById("rosterCloud"), entries.filter((e) => e.type === "cloud"));
  applyFilters();
  renderInspector();
});

function initRoster() {
  const search = document.getElementById("rosterSearch");
  search.addEventListener("input", () => { query = search.value; applyFilters(); });
  const resetSearch = () => { search.value = ""; query = ""; applyFilters(); search.focus(); };
  document.getElementById("rosterClear").addEventListener("click", resetSearch);
  document.getElementById("rosterRetry").addEventListener("click", () => poll());

  root.addEventListener("click", (ev) => {
    const f = ev.target.closest("[data-roster-filter]");
    if (f) { filter = f.dataset.rosterFilter; applyFilters(); return; }
    if (ev.target.closest("[data-roster-reset]")) {
      filter = "all"; query = ""; search.value = ""; applyFilters(); search.focus(); return;
    }
    if (ev.target.closest("a")) return;
    const card = ev.target.closest(".rs-card");
    if (card) openInspector(entries.find((e) => e.key === card.dataset.key), ev.target.closest("button") || card.querySelector(".rs-title"));
  });
  document.getElementById("rosterInspClose").addEventListener("click", closeInspector);
  inspector.addEventListener("click", (ev) => {
    const target = ev.target.closest("[data-rs-open]");
    if (target) openInspector(entries.find((e) => e.key === target.dataset.rsOpen), target);
  });
  document.addEventListener("keydown", (ev) => {
    if (shell && shell.tab !== "roster") return;
    if (ev.key === "Escape") {
      if (inspector.classList.contains("open")) closeInspector();
      else if (document.activeElement === search && search.value) resetSearch();
      return;
    }
    if (ev.key === "/" && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !ev.target.closest("input,textarea,select,[contenteditable='true']")) {
      ev.preventDefault();
      search.focus();
    }
  });
  updateClock();
  if (shell) {
    acceptSharedFeed(shell.publicText);
    document.addEventListener("shell:feed", () => acceptSharedFeed(shell.publicText));
    if (!feed) shell.ensureFeed().then((data) => {
      if (data) acceptSharedFeed(shell.publicText);
      else poll();
    });
    // Fallback refresh if the 3D application has not initialized.
    setInterval(() => {
      if (!document.hidden && shell.tab === "roster" && !window.__studio3d) poll();
    }, pollMs);
    return;
  }
  startPolling(poll, pollMs);
  setInterval(() => {
    if (!document.hidden) { updateClock(); renderTop(); }
  }, 10000);
}

if (shell && document.readyState !== "loading") initRoster();
else if (shell) document.addEventListener("DOMContentLoaded", initRoster, { once: true });
else if (document.readyState === "complete") setTimeout(initRoster, 0);
else window.addEventListener("load", () => setTimeout(initRoster, 0), { once: true });
