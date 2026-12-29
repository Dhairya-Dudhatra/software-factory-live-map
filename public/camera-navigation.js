// Camera navigation, portrait framing, and automatic architectural cutaways.
export function installCameraNavigation(Studio, THREE) {
  const P = Studio.prototype;
  const clamp = THREE.MathUtils.clamp;
  const UP = new THREE.Vector3(0, 1, 0);

  Object.assign(P, {
    _clearCameraInertia() {
      const c = this.controls;
      c._sphericalDelta?.set(0, 0, 0);
      c._panOffset?.set(0, 0, 0);
      c._scale = 1;
      this._wheelZoom = 0;
      this._wheelPan = null;
      this._panning = false;
    },

    _takeCameraControl() {
      this.camAnim = null;
      this._userInteracted = true;
      this._focusedCharacter = null;
      if (this._viewOffset && (Math.abs(this._viewOffset.x) > 0.0001 || Math.abs(this._viewOffset.y) > 0.0001)) {
        this._setViewOffset(0, 0);
      }
      this._setActiveCameraView(this._walkMode ? "walk" : null);
    },

    _setViewOffset(x, y) {
      this._viewOffset = { x, y };
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      if (Math.abs(x) < 0.00001 && Math.abs(y) < 0.00001) {
        this.camera.clearViewOffset();
      } else {
        // x and y are normalized fractions of the viewport.
        this.camera.setViewOffset(w, h, -x * w, -y * h, w, h);
      }
      this.camera.updateProjectionMatrix();
    },

    _moveCamera(view, immediate = false) {
      this._clearCameraInertia();
      const offset = view.offset || { x: 0, y: 0 };
      if (immediate) {
        this.camAnim = null;
        this.camera.position.copy(view.pos);
        this.controls.target.copy(view.target);
        this._setViewOffset(offset.x, offset.y);
        this.controls.update();
        return;
      }
      this.camAnim = {
        fromPos: this.camera.position.clone(),
        toPos: view.pos.clone(),
        fromTarget: this.controls.target.clone(),
        toTarget: view.target.clone(),
        fromOffset: { ...(this._viewOffset || { x: 0, y: 0 }) },
        toOffset: { ...offset },
        startTime: performance.now(),
        duration: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 1 : 650,
      };
    },

    _rigFor(key) {
      if (key === "bot:2639a317") return this.cosRig;
      if (key === "bot:7f85b4f3") return this.elRig;
      if (key === "bot:b108bc00") return this.prrRig;
      if (key === "idle:dwight-standby") return this.idleDwight?.getRig() || null;
      return this.cloudEntries.find((e) => "cloud:" + e.id === key)?.rig || null;
    },

    _characterFace(key) {
      const st = this.stations.get(key);
      const rig = this._rigFor(key);
      if (!st || !rig) return null;
      this.root.updateMatrixWorld(true);
      const slot = rig.modelSlot;
      const face = rig.faceLocal
        ? slot.localToWorld(rig.faceLocal.clone())
        : slot.localToWorld(new THREE.Vector3(0, rig.topY * 0.91, 0));
      const q = slot.getWorldQuaternion(new THREE.Quaternion());
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      forward.y = 0;
      forward.normalize();
      return { face, forward, rig };
    },

    _characterFocusView(key) {
      // David Wallace sits inside New York Corporate HQ — frame the full NY HQ office
      // cleanly in the space left free by the inspector so NY HQ is never pushed out of view.
      if (key === "bot:2639a317" && this.nyLayout) {
        const nyView = this._nyFocusView();
        return { pos: nyView.pos, target: nyView.target, offset: { x: 0, y: 0 } };
      }
      const info = this._characterFace(key);
      if (!info) return null;
      const { face, forward } = info;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const card = document.getElementById("inspectorCard");
      let desiredX = w * 0.5;
      let desiredY = h * 0.45;
      if (card?.classList.contains("open")) {
        const left = card.offsetLeft;
        if (w > 720 && left > w * 0.4) {
          desiredX = left * 0.5;
        } else {
          const top = card.offsetTop;
          const headerBottom = this._safeViewport().top;
          desiredY = (headerBottom + Math.max(headerBottom + 80, top)) * 0.5;
        }
      }
      // Keep camera at a safe distance (>= minDistance) so desks/walls never clip
      // and the character's workspace stays cleanly readable.
      const isCreed = key === "bot:b108bc00";
      const isDwight = key.startsWith("cloud:") || key === "idle:dwight-standby";
      const minD = this.controls?.minDistance || 3.4;
      const distance = Math.max(minD + 0.2, isCreed ? 3.8 : isDwight ? 4.0 : 4.2);
      const dir = forward.clone();
      dir.y = 0.22;
      dir.normalize();
      const target = face.clone();
      target.y = Math.max(0.6, target.y - 0.12);
      return {
        pos: target.clone().addScaledVector(dir, distance),
        target,
        offset: { x: desiredX / w - 0.5, y: desiredY / h - 0.5 },
      };
    },

    focusCharacterFace(key, immediate = false) {
      if (this._walkMode && this.walkToCharacter) {
        this._focusedCharacter = key;
        this._inspectorKey = key;
        this.walkToCharacter(key);
        this._updateCameraUI();
        return true;
      }
      const view = this._characterFocusView(key);
      if (!view) return false;
      this._focusedCharacter = key;
      this._inspectorKey = key;
      this._userInteracted = false;
      this._moveCamera(view, immediate);
      this._setActiveCameraView(null);
      this._updateCameraUI();
      return true;
    },

    _presetView(name) {
      const rect = this._safeViewport();
      if (name === "scranton") {
        const pts = [];
        const hw = this.roomW / 2, hd = this.roomD / 2;
        for (const x of [-hw, hw]) for (const z of [-hd, hd]) {
          pts.push(new THREE.Vector3(x, -0.1, z));
        }
        pts.push(new THREE.Vector3(-hw, 2.65, -hd), new THREE.Vector3(-hw, 2.65, hd), new THREE.Vector3(hw, 2.65, -hd));
        return { ...this._fitPoints(pts, rect), offset: { x: 0, y: 0 } };
      }
      if (name === "newyork") {
        return { ...this._fitPoints(this._nyBounds(), rect), offset: { x: 0, y: 0 } };
      }
      this._fitOverview();
      return { pos: this.defaultCamPos.clone(), target: this.defaultTarget.clone(), offset: { x: 0, y: 0 } };
    },

    setCameraView(name) {
      const card = document.getElementById("inspectorCard");
      const wasNY = Boolean(this._nySelected || this._activeCameraView === "newyork");
      this._focusedCharacter = null;
      this._inspectorKey = null;
      card?.classList.remove("open");
      if (name === "walk" || name === "scranton") {
        if (this.setWalkMode) {
          const ny = this.nyLayout;
          const t = this.controls && this.controls.target;
          const inNY = Boolean(ny && t && Math.abs(t.x - ny.x) < ny.W / 2 + 1.5 && Math.abs(t.z - ny.z) < ny.D / 2 + 1.5);
          const zone = name === "walk" && (wasNY || inNY) ? "ny" : "scranton";
          this._updateNYSelection(zone === "ny");
          this.setWalkMode(true, { zone });
          this._updateCameraUI();
          return;
        }
      }
      if (name === "newyork" && this._walkMode && this.setWalkMode) {
        this._updateNYSelection(true);
        this.setWalkMode(true, { zone: "ny" });
        this._updateCameraUI();
        return;
      }
      this._updateNYSelection(name === "newyork");
      if (this._walkMode && this.setWalkMode) {
        this.setWalkMode(false, { keepCamera: true });
      }
      this._userInteracted = name !== "overview";
      this._moveCamera(this._presetView(name));
      this._setActiveCameraView(name);
      this._updateCameraUI();
    },

    zoomCamera(direction) {
      if (this._walkMode && this.stepWalkForward) {
        this.stepWalkForward(direction);
        return;
      }
      const anim = this.camAnim;
      const target = (anim ? anim.toTarget : this.controls.target).clone();
      const pos = (anim ? anim.toPos : this.camera.position).clone();
      const delta = pos.sub(target);
      // Gentle, predictable 16% zoom step so repeated +/- clicks never throw the office off screen.
      const factor = direction > 0 ? 0.84 : 1 / 0.84;
      const distance = clamp(delta.length() * factor, this.controls.minDistance, this.controls.maxDistance);
      delta.setLength(distance);

      // When zooming IN from Overview (or when target sits in the empty gap between Scranton and NY HQ),
      // steer smoothly toward Scranton's bullpen center so the office stays cleanly framed.
      if (direction > 0) {
        const inScranton = Math.abs(target.x) <= this.roomW / 2 - 0.5 && Math.abs(target.z) <= this.roomD / 2 - 0.5;
        const n = this.nyLayout;
        const inNY = n && Math.abs(target.x - n.x) <= n.W / 2 + 0.5 && Math.abs(target.z - n.z) <= n.D / 2 + 0.5;
        if (this._activeCameraView === "overview" || (!inScranton && !inNY)) {
          target.lerp(new THREE.Vector3(0.2, 0.7, -0.4), 0.38);
        }
      }
      const clampedTarget = this._clampTarget(target);
      const nextPos = clampedTarget.clone().add(delta);
      if (nextPos.y < 0.45) nextPos.y = 0.45;

      this._focusedCharacter = null;
      this._userInteracted = true;
      // Always clear any stale viewOffset on manual zoom.
      this._moveCamera({ pos: nextPos, target: clampedTarget, offset: { x: 0, y: 0 } });
      this.camAnim.duration = 260;
      this._setActiveCameraView(null);
    },

    _updateNYSelection(selected) {
      this._nySelected = selected;
      if (this.nyHighlight) this.nyHighlight.visible = selected;
      this.locationLabels?.ny.classList.toggle("is-selected", selected);
      this.stations.get("bot:2639a317")?.el.classList.toggle("is-selected", selected);
    },

    _syncInspectorSelection() {
      const card = document.getElementById("inspectorCard");
      const open = Boolean(card?.classList.contains("open"));
      const key = open ? card.dataset.openType + ":" + card.dataset.openId : null;
      this._updateNYSelection(key === "bot:2639a317");
      if (key !== (this._inspectorKey || null)) {
        this._inspectorKey = key;
        if (key && this.stations.has(key)) {
          this.focusCharacterFace(key);
        } else if (!key && this._focusedCharacter) {
          this._focusedCharacter = null;
          // Leave the camera where the user is — do NOT force a fly-back to Overview.
          // Only smoothly clear any portrait viewOffset if one was active.
          if (this._viewOffset && (Math.abs(this._viewOffset.x) > 0.0001 || Math.abs(this._viewOffset.y) > 0.0001)) {
            this._moveCamera({
              pos: this.camera.position.clone(),
              target: this.controls.target.clone(),
              offset: { x: 0, y: 0 },
            });
            this.camAnim.duration = 240;
          }
          this._userInteracted = true;
        }
      }
      this._updateCameraUI();
    },

    _setActiveCameraView(name) {
      this._activeCameraView = name;
      if (!this._cameraUI) return;
      for (const b of this._cameraUI.querySelectorAll("[data-camera-view]")) {
        b.setAttribute("aria-pressed", String(b.dataset.cameraView === name));
      }
    },

    _updateCameraUI() {
      if (!this._cameraUI) return;
      const card = document.getElementById("inspectorCard");
      const schedule = document.getElementById("scheduleDrawer");
      const hidden = Boolean(card?.classList.contains("open") || (schedule && !schedule.hidden));
      this._cameraUI.classList.toggle("is-hidden", hidden);
      this._cameraUI.inert = hidden;
      this._cameraUI.setAttribute("aria-hidden", String(hidden));
    },

    _layoutCameraUI() {
      const ui = this._cameraUI;
      if (!ui) return;
      const dock = document.querySelector(".bottom-dock-controls");
      ui.style.bottom = "";
      if (!dock) return;
      const d = dock.getBoundingClientRect();
      const u = ui.getBoundingClientRect();
      if (u.width && d.width && u.left < d.right + 12 && u.right > d.left - 12) {
        ui.style.bottom = Math.ceil(window.innerHeight - d.top + 10) + "px";
      }
    },

    _initCameraNavigation() {
      const c = this.controls;
      const dom = this.renderer.domElement;
      const ui = document.getElementById("cameraControls");
      this._cameraUI = ui;
      if (ui) {
        ui.addEventListener("click", (ev) => {
          const view = ev.target.closest("[data-camera-view]");
          const zoom = ev.target.closest("[data-camera-zoom]");
          if (view) this.setCameraView(view.dataset.cameraView);
          if (zoom) this.zoomCamera(Number(zoom.dataset.cameraZoom));
        });
      }

      const cancel = () => {
        this._takeCameraControl();
      };
      // Capture before OrbitControls starts handling the gesture.
      for (const type of ["pointerdown", "touchstart"]) {
        dom.addEventListener(type, cancel, { capture: true, passive: true });
      }
      c.addEventListener("start", cancel);

      // Left-drag pans; Shift+left-drag, Alt+left-drag, and Right-drag rotate cleanly.
      // Pass a modifier-neutral event to OrbitControls so it never double-inverts Shift/Ctrl/Meta.
      const onMouseDown = c._onMouseDown;
      c._onMouseDown = function (ev) {
        const saved = this.mouseButtons;
        let want = null;
        if (ev.button === 0) {
          want = (ev.shiftKey || ev.altKey) ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
        } else if (ev.button === 2) {
          want = THREE.MOUSE.ROTATE;
        } else if (ev.button === 1) {
          want = THREE.MOUSE.DOLLY;
        }
        if (want !== null) {
          const key = ev.button === 0 ? "LEFT" : ev.button === 2 ? "RIGHT" : "MIDDLE";
          this.mouseButtons = { ...saved, [key]: want };
        }
        const cleanEv = {
          button: ev.button,
          clientX: ev.clientX,
          clientY: ev.clientY,
          ctrlKey: false,
          metaKey: false,
          shiftKey: false,
          altKey: false,
        };
        try {
          return onMouseDown.call(this, cleanEv);
        } finally {
          this.mouseButtons = saved;
        }
      };

      // Predictable horizontal floor-plane panning aligned to camera right/forward basis
      // with a consistent screen-to-world ratio regardless of tilt angle.
      c._pan = function (deltaX, deltaY) {
        const el = this.domElement;
        const h = el.clientHeight || window.innerHeight;
        const cam = this.object;
        cam.updateMatrixWorld(true);
        const distance = cam.position.distanceTo(this.target);
        const worldPerPx = (2 * distance * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) / h * this.panSpeed;
        const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
        right.y = 0;
        if (right.lengthSq() > 1e-8) right.normalize();
        else right.set(1, 0, 0);
        const forward = new THREE.Vector3().crossVectors(UP, right).normalize();
        this._panOffset.addScaledVector(right, -deltaX * worldPerPx);
        this._panOffset.addScaledVector(forward, deltaY * worldPerPx);
      };

      // Crisp, frame-rate-independent damping that settles promptly on release.
      const updateControls = c.update;
      let lastControlUpdate = performance.now();
      c.update = function (...args) {
        const now = performance.now();
        const elapsed = Math.min(0.25, Math.max(0, (now - lastControlUpdate) / 1000));
        lastControlUpdate = now;
        const remaining = this._panOffset.length() +
          Math.abs(this._sphericalDelta.theta) + Math.abs(this._sphericalDelta.phi);
        this.dampingFactor = remaining > 0 && remaining < 0.002
          ? 1 : 1 - Math.exp(-elapsed * 30);
        return updateControls.apply(this, args);
      };

      const endDrag = (ev) => {
        if (ev && this._dragPointerId != null && ev.pointerId !== undefined &&
            ev.pointerId !== this._dragPointerId && c._pointers?.length > 1) return;
        this._cameraDragging = false;
        this._dragPointerId = null;
        // Stop crisply on release with zero residual drift.
        c._panOffset?.set(0, 0, 0);
        if (c._sphericalDelta) {
          c._sphericalDelta.theta = 0;
          c._sphericalDelta.phi = 0;
        }
        dom.style.cursor = "grab";
        dom.classList.remove("is-dragging");
      };

      dom.addEventListener("pointerdown", (ev) => {
        if (ev.pointerType !== "touch" && ![0, 1, 2].includes(ev.button)) return;
        const rotate = ev.pointerType !== "touch" &&
          (ev.button === 2 || (ev.button === 0 && (ev.altKey || ev.shiftKey)));
        this._panning = ev.pointerType === "touch" || (ev.button === 0 && !rotate);
        if (!rotate && ev.pointerType !== "touch") {
          c._sphericalDelta?.set(0, 0, 0);
        }
        this._cameraDragging = true;
        this._cameraDragMoved = false;
        this._dragPointerId = ev.pointerId;
        this._dragStart = { x: ev.clientX, y: ev.clientY };
        dom.style.cursor = rotate ? "move" : "grabbing";
        dom.classList.add("is-dragging");
      }, { capture: true });

      // Hovering must never move the camera, including after a missed release.
      dom.addEventListener("pointermove", (ev) => {
        if (ev.pointerType !== "touch" && ev.buttons === 0) {
          if (c._pointers?.includes(ev.pointerId)) c._onPointerUp(ev);
          if (this._cameraDragging) endDrag();
          return;
        }
        if (this._cameraDragging && this._dragStart &&
            Math.hypot(ev.clientX - this._dragStart.x, ev.clientY - this._dragStart.y) > 6) {
          this._cameraDragMoved = true;
        }
      }, { capture: true });

      window.addEventListener("pointerup", endDrag);
      window.addEventListener("pointercancel", endDrag);
      dom.addEventListener("lostpointercapture", () => {
        if (!c._pointers?.length && this._cameraDragging) endDrag();
      });

      // Wheel & Mac trackpad: vertical scroll and pinch (ctrlKey) zoom smoothly toward cursor
      // on the floor plane; horizontal pan only triggers when Shift is held or |deltaX| clearly dominates.
      dom.addEventListener("wheel", (ev) => {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        this._takeCameraControl();
        const unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1;
        const dx = ev.deltaX * unit;
        const dy = ev.deltaY * unit;

        const zoomGesture = ev.ctrlKey || ev.metaKey;
        const absX = Math.abs(dx);
        const absY = Math.abs(dy);
        const trackpadPan = !zoomGesture && (
          ev.shiftKey ||
          (absX > 4 && absX > absY * 1.5)
        );
        if (trackpadPan) {
          const pan = this._wheelPan || new THREE.Vector2();
          pan.x += ev.shiftKey && absX < 1 ? dy : dx;
          pan.y += ev.shiftKey && absX < 1 ? 0 : dy;
          this._wheelPan = pan;
          this._panning = true;
          return;
        }

        const rawDelta = dy * (ev.ctrlKey ? 2.4 : 1);
        const normalized = clamp(rawDelta, -220, 220);
        const amount = normalized * 0.0014 * c.zoomSpeed;
        const now = performance.now();
        const rect = dom.getBoundingClientRect();
        const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        const nyCoord = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

        const sign = Math.sign(amount);
        const reversed = Boolean(this._lastWheelSign && sign && sign !== this._lastWheelSign);
        if (reversed) {
          this._clearCameraInertia();
          this._wheelAnchor = null;
        }
        this._lastWheelSign = sign || this._lastWheelSign;

        if (!this._wheelAnchor || reversed || now - (this._wheelTime || 0) > 140 ||
            Math.hypot(ev.clientX - (this._wheelX ?? -9999), ev.clientY - (this._wheelY ?? -9999)) > 3) {
          this.camera.updateMatrixWorld(true);
          const ray = new THREE.Raycaster();
          ray.setFromCamera(new THREE.Vector2(nx, nyCoord), this.camera);
          let anchor = null;
          const ny = this.nyLayout;
          if (ny) {
            const nyPlane = new THREE.Plane(UP, -ny.y);
            const hitNY = ray.ray.intersectPlane(nyPlane, new THREE.Vector3());
            if (hitNY &&
                Math.abs(hitNY.x - ny.x) <= ny.W / 2 + 1.0 &&
                Math.abs(hitNY.z - ny.z) <= ny.D / 2 + 1.0) {
              anchor = hitNY;
            }
          }
          if (!anchor) {
            const floorPlane = new THREE.Plane(UP, 0);
            anchor = ray.ray.intersectPlane(floorPlane, new THREE.Vector3());
          }
          this._wheelAnchor = anchor || c.target.clone();
          this._wheelX = ev.clientX;
          this._wheelY = ev.clientY;
        }
        this._wheelTime = now;
        this._wheelZoom = 0;
        c._sphericalDelta?.set(0, 0, 0);
        c._panOffset?.set(0, 0, 0);
        c._scale = 1;
        this._applyWheelZoomStep(amount);
      }, { capture: true, passive: false });

      // Allow scrolling and panning even when the pointer is over a name label.
      this.labelLayer.addEventListener("wheel", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        dom.dispatchEvent(new WheelEvent("wheel", {
          bubbles: false, cancelable: true,
          clientX: ev.clientX, clientY: ev.clientY,
          deltaX: ev.deltaX, deltaY: ev.deltaY, deltaZ: ev.deltaZ,
          deltaMode: ev.deltaMode,
          ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, shiftKey: ev.shiftKey, altKey: ev.altKey,
        }));
      }, { passive: false });

      const card = document.getElementById("inspectorCard");
      if (card && !this._inspectorObserver) {
        this._inspectorObserver = new MutationObserver(() => this._syncInspectorSelection());
        this._inspectorObserver.observe(card, { attributes: true, attributeFilter: ["class", "data-open-id", "data-open-type"] });
      }
      const schedule = document.getElementById("scheduleDrawer");
      if (schedule) {
        this._scheduleObserver = new MutationObserver(() => this._updateCameraUI());
        this._scheduleObserver.observe(schedule, { attributes: true, attributeFilter: ["hidden"] });
      }

      document.addEventListener("keydown", (ev) => {
        if (window.lbmShell && window.lbmShell.tab !== "floor") return;
        if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) return;
        const target = ev.target instanceof Element ? ev.target : null;
        if (target?.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), dialog, #ownerPopover')) return;
        if (document.querySelector("dialog[open]")) return;
        const ownerPopover = document.getElementById("ownerPopover");
        if (ownerPopover && !ownerPopover.hidden) return;

        let handled = true;
        switch (ev.key) {
          case "1": case "0": case "r": case "R":
            this.setCameraView("overview"); break;
          case "2":
            this.setCameraView("scranton"); break;
          case "3":
            this.setCameraView("newyork"); break;
          case "+": case "=":
            this.zoomCamera(1); break;
          case "-": case "_":
            this.zoomCamera(-1); break;
          case "Escape": {
            const insp = document.getElementById("inspectorCard");
            if (insp?.classList.contains("open")) {
              insp.classList.remove("open");
            } else {
              this.setCameraView("overview");
            }
            break;
          }
          case "ArrowLeft": case "ArrowRight": case "ArrowUp": case "ArrowDown": {
            if (target?.closest("#inspectorCard, #scheduleDrawer, #handoffTray, #factoryInspector")) {
              handled = false; break;
            }
            this._takeCameraControl();
            const pan = this._wheelPan || new THREE.Vector2();
            if (ev.key === "ArrowLeft") pan.x -= 65;
            if (ev.key === "ArrowRight") pan.x += 65;
            if (ev.key === "ArrowUp") pan.y -= 65;
            if (ev.key === "ArrowDown") pan.y += 65;
            this._wheelPan = pan;
            break;
          }
          default: handled = false;
        }
        if (handled) ev.preventDefault();
      });

      const layout = () => this._layoutCameraUI();
      window.addEventListener("resize", layout, { passive: true });
      if (window.ResizeObserver) {
        this._cameraUIObserver = new ResizeObserver(layout);
        const dock = document.querySelector(".bottom-dock-controls");
        if (dock) this._cameraUIObserver.observe(dock);
        if (ui) this._cameraUIObserver.observe(ui);
      }
      this._setActiveCameraView("overview");
      this._updateCameraUI();
      layout();
    },

    _applyWheelZoomStep(step) {
      if (!step || this.camAnim) return;
      const c = this.controls;
      const distance = this.camera.position.distanceTo(c.target);
      const next = clamp(distance * Math.exp(step), c.minDistance, c.maxDistance);
      const factor = next / distance;
      const anchor = this._wheelAnchor || c.target;
      if (Math.abs(factor - 1) > 1e-6) {
        const newCam = this.camera.position.clone().sub(anchor).multiplyScalar(factor).add(anchor);
        const rawTarget = c.target.clone().sub(anchor).multiplyScalar(factor).add(anchor);
        const clampedTarget = this._clampTarget(rawTarget);
        newCam.add(clampedTarget.clone().sub(rawTarget));
        if (newCam.y < 0.45) newCam.y = 0.45;
        this.camera.position.copy(newCam);
        c.target.copy(clampedTarget);
      }
      c.update();
    },

    _updateCameraNavigation(dt) {
      const c = this.controls;
      if (this.camAnim) {
        const a = this.camAnim;
        const p = Math.min(1, (performance.now() - a.startTime) / a.duration);
        const ease = 1 - Math.pow(1 - p, 3);
        const target = new THREE.Vector3().lerpVectors(a.fromTarget, a.toTarget, ease);
        const from = new THREE.Spherical().setFromVector3(a.fromPos.clone().sub(a.fromTarget));
        const to = new THREE.Spherical().setFromVector3(a.toPos.clone().sub(a.toTarget));
        const delta = Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
        const s = new THREE.Spherical(
          from.radius * Math.pow(to.radius / Math.max(from.radius, 0.0001), ease),
          THREE.MathUtils.lerp(from.phi, to.phi, ease),
          from.theta + delta * ease
        );
        c.target.copy(target);
        this.camera.position.copy(target).add(new THREE.Vector3().setFromSpherical(s));
        if (a.fromOffset && a.toOffset) {
          this._setViewOffset(
            THREE.MathUtils.lerp(a.fromOffset.x, a.toOffset.x, ease),
            THREE.MathUtils.lerp(a.fromOffset.y, a.toOffset.y, ease));
        }
        if (p >= 1) {
          this.camera.position.copy(a.toPos);
          c.target.copy(a.toTarget);
          if (a.toOffset) this._setViewOffset(a.toOffset.x, a.toOffset.y);
          this.camAnim = null;
        }
      }

      const alpha = 1 - Math.exp(-dt * 20);
      if (false && this._wheelZoom && !this.camAnim) {
        let step = this._wheelZoom * alpha;
        if (Math.abs(this._wheelZoom) < 0.001) step = this._wheelZoom;
        const distance = this.camera.position.distanceTo(c.target);
        const next = clamp(distance * Math.exp(step), c.minDistance, c.maxDistance);
        const factor = next / distance;
        const anchor = this._wheelAnchor || c.target;
        if (Math.abs(factor - 1) > 1e-6) {
          const newCam = this.camera.position.clone().sub(anchor).multiplyScalar(factor).add(anchor);
          const rawTarget = c.target.clone().sub(anchor).multiplyScalar(factor).add(anchor);
          const clampedTarget = this._clampTarget(rawTarget);
          newCam.add(clampedTarget.clone().sub(rawTarget));
          if (newCam.y < 0.45) newCam.y = 0.45;
          this.camera.position.copy(newCam);
          c.target.copy(clampedTarget);
        }
        this._wheelZoom -= step;
        if ((next === c.minDistance && this._wheelZoom < 0) || (next === c.maxDistance && this._wheelZoom > 0)) {
          this._wheelZoom = 0;
        }
      }

      if (this._wheelPan && !this.camAnim) {
        const pan = this._wheelPan;
        const step = pan.clone().multiplyScalar(alpha);
        pan.sub(step);
        this.camera.updateMatrixWorld(true);
        const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
        right.y = 0;
        if (right.lengthSq() > 1e-8) right.normalize();
        else right.set(1, 0, 0);
        const forward = new THREE.Vector3().crossVectors(UP, right).normalize();
        const distance = this.camera.position.distanceTo(c.target);
        const h = this.container.clientHeight || window.innerHeight;
        const scale = 2 * distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / h * c.panSpeed;
        const move = right.multiplyScalar(step.x * scale).addScaledVector(forward, -step.y * scale);
        c.target.add(move);
        this.camera.position.add(move);
        if (pan.length() < 0.1) this._wheelPan = null;
      }

      c.update();

      if (!this.camAnim) {
        const before = c.target.clone();
        const clamped = this._clampTarget(c.target);
        const correction = clamped.sub(before);
        if (correction.lengthSq() > 0) {
          c.target.add(correction);
          this.camera.position.add(correction);
        }
        if (this.camera.position.y < 0.45) this.camera.position.y = 0.45;
      }
    },

    _panBounds() {
      const n = this.nyLayout;
      return {
        minX: -this.roomW / 2 + 1.2,
        maxX: Math.max(this.roomW / 2 - 1.2, n ? n.x + n.W / 2 - 1.5 : this.roomW / 2 - 1.2),
        minZ: n ? n.z - n.D / 2 + 1.5 : -this.roomD / 2 + 1.2,
        maxZ: this.roomD / 2 - 1.2,
        minY: 0.0,
        maxY: n ? n.y + 1.4 : 2.2,
      };
    },

    _clampTarget(p) {
      const out = p.clone();
      const b = this._panBounds();
      out.x = clamp(out.x, b.minX, b.maxX);
      out.y = clamp(out.y, b.minY, b.maxY);
      out.z = clamp(out.z, b.minZ, b.maxZ);
      const n = this.nyLayout;
      if (n) {
        const scrBackZ = -this.roomD / 2 + 0.8;
        const nyFrontZ = n.z + n.D / 2 - 0.4;
        if (out.z < scrBackZ) {
          const t = clamp((scrBackZ - out.z) / Math.max(0.01, scrBackZ - nyFrontZ), 0, 1);
          const corridorMinX = THREE.MathUtils.lerp(b.minX, n.x - n.W / 2 + 0.5, t);
          if (out.x < corridorMinX) out.x = corridorMinX;
        }
        const scrRightX = this.roomW / 2 - 0.8;
        const nyLeftX = n.x - n.W / 2 + 0.5;
        if (out.x > scrRightX) {
          const t = clamp((out.x - scrRightX) / Math.max(0.01, nyLeftX - scrRightX), 0, 1);
          const corridorMaxZ = THREE.MathUtils.lerp(b.maxZ, nyFrontZ, t);
          if (out.z > corridorMaxZ) out.z = corridorMaxZ;
        }
      }
      return out;
    },

    _insidePanBounds(p) {
      const c = this._clampTarget(p);
      return c.distanceToSquared(p) < 1e-6;
    },

    _prepareCutaways() {
      const root = this.architectureGroup;
      root.updateMatrixWorld(true);
      const hw = this.roomW / 2, hd = this.roomD / 2, n = this.nyLayout;
      const groups = {};
      const make = (name, axis, plane, inward, min, max, base) => {
        const group = new THREE.Group();
        group.name = "cutaway-" + name;
        root.add(group);
        groups[name] = { group, axis, plane, inward, min, max, base };
      };
      make("scranton-left", "x", -hw, 1, -hd - 0.3, hd + 0.3, 0);
      make("scranton-back", "z", -hd, 1, -hw - 0.3, hw + 0.3, 0);
      make("ny-left", "x", n.x - n.W / 2, 1, n.z - n.D / 2 - 0.3, n.z + n.D / 2 + 0.3, n.y);
      make("ny-back", "z", n.z - n.D / 2, 1, n.x - n.W / 2 - 0.3, n.x + n.W / 2 + 0.3, n.y);
      const ox = this._blueprintMeta?.ox ?? -0.35;
      const oz = this._blueprintMeta?.oz ?? 0;
      make("michael-front", "z", oz - 3.75, -1, ox - 4.75, ox - 1.75, 0);
      make("michael-right", "x", ox - 1.75, -1, oz - 6.30, oz - 3.75, 0);
      make("conference-front", "z", oz - 3.75, -1, ox - 1.75, ox + 1.45, 0);
      make("conference-right", "x", ox + 1.45, -1, oz - 6.30, oz - 3.75, 0);

      const meshes = [];
      root.traverse((o) => { if (o.isMesh || o.isSprite) meshes.push(o); });
      for (const mesh of meshes) {
        let ancestor = mesh, isNY = false;
        while (ancestor && ancestor !== root) {
          if (ancestor.name === "New York Corporate HQ") isNY = true;
          ancestor = ancestor.parent;
        }
        const box = new THREE.Box3().setFromObject(mesh);
        if (box.isEmpty()) continue;
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        if (box.max.y < (isNY ? n.y : 0) + 0.08) continue;
        let chosen = null;
        for (const [name, cut] of Object.entries(groups)) {
          if (name.startsWith("ny-") !== isNY) continue;
          const axis = cut.axis, other = axis === "x" ? "z" : "x";
          const outer = name.startsWith("scranton") || name.startsWith("ny");
          if (outer) {
            const lo = box.min[axis] - cut.plane, hi = box.max[axis] - cut.plane;
            const depth = name === "ny-back" ? 0.55 : 0.24;
            if (lo >= -0.40 && hi <= depth && size[axis] < 0.95 &&
                center[other] >= cut.min && center[other] <= cut.max) {
              // Leave low perimeter edges and floor slabs in place.
              if (box.max.y <= cut.base + 0.16) continue;
              chosen = name; break;
            }
          } else {
            if (Math.abs(box.min[axis] - cut.plane) < 0.18 &&
                Math.abs(box.max[axis] - cut.plane) < 0.18 &&
                center[other] >= cut.min - 0.08 && center[other] <= cut.max + 0.08 &&
                box.max.y > 0.05) {
              chosen = name; break;
            }
          }
        }
        if (chosen) groups[chosen].group.attach(mesh);
      }
      this._cutaways = groups;
    },

    _updateCutaways(dt) {
      if (!this._cutaways) return;
      const cam = this.camera.position;
      const focused = this._focusedCharacter ? this._characterFace(this._focusedCharacter) : null;
      for (const [name, cut] of Object.entries(this._cutaways)) {
        const axis = cut.axis;
        let hide = false;
        const outer = name.startsWith("scranton") || name.startsWith("ny");
        const otherOfficeFocused = focused && (
          (name.startsWith("ny-") && this._focusedCharacter !== "bot:2639a317") ||
          (name.startsWith("scranton-") && this._focusedCharacter === "bot:2639a317")
        );
        if (outer && !otherOfficeFocused && (cam[axis] - cut.plane) * cut.inward < -0.05) {
          // Hide only walls that actually stand between the camera and their office.
          const n = this.nyLayout;
          const isNY = name.startsWith("ny-");
          const cx = isNY ? n.x : 0, cz = isNY ? n.z : 0;
          const hx = (isNY ? n.W : this.roomW) * 0.42;
          const hz = (isNY ? n.D : this.roomD) * 0.42;
          const cy = cut.base + 1.2;
          const other = axis === "x" ? "z" : "x";
          for (const [sx, sz] of [[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]]) {
            const point = new THREE.Vector3(cx + sx * hx, cy, cz + sz * hz);
            const a = cam[axis] - cut.plane, b = point[axis] - cut.plane;
            if (a * b >= 0) continue;
            const t = a / (a - b);
            const hit = cam.clone().lerp(point, t);
            if (hit[other] >= cut.min - 0.5 && hit[other] <= cut.max + 0.5 &&
                hit.y < cut.base + 3.4) {
              hide = true;
              break;
            }
          }
        }
        if (focused) {
          const f = focused.face;
          const a = cam[axis] - cut.plane, b = f[axis] - cut.plane;
          if (a * b < 0) {
            const t = a / (a - b);
            const p = cam.clone().lerp(f, t);
            const other = axis === "x" ? "z" : "x";
            if (p[other] >= cut.min - 0.6 && p[other] <= cut.max + 0.6 &&
                p.y < cut.base + 3.4) hide = true;
          }
        }
        cut.group.visible = !hide;
      }

      // A soft fill follows the viewer so faces remain readable from every side.
      if (this.faceFill) {
        const desired = new THREE.Vector3(6, 4.5, 13.5);
        const target = this.controls.target;
        const offset = cam.clone().sub(target).normalize();
        const defaultDir = this.defaultCamPos.clone().sub(this.defaultTarget).normalize();
        if (focused || offset.dot(defaultDir) < 0.92) {
          desired.copy(target).addScaledVector(offset, 12);
          desired.y += 3;
        }
        const alpha = 1 - Math.exp(-dt * 8);
        this.faceFill.position.lerp(desired, alpha);
        this.faceFill.target.position.lerp(focused ? focused.face : new THREE.Vector3(), alpha);
        this.faceFill.target.updateMatrixWorld();
      }
    },
  });
}
