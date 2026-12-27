import { handoffsBetween, handoffById } from "./factory-flow-data.js";
import * as THREE from "https://esm.sh/three@0.170.0";
import { OrbitControls } from "https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js";

function createOakTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, "#9b6f47");
  grad.addColorStop(0.5, "#ad7e53");
  grad.addColorStop(1, "#8d633d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    const y = (i / 160) * 512;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(62, 39, 20, 0.14)" : "rgba(232, 198, 155, 0.09)";
    ctx.lineWidth = 1 + (i % 3);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + Math.sin(i * 0.4) * 5, 340, y - Math.cos(i * 0.3) * 5, 512, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.16, 0.16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLgtmTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 220;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 512, 220);

  // Translucent emerald glass card
  ctx.fillStyle = "rgba(38, 118, 78, 0.38)";
  ctx.strokeStyle = "rgba(134, 239, 172, 0.85)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(14, 14, 484, 192, 22);
  ctx.fill();
  ctx.stroke();

  // Checkmark circle
  ctx.strokeStyle = "#ecfdf5";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(116, 110, 44, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(95, 111);
  ctx.lineTo(110, 127);
  ctx.lineTo(140, 93);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();

  // LGTM text
  ctx.fillStyle = "#ecfdf5";
  ctx.font = "600 84px Inter, -apple-system, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("LGTM", 190, 114);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTerminalTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "rgba(72, 210, 235, 0.34)");
  g.addColorStop(1, "rgba(125, 240, 255, 0.62)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);

  ctx.strokeStyle = "rgba(190, 250, 255, 0.8)";
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 248);

  const widths = [180, 120, 220, 95, 160, 200, 130];
  widths.forEach((w, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? "rgba(220, 252, 255, 0.72)" : "rgba(125, 240, 255, 0.55)";
    ctx.fillRect(36, 36 + idx * 28, w, 9);
    ctx.fillRect(290, 36 + idx * 28, 70 + ((idx * 37) % 110), 9);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGlowSpriteTexture(hexColor) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.28, hexColor);
  g.addColorStop(0.65, hexColor + "44");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x231f1d);

  const panelGeo = new THREE.PlaneGeometry(14, 8);
  const warmMat = new THREE.MeshBasicMaterial({ color: 0xffdfba, side: THREE.DoubleSide });
  const coolMat = new THREE.MeshBasicMaterial({ color: 0x8ad8f0, side: THREE.DoubleSide });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xf4b468, side: THREE.DoubleSide });

  const p1 = new THREE.Mesh(panelGeo, warmMat);
  p1.position.set(-8, 9, 8);
  p1.lookAt(0, 0, 0);
  envScene.add(p1);

  const p2 = new THREE.Mesh(panelGeo, amberMat);
  p2.position.set(10, 5, -6);
  p2.lookAt(0, 0, 0);
  envScene.add(p2);

  const p3 = new THREE.Mesh(panelGeo, coolMat);
  p3.position.set(0, -6, 10);
  p3.lookAt(0, 0, 0);
  envScene.add(p3);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

export class OrbitalStudio3D {
  constructor(container, labelLayer, onSelect) {
    this.container = container;
    this.labelLayer = labelLayer;
    this.onSelect = onSelect;
    this.clock = new THREE.Clock();
    this.pickables = [];
    this.labelAnchors = [];
    this.arcs = [];
    this.arcHits = [];
    this.orbs = [];
    this.duckBots = [];
    this.cloudGroup = new THREE.Group();
    this.arcGroup = new THREE.Group();
    this.defaultCamPos = new THREE.Vector3(0.35, 3.35, 11.3);
    this.defaultTarget = new THREE.Vector3(0.2, 0.72, 0);
    this.targetCamDist = 10.6;
    this.feed = null;

    this._initRenderer();
    this._initLights();
    this._buildMaterials();
    this._buildArchitecture();
    this._buildCoreBots();
    this.scene.add(this.cloudGroup);
    this.scene.add(this.arcGroup);
    this._bindEvents();
    this._animate();
  }

  _initRenderer() {
    this.scene = new THREE.Scene();
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100);
    this.camera.position.copy(this.defaultCamPos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.container.appendChild(this.renderer.domElement);

    this.scene.environment = createStudioEnvironment(this.renderer);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.defaultTarget);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 6.2;
    this.controls.maxDistance = 18;
    this.controls.minPolarAngle = 0.38;
    this.controls.maxPolarAngle = 1.38;
    this.controls.enablePan = false;
    this.controls.update();

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
  }

  _initLights() {
    const hemi = new THREE.HemisphereLight(0xfff1dc, 0x1c1917, 0.65);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff3e0, 2.2);
    key.position.set(-6, 11, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 28;
    key.shadow.camera.left = -8;
    key.shadow.camera.right = 8;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -8;
    key.shadow.bias = -0.0005;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xf6b96e, 1.35);
    rim.position.set(8, 6, -6);
    this.scene.add(rim);

    const cyanFill = new THREE.PointLight(0x52e5ff, 3.2, 6.5, 1.6);
    cyanFill.position.set(0, 0.65, 0.55);
    this.scene.add(cyanFill);

    const greenFill = new THREE.PointLight(0x4ade80, 2.0, 5.0, 1.8);
    greenFill.position.set(3.45, 2.15, 0.2);
    this.scene.add(greenFill);
  }

  _buildMaterials() {
    const oakTex = createOakTexture();
    this.matOak = new THREE.MeshStandardMaterial({
      map: oakTex,
      roughness: 0.42,
      metalness: 0.08,
    });
    this.matBrass = new THREE.MeshStandardMaterial({
      color: 0xd9a861,
      roughness: 0.26,
      metalness: 0.88,
    });
    this.matBronze = new THREE.MeshStandardMaterial({
      color: 0xc29350,
      roughness: 0.3,
      metalness: 0.84,
    });
    this.matObsidian = new THREE.MeshStandardMaterial({
      color: 0x22201f,
      roughness: 0.72,
      metalness: 0.16,
    });
    this.matObsidianDark = new THREE.MeshStandardMaterial({
      color: 0x161413,
      roughness: 0.65,
      metalness: 0.2,
    });
    this.matPorcelain = new THREE.MeshStandardMaterial({
      color: 0xf4f1eb,
      roughness: 0.18,
      metalness: 0.12,
    });
    this.matSteel = new THREE.MeshStandardMaterial({
      color: 0x9aa3ab,
      roughness: 0.28,
      metalness: 0.85,
    });
    this.matGlass = new THREE.MeshPhysicalMaterial({
      color: 0xcce2e6,
      roughness: 0.16,
      metalness: 0.05,
      transparent: true,
      opacity: 0.34,
      transmission: 0.35,
    });
    this.matAmberLed = new THREE.MeshBasicMaterial({ color: 0xffd28a });
    this.glowGoldTex = createGlowSpriteTexture("#ffd27d");
    this.glowCyanTex = createGlowSpriteTexture("#67e8f9");
    this.glowGreenTex = createGlowSpriteTexture("#4ade80");
    this.glowRedTex = createGlowSpriteTexture("#fb7185");
  }

  _buildArchitecture() {
    this.studioGroup = new THREE.Group();
    this.scene.add(this.studioGroup);

    // 1. Sunken Central Obsidian Command Pit (Lower Tier)
    const lowerOuter = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.25, 0.28, 72), this.matObsidian);
    lowerOuter.position.y = -0.14;
    lowerOuter.receiveShadow = true;
    this.studioGroup.add(lowerOuter);

    // Underside sculpted dome cap
    const underDome = new THREE.Mesh(
      new THREE.SphereGeometry(3.25, 64, 24, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.32),
      this.matObsidianDark
    );
    underDome.scale.y = 0.42;
    underDome.position.y = -0.26;
    this.studioGroup.add(underDome);

    // Recessed inner obsidian bowl rings
    const innerStep = new THREE.Mesh(new THREE.RingGeometry(1.75, 2.5, 64), this.matObsidianDark);
    innerStep.rotation.x = -Math.PI / 2;
    innerStep.position.y = 0.015;
    this.studioGroup.add(innerStep);

    const pitCenter = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.55, 0.14, 56), this.matObsidian);
    pitCenter.position.y = -0.05;
    pitCenter.receiveShadow = true;
    this.studioGroup.add(pitCenter);

    // Subtle warm brass & LED trim on lower tier
    const lowerBrass = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.025, 16, 96), this.matBrass);
    lowerBrass.rotation.x = Math.PI / 2;
    lowerBrass.position.y = -0.02;
    this.studioGroup.add(lowerBrass);

    const pitLed = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.018, 12, 96), this.matAmberLed);
    pitLed.rotation.x = Math.PI / 2;
    pitLed.position.y = 0.02;
    this.studioGroup.add(pitLed);

    // 2. Elevated Warm-Oak Mezzanine Ring (Upper Tier)
    const mezShape = new THREE.Shape();
    mezShape.absarc(0, 0, 3.05, 0, Math.PI * 2, false);
    const mezHole = new THREE.Path();
    mezHole.absarc(0, 0, 2.22, 0, Math.PI * 2, true);
    mezShape.holes.push(mezHole);

    const mezGeo = new THREE.ExtrudeGeometry(mezShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 72,
    });
    mezGeo.rotateX(Math.PI / 2);
    const mezzanine = new THREE.Mesh(mezGeo, this.matOak);
    mezzanine.position.y = 1.62;
    mezzanine.castShadow = true;
    mezzanine.receiveShadow = true;
    this.studioGroup.add(mezzanine);

    // Brushed brass inner & outer trim rings on mezzanine
    const mezOuterBrass = new THREE.Mesh(new THREE.TorusGeometry(3.08, 0.026, 16, 96), this.matBrass);
    mezOuterBrass.rotation.x = Math.PI / 2;
    mezOuterBrass.position.y = 1.5;
    this.studioGroup.add(mezOuterBrass);

    const mezInnerBrass = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.022, 16, 96), this.matBrass);
    mezInnerBrass.rotation.x = Math.PI / 2;
    mezInnerBrass.position.y = 1.5;
    this.studioGroup.add(mezInnerBrass);

    // Slender glass & brass support columns
    const colAngles = [Math.PI * 0.28, Math.PI * 0.85, Math.PI * 1.18, Math.PI * 1.78];
    colAngles.forEach((ang) => {
      const r = 2.7;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.48, 20), this.matGlass);
      col.position.set(x, 0.72, z);
      this.studioGroup.add(col);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 20), this.matBrass);
      cap.position.set(x, 0.03, z);
      this.studioGroup.add(cap);

      const topCap = cap.clone();
      topCap.position.y = 1.38;
      this.studioGroup.add(topCap);
    });

    // Subtle curved brass back handrail inside the pit
    const rail = new THREE.Mesh(
      new THREE.TorusGeometry(2.65, 0.015, 10, 64, Math.PI * 1.1),
      this.matBrass
    );
    rail.rotation.x = Math.PI / 2;
    rail.rotation.z = Math.PI * 0.95;
    rail.position.y = 0.55;
    this.studioGroup.add(rail);

    // 3. Cantilevered Frosted-Glass Balcony (Right Side for PR Reviewer)
    const balconyGroup = new THREE.Group();
    balconyGroup.position.set(3.45, 1.16, 0.2);
    this.studioGroup.add(balconyGroup);

    const balconyDisc = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.12, 0.1, 48), this.matGlass);
    balconyDisc.receiveShadow = true;
    balconyGroup.add(balconyDisc);

    const balconyRim = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.028, 14, 64), this.matSteel);
    balconyRim.rotation.x = Math.PI / 2;
    balconyRim.position.y = 0.02;
    balconyGroup.add(balconyRim);

    const balconyRail = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.016, 10, 48, Math.PI * 1.35), this.matSteel);
    balconyRail.rotation.x = Math.PI / 2;
    balconyRail.rotation.z = -Math.PI * 0.68;
    balconyRail.position.y = 0.28;
    balconyGroup.add(balconyRail);

    // Cantilever connector arm into mezzanine
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.12, 0.72), this.matObsidian);
    arm.position.set(-0.92, 0.02, 0);
    balconyGroup.add(arm);

    // 4. Subtle Outer Orbital Halo Ring (Always present, completes the sculpture at 0 cloud agents)
    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.65, 0.012, 10, 128),
      new THREE.MeshBasicMaterial({ color: 0xe2b676, transparent: true, opacity: 0.28 })
    );
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.y = 0.12;
    this.studioGroup.add(haloRing);
    this.outerHalo = haloRing;

    // Tiny orbital tick dots around halo
    const tickGeo = new THREE.SphereGeometry(0.032, 10, 10);
    const tickMat = new THREE.MeshBasicMaterial({ color: 0xffd28a, transparent: true, opacity: 0.55 });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const dot = new THREE.Mesh(tickGeo, tickMat);
      dot.position.set(Math.cos(a) * 4.65, 0.12, Math.sin(a) * 4.65);
      this.studioGroup.add(dot);
    }
  }

  _registerPickable(meshOrGroup, meta) {
    meshOrGroup.traverse((child) => {
      if (child.isMesh) {
        child.userData.pickMeta = meta;
        this.pickables.push(child);
      }
    });
  }

  _buildCoreBots() {
    // A. Chief of Staff (Upper-left mezzanine)
    const cosPos = new THREE.Vector3(-1.35, 1.65, -2.1);
    const cosGroup = new THREE.Group();
    cosGroup.position.copy(cosPos);
    this.studioGroup.add(cosGroup);

    // Strategy pad underneath
    const cosPad = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.06, 36), this.matGlass);
    cosPad.position.y = 0.03;
    cosGroup.add(cosPad);

    const cosBody = new THREE.Group();
    cosGroup.add(cosBody);
    this.cosBody = cosBody;

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.12, 32), this.matPorcelain);
    base.position.y = 0.12;
    cosBody.add(base);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.38, 36, 28), this.matPorcelain);
    dome.position.y = 0.52;
    dome.castShadow = true;
    cosBody.add(dome);

    const eqBand = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.025, 14, 48), this.matBrass);
    eqBand.rotation.x = Math.PI / 2;
    eqBand.position.y = 0.48;
    cosBody.add(eqBand);

    // Ear pods
    [-0.38, 0.38].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 18), this.matBrass);
      ear.position.set(ex, 0.52, 0);
      cosBody.add(ear);
    });

    // Gold antenna + orb
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.24, 12), this.matBrass);
    ant.position.y = 0.99;
    cosBody.add(ant);
    const antOrb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 16, 16), this.matAmberLed);
    antOrb.position.y = 1.13;
    cosBody.add(antOrb);

    this.cosAnchor = new THREE.Vector3(cosPos.x, cosPos.y + 1.45, cosPos.z);
    this._registerPickable(cosGroup, { type: "bot", id: "2639a317" });

    // B. Engineering Lead (Sunken central obsidian pit)
    const leadPos = new THREE.Vector3(0.38, 0.02, -0.35);
    const leadGroup = new THREE.Group();
    leadGroup.position.copy(leadPos);
    this.studioGroup.add(leadGroup);

    // Torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.52, 24), this.matSteel);
    torso.position.y = 0.55;
    torso.castShadow = true;
    leadGroup.add(torso);

    // Head with glowing cyan visor eyes
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.98, 0.04);
    leadGroup.add(headGroup);
    this.leadHead = headGroup;

    const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.3, 0.32), this.matSteel);
    headBox.castShadow = true;
    headGroup.add(headBox);

    const visor = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.18), new THREE.MeshBasicMaterial({ color: 0x09131c }));
    visor.position.set(0, 0, 0.165);
    headGroup.add(visor);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    [-0.08, 0.08].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), eyeMat);
      eye.position.set(ex, 0.01, 0.17);
      headGroup.add(eye);
    });

    // Articulated typing arms
    this.leadArmL = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.38, 8, 16), this.matSteel);
    this.leadArmL.position.set(-0.26, 0.56, 0.28);
    this.leadArmL.rotation.x = 1.05;
    this.leadArmL.rotation.z = -0.22;
    leadGroup.add(this.leadArmL);

    this.leadArmR = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.38, 8, 16), this.matSteel);
    this.leadArmR.position.set(0.26, 0.56, 0.28);
    this.leadArmR.rotation.x = 1.05;
    this.leadArmR.rotation.z = 0.22;
    leadGroup.add(this.leadArmR);

    // Translucent cyan glowing terminal desk
    const deskBase = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.07, 0.62), this.matObsidianDark);
    deskBase.position.set(-0.35, 0.34, 0.62);
    deskBase.rotation.y = 0.24;
    leadGroup.add(deskBase);

    const termTex = createTerminalTexture();
    const screenMat = new THREE.MeshBasicMaterial({
      map: termTex,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 0.62), screenMat);
    screen.position.set(-0.38, 0.68, 0.78);
    screen.rotation.y = 0.24;
    screen.rotation.x = -0.28;
    leadGroup.add(screen);

    this.leadAnchor = new THREE.Vector3(leadPos.x, leadPos.y + 1.32, leadPos.z);
    this._registerPickable(leadGroup, { type: "bot", id: "7f85b4f3" });

    // C. PR Reviewer (Right cantilevered frosted-glass balcony)
    const revPos = new THREE.Vector3(3.45, 1.24, 0.2);
    const revGroup = new THREE.Group();
    revGroup.position.copy(revPos);
    this.studioGroup.add(revGroup);

    const revBody = new THREE.Group();
    revGroup.add(revBody);
    this.revBody = revBody;

    const revPed = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 28), this.matSteel);
    revPed.position.y = 0.07;
    revBody.add(revPed);

    const revSphere = new THREE.Mesh(new THREE.SphereGeometry(0.32, 32, 24), this.matPorcelain);
    revSphere.position.y = 0.42;
    revSphere.castShadow = true;
    revBody.add(revSphere);

    // Glowing emerald monocle lens
    const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 14, 32), this.matSteel);
    lensRing.position.set(-0.18, 0.44, 0.24);
    lensRing.rotation.y = -0.58;
    revBody.add(lensRing);

    const lensGlow = new THREE.Mesh(
      new THREE.CircleGeometry(0.125, 24),
      new THREE.MeshBasicMaterial({ color: 0x4ade80 })
    );
    lensGlow.position.set(-0.185, 0.44, 0.246);
    lensGlow.rotation.y = -0.58;
    revBody.add(lensGlow);

    // Floating translucent green ✓ LGTM holographic sign
    const lgtmTex = createLgtmTexture();
    const lgtmSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.52, 0.65),
      new THREE.MeshBasicMaterial({
        map: lgtmTex,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    lgtmSign.position.set(0.05, 1.24, -0.08);
    lgtmSign.rotation.y = -0.22;
    revGroup.add(lgtmSign);
    this.lgtmSign = lgtmSign;

    this.revAnchor = new THREE.Vector3(revPos.x, revPos.y + 1.82, revPos.z);
    this._registerPickable(revGroup, { type: "bot", id: "b108bc00" });

    // Key 3D positions for handoff arcs
    this.posCos = new THREE.Vector3(cosPos.x + 0.35, cosPos.y + 0.12, cosPos.z + 0.4);
    this.posLead = new THREE.Vector3(leadPos.x - 0.1, leadPos.y + 0.45, leadPos.z + 0.3);
    this.posRev = new THREE.Vector3(revPos.x - 0.45, revPos.y + 0.25, revPos.z);
  }

  _createDuckBot(status) {
    const g = new THREE.Group();
    const mat = status === "error"
      ? new THREE.MeshStandardMaterial({ color: 0xe07a7a, roughness: 0.3, metalness: 0.72 })
      : this.matBronze;

    // Rounded duck body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 18), mat);
    body.scale.set(1.05, 0.85, 1.22);
    body.position.y = 0.22;
    body.castShadow = true;
    g.add(body);

    // Duck head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 24, 18), mat);
    head.position.set(0, 0.47, 0.08);
    head.castShadow = true;
    g.add(head);

    // Cute metallic beak
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.14, 16), this.matBrass);
    beak.rotation.x = Math.PI / 2;
    beak.scale.set(1.2, 1, 0.65);
    beak.position.set(0, 0.44, 0.26);
    g.add(beak);

    // Glowing eyes
    const eyeColor = status === "error" ? 0xfb7185 : status === "pr_open" ? 0x4ade80 : 0x67e8f9;
    const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });
    [-0.065, 0.065].forEach((ex) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), eyeMat);
      eye.position.set(ex, 0.5, 0.22);
      g.add(eye);
    });

    // Little side wings
    [-0.22, 0.22].forEach((wx) => {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 12), this.matBrass);
      wing.scale.set(0.45, 0.85, 1.35);
      wing.position.set(wx, 0.24, -0.02);
      g.add(wing);
    });

    // Error siren light on top if errored
    if (status === "error") {
      const siren = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 14), new THREE.MeshBasicMaterial({ color: 0xfb7185 }));
      siren.position.set(0, 0.69, 0.06);
      g.add(siren);
      g.userData.siren = siren;
    }

    return g;
  }

  _addArc(start, end, lift, colorHex, speed, glowTex, choices = [], subtle = false) {
    const mid = start.clone().lerp(end, 0.5);
    mid.y += lift;
    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const tubeGeo = new THREE.TubeGeometry(curve, 44, 0.015, 8, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: subtle ? 0.23 : 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    this.arcGroup.add(tube);

    const orb = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    orb.scale.set(0.42, 0.42, 1);
    this.arcGroup.add(orb);

    const orbEntry = { curve, orb, speed, phase: Math.random() };
    this.orbs.push(orbEntry);
    if (subtle) orb.visible = false;
    if (choices.length) {
      const hit = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 44, 0.12, 8, false),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })
      );
      const arc = { tube, hit, curve, choices, baseOpacity: tubeMat.opacity, subtle };
      hit.userData.arc = arc;
      tube.raycast = () => {};
      this.arcGroup.add(hit);
      this.arcs.push(arc);
      this.arcHits.push(hit);
    }
  }

  _pickArc(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.pickables, false);
    if (hits.length && hits[0].object.userData.pickMeta) return { meta: hits[0].object.userData.pickMeta };
    const arcHits = this.raycaster.intersectObjects(this.arcHits, false);
    if (arcHits.length) return { arc: arcHits[0].object.userData.arc };
    return {};
  }

  _highlightArc(arc) {
    this.hoveredArc = arc || null;
    for (const a of this.arcs) {
      const active = a === this.hoveredArc;
      a.tube.material.opacity = active ? 1 : a.baseOpacity;
    }
    this.renderer.domElement.style.cursor = arc ? "pointer" : "";
    const tip = document.getElementById("arcTooltip");
    if (tip) {
      tip.hidden = !arc;
      if (arc) {
        const names = arc.choices.map((id) => handoffById[id].label);
        tip.textContent = names.length > 2 ? names.slice(0, 2).join(" · ") + " · +" + (names.length - 2) : names.join(" · ");
      }
    }
  }

  updateFromFeed(feed) {
    this.feed = feed;

    // Clear previous cloud pads, arcs, and labels
    while (this.cloudGroup.children.length) this.cloudGroup.remove(this.cloudGroup.children[0]);
    while (this.arcGroup.children.length) this.arcGroup.remove(this.arcGroup.children[0]);
    this.orbs = [];
    this.arcs = [];
    this.arcHits = [];
    this.hoveredArc = null;
    const arcTip = document.getElementById("arcTooltip");
    if (arcTip) arcTip.hidden = true;
    this.renderer.domElement.style.cursor = "";
    this.duckBots = [];
    this.labelAnchors = [];
    this.pickables = this.pickables.filter((m) => m.userData.pickMeta?.type === "bot");

    const bots = feed.bots || [];
    const cloudAgents = feed.cloud_agents || [];

    const cosBot = bots.find((b) => b.room === "ops");
    const leadBot = bots.find((b) => b.room === "lead");
    const revBot = bots.find((b) => b.room === "review");

    // Core handoff arcs (always glowing gracefully!)
    const cosSpeed = cosBot?.status === "active" ? 0.24 : 0.14;
    const revSpeed = revBot?.status === "active" ? 0.22 : 0.13;
    this._addArc(this.posCos, this.posLead, 0.95, 0xffd28a, cosSpeed, this.glowGoldTex, handoffsBetween("COS", "EL"));
    this._addArc(this.posLead, this.posRev, 1.05, 0x86efac, revSpeed, this.glowGreenTex, handoffsBetween("EL", "PRR"));

    // Core floating labels
    if (cosBot) {
      this.labelAnchors.push({
        type: "bot",
        id: cosBot.id,
        name: cosBot.name,
        state: cosBot.doing_now,
        color: "#e2b676",
        pos: this.cosAnchor,
      });
    }
    if (leadBot) {
      this.labelAnchors.push({
        type: "bot",
        id: leadBot.id,
        name: leadBot.name,
        state: leadBot.doing_now,
        color: "#67e8f9",
        pos: this.leadAnchor,
      });
    }
    if (revBot) {
      this.labelAnchors.push({
        type: "bot",
        id: revBot.id,
        name: revBot.name,
        state: revBot.doing_now,
        color: "#4ade80",
        pos: this.revAnchor,
      });
    }

    // Dynamic Orbital Ring for Cloud Agents
    if (cloudAgents.length === 0) {
      // Subtle standby ambient arc to the orbital halo so 0-agent state feels calm & complete
      this.targetCamDist = 10.6;
      const haloPtL = new THREE.Vector3(-4.65, 0.12, 0.4);
      const haloPtR = new THREE.Vector3(3.2, 0.12, 3.35);
      this._addArc(this.posLead, haloPtL, 0.85, 0xe2b676, 0.11, this.glowGoldTex, ["build_brief", "build_complete", "scoped_fix"]);
      this._addArc(haloPtR, this.posLead, 0.85, 0xe2b676, 0.09, this.glowGoldTex, ["build_complete", "build_brief", "scoped_fix"]);
    } else {
      const innerCount = Math.min(cloudAgents.length, 8);
      const outerCount = Math.max(0, cloudAgents.length - 8);
      this.targetCamDist = outerCount > 0 ? 12.8 : 10.8;

      if (outerCount > 0) {
        const secondHalo = new THREE.Mesh(
          new THREE.TorusGeometry(6.1, 0.012, 10, 128),
          new THREE.MeshBasicMaterial({ color: 0xe2b676, transparent: true, opacity: 0.24 })
        );
        secondHalo.rotation.x = Math.PI / 2;
        secondHalo.position.y = 0.06;
        this.cloudGroup.add(secondHalo);
      }

      cloudAgents.forEach((ca, idx) => {
        const isOuter = idx >= 8;
        const ringIdx = isOuter ? idx - 8 : idx;
        const ringTotal = isOuter ? outerCount : innerCount;
        const radius = isOuter ? 6.1 : 4.65;
        const angle = (ringIdx / ringTotal) * Math.PI * 2 + (isOuter ? 0.35 : 0.62);
        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;
        const y = isOuter ? 0.05 : 0.12;

        const padGroup = new THREE.Group();
        padGroup.position.set(x, y, z);
        this.cloudGroup.add(padGroup);

        const padDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.56, 0.14, 36), this.matObsidian);
        padDisc.receiveShadow = true;
        padGroup.add(padDisc);

        const ringColor = ca.status === "error" ? 0xfb7185 : ca.status === "pr_open" ? 0x4ade80 : 0x67e8f9;
        const padRim = new THREE.Mesh(
          new THREE.TorusGeometry(0.66, 0.022, 12, 48),
          new THREE.MeshBasicMaterial({ color: ringColor })
        );
        padRim.rotation.x = Math.PI / 2;
        padRim.position.y = 0.05;
        padGroup.add(padRim);

        const duck = this._createDuckBot(ca.status);
        duck.position.y = 0.07;
        duck.lookAt(0, 0.07, 0);
        padGroup.add(duck);
        this.duckBots.push({ mesh: duck, status: ca.status, phase: idx * 1.1 });

        this._registerPickable(padGroup, { type: "cloud", id: ca.id });

        const podVec = new THREE.Vector3(x, y + 0.3, z);
        const glowTex = ca.status === "error" ? this.glowRedTex : ca.status === "pr_open" ? this.glowGreenTex : this.glowGoldTex;
        this._addArc(this.posLead, podVec, 1.1, ringColor, ca.status === "running" ? 0.3 : 0.18, glowTex, ["build_brief", "build_complete", "scoped_fix"]);
        if (ca.status === "pr_open") {
          this._addArc(podVec, this.posLead, 1.65, 0x4ade80, 0.25, this.glowGreenTex, ["build_complete", "build_brief", "scoped_fix"], true);
        }

        this.labelAnchors.push({
          type: "cloud",
          id: ca.id,
          name: ca.title,
          state: ca.doing_now,
          color: ca.status === "error" ? "#fb7185" : ca.status === "pr_open" ? "#4ade80" : "#67e8f9",
          pos: new THREE.Vector3(x, y + 0.98, z),
        });
      });
    }

    // Quiet supporting pathways; details remain hidden until selected.
    this._addArc(new THREE.Vector3(-3.9, 0.65, -2.8), this.posCos, 0.65, 0xc9a27c, 0.08, this.glowGoldTex,
      ["context_graph_sync", "context_review", "context_health"], true);
    this._addArc(this.posCos, new THREE.Vector3(-4.2, 0.25, -1.25), 0.55, 0x67e8f9, 0.08, this.glowGoldTex,
      ["verification_request", "verification_result"], true);
    this._addArc(new THREE.Vector3(4.25, 0.12, -2.4), this.posLead, 0.65, 0xc9a27c, 0.08, this.glowGoldTex,
      ["post_merge_check"], true);

    this._rebuildLabelDom();
  }

  _rebuildLabelDom() {
    this.labelLayer.innerHTML = "";
    this.labelEls = this.labelAnchors.map((item) => {
      const el = document.createElement("div");
      el.className = "station-tag";
      el.innerHTML = `<span class="tag-dot" style="background:${item.color};box-shadow:0 0 8px ${item.color}"></span><span class="tag-name">${this._esc(item.name)}</span><span class="tag-sep">·</span><span class="tag-state">${this._esc(item.state)}</span>`;
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        this.onSelect(item.type, item.id);
      });
      this.labelLayer.appendChild(el);
      return { el, pos: item.pos };
    });
  }

  _esc(s) {
    return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  resetView() {
    this.camera.position.copy(this.defaultCamPos);
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();
  }

  _bindEvents() {
    window.addEventListener("resize", () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });

    let downX = 0;
    let downY = 0;
    this.renderer.domElement.addEventListener("pointerdown", (e) => {
      downX = e.clientX;
      downY = e.clientY;
    });
    this.renderer.domElement.addEventListener("pointermove", (e) => {
      if (e.buttons) {
        this._highlightArc(null);
        return;
      }
      const picked = this._pickArc(e);
      this._highlightArc(picked.arc || null);
      if (picked.meta) this.renderer.domElement.style.cursor = "pointer";
      const tip = document.getElementById("arcTooltip");
      if (tip && picked.arc) {
        tip.style.left = Math.min(window.innerWidth - 280, e.clientX + 14) + "px";
        tip.style.top = Math.max(60, e.clientY - 36) + "px";
      }
    });
    this.renderer.domElement.addEventListener("pointerleave", () => this._highlightArc(null));
    this.renderer.domElement.addEventListener("pointerup", (e) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const picked = this._pickArc(e);
      if (picked.meta) {
        this.onSelect(picked.meta.type, picked.meta.id);
      } else if (picked.arc) {
        this.onSelect("handoff", picked.arc.choices[0], picked.arc.choices);
      } else {
        this.onSelect(null, null);
      }
    });
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    const t = this.clock.getElapsedTime();

    // Gentle idle architectural hover
    if (this.studioGroup) {
      this.studioGroup.position.y = Math.sin(t * 0.7) * 0.045;
    }
    if (this.cosBody) {
      this.cosBody.position.y = Math.sin(t * 1.9) * 0.04;
      this.cosBody.rotation.y = Math.sin(t * 0.65) * 0.35;
    }
    if (this.leadArmL && this.leadArmR) {
      this.leadArmL.rotation.x = 1.05 + Math.sin(t * 9.5) * 0.12;
      this.leadArmR.rotation.x = 1.05 + Math.cos(t * 9.5) * 0.12;
      this.leadHead.rotation.y = Math.sin(t * 1.1) * 0.12;
    }
    if (this.revBody && this.lgtmSign) {
      this.revBody.rotation.y = Math.sin(t * 0.9) * 0.25;
      this.lgtmSign.position.y = 1.24 + Math.sin(t * 1.6) * 0.035;
    }
    if (this.outerHalo) {
      this.outerHalo.material.opacity = 0.22 + Math.sin(t * 1.4) * 0.08;
    }

    // Duck bot animations
    for (const d of this.duckBots) {
      if (d.status === "error") {
        d.mesh.rotation.z = Math.sin(t * 12 + d.phase) * 0.12;
        if (d.mesh.userData.siren) {
          d.mesh.userData.siren.visible = Math.sin(t * 10) > 0;
        }
      } else {
        d.mesh.position.y = 0.07 + Math.sin(t * 2.4 + d.phase) * 0.03;
      }
    }

    // Animate luminous orbs along Bezier arcs
    for (const o of this.orbs) {
      const u = (t * o.speed + o.phase) % 1;
      o.curve.getPoint(u, o.orb.position);
      const pulse = 0.34 + Math.sin(t * 6 + o.phase * 10) * 0.06;
      o.orb.scale.set(pulse, pulse, 1);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    // Project 3D anchors to 2D floating tags
    if (this.labelEls) {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const tmp = new THREE.Vector3();
      for (const item of this.labelEls) {
        tmp.copy(item.pos);
        tmp.y += this.studioGroup.position.y;
        tmp.project(this.camera);
        if (tmp.z > 1) {
          item.el.style.opacity = "0";
        } else {
          const sx = (tmp.x * 0.5 + 0.5) * w;
          const sy = (-tmp.y * 0.5 + 0.5) * h;
          item.el.style.opacity = "1";
          item.el.style.left = sx.toFixed(1) + "px";
          item.el.style.top = sy.toFixed(1) + "px";
        }
      }
    }
  }
}
