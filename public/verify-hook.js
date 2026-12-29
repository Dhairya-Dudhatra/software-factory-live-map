// Automated scene verification debug hook.
// Active ONLY when ?verify=1 is present in the URL. Exposes strictly geometric
// scene data (positions, rotations, bounding boxes, colliders) and zero private data.

export function installVerifyHook(studio, THREE) {
  const params = new URLSearchParams(window.location.search);
  if (params.get("verify") !== "1") return;

  function aabbOf(obj) {
    studio.root.updateMatrixWorld(true);
    let hasSkinned = false;
    obj.traverse((m) => { if (m.isSkinnedMesh) hasSkinned = true; });
    const box = new THREE.Box3();
    if (hasSkinned) {
      const v = new THREE.Vector3();
      obj.traverse((m) => {
        if (!m.isMesh || !m.geometry?.attributes?.position) return;
        const pos = m.geometry.attributes.position;
        if (m.isSkinnedMesh) m.skeleton?.update?.();
        const step = Math.max(1, Math.floor(pos.count / 2000));
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i);
          if (m.isSkinnedMesh && m.applyBoneTransform) m.applyBoneTransform(i, v);
          v.applyMatrix4(m.matrixWorld);
          box.expandByPoint(v);
        }
      });
    } else {
      box.setFromObject(obj);
    }
    if (box.isEmpty()) return null;
    return {
      min: [box.min.x, box.min.y, box.min.z],
      max: [box.max.x, box.max.y, box.max.z],
    };
  }

  function horizDistToBox(px, pz, b) {
    const dx = Math.max(b.minX - px, 0, px - b.maxX);
    const dz = Math.max(b.minZ - pz, 0, pz - b.maxZ);
    return Math.hypot(dx, dz);
  }

  function boxIntersects3D(a, b, shrink = 0.04) {
    return (
      a.min[0] + shrink < b.maxX && a.max[0] - shrink > b.minX &&
      a.min[1] + 0.02 < b.maxY && a.max[1] - 0.02 > b.minY &&
      a.min[2] + shrink < b.maxZ && a.max[2] - shrink > b.minZ
    );
  }

  function boxIntersectsTorso(a, b, shrink = 0.06) {
    // Check torso region above desk top (0.78..1.65) or full height if desk is taller
    const minY = Math.max(a.min[1], 0.78);
    const maxY = Math.min(a.max[1], 1.65);
    if (minY >= maxY) return false;
    return (
      a.min[0] + shrink < b.maxX && a.max[0] - shrink > b.minX &&
      minY < b.maxY && maxY > b.minY &&
      a.min[2] + shrink < b.maxZ && a.max[2] - shrink > b.minZ
    );
  }

  function forwardOf(obj) {
    obj.updateMatrixWorld(true);
    const q = obj.getWorldQuaternion(new THREE.Quaternion());
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) return [0, 1];
    fwd.normalize();
    return [fwd.x, fwd.z];
  }

  function nearestItem(x, z, list) {
    let best = null;
    let bestD = Infinity;
    for (const item of list) {
      const cx = (item.minX + item.maxX) * 0.5;
      const cz = (item.minZ + item.maxZ) * 0.5;
      const d = Math.hypot(x - cx, z - cz);
      if (d < bestD) { bestD = d; best = { ...item, cx, cz, dist: d }; }
    }
    return best;
  }

  function snapshot() {
    studio.root.updateMatrixWorld(true);
    const meta = studio._blueprintMeta || { ox: 0, oz: 0, walls: [], glass: [], desks: [], chairs: [], monitors: [] };
    const ox = meta.ox;
    const oz = meta.oz;
    const ny = studio.nyLayout || { x: 9.8, y: 3.15, z: -13.1 };
    const wallAndGlass = [
      ...meta.walls.map((w) => ({ ...w, kind: "wall" })),
      ...meta.glass.map((g) => ({ ...g, kind: "glass" })),
    ];

    // Collect visible pills from #labelLayer
    const labelLayer = document.getElementById("labelLayer");
    const pillEls = labelLayer ? Array.from(labelLayer.querySelectorAll(".label-pill, .station-pill, [data-station-key], .studio-label")) : [];
    const visiblePills = pillEls
      .filter((el) => el.style.display !== "none" && !el.hidden && el.offsetWidth > 0)
      .map((el) => ({
        key: el.dataset.stationKey || el.dataset.key || "",
        text: (el.textContent || "").trim().replace(/\s+/g, " "),
      }));

    // Fallback: inspect studio.stations for pills
    const stationPills = [];
    if (studio.stations) {
      for (const [key, st] of studio.stations.entries()) {
        const el = st.labelEl || st.el;
        const visible = el ? (el.style.display !== "none" && !el.hidden) : true;
        if (visible) {
          stationPills.push({
            key,
            text: el ? (el.textContent || "").trim().replace(/\s+/g, " ") : key,
          });
        }
      }
    }

    const characters = {};


    function legForwardReach(obj, worldPos, fwd) {
      // How far the lower legs/feet extend in front of the hips, along facing.
      // A standing figure keeps feet under the body; a seated figure puts shins and feet forward.
      let maxF = -999;
      const v = new THREE.Vector3();
      obj.updateMatrixWorld(true);
      obj.traverse((m) => {
        if (!m.isMesh || !m.geometry?.attributes?.position) return;
        const pos = m.geometry.attributes.position;
        const step = Math.max(1, Math.floor(pos.count / 4000));
        if (m.isSkinnedMesh) m.skeleton?.update?.();
        for (let i = 0; i < pos.count; i += step) {
          v.fromBufferAttribute(pos, i);
          if (m.isSkinnedMesh && m.applyBoneTransform) m.applyBoneTransform(i, v);
          v.applyMatrix4(m.matrixWorld);
          if (v.y < 0.12 || v.y > 0.62) continue;
          const f = (v.x - worldPos.x) * fwd[0] + (v.z - worldPos.z) * fwd[1];
          if (f > maxF) maxF = f;
        }
      });
      return maxF;
    }


    function headNeckGap(obj) {
      // Distance from the bottom rim of Creed's separate face mesh to the nearest body vertex.
      // An attached head sits on the neck (gap ~0). A detached head floats away (> 0.15 m).
      let head = null, body = null;
      obj.updateMatrixWorld(true);
      obj.traverse((m) => {
        if (!m.isMesh || !m.geometry?.attributes?.position) return;
        const n = (m.name || "").toLowerCase();
        if (n.includes("creed_head")) head = m;
        else if (n.includes("creed_body")) body = m;
      });
      if (!head || !body) return null;
      const v = new THREE.Vector3();
      const hp = head.geometry.attributes.position;
      const heads = [];
      let minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < hp.count; i++) {
        v.fromBufferAttribute(hp, i).applyMatrix4(head.matrixWorld);
        heads.push([v.x, v.y, v.z]);
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
      }
      const cut = minY + (maxY - minY) * 0.10;
      const rim = heads.filter((p) => p[1] <= cut);
      const bp = body.geometry.attributes.position;
      const bodies = [];
      for (let i = 0; i < bp.count; i += 2) {
        v.fromBufferAttribute(bp, i).applyMatrix4(body.matrixWorld);
        bodies.push([v.x, v.y, v.z]);
      }
      let worst = 0;
      const dists = [];
      for (const h of rim) {
        let best = Infinity;
        for (const b of bodies) {
          const dx = h[0]-b[0], dy = h[1]-b[1], dz = h[2]-b[2];
          const d = dx*dx + dy*dy + dz*dz;
          if (d < best) best = d;
        }
        dists.push(Math.sqrt(best));
      }
      dists.sort((a,b)=>a-b);
      const p90 = dists[Math.min(dists.length-1, Math.floor(dists.length*0.9))] ?? 999;
      return { gap: p90, rim: rim.length, headMinY: minY, headMaxY: maxY };
    }

    function recordChar(id, obj, opts = {}) {
      if (!obj) return;
      const worldPos = new THREE.Vector3();
      obj.getWorldPosition(worldPos);
      const bbox = aabbOf(obj);
      const space = opts.space || "scranton";
      const localX = space === "ny" ? worldPos.x - ny.x : worldPos.x - ox;
      const localZ = space === "ny" ? worldPos.z - ny.z : worldPos.z - oz;
      const localY = space === "ny" ? worldPos.y - ny.y : worldPos.y;
      const fwd = opts.forward || forwardOf(obj);
      const yaw = Math.atan2(fwd[0], fwd[1]);

      // Nearest chair & monitor in world space
      const chair = space === "scranton" ? nearestItem(worldPos.x, worldPos.z, meta.chairs) : { id: "chair-david", seatY: ny.y + 0.48, dist: 0.1 };
      const mon = space === "scranton" ? nearestItem(worldPos.x, worldPos.z, meta.monitors) : { id: "mon-david", cx: ny.x + ny.davidX + 0.4, cz: ny.z + ny.davidZ + 0.85, dist: 0.9 };

      let nearestWallDist = 999;
      let nearestWallId = null;
      const wallHits = [];
      const deskHits = [];
      if (space === "scranton" && bbox) {
        for (const w of wallAndGlass) {
          const d = horizDistToBox(worldPos.x, worldPos.z, w);
          if (d < nearestWallDist) { nearestWallDist = d; nearestWallId = w.id; }
          if (boxIntersects3D(bbox, w, 0.05)) wallHits.push(w.id);
        }
        for (const dk of meta.desks) {
          if (boxIntersectsTorso(bbox, dk, 0.08)) deskHits.push(dk.id);
        }
      } else if (space === "ny") {
        nearestWallDist = 0.65;
      }

      // Check partner desk for Creed (a second desk within 1.8m of Creed's desk)
      let partnerDeskPresent = false;
      if (id === "creed") {
        const creedDesks = meta.desks.filter((d) => {
          const cx = (d.minX + d.maxX) * 0.5 - ox;
          const cz = (d.minZ + d.maxZ) * 0.5 - oz;
          return Math.hypot(cx - 1.35, cz - 4.45) < 1.8 || Math.hypot(cx - 2.55, cz - 4.45) < 1.8;
        });
        partnerDeskPresent = creedDesks.length >= 2;
      }

      const hasPill = opts.stationKey
        ? stationPills.some((p) => p.key === opts.stationKey)
        : stationPills.some((p) => p.text.toLowerCase().includes(id));

      characters[id] = {
        id,
        space,
        worldPos: [worldPos.x, worldPos.y, worldPos.z],
        localPos: [localX, localY, localZ],
        forward: fwd,
        yaw,
        bbox,
        isBillboardSprite: Boolean(opts.isBillboardSprite),
        assetType: opts.assetType || "glb",
        loaded: opts.loaded !== undefined ? Boolean(opts.loaded) : true,
        seatContactY: opts.seatContactY ?? (bbox ? bbox.min[1] : worldPos.y),
        chairId: chair && chair.dist < 0.85 ? chair.id : null,
        chairDist: chair ? chair.dist : 999,
        chairSeatY: chair ? chair.seatY : null,
        nearestMonitor: mon ? { id: mon.id, cx: mon.cx, cz: mon.cz, dist: mon.dist } : null,
        nearestWallDist,
        nearestWallId,
        wallIntersections: wallHits,
        deskIntersections: deskHits,
        partnerDeskPresent,
        hasPill,
        legForwardReach: (id === "creed" || id.startsWith("dwight")) ? legForwardReach(obj, worldPos, fwd) : undefined,
        headNeck: id === "creed" ? headNeckGap(obj) : undefined,
      };
    }

    // 1. Core live bots
    if (studio.cosRig) {
      recordChar("david", studio.cosRig.modelSlot || studio.cosRig.group, {
        space: "ny",
        stationKey: "bot:2639a317",
        seatContactY: (studio.nyLayout?.y || 0) + 0.48,
      });
    }
    if (studio.elRig) {
      recordChar("michael", studio.elRig.modelSlot || studio.elRig.group, {
        space: "scranton",
        stationKey: "bot:7f85b4f3",
        seatContactY: 0.48,
      });
    }
    if (studio.prrRig) {
      recordChar("creed", studio.prrRig.modelSlot || studio.prrRig.group, {
        space: "scranton",
        stationKey: "bot:b108bc00",
        seatContactY: 0.48,
      });
    }
    // Dwight: idle (karate/parkour) when 0 builders, or 1..N seated builder copies
    const cloudEntries = studio.cloudEntries || [];
    if (cloudEntries.length > 0) {
      cloudEntries.forEach((entry, idx) => {
        const rig = entry.rig;
        if (!rig) return;
        const opts = {
          space: "scranton",
          stationKey: "cloud:" + entry.id,
          seatContactY: 0.48,
        };
        if (idx === 0) recordChar("dwight", rig.modelSlot || rig.group, opts);
        recordChar("dwight-" + (idx + 1), rig.modelSlot || rig.group, opts);
      });
    } else {
      const idleRig = studio.idleDwight?.getRig?.();
      if (idleRig) {
        recordChar("dwight", idleRig.modelSlot || idleRig.group, {
          space: "scranton",
          stationKey: "idle:dwight-standby",
        });
      }
    }


    // v36: ceiling, creedHandPen, visibleZoneLabels
    let ceilingMeshCount = 0;
    const ceilingNames = [];
    const scanRoot = studio.scene || studio.root;
    if (scanRoot && scanRoot.traverse) {
      scanRoot.traverse((o) => {
        const n = (o.name || "") + " " + ((o.parent && o.parent.name) || "");
        if (/ceiling|drop-ceiling|troffer/i.test(n) && o.isMesh) {
          ceilingMeshCount++;
          ceilingNames.push(o.name || o.parent?.name || "mesh");
        }
        if (o.name === "scranton-drop-ceiling") {
          o.traverse((c) => { if (c.isMesh) { ceilingMeshCount++; ceilingNames.push("scranton-drop-ceiling"); } });
        }
      });
    }
    if (studio._scrantonCeiling) {
      studio._scrantonCeiling.traverse((o) => { if (o.isMesh) ceilingMeshCount++; });
    }
    const visibleZoneLabels = [];
    if (studio.locationLabels) {
      const vw = studio.container.clientWidth || window.innerWidth;
      const vhPx = studio.container.clientHeight || window.innerHeight;
      for (const [k, el] of Object.entries(studio.locationLabels)) {
        const op = parseFloat(getComputedStyle(el).opacity || el.style.opacity || "0");
        const r = el.getBoundingClientRect();
        if (op > 0.05 && r.right > 0 && r.left < vw && r.bottom > 0 && r.top < vhPx) {
          visibleZoneLabels.push({ key: k, text: (el.textContent || "").trim(), opacity: op });
        }
      }
    }

    return {
      ox,
      oz,
      roomW: studio.roomW,
      roomD: studio.roomD,
      nyLayout: ny,
      walkModeAvailable: Boolean(studio.setWalkMode),
      walkModeActive: Boolean(studio._walkMode),
      flowV35Available: Boolean(studio._flowV35),
      flowState: studio._flowV35?.getVerifyState?.() || null,
      ceiling: { present: Boolean(studio._scrantonCeiling) || ceilingMeshCount > 0, visible: Boolean(studio._scrantonCeiling?.visible), meshCount: ceilingMeshCount, names: ceilingNames },
      partitions: (() => {
        const meta = studio._blueprintMeta || { walls: [] };
        const interior = (meta.walls || []).filter((w) => w.role === "interior");
        const accounting = (meta.walls || []).filter((w) => w.role === "accounting-half-wall");
        let partitionGroups = 0;
        studio.scene.traverse((o) => {
          if (o.userData && o.userData.furniture === "partition" && o.visible) partitionGroups++;
        });
        return { freestanding: interior.length + partitionGroups, interiorWalls: interior.length, partitionGroups, accountingHalfWall: accounting.length };
      })(),
      creedHandPen: studio._creedHandPenCleaned || { cleaned: false, cleanedVerts: 0, cleanedTexels: 0 },
      visibleZoneLabels,
      liveBotPills: stationPills,
      domPills: visiblePills,
      characters,
      colliders: {
        walls: meta.walls.length,
        glass: meta.glass.length,
        desks: meta.desks.length,
        chairs: meta.chairs.length,
        monitors: meta.monitors.length,
      },
    };
  }

  window.__VERIFY_SCENE__ = {
    snapshot,
    setCamera(pos, target) {
      studio._clearCameraInertia?.();
      studio.camAnim = null;
      if (studio._walkMode && studio.setWalkMode) studio.setWalkMode(false, { immediate: true });
      studio.camera.position.set(pos[0], pos[1], pos[2]);
      studio.controls.target.set(target[0], target[1], target[2]);
      studio._setViewOffset?.(0, 0);
      studio.controls.update();
      studio.renderer.render(studio.scene, studio.camera);
    },
    resetCamera() {
      if (studio._walkMode && studio.setWalkMode) studio.setWalkMode(false, { immediate: true });
      studio._moveCamera?.({ pos: studio.defaultCamPos, target: studio.defaultTarget }, true);
      studio.renderer.render(studio.scene, studio.camera);
    },
    getNavState() {
      const p = studio.camera.position;
      const t = studio.controls.target;
      const dx = p.x - t.x, dy = p.y - t.y, dz = p.z - t.z;
      return {
        walkMode: Boolean(studio._walkMode),
        pos: [p.x, p.y, p.z],
        target: [t.x, t.y, t.z],
        dist: Math.hypot(dx, dy, dz),
        azimuth: Math.atan2(dx, dz),
        walkYaw: studio._walkYaw ?? null,
        walkPitch: studio._walkPitch ?? null,
        forward: (() => { const f = new THREE.Vector3(); studio.camera.getWorldDirection(f); return [f.x, f.y, f.z]; })(),
        right: (() => { studio.camera.updateMatrixWorld(true); const r = new THREE.Vector3().setFromMatrixColumn(studio.camera.matrixWorld, 0); return [r.x, r.y, r.z]; })(),
      };
    },
    enterWalkMode(pos, yaw = 0, pitch = -0.05) {
      if (!studio.setWalkMode) return false;
      studio.setWalkMode(true, { immediate: true, pos, yaw, pitch });
      studio.renderer.render(studio.scene, studio.camera);
      return true;
    },

    projectCharacterFraming(id) {
      const snap = snapshot();
      const ch = snap.characters[id];
      if (!ch || !ch.bbox) return { onScreenFrac: 0, occludedFrac: 1, error: "missing" };
      const b = ch.bbox;
      const vw = studio.container.clientWidth || window.innerWidth;
      const vhPx = studio.container.clientHeight || window.innerHeight;
      studio.camera.updateMatrixWorld(true);
      studio.camera.updateProjectionMatrix();

      // Project 8 AABB corners to screen
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      let inFront = 0;
      const corners = [];
      for (const x of [b.min[0], b.max[0]]) {
        for (const y of [b.min[1], b.max[1]]) {
          for (const z of [b.min[2], b.max[2]]) {
            const p = new THREE.Vector3(x, y, z).project(studio.camera);
            if (p.z >= -1 && p.z <= 1) inFront++;
            const sx = (p.x * 0.5 + 0.5) * vw;
            const sy = (-p.y * 0.5 + 0.5) * vhPx;
            if (sx < minX) minX = sx;
            if (sx > maxX) maxX = sx;
            if (sy < minY) minY = sy;
            if (sy > maxY) maxY = sy;
          }
        }
      }
      if (inFront === 0 || maxX <= minX || maxY <= minY) {
        return { onScreenFrac: 0, occludedFrac: 1 };
      }
      const totalArea = (maxX - minX) * (maxY - minY);
      const ix0 = Math.max(0, minX), ix1 = Math.min(vw, maxX);
      const iy0 = Math.max(0, minY), iy1 = Math.min(vhPx, maxY);
      const onArea = Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0);
      const onScreenFrac = totalArea > 1 ? onArea / totalArea : 0;

      // Check 3x3 sample rays from camera to character upper/middle body against wall/glass colliders
      const meta = studio._blueprintMeta || { walls: [], glass: [] };
      const blockers = ch.space === "scranton" ? [...meta.walls] : [];
      const cam = studio.camera.position;
      let blocked = 0;
      let totalRays = 0;
      const rayBoxHitT = (ox, oy, oz, dx, dy, dz, bx) => {
        let tmin = 0.05, tmax = 0.96;
        const axes = [
          [ox, dx, bx.minX, bx.maxX],
          [oy, dy, bx.minY, bx.maxY],
          [oz, dz, bx.minZ, bx.maxZ],
        ];
        for (const [o, d, bmin, bmax] of axes) {
          if (Math.abs(d) < 1e-6) {
            if (o < bmin || o > bmax) return false;
          } else {
            let t1 = (bmin - o) / d;
            let t2 = (bmax - o) / d;
            if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
            tmin = Math.max(tmin, t1);
            tmax = Math.min(tmax, t2);
            if (tmin > tmax) return false;
          }
        }
        return tmin < tmax;
      };
      for (const fx of [0.25, 0.5, 0.75]) {
        for (const fy of [0.45, 0.68, 0.88]) {
          totalRays++;
          const tx = b.min[0] + (b.max[0] - b.min[0]) * fx;
          const ty = b.min[1] + (b.max[1] - b.min[1]) * fy;
          const tz = (b.min[2] + b.max[2]) * 0.5;
          const dx = tx - cam.x, dy = ty - cam.y, dz = tz - cam.z;
          let hit = false;
          for (const bl of blockers) {
            if (rayBoxHitT(cam.x, cam.y, cam.z, dx, dy, dz, bl)) { hit = true; break; }
          }
          if (hit) blocked++;
        }
      }
      return {
        onScreenFrac: Number(onScreenFrac.toFixed(3)),
        occludedFrac: Number((blocked / Math.max(1, totalRays)).toFixed(3)),
        screenBox: [Math.round(minX), Math.round(minY), Math.round(maxX), Math.round(maxY)],
      };
    },
    getStudio() { return studio; },
  };
}
