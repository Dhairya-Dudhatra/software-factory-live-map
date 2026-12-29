/* Dark mode bootstrap + toggle. Loaded synchronously in <head> so the theme
   is applied before first paint (no flash). Preference order:
   localStorage "lbm-theme" ("dark" | "light") > OS prefers-color-scheme. */
(function () {
  var KEY = "lbm-theme";
  var root = document.documentElement;
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function stored() {
    try {
      var v = localStorage.getItem(KEY);
      return v === "dark" || v === "light" ? v : null;
    } catch (e) { return null; }
  }
  function resolve() {
    return stored() || (mq && mq.matches ? "dark" : "light");
  }
  function apply(theme, source) {
    var prev = root.getAttribute("data-theme");
    root.setAttribute("data-theme", theme);
    root.style.colorScheme = theme;
    if (prev !== theme) {
      try {
        window.dispatchEvent(new CustomEvent("lbm-themechange", { detail: { theme: theme, source: source || "init" } }));
      } catch (e) {}
    }
    syncButton();
  }
  function syncButton() {
    var btn = document.getElementById("themeToggle");
    if (!btn) return;
    var dark = root.getAttribute("data-theme") === "dark";
    btn.setAttribute("aria-pressed", dark ? "true" : "false");
    btn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
    btn.setAttribute("title", dark ? "Switch to light mode" : "Switch to dark mode");
  }

  apply(resolve(), "init");

  if (mq) {
    var onMq = function () { if (!stored()) apply(resolve(), "system"); };
    if (mq.addEventListener) mq.addEventListener("change", onMq); else if (mq.addListener) mq.addListener(onMq);
  }
  window.addEventListener("storage", function (ev) {
    if (ev.key === KEY || ev.key === null) apply(resolve(), "storage");
  });

  var SUN = '<svg class="theme-icon theme-icon-sun" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="3.4"/><path d="M10 2.2v2M10 15.8v2M2.2 10h2M15.8 10h2M4.5 4.5l1.4 1.4M14.1 14.1l1.4 1.4M4.5 15.5l1.4-1.4M14.1 5.9l1.4-1.4"/></svg>';
  var MOON = '<svg class="theme-icon theme-icon-moon" viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 12.3A6.8 6.8 0 0 1 7.7 3.5a6.8 6.8 0 1 0 8.8 8.8Z"/></svg>';

  function mount() {
    if (document.getElementById("themeToggle")) { syncButton(); return; }
    var host = document.querySelector(".top-actions");
    if (!host) return;
    var btn = document.createElement("button");
    btn.id = "themeToggle";
    btn.type = "button";
    btn.className = "theme-toggle";
    btn.innerHTML = SUN + MOON;
    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      try { localStorage.setItem(KEY, next); } catch (e) {}
      apply(next, "toggle");
    });
    var owner = document.getElementById("ownerButton");
    if (owner && owner.parentNode === host) host.insertBefore(btn, owner);
    else host.insertBefore(btn, host.firstChild);
    syncButton();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();

  window.LBMTheme = { get: function () { return root.getAttribute("data-theme") || "light"; }, apply: apply };
})();
