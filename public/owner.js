const button = document.getElementById("ownerButton");
let ownerFeed = null;
let unlocked = false;
let epoch = 0;
let dialog, popover, form, input, errorEl, submit;
let channel = null;

function esc(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function validLink(value, kind) {
  if (typeof value !== "string") return null;
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.port || u.search || u.hash) return null;
    if (kind === "agent" && u.hostname === "cursor.com" && /^\/agents\/bc-[a-f0-9-]{6,40}$/.test(u.pathname)) return u.href;
    if (kind === "pr" && u.hostname === "github.com" && /^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/[0-9]+$/.test(u.pathname)) return u.href;
    if (kind === "ticket" && u.hostname === "linear.app" && /^\/[A-Za-z0-9_-]+\/issue\/[A-Z]+-[0-9]+(?:\/[A-Za-z0-9_-]+)?$/.test(u.pathname)) return u.href;
  } catch {}
  return null;
}

export function isOwner() {
  return unlocked;
}

export function openOwnerDialog() {
  if (unlocked) return;
  if (dialog && !dialog.open) {
    if (errorEl) errorEl.hidden = true;
    dialog.showModal();
    if (input) input.focus();
    renderButton();
  } else if (button) {
    button.click();
  }
}

export function mergeOwnerFeed(feed) {
  if (!feed) return feed;
  const result = { ...feed };
  for (const key of ["bots", "cloud_agents"]) {
    const links = new Map((unlocked && Array.isArray(ownerFeed?.[key]) ? ownerFeed[key] : []).map((x) => [x.id, x]));
    result[key] = (feed[key] || []).map((item) => {
      const link = links.get(item.id);
      if (!link && item.agent_url == null && item.pr_url == null) return item;
      return {
        ...item,
        agent_url: link ? validLink(link.agent_url, "agent") : null,
        pr_url: link ? validLink(link.pr_url, "pr") : null,
      };
    });
  }
  return result;
}

export function ownerLinks(item) {
  if (!unlocked || !item) return "";
  const agent = validLink(item.agent_url, "agent");
  const pr = validLink(item.pr_url, "pr");
  if (!agent && !pr) return "";
  const link = (url, label) => '<a class="owner-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">' + label + ' <span aria-hidden="true">↗</span></a>';
  return '<div class="owner-links">' + (agent ? link(agent, "Open Agent") : "") + (pr ? link(pr, "Open PR") : "") + "</div>";
}

function syncBoardNav() {
  const nav = document.querySelector('nav.nav-pill[aria-label="Views"]');
  if (!nav) return;
  const existing = nav.querySelector('[data-owner-nav="board"]');
  if (!unlocked) {
    if (existing) existing.remove();
    return;
  }
  if (!existing) {
    const a = document.createElement("a");
    a.className = "nav-link nav-link-board";
    a.href = "./board.html";
    a.dataset.ownerNav = "board";
    a.innerHTML = 'Board<svg class="nav-lock-icon" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
    if (document.body?.dataset?.page === "board") {
      a.classList.add("active");
      a.setAttribute("aria-current", "page");
    }
    nav.appendChild(a);
  }
}

function renderButton() {
  if (!button) return;
  button.innerHTML = '<svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="4" y="9" width="12" height="8" rx="2"/>' +
    (unlocked ? '<path d="M7 9V6a3 3 0 0 1 5.8-1"/>' : '<path d="M7 9V6a3 3 0 0 1 6 0v3"/>') +
    '</svg><span>Owner</span>';
  button.setAttribute("aria-label", unlocked ? "Owner mode unlocked" : "Unlock owner mode");
  button.setAttribute("aria-expanded", String(Boolean(popover && !popover.hidden) || Boolean(dialog?.open)));
  button.classList.toggle("is-unlocked", unlocked);
}

function setState(data) {
  const nextUnlocked = Boolean(data?.authenticated);
  const nextFeed = nextUnlocked ? (data.feed || null) : null;
  const changed = unlocked !== nextUnlocked || JSON.stringify(ownerFeed) !== JSON.stringify(nextFeed);
  unlocked = nextUnlocked;
  ownerFeed = nextFeed;
  if (!unlocked && popover) popover.hidden = true;
  renderButton();
  syncBoardNav();
  if (changed) document.dispatchEvent(new CustomEvent("owner:change"));
}

export async function refreshOwner() {
  const current = epoch;
  try {
    const res = await fetch("/api/owner", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) throw new Error("Owner request failed");
    let data = await res.json();
    if (data.authenticated && data.fallback?.url) {
      try {
        const blob = await fetch(data.fallback.url, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
        if (blob.ok) {
          const envelope = await blob.json();
          if (current !== epoch) return null;
          const decrypted = await post({ action: "fallback", envelope });
          if (decrypted.res.ok) data = decrypted.data;
        }
      } catch {}
    }
    if (current === epoch) setState(data);
    return data;
  } catch {
    return null;
  }
}

export async function fetchOwnerBoard() {
  const current = epoch;
  try {
    const res = await fetch("/api/owner?board=1", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) throw new Error("Board request failed");
    let data = await res.json();
    if (data.authenticated && data.boardFallback?.url) {
      const blob = await fetch(data.boardFallback.url, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!blob.ok) throw new Error("Board blob request failed");
      const envelope = await blob.json();
      if (current !== epoch) return { authenticated: unlocked, board: null };
      const decrypted = await post({ action: "board_fallback", envelope });
      if (!decrypted.res.ok) throw new Error("Board decrypt failed");
      data = decrypted.data;
    }
    if (current === epoch && Boolean(data.authenticated) !== unlocked) {
      setState({ authenticated: Boolean(data.authenticated), feed: unlocked ? ownerFeed : null });
    }
    return { authenticated: Boolean(data.authenticated), board: data.authenticated ? (data.board || null) : null };
  } catch {
    return { authenticated: unlocked, board: null, error: "Could not load ticket board right now." };
  }
}

async function post(body) {
  const res = await fetch("/api/owner", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let data = {};
  try { data = await res.json(); } catch {}
  return { res, data };
}

function closePopover() {
  if (popover) popover.hidden = true;
  renderButton();
}

function initOwner() {
  if (!button) return;
  dialog = document.createElement("dialog");
  dialog.className = "owner-dialog";
  dialog.id = "ownerDialog";
  dialog.setAttribute("aria-labelledby", "ownerDialogTitle");
  dialog.innerHTML = '<form class="owner-form" method="dialog">' +
    '<div class="owner-dialog-head"><h2 id="ownerDialogTitle">Owner mode</h2><button type="button" class="owner-close" aria-label="Close">×</button></div>' +
    '<p>Enter your passcode to unlock your private ticket board, agent links, and PR links in this browser.</p>' +
    '<label for="ownerPasscode">Passcode</label>' +
    '<input id="ownerPasscode" name="passcode" type="password" autocomplete="current-password" required maxlength="1024" aria-describedby="ownerError">' +
    '<div id="ownerError" class="owner-error" role="alert" hidden></div>' +
    '<div class="owner-dialog-actions"><button type="button" class="owner-secondary owner-cancel">Cancel</button><button type="submit" class="owner-primary">Unlock</button></div></form>';
  document.body.appendChild(dialog);

  popover = document.createElement("div");
  popover.id = "ownerPopover";
  popover.className = "owner-popover";
  popover.hidden = true;
  popover.innerHTML = '<p>Owner mode is on in this browser.</p><button type="button" id="ownerLock" class="owner-secondary">Lock owner mode</button><div class="owner-error" role="alert" hidden></div>';
  document.body.appendChild(popover);

  form = dialog.querySelector("form");
  input = dialog.querySelector("input");
  errorEl = dialog.querySelector("#ownerError");
  submit = dialog.querySelector('[type="submit"]');

  const closeDialog = () => {
    dialog.close();
    input.value = "";
    errorEl.hidden = true;
    input.removeAttribute("aria-invalid");
    renderButton();
    button.focus({ preventScroll: true });
  };
  dialog.querySelector(".owner-close").addEventListener("click", closeDialog);
  dialog.querySelector(".owner-cancel").addEventListener("click", closeDialog);
  dialog.addEventListener("click", (ev) => {
    if (ev.target === dialog) {
      const rect = dialog.getBoundingClientRect();
      if (ev.clientX < rect.left || ev.clientX > rect.right || ev.clientY < rect.top || ev.clientY > rect.bottom) closeDialog();
    }
  });
  dialog.addEventListener("close", () => { input.value = ""; renderButton(); });
  dialog.addEventListener("keydown", (ev) => ev.stopPropagation());
  popover.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      ev.stopPropagation();
      closePopover();
      button.focus();
    }
  });

  button.addEventListener("click", () => {
    if (unlocked) {
      popover.hidden = !popover.hidden;
      if (!popover.hidden) {
        const rect = button.getBoundingClientRect();
        popover.style.top = Math.round(rect.bottom + 8) + "px";
        popover.style.right = Math.max(12, Math.round(window.innerWidth - rect.right)) + "px";
      }
      renderButton();
    } else {
      errorEl.hidden = true;
      dialog.showModal();
      input.focus();
      renderButton();
    }
  });
  document.addEventListener("click", (ev) => {
    const path = ev.composedPath();
    if (!popover.hidden && !path.includes(popover) && !path.includes(button)) closePopover();
  });

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const passcode = input.value;
    if (!passcode) return;
    submit.disabled = true;
    errorEl.hidden = true;
    input.removeAttribute("aria-invalid");
    try {
      const { res, data } = await post({ passcode });
      if (!res.ok || !data.authenticated) {
        errorEl.textContent = data.error || "Invalid passcode";
        errorEl.hidden = false;
        input.setAttribute("aria-invalid", "true");
        input.focus();
        input.select();
        return;
      }
      closeDialog();
      epoch += 1;
      await refreshOwner();
      if (channel) channel.postMessage({ type: "changed" });
    } catch {
      errorEl.textContent = "Could not verify passcode. Try again.";
      errorEl.hidden = false;
    } finally {
      submit.disabled = false;
    }
  });

  const lockBtn = popover.querySelector("#ownerLock");
  const popError = popover.querySelector(".owner-error");
  lockBtn.addEventListener("click", async () => {
    lockBtn.disabled = true;
    popError.hidden = true;
    try {
      const { res } = await post({ action: "logout" });
      if (!res.ok) throw new Error("Lock failed");
      epoch += 1;
      setState({ authenticated: false });
      closePopover();
      if (channel) channel.postMessage({ type: "changed" });
    } catch {
      popError.textContent = "Could not lock owner mode. Try again.";
      popError.hidden = false;
    } finally {
      lockBtn.disabled = false;
    }
  });

  if (typeof BroadcastChannel === "function") {
    try {
      channel = new BroadcastChannel("lbm-owner-mode");
      channel.addEventListener("message", () => { epoch += 1; refreshOwner(); });
    } catch {}
  }

  renderButton();
  syncBoardNav();
  refreshOwner();
}

initOwner();
