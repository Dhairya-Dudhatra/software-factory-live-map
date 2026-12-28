import { nodeById, handoffById, handoffsForNode, commonRules } from "./factory-flow-data.js?v=24";
import { PLAIN_NODES, plainNode, plainHandoff, plainStatus, plainTask, builderStatus } from "./floor-copy.js?v=24";

export function escapeHtml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
const e = escapeHtml;

let feed = null;
let selected = null;
let drawer = null;
let returnFocus = null;

function highlightYaml(yaml) {
  return yaml.split("\n").map((line) => {
    let code = line;
    let comment = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '"') quoted = !quoted;
      if (!quoted && line[i] === "#" && (i === 0 || /\s/.test(line[i - 1]))) {
        code = line.slice(0, i);
        comment = line.slice(i);
        break;
      }
    }
    const m = code.match(/^(\s*(?:-\s+)?)([\w-]+):(.*)$/);
    const value = (v) => {
      if (!v) return "";
      if (/^\s*".*"\s*$/.test(v)) return '<span class="y-str">' + e(v) + '</span>';
      return e(v).replace(/\b(\d+)\b/g, '<span class="y-num">$1</span>');
    };
    let html;
    if (m) {
      html = e(m[1]) + '<span class="y-key">' + e(m[2]) + '</span>:' + value(m[3]);
    } else {
      const item = code.match(/^(\s*-\s+)(.*)$/);
      html = item ? e(item[1]) + value(item[2]) : value(code);
    }
    return html + (comment ? '<span class="y-comment">' + e(comment) + '</span>' : "");
  }).join("\n");
}

function ensureDrawer() {
  if (drawer) return drawer;
  drawer = document.createElement("aside");
  drawer.id = "factoryInspector";
  drawer.className = "factory-inspector";
  drawer.setAttribute("role", "dialog");
  drawer.setAttribute("aria-modal", "false");
  drawer.setAttribute("aria-labelledby", "factoryInspectorTitle");
  drawer.hidden = true;
  document.body.appendChild(drawer);

  drawer.addEventListener("click", async (ev) => {
    if (ev.target.closest("[data-factory-close]")) {
      closeFactoryInspector(true);
      return;
    }
    const choice = ev.target.closest("[data-factory-handoff]");
    if (choice) {
      const id = choice.dataset.factoryHandoff;
      selected.handoff = id;
      render();
      return;
    }
    const back = ev.target.closest("[data-factory-back]");
    if (back && selected?.kind === "node") {
      selected.handoff = null;
      render();
      return;
    }
    const copy = ev.target.closest("[data-factory-copy]");
    if (copy) {
      ev.preventDefault();
      const yaml = handoffById[copy.dataset.factoryCopy]?.yaml;
      if (!yaml) return;
      try {
        await navigator.clipboard.writeText(yaml);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = yaml;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        drawer.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        if (!ok) {
          copy.textContent = "Copy failed";
          return;
        }
      }
      copy.textContent = "Copied";
      setTimeout(() => { if (copy.isConnected) copy.textContent = "Copy"; }, 1400);
    }
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && selected) closeFactoryInspector(true);
  });
  return drawer;
}

function liveStatus(nodeIds) {
  const rows = [];
  const seen = new Set();
  for (const id of nodeIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const n = nodeById[id];
    if (!n) continue;
    if (["COS", "EL", "PRR"].includes(id)) {
      const bot = feed?.bots?.find((b) => b.id === n.botId);
      rows.push('<div class="fi-live-row"><div><span class="fi-live-name">' + e(n.label) + '</span>' +
        (bot ? '<span class="fi-live-meta">' + e(bot.last_active_pt) + ' · ' + e(bot.messages_24h) + ' events / 24h</span>' : '') +
        '</div><span class="fi-status">' + e(bot ? bot.doing_now : (feed ? "Unavailable" : "Loading…")) + '</span></div>');
    } else if (id === "BCA") {
      const clouds = feed?.cloud_agents || [];
      rows.push('<div class="fi-live-row"><span class="fi-live-name">Active Cloud Agents</span><span class="fi-status">' +
        (feed ? clouds.length + " active" : "Loading…") + '</span></div>');
      for (const c of clouds) {
        rows.push('<div class="fi-live-row fi-cloud"><div><span class="fi-live-name">' + e(c.title) + '</span><span class="fi-live-meta">' +
          e(c.last_active_pt) + '</span></div><span class="fi-status">' + e(c.doing_now) + '</span></div>');
      }
    }
  }
  if (!rows.length) return "";
  return '<section class="fi-live"><div class="fi-kicker">Live status</div>' + rows.join("") + '</section>';
}

function direction(h) {
  return '<div class="fi-direction"><span>' + e(nodeById[h.source].label) + '</span><span class="fi-arrow">→</span><span>' +
    e(nodeById[h.target].label) + '</span></div>';
}

function handoffChoices(ids, active) {
  return '<div class="fi-choices">' + ids.map((id) => {
    const h = handoffById[id];
    return '<button type="button" class="fi-choice' + (id === active ? ' active' : '') + '" data-factory-handoff="' + e(id) +
      '" title="' + e(nodeById[h.source].label + " → " + nodeById[h.target].label) + '">' + e(h.label) + '</button>';
  }).join("") + '</div>';
}

function handoffDetails(h) {
  let html = direction(h);
  html += '<div class="fi-trigger"><span class="fi-kicker">Trigger / cadence</span><p>' + e(h.trigger) + '</p></div>';
  html += '<ul class="fi-rules">' + h.rules.map((r) => '<li>' + e(r) + '</li>').join("") + '</ul>';
  if (h.yaml) {
    html += '<details class="fi-yaml" open><summary><span>YAML schema</span><button type="button" class="fi-copy" data-factory-copy="' +
      e(h.id) + '">Copy</button></summary><pre><code>' + highlightYaml(h.yaml) + '</code></pre></details>';
    html += '<p class="fi-note">' + commonRules.map(e).join(" ") + '</p>';
  } else {
    html += '<p class="fi-note">This pathway is described in the flow specification without a separate YAML schema.</p>';
  }
  return html;
}

function renderFloorInspectorDetails(d, oldScroll) {
  let title = "";
  let kicker = "Passing work along";
  let body = "";
  const choices = (ids, active) => '<div class="fi-choices">' + ids.map((id) =>
    '<button type="button" class="fi-choice' + (id === active ? ' active' : '') + '" data-factory-handoff="' + e(id) + '">' +
    e(plainHandoff(id).title) + '</button>').join("") + '</div>';

  const details = (h) => {
    const copy = plainHandoff(h.id);
    return '<div class="fi-direction"><span>' + e(plainNode(h.source)) + '</span><span class="fi-arrow">→</span><span>' +
      e(plainNode(h.target)) + '</span></div>' +
      '<p class="fi-description">' + e(copy.description) + '</p>' +
      '<div class="fi-trigger"><span class="fi-kicker">When it happens</span><p>' + e(copy.when) + '</p></div>' +
      (copy.detail ? '<p class="fi-note">' + e(copy.detail) + '</p>' : '');
  };

  const status = (ids) => {
    const rows = [];
    for (const id of new Set(ids)) {
      const n = nodeById[id];
      if (!n) continue;
      if (["COS", "EL", "PRR"].includes(id)) {
        const bot = feed?.bots?.find((b) => b.id === n.botId);
        rows.push('<div class="fi-live-row"><span class="fi-live-name">' + e(plainNode(id)) + '</span><span class="fi-status">' +
          e(bot ? plainStatus(bot.doing_now) : (feed ? "Not available" : "Loading…")) + '</span></div>');
      } else if (id === "BCA") {
        const clouds = feed?.cloud_agents || [];
        if (!clouds.length) {
          rows.push('<div class="fi-live-row"><span class="fi-live-name">Dwight Schrute</span><span class="fi-status">' +
            (feed ? "No tasks right now" : "Loading…") + '</span></div>');
        }
        for (const c of clouds) {
          rows.push('<div class="fi-live-row"><div><span class="fi-live-name">Dwight Schrute</span><span class="fi-live-meta">' +
            e(plainTask(c)) + '</span></div><span class="fi-status">' + e(builderStatus(c)) + '</span></div>');
        }
      }
    }
    return rows.length ? '<section class="fi-live"><div class="fi-kicker">Right now</div>' + rows.join("") + '</section>' : "";
  };

  if (selected.kind === "node") {
    const n = nodeById[selected.id];
    const ids = handoffsForNode(n.id);
    if (selected.handoff) {
      const h = handoffById[selected.handoff];
      title = plainHandoff(h.id).title;
      body = '<button type="button" class="fi-back" data-factory-back>← ' + e(plainNode(n.id)) + '</button>' +
        choices(ids, h.id) + details(h) + status([n.id, h.source, h.target]);
    } else {
      title = plainNode(n.id);
      kicker = "Meet the team";
      body = '<p class="fi-description">' + e(PLAIN_NODES[n.id]?.[1] || "Helps the team get work done.") + '</p>' +
        status([n.id]) + '<div class="fi-kicker fi-section">How work is shared</div><div class="fi-node-list">' +
        ids.map((id) => {
          const h = handoffById[id];
          return '<button type="button" class="fi-node-item" data-factory-handoff="' + e(id) + '"><span><strong>' +
            e(plainHandoff(id).title) + '</strong><small>' + e(plainNode(h.source)) + ' → ' + e(plainNode(h.target)) +
            '</small></span><span class="fi-chevron">›</span></button>';
        }).join("") + '</div>';
    }
  } else {
    const h = handoffById[selected.handoff];
    title = plainHandoff(h.id).title;
    if (selected.choices.length > 1) body += choices(selected.choices, h.id);
    body += details(h) + status([h.source, h.target]);
  }
  d.innerHTML = '<div class="fi-head"><div><div class="fi-kicker">' + e(kicker) + '</div><h2 id="factoryInspectorTitle">' +
    e(title) + '</h2></div><button type="button" class="insp-close" data-factory-close aria-label="Close">×</button></div>' + body;
  d.hidden = false;
  d.scrollTop = oldScroll;
  document.querySelectorAll("[data-strip-handoff]").forEach((b) => {
    const active = selected.kind === "handoff" && (b.dataset.stripHandoff === selected.handoff || handoffById[selected.handoff]?.group === b.dataset.stripHandoff);
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  });
  document.dispatchEvent(new CustomEvent("factory:selection", { detail: selected }));
}

function render() {
  if (!selected) return;
  const d = ensureDrawer();
  const oldScroll = d.scrollTop;
  if (document.body.dataset.page === "floor") {
    renderFloorInspectorDetails(d, oldScroll);
    return;
  }
  let title = "";
  let kicker = "";
  let body = "";

  if (selected.kind === "node") {
    const n = nodeById[selected.id];
    title = n.label;
    kicker = n.botId ? "Participant · " + n.botId : "Participant";
    const ids = handoffsForNode(n.id);
    if (selected.handoff) {
      const h = handoffById[selected.handoff];
      body += '<button type="button" class="fi-back" data-factory-back>← ' + e(n.label) + '</button>';
      title = h.label;
      kicker = "Handoff";
      body += handoffChoices(ids, h.id) + handoffDetails(h) + liveStatus([n.id, h.source, h.target]);
    } else {
      body += '<p class="fi-description">' + e(n.description) + '</p>';
      body += liveStatus([n.id]);
      body += '<ul class="fi-rules">' + n.rules.map((r) => '<li>' + e(r) + '</li>').join("") + '</ul>';
      body += '<div class="fi-kicker fi-section">Handoffs</div><div class="fi-node-list">' +
        ids.map((id) => {
          const h = handoffById[id];
          return '<button type="button" class="fi-node-item" data-factory-handoff="' + e(id) + '"><span><strong>' + e(h.label) +
            '</strong><small>' + e(nodeById[h.source].label) + ' → ' + e(nodeById[h.target].label) + '</small></span><span class="fi-chevron">' +
            (h.yaml ? "YAML" : "") + ' ›</span></button>';
        }).join("") + '</div>';
    }
  } else {
    const h = handoffById[selected.handoff];
    title = h.label;
    kicker = "Handoff";
    if (selected.choices.length > 1) body += handoffChoices(selected.choices, h.id);
    body += handoffDetails(h) + liveStatus([h.source, h.target]);
  }

  d.innerHTML = '<div class="fi-head"><div><div class="fi-kicker">' + e(kicker) + '</div><h2 id="factoryInspectorTitle">' +
    e(title) + '</h2></div><button type="button" class="insp-close" data-factory-close aria-label="Close handoff inspector">×</button></div>' + body;
  d.hidden = false;
  d.scrollTop = oldScroll;
  document.querySelectorAll("[data-strip-handoff]").forEach((b) => {
    const active = selected.kind === "handoff" && (b.dataset.stripHandoff === selected.handoff || handoffById[selected.handoff]?.group === b.dataset.stripHandoff);
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  });
  document.dispatchEvent(new CustomEvent("factory:selection", { detail: selected }));
}

export function openHandoff(id, choices = [id]) {
  if (!handoffById[id]) return;
  if (!selected) returnFocus = document.activeElement;
  document.getElementById("inspectorCard")?.classList.remove("open");
  selected = { kind: "handoff", handoff: id, choices: [...new Set(choices)] };
  ensureDrawer();
  render();
  drawer.scrollTop = 0;
  drawer.querySelector("[data-factory-close]")?.focus({ preventScroll: true });
}

export function openFlowNode(id) {
  if (!nodeById[id]) return;
  if (!selected) returnFocus = document.activeElement;
  document.getElementById("inspectorCard")?.classList.remove("open");
  selected = { kind: "node", id, handoff: null };
  ensureDrawer();
  render();
  drawer.scrollTop = 0;
  drawer.querySelector("[data-factory-close]")?.focus({ preventScroll: true });
}

export function closeFactoryInspector(restoreFocus = false) {
  const wasOpen = !!selected;
  selected = null;
  if (drawer) {
    drawer.hidden = true;
    drawer.innerHTML = "";
  }
  document.querySelectorAll("[data-strip-handoff]").forEach((b) => {
    b.classList.remove("active");
    b.setAttribute("aria-pressed", "false");
  });
  if (wasOpen) document.dispatchEvent(new CustomEvent("factory:selection", { detail: null }));
  if (restoreFocus && returnFocus instanceof HTMLElement && returnFocus.isConnected) returnFocus.focus({ preventScroll: true });
}

export function updateFactoryFeed(next) {
  feed = next;
  if (selected) {
    const details = drawer?.querySelector(".fi-yaml");
    const wasOpen = details ? details.open : true;
    render();
    const nextDetails = drawer?.querySelector(".fi-yaml");
    if (nextDetails) nextDetails.open = wasOpen;
  }
}
