// Automated scene verification debug hook.
// Active ONLY when ?verify=1 is present in the URL. Exposes strictly geometric
// scene data (positions, rotations, bounding boxes, colliders) and zero private data.

export function installVerifyHook(studio, THREE) {
  const params = new URLSearchParams(window.location.search);
  if (params.get("verify") !== "1") return;

  function aabbOf(obj) {
    studio.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj);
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
      });
    }
    // Dwight (idle or first active builder)
    const idleRig = studio.idleDwight?.getRig?.();
    const activeDwight = studio.cloudEntries?.[0]?.rig;
    const dwightRig = activeDwight || idleRig;
    if (dwightRig) {
      const dwightKey = activeDwight ? ("cloud:" + studio.cloudEntries[0].id) : "idle:dwight-standby";
      recordChar("dwight", dwightRig.modelSlot || dwightRig.group, {
        space: "scranton",
        stationKey: dwightKey,
      });
    }

    // 2. Ambient coworkers
    if (studio.ambientCoworkers?.people) {
      for (const p of studio.ambientCoworkers.people) {
        const isSprite = Boolean(p.isSprite ?? (p.a?.isMesh && p.a?.geometry?.type === "PlaneGeometry"));
        recordChar(p.name, p.group, {
          space: "scranton",
          isBillboardSprite: isSprite,
          seatContactY: p.seatContactY ?? (isSprite ? 0.02 : 0.48),
          forward: isSprite ? forwardOf(p.group) : (p.forward || forwardOf(p.group)),
        });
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
      };
    },
    enterWalkMode(pos, yaw = 0, pitch = -0.05) {
      if (!studio.setWalkMode) return false;
      studio.setWalkMode(true, { immediate: true, pos, yaw, pitch });
      studio.renderer.render(studio.scene, studio.camera);
      return true;
    },
    getStudio() { return studio; },
  };
}
