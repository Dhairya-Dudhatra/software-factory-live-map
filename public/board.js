import { isOwner, fetchOwnerBoard, openOwnerDialog } from "./owner.js?v=40";

const root = document.getElementById("boardRoot");
const timePill = document.getElementById("timePill");
const ownerModePill = document.getElementById("ownerModePill");

const LOCK_SVG = '<svg class="kb-lock" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

const COLUMNS = [
  { key: "queued", num: 1, title: "Queued", sub: "Not started yet", cls: "kb-col-queued", stages: new Set(["queued"]) },
  { key: "building", num: 2, title: "Building", sub: "Active work or rework", cls: "kb-col-building", stages: new Set(["building", "fixing"]) },
  { key: "review", num: 3, title: "Review", sub: "PR Reviewer and Chief of Staff", cls: "kb-col-review", stages: new Set(["in_review", "cos_check"]) },
  { key: "merge", num: 4, title: "Awaiting merge", sub: "Ready for your review", cls: "kb-col-merge", stages: new Set(["awaiting_merge"]) },
  { key: "merged", num: 5, title: "Merged & deploying", sub: "Waiting to go live", cls: "kb-col-merged", stages: new Set(["merged"]) },
  { key: "verify", num: 6, title: "Verifying / follow-up", sub: "Checking the live result", cls: "kb-col-verify", stages: new Set(["deployed", "needs_follow_up"]) },
];

const STAGE_META = {
  queued: { label: "Queued", tone: "neutral" },
  building: { label: "Building", tone: "teal" },
  fixing: { label: "Fixing", tone: "red" },
  in_review: { label: "PR Review", tone: "teal" },
  cos_check: { label: "Chief of Staff", tone: "teal" },
  awaiting_merge: { label: "Awaiting merge", tone: "amber" },
  merged: { label: "Merged", tone: "teal" },
  deployed: { label: "Deployed", tone: "teal" },
  needs_follow_up: { label: "Needs follow-up", tone: "red" },
};

const OWNER_META = {
  builder: { name: "Dwight", role: "Builder", avatar: "./assets/avatars/dwight-schrute.png" },
  pr_reviewer: { name: "Creed", role: "PR Reviewer", avatar: "./assets/avatars/creed-bratton.png" },
  chief_of_staff: { name: "David", role: "Chief of Staff", avatar: "./assets/avatars/david-wallace.png" },
  engineering_lead: { name: "Michael", role: "Engineering Lead", avatar: "./assets/avatars/michael-scott.png" },
  dhairya: { name: "You", role: "your merge", avatar: null },
};

function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function validUrl(value, kind) {
  if (typeof value !== "string") return null;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.port || u.search || u.hash) return null;
    if (kind === "ticket" && u.hostname === "linear.app" && /^\/[A-Za-z0-9_-]+\/issue\/[A-Z]+-[0-9]+(?:\/[A-Za-z0-9_-]+)?$/.test(u.pathname)) return u.href;
    if (kind === "agent" && u.hostname === "cursor.com" && /^\/agents\/bc-[a-f0-9-]{6,40}$/.test(u.pathname)) return u.href;
    if (kind === "pr" && u.hostname === "github.com" && /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/[0-9]+$/.test(u.pathname)) return u.href;
  } catch {}
  return null;
}

function formatPt(iso, includeDate = true) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const opts = includeDate
    ? { timeZone: "America/Los_Angeles", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }
    : { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit", timeZoneName: "short" };
  return new Intl.DateTimeFormat("en-US", opts).format(d);
}

function updateClock() {
  if (!timePill) return;
  timePill.textContent = formatPt(new Date().toISOString(), false) || "PT";
}

function renderLocked() {
  if (ownerModePill) ownerModePill.textContent = "Locked";
  root.setAttribute("aria-busy", "false");
  root.innerHTML =
    '<section class="board-locked" aria-labelledby="lockedTitle">' +
      '<div class="board-locked-icon">' +
        '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>' +
      '</div>' +
      '<h1 id="lockedTitle">Owner Mode required</h1>' +
      '<p>The ticket board is private. Unlock Owner Mode with your passcode to view active tickets, agent links, and PRs.</p>' +
      '<button type="button" id="boardUnlockBtn" class="board-unlock-btn">' + LOCK_SVG + ' Unlock Owner Mode</button>' +
    '</section>';
  const btn = document.getElementById("boardUnlockBtn");
  if (btn) btn.addEventListener("click", () => openOwnerDialog());
}

function renderVerificationChips(ticket) {
  const stage = ticket.stage;
  const v = ticket.verification;
  const showPostMerge = stage === "merged" || stage === "deployed" || stage === "needs_follow_up" || Boolean(v);
  if (!showPostMerge) return "";

  const chips = [];
  const isLive = stage === "deployed" ||
    (v && v.step === "deployed" && v.result === "live") ||
    (v && (v.step === "metric_check" || v.step === "follow_up"));
  chips.push(isLive
    ? '<span class="kb-chip teal">Deployed live</span>'
    : '<span class="kb-chip neutral">Deployment pending</span>');

  if (v && v.step === "metric_check" && v.result === "pass") {
    chips.push('<span class="kb-chip teal">Metric check: pass</span>');
  } else if (stage === "needs_follow_up" || (v && v.step === "metric_check" && v.result === "fail") || (v && v.step === "follow_up")) {
    chips.push('<span class="kb-chip red">Metric check: fail</span>');
  } else {
    chips.push('<span class="kb-chip neutral">Metric check: pending</span>');
  }

  if (v && v.step === "follow_up" && v.result) {
    chips.push('<span class="kb-chip red">Follow-up: ' + esc(v.result) + '</span>');
  }

  return '<div class="kb-verify">' + chips.join("") + "</div>";
}

function renderTile(ticket) {
  const stageInfo = STAGE_META[ticket.stage] || { label: String(ticket.stage || "Open"), tone: "neutral" };
  const owner = OWNER_META[ticket.owner_role] || OWNER_META.engineering_lead;
  const ticketUrl = validUrl(ticket.ticket_url, "ticket");
  const agentUrl = Array.isArray(ticket.agent_urls) && ticket.agent_urls.length
    ? validUrl(ticket.agent_urls[0], "agent")
    : null;
  const prUrl = validUrl(ticket.pr_url, "pr");
  const prLabel = ticket.pr ? "PR #" + esc(ticket.pr) : "Open PR";

  const avatarHtml = owner.avatar
    ? '<img class="kb-av" src="' + esc(owner.avatar) + '" alt="' + esc(owner.name) + '" loading="lazy">'
    : '<span class="kb-av kb-me" aria-hidden="true">D</span>';

  const idHtml = ticketUrl
    ? '<a class="kb-id kb-id-link" href="' + esc(ticketUrl) + '" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">' + esc(ticket.ticket) + '<span class="kb-id-arrow" aria-hidden="true">↗</span></a>'
    : '<span class="kb-id">' + esc(ticket.ticket) + '</span>';

  let agentHtml = '<span class="kb-action muted">Agent link pending</span>';
  if (agentUrl) {
    const isRunning = ticket.agent_status === "running";
    const statusText = isRunning ? "Agent running" : "Agent finished";
    const dotCls = isRunning ? "is-running" : "is-finished";
    agentHtml = '<a class="kb-action" href="' + esc(agentUrl) + '" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" title="' + statusText + '" aria-label="Open agent (' + statusText + ')">' +
      '<span class="kb-agent-dot ' + dotCls + '" aria-hidden="true"></span>' +
      '<span>Open agent' + (isRunning ? " · Live" : "") + '</span>' +
      '<span aria-hidden="true">↗</span></a>';
  }

  const prHtml = prUrl
    ? '<a class="kb-action" href="' + esc(prUrl) + '" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">' + prLabel + '<span aria-hidden="true">↗</span></a>'
    : '<span class="kb-action muted">No PR yet</span>';

  const updatedPt = formatPt(ticket.updated || ticket.merged_at);
  const timeText = updatedPt ? "Updated " + updatedPt : "Update time not recorded";

  return '<article class="kb-tile" data-ticket="' + esc(ticket.ticket) + '">' +
    '<div class="kb-tilehead">' + idHtml + '<span class="kb-chip ' + stageInfo.tone + '">' + esc(stageInfo.label) + '</span></div>' +
    '<h3>' + esc(ticket.title) + '</h3>' +
    '<div class="kb-owner">' + avatarHtml + '<span><b>' + esc(owner.name) + '</b><span class="kb-dot">·</span>' + esc(owner.role) + '</span></div>' +
    '<div class="kb-actions">' + agentHtml + prHtml + '</div>' +
    renderVerificationChips(ticket) +
    '<div class="kb-time">' + esc(timeText) + '</div>' +
  '</article>';
}

function renderBoard(board, errorMsg) {
  if (ownerModePill) ownerModePill.textContent = "Owner Mode";
  root.setAttribute("aria-busy", "false");

  const tickets = Array.isArray(board?.tickets)
    ? board.tickets.filter((t) => t && t.on_board !== false && t.stage !== "verified" && t.stage !== "closed")
    : [];

  const buckets = COLUMNS.map((col) => ({
    ...col,
    items: tickets.filter((t) => col.stages.has(t.stage)),
  }));

  const gridTemplate = buckets.map((b) => {
    if (b.items.length === 0) return "76px";
    if (b.items.length >= 5) return "2fr";
    return "1fr";
  }).join(" ");

  const updatedStr = formatPt(board?.generated_at);
  const snapLine = tickets.length + " open ticket" + (tickets.length === 1 ? "" : "s") +
    (updatedStr ? " · Updated " + updatedStr : "");

  const colsHtml = buckets.map((b) => {
    const collapsed = b.items.length === 0;
    const wide = b.items.length >= 5;
    const cls = ["kb-col", b.cls, collapsed ? "kb-collapsed" : "", wide ? "kb-wide" : ""].filter(Boolean).join(" ");
    return '<section class="' + cls + '" data-column="' + b.key + '">' +
      '<div class="kb-colhead">' +
        '<div class="kb-coltitle">' +
          '<h2><span class="kb-num">' + b.num + '</span><span class="kb-cname">' + esc(b.title) + '</span></h2>' +
          '<span class="kb-count">' + b.items.length + '</span>' +
        '</div>' +
        '<p>' + esc(b.sub) + '</p>' +
      '</div>' +
      '<div class="kb-stack">' + b.items.map(renderTile).join("") + '</div>' +
    '</section>';
  }).join("");

  const bannerHtml = errorMsg ? '<div class="kb-banner" role="alert">' + esc(errorMsg) + '</div>' : "";

  root.innerHTML =
    '<div class="kb-intro">' +
      '<div>' +
        '<div class="kb-eyebrow">Ticket board</div>' +
        '<h1>Work in progress</h1>' +
        '<p class="kb-sub">Tickets stay here until their changes are merged and verified live. Empty stages are collapsed.</p>' +
      '</div>' +
      '<div class="kb-intro-right">' +
        '<span class="kb-private">' + LOCK_SVG + ' Only visible to you in Owner Mode</span>' +
        '<span class="kb-snap">' + esc(snapLine) + '</span>' +
      '</div>' +
    '</div>' +
    bannerHtml +
    '<div class="kb-board" style="grid-template-columns:' + gridTemplate + '">' + colsHtml + '</div>' +
    '<footer class="kb-footer">' +
      '<div><b>After merge</b><p>Merged tickets show deployment and live metric checks.</p></div>' +
      '<div class="kb-legend">' +
        '<span class="kb-chip neutral">Deployment pending</span>' +
        '<span class="kb-chip teal">Deployed live</span>' +
        '<span class="kb-chip neutral">Metric check: pending</span>' +
        '<span class="kb-chip teal">Metric check: pass</span>' +
        '<span class="kb-chip red">Metric check: fail</span>' +
      '</div>' +
      '<div class="kb-done"><b>Done</b><p>Verified and closed tickets leave the board automatically.</p></div>' +
    '</footer>';
}

let pollTimer = null;

async function syncBoard() {
  if (!isOwner()) {
    renderLocked();
    return;
  }
  const result = await fetchOwnerBoard();
  if (!result.authenticated) {
    renderLocked();
    return;
  }
  renderBoard(result.board, result.error || (!result.board ? "No board snapshot published yet." : ""));
}

document.addEventListener("owner:change", () => {
  syncBoard();
});

updateClock();
setInterval(updateClock, 30000);
renderLocked();
syncBoard();
pollTimer = setInterval(() => {
  if (isOwner()) syncBoard();
}, 60000);
