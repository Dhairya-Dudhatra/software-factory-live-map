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
  } catch {}
  return null;
}

export function isOwner() {
  return unlocked;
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
  if (changed) document.dispatchEvent(new CustomEvent("owner:change"));
}

export async function refreshOwner() {
  const current = epoch;
  try {
    const res = await fetch("/api/owner", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) throw new Error("Owner request failed");
    let data = await res.json();
    if (data.authenticated && data.fallback?.url) {
      const blob = await fetch(data.fallback.url, { cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
      if (!blob.ok) throw new Error("Owner request failed");
      const envelope = await blob.json();
      if (current !== epoch) return null;
      const decrypted = await post({ action: "fallback", envelope });
      if (!decrypted.res.ok) throw new Error("Owner request failed");
      data = decrypted.data;
    }
    if (current === epoch) setState(data);
    return data;
  } catch {
    return null;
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
    '<p>Enter your passcode to show your agent and review links in this browser.</p>' +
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
    if (submit.disabled) return;
    submit.disabled = true;
    errorEl.hidden = true;
    input.removeAttribute("aria-invalid");
    try {
      const { res, data } = await post({ passcode: input.value });
      if (!res.ok || !data.authenticated) {
        errorEl.textContent = res.status === 403 ? "Incorrect passcode. Please try again." :
          (data.error || "Unable to unlock owner mode. Please try again.");
        errorEl.hidden = false;
        input.setAttribute("aria-invalid", "true");
        input.select();
        input.focus();
        return;
      }
      epoch += 1;
      const loaded = await refreshOwner();
      if (!loaded?.authenticated) {
        errorEl.textContent = "Owner links could not be loaded. Please try again.";
        errorEl.hidden = false;
        return;
      }
      closeDialog();
      channel?.postMessage({ type: "refresh" });
    } catch {
      errorEl.textContent = "Unable to unlock owner mode. Please try again.";
      errorEl.hidden = false;
    } finally {
      submit.disabled = false;
    }
  });

  const lock = popover.querySelector("#ownerLock");
  lock.addEventListener("click", async () => {
    epoch += 1;
    setState({ authenticated: false });
    closePopover();
    try {
      const { res } = await post({ action: "logout" });
      if (!res.ok) throw new Error("Logout failed");
      channel?.postMessage({ type: "lock" });
      button.focus({ preventScroll: true });
    } catch {
      // Retry once; keep links hidden locally even if the network is unavailable.
      try {
        const { res } = await post({ action: "logout" });
        if (!res.ok) throw new Error("Logout failed");
        channel?.postMessage({ type: "lock" });
      } catch {
        popover.hidden = false;
        const message = popover.querySelector(".owner-error");
        message.textContent = "Could not finish signing out. Check your connection and try again.";
        message.hidden = false;
      }
    }
  });

  if ("BroadcastChannel" in window) {
    channel = new BroadcastChannel("lbm-owner-mode");
    channel.addEventListener("message", (ev) => {
      epoch += 1;
      if (ev.data?.type === "lock") setState({ authenticated: false });
      else refreshOwner();
    });
  }
  window.addEventListener("pageshow", (ev) => {
    if (ev.persisted) refreshOwner();
  });
  setInterval(() => {
    if (unlocked && !document.hidden) refreshOwner();
  }, 60000);
  renderButton();
  refreshOwner();
}

if (button) {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initOwner, { once: true });
  else initOwner();
}
