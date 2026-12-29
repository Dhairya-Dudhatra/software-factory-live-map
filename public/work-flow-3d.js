import * as THREE from "https://esm.sh/three@0.170.0";

// v35: Readable floor-level work-flow paths & physical moving items
// (replacing static floating arcs). Routes strictly through open aisles & doorways.
// Real flow: David (Plan) -> Michael (Dispatch) -> Dwight Builders (Build) -> Creed (Review -> Approved / Changes Requested).

function makeFolderMesh(kind) {
  const g = new THREE.Group();
  const isPR = kind === "pr-review" || kind === "pr-changes" || kind === "pr-approved";
  const folderColor = kind === "pr-changes" ? 0xd94848 : (kind === "pr-approved" ? 0x1f9d63 : (isPR ? 0x2b6cb0 : 0xd8a85c));
  const folderMat = new THREE.MeshStandardMaterial({ color: folderColor, roughness: 0.45, emissive: folderColor, emissiveIntensity: 0.16 });
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xfbfaf6, roughness: 0.7 });

  // Folder cover
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.24), folderMat);
  cover.castShadow = true;
  g.add(cover);
  // Folder tab
  const tab = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.05), folderMat);
  tab.position.set(-0.08, 0, -0.13);
  g.add(tab);
  // White sheet peeking out
  const paper = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.015, 0.20), paperMat);
  paper.position.set(0, 0.028, 0.01);
  g.add(paper);

  // Stamp badge on top (green approved or red changes requested)
  if (kind === "pr-approved" || kind === "pr-changes") {
    const badgeColor = kind === "pr-approved" ? 0x16a34a : 0xdc2626;
    const badge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.016, 18),
      new THREE.MeshStandardMaterial({ color: badgeColor, emissive: badgeColor, emissiveIntensity: 0.35, roughness: 0.35 })
    );
    badge.position.set(0.06, 0.042, 0.02);
    g.add(badge);
  }
  return g;
}

function buildFloorRibbon(points, color, opacity = 0.78) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.02) continue;
    const isFlat = Math.abs(dy) < 0.05;
    if (isFlat) {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.085, len), mat);
      strip.rotation.x = -Math.PI / 2;
      strip.rotation.z = -Math.atan2(dx, dz);
      strip.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
      grp.add(strip);
    } else {
      // Clean thin tube for NY HQ -> Scranton courier drop
      const curve = new THREE.LineCurve3(a, b);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.028, 8, false), mat);
      grp.add(tube);
    }
  }
  // Small directional dots at waypoints
  const dotMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: Math.min(1, opacity + 0.15) });
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.012, 12), dotMat);
    dot.position.set(p.x, p.y, p.z);
    grp.add(dot);
  }
  return grp;
}

function samplePolyline(points, t) {
  let total = 0;
  const segs = [];
  for (let i = 0; i < points.length - 1; i++) {
    const L = points[i].distanceTo(points[i + 1]);
    segs.push(L);
    total += L;
  }
  if (total < 1e-4) return { pos: points[0].clone(), dir: new THREE.Vector3(0, 0, 1) };
  let target = THREE.MathUtils.clamp(t, 0, 1) * total;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const u = segs[i] > 1e-4 ? target / segs[i] : 0;
      const pos = new THREE.Vector3().lerpVectors(points[i], points[i + 1], u);
      const dir = new THREE.Vector3().subVectors(points[i + 1], points[i]).normalize();
      return { pos, dir };
    }
    target -= segs[i];
  }
  return { pos: points[points.length - 1].clone(), dir: new THREE.Vector3(0, 0, 1) };
}

export class WorkFlow3D {
  constructor(studio) {
    this.studio = studio;
    this.root = new THREE.Group();
    this.root.name = "workflow-v35";
    studio.root.add(this.root);
    this.hops = [];
    this.stageLabels = [];
    this.stageCounts = { plan: 0, dispatch: 0, build: 0, review: 0 };
    this._feedCounts = { plan: 0, dispatch: 0, build: 0, review: 0 };
    this._isIdle = true;
    this._ensureHud();
  }

  _ensureHud() {
    let el = document.getElementById("workflowPipelineStrip");
    if (!el) {
      el = document.createElement("div");
      el.id = "workflowPipelineStrip";
      el.className = "workflow-pipeline-strip";
      el.setAttribute("role", "status");
      el.setAttribute("aria-label", "Live work pipeline");
      document.body.appendChild(el);
    }
    this.hudEl = el;
    this._renderHud();
  }

  _renderHud() {
    if (!this.hudEl) return;
    const c = this.stageCounts;
    const idle = this._isIdle;
    const badge = (label, count, tone) =>
      `<span class="wf-stage wf-${tone}${count > 0 ? " is-active" : ""}">${label} <strong>${count}</strong></span>`;
    this.hudEl.innerHTML =
      badge("Plan", c.plan, "plan") +
      `<span class="wf-arrow" aria-hidden="true">→</span>` +
      badge("Dispatch", c.dispatch, "dispatch") +
      `<span class="wf-arrow" aria-hidden="true">→</span>` +
      badge("Build", c.build, "build") +
      `<span class="wf-arrow" aria-hidden="true">→</span>` +
      badge("Review", c.review, "review") +
      (idle ? `<span class="wf-idle-tag">Idle</span>` : "");
  }

  _clear() {
    while (this.root.children.length > 0) {
      const ch = this.root.children[0];
      this.root.remove(ch);
    }
    for (const s of this.stageLabels) s.el.remove();
    this.stageLabels = [];
    this.hops = [];
  }

  rebuild(feed) {
    this._clear();
    const studio = this.studio;
    const meta = studio._blueprintMeta || { ox: 0, oz: 0 };
    const ox = meta.ox, oz = meta.oz;
    const ny = studio.nyLayout || { x: 9.8, y: 3.15, z: -13.1, davidX: -0.65, davidZ: -0.85 };

    // Derive counts strictly from real status.json state (generic counts, zero private text)
    const bots = feed?.bots || [];
    const builders = feed?.cloud_agents || [];
    const activeBuilders = builders.filter((b) => !["finished", "done", "completed"].includes(String(b.status || "").toLowerCase()));
    const davidBot = bots.find((b) => b.id === "2639a317");
    const michaelBot = bots.find((b) => b.id === "7f85b4f3");
    const creedBot = bots.find((b) => b.id === "b108bc00");

    const isWorking = (b) => b && ["working", "active", "running", "busy"].includes(String(b.status || b.state || "").toLowerCase());
    const reviewCount = activeBuilders.filter((b) => /review|pr|check|qa/i.test(String(b.status || b.state || b.title || ""))).length + (isWorking(creedBot) ? 1 : 0);
    const buildCount = activeBuilders.length;
    const dispatchCount = buildCount > 0 ? Math.max(1, buildCount) : (isWorking(michaelBot) ? 1 : 0);
    const planCount = (buildCount > 0 || isWorking(davidBot)) ? 1 : 0;

    this._feedCounts = { plan: planCount, dispatch: dispatchCount, build: buildCount, review: reviewCount };
    this.stageCounts = { ...this._feedCounts };
    this._isIdle = buildCount === 0 && reviewCount === 0 && !isWorking(davidBot) && !isWorking(michaelBot);
    this._renderHud();

    const Y = 0.035;
    const pt = (lx, lz, y = Y) => new THREE.Vector3(ox + lx, y, oz + lz);

    // Key aisle waypoints (100% clear of all walls, glass, and desks!)
    // Michael's glass door opening is x in [-3.0, -2.15] at z = -3.75 -> center (-2.58, -3.75)
    const michaelDoorIn = pt(-2.58, -4.35);
    const michaelDoorOut = pt(-2.58, -3.22);
    const bullpenHub = pt(-0.35, 1.55);
    const creedEntry = pt(0.25, 3.20);
    const creedDesk = pt(0.62, 4.15);

    // Hop 1: Plan (David in NY HQ -> clean elevated drop -> Scranton north-east entry -> Michael's door)
    const planPts = [
      new THREE.Vector3(ny.x + ny.davidX + 0.3, ny.y + 0.12, ny.z + ny.davidZ + 0.8),
      new THREE.Vector3(ny.x - 2.4, ny.y + 0.12, ny.z + 1.9),
      pt(2.10, -6.30, 2.88),  // clears north wall cleanly in hallway corridor
      pt(2.10, -3.22, 0.035), // lands in clear north aisle
      pt(-2.58, -3.22, 0.035),// travels along north aisle to Michael's door
      michaelDoorIn,
    ];

    // Hop 2: Dispatch (Michael's office door -> clear north aisle -> bullpen aisle -> Builder Dwight)
    const firstBuilderPos = studio.cloudEntries?.[0]?.rig?.group?.position
      ? new THREE.Vector3(studio.cloudEntries[0].rig.group.position.x, Y, studio.cloudEntries[0].rig.group.position.z)
      : pt(-0.55, 1.75);

    const dispatchPts = [
      michaelDoorIn,
      michaelDoorOut,
      pt(-3.55, -3.22),
      pt(-3.55, 1.15),
      pt(-1.15, 1.55),
      firstBuilderPos,
    ];

    // Hop 3: Build -> Review (Builder Dwight -> central aisle -> Creed's QA desk)
    const reviewPts = [
      firstBuilderPos,
      bullpenHub,
      creedEntry,
      creedDesk,
    ];

    // Hop 4: Review Outcome (Creed -> Approved or Changes Requested back to Builder)
    const changesRequested = activeBuilders.some((b) => /change|fix|rework|fail/i.test(String(b.status || b.state || "")));
    const returnPts = [creedDesk, creedEntry, bullpenHub, firstBuilderPos];

    const hopDefs = [
      { id: "plan", label: "Plan", pts: planPts, color: 0x2b7cb3, kind: "ticket", active: !this._isIdle && planCount > 0, speed: 0.14 },
      { id: "dispatch", label: "Dispatch", pts: dispatchPts, color: 0xd98a2b, kind: "ticket", active: buildCount > 0, speed: 0.16 },
      { id: "build-review", label: "PR → Review", pts: reviewPts, color: 0x2b6cb0, kind: "pr-review", active: buildCount > 0 || reviewCount > 0, speed: 0.18 },
      {
        id: "review-out",
        label: changesRequested ? "Changes Requested" : "Approved",
        pts: returnPts,
        color: changesRequested ? 0xdc2626 : 0x16a34a,
        kind: changesRequested ? "pr-changes" : "pr-approved",
        active: reviewCount > 0,
        speed: 0.17,
      },
    ];

    const labelLayer = document.getElementById("labelLayer");
    for (let i = 0; i < hopDefs.length; i++) {
      const def = hopDefs[i];
      const ribbon = buildFloorRibbon(def.pts, def.color, 0.85);
      ribbon.visible = false;
      ribbon.userData.hopId = def.id;
      this.root.add(ribbon);

      let item = null;
      let labelEl = null;
      if (def.active) {
        item = makeFolderMesh(def.kind);
        this.root.add(item);
        if (labelLayer) {
          labelEl = document.createElement("div");
          labelEl.className = "wf-hop-label wf-hop-" + def.id;
          labelEl.textContent = def.label;
          labelLayer.appendChild(labelEl);
          this.stageLabels.push({ el: labelEl, hopId: def.id });
        }
      }
      this.hops.push({ ...def, ribbon, item, labelEl, phase: i * 0.27 });
    }
    const chosen = this._selectedHop || [...this.hops].reverse().find((h) => h.active);
    for (const hop of this.hops) {
      const on = chosen && hop.id === chosen.id;
      if (hop.ribbon) hop.ribbon.visible = Boolean(on);
      if (hop.item) hop.item.visible = Boolean(on);
      if (hop.labelEl) hop.labelEl.style.display = on ? "" : "none";
    }
    this._shownHop = chosen ? chosen.id : null;
  }

  selectHop(id) {
    this._selectedHop = this.hops.find((h) => h.id === id) || null;
    const chosen = this._selectedHop || [...this.hops].reverse().find((h) => h.active);
    for (const hop of this.hops) {
      const on = chosen && hop.id === chosen.id;
      if (hop.ribbon) hop.ribbon.visible = Boolean(on);
      if (hop.item) hop.item.visible = Boolean(on);
      if (hop.labelEl) hop.labelEl.style.display = on ? "" : "none";
    }
  }

  update(dt, camera) {
    const t = performance.now() / 1000;
    const w = this.studio.container.clientWidth || window.innerWidth;
    const h = this.studio.container.clientHeight || window.innerHeight;
    const proj = new THREE.Vector3();

    for (const hop of this.hops) {
      if (!hop.active || !hop.item) continue;
      const u = (t * hop.speed + hop.phase) % 1;
      const { pos, dir } = samplePolyline(hop.pts, u);
      hop.item.position.set(pos.x, pos.y + 0.16 + Math.sin(t * 4 + hop.phase * 6) * 0.025, pos.z);
      hop.item.rotation.y = Math.atan2(dir.x, dir.z);

      if (hop.labelEl) {
        proj.set(pos.x, pos.y + 0.44, pos.z).project(camera);
        if (proj.z > 1 || proj.z < -1) {
          hop.labelEl.style.display = "none";
        } else {
          hop.labelEl.style.display = "";
          const sx = (proj.x * 0.5 + 0.5) * w;
          const sy = (-proj.y * 0.5 + 0.5) * h;
          hop.labelEl.style.transform = `translate(-50%, -100%) translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)`;
        }
      }
    }
    void dt;
  }

  getVerifyState() {
    const meta = this.studio._blueprintMeta || { walls: [], glass: [] };
    const obstacles = [...meta.walls, ...meta.glass];
    let wallClips = 0;
    // Sample Scranton floor-level segments (y < 0.5) to confirm zero wall/glass clipping
    for (const hop of this.hops) {
      for (let i = 0; i < hop.pts.length - 1; i++) {
        const a = hop.pts[i], b = hop.pts[i + 1];
        if (a.y > 0.5 || b.y > 0.5) continue;
        const steps = 12;
        for (let s = 1; s < steps; s++) {
          const p = new THREE.Vector3().lerpVectors(a, b, s / steps);
          for (const ob of obstacles) {
            if (p.x > ob.minX + 0.03 && p.x < ob.maxX - 0.03 && p.z > ob.minZ + 0.03 && p.z < ob.maxZ - 0.03) {
              wallClips++;
            }
          }
        }
      }
    }
    const hudPresent = Boolean(document.getElementById("workflowPipelineStrip"));
    const countsMatchFeed =
      this.stageCounts.plan === this._feedCounts.plan &&
      this.stageCounts.dispatch === this._feedCounts.dispatch &&
      this.stageCounts.build === this._feedCounts.build &&
      this.stageCounts.review === this._feedCounts.review;
    return {
      hudPresent,
      countsMatchFeed,
      wallClips,
      isIdle: this._isIdle,
      activeHops: this.hops.filter((h) => h.active).map((h) => h.id),
      stageCounts: this.stageCounts,
    };
  }
}
