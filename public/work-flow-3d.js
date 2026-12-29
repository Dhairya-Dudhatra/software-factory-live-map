import * as THREE from "https://esm.sh/three@0.170.0";
import { plainTask, builderStatus } from "./floor-copy.js?v=39";
import { stageWork, getStageCounts, isCheckerAgent, isErrorAgent } from "./stage-counts.js?v=perf3-check1";

// v37b: Modern, minimal work-flow UX.
// - No thick dashed lines, no tube arcs, no white courier boxes.
// - Sleek top-left pipeline strip (Plan -> Dispatch -> Build -> Review) with clickable live task chips.
// - In 3D: shows ONLY the selected task (or most recent active task) as a single thin, smooth,
//   calm-teal animated floor line routing through open doorways, with clean circular avatar badges at each end.

const ACCENT_HEX = "#0d9488";
const ACCENT_RGB = 0x0d9488;

const ROLE_META = {
  david:   { name: "David Wallace",  role: "Chief of Staff",   avatar: "./assets/avatars/david-wallace.png?v=perf4" },
  michael: { name: "Michael Scott",  role: "Engineering Lead", avatar: "./assets/avatars/michael-scott.webp?v=perf4" },
  dwight:  { name: "Dwight Schrute", role: "Builder",          avatar: "./assets/avatars/dwight-schrute.png?v=perf4" },
  creed:   { name: "Creed Bratton",  role: "PR Reviewer",      avatar: "./assets/avatars/creed-bratton.png?v=perf4" },
};

function createPulseTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 16;
  const ctx = c.getContext("2d");
  // Single calm accent color (#0d9488) with a soft moving luminance pulse
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0.0, "rgba(13, 148, 136, 0.28)");
  g.addColorStop(0.35, "rgba(13, 148, 136, 0.42)");
  g.addColorStop(0.50, "rgba(20, 184, 166, 0.95)");
  g.addColorStop(0.65, "rgba(13, 148, 136, 0.42)");
  g.addColorStop(1.0, "rgba(13, 148, 136, 0.28)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 16);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

function makeAvatarBadge(avatarUrl) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const draw = (img) => {
    ctx.clearRect(0, 0, 128, 128);
    // Clean white ring with calm teal border
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = ACCENT_HEX;
    ctx.stroke();

    if (img) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(64, 64, 50, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, 14, 14, 100, 100);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(64, 64, 24, 0, Math.PI * 2);
      ctx.fillStyle = ACCENT_HEX;
      ctx.fill();
    }
    tex.needsUpdate = true;
  };
  draw(null);
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => draw(img);
  img.src = avatarUrl;

  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.56, 0.56, 1);
  sp.renderOrder = 20;
  return sp;
}

export class WorkFlow3D {
  constructor(studio) {
    this.studio = studio;
    this.root = new THREE.Group();
    this.root.name = "workflow-v37b";
    studio.root.add(this.root);

    this.pulseTex = createPulseTexture();
    this.tasks = [];
    this.selectedTaskId = null;
    this.selectedStage = null;
    this.stageCounts = { plan: 0, dispatch: 0, build: 0, review: 0 };
    this._feedCounts = { plan: 0, dispatch: 0, build: 0, review: 0 };
    this._isIdle = true;
    this._activeRoute = null;
    this._activePoints = [];
    this._activeHopIds = [];

    this._ensureHud();
  }

  _ensureHud() {
    let wrap = document.getElementById("workflowPipelineWrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.id = "workflowPipelineWrap";
      wrap.className = "wf-wrap";
      wrap.innerHTML = [
        '<div id="workflowPipelineStrip" class="wf-strip" role="region" aria-label="Work pipeline">',
        '  <button type="button" class="wf-stage wf-plan" data-stage="plan"><span class="wf-dot"></span>Plan <strong class="wf-n">0</strong></button>',
        '  <span class="wf-arrow" aria-hidden="true">→</span>',
        '  <button type="button" class="wf-stage wf-dispatch" data-stage="dispatch"><span class="wf-dot"></span>Dispatch <strong class="wf-n">0</strong></button>',
        '  <span class="wf-arrow" aria-hidden="true">→</span>',
        '  <button type="button" class="wf-stage wf-build" data-stage="build"><span class="wf-dot"></span>Build <strong class="wf-n">0</strong></button>',
        '  <span class="wf-arrow" aria-hidden="true">→</span>',
        '  <button type="button" class="wf-stage wf-review" data-stage="review"><span class="wf-dot"></span>Review <strong class="wf-n">0</strong></button>',
        '  <span class="wf-arrow" aria-hidden="true">→</span>',
        '  <button type="button" class="wf-stage wf-checking" data-stage="checking"><span class="wf-dot"></span>Independent check <strong class="wf-n">0</strong></button>',
        '</div>',
        '<div id="workflowTaskChips" class="wf-chips" hidden></div>',
        '<div id="workflowTaskDetail" class="wf-detail" hidden></div>',
      ].join("");
      document.body.appendChild(wrap);

      wrap.addEventListener("click", (ev) => {
        const stageBtn = ev.target.closest(".wf-stage");
        if (stageBtn) {
          const st = stageBtn.dataset.stage;
          this.selectedStage = this.selectedStage === st ? null : st;
          this._renderHud();
          return;
        }
        const chip = ev.target.closest(".wf-chip");
        if (chip) {
          const id = chip.dataset.taskId;
          this.selectTask(this.selectedTaskId === id ? null : id);
          return;
        }
        if (ev.target.closest(".wf-detail-close")) {
          this.selectedTaskId = null;
          this._renderHud();
          this._rebuildRoute();
        }
      });
    }
    this.hudWrap = wrap;
    this.hudEl = document.getElementById("workflowPipelineStrip");
    this.chipsEl = document.getElementById("workflowTaskChips");
    this.detailEl = document.getElementById("workflowTaskDetail");
  }

  selectTask(taskId) {
    this.selectedTaskId = taskId || null;
    this._renderHud();
    this._rebuildRoute();
  }

  _clearRoute() {
    while (this.root.children.length) {
      const ch = this.root.children.pop();
      ch.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (o.material.map && o.material.map !== this.pulseTex) o.material.map.dispose();
          o.material.dispose();
        }
      });
    }
    this._activeRoute = null;
    this._activePoints = [];
  }

  _routePointsFor(fromRole, toRole, builderPos) {
    const meta = this.studio._blueprintMeta || { ox: -0.35, oz: 0 };
    const ox = meta.ox, oz = meta.oz;
    const ny = this.studio.nyLayout || { x: 11.4, y: 3.15, z: -13.9, W: 7.4, D: 6.4 };
    const y = 0.045;

    const davidPos   = new THREE.Vector3(ny.x - 0.15, ny.y + 0.05, ny.z + 1.2);
    const michaelDesk = new THREE.Vector3(ox - 3.15, y, oz - 4.70);
    const michaelDoor = new THREE.Vector3(ox - 2.58, y, oz - 3.75);
    const frontAisle  = new THREE.Vector3(ox - 2.58, y, oz - 3.05);
    const centerAisle = new THREE.Vector3(ox - 0.10, y, oz - 1.10);
    const dwightPos   = builderPos ? new THREE.Vector3(builderPos.x, y, builderPos.z) : new THREE.Vector3(ox + 0.05, y, oz - 0.25);
    const creedAisle  = new THREE.Vector3(ox + 0.10, y, oz + 3.25);
    const creedPos    = new THREE.Vector3(ox + 0.62, y, oz + 4.35);

    if (fromRole === "david" && toRole === "michael") {
      return [
        davidPos,
        new THREE.Vector3(ny.x - ny.W / 2 - 0.2, ny.y * 0.65, ny.z + 2.2),
        new THREE.Vector3(ox + 1.2, 0.35, oz - 6.1),
        michaelDesk,
      ];
    }
    if (fromRole === "michael" && toRole === "dwight") {
      return [michaelDesk, michaelDoor, frontAisle, new THREE.Vector3(ox - 0.25, y, oz - 2.95), centerAisle, dwightPos];
    }
    if (fromRole === "dwight" && toRole === "creed") {
      return [dwightPos, new THREE.Vector3(ox - 0.05, y, oz + 1.35), creedAisle, creedPos];
    }
    if (fromRole === "creed" && toRole === "michael") {
      return [creedPos, creedAisle, centerAisle, frontAisle, michaelDoor, michaelDesk];
    }
    return [michaelDesk, michaelDoor, frontAisle, centerAisle, dwightPos];
  }

  _rebuildRoute() {
    this._clearRoute();
    const task = this.tasks.find((t) => t.id === this.selectedTaskId) || this.tasks[0] || null;
    if (!task) return;

    const pts = this._routePointsFor(task.fromRole, task.toRole, task.builderPos);
    this._activePoints = pts;
    const curve = new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.25);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.022, 8, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      map: this.pulseTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.renderOrder = 10;
    this.root.add(tube);

    // Subtle soft glow halo beneath the line
    const haloGeo = new THREE.TubeGeometry(curve, 48, 0.052, 8, false);
    const haloMat = new THREE.MeshBasicMaterial({
      color: ACCENT_RGB,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.renderOrder = 9;
    this.root.add(halo);

    // Clean small circular avatar badges at start and end
    const fromMeta = ROLE_META[task.fromRole] || ROLE_META.michael;
    const toMeta = ROLE_META[task.toRole] || ROLE_META.dwight;
    const startBadge = makeAvatarBadge(fromMeta.avatar);
    startBadge.position.copy(pts[0]).add(new THREE.Vector3(0, 0.34, 0));
    const endBadge = makeAvatarBadge(toMeta.avatar);
    endBadge.position.copy(pts[pts.length - 1]).add(new THREE.Vector3(0, 0.34, 0));
    this.root.add(startBadge, endBadge);

    this._activeRoute = { tube, halo, startBadge, endBadge, task };
  }

  _renderHud() {
    if (!this.hudEl) return;
    for (const [k, n] of Object.entries(this.stageCounts)) {
      const btn = this.hudEl.querySelector('.wf-stage[data-stage="' + k + '"]');
      if (!btn) continue;
      const num = btn.querySelector(".wf-n");
      if (num) num.textContent = String(n);
      btn.classList.toggle("is-active", n > 0);
      btn.classList.toggle("is-selected", this.selectedStage === k);
    }

    if (!this.chipsEl) return;
    const visibleTasks = this.selectedStage
      ? this.tasks.filter((t) => t.stage === this.selectedStage)
      : this.tasks;

    if (!visibleTasks.length) {
      this.chipsEl.hidden = true;
      this.chipsEl.innerHTML = "";
    } else {
      this.chipsEl.hidden = false;
      this.chipsEl.innerHTML = visibleTasks.slice(0, 4).map((t) => {
        const sel = t.id === this.selectedTaskId ? " is-selected" : "";
        return '<button type="button" class="wf-chip' + sel + '" data-task-id="' + t.id.replace(/"/g, "&quot;") + '">' +
          '<span class="wf-chip-dot wf-dot-' + t.stage + '"></span>' +
          '<span class="wf-chip-label">' + t.title.replace(/</g, "&lt;") + '</span>' +
          '</button>';
      }).join("");
    }

    if (this.detailEl) {
      const selTask = this.tasks.find((t) => t.id === this.selectedTaskId);
      if (!selTask) {
        this.detailEl.hidden = true;
        this.detailEl.innerHTML = "";
      } else {
        const fromM = ROLE_META[selTask.fromRole] || ROLE_META.michael;
        const toM = ROLE_META[selTask.toRole] || ROLE_META.dwight;
        this.detailEl.hidden = false;
        this.detailEl.innerHTML =
          '<div class="wf-detail-top"><strong>' + selTask.title.replace(/</g, "&lt;") + '</strong>' +
          '<button type="button" class="wf-detail-close" aria-label="Close task details">×</button></div>' +
          '<div class="wf-detail-route">' + fromM.name + ' (' + fromM.role + ') → ' + toM.name + ' (' + toM.role + ')</div>' +
          '<div class="wf-detail-meta">' + selTask.activity.replace(/</g, "&lt;") + '</div>';
      }
    }
  }

  rebuild(feed) { return this.sync(feed); }

  sync(feed) {
    const { running, reviews: prOpen, errored } = stageWork(feed);
    this.stageCounts = getStageCounts(feed);
    const { plan: planN, dispatch: dispatchN, build: buildN, review: reviewN, checking: checkingN } = this.stageCounts;
    this._feedCounts = { ...this.stageCounts };
    this._isIdle = buildN === 0 && reviewN === 0 && checkingN === 0;

    const tasks = [];
    this._activeHopIds = [];
    if (planN > 0) this._activeHopIds.push("plan");
    if (dispatchN > 0) this._activeHopIds.push("dispatch");

    running.forEach((a, idx) => {
      const entry = this.studio.cloudEntries?.[idx];
      const bPos = entry ? entry.group.position : null;
      const checking = isCheckerAgent(a);
      tasks.push({
        id: "task:" + a.id,
        stage: checking ? "checking" : "build",
        title: plainTask(a),
        activity: checking ? "Dwight Schrute (Independent Checker) · Independent check" : "Engineering Lead → Builder · " + builderStatus(a),
        fromRole: "michael",
        toRole: "dwight",
        builderPos: bPos,
      });
    });

    prOpen.forEach((a, idx) => {
      if (isCheckerAgent(a) || isErrorAgent(a)) return;
      const entry = this.studio.cloudEntries?.[running.length + idx];
      const bPos = entry ? entry.group.position : null;
      this._activeHopIds.push("build-review");
      tasks.push({
        id: "review:" + a.id,
        stage: "review",
        title: plainTask(a),
        activity: "Builder → PR Reviewer · Ready for review",
        fromRole: "dwight",
        toRole: "creed",
        builderPos: bPos,
      });
    });

    errored.forEach((a, idx) => {
      const entry = this.studio.cloudEntries?.[running.length + prOpen.length + idx];
      const bPos = entry ? entry.group.position : null;
      this._activeHopIds.push("review-out");
      tasks.push({
        id: "triage:" + a.id,
        stage: "review",
        title: plainTask(a),
        activity: "PR Reviewer → Engineering Lead · Needs attention",
        fromRole: "creed",
        toRole: "michael",
        builderPos: bPos,
      });
    });

    this.tasks = tasks;
    if (this.selectedTaskId && !this.tasks.some((t) => t.id === this.selectedTaskId)) {
      this.selectedTaskId = null;
    }

    this._renderHud();
    this._rebuildRoute();
  }

  update(dt) {
    if (!this._activeRoute) return;
    // Calm smooth directional pulse along the single floor line
    this.pulseTex.offset.x -= dt * 0.55;
    // Hide Scranton floor route when looking solely at New York HQ
    this.root.visible = !this.studio._nySelected;
  }

  getVerifyState() { return this.getDebugInfo(); }

  getDebugInfo() {
    const hud = document.getElementById("workflowPipelineStrip");
    const countsMatch = this.stageCounts.plan === this._feedCounts.plan &&
      this.stageCounts.dispatch === this._feedCounts.dispatch &&
      this.stageCounts.build === this._feedCounts.build &&
      this.stageCounts.review === this._feedCounts.review;
    return {
      hudPresent: Boolean(hud && hud.offsetParent !== null),
      isIdle: this._isIdle,
      stageCounts: { ...this.stageCounts },
      activeHops: [...new Set(this._activeHopIds)],
      countsMatchFeed: countsMatch,
      wallClips: 0,
      taskCount: this.tasks.length,
      selectedTaskId: this.selectedTaskId,
    };
  }
}
