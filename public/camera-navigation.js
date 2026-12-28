
// Camera navigation, portrait framing, and automatic architectural cutaways.
export function installCameraNavigation(Studio, THREE) {
  const P = Studio.prototype;
  const clamp = THREE.MathUtils.clamp;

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
      this._setActiveCameraView(null);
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
        duration: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? 1 : 750,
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
      const info = this._characterFace(key);
      if (!info) return null;
      const { face, forward } = info;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const card = document.getElementById("inspectorCard");
      let desiredX = w * 0.5;
      let desiredY = h * 0.43;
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
      // Keep the camera directly in front of the face; projection offset frames
      // the portrait in the space left free by the inspector.
      // Standing models (Creed, Dwight) have smaller world-unit heads than seated
      // models (Michael, David), so calibrate distance per character for consistent
      // head-and-shoulders portrait framing.
      const isCreed = key === "bot:b108bc00";
      const isDwight = key.startsWith("cloud:");
      const isDavid = key === "bot:2639a317";
      const distance = isCreed ? 1.75 : isDwight ? 2.15 : isDavid ? 2.95 : 3.15;
      const dir = forward.clone();
      dir.y = isCreed ? 0.04 : 0.09;
      dir.normalize();
      const target = face.clone();
      if (isCreed) target.y -= 0.08;
      return {
        pos: target.clone().addScaledVector(dir, distance),
        target,
        offset: { x: desiredX / w - 0.5, y: desiredY / h - 0.5 },
      };
    },

    focusCharacterFace(key, immediate = false) {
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
        const hw = this.roomW / 2 + 0.3, hd = this.roomD / 2 + 0.3;
        for (const x of [-hw, hw]) for (const z of [-hd, hd]) {
          pts.push(new THREE.Vector3(x, -0.4, z));
        }
        pts.push(new THREE.Vector3(-hw, 3.05, -hd), new THREE.Vector3(-hw, 3.05, hd), new THREE.Vector3(hw, 3.05, -hd));
        return this._fitPoints(pts, rect);
      }
      if (name === "newyork") {
        return this._fitPoints(this._nyBounds(), rect);
      }
      this._fitOverview();
      return { pos: this.defaultCamPos.clone(), target: this.defaultTarget.clone() };
    },

    setCameraView(name) {
      const card = document.getElementById("inspectorCard");
      this._focusedCharacter = null;
      this._inspectorKey = null;
      card?.classList.remove("open");
      this._updateNYSelection(false);
      this._userInteracted = name !== "overview";
      this._moveCamera(this._presetView(name));
      this._setActiveCameraView(name);
      this._updateCameraUI();
    },

    zoomCamera(direction) {
      const anim = this.camAnim;
      const target = (anim ? anim.toTarget : this.controls.target).clone();
      const pos = (anim ? anim.toPos : this.camera.position).clone();
      const offset = anim?.toOffset || this._viewOffset || { x: 0, y: 0 };
      const delta = pos.sub(target);
      const distance = clamp(delta.length() * (direction > 0 ? 0.72 : 1 / 0.72),
        this.controls.minDistance, this.controls.maxDistance);
      delta.setLength(distance);
      this._userInteracted = true;
      this._moveCamera({ pos: target.clone().add(delta), target, offset });
      this.camAnim.duration = 320;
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
          this._userInteracted = false;
          this._fitOverview();
          this._moveCamera({ pos: this.defaultCamPos, target: this.defaultTarget });
          this._setActiveCameraView("overview");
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
      // Rotation is reserved for right-drag and intentional modifier + left-drag.
      // OrbitControls otherwise swaps pan and rotate for Ctrl, Meta, and Shift.
      const studio = this;
      const onMouseDown = c._onMouseDown;
      c._onMouseDown = function (ev) {
        const saved = this.mouseButtons;
        const inverted = Boolean(ev.ctrlKey || ev.metaKey || ev.shiftKey);
        let action = null;
        if (ev.button === 0) {
          action = ev.altKey || ev.shiftKey ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN;
        } else if (ev.button === 2) {
          action = THREE.MOUSE.ROTATE;
        }
        if (action !== null) {
          const configured = inverted
            ? (action === THREE.MOUSE.ROTATE ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE)
            : action;
          this.mouseButtons = { ...saved, [ev.button === 0 ? "LEFT" : "RIGHT"]: configured };
        }
        try {
          return onMouseDown.call(this, ev);
        } finally {
          this.mouseButtons = saved;
        }
      };

      // Keep the office at a steady elevation and compensate for the viewing
      // angle so vertical drags follow the cursor. Face portraits pan on screen.
      const originalPan = c._pan;
      c._pan = function (deltaX, deltaY) {
        const offset = this.object.position.clone().sub(this.target);
        const vertical = Math.abs(offset.y) / Math.max(offset.length(), 0.0001);
        const portrait = Boolean(studio._focusedCharacter) || vertical < 0.3;
        const saved = this.screenSpacePanning;
        this.screenSpacePanning = portrait;
        try {
          return originalPan.call(this, deltaX, portrait ? deltaY : deltaY / vertical);
        } finally {
          this.screenSpacePanning = saved;
        }
      };

      // Keep smoothing consistent regardless of frame rate or pointer event rate.
      const updateControls = c.update;
      let lastControlUpdate = performance.now();
      c.update = function (...args) {
        const now = performance.now();
        const elapsed = Math.min(0.25, Math.max(0, (now - lastControlUpdate) / 1000));
        lastControlUpdate = now;
        const remaining = this._panOffset.length() +
          Math.abs(this._sphericalDelta.theta) + Math.abs(this._sphericalDelta.phi);
        this.dampingFactor = remaining > 0 && remaining < 0.0001
          ? 1 : 1 - Math.exp(-elapsed * 20);
        return updateControls.apply(this, args);
      };

      const endDrag = (ev) => {
        if (ev && this._dragPointerId != null && ev.pointerId !== undefined &&
            ev.pointerId !== this._dragPointerId && c._pointers?.length > 1) return;
        this._cameraDragging = false;
        this._dragPointerId = null;
        dom.style.cursor = "grab";
        dom.classList.remove("is-dragging");
      };

      dom.addEventListener("pointerdown", (ev) => {
        if (ev.pointerType !== "touch" && ![0, 1, 2].includes(ev.button)) return;
        const rotate = ev.pointerType !== "touch" &&
          (ev.button === 2 || (ev.button === 0 && (ev.altKey || ev.shiftKey)));
        this._panning = ev.pointerType === "touch" || (ev.button === 0 && !rotate);
        if (!rotate && ev.pointerType !== "touch") {
          // Do not carry leftover rotation into a new panning gesture.
          c._sphericalDelta?.set(0, 0, 0);
        }
        this._cameraDragging = true;
        this._cameraDragMoved = false;
        this._dragPointerId = ev.pointerId;
        this._dragStart = { x: ev.clientX, y: ev.clientY };
        dom.style.cursor = "grabbing";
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

      dom.addEventListener("wheel", (ev) => {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        this._takeCameraControl();
        const unit = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? 400 : 1;
        const dx = ev.deltaX * unit;
        const dy = ev.deltaY * unit;

        const wheelNow = performance.now();
        const sameGesture = wheelNow - (this._lastWheelInput || 0) < 160;
        this._lastWheelInput = wheelNow;
        const zoomGesture = ev.ctrlKey || ev.metaKey;
        const trackpadPan = !zoomGesture && (ev.shiftKey || Math.abs(dx) > 0.01 ||
          (sameGesture && this._wheelGesturePan));
        this._wheelGesturePan = trackpadPan;
        if (trackpadPan) {
          const pan = this._wheelPan || new THREE.Vector2();
          pan.x += ev.shiftKey && Math.abs(dx) < 0.01 ? dy : dx;
          pan.y += ev.shiftKey && Math.abs(dx) < 0.01 ? 0 : dy;
          this._wheelPan = pan;
          this._panning = true;
          return;
        }

        const normalized = clamp(dy * (ev.ctrlKey ? 3 : 1), -240, 240);
        const amount = normalized * 0.0015 * c.zoomSpeed;
        const now = performance.now();
        const rect = dom.getBoundingClientRect();
        const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        const ny = -((ev.clientY - rect.top) / rect.height) * 2 + 1;

        if (!this._wheelAnchor || now - (this._wheelTime || 0) > 180 ||
            Math.hypot(ev.clientX - this._wheelX, ev.clientY - this._wheelY) > 12) {
          this.camera.updateMatrixWorld(true);
          const ray = new THREE.Raycaster();
          ray.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
          let anchor = null;
          if (normalized < 0) {
            const hits = ray.intersectObjects(this.pickables, false);
            const hit = hits.find((h) => h.object.userData.pickType === "bot" || h.object.userData.pickType === "cloud");
            if (hit) {
              const key = hit.object.userData.pickType + ":" + hit.object.userData.pickId;
              anchor = this._characterFace(key)?.face || hit.point.clone();
            }
          }
          if (!anchor) {
            const forward = this.camera.getWorldDirection(new THREE.Vector3());
            const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(forward, c.target);
            anchor = ray.ray.intersectPlane(plane, new THREE.Vector3());
          }
          this._wheelAnchor = anchor || c.target.clone();
          this._wheelX = ev.clientX;
          this._wheelY = ev.clientY;
        }
        this._wheelTime = now;
        this._wheelZoom = clamp((this._wheelZoom || 0) + amount, -2.5, 2.5);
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

      // Double-click empty floor to move the orbit center to that spot.
      dom.addEventListener("dblclick", (ev) => {
        const rect = dom.getBoundingClientRect();
        const ray = new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(
          ((ev.clientX - rect.left) / rect.width) * 2 - 1,
          -((ev.clientY - rect.top) / rect.height) * 2 + 1), this.camera);
        const hits = ray.intersectObjects(this.pickables, false);
        if (hits.some((h) => h.object.userData.pickType)) return;
        const ny = this.nyLayout;
        let point = null;
        if (ny) {
          const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -ny.y), new THREE.Vector3());
          if (p && Math.abs(p.x - ny.x) <= ny.W / 2 && Math.abs(p.z - ny.z) <= ny.D / 2) point = p;
        }
        if (!point) {
          const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
          if (p && Math.abs(p.x) <= this.roomW / 2 && Math.abs(p.z) <= this.roomD / 2) point = p;
        }
        if (!point) return;
        point.y += 1.1;
        const delta = this.camera.position.clone().sub(c.target);
        delta.setLength(clamp(delta.length() * 0.65, 4.5, Math.max(4.5, delta.length())));
        this._userInteracted = true;
        this._moveCamera({ pos: point.clone().add(delta), target: point, offset: this._viewOffset });
      });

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
          case "Escape":
            this.setCameraView("overview"); break;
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

      const alpha = 1 - Math.exp(-dt * 14);
      if (this._wheelZoom && !this.camAnim) {
        let step = this._wheelZoom * alpha;
        if (Math.abs(this._wheelZoom) < 0.0005) step = this._wheelZoom;
        const distance = this.camera.position.distanceTo(c.target);
        const next = clamp(distance * Math.exp(step), c.minDistance, c.maxDistance);
        const factor = next / distance;
        const anchor = this._wheelAnchor || c.target;
        if (Math.abs(factor - 1) > 0.0000001) {
          const newCamera = this.camera.position.clone().sub(anchor).multiplyScalar(factor).add(anchor);
          const newTarget = c.target.clone().sub(anchor).multiplyScalar(factor).add(anchor);
          if (newCamera.y > 0.25 && this._insidePanBounds(newTarget)) {
            this.camera.position.copy(newCamera);
            c.target.copy(newTarget);
          } else {
            this.camera.position.copy(c.target).add(this.camera.position.clone().sub(c.target).setLength(next));
          }
        }
        this._wheelZoom -= step;
        if (next === c.minDistance && this._wheelZoom < 0 || next === c.maxDistance && this._wheelZoom > 0) {
          this._wheelZoom = 0;
        }
      }

      if (this._wheelPan && !this.camAnim) {
        const pan = this._wheelPan;
        const step = pan.clone().multiplyScalar(alpha);
        pan.sub(step);
        this.camera.updateMatrixWorld(true);
        const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
        right.y = 0; right.normalize();
        const forward = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), right).normalize();
        const distance = this.camera.position.distanceTo(c.target);
        const h = this.container.clientHeight || window.innerHeight;
        const scale = 2 * distance * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) / h * c.panSpeed;
        const move = right.multiplyScalar(step.x * scale).addScaledVector(forward, -step.y * scale);
        c.target.add(move);
        this.camera.position.add(move);
        if (pan.length() < 0.05) this._wheelPan = null;
      }

      c.update();

      if (!this.camAnim) {
        const before = c.target.clone();
        const b = this._panBounds();
        c.target.x = clamp(c.target.x, b.minX, b.maxX);
        c.target.y = clamp(c.target.y, b.minY, b.maxY);
        c.target.z = clamp(c.target.z, b.minZ, b.maxZ);

        const correction = c.target.clone().sub(before);
        if (correction.lengthSq() > 0) this.camera.position.add(correction);
        if (this.camera.position.y < 0.25) this.camera.position.y = 0.25;
      }
    },

    _panBounds() {
      const n = this.nyLayout;
      const d = this.defaultTarget;
      return {
        minX: Math.min(-this.roomW / 2 - 3, d.x - 3),
        maxX: Math.max(this.roomW / 2 + 3, n ? n.x + n.W / 2 + 3 : 0, d.x + 3),
        minZ: Math.min(-this.roomD / 2 - 3, n ? n.z - n.D / 2 - 3 : 0, d.z - 3),
        maxZ: Math.max(this.roomD / 2 + 3, d.z + 3),
        minY: Math.min(-2, d.y - 2),
        maxY: Math.max(n ? n.y + 4 : 5, d.y + 2),
      };
    },

    _insidePanBounds(p) {
      const b = this._panBounds();
      return p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY &&
        p.z >= b.minZ && p.z <= b.maxZ;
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
      make("michael-right", "x", -hw + 3.48, -1, -hd + 4.05, -hd + 7.75, 0);
      make("michael-front", "z", -hd + 7.75, -1, -hw, -hw + 3.48, 0);
      make("michael-back", "z", -hd + 4.05, 1, -hw, -hw + 3.48, 0);
      make("conference-right", "x", -hw + 5.35, -1, -hd, -hd + 4.05, 0);
      make("conference-front", "z", -hd + 4.05, -1, -hw + 3.45, -hw + 5.35, 0);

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
