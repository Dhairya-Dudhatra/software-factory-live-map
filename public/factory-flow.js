import { nodes, edges, nodeById, handoffById } from "./factory-flow-data.js";
import { escapeHtml as e, openHandoff, openFlowNode } from "./factory-inspector.js";

const W = 250;
const H = 84;

// Each canonical edge has its own route and label.
const routes = {
  "context_health": [
    "M 355 100 L 575 100",
    465,
    100
  ],
  "verification_request": [
    "M 825 76 C 900 50, 970 50, 1045 76",
    935,
    57
  ],
  "verification_result": [
    "M 1045 101 L 825 101",
    935,
    101
  ],
  "context_review": [
    "M 285 142 L 285 318",
    285,
    230
  ],
  "context_graph_sync": [
    "M 335 142 C 375 205, 500 245, 575 326",
    455,
    235
  ],
  "intake_handoff": [
    "M 650 142 L 650 318",
    650,
    178
  ],
  "demo_packet": [
    "M 735 318 L 735 142",
    735,
    230
  ],
  "ac_verification_verdict": [
    "M 810 142 C 810 200, 810 260, 810 318",
    810,
    282
  ],
  "requirement": [
    "M 1170 318 C 1170 190, 960 126, 825 126",
    1035,
    177
  ],
  "daily_digest": [
    "M 825 138 C 875 190, 940 340, 1045 340",
    950,
    290
  ],
  "prebuild_test_plan_request": [
    "M 575 343 C 500 318, 430 318, 355 343",
    465,
    324
  ],
  "review_request": [
    "M 575 368 L 355 368",
    465,
    368
  ],
  "review_result": [
    "M 355 391 C 430 416, 500 416, 575 391",
    465,
    410
  ],
  "held_back_probes": [
    "M 120 318 C 95 260, 225 260, 210 318",
    162,
    250
  ],
  "validator_pass": [
    "M 120 402 C 95 460, 225 460, 210 402",
    162,
    470
  ],
  "spawn_reviewer": [
    "M 270 402 L 270 578",
    270,
    500
  ],
  "candidate_findings": [
    "M 340 578 L 340 402",
    350,
    550
  ],
  "direct_ticket": [
    "M 1045 360 L 825 360",
    935,
    360
  ],
  "manual_merge": [
    "M 1170 402 L 1170 578",
    1170,
    490
  ],
  "post_merge_check": [
    "M 1045 605 C 940 605, 940 388, 825 388",
    945,
    490
  ],
  "build_brief": [
    "M 600 402 L 600 578",
    600,
    440
  ],
  "build_complete": [
    "M 705 578 L 705 402",
    705,
    490
  ],
  "scoped_fix": [
    "M 805 402 L 805 578",
    805,
    540
  ]
};

let initialized = false;
let latest = null;

function tone(n) { return n.tone || "brass"; }

export function renderFactoryFlow(feed) {
  latest = feed || latest;
  const root = document.getElementById("graphRoot");
  if (!root) return;

  if (!initialized) {
    initialized = true;
    const colors = { brass: "#e2b676", cyan: "#67d8d0", green: "#86c99a", oak: "#c9a27c", cream: "#f5efe6" };
    const markers = Object.entries(colors).map(([k, c]) =>
      '<marker id="flow-arrow-' + k + '" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="' + c + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker>'
    ).join("");

    const edgeHtml = edges.map((ed) => {
      const [d] = routes[ed.id];
      const t = ed.id === "ac_verification_verdict" ? "brass" : tone(nodeById[ed.source]);
      return '<g class="flow-edge tone-' + t + (ed.dashed ? ' dashed' : '') + '" data-flow-edge="' + ed.id + '" role="button" tabindex="0" aria-label="' +
        e(nodeById[ed.source].label + " to " + nodeById[ed.target].label + ": " + ed.description) + '">' +
        '<path class="flow-edge-hit" d="' + d + '"/><path class="flow-edge-line" d="' + d + '" marker-end="url(#flow-arrow-' + t + ')"/></g>';
    }).join("");

    const labels = edges.map((ed) => {
      const [, x, y] = routes[ed.id];
      const width = Math.ceil(ed.label.length * 5.65 + 16);
      return '<g class="flow-label" data-flow-edge="' + ed.id + '" aria-hidden="true"><rect x="' + (x - width / 2) + '" y="' + (y - 11) +
        '" width="' + width + '" height="22" rx="11"/><text x="' + x + '" y="' + (y + 3.7) + '" text-anchor="middle">' + e(ed.label) + '</text></g>';
    }).join("");

    const nodeHtml = nodes.map((n) =>
      '<button type="button" class="flow-node tone-' + n.tone + '" data-flow-node="' + n.id + '" style="left:' +
      ((n.x - W / 2) / 1400 * 100) + '%;top:' + ((n.y - H / 2) / 720 * 100) + '%;width:' + (W / 1400 * 100) + '%;height:' + (H / 720 * 100) + '%">' +
      '<span class="flow-node-top"><span class="flow-node-dot"></span><span class="flow-node-title">' + e(n.label) + '</span></span>' +
      '<span class="flow-node-bottom"><span class="flow-node-sub">' + e(n.sub) + '</span>' +
      '<span class="flow-node-badge" data-flow-badge="' + n.id + '"></span></span></button>'
    ).join("");

    root.innerHTML =
      '<div class="flow-heading"><div><div class="flow-eyebrow">Software Factory</div><h1>Software Factory Flow</h1></div>' +
      '<div class="flow-legend"><span><i></i>Handoff</span><span><i class="dashed"></i>Context or optional</span><span class="flow-hint">Select a participant or connection to inspect</span></div></div>' +
      '<div class="flow-panel"><div class="flow-scroll"><div class="flow-canvas"><svg viewBox="0 0 1400 720" aria-label="Software Factory Flow"><defs>' +
      markers + '</defs>' + edgeHtml + labels + '</svg>' + nodeHtml + '</div></div></div>';

    root.addEventListener("click", (ev) => {
      const n = ev.target.closest("[data-flow-node]");
      if (n) { openFlowNode(n.dataset.flowNode); return; }
      const ed = ev.target.closest("[data-flow-edge]");
      if (ed) {
        const edge = edges.find((x) => x.id === ed.dataset.flowEdge);
        openHandoff(edge.handoff);
      }
    });
    root.addEventListener("keydown", (ev) => {
      if (ev.key !== "Enter" && ev.key !== " ") return;
      const ed = ev.target.closest("g[data-flow-edge]");
      if (ed) {
        ev.preventDefault();
        openHandoff(ed.dataset.flowEdge);
      }
    });

    const highlight = (nodeId, edgeId) => {
      const active = new Set();
      if (edgeId) active.add(edgeId);
      if (nodeId) edges.filter((ed) => ed.source === nodeId || ed.target === nodeId).forEach((ed) => active.add(ed.id));
      root.querySelectorAll("[data-flow-edge]").forEach((el) => el.classList.toggle("highlight", active.has(el.dataset.flowEdge)));
      root.querySelectorAll("[data-flow-node]").forEach((el) => el.classList.toggle("selected", el.dataset.flowNode === nodeId));
    };
    let selection = null;
    const restore = () => {
      if (!selection) highlight(null, null);
      else if (selection.kind === "node" && !selection.handoff) highlight(selection.id, null);
      else highlight(null, selection.handoff);
    };
    root.addEventListener("pointerover", (ev) => {
      const n = ev.target.closest("[data-flow-node]");
      const ed = ev.target.closest("[data-flow-edge]");
      if (n) highlight(n.dataset.flowNode, null);
      else if (ed) highlight(null, ed.dataset.flowEdge);
      else restore();
    });
    root.addEventListener("pointerleave", restore);
    document.addEventListener("factory:selection", (ev) => { selection = ev.detail; restore(); });
  }

  for (const n of nodes) {
    const badge = root.querySelector('[data-flow-badge="' + n.id + '"]');
    if (!badge) continue;
    let text = "";
    if (["COS", "EL", "PRR"].includes(n.id)) {
      const b = latest?.bots?.find((x) => x.id === n.botId);
      text = b ? b.doing_now : "";
    } else if (n.id === "BCA") {
      text = latest ? (latest.cloud_agents || []).length + " active" : "—";
    }
    badge.textContent = text;
    badge.hidden = !text;
  }
}
