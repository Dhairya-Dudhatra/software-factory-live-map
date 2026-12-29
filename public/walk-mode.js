import * as THREE from "https://esm.sh/three@0.170.0";

// v35: First-person Walk Mode inside Scranton & New York Corporate HQ.
// Pointer-only navigation (drag to look, click floor to walk, scroll to move) + WASD/arrows,
// with smooth axis-separated wall/glass/desk collision and floor cursor ring.

const EYE_H = 1.62;
const PLAYER_R = 0.28;
const WALK_SPEED = 3.5; // m/s
const LOOK_SENS = 0.0030;
const PITCH_MIN = -0.62;
const PITCH_MAX = 0.50;

export function installWalkMode(studio) {
  const dom = studio.renderer.domElement;
  const raycaster = new THREE.Raycaster();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const pointerNdc = new THREE.Vector2();
  const hitPt = new THREE.Vector3();

  // Floor cursor ring (glowing teal Matterport/Street-View style ring)
  const cursorGroup = new THREE.Group();
  cursorGroup.visible = false;
  cursorGroup.renderOrder = 5;
  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.25, 32),
    new THREE.MeshBasicMaterial({ color: 0x16a394, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
  );
  outerRing.rotation.x = -Math.PI / 2;
  const innerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.06, 0.10, 24),
    new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
  );
  innerRing.rotation.x = -Math.PI / 2;
  cursorGroup.add(outerRing, innerRing);
  studio.root.add(cursorGroup);

  // Target marker ring (briefly shown where you clicked to walk)
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.14, 0.21, 28),
    new THREE.MeshBasicMaterial({ color: 0x0d9488, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false })
  );
  targetRing.rotation.x = -Math.PI / 2;
  targetRing.visible = false;
  studio.root.add(targetRing);

  // Walk state on studio
  studio._walkMode = false;
  studio._walkZone = "scranton"; // "scranton" | "ny"
  studio._walkPos = new THREE.Vector3(0, EYE_H, 0);
  studio._walkYaw = 1.25;
  studio._walkPitch = -0.05;
  studio._walkTarget = null;     // { x, z, lookAt?: THREE.Vector3 }
  studio._walkVel = new THREE.Vector3();
  studio._walkKeys = new Set();
  studio._walkDrag = null;
  if (studio._walkTransition) { studio._walkTransition = null; studio.camera.fov = 32; studio.camera.updateProjectionMatrix(); }

  function getColliders() {
    const meta = studio._blueprintMeta;
    if (!meta) return [];
    return [...meta.walls, ...meta.glass, ...meta.desks];
  }

  function isBlocked(x, z, zone = studio._walkZone) {
    if (zone === "ny") {
      const ny = studio.nyLayout;
      if (!ny) return false;
      const hw = ny.W / 2 - 0.55;
      const hd = ny.D / 2 - 0.55;
      if (x < ny.x - hw || x > ny.x + hw || z < ny.z - hd || z > ny.z + hd) return true;
      // Avoid David's desk center
      const ddx = x - (ny.x - 0.15);
      const ddz = z - (ny.z + 0.05);
      if (Math.abs(ddx) < 1.05 && Math.abs(ddz) < 0.55) return true;
      return false;
    }
    const meta = studio._blueprintMeta;
    if (!meta) return false;
    const minX = meta.ox - 6.9 + 0.44;
    const maxX = meta.ox + 6.9 - 0.44;
    const minZ = meta.oz - 6.3 + 0.44;
    const maxZ = meta.oz + 6.3 - 0.44;
    if (x < minX || x > maxX || z < minZ || z > maxZ) return true;
    const colliders = getColliders();
    for (let i = 0; i < colliders.length; i++) {
      const b = colliders[i];
      if (b.maxY < 0.25) continue;
      if (x + PLAYER_R > b.minX && x - PLAYER_R < b.maxX && z + PLAYER_R > b.minZ && z - PLAYER_R < b.maxZ) {
        return true;
      }
    }
    return false;
  }

  function clampToWalkable(x, z, zone = studio._walkZone) {
    if (!isBlocked(x, z, zone)) return { x, z, ok: true };
    for (const r of [0.22, 0.42, 0.65]) {
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const tx = x + Math.cos(ang) * r;
        const tz = z + Math.sin(ang) * r;
        if (!isBlocked(tx, tz, zone)) return { x: tx, z: tz, ok: true };
      }
    }
    return { x, z, ok: false };
  }


  function planPath(sx, sz, gx, gz) {
    const step = 0.20;
    const key = (ix, iz) => ix + "," + iz;
    const start = { ix: Math.round(sx / step), iz: Math.round(sz / step) };
    const goal = { ix: Math.round(gx / step), iz: Math.round(gz / step) };
    const open = [{ ...start, g: 0, f: 0 }];
    const came = new Map();
    const best = new Map([[key(start.ix, start.iz), 0]]);
    const h = (a, b) => Math.hypot(a.ix - b.ix, a.iz - b.iz);
    let found = null;
    let guard = 0;
    while (open.length && guard++ < 12000) {
      open.sort((a, b) => a.f - b.f);
      const cur = open.shift();
      if (cur.ix === goal.ix && cur.iz === goal.iz) { found = cur; break; }
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          if (!dx && !dz) continue;
          const nx = cur.ix + dx, nz = cur.iz + dz;
          const wx = nx * step, wz = nz * step;
          if (isBlocked(wx, wz)) continue;
          if (dx && dz && (isBlocked((cur.ix + dx) * step, cur.iz * step) || isBlocked(cur.ix * step, (cur.iz + dz) * step))) continue;
          const ng = cur.g + Math.hypot(dx, dz);
          const k = key(nx, nz);
          if (best.has(k) && best.get(k) <= ng) continue;
          best.set(k, ng);
          came.set(k, cur);
          open.push({ ix: nx, iz: nz, g: ng, f: ng + h({ ix: nx, iz: nz }, goal) });
        }
      }
    }
    if (!found) return null;
    const pts = [];
    let cur = found;
    while (cur) {
      pts.push({ x: cur.ix * step, z: cur.iz * step });
      cur = came.get(key(cur.ix, cur.iz));
    }
    pts.reverse();
    if (pts.length) pts[pts.length - 1] = { x: gx, z: gz };
    return pts;
  }
  studio._planWalkPath = planPath;
  studio._isWalkBlocked = isBlocked;
  studio._walkTo = (gx, gz) => {
    const safe = clampToWalkable(gx, gz);
    if (!safe.ok) return null;
    const path = planPath(studio._walkPos.x, studio._walkPos.z, safe.x, safe.z);
    if (!path || !path.length) return null;
    const first = path.length > 1 ? path[1] : path[0];
    studio._walkTarget = { x: first.x, z: first.z, lookAt: null, path, pathIndex: path.length > 1 ? 1 : 0 };
    return path;
  };

  function trySlideMove(dx, dz) {
    let nx = studio._walkPos.x;
    let nz = studio._walkPos.z;
    if (!isBlocked(nx + dx, nz)) {
      nx += dx;
    } else if (!isBlocked(nx + dx * 0.4, nz)) {
      nx += dx * 0.4;
    }
    if (!isBlocked(nx, nz + dz)) {
      nz += dz;
    } else if (!isBlocked(nx, nz + dz * 0.4)) {
      nz += dz * 0.4;
    }
    studio._walkPos.x = nx;
    studio._walkPos.z = nz;
  }

  function applyWalkCamera() {
    const pos = studio._walkPos;
    studio.camera.position.copy(pos);
    const cosP = Math.cos(studio._walkPitch);
    const dirX = Math.sin(studio._walkYaw) * cosP;
    const dirY = Math.sin(studio._walkPitch);
    const dirZ = Math.cos(studio._walkYaw) * cosP;
    const tgt = new THREE.Vector3(pos.x + dirX * 2.0, pos.y + dirY * 2.0, pos.z + dirZ * 2.0);
    studio.controls.target.copy(tgt);
    studio.camera.lookAt(tgt);
  }

  studio._restoreWalkCamera = function restoreWalkCamera() {
    if (!studio._walkMode) return;
    if (studio._walkTransition) {
      // Finish an interrupted entry so the first visible frame is at eye level.
      studio._walkTransition = null;
    }
    studio.camAnim = null;
    studio.controls.enabled = false;
    studio.camera.fov = 60;
    studio.camera.updateProjectionMatrix();
    applyWalkCamera();
    studio._setActiveCameraView?.("walk");
  };

  function updateWalkUI(active) {
    if (studio._scrantonCeiling) studio._scrantonCeiling.visible = !!active;
    const hint = document.getElementById("walkHintBar");
    if (hint) hint.hidden = !active;
    const walkBtn = document.querySelector('#cameraControls button[data-camera-view="walk"]');
    if (walkBtn) walkBtn.setAttribute("aria-pressed", active ? "true" : "false");
    document.body.classList.toggle("walk-mode-active", active);
    syncZoneVisibility(active);
    if (!active) {
      cursorGroup.visible = false;
      targetRing.visible = false;
    }
  }
  // v37c: while walking inside one office, hide the other diorama entirely.
  // Architecture batches and stray meshes share one snapshot of their visibility
  // before walking. Never record a visibility state already changed by walking.
  let walkVisibility = null;
  const hiddenStrays = new Set();

  function setZoneVisible(n, visible) {
    if (!walkVisibility.has(n)) walkVisibility.set(n, n.visible);
    n.visible = visible;
  }

  function syncZoneVisibility(active) {
    if (!active) {
      if (walkVisibility) {
        for (const [n, visible] of walkVisibility) {
          n.visible = visible;
          if (n.userData.v37cHidden) n.userData.v37cHidden = false;
        }
        walkVisibility = null;
      }
      hiddenStrays.clear();
      // Feed and camera state may change while the user is walking.
      if (studio.idleDwight && studio.idleDwight.root) studio.idleDwight.root.visible = Boolean(studio.idleDwight.active);
      if (studio._flowV35 && studio._flowV35.root) {
        studio._flowV35.root.visible = studio._flowV35._activeRoute ? !studio._nySelected : true;
      }
      if (studio.renderer) studio.renderer.shadowMap.needsUpdate = true;
      return;
    }
    if (!walkVisibility) walkVisibility = new Map();
    const ny = studio.scene.getObjectByName("New York Corporate HQ");
    const scrantonWalk = active && studio._walkZone !== "ny";
    const nyWalk = active && studio._walkZone === "ny";
    if (ny) setZoneVisible(ny, !scrantonWalk);
    // NY wall meshes are re-parented into cutaway groups, which toggle visibility every frame.
    studio.scene.traverse((n) => {
      if (n.name === "cutaway-ny-left" || n.name === "cutaway-ny-back") {
        if (scrantonWalk) { setZoneVisible(n, false); n.userData.v37cHidden = true; }
        else if (n.userData.v37cHidden) { n.userData.v37cHidden = false; n.visible = walkVisibility.get(n); }
      }
    });
    if (studio.cosRig && studio.cosRig.group) setZoneVisible(studio.cosRig.group, !scrantonWalk);
    const bp = studio.scene.getObjectByName("blueprint-scranton");
    if (bp) setZoneVisible(bp, !nyWalk);
    for (const gname of ["bullpenGroup", "cloudGroup"]) {
      if (studio[gname]) setZoneVisible(studio[gname], !nyWalk);
    }
    if (studio.idleDwight && studio.idleDwight.root) setZoneVisible(studio.idleDwight.root, !nyWalk);
    if (studio.ambientCoworkers && studio.ambientCoworkers.group) setZoneVisible(studio.ambientCoworkers.group, !nyWalk);
    if (studio.elRig && studio.elRig.group) setZoneVisible(studio.elRig.group, !nyWalk);
    if (studio.prrRig && studio.prrRig.group) setZoneVisible(studio.prrRig.group, !nyWalk);
    const arch = studio.architectureGroup;
    if (arch) {
      for (const ch of arch.children) {
        if (ch.name === "New York Corporate HQ") continue;
        if (ch.name === "cutaway-ny-left" || ch.name === "cutaway-ny-back") { setZoneVisible(ch, !scrantonWalk); continue; }
        // v37d: merged NY batches live beside the NY group. Keep them in NY walk, hide them in Scranton walk.
        setZoneVisible(ch, isOutsideScranton(ch) ? !scrantonWalk : !nyWalk);
      }
    }
    if (studio._flowV35 && studio._flowV35.root) setZoneVisible(studio._flowV35.root, !active);
    hideNyStrays(scrantonWalk);
  }

  // v37d: static batching merges NY props into meshes parented outside the NY group,
  // so hiding "New York Corporate HQ" leaves them visible above the Scranton back wall.
  // Hide every mesh whose bounds sit outside the Scranton room while walking Scranton.
  function isOutsideScranton(n) {
    if (n.userData.v37dOutside !== undefined) return n.userData.v37dOutside;
    const halfW = (studio.roomW || 13.8) / 2;
    const halfD = (studio.roomD || 12.6) / 2;
    const box = new THREE.Box3().setFromObject(n);
    if (box.isEmpty()) { n.userData.v37dOutside = false; return false; }
    const margin = 0.45;
    n.userData.v37dOutside = box.min.x > halfW + margin || box.max.x < -halfW - margin || box.min.z > halfD + margin || box.max.z < -halfD - margin;
    return n.userData.v37dOutside;
  }

  function hideNyStrays(scrantonWalk) {
    const halfW = (studio.roomW || 13.8) / 2;
    const halfD = (studio.roomD || 12.6) / 2;
    studio.scene.updateMatrixWorld(true);
    studio.scene.traverse((n) => {
      if (!n.isMesh || !n.geometry) return;
      if (n.userData.v37dOutside === undefined) {
        if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
        if (!n.geometry.boundingBox) { n.userData.v37dOutside = false; return; }
        const bb = n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld);
        const margin = 0.45;
        n.userData.v37dOutside = bb.min.x > halfW + margin || bb.max.x < -halfW - margin || bb.min.z > halfD + margin || bb.max.z < -halfD - margin;
      }
      if (!n.userData.v37dOutside) return;
      if (scrantonWalk) {
        setZoneVisible(n, false);
        hiddenStrays.add(n);
      } else if (hiddenStrays.has(n)) {
        n.visible = walkVisibility.get(n);
        hiddenStrays.delete(n);
      }
    });
  }
  studio._syncZoneVisibility = syncZoneVisibility;


  studio.setWalkMode = function setWalkMode(enabled, opts = {}) {
    const immediate = Boolean(opts.immediate);
    if (!enabled) {
      studio._walkMode = false;
      if (studio.camera.fov !== 32) {
        studio.camera.fov = 32;
        studio.camera.updateProjectionMatrix();
      }
      studio._walkTarget = null;
      if (studio._walkTransition) { studio._walkTransition = null; studio.camera.fov = 32; studio.camera.updateProjectionMatrix(); }
      studio._walkKeys.clear();
      studio.controls.enabled = true;
      updateWalkUI(false);
      if (!opts.keepCamera && !immediate) {
        studio._moveCamera({ pos: studio.defaultCamPos, target: studio.defaultTarget });
        studio._setActiveCameraView?.("overview");
      }
      return;
    }

    const meta = studio._blueprintMeta || { ox: 0, oz: 0 };
    const zone = opts.zone || "scranton";
    studio._walkZone = zone;
    studio._walkMode = true;
    studio._walkTarget = null;
    studio.camAnim = null;
    studio._clearCameraInertia?.();
    studio._setViewOffset?.(0, 0);
    studio.controls.enabled = false;

    let startX, startY, startZ, startYaw, startPitch;
    if (opts.pos) {
      [startX, startY, startZ] = opts.pos;
      startYaw = opts.yaw ?? 1.2;
      startPitch = opts.pitch ?? -0.05;
    } else if (zone === "ny" && studio.nyLayout) {
      const ny = studio.nyLayout;
      startX = ny.x + 1.25;
      startY = ny.y + EYE_H;
      startZ = ny.z + 1.35;
      startYaw = Math.atan2((ny.x + ny.davidX) - startX, (ny.z + ny.davidZ) - startZ);
      startPitch = -0.14;
    } else {
      // Clear open Scranton entry spot near Reception looking across the bullpen & Michael's office
      const safe = clampToWalkable(meta.ox - 0.15, meta.oz + 1.85, "scranton");
      startX = safe.x;
      startY = EYE_H;
      startZ = safe.z;
      startYaw = Math.PI; // open aisle facing the bullpen
      startPitch = -0.06;
    }

    studio._walkPos.set(startX, startY, startZ);
    studio._walkYaw = startYaw;
    studio._walkPitch = THREE.MathUtils.clamp(startPitch, PITCH_MIN, PITCH_MAX);
    studio._setActiveCameraView?.("walk");
    updateWalkUI(true);

    if (immediate) {
      if (studio._walkTransition) { studio._walkTransition = null; studio.camera.fov = 60; studio.camera.updateProjectionMatrix(); applyWalkCamera(); }
      studio.camera.fov = 60;
      studio.camera.updateProjectionMatrix();
      applyWalkCamera();
    } else {
      const cosP = Math.cos(studio._walkPitch);
      const toTarget = new THREE.Vector3(
        startX + Math.sin(studio._walkYaw) * cosP * 2.0,
        startY + Math.sin(studio._walkPitch) * 2.0,
        startZ + Math.cos(studio._walkYaw) * cosP * 2.0
      );
      studio._walkTransition = {
        fromPos: studio.camera.position.clone(),
        toPos: studio._walkPos.clone(),
        fromTarget: studio.controls.target.clone(),
        toTarget,
        fromFov: studio.camera.fov,
        toFov: 60,
        startTime: performance.now(),
        duration: 480,
      };
    }
  };

  studio.walkToCharacter = function walkToCharacter(key) {
    if (!studio._walkMode) return false;
    if (key === "bot:2639a317") {
      // David Wallace is in NY HQ: transition smoothly to NY HQ eye-level view facing him
      studio.setWalkMode(true, { zone: "ny" });
      return true;
    }
    const faceInfo = studio._characterFace?.(key);
    if (!faceInfo) return false;
    const { face, forward } = faceInfo;
    if (studio._walkZone !== "scranton") {
      studio.setWalkMode(true, { zone: "scranton", immediate: false });
    }
    const baseAng = Math.atan2(forward.x, forward.z);
    let best = null;
    for (const dist of [1.85, 1.45, 2.25]) {
      for (const off of [0, 0.4, -0.4, 0.85, -0.85, 1.35, -1.35, Math.PI]) {
        const a = baseAng + off;
        const tx = face.x + Math.sin(a) * dist;
        const tz = face.z + Math.cos(a) * dist;
        if (!isBlocked(tx, tz, "scranton")) {
          best = { x: tx, z: tz };
          break;
        }
      }
      if (best) break;
    }
    if (!best) return false;
    studio._walkTarget = { x: best.x, z: best.z, lookAt: face.clone() };
    targetRing.position.set(best.x, 0.025, best.z);
    targetRing.visible = true;
    return true;
  };

  studio.stepWalkForward = function stepWalkForward(dir) {
    if (!studio._walkMode) return;
    studio._walkTarget = null;
    const step = dir * 1.35;
    trySlideMove(Math.sin(studio._walkYaw) * step, Math.cos(studio._walkYaw) * step);
    applyWalkCamera();
  };

  // ---- Pointer & Keyboard Listeners (active only when studio._walkMode === true) ----
  function raycastFloor(clientX, clientY) {
    const rect = dom.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, studio.camera);
    const floorY = studio._walkZone === "ny" ? (studio.nyLayout?.y || 3.15) : 0;
    floorPlane.constant = -floorY;
    if (!raycaster.ray.intersectPlane(floorPlane, hitPt)) return null;
    return hitPt;
  }

  dom.addEventListener("pointerdown", (e) => {
    if (!studio._walkMode || e.button !== 0) return;
    if (studio._walkTransition) { studio._walkTransition = null; studio.camera.fov = 60; studio.camera.updateProjectionMatrix(); applyWalkCamera(); }
    studio._walkDrag = {
      id: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: 0,
    };
    dom.setPointerCapture?.(e.pointerId);
    dom.style.cursor = "grabbing";
  }, true);

  dom.addEventListener("pointermove", (e) => {
    if (!studio._walkMode) return;
    if (studio._walkDrag && studio._walkDrag.id === e.pointerId) {
      const dx = THREE.MathUtils.clamp(e.clientX - studio._walkDrag.lastX, -55, 55);
      const dy = THREE.MathUtils.clamp(e.clientY - studio._walkDrag.lastY, -55, 55);
      studio._walkDrag.lastX = e.clientX;
      studio._walkDrag.lastY = e.clientY;
      studio._walkDrag.moved += Math.hypot(dx, dy);
      if (studio._walkDrag.moved >= 4) {
        // Grab the scene, like Street View: the scene moves with the mouse or finger.
        studio._walkYaw += dx * LOOK_SENS;
        studio._walkPitch = THREE.MathUtils.clamp(studio._walkPitch + dy * LOOK_SENS, PITCH_MIN, PITCH_MAX);
        if (studio._walkTarget) studio._walkTarget.lookAt = null;
        applyWalkCamera();
      }
      return;
    }
    // Update floor cursor ring under pointer
    const pt = raycastFloor(e.clientX, e.clientY);
    if (pt) {
      const safe = clampToWalkable(pt.x, pt.z);
      if (safe.ok && Math.hypot(safe.x - pt.x, safe.z - pt.z) < 0.5) {
        const fy = studio._walkZone === "ny" ? (studio.nyLayout?.y || 3.15) : 0;
        cursorGroup.position.set(safe.x, fy + 0.025, safe.z);
        cursorGroup.visible = true;
        dom.style.cursor = "pointer";
        return;
      }
    }
    cursorGroup.visible = false;
    dom.style.cursor = "grab";
  }, true);

  dom.addEventListener("pointerup", (e) => {
    if (!studio._walkMode) return;
    e.stopImmediatePropagation();
    if (!studio._walkDrag || studio._walkDrag.id !== e.pointerId) return;
    const moved = studio._walkDrag.moved;
    studio._walkDrag = null;
    dom.releasePointerCapture?.(e.pointerId);
    dom.style.cursor = "grab";
    if (moved < 6) {
      // Short click -> walk smoothly to floor spot!
      const pt = raycastFloor(e.clientX, e.clientY);
      if (pt) {
        const safe = clampToWalkable(pt.x, pt.z);
        if (safe.ok && Math.hypot(safe.x - pt.x, safe.z - pt.z) < 0.65) {
          const path = planPath(studio._walkPos.x, studio._walkPos.z, safe.x, safe.z);
          if (path && path.length) {
            const first = path.length > 1 ? path[1] : path[0];
            studio._walkTarget = { x: first.x, z: first.z, lookAt: null, path, pathIndex: path.length > 1 ? 1 : 0 };
          }
          const fy = studio._walkZone === "ny" ? (studio.nyLayout?.y || 3.15) : 0;
          targetRing.position.set(safe.x, fy + 0.028, safe.z);
          targetRing.visible = true;
        }
      }
    }
  }, true);

  dom.addEventListener("wheel", (e) => {
    if (!studio._walkMode) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (studio._walkTransition) { studio._walkTransition = null; studio.camera.fov = 60; studio.camera.updateProjectionMatrix(); applyWalkCamera(); }
    studio._walkTarget = null;
    const scale = e.deltaMode === 1 ? 0.24 : 0.0085;
    const fwd = THREE.MathUtils.clamp(-e.deltaY * scale, -0.85, 0.85);
    const strafe = THREE.MathUtils.clamp(e.deltaX * scale * 0.75, -0.65, 0.65);
    const sinY = Math.sin(studio._walkYaw);
    const cosY = Math.cos(studio._walkYaw);
    // Forward is (sinY, cosY); right is (-cosY, sinY)
    trySlideMove(sinY * fwd - cosY * strafe, cosY * fwd + sinY * strafe);
    applyWalkCamera();
  }, { passive: false, capture: true });

  window.addEventListener("keydown", (e) => {
    if (!studio._walkMode) return;
    if (window.lbmShell && window.lbmShell.tab !== "floor") return;
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) return;
    if (e.key === "Escape") {
      studio.setWalkMode(false);
      return;
    }
    if (["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"].includes(e.code)) {
      studio._walkKeys.add(e.code);
      studio._walkTarget = null;
      if (!e.repeat) {
        const boost = 0.28;
        const sinY = Math.sin(studio._walkYaw);
        const cosY = Math.cos(studio._walkYaw);
        let fwd = 0, right = 0;
        if (e.code === "KeyW" || e.code === "ArrowUp") fwd = 1;
        if (e.code === "KeyS" || e.code === "ArrowDown") fwd = -1;
        if (e.code === "KeyD") right = 1;
        if (e.code === "KeyA") right = -1;
        if (e.code === "ArrowLeft") studio._walkYaw += 0.18;
        if (e.code === "ArrowRight") studio._walkYaw -= 0.18;
        if (fwd || right) trySlideMove((sinY * fwd - cosY * right) * boost, (cosY * fwd + sinY * right) * boost);
        applyWalkCamera();
      }
      if (studio._walkTransition) { studio._walkTransition = null; studio.camera.fov = 60; studio.camera.updateProjectionMatrix(); applyWalkCamera(); }
      e.preventDefault();
    }
  });

  window.addEventListener("keyup", (e) => {
    studio._walkKeys.delete(e.code);
  });

  // Per-frame update called from studio._animate()
  studio._updateWalkMode = function updateWalkMode(dt) {
    if (!studio._walkMode) return;
    const t = performance.now() / 1000;
    if (cursorGroup.visible) {
      const s = 1 + Math.sin(t * 4.2) * 0.07;
      cursorGroup.scale.set(s, 1, s);
    }

    // Smooth entry transition
    if (studio._walkTransition) {
      const tr = studio._walkTransition;
      const u = Math.min(1, (performance.now() - tr.startTime) / tr.duration);
      const e = 1 - Math.pow(1 - u, 3);
      studio.camera.position.lerpVectors(tr.fromPos, tr.toPos, e);
      if (studio._scrantonCeiling) studio._scrantonCeiling.visible = studio.camera.position.y < 2.55;
      studio.controls.target.lerpVectors(tr.fromTarget, tr.toTarget, e);
      studio.camera.fov = THREE.MathUtils.lerp(tr.fromFov ?? 32, tr.toFov ?? 60, e);
      studio.camera.updateProjectionMatrix();
      studio.camera.lookAt(studio.controls.target);
      if (u >= 1) {
        if (studio._walkTransition) { studio._walkTransition = null; studio.camera.fov = 60; studio.camera.updateProjectionMatrix(); applyWalkCamera(); }
        applyWalkCamera();
      }
      return;
    }

    const keys = studio._walkKeys;
    let fwd = 0, right = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) fwd += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) fwd -= 1;
    if (keys.has("KeyD")) right += 1;
    if (keys.has("KeyA")) right -= 1;
    let turn = 0;
    if (keys.has("ArrowLeft")) turn += 1;
    if (keys.has("ArrowRight")) turn -= 1;
    if (turn !== 0) {
      studio._walkYaw += turn * 1.85 * Math.min(dt, 0.12);
    }

    if (fwd !== 0 || right !== 0 || turn !== 0) {
      const len = Math.hypot(fwd, right) || 1;
      const boost = (keys.has("ShiftLeft") || keys.has("ShiftRight")) ? 1.55 : 1.0;
      const step = WALK_SPEED * boost * Math.min(dt, 0.12) / len;
      const sinY = Math.sin(studio._walkYaw);
      const cosY = Math.cos(studio._walkYaw);
      // Forward = (sinY, cosY), Right = (-cosY, sinY)
      if (fwd !== 0 || right !== 0) {
        trySlideMove((sinY * fwd - cosY * right) * step, (cosY * fwd + sinY * right) * step);
      }
      applyWalkCamera();
      return;
    }

    // Click-to-walk target
    if (studio._walkTarget) {
      const wt = studio._walkTarget;
      const dx = wt.x - studio._walkPos.x;
      const dz = wt.z - studio._walkPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.09 && wt.path && wt.pathIndex < wt.path.length - 1) {
        wt.pathIndex += 1;
        wt.x = wt.path[wt.pathIndex].x;
        wt.z = wt.path[wt.pathIndex].z;
      } else if (dist < 0.09) {
        if (wt.lookAt) {
          const lx = wt.lookAt.x - studio._walkPos.x;
          const ly = wt.lookAt.y - studio._walkPos.y;
          const lz = wt.lookAt.z - studio._walkPos.z;
          const targetYaw = Math.atan2(lx, lz);
          const targetPitch = THREE.MathUtils.clamp(Math.atan2(ly, Math.hypot(lx, lz)), PITCH_MIN, PITCH_MAX);
          let dyaw = targetYaw - studio._walkYaw;
          while (dyaw > Math.PI) dyaw -= Math.PI * 2;
          while (dyaw < -Math.PI) dyaw += Math.PI * 2;
          studio._walkYaw += dyaw * Math.min(1, dt * 8);
          studio._walkPitch += (targetPitch - studio._walkPitch) * Math.min(1, dt * 8);
          applyWalkCamera();
          if (Math.abs(dyaw) < 0.03) {
            studio._walkTarget = null;
            targetRing.visible = false;
          }
        } else {
          studio._walkTarget = null;
          targetRing.visible = false;
        }
      } else {
        const step = Math.min(dist, WALK_SPEED * Math.min(dt, 0.06));
        const prevX = studio._walkPos.x;
        const prevZ = studio._walkPos.z;
        trySlideMove((dx / dist) * step, (dz / dist) * step);
        const moved = Math.hypot(studio._walkPos.x - prevX, studio._walkPos.z - prevZ);
        if (wt.lookAt) {
          const lx = wt.lookAt.x - studio._walkPos.x;
          const lz = wt.lookAt.z - studio._walkPos.z;
          let dyaw = Math.atan2(lx, lz) - studio._walkYaw;
          while (dyaw > Math.PI) dyaw -= Math.PI * 2;
          while (dyaw < -Math.PI) dyaw += Math.PI * 2;
          studio._walkYaw += dyaw * Math.min(1, dt * 5);
        }
        applyWalkCamera();
        if (moved < 0.002) {
          // Hit an obstacle cleanly, stop walking
          studio._walkTarget = null;
          targetRing.visible = false;
        }
      }
    }
  };
}
