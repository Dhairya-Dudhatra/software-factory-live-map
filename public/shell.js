/* Shared single-page shell: hash routing and one persistent header. */
(() => {
  const routes = {
    floor: { title: "The Office · Software Factory" },
    flow: { title: "Software Factory Flow · Software Factory", overlay: "flowOverlay" },
    roster: { title: "Roster · Software Factory", overlay: "rosterOverlay" },
    board: { title: "Ticket Board · Software Factory", overlay: "boardOverlay" },
  };
  const legacy = {
    "/index.html": "floor", "/": "floor",
    "/constellation.html": "flow", "/flow.html": "flow",
    "/list.html": "roster", "/board.html": "board",
  };
  const cacheKey = "lbm-shell-header-v1";
  const loaded = new Map();
  let current = null;
  let publicText = null;
  let publicFeed = null;
  let resetTimer = null;
  let boardCss = null;
  let pendingResume = null;

  function cancelFloorResume() {
    if (!pendingResume) return;
    cancelAnimationFrame(pendingResume.raf);
    clearTimeout(pendingResume.timer);
    pendingResume = null;
  }

  function route() {
    const h = location.hash.replace(/^#\/?/, "");
    if (Object.prototype.hasOwnProperty.call(routes, h)) return h;
    return "floor";
  }

  function highlight(tab) {
    document.querySelectorAll("header .nav-link").forEach((a) => {
      const active = a.dataset.tab === tab;
      a.classList.toggle("active", active);
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function tabOf(a) {
    if (!a) return null;
    if (a.dataset.tab && routes[a.dataset.tab]) return a.dataset.tab;
    try {
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin) return null;
      const h = u.hash.replace(/^#\/?/, "");
      if (u.pathname === "/index.html" && routes[h]) return h;
      return Object.prototype.hasOwnProperty.call(legacy, u.pathname) ? legacy[u.pathname] : null;
    } catch { return null; }
  }

  function saveHeader(core, builders) {
    try {
      const old = JSON.parse(localStorage.getItem(cacheKey) || "{}") || {};
      const clock = document.getElementById("timePill")?.textContent || "";
      const data = { clock, counts: old.counts || "" };
      if (Number.isFinite(core) && Number.isFinite(builders)) {
        data.counts = core + " Team " + (core === 1 ? "Lead" : "Leads") + " · " +
          builders + " " + (builders === 1 ? "Builder" : "Builders");
      }
      localStorage.setItem(cacheKey, JSON.stringify(data));
    } catch {}
  }

  function publishFeed(text) {
    if (typeof text !== "string" || text === publicText) return;
    let feed;
    try { feed = JSON.parse(text); } catch { return; }
    if (!feed || typeof feed !== "object") return;
    publicText = text;
    publicFeed = feed;
    if (feed.stats && !new URLSearchParams(location.search).get("demo")) {
      saveHeader(Number(feed.stats.core_bots), Number(feed.stats.total_cloud));
    }
    document.dispatchEvent(new CustomEvent("shell:feed"));
    if (current === "flow") load("flow");
  }

  let ownFeedPromise = null;
  function ensureFeed() {
    if (publicFeed) return Promise.resolve(publicFeed);
    if (!ownFeedPromise) {
      const url = window.FEED_URL || "./status.json";
      const sep = url.includes("?") ? "&" : "?";
      ownFeedPromise = fetch(url + sep + "_t=" + Math.floor(Date.now() / 30000), { cache: "no-store" })
        .then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
        .then((text) => { publishFeed(text); return publicFeed; })
        .catch((err) => { console.warn("[Shell] feed load failed:", err); return null; })
        .finally(() => { ownFeedPromise = null; });
    }
    return ownFeedPromise;
  }

  function displayFeed(feed = publicFeed) {
    if (!feed) return feed;
    const demo = Math.max(0, Math.min(12, parseInt(new URLSearchParams(location.search).get("demo") || "0", 10) || 0));
    if (!demo) return feed;
    return window.lbmShell.demoFeed ? window.lbmShell.demoFeed(feed) : feed;
  }

  function loadBoardCss() {
    if (!boardCss) {
      boardCss = new Promise((resolve) => {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = "/board.css?v=perf1";
        link.onload = resolve;
        link.onerror = () => { link.remove(); boardCss = null; resolve(); };
        // Keep the theme stylesheet last so it also styles the lazily loaded Board.
        const darkStyle = document.querySelector('link[rel="stylesheet"][href*="dark.css"]');
        document.head.insertBefore(link, darkStyle);
      });
    }
    return boardCss;
  }

  function load(tab) {
    if (tab === "floor") return Promise.resolve();
    if (tab === "flow") {
      if (!loaded.has("flow")) {
        loaded.set("flow", import("/factory-flow.js?v=perf4").catch((err) => {
          loaded.delete("flow");
          console.error("[Shell] Flow could not load:", err);
          return null;
        }));
      }
      return loaded.get("flow").then(async (m) => {
        if (!m) return;
        const feed = publicFeed || await ensureFeed();
        if (feed) m.renderFactoryFlow(displayFeed(feed));
      });
    }
    if (loaded.has(tab)) return loaded.get(tab);
    let p;
    if (tab === "roster") {
      p = import("/roster.js?v=perf4");
    } else if (tab === "board") {
      p = Promise.all([loadBoardCss(), import("/board.js?v=perf4")]).then((x) => x[1]);
    }
    p = p.catch((err) => {
      loaded.delete(tab);
      console.error("[Shell] " + tab + " could not load:", err);
      return null;
    });
    loaded.set(tab, p);
    return p;
  }

  function apply(tab, force = false) {
    if (current === tab && !force) { highlight(tab); return; }
    const previous = current;
    current = tab;
    document.body.dataset.tab = tab;
    document.title = routes[tab].title;
    highlight(tab);

    for (const [name, info] of Object.entries(routes)) {
      if (!info.overlay) continue;
      const el = document.getElementById(info.overlay);
      if (el) el.hidden = name !== tab;
    }

    const studio = window.__studio3d;
    if (tab !== "floor") {
      cancelFloorResume();
      if (studio?.setShellVisible) studio.setShellVisible(false);
    } else if (studio?.setShellVisible) {
      if (previous !== null && studio._shellHidden) {
        // Let the browser paint the active pill and floor panel before 3D work.
        const pending = { raf: 0, timer: 0 };
        pendingResume = pending;
        pending.raf = requestAnimationFrame(() => {
          pending.raf = 0;
          pending.timer = setTimeout(() => {
            if (pendingResume !== pending) return;
            pendingResume = null;
            if (current === "floor") studio.setShellVisible(true);
          }, 0);
        });
      } else {
        studio.setShellVisible(true);
      }
    }
    if (tab !== "floor") {
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { if (current !== "floor") load(current); }, { once: true });
      else load(tab);
    }
    document.dispatchEvent(new CustomEvent("shell:change", { detail: { tab, previous } }));
  }

  function navigate(tab) {
    if (!routes[tab]) return;
    if (tab !== route() || (tab !== "floor" && location.hash !== "#" + tab)) {
      const url = location.pathname + location.search + "#" + tab;
      if (tab !== current) history.pushState({ lbmTab: tab }, "", url);
    }
    apply(tab);
  }

  window.lbmShell = {
    get tab() { return current || route(); },
    get publicText() { return publicText; },
    get publicFeed() { return publicFeed; },
    navigate, publishFeed, saveHeader, ensureFeed,
    displayFeed,
    demoFeed: null,
  };

  // Prefetch only after every initial 3D model has finished, including hovered tabs.
  const prefetchQueue = ["board", "flow", "roster"];
  const prefetched = new Set();
  const priorityPrefetch = [];
  let prefetchStarted = false;
  let prefetchScheduled = false;

  function prefetchReady() {
    const studio = window.__studio3d;
    if (!window.__GLBS_READY || !studio || studio._pendingModels > 0) return false;
    if (!studio.ambientCoworkers || !studio.ambientCoworkers.ready) return false;
    const idle = studio.idleDwight;
    if (idle && (idle.loading || (idle.active && !idle.loaded))) return false;
    return Boolean(publicFeed);
  }

  function idleCallback(fn) {
    if (typeof window.requestIdleCallback === "function") window.requestIdleCallback(fn, { timeout: 300 });
    else setTimeout(fn, 50);
  }

  function prefetch(tab) {
    if (!prefetchStarted || !["board", "flow", "roster"].includes(tab)) return Promise.resolve();
    if (!prefetchReady()) return Promise.resolve();
    if (prefetched.has(tab) || loaded.has(tab)) {
      prefetched.add(tab);
      return loaded.get(tab) || Promise.resolve();
    }
    prefetched.add(tab);
    return Promise.resolve(load(tab));
  }

  function schedulePrefetch() {
    if (prefetchScheduled || prefetchQueue.every((tab) => prefetched.has(tab))) return;
    prefetchScheduled = true;
    idleCallback(() => {
      prefetchScheduled = false;
      if (document.hidden) {
        document.addEventListener("visibilitychange", function resume() {
          if (document.hidden) return;
          document.removeEventListener("visibilitychange", resume);
          schedulePrefetch();
        });
        return;
      }
      if (!prefetchReady()) {
        setTimeout(schedulePrefetch, 500);
        return;
      }
      const tab = prefetchQueue.find((t) => !prefetched.has(t));
      if (!tab) return;
      prefetch(tab).catch(() => {}).finally(schedulePrefetch);
    });
  }

  function waitForPrefetch() {
    if (prefetchReady()) {
      // Give the completed Floor a moment to paint before background work.
      setTimeout(() => {
        if (!prefetchReady()) { waitForPrefetch(); return; }
        prefetchStarted = true;
        for (const tab of priorityPrefetch) prefetch(tab).catch(() => {});
        schedulePrefetch();
      }, 50);
      return;
    }
    setTimeout(waitForPrefetch, 100);
  }
  function onPrefetchIntent(ev) {
    const a = navLink(ev);
    const tab = tabOf(a);
    if (!tab || tab === "floor") return;
    if (prefetchStarted && prefetchReady()) {
      prefetch(tab).catch(() => {});
    } else if (!priorityPrefetch.includes(tab)) {
      priorityPrefetch.push(tab);
      const i = prefetchQueue.indexOf(tab);
      if (i >= 0) prefetchQueue.splice(i, 1);
      prefetchQueue.unshift(tab);
    }
  }
  document.addEventListener("pointerover", onPrefetchIntent, { passive: true });
  document.addEventListener("focusin", onPrefetchIntent);

  function navLink(ev) {
    const target = ev.target instanceof Element ? ev.target : null;
    return target?.closest("header a.nav-link") || null;
  }
  function plain(ev) {
    return !ev.defaultPrevented && ev.button === 0 && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && !ev.altKey;
  }

  function restoreLater() {
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => highlight(current || route()), 0);
  }

  document.addEventListener("pointerdown", (ev) => {
    const a = navLink(ev);
    if (!a || !plain(ev) || ev.isPrimary === false) return;
    const tab = tabOf(a);
    if (!tab) return;
    clearTimeout(resetTimer);
    highlight(tab);
    if (tab === "floor" && current !== "floor" && (!a.target || a.target === "_self")) {
      navigate("floor");
      return;
    }
    // Preload the destination while the pointer is down.
    if (tab !== "floor" && document.readyState !== "loading") load(tab);
  }, true);

  document.addEventListener("click", (ev) => {
    const a = navLink(ev);
    if (!a || !plain(ev) || (a.target && a.target !== "_self")) return;
    const tab = tabOf(a);
    if (!tab) return;
    ev.preventDefault();
    clearTimeout(resetTimer);
    navigate(tab);
  });

  document.addEventListener("pointerup", (ev) => {
    if (document.querySelector("header .nav-link.active")?.dataset.tab !== current) {
      const a = navLink(ev);
      if (!a) restoreLater();
      else {
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => highlight(current || route()), 400);
      }
    }
  }, true);
  document.addEventListener("pointercancel", restoreLater, true);

  const onHistory = () => apply(route());
  window.addEventListener("popstate", onHistory);
  window.addEventListener("hashchange", onHistory);
  window.addEventListener("pageshow", () => apply(route()));

  // Keep hidden floor controls from reacting to keyboard shortcuts in other tabs.
  window.addEventListener("keydown", (ev) => {
    if ((current || route()) === "floor") return;
    const el = ev.target instanceof Element ? ev.target : null;
    const studio = window.__studio3d;
    if (studio?._walkKeys) studio._walkKeys.clear();
    if (el?.closest("#scheduleDrawer, #ownerPopover, dialog")) return;
  }, true);

  const initialFeedStarted = Date.now();
  let initialFeedPromise = ensureFeed();
  initialFeedPromise.then((feed) => {
    if (!feed || !window.lbmPreloadModel) return;
    const shown = displayFeed(feed);
    const agents = Array.isArray(shown.cloud_agents) ? shown.cloud_agents : [];
    window.lbmPreloadModel(agents.length ? "dwight-schrute.glb?v=23" : "dwight-schrute-rigged.glb?v=31", "high");
  }).catch(() => {});
  window.lbmShell.takeInitialFeed = async () => {
    const pending = initialFeedPromise;
    initialFeedPromise = null;
    if (!pending) return null;
    const feed = await pending;
    if (!feed || Date.now() - initialFeedStarted > Math.max(10000, window.POLL_INTERVAL_MS || 60000)) return null;
    return publicText;
  };

  apply(route(), true);
  waitForPrefetch();
})();
