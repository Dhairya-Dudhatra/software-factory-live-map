const clockFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});
const dateFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
});

export function pacificDateKey(date = new Date()) {
  return dateFormat.format(date);
}

export function formatLivePtClock() {
  let text;
  try {
    text = clockFormat.format(new Date());
  } catch {
    text = "--";
  }
  return text;
}

export function updateLiveClock() {
  const el = document.getElementById("timePill");
  if (!el) return;
  const text = formatLivePtClock();
  if (el.textContent !== text) el.textContent = text;
}

export async function fetchFeed(url) {
  const sep = url.includes("?") ? "&" : "?";
  const res = await fetch(url + sep + "_t=" + Math.floor(Date.now() / 30000), { cache: "no-store" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.text();
}

export function feedSignature(feed) {
  const { generated_at, generated_at_ms, ...content } = feed;
  return JSON.stringify([content, pacificDateKey(new Date(generated_at_ms))]);
}

export function startPolling(poll, intervalMs) {
  let timer = null;
  const stop = () => {
    clearInterval(timer);
    timer = null;
  };
  const start = () => {
    if (document.hidden || timer !== null) return;
    poll();
    timer = setInterval(() => {
      if (!document.hidden) poll();
    }, intervalMs);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else {
      updateLiveClock();
      start();
    }
  });
  start();
}
