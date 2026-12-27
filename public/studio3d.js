import { handoffsBetween, handoffById } from "./factory-flow-data.js";
import { OFFICE_CAST } from "./office-cast.js";
import * as THREE from "https://esm.sh/three@0.170.0";
import { OrbitControls } from "https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";
import { EffectComposer } from "https://esm.sh/three@0.170.0/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "https://esm.sh/three@0.170.0/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "https://esm.sh/three@0.170.0/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "https://esm.sh/three@0.170.0/examples/jsm/postprocessing/OutputPass.js";

/* ============================================================================
 * Procedural Studio Textures & Rounded-Rect Shape Helpers
 * ========================================================================== */

function createRoundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  const rr = Math.min(r, hw, hh);
  s.moveTo(-hw + rr, -hh);
  s.lineTo(hw - rr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  s.lineTo(hw, hh - rr);
  s.quadraticCurveTo(hw, hh, hw - rr, hh);
  s.lineTo(-hw + rr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  s.lineTo(-hw, -hh + rr);
  s.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  return s;
}

function createRoundedRectPath(w, h, r) {
  const p = new THREE.Path();
  const hw = w / 2;
  const hh = h / 2;
  const rr = Math.min(r, hw, hh);
  p.moveTo(-hw + rr, -hh);
  p.lineTo(hw - rr, -hh);
  p.quadraticCurveTo(hw, -hh, hw, -hh + rr);
  p.lineTo(hw, hh - rr);
  p.quadraticCurveTo(hw, hh, hw - rr, hh);
  p.lineTo(-hw + rr, hh);
  p.quadraticCurveTo(-hw, hh, -hw, hh - rr);
  p.lineTo(-hw, -hh + rr);
  p.quadraticCurveTo(-hw, -hh, -hw + rr, -hh);
  return p;
}

function createStudioBackdropTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(512, 430, 40, 512, 512, 680);
  g.addColorStop(0.0, "#564c44");
  g.addColorStop(0.32, "#423a34");
  g.addColorStop(0.68, "#2c2622");
  g.addColorStop(1.0, "#1c1816");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 1024);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStudioPMREM(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x28221e);

  const topBox = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff4e4).multiplyScalar(2.3), side: THREE.DoubleSide })
  );
  topBox.position.set(0, 9, 1);
  topBox.rotation.x = Math.PI / 2;
  envScene.add(topBox);

  const rimRight = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 7),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd79e).multiplyScalar(1.9), side: THREE.DoubleSide })
  );
  rimRight.position.set(10, 4, -7);
  rimRight.lookAt(0, 1, 0);
  envScene.add(rimRight);

  const fillLeft = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf0e7dc).multiplyScalar(1.35), side: THREE.DoubleSide })
  );
  fillLeft.position.set(-10, 3.5, 6);
  fillLeft.lookAt(0, 1, 0);
  envScene.add(fillLeft);

  const coolAccent = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 3),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xbce7f5).multiplyScalar(0.75), side: THREE.DoubleSide })
  );
  coolAccent.position.set(0, 2, 11);
  coolAccent.lookAt(0, 1, 0);
  envScene.add(coolAccent);

  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: 0x352c26, side: THREE.DoubleSide })
  );
  floorBounce.position.set(0, -6, 0);
  floorBounce.rotation.x = -Math.PI / 2;
  envScene.add(floorBounce);

  const envRT = pmrem.fromScene(envScene, 0.045);
  pmrem.dispose();
  return envRT.texture;
}

function createPolarWalnutTexture() {
  const size = 1024;
  const cx = size / 2;
  const cy = size / 2;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  const baseGrad = ctx.createRadialGradient(cx, cy, size * 0.30, cx, cy, size * 0.51);
  baseGrad.addColorStop(0.0, "#8f6540");
  baseGrad.addColorStop(0.35, "#a6774d");
  baseGrad.addColorStop(0.72, "#976942");
  baseGrad.addColorStop(1.0, "#7c5433");
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  const steps = 180;
  for (let i = 0; i < 150; i++) {
    const t = i / 150;
    const rBase = size * (0.31 + t * 0.195);
    const dark = i % 3 === 0;
    const highlight = i % 5 === 0;
    ctx.strokeStyle = dark
      ? `rgba(54, 32, 16, ${(0.11 + (i % 4) * 0.03).toFixed(3)})`
      : highlight
        ? "rgba(232, 195, 148, 0.085)"
        : "rgba(74, 46, 24, 0.065)";
    ctx.lineWidth = dark ? 1.6 : 1.1;

    const a2 = 1.6 + (i % 5) * 0.45;
    const a3 = 1.1 + (i % 3) * 0.4;
    const a5 = 0.65;
    const p2 = i * 0.37;
    const p3 = i * 0.23;
    const p5 = i * 0.19;

    ctx.beginPath();
    for (let s = 0; s <= steps; s++) {
      const ang = (s / steps) * Math.PI * 2;
      const r =
        rBase +
        Math.sin(ang * 2 + p2) * a2 +
        Math.cos(ang * 3 + p3) * a3 +
        Math.sin(ang * 5 + p5) * a5;
      const x = cx + Math.cos(ang) * r;
      const y = cy + Math.sin(ang) * r;
      if (s === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  for (let i = 0; i < 420; i++) {
    const ang = (i * 2.39996) % (Math.PI * 2);
    const r = size * (0.33 + (((i * 73) % 1000) / 1000) * 0.165);
    const arcLen = 0.025 + ((i * 19) % 10) * 0.005;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(44, 26, 12, 0.08)" : "rgba(235, 200, 155, 0.05)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, ang, ang + arcLen);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createSeamlessRimWalnutTexture() {
  const w = 1024;
  const h = 128;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, "#a8794f");
  grad.addColorStop(0.45, "#946740");
  grad.addColorStop(1.0, "#754f2f");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 54; i++) {
    const yBase = (i / 54) * h;
    const isDark = i % 3 === 0;
    ctx.strokeStyle = isDark ? "rgba(48, 28, 13, 0.15)" : "rgba(228, 190, 144, 0.07)";
    ctx.lineWidth = isDark ? 1.5 : 1.0;
    const p1 = i * 0.51;
    const p2 = i * 0.29;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const t = (x / w) * Math.PI * 2;
      const y = yBase + Math.sin(t * 2 + p1) * 2.1 + Math.cos(t * 5 + p2) * 0.9;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createLgtmTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 440;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, 1024, 440);

  ctx.save();
  ctx.shadowColor = "rgba(167, 243, 208, 0.78)";
  ctx.shadowBlur = 16;
  ctx.strokeStyle = "rgba(236, 253, 245, 0.98)";
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.arc(228, 220, 80, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(190, 222);
  ctx.lineTo(217, 250);
  ctx.lineTo(270, 190);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();

  ctx.fillStyle = "rgba(238, 254, 246, 0.98)";
  ctx.font = "600 156px Inter, -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("LGTM", 362, 228);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createGlowSpriteTexture(innerHex, midHex) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 1, 64, 64, 62);
  g.addColorStop(0.0, "#ffffff");
  g.addColorStop(0.18, innerHex);
  g.addColorStop(0.48, midHex);
  g.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 122);
  g.addColorStop(0, "rgba(10, 8, 7, 0.65)");
  g.addColorStop(0.55, "rgba(10, 8, 7, 0.30)");
  g.addColorStop(1, "rgba(10, 8, 7, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function createHonedFloorTexture() {
  const size = 1024;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const cx = size / 2;
  const cy = size / 2;

  // Deep warm honed-travertine / smoked-oak base gradient
  const base = ctx.createRadialGradient(cx, cy, 40, cx, cy, size * 0.52);
  base.addColorStop(0.0, "#29231f");
  base.addColorStop(0.38, "#211c19");
  base.addColorStop(0.75, "#191513");
  base.addColorStop(1.0, "#13100e");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic travertine mineral veining
  for (let i = 0; i < 160; i++) {
    const y = (i / 160) * size + Math.sin(i * 1.7) * 5;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(210, 185, 152, 0.028)" : "rgba(8, 6, 5, 0.055)";
    ctx.lineWidth = i % 5 === 0 ? 2.2 : 1.0;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 24) {
      const yy = y + Math.sin(x * 0.014 + i * 0.43) * 3.5 + Math.cos(x * 0.031 + i) * 1.4;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  // Subtle architectural stone-slab radial & concentric hairline seams
  ctx.strokeStyle = "rgba(196, 165, 118, 0.055)";
  ctx.lineWidth = 1.0;
  [105, 175, 255, 340, 425].forEach((r) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 105, cy + Math.sin(a) * 105);
    ctx.lineTo(cx + Math.cos(a) * 460, cy + Math.sin(a) * 460);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createFloorAlphaMap() {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.28, size / 2, size / 2, size * 0.49);
  g.addColorStop(0.0, "#ffffff");
  g.addColorStop(0.55, "#f0f0f0");
  g.addColorStop(0.82, "#686868");
  g.addColorStop(1.0, "#000000");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

function createHonedStoneMaps() {
  const size = 512;
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");

  // Deep honed-travertine / brushed-slate base
  actx.fillStyle = "#191614";
  actx.fillRect(0, 0, size, size);
  rctx.fillStyle = "rgb(148, 148, 148)";
  rctx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random helper for repeatable tactile stone grain
  let seed = 13379;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Broad mottled travertine mineral patches
  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 24 + rand() * 72;
    const ry = 8 + rand() * 26;
    const light = rand() > 0.48;
    actx.fillStyle = light ? "rgba(214, 192, 162, 0.032)" : "rgba(6, 5, 4, 0.065)";
    actx.beginPath();
    actx.ellipse(x, y, rx, ry, rand() * 0.4 - 0.2, 0, Math.PI * 2);
    actx.fill();

    const rVal = light ? 124 : 172;
    rctx.fillStyle = `rgba(${rVal}, ${rVal}, ${rVal}, 0.22)`;
    rctx.beginPath();
    rctx.ellipse(x, y, rx, ry, rand() * 0.4 - 0.2, 0, Math.PI * 2);
    rctx.fill();
  }

  // Fine organic mineral veining & honed brush strokes
  for (let i = 0; i < 110; i++) {
    const y0 = rand() * size;
    const warm = i % 3 === 0;
    actx.strokeStyle = warm ? "rgba(205, 178, 142, 0.048)" : "rgba(8, 6, 5, 0.075)";
    actx.lineWidth = warm ? 1.1 : 1.5;
    actx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const yy = y0 + Math.sin(x * 0.022 + i * 0.7) * 4.2 + Math.cos(x * 0.05 + i) * 1.6;
      if (x === 0) actx.moveTo(x, yy);
      else actx.lineTo(x, yy);
    }
    actx.stroke();

    const rv = warm ? 116 : 176;
    rctx.strokeStyle = `rgba(${rv}, ${rv}, ${rv}, 0.25)`;
    rctx.lineWidth = 1.4;
    rctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const yy = y0 + Math.sin(x * 0.022 + i * 0.7) * 4.2;
      if (x === 0) rctx.moveTo(x, yy);
      else rctx.lineTo(x, yy);
    }
    rctx.stroke();
  }

  // Micro-mineral speckle for close-up architectural realism
  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 0.8 + rand() * 1.6;
    const bright = rand() > 0.55;
    actx.fillStyle = bright ? "rgba(225, 204, 175, 0.042)" : "rgba(5, 4, 4, 0.065)";
    actx.fillRect(x, y, s, s);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 3);
  roughnessMap.anisotropy = 8;

  return { map, roughnessMap };
}

function createExecutiveDeskMaps() {
  const size = 512;
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");

  // Deep smoked-walnut / espresso leather base
  const grad = actx.createLinearGradient(0, 0, size, size * 0.35);
  grad.addColorStop(0.0, "#1c1512");
  grad.addColorStop(0.5, "#231a15");
  grad.addColorStop(1.0, "#191310");
  actx.fillStyle = grad;
  actx.fillRect(0, 0, size, size);

  rctx.fillStyle = "rgb(138, 138, 138)";
  rctx.fillRect(0, 0, size, size);

  let seed = 24683;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Fine smoked-walnut grain ribbons
  for (let i = 0; i < 150; i++) {
    const y0 = (i / 150) * size + (rand() - 0.5) * 3.0;
    const warm = i % 3 === 0;
    actx.strokeStyle = warm ? "rgba(168, 118, 76, 0.068)" : "rgba(10, 7, 5, 0.14)";
    actx.lineWidth = warm ? 1.0 : 1.35;
    actx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const yy = y0 + Math.sin(x * 0.018 + i * 0.45) * 2.8 + Math.cos(x * 0.042 + i) * 1.1;
      if (x === 0) actx.moveTo(x, yy);
      else actx.lineTo(x, yy);
    }
    actx.stroke();

    const rv = warm ? 116 : 162;
    rctx.strokeStyle = `rgba(${rv}, ${rv}, ${rv}, 0.28)`;
    rctx.lineWidth = 1.25;
    rctx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const yy = y0 + Math.sin(x * 0.018 + i * 0.45) * 2.8;
      if (x === 0) rctx.moveTo(x, yy);
      else rctx.lineTo(x, yy);
    }
    rctx.stroke();
  }

  // Subtle fine-grain espresso leather micro-pebble stipple for close-up tactility
  for (let i = 0; i < 2600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.7 + rand() * 1.2;
    const light = rand() > 0.52;
    actx.fillStyle = light ? "rgba(182, 138, 98, 0.045)" : "rgba(7, 5, 4, 0.085)";
    actx.fillRect(x, y, r, r);
    const rv = light ? 120 : 168;
    rctx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.22)`;
    rctx.fillRect(x, y, r, r);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1.5, 1.5);
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1.5, 1.5);
  roughnessMap.anisotropy = 8;

  return { map, roughnessMap };
}

function createDarkHonedStepMaps() {
  const size = 512;
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d");

  // Dark honed-basalt / travertine micro-grain matching pitFloor & outerDeckTop
  actx.fillStyle = "#1c1917";
  actx.fillRect(0, 0, size, size);
  rctx.fillStyle = "rgb(150, 150, 150)";
  rctx.fillRect(0, 0, size, size);

  let seed = 41927;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 20 + rand() * 58;
    const ry = 7 + rand() * 22;
    const light = rand() > 0.5;
    actx.fillStyle = light ? "rgba(210, 188, 158, 0.036)" : "rgba(6, 5, 4, 0.072)";
    actx.beginPath();
    actx.ellipse(x, y, rx, ry, rand() * 0.45 - 0.22, 0, Math.PI * 2);
    actx.fill();

    const rv = light ? 126 : 174;
    rctx.fillStyle = `rgba(${rv}, ${rv}, ${rv}, 0.24)`;
    rctx.beginPath();
    rctx.ellipse(x, y, rx, ry, rand() * 0.45 - 0.22, 0, Math.PI * 2);
    rctx.fill();
  }

  for (let i = 0; i < 95; i++) {
    const y0 = rand() * size;
    const warm = i % 3 === 0;
    actx.strokeStyle = warm ? "rgba(204, 176, 138, 0.052)" : "rgba(7, 6, 5, 0.082)";
    actx.lineWidth = warm ? 1.0 : 1.4;
    actx.beginPath();
    for (let x = 0; x <= size; x += 16) {
      const yy = y0 + Math.sin(x * 0.024 + i * 0.8) * 3.8 + Math.cos(x * 0.052 + i) * 1.4;
      if (x === 0) actx.moveTo(x, yy);
      else actx.lineTo(x, yy);
    }
    actx.stroke();
  }

  for (let i = 0; i < 2000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 0.8 + rand() * 1.5;
    const bright = rand() > 0.54;
    actx.fillStyle = bright ? "rgba(224, 202, 172, 0.048)" : "rgba(5, 4, 4, 0.072)";
    actx.fillRect(x, y, s, s);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.5, 3.5);
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3.5, 3.5);
  roughnessMap.anisotropy = 8;

  return { map, roughnessMap };
}

function createRearTwilightHorizonTexture() {
  const w = 1024;
  const h = 512;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // Serene, low-contrast Manhattan twilight gradient for rear 360° orbit continuity
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, "#141216");
  sky.addColorStop(0.30, "#1c181a");
  sky.addColorStop(0.60, "#2a201b");
  sky.addColorStop(0.78, "#3b2a1e");
  sky.addColorStop(0.90, "#221a15");
  sky.addColorStop(1.0, "#12100e");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Soft warm ambient twilight horizon band
  const band = ctx.createLinearGradient(0, h * 0.48, 0, h * 0.92);
  band.addColorStop(0.0, "rgba(242, 184, 118, 0.0)");
  band.addColorStop(0.55, "rgba(242, 184, 118, 0.18)");
  band.addColorStop(1.0, "rgba(242, 184, 118, 0.0)");
  ctx.fillStyle = band;
  ctx.fillRect(0, h * 0.48, w, h * 0.44);

  // Subtle distant twilight architectural silhouettes (low contrast so characters pop)
  let seed = 88213;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const horizonY = h * 0.80;
  let bx = 0;
  while (bx < w) {
    const bw = 18 + Math.floor(rand() * 38);
    const bh = 28 + Math.floor(rand() * 115);
    ctx.fillStyle = "rgba(11, 10, 12, 0.62)";
    ctx.fillRect(bx, horizonY - bh, bw - 2, bh + h * 0.22);

    // Very sparse soft warm distant penthouse lights
    for (let wy = horizonY - bh + 10; wy < horizonY - 8; wy += 12) {
      for (let wx = bx + 5; wx < bx + bw - 7; wx += 9) {
        if (rand() > 0.86) {
          ctx.fillStyle = `rgba(252, 214, 156, ${(0.14 + rand() * 0.22).toFixed(3)})`;
          ctx.fillRect(wx, wy, 2.5, 4);
        }
      }
    }
    bx += bw + Math.floor(rand() * 6);
  }

  // Distant upper-band twilight tower spires & warm crown lights
  const spireXs = [92, 238, 412, 578, 742, 916];
  for (let i = 0; i < spireXs.length; i++) {
    const sx = spireXs[i];
    const sw = 18 + (i % 3) * 8;
    const topY = h * (0.28 + (i % 2) * 0.09);
    const spireGrad = ctx.createLinearGradient(0, topY, 0, horizonY);
    spireGrad.addColorStop(0.0, "rgba(18, 15, 16, 0.34)");
    spireGrad.addColorStop(1.0, "rgba(10, 9, 11, 0.68)");
    ctx.fillStyle = spireGrad;
    ctx.fillRect(sx, topY, sw, horizonY - topY);

    // Subtle warm crown beacon + slender upper-floor window glints
    const crown = ctx.createRadialGradient(sx + sw * 0.5, topY + 3, 0, sx + sw * 0.5, topY + 3, 14);
    crown.addColorStop(0.0, "rgba(255, 214, 152, 0.24)");
    crown.addColorStop(1.0, "rgba(255, 214, 152, 0.0)");
    ctx.fillStyle = crown;
    ctx.beginPath();
    ctx.arc(sx + sw * 0.5, topY + 3, 14, 0, Math.PI * 2);
    ctx.fill();

    for (let wy = topY + 12; wy < horizonY - 20; wy += 14) {
      for (let wx = sx + 4; wx < sx + sw - 5; wx += 7) {
        if (rand() > 0.72) {
          ctx.fillStyle = `rgba(252, 212, 154, ${(0.11 + rand() * 0.16).toFixed(3)})`;
          ctx.fillRect(wx, wy, 2.2, 3.5);
        }
      }
    }
  }

  // Soft out-of-focus twilight bokeh near horizon
  for (let i = 0; i < 28; i++) {
    const x = rand() * w;
    const y = h * (0.64 + rand() * 0.20);
    const r = 8 + rand() * 20;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0.0, "rgba(255, 212, 150, 0.16)");
    g.addColorStop(1.0, "rgba(255, 208, 142, 0.0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ultra-subtle smoked penthouse glass panel sheen & brushed-brass mullion reflections
  const bays = 6;
  const bayW = w / bays;
  for (let b = 0; b < bays; b++) {
    const x0 = b * bayW;
    // Faint interior glass reflection gradient across each smoked bay
    const paneSheen = ctx.createLinearGradient(x0, 0, x0 + bayW, h * 0.75);
    paneSheen.addColorStop(0.0, "rgba(255, 224, 180, 0.032)");
    paneSheen.addColorStop(0.35, "rgba(255, 224, 180, 0.0)");
    paneSheen.addColorStop(0.75, "rgba(240, 200, 148, 0.018)");
    paneSheen.addColorStop(1.0, "rgba(255, 224, 180, 0.0)");
    ctx.fillStyle = paneSheen;
    ctx.fillRect(x0, 0, bayW, h);

    // Brushed-brass vertical mullion reflection + dark smoked-frame edge
    const mullionGlow = ctx.createLinearGradient(x0 - 8, 0, x0 + 8, 0);
    mullionGlow.addColorStop(0.0, "rgba(224, 183, 115, 0.0)");
    mullionGlow.addColorStop(0.5, "rgba(224, 183, 115, 0.14)");
    mullionGlow.addColorStop(1.0, "rgba(224, 183, 115, 0.0)");
    ctx.fillStyle = mullionGlow;
    ctx.fillRect(x0 - 8, 0, 16, h);

    ctx.fillStyle = "rgba(14, 11, 9, 0.42)";
    ctx.fillRect(x0 - 2.5, 0, 5, h);

    ctx.fillStyle = "rgba(232, 194, 128, 0.34)";
    ctx.fillRect(x0 - 0.8, 0, 1.6, h);
  }

  // Hairline horizontal penthouse glass transoms matching the front curtain wall
  for (const ty of [h * 0.20, h * 0.56]) {
    ctx.fillStyle = "rgba(12, 10, 9, 0.32)";
    ctx.fillRect(0, ty - 1.5, w, 3.0);
    ctx.fillStyle = "rgba(228, 188, 122, 0.22)";
    ctx.fillRect(0, ty - 0.5, w, 1.0);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createFlutedWalnutTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0.0, "#3b2618");
  grad.addColorStop(0.5, "#4a3120");
  grad.addColorStop(1.0, "#342114");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 90; i++) {
    const xBase = (i / 90) * w;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(22, 12, 6, 0.24)" : "rgba(180, 134, 88, 0.08)";
    ctx.lineWidth = i % 4 === 0 ? 2.0 : 1.1;
    ctx.beginPath();
    for (let y = 0; y <= h; y += 16) {
      const x = xBase + Math.sin(y * 0.018 + i * 0.6) * 2.4;
      if (y === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createPenthouseSkylineTexture() {
  const w = 2048;
  const h = 768;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  // Moody twilight warm-golden penthouse horizon gradient
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, "#121013");
  sky.addColorStop(0.42, "#1c1716");
  sky.addColorStop(0.68, "#2b2019");
  sky.addColorStop(0.78, "#3e2b1d");
  sky.addColorStop(0.86, "#221914");
  sky.addColorStop(1.0, "#120f0d");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Subtle golden evening horizon atmospheric band
  const horizonGlow = ctx.createRadialGradient(w * 0.5, h * 0.77, 40, w * 0.5, h * 0.77, w * 0.48);
  horizonGlow.addColorStop(0.0, "rgba(255, 198, 120, 0.22)");
  horizonGlow.addColorStop(0.45, "rgba(235, 165, 92, 0.09)");
  horizonGlow.addColorStop(1.0, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = horizonGlow;
  ctx.fillRect(0, 0, w, h);

  // Deterministic pseudo-random helper for clean architectural skyline silhouettes & soft bokeh
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Far background mist towers
  ctx.fillStyle = "rgba(22, 18, 17, 0.65)";
  for (let i = 0; i < 42; i++) {
    const bw = 26 + rand() * 58;
    const bh = 70 + rand() * 190;
    const bx = rand() * w;
    ctx.fillRect(bx, h * 0.80 - bh, bw, bh + h * 0.22);
  }

  // Midground sleek glass-tower silhouettes
  for (let i = 0; i < 34; i++) {
    const bw = 22 + rand() * 52;
    const bh = 55 + rand() * 165;
    const bx = (i / 34) * w + (rand() - 0.5) * 38;
    const by = h * 0.82 - bh;
    ctx.fillStyle = "rgba(16, 13, 13, 0.86)";
    ctx.fillRect(bx, by, bw, bh + h * 0.2);

    // Subtle warm golden lit window rows (sparse, refined, never cluttered)
    const cols = Math.max(2, Math.floor(bw / 11));
    const rows = Math.max(3, Math.floor(bh / 14));
    for (let r = 1; r < rows - 1; r++) {
      if (rand() > 0.42) continue;
      for (let col = 0; col < cols; col++) {
        if (rand() > 0.34) continue;
        const wx = bx + 4 + col * ((bw - 8) / cols);
        const wy = by + 6 + r * 13;
        const alpha = 0.14 + rand() * 0.26;
        ctx.fillStyle = rand() > 0.2
          ? `rgba(255, 212, 146, ${alpha.toFixed(2)})`
          : `rgba(195, 224, 248, ${(alpha * 0.7).toFixed(2)})`;
        ctx.fillRect(wx, wy, 4.5, 2.5);
      }
    }
  }

  // Soft out-of-focus warm evening bokeh orbs near horizon
  for (let i = 0; i < 58; i++) {
    const bx = rand() * w;
    const by = h * 0.64 + rand() * (h * 0.22);
    const br = 4 + rand() * 16;
    const bg = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    const warm = rand() > 0.22;
    bg.addColorStop(0.0, warm ? "rgba(255, 220, 158, 0.22)" : "rgba(186, 226, 255, 0.14)");
    bg.addColorStop(0.55, warm ? "rgba(255, 190, 110, 0.08)" : "rgba(160, 208, 245, 0.05)");
    bg.addColorStop(1.0, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createPolarRingCapGeometry(innerR, outerR, segments = 128, flipDown = false) {
  const geom = new THREE.RingGeometry(innerR, outerR, segments, 1);
  geom.rotateX(flipDown ? Math.PI / 2 : -Math.PI / 2);
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  const invSpan = 1 / (outerR * 2.04);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    uv.setXY(i, 0.5 + x * invSpan, 0.5 + z * invSpan);
  }
  uv.needsUpdate = true;
  return geom;
}

/* ============================================================================
 * Main 3D Orbital Studio Class — True Physically-Beveled 3D Sculpted Relief Tiles
 * ========================================================================== */

export class OrbitalStudio3D {
  constructor(container, labelLayer, { onSelect } = {}) {
    this.container = container;
    this.labelLayer = labelLayer;
    this.onSelect = onSelect || (() => {});

    this.stations = new Map();
    this.tiles = [];
    this.holoFloaters = [];
    this.cloudEntries = [];
    this.dockingMedallions = [];
    this.arcs = [];
    this.pickables = [];
    this.focusedHandoffId = null;

    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-9, -9);
    this.downPos = { x: 0, y: 0 };
    this.texLoader = new THREE.TextureLoader();
    this.gltfLoader = new GLTFLoader();
    this.modelCache = new Map();
    this._pendingModels = 0;
    this._loadedModelCount = 0;
    this._contactShadowTex = createContactShadowTexture();

    // Hero 3/4 vantage framing seated David, seated Michael, standing Creed, and standing Dwights
    this.defaultCamPos = new THREE.Vector3(1.05, 4.45, 13.5);
    this.defaultTarget = new THREE.Vector3(0.0, 1.22, 0.0);
    this.camAnim = null;

    this.lgtmGroup = null;
    this.elPitLight = null;

    this._initScene();
    this._buildMaterials();
    this._buildArchitecture();
    this._buildCoreCast();
    this._buildCoreArcs();
    this._bindEvents();
    this._animate();
  }

  _initScene() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = createStudioBackdropTexture();

    this.camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100);
    this.camera.position.copy(this.defaultCamPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene.environment = createStudioPMREM(this.renderer);
    if ("environmentIntensity" in this.scene) {
      this.scene.environmentIntensity = 1.02;
    }

    this.composer = null;
    try {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.45, 0.96);
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(new OutputPass());
    } catch {
      this.composer = null;
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = false;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 19.5;
    this.controls.minPolarAngle = 0.20;
    this.controls.maxPolarAngle = Math.PI * 0.48;
    this.controls.target.copy(this.defaultTarget);
    this.controls.addEventListener("start", () => {
      this.camAnim = null;
    });
    this.controls.update();

    const hemi = new THREE.HemisphereLight(0xfff3e2, 0x231d19, 0.66);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff0da, 1.45);
    keyLight.position.set(6.8, 12.0, 8.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.00035;
    keyLight.shadow.normalBias = 0.015;
    this.scene.add(keyLight);

    const warmRim = new THREE.DirectionalLight(0xffd596, 1.12);
    warmRim.position.set(-7.5, 6.4, -6.5);
    this.scene.add(warmRim);

    const coolFill = new THREE.DirectionalLight(0xcfe8ff, 0.64);
    coolFill.position.set(-5.2, 3.4, 8.2);

    const rearFill = new THREE.DirectionalLight(0xfff1dc, 1.15);
    rearFill.position.set(0.5, 5.5, -10.5);
    this.scene.add(rearFill);
    this.scene.add(coolFill);

    const pitSpot = new THREE.PointLight(0xffe6c2, 0.65, 7.5, 1.7);
    pitSpot.position.set(0.5, 2.1, 1.2);
    this.scene.add(pitSpot);

    // Subtle warm rim bounce light separating Creed & Dwight's shoulders from the architectural backdrop
    const castRimBounce = new THREE.DirectionalLight(0xffdaa3, 0.56);
    castRimBounce.position.set(6.8, 4.6, -5.8);
    this.scene.add(castRimBounce);
  }

  _buildMaterials() {
    const honedStoneMaps = createHonedStoneMaps();
    const deskMaps = createExecutiveDeskMaps();
    const honedStepMaps = createDarkHonedStepMaps();
    this.mat = {
      polarWalnut: new THREE.MeshStandardMaterial({
        map: createPolarWalnutTexture(),
        roughness: 0.36,
        metalness: 0.06,
      }),
      rimWalnut: new THREE.MeshStandardMaterial({
        map: createSeamlessRimWalnutTexture(),
        roughness: 0.38,
        metalness: 0.06,
      }),
      brass: new THREE.MeshStandardMaterial({
        color: 0xe0b773,
        roughness: 0.19,
        metalness: 0.92,
      }),
      antiqueGold: new THREE.MeshStandardMaterial({
        color: 0xcba15d,
        roughness: 0.24,
        metalness: 0.9,
      }),
      obsidian: new THREE.MeshPhysicalMaterial({
        color: 0x151312,
        roughness: 0.48,
        metalness: 0.14,
        clearcoat: 0.16,
        clearcoatRoughness: 0.42,
        envMapIntensity: 0.45,
      }),
      honedSlate: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: honedStoneMaps.map,
        roughnessMap: honedStoneMaps.roughnessMap,
        roughness: 0.82,
        metalness: 0.10,
        clearcoat: 0.12,
        clearcoatRoughness: 0.46,
        envMapIntensity: 0.48,
      }),
      executiveDeskTop: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: deskMaps.map,
        roughnessMap: deskMaps.roughnessMap,
        roughness: 0.72,
        metalness: 0.08,
        clearcoat: 0.20,
        clearcoatRoughness: 0.36,
        envMapIntensity: 0.50,
      }),
      honedStep: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        map: honedStepMaps.map,
        roughnessMap: honedStepMaps.roughnessMap,
        roughness: 0.78,
        metalness: 0.11,
        clearcoat: 0.12,
        clearcoatRoughness: 0.44,
        envMapIntensity: 0.46,
      }),
      obsidianStep: new THREE.MeshPhysicalMaterial({
        color: 0x1b1817,
        roughness: 0.46,
        metalness: 0.12,
        clearcoat: 0.10,
        clearcoatRoughness: 0.48,
        envMapIntensity: 0.42,
      }),
      darkWalnut: new THREE.MeshStandardMaterial({
        map: createFlutedWalnutTexture(),
        roughness: 0.42,
        metalness: 0.05,
      }),
      leatherDark: new THREE.MeshStandardMaterial({
        color: 0x1c1512,
        roughness: 0.78,
        metalness: 0.04,
      }),
      leatherCognac: new THREE.MeshStandardMaterial({
        color: 0x3b2518,
        roughness: 0.62,
        metalness: 0.05,
      }),
      paperCream: new THREE.MeshStandardMaterial({
        color: 0xe8dfd0,
        roughness: 0.85,
        metalness: 0.0,
      }),
      coveGlow: new THREE.MeshStandardMaterial({
        color: 0xffe8c2,
        emissive: 0xffc878,
        emissiveIntensity: 0.76,
        roughness: 0.22,
      }),
      frostedLamp: new THREE.MeshStandardMaterial({
        color: 0xfff3de,
        emissive: 0xffc97a,
        emissiveIntensity: 0.82,
        roughness: 0.26,
        metalness: 0.02,
      }),
      bowlSlate: new THREE.MeshStandardMaterial({
        color: 0x12100f,
        roughness: 0.62,
        metalness: 0.2,
      }),
      tileBody: new THREE.MeshPhysicalMaterial({
        color: 0x1e1c1a,
        roughness: 0.34,
        metalness: 0.65,
        clearcoat: 0.4,
        clearcoatRoughness: 0.22,
      }),
      gunmetal: new THREE.MeshStandardMaterial({
        color: 0x353331,
        roughness: 0.32,
        metalness: 0.84,
      }),
      smokedGlass: new THREE.MeshPhysicalMaterial({
        color: 0x45525a,
        roughness: 0.12,
        metalness: 0.06,
        transmission: 0.52,
        thickness: 0.28,
        ior: 1.48,
        transparent: true,
        opacity: 0.76,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      }),
      clearGlass: new THREE.MeshPhysicalMaterial({
        color: 0xc8d4db,
        roughness: 0.08,
        metalness: 0.04,
        transmission: 0.62,
        thickness: 0.15,
        transparent: true,
        opacity: 0.36,
        clearcoat: 1.0,
      }),
      tileCoverGlass: new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.06,
        metalness: 0.0,
        transparent: true,
        opacity: 0.028,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        depthWrite: false,
      }),
      lgtmGlass: new THREE.MeshPhysicalMaterial({
        color: 0x1d6a46,
        emissive: 0x145235,
        emissiveIntensity: 0.55,
        roughness: 0.16,
        metalness: 0.06,
        transparent: true,
        opacity: 0.42,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      }),
      goldGlow: new THREE.MeshStandardMaterial({
        color: 0xfff3d4,
        emissive: 0xffc864,
        emissiveIntensity: 1.65,
        roughness: 0.2,
      }),
      cyanGlow: new THREE.MeshStandardMaterial({
        color: 0xc8f9ff,
        emissive: 0x56ecff,
        emissiveIntensity: 1.55,
        roughness: 0.18,
      }),
      emeraldGlow: new THREE.MeshStandardMaterial({
        color: 0xbefae0,
        emissive: 0x2fd68c,
        emissiveIntensity: 1.6,
        roughness: 0.18,
      }),
      padGoldRing: new THREE.MeshStandardMaterial({
        color: 0xf7d89a,
        emissive: 0xe6ad52,
        emissiveIntensity: 0.92,
        roughness: 0.24,
      }),
    };

    this.goldSpriteTex = createGlowSpriteTexture("#ffe29e", "rgba(255, 198, 92, 0.45)");
  }

  _buildArchitecture() {
    this.root = new THREE.Group();
    this.scene.add(this.root);

    /* ---- 1. Central Sunken Obsidian Command Pit & Hemispherical Bowl ---- */
    const outerDeckR = 3.68;
    const pitOuterR = 2.68;
    const pitInnerR = 2.28;
    const pitFloorY = -0.60;

    const bowlPts = [
      new THREE.Vector2(0.0, -1.66),
      new THREE.Vector2(0.95, -1.60),
      new THREE.Vector2(1.95, -1.36),
      new THREE.Vector2(2.85, -0.96),
      new THREE.Vector2(3.42, -0.46),
      new THREE.Vector2(3.66, -0.08),
      new THREE.Vector2(outerDeckR, 0.0),
    ];
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 112), this.mat.bowlSlate);
    bowl.receiveShadow = true;
    this.root.add(bowl);

    const bowlBrassBand = new THREE.Mesh(
      new THREE.TorusGeometry(3.26, 0.022, 16, 128),
      this.mat.brass
    );
    bowlBrassBand.rotation.x = Math.PI / 2;
    bowlBrassBand.position.y = -0.62;
    this.root.add(bowlBrassBand);

    const outerDeckTop = new THREE.Mesh(
      new THREE.RingGeometry(pitOuterR, outerDeckR, 112),
      this.mat.honedSlate
    );
    outerDeckTop.rotation.x = -Math.PI / 2;
    outerDeckTop.position.y = 0.005;
    outerDeckTop.receiveShadow = true;
    this.root.add(outerDeckTop);

    const outerRimBrass = new THREE.Mesh(
      new THREE.TorusGeometry(outerDeckR, 0.026, 16, 128),
      this.mat.brass
    );
    outerRimBrass.rotation.x = Math.PI / 2;
    outerRimBrass.position.y = 0.0;
    this.root.add(outerRimBrass);

    const stepTop = new THREE.Mesh(
      new THREE.RingGeometry(pitInnerR, pitOuterR, 96),
      this.mat.honedStep
    );
    stepTop.rotation.x = -Math.PI / 2;
    stepTop.position.y = -0.18;
    stepTop.receiveShadow = true;
    this.root.add(stepTop);

    const cloneRiserMat = (repX, repY, tintHex) => {
      const m = this.mat.honedStep.clone();
      m.side = THREE.BackSide;
      m.color = new THREE.Color(tintHex);
      if (this.mat.honedStep.map) {
        m.map = this.mat.honedStep.map.clone();
        m.map.repeat.set(repX, repY);
        m.map.needsUpdate = true;
      }
      if (this.mat.honedStep.roughnessMap) {
        m.roughnessMap = this.mat.honedStep.roughnessMap.clone();
        m.roughnessMap.repeat.set(repX, repY);
        m.roughnessMap.needsUpdate = true;
      }
      return m;
    };

    const outerStepWallMat = cloneRiserMat(11.0, 0.24, 0xf2eee9);
    const outerStepWall = new THREE.Mesh(
      new THREE.CylinderGeometry(pitOuterR, pitOuterR, 0.185, 96, 1, true),
      outerStepWallMat
    );
    outerStepWall.position.y = -0.09;
    this.root.add(outerStepWall);

    const innerPitWallMat = cloneRiserMat(8.5, 0.36, 0xd8d2cc);
    const innerPitWall = new THREE.Mesh(
      new THREE.CylinderGeometry(pitInnerR, pitInnerR * 0.94, 0.43, 96, 1, true),
      innerPitWallMat
    );
    innerPitWall.position.y = -0.39;
    this.root.add(innerPitWall);

    const pitFloor = new THREE.Mesh(
      new THREE.CircleGeometry(pitInnerR * 0.94, 84),
      this.mat.honedSlate
    );
    pitFloor.rotation.x = -Math.PI / 2;
    pitFloor.position.y = pitFloorY;
    pitFloor.receiveShadow = true;
    this.root.add(pitFloor);

    const pitOuterBrass = new THREE.Mesh(
      new THREE.TorusGeometry(pitOuterR, 0.014, 12, 112),
      this.mat.brass
    );
    pitOuterBrass.rotation.x = Math.PI / 2;
    pitOuterBrass.position.y = 0.008;
    this.root.add(pitOuterBrass);

    const pitInnerBrass = new THREE.Mesh(
      new THREE.TorusGeometry(pitInnerR, 0.012, 12, 96),
      this.mat.brass
    );
    pitInnerBrass.rotation.x = Math.PI / 2;
    pitInnerBrass.position.y = -0.178;
    this.root.add(pitInnerBrass);

    const shadowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(10.4, 10.4),
      new THREE.MeshBasicMaterial({
        map: createContactShadowTexture(),
        transparent: true,
        opacity: 0.76,
        depthWrite: false,
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -1.712;
    this.root.add(shadowDisc);

    /* ---- 1b. Luxury Architectural Penthouse Floor & Curved Glass/Walnut Backdrop ---- */
    this._buildPenthouseEnvironment();

    /* ---- 2. Elevated Seamless Walnut Mezzanine Ring ---- */
    const ringY = 2.48;
    const ringH = 0.25;
    const ringOuterR = 3.44;
    const ringInnerR = 2.56;

    const ringGroup = new THREE.Group();
    ringGroup.position.y = ringY;
    this.root.add(ringGroup);

    const ringTop = new THREE.Mesh(
      createPolarRingCapGeometry(ringInnerR, ringOuterR, 128, false),
      this.mat.polarWalnut
    );
    ringTop.position.y = ringH / 2;
    ringTop.receiveShadow = true;
    ringTop.castShadow = true;
    ringGroup.add(ringTop);

    const ringBottom = new THREE.Mesh(
      createPolarRingCapGeometry(ringInnerR, ringOuterR, 128, true),
      this.mat.polarWalnut
    );
    ringBottom.position.y = -ringH / 2;
    ringGroup.add(ringBottom);

    const ringOuterRim = new THREE.Mesh(
      new THREE.CylinderGeometry(ringOuterR, ringOuterR, ringH, 128, 1, true),
      this.mat.rimWalnut
    );
    ringOuterRim.castShadow = true;
    ringOuterRim.receiveShadow = true;
    ringGroup.add(ringOuterRim);

    const innerRimMat = this.mat.rimWalnut.clone();
    innerRimMat.side = THREE.BackSide;
    const ringInnerRim = new THREE.Mesh(
      new THREE.CylinderGeometry(ringInnerR, ringInnerR, ringH, 128, 1, true),
      innerRimMat
    );
    ringGroup.add(ringInnerRim);

    [
      [ringOuterR + 0.008, ringH / 2 - 0.008, 0.022],
      [ringOuterR + 0.008, -ringH / 2 + 0.008, 0.026],
      [ringInnerR - 0.008, ringH / 2 - 0.008, 0.018],
      [ringInnerR - 0.008, -ringH / 2 + 0.008, 0.022],
    ].forEach(([r, y, tube]) => {
      const trim = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 16, 128), this.mat.brass);
      trim.rotation.x = Math.PI / 2;
      trim.position.y = y;
      ringGroup.add(trim);
    });

    const shelfShape = new THREE.Shape();
    const sStart = -2.56;
    const sEnd = -1.58;
    const sIn = 1.78;
    const sOut = 3.44;
    shelfShape.absarc(0, 0, sOut, sStart, sEnd, false);
    shelfShape.absarc(0, 0, sIn, sEnd, sStart, true);
    shelfShape.closePath();

    const shelfGeo = new THREE.ExtrudeGeometry(shelfShape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3,
      curveSegments: 48,
    });
    shelfGeo.rotateX(Math.PI / 2);
    const cosShelf = new THREE.Mesh(shelfGeo, this.mat.smokedGlass);
    cosShelf.position.y = ringH / 2 + 0.055;
    cosShelf.receiveShadow = true;
    ringGroup.add(cosShelf);

    const shelfArc = new THREE.Mesh(
      new THREE.TorusGeometry(sIn, 0.012, 10, 48, sEnd - sStart),
      this.mat.brass
    );
    shelfArc.rotation.x = Math.PI / 2;
    shelfArc.rotation.z = sStart;
    shelfArc.position.y = ringH / 2 + 0.022;
    ringGroup.add(shelfArc);

    /* ---- 3. Four Architectural Glass-and-Brass Piers + Curved Inner Guardrail ---- */
    const pierH = ringY - ringH / 2;
    const pierAngles = [-2.42, -0.78, 0.72, 2.38];
    pierAngles.forEach((ang) => {
      const px = Math.cos(ang) * 3.04;
      const pz = Math.sin(ang) * 3.04;
      const pier = new THREE.Group();
      pier.position.set(px, 0, pz);
      pier.rotation.y = -ang;

      const glassCol = new THREE.Mesh(
        new THREE.CylinderGeometry(0.085, 0.095, pierH - 0.14, 24),
        this.mat.clearGlass
      );
      glassCol.position.y = pierH / 2;
      pier.add(glassCol);

      [-0.072, 0.072].forEach((offset) => {
        const rod = new THREE.Mesh(
          new THREE.CylinderGeometry(0.016, 0.016, pierH - 0.04, 14),
          this.mat.brass
        );
        rod.position.set(0, pierH / 2, offset);
        pier.add(rod);
      });

      const baseShoe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.15, 0.09, 24),
        this.mat.brass
      );
      baseShoe.position.y = 0.045;
      pier.add(baseShoe);

      const topCap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.11, 0.08, 24),
        this.mat.brass
      );
      topCap.position.y = pierH - 0.04;
      pier.add(topCap);

      this.root.add(pier);
    });

    const railR = 2.86;
    const railH = 0.84;
    const railArcLen = Math.PI * 0.92;
    const railStart = -Math.PI * 0.96;

    const glassPanelMat = this.mat.clearGlass.clone();
    glassPanelMat.side = THREE.DoubleSide;
    glassPanelMat.opacity = 0.22;
    const guardGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(railR, railR, railH - 0.12, 64, 1, true, Math.PI * 0.54, railArcLen),
      glassPanelMat
    );
    guardGlass.position.y = railH / 2 + 0.02;
    this.root.add(guardGlass);

    [railH, railH * 0.52, 0.06].forEach((ry, idx) => {
      const rail = new THREE.Mesh(
        new THREE.TorusGeometry(railR, idx === 0 ? 0.02 : 0.012, 12, 80, railArcLen),
        this.mat.brass
      );
      rail.rotation.x = Math.PI / 2;
      rail.rotation.z = railStart;
      rail.position.y = ry;
      this.root.add(rail);
    });

    for (let i = 0; i <= 10; i++) {
      const a = railStart + (i / 10) * railArcLen;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.011, railH, 10),
        this.mat.brass
      );
      post.position.set(Math.cos(a) * railR, railH / 2, Math.sin(a) * railR);
      this.root.add(post);
    }

    /* ---- 4. Cantilevered Smoked-Glass PR Reviewer Balcony (Right Side) ---- */
    const balGroup = new THREE.Group();
    balGroup.position.set(3.74, 2.02, 0.38);
    this.root.add(balGroup);

    const balR = 1.28;
    const balDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(balR, balR * 0.96, 0.11, 64),
      this.mat.smokedGlass
    );
    balDeck.receiveShadow = true;
    balGroup.add(balDeck);

    const balBrassTop = new THREE.Mesh(
      new THREE.TorusGeometry(balR, 0.02, 14, 72),
      this.mat.brass
    );
    balBrassTop.rotation.x = Math.PI / 2;
    balBrassTop.position.y = 0.045;
    balGroup.add(balBrassTop);

    const balBrassBot = new THREE.Mesh(
      new THREE.TorusGeometry(balR * 0.96, 0.024, 14, 72),
      this.mat.gunmetal
    );
    balBrassBot.rotation.x = Math.PI / 2;
    balBrassBot.position.y = -0.055;
    balGroup.add(balBrassBot);

    const bracket = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.14, 0.72),
      this.mat.gunmetal
    );
    bracket.position.set(-0.92, -0.04, -0.14);
    balGroup.add(bracket);

    const balRailStart = -Math.PI * 0.58;
    const balRailArc = Math.PI * 1.24;
    const balRailH = 0.44;

    const balGlassMat = this.mat.clearGlass.clone();
    balGlassMat.side = THREE.DoubleSide;
    balGlassMat.opacity = 0.26;
    const balGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(balR - 0.02, balR - 0.02, balRailH - 0.04, 56, 1, true, -Math.PI * 0.08, balRailArc),
      balGlassMat
    );
    balGlass.position.y = balRailH / 2 + 0.04;
    balGroup.add(balGlass);

    [balRailH + 0.04, balRailH * 0.54 + 0.04].forEach((ry, idx) => {
      const rMesh = new THREE.Mesh(
        new THREE.TorusGeometry(balR - 0.015, idx === 0 ? 0.018 : 0.012, 12, 64, balRailArc),
        idx === 0 ? this.mat.brass : this.mat.gunmetal
      );
      rMesh.rotation.x = Math.PI / 2;
      rMesh.rotation.z = balRailStart;
      rMesh.position.y = ry;
      balGroup.add(rMesh);
    });

    for (let i = 0; i <= 6; i++) {
      const a = balRailStart + (i / 6) * balRailArc;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01, 0.01, balRailH, 10),
        this.mat.brass
      );
      post.position.set(Math.cos(a) * (balR - 0.02), balRailH / 2 + 0.04, Math.sin(a) * (balR - 0.02));
      balGroup.add(post);
    }

    /* ---- 5. Subtle Outer Orbital Halo Ring & Standby Docking Nodes ---- */
    this.orbitHalo = new THREE.Mesh(
      new THREE.TorusGeometry(4.95, 0.008, 8, 160),
      new THREE.MeshBasicMaterial({
        color: 0xd9af6c,
        transparent: true,
        opacity: 0.24,
      })
    );
    this.orbitHalo.rotation.x = Math.PI / 2;
    this.orbitHalo.position.y = 0.08;
    this.root.add(this.orbitHalo);

    this.dockingGroup = new THREE.Group();
    this.root.add(this.dockingGroup);
    const dormantAngles = [0.68, 2.28, 3.06, -0.08];
    dormantAngles.forEach((ang) => {
      const dg = new THREE.Group();
      dg.position.set(Math.cos(ang) * 4.95, 0.08, Math.sin(ang) * 4.95);

      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.28, 0.04, 32),
        this.mat.obsidianStep
      );
      dg.add(disc);

      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.012, 10, 36),
        this.mat.brass
      );
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.015;
      dg.add(rim);

      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 14, 14),
        this.mat.goldGlow
      );
      dot.position.y = 0.032;
      dg.add(dot);

      this.dockingGroup.add(dg);
      this.dockingMedallions.push(dg);
    });
  }

  _buildPenthouseEnvironment() {
    const floorY = -1.72;
    const envGroup = new THREE.Group();
    this.root.add(envGroup);

    /* ---- A. Honed Architectural Studio Floor (24m radius, seamless radial fade) ---- */
    const floorMat = new THREE.MeshStandardMaterial({
      map: createHonedFloorTexture(),
      alphaMap: createFloorAlphaMap(),
      transparent: true,
      roughness: 0.72,
      metalness: 0.06,
    });
    const studioFloor = new THREE.Mesh(new THREE.CircleGeometry(24, 128), floorMat);
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.position.y = floorY;
    studioFloor.receiveShadow = true;
    envGroup.add(studioFloor);

    // Grounded architectural pedestal plinth anchoring the central obsidian bowl to the floor
    const bowlPlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(2.12, 2.42, 0.24, 72),
      this.mat.obsidianStep
    );
    bowlPlinth.position.y = floorY + 0.12;
    bowlPlinth.receiveShadow = true;
    envGroup.add(bowlPlinth);

    const plinthCollar = new THREE.Mesh(
      new THREE.TorusGeometry(2.43, 0.018, 12, 96),
      this.mat.antiqueGold
    );
    plinthCollar.rotation.x = Math.PI / 2;
    plinthCollar.position.y = floorY + 0.018;
    envGroup.add(plinthCollar);

    // Crisp hairline concentric brushed-brass floor inlays
    [4.4, 6.8, 9.4, 10.95].forEach((r) => {
      const inlay = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.013, 8, 128),
        this.mat.antiqueGold
      );
      inlay.rotation.x = Math.PI / 2;
      inlay.position.y = floorY + 0.008;
      envGroup.add(inlay);
    });

    /* ---- B. Curved Penthouse Glass & Fluted-Walnut Architectural Backdrop ---- */
    const arcR = 11.4;
    const arcH = 6.9;
    const arcCenterY = floorY + arcH * 0.5;
    const totalSpan = 2.66; // ~152 deg centered at rear (-Z, theta = PI)
    const thetaStart = Math.PI - totalSpan * 0.5;
    const wingSpan = 0.42; // ~24 deg fluted dark-walnut wing piers on each end
    const glassStart = thetaStart + wingSpan;
    const glassSpan = totalSpan - wingSpan * 2; // ~104 deg grand penthouse glass window arc

    // 1. Moody warm-golden evening skyline / bokeh horizon behind the smoked glass (inner-facing BackSide)
    const skylineMat = new THREE.MeshBasicMaterial({
      map: createPenthouseSkylineTexture(),
      side: THREE.BackSide,
    });
    const skylineCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(arcR + 0.28, arcR + 0.28, arcH - 0.08, 72, 1, true, glassStart - 0.04, glassSpan + 0.08),
      skylineMat
    );
    skylineCyl.position.y = arcCenterY;
    envGroup.add(skylineCyl);

    // 2. Sleek floor-to-ceiling smoked penthouse glass window arc
    const penthouseGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x20272c,
      roughness: 0.14,
      metalness: 0.10,
      transparent: true,
      opacity: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const windowGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(arcR, arcR, arcH - 0.16, 64, 1, true, glassStart, glassSpan),
      penthouseGlassMat
    );
    windowGlass.position.y = arcCenterY;
    envGroup.add(windowGlass);

    // 3. Brushed-brass window mullions & horizontal transoms (base, mezzanine height, crown)
    const mullionCount = 7;
    for (let i = 0; i <= mullionCount; i++) {
      const theta = glassStart + (i / mullionCount) * glassSpan;
      const mx = Math.sin(theta) * (arcR - 0.03);
      const mz = Math.cos(theta) * (arcR - 0.03);
      const mullion = new THREE.Mesh(
        new THREE.BoxGeometry(0.042, arcH - 0.08, 0.055),
        this.mat.antiqueGold
      );
      mullion.position.set(mx, arcCenterY, mz);
      mullion.rotation.y = theta;
      envGroup.add(mullion);
    }

    // Horizontal architectural rails along the full 152° penthouse arc
    const torusStart = Math.PI * 0.5 - (thetaStart + totalSpan);
    [
      [floorY + 0.06, 0.045, this.mat.obsidianStep],
      [2.48, 0.022, this.mat.antiqueGold],
      [floorY + arcH - 0.05, 0.055, this.mat.obsidianStep],
      [floorY + arcH - 0.09, 0.018, this.mat.brass],
    ].forEach(([ry, tube, mat]) => {
      const rail = new THREE.Mesh(
        new THREE.TorusGeometry(arcR - 0.04, tube, 10, 96, totalSpan),
        mat
      );
      rail.rotation.x = Math.PI / 2;
      rail.rotation.z = torusStart;
      rail.position.y = ry;
      envGroup.add(rail);
    });

    // 4. Symmetrical Fluted Warm Dark-Walnut Architectural Wall Fin Piers (left & right wings)
    const walnutBackMat = this.mat.darkWalnut.clone();
    walnutBackMat.side = THREE.BackSide;
    [
      [thetaStart, wingSpan],
      [thetaStart + totalSpan - wingSpan, wingSpan],
    ].forEach(([wStart, wSpan]) => {
      const backing = new THREE.Mesh(
        new THREE.CylinderGeometry(arcR + 0.08, arcR + 0.08, arcH - 0.06, 24, 1, true, wStart, wSpan),
        walnutBackMat
      );
      backing.position.y = arcCenterY;
      envGroup.add(backing);

      const finCount = 11;
      for (let i = 0; i <= finCount; i++) {
        const theta = wStart + (i / finCount) * wSpan;
        const fx = Math.sin(theta) * (arcR - 0.04);
        const fz = Math.cos(theta) * (arcR - 0.04);
        const fin = new THREE.Mesh(
          new THREE.BoxGeometry(0.115, arcH - 0.14, 0.16),
          this.mat.darkWalnut
        );
        fin.position.set(fx, arcCenterY, fz);
        fin.rotation.y = theta;
        fin.receiveShadow = true;
        envGroup.add(fin);
      }
    });

    // 5. Recessed Warm Architectural Cove Uplight Strips (floor cove & crown cove — subtle warm glow)
    [floorY + 0.095, floorY + arcH - 0.13].forEach((cy) => {
      const cove = new THREE.Mesh(
        new THREE.TorusGeometry(arcR - 0.12, 0.015, 8, 96, totalSpan - 0.04),
        this.mat.coveGlow
      );
      cove.rotation.x = Math.PI / 2;
      cove.rotation.z = torusStart + 0.02;
      cove.position.y = cy;
      envGroup.add(cove);
    });

    // 6. Subtle Side-Wing Penthouse Continuity (low warm-walnut & brushed-brass gallery perimeter rails)
    // Extends from both fluted-walnut wing piers at r = arcR (11.4m), keeping the ~120° front hero sightline 100% open
    const sideWingSpan = 0.76; // ~43.5 deg along each side wing
    const sideWallH = 0.92;
    const sideWings = [
      [thetaStart - sideWingSpan, sideWingSpan],
      [thetaStart + totalSpan, sideWingSpan],
    ];
    sideWings.forEach(([swStart, swSpan]) => {
      const swTorusStart = Math.PI * 0.5 - (swStart + swSpan);

      // Low warm dark-walnut gallery plinth wall
      const plinthWall = new THREE.Mesh(
        new THREE.CylinderGeometry(arcR + 0.04, arcR + 0.04, sideWallH, 32, 1, true, swStart, swSpan),
        walnutBackMat
      );
      plinthWall.position.y = floorY + sideWallH * 0.5;
      plinthWall.receiveShadow = true;
      envGroup.add(plinthWall);

      // Obsidian base plinth, coping cap, brushed-brass gallery handrail, and subtle floor cove strip
      [
        [floorY + 0.055, 0.042, this.mat.obsidianStep],
        [floorY + 0.095, 0.013, this.mat.coveGlow],
        [floorY + sideWallH, 0.036, this.mat.obsidianStep],
        [floorY + sideWallH + 0.14, 0.018, this.mat.brass],
      ].forEach(([ry, tube, mat]) => {
        const arcRail = new THREE.Mesh(
          new THREE.TorusGeometry(arcR - 0.02, tube, 10, 48, swSpan),
          mat
        );
        arcRail.rotation.x = Math.PI / 2;
        arcRail.rotation.z = swTorusStart;
        arcRail.position.y = ry;
        envGroup.add(arcRail);
      });

      // Slim brushed-brass vertical stiles & walnut accent ribs along the side gallery
      const stileCount = 7;
      for (let i = 0; i <= stileCount; i++) {
        const theta = swStart + (i / stileCount) * swSpan;
        const sx = Math.sin(theta) * (arcR - 0.02);
        const sz = Math.cos(theta) * (arcR - 0.02);

        const stile = new THREE.Mesh(
          new THREE.CylinderGeometry(0.013, 0.013, sideWallH + 0.14, 10),
          this.mat.antiqueGold
        );
        stile.position.set(sx, floorY + (sideWallH + 0.14) * 0.5, sz);
        envGroup.add(stile);

        const rib = new THREE.Mesh(
          new THREE.BoxGeometry(0.075, sideWallH - 0.08, 0.085),
          this.mat.darkWalnut
        );
        rib.position.set(Math.sin(theta) * (arcR + 0.01), floorY + sideWallH * 0.5, Math.cos(theta) * (arcR + 0.01));
        rib.rotation.y = theta;
        envGroup.add(rib);
      }
    });

    /* ---- C. 360° Penthouse Ceiling Cove Soffit Ring & Rear Twilight Horizon Continuity ---- */
    // High ceiling soffit ring at y = 5.18m (0.60m above hero camera frustum at +Z -> zero hero obstruction!)
    const soffitY = floorY + arcH; // 5.18m
    const soffitUnderMat = this.mat.darkWalnut.clone();
    soffitUnderMat.side = THREE.DoubleSide;
    const soffitRing = new THREE.Mesh(
      new THREE.RingGeometry(arcR - 0.58, arcR + 0.14, 128),
      soffitUnderMat
    );
    soffitRing.rotation.x = Math.PI / 2;
    soffitRing.position.y = soffitY;
    envGroup.add(soffitRing);

    // Slim architectural fascia lip around the full 360° soffit perimeter (BackSide so outside hero camera never clips)
    const soffitFasciaMat = this.mat.darkWalnut.clone();
    soffitFasciaMat.side = THREE.BackSide;
    const soffitFascia = new THREE.Mesh(
      new THREE.CylinderGeometry(arcR, arcR, 0.18, 128, 1, true),
      soffitFasciaMat
    );
    soffitFascia.position.y = soffitY - 0.09;
    envGroup.add(soffitFascia);

    // Full 360° brushed-brass inner soffit trim + outer crown bead + recessed warm cove halo
    [
      [arcR - 0.58, soffitY - 0.01, 0.020, this.mat.brass],
      [arcR - 0.04, soffitY - 0.17, 0.018, this.mat.antiqueGold],
      [arcR - 0.14, soffitY - 0.13, 0.015, this.mat.coveGlow],
    ].forEach(([r, y, tube, mat]) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 10, 128), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      envGroup.add(ring);
    });

    // Subtle downward recessed architectural cove wash ring under the walnut soffit
    const coveWashMat = new THREE.MeshBasicMaterial({
      color: 0xffcf88,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coveWash = new THREE.Mesh(
      new THREE.RingGeometry(arcR - 0.52, arcR - 0.06, 128),
      coveWashMat
    );
    coveWash.rotation.x = Math.PI / 2;
    coveWash.position.y = soffitY - 0.025;
    envGroup.add(coveWash);

    // Gentle low-contrast twilight ambient horizon ring around the rear (+Z) perimeter
    // Uses THREE.BackSide so the hero camera (outside r = 11.72m) sees right through it with zero obstruction!
    const rearStart = thetaStart + totalSpan - 0.03;
    const rearSpan = Math.PI * 2 - totalSpan + 0.06;
    const rearHorizonMat = new THREE.MeshBasicMaterial({
      map: createRearTwilightHorizonTexture(),
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.90,
      depthWrite: false,
    });
    const rearHorizonCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(arcR + 0.32, arcR + 0.32, arcH - 0.08, 96, 1, true, rearStart, rearSpan),
      rearHorizonMat
    );
    rearHorizonCyl.position.y = arcCenterY;
    envGroup.add(rearHorizonCyl);
  }

  /* ============================================================================
   * REAL 360° TEXTURED 3D HUMAN GLB LOADER & HOLOGRAPHIC PROPS
   * ========================================================================== */

  _loadGLBCached(url) {
    if (!this.modelCache.has(url)) {
      const loadWithRetry = async () => {
        for (let attempt = 0; ; attempt++) {
          try {
            return await this.gltfLoader.loadAsync(url);
          } catch (err) {
            if (attempt >= 3) throw err;
            await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
          }
        }
      };
      const p = loadWithRetry().then((gltf) => {
        gltf.scene.traverse((obj) => {
          if (obj.isMesh && obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            const maxAniso = this.renderer?.capabilities?.getMaxAnisotropy?.() || 8;
            for (const m of mats) {
              // Respect native PBR materials (albedo, normalMap, roughnessMap, metalnessMap) from Hunyuan3D-2.1 / TRELLIS.2
              if ("envMapIntensity" in m) m.envMapIntensity = 0.75;
              if (m.map) {
                m.map.colorSpace = THREE.SRGBColorSpace;
                m.map.anisotropy = maxAniso;
                m.map.generateMipmaps = true;
                m.map.minFilter = THREE.LinearMipmapLinearFilter;
                m.map.magFilter = THREE.LinearFilter;
                m.map.needsUpdate = true;
              }
              for (const texKey of ["normalMap", "roughnessMap", "metalnessMap", "aoMap"]) {
                if (m[texKey]) {
                  m[texKey].anisotropy = maxAniso;
                  m[texKey].needsUpdate = true;
                }
              }
              m.needsUpdate = true;
            }
          }
        });
        return gltf.scene;
      });
      this.modelCache.set(url, p);
    }
    return this.modelCache.get(url);
  }

  _updateGlbsReadyFlag() {
    if (typeof window !== "undefined") {
      window.__GLBS_READY = this._pendingModels === 0 && this._loadedModelCount >= 3;
    }
  }

  _createHoloLaptop(accentHex = 0x5aeaff, scale = 1.0) {
    const g = new THREE.Group();
    g.scale.setScalar(scale);

    // Sleek dark obsidian laptop base
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.018, 0.28),
      this.mat.obsidianStep
    );
    base.castShadow = true;
    g.add(base);

    // Glowing cyan keyboard deck
    const kb = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.18),
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      })
    );
    kb.rotation.x = -Math.PI / 2;
    kb.position.set(0, 0.011, 0.01);
    g.add(kb);

    // Angled translucent holographic screen
    const screenGroup = new THREE.Group();
    screenGroup.position.set(0, 0.01, -0.13);
    screenGroup.rotation.x = -0.34;
    g.add(screenGroup);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.43, 0.27, 0.014),
      this.mat.gunmetal
    );
    frame.position.y = 0.135;
    screenGroup.add(frame);

    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.39, 0.23),
      new THREE.MeshBasicMaterial({
        color: accentHex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      })
    );
    glow.position.set(0, 0.135, 0.009);
    screenGroup.add(glow);

    // Subtle brass rim under base
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(0.435, 0.008, 0.295),
      this.mat.brass
    );
    trim.position.y = -0.008;
    g.add(trim);

    return g;
  }

  _createMichaelDesk() {
    const deskGroup = new THREE.Group();

    // Sleek small curved obsidian executive desk arc (low so Michael's face & mug stay 100% unobstructed)
    const arcShape = new THREE.Shape();
    const rOut = 1.06;
    const rIn = 0.70;
    const aStart = -Math.PI * 0.32;
    const aEnd = Math.PI * 0.32;
    arcShape.absarc(0, 0, rOut, aStart, aEnd, false);
    arcShape.absarc(0, 0, rIn, aEnd, aStart, true);
    arcShape.closePath();

    const topGeo = new THREE.ExtrudeGeometry(arcShape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 28,
    });
    topGeo.rotateX(Math.PI / 2);
    // Rotate so the curve sits in front (+Z) of Michael
    topGeo.rotateY(-Math.PI / 2);

    const deskTop = new THREE.Mesh(topGeo, this.mat.executiveDeskTop);
    deskTop.position.y = 0.56;
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    deskGroup.add(deskTop);

    // Brushed-brass front trim accent along the desk arc
    const trimGeo = new THREE.TorusGeometry(rOut + 0.006, 0.011, 10, 40, aEnd - aStart);
    trimGeo.rotateX(Math.PI / 2);
    trimGeo.rotateY(-Math.PI / 2 + aStart);
    const deskTrim = new THREE.Mesh(trimGeo, this.mat.brass);
    deskTrim.position.y = 0.54;
    deskGroup.add(deskTrim);

    // Two slim obsidian legs grounding the curved desk on the pit floor
    [-0.58, 0.58].forEach((lx) => {
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.026, 0.032, 0.54, 16),
        this.mat.gunmetal
      );
      leg.position.set(lx, 0.27, 0.72);
      leg.castShadow = true;
      deskGroup.add(leg);
    });

    const deskSurfaceY = 0.570;

    // 1. Thin dark leather executive desk blotter seated 100% inside the curved desk top (y = 0.570 -> top 0.574)
    const blotter = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.004, 0.275),
      this.mat.leatherDark
    );
    blotter.position.set(0.0, deskSurfaceY + 0.002, 0.875);
    blotter.receiveShadow = true;
    deskGroup.add(blotter);

    const blotterTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.468, 0.0025, 0.283),
      this.mat.antiqueGold
    );
    blotterTrim.position.set(0.0, deskSurfaceY + 0.00125, 0.875);
    deskGroup.add(blotterTrim);

    // 2. Laptop seated flush on top of the leather blotter (blotter top = 0.574, laptop bottom = -0.011)
    const laptop = this._createHoloLaptop(0x62f0ff, 0.92);
    laptop.position.set(0.0, deskSurfaceY + 0.004 + 0.011, 0.88);
    laptop.rotation.y = Math.PI; // screen faces Michael, glowing back visible to viewers
    deskGroup.add(laptop);

    // 3. Sleek low-profile brushed-brass architectural desk lamp on left wing (100% flush at y = 0.570)
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-0.56, deskSurfaceY, 0.68);
    lampGroup.rotation.y = 0.62;
    deskGroup.add(lampGroup);

    const lampBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.066, 0.074, 0.018, 28),
      this.mat.brass
    );
    lampBase.position.y = 0.009;
    lampBase.castShadow = true;
    lampBase.receiveShadow = true;
    lampGroup.add(lampBase);

    const lampStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0085, 0.010, 0.22, 16),
      this.mat.brass
    );
    lampStem.position.set(-0.012, 0.125, 0);
    lampStem.rotation.z = -0.14;
    lampStem.castShadow = true;
    lampGroup.add(lampStem);

    const lampShade = new THREE.Mesh(
      new THREE.BoxGeometry(0.155, 0.022, 0.052),
      this.mat.brass
    );
    lampShade.position.set(0.045, 0.232, 0);
    lampShade.rotation.z = -0.08;
    lampShade.castShadow = true;
    lampGroup.add(lampShade);

    const lampDiffuser = new THREE.Mesh(
      new THREE.BoxGeometry(0.135, 0.006, 0.036),
      this.mat.frostedLamp
    );
    lampDiffuser.position.set(0.045, 0.219, 0);
    lampDiffuser.rotation.z = -0.08;
    lampGroup.add(lampDiffuser);

    const deskLampLight = new THREE.PointLight(0xffd28a, 0.52, 1.9, 2.0);
    deskLampLight.position.set(0.06, 0.18, 0.02);
    lampGroup.add(deskLampLight);

    // 4. Neat closed cognac-leather executive notebook + brushed-brass pen on right wing (100% flush at y = 0.570)
    const nbGroup = new THREE.Group();
    nbGroup.position.set(0.51, deskSurfaceY, 0.66);
    nbGroup.rotation.y = -0.68;
    deskGroup.add(nbGroup);

    const nbCover = new THREE.Mesh(
      new THREE.BoxGeometry(0.17, 0.018, 0.22),
      this.mat.leatherCognac
    );
    nbCover.position.y = 0.009;
    nbCover.castShadow = true;
    nbCover.receiveShadow = true;
    nbGroup.add(nbCover);

    const nbPages = new THREE.Mesh(
      new THREE.BoxGeometry(0.162, 0.011, 0.212),
      this.mat.paperCream
    );
    nbPages.position.set(0.005, 0.009, 0);
    nbGroup.add(nbPages);

    const nbBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.0195, 0.224),
      this.mat.antiqueGold
    );
    nbBand.position.set(0.052, 0.009, 0);
    nbGroup.add(nbBand);

    const execPen = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0045, 0.004, 0.155, 12),
      this.mat.brass
    );
    execPen.rotation.z = Math.PI / 2;
    execPen.rotation.y = 0.24;
    execPen.position.set(-0.012, 0.0225, 0.01);
    execPen.castShadow = true;
    nbGroup.add(execPen);

    return deskGroup;
  }

  _createDavidSideTable() {
    const g = new THREE.Group();

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.58),
      new THREE.MeshBasicMaterial({
        map: this._contactShadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.004;
    g.add(shadow);

    // Weighted brushed-brass base flush at y = 0
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.175, 0.024, 32),
      this.mat.brass
    );
    base.position.y = 0.012;
    base.castShadow = true;
    base.receiveShadow = true;
    g.add(base);

    // Cylindrical dark-walnut pedestal column
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.142, 0.50, 32),
      this.mat.darkWalnut
    );
    col.position.y = 0.274;
    col.castShadow = true;
    col.receiveShadow = true;
    g.add(col);

    // Subtle upper brass neck collar
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.138, 0.009, 10, 36),
      this.mat.brass
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.518;
    g.add(collar);

    // Circular honed-obsidian tabletop (top surface y = 0.556)
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.23, 0.032, 36),
      this.mat.obsidian
    );
    top.position.y = 0.540;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);

    const topRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.242, 0.0085, 12, 48),
      this.mat.brass
    );
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = 0.544;
    g.add(topRim);

    const topY = 0.556;

    // Warm frosted-glass ambient accent lamp (flush at topY)
    const lampBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.072, 0.022, 24),
      this.mat.brass
    );
    lampBase.position.set(-0.065, topY + 0.011, -0.045);
    g.add(lampBase);

    const lampGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.060, 0.064, 0.165, 24),
      this.mat.frostedLamp
    );
    lampGlass.position.set(-0.065, topY + 0.022 + 0.0825, -0.045);
    g.add(lampGlass);

    const lampCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.062, 0.012, 24),
      this.mat.brass
    );
    lampCap.position.set(-0.065, topY + 0.022 + 0.165 + 0.006, -0.045);
    g.add(lampCap);

    const tableLampLight = new THREE.PointLight(0xffd699, 0.44, 2.5, 2.0);
    tableLampLight.position.set(-0.065, topY + 0.16, -0.045);
    g.add(tableLampLight);

    // Neat cognac-leather executive portfolio resting flush at topY
    const folio = new THREE.Group();
    folio.position.set(0.075, topY, 0.065);
    folio.rotation.y = 0.34;
    g.add(folio);

    const folioBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.155, 0.016, 0.205),
      this.mat.leatherCognac
    );
    folioBody.position.y = 0.008;
    folioBody.castShadow = true;
    folioBody.receiveShadow = true;
    folio.add(folioBody);

    const folioClasp = new THREE.Mesh(
      new THREE.BoxGeometry(0.012, 0.0175, 0.065),
      this.mat.brass
    );
    folioClasp.position.set(0.074, 0.0085, 0);
    folio.add(folioClasp);

    return g;
  }

  _mount3DCharacter({
    modelUrl,
    targetHeight = 1.65,
    yaw = 0,
    contactRadius = 0.52,
    hitboxRadius = 0.48,
    mountY = 0,
  }) {
    const group = new THREE.Group();

    // Soft grounded contact shadow beneath shoes / chair base
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(contactRadius * 2.2, contactRadius * 2.2),
      new THREE.MeshBasicMaterial({
        map: this._contactShadowTex,
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = mountY + 0.006;
    group.add(shadow);

    // Synchronous invisible raycast hitbox so clicking/hovering works immediately
    const hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(hitboxRadius, hitboxRadius, targetHeight, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitbox.position.y = mountY + targetHeight * 0.5;
    group.add(hitbox);

    // Container for the loaded real 3D .glb human mesh
    const modelSlot = new THREE.Group();
    modelSlot.position.y = mountY;
    modelSlot.rotation.y = yaw;
    group.add(modelSlot);

    this._pendingModels += 1;
    this._updateGlbsReadyFlag();

    this._loadGLBCached(modelUrl)
      .then((templateScene) => {
        // Guard in case cloud agent pad was cleared while loading
        if (!group.parent) return;

        const clone = templateScene.clone(true);

        // Normalize scale & ground cleanly at Y=0 inside modelSlot
        const box = new THREE.Box3().setFromObject(clone);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const scale = size.y > 0.001 ? targetHeight / size.y : 1.0;
        clone.scale.setScalar(scale);
        clone.position.set(
          -center.x * scale,
          -box.min.y * scale,
          -center.z * scale
        );

        const pickMeta = hitbox.userData || {};
        clone.traverse((obj) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (pickMeta.pickId) {
              obj.userData.pickType = pickMeta.pickType;
              obj.userData.pickId = pickMeta.pickId;
              obj.userData.quoteText = pickMeta.quoteText;
              obj.userData.charName = pickMeta.charName;
              this.pickables.push(obj);
            }
          }
        });

        modelSlot.add(clone);
        this._loadedModelCount += 1;
      })
      .catch((err) => {
        console.error("[Studio3D] Failed to load GLB:", modelUrl, err);
      })
      .finally(() => {
        this._pendingModels = Math.max(0, this._pendingModels - 1);
        this._updateGlbsReadyFlag();
      });

    return { group, modelSlot, topY: mountY + targetHeight };
  }

  /* ============================================================================
   * Core Cast Real 3D Human Models (David Wallace, Michael Scott, Creed Bratton)
   * ========================================================================== */

  _buildCoreCast() {
    // 1. Chief of Staff -> David Wallace (Seated in leather & brass armchair on upper walnut ring)
    const cosCast = OFFICE_CAST["2639a317"];
    const cosPos = new THREE.Vector3(-1.38, 2.668, -2.26);
    const cos = this._mount3DCharacter({
      modelUrl: "./assets/models/david-wallace.glb?v=7",
      targetHeight: 1.74,
      yaw: 0.34,
      contactRadius: 0.74,
      hitboxRadius: 0.56,
    });
    cos.group.position.copy(cosPos);
    this.root.add(cos.group);

    // Warm executive key fill so David's face, suit & gold tablet read crisply
    const davidLight = new THREE.PointLight(0xffe8c8, 0.55, 4.2, 1.7);
    davidLight.position.set(0.35, 1.65, 1.15);
    cos.group.add(davidLight);

    // Grounded walnut-and-brass executive side table on cosShelf beside David's armchair (0.93m clear)
    const davidSideTable = this._createDavidSideTable();
    davidSideTable.position.set(-0.46, 2.668, -2.38);
    this.root.add(davidSideTable);

    this._registerStation(
      "2639a317",
      "bot",
      cosCast.character,
      cosCast.botRole,
      cosCast.quotes[0],
      cos.group,
      cosPos.clone().add(new THREE.Vector3(0, cos.topY + 0.28, 0)),
      cosCast.accent
    );

    // 2. Engineering Lead -> Michael Scott (Seated in swivel chair in central sunken obsidian pit!)
    const elCast = OFFICE_CAST["7f85b4f3"];
    const elPos = new THREE.Vector3(0.0, -0.58, -0.14);
    const el = this._mount3DCharacter({
      modelUrl: "./assets/models/michael-scott.glb?v=7",
      targetHeight: 1.94,
      yaw: -0.14,
      contactRadius: 0.82,
      hitboxRadius: 0.64,
    });
    el.group.position.copy(elPos);
    this.root.add(el.group);

    // Small curved obsidian desk + glowing cyan holographic laptop in front of Michael
    const michaelDesk = this._createMichaelDesk();
    michaelDesk.rotation.y = -0.14;
    el.group.add(michaelDesk);

    const cyanLight = new THREE.PointLight(0x5aeaff, 1.05, 4.8, 1.8);
    cyanLight.position.set(0, 0.85, 0.95);
    el.group.add(cyanLight);
    this.elPitLight = cyanLight;

    const michaelFaceLight = new THREE.PointLight(0xffe8cc, 0.38, 4.2, 1.8);
    michaelFaceLight.position.set(0.55, 1.85, 1.35);
    el.group.add(michaelFaceLight);

    this._registerStation(
      "7f85b4f3",
      "bot",
      elCast.character,
      elCast.botRole,
      elCast.quotes[0],
      el.group,
      new THREE.Vector3(0, elPos.y + el.topY + 0.30, -0.05),
      elCast.accent
    );

    // 3. PR Reviewer -> Creed Bratton (Standing flush on cantilevered frosted-glass right balcony)
    const prrCast = OFFICE_CAST["b108bc00"];
    const prrPos = new THREE.Vector3(3.54, 2.075, 0.36);
    const prr = this._mount3DCharacter({
      modelUrl: "./assets/models/creed-bratton.glb?v=7",
      targetHeight: 1.88,
      yaw: -0.45,
      contactRadius: 0.48,
      hitboxRadius: 0.42,
    });
    prr.group.position.copy(prrPos);
    this.root.add(prr.group);

    const emLight = new THREE.PointLight(0x34d399, 0.42, 3.2, 1.8);
    emLight.position.set(0.45, 1.55, 0.45);
    prr.group.add(emLight);

    /* Grounded Obsidian-and-Brass QA Review Podium & Emerald-Glass LGTM Sign Stand (flush at Y=0) */
    const lgtmStand = new THREE.Group();
    lgtmStand.position.set(0.76, 0, -0.14);
    lgtmStand.rotation.y = -0.42;
    prr.group.add(lgtmStand);

    const standShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.66, 0.66),
      new THREE.MeshBasicMaterial({
        map: this._contactShadowTex,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    standShadow.rotation.x = -Math.PI / 2;
    standShadow.position.y = 0.005;
    lgtmStand.add(standShadow);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.27, 0.06, 32),
      this.mat.obsidian
    );
    plinth.position.y = 0.03;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    lgtmStand.add(plinth);

    const plinthTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.011, 12, 36),
      this.mat.brass
    );
    plinthTrim.rotation.x = Math.PI / 2;
    plinthTrim.position.y = 0.058;
    lgtmStand.add(plinthTrim);

    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.96, 0.055),
      this.mat.obsidianStep
    );
    spine.position.y = 0.54;
    spine.castShadow = true;
    lgtmStand.add(spine);

    [-0.17, 0.17].forEach((rx) => {
      const rod = new THREE.Mesh(
        new THREE.CylinderGeometry(0.013, 0.015, 0.98, 12),
        this.mat.brass
      );
      rod.position.set(rx, 0.55, 0);
      rod.castShadow = true;
      lgtmStand.add(rod);
    });

    const cradle = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.042, 0.078),
      this.mat.brass
    );
    cradle.position.y = 1.04;
    cradle.castShadow = true;
    lgtmStand.add(cradle);

    const lgtmGroup = new THREE.Group();
    lgtmGroup.position.set(0, 1.24, 0);
    lgtmGroup.scale.setScalar(0.64);
    lgtmStand.add(lgtmGroup);
    this.lgtmGroup = lgtmGroup;

    const lgtmW = 1.44;
    const lgtmH = 0.60;
    const lgtmSlabGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(lgtmW, lgtmH, 0.09), {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.016,
      bevelSegments: 3,
      curveSegments: 16,
    });
    lgtmSlabGeo.translate(0, 0, -0.0375);
    lgtmGroup.add(new THREE.Mesh(lgtmSlabGeo, this.mat.lgtmGlass));

    const lgtmRimOuter = createRoundedRectShape(lgtmW + 0.055, lgtmH + 0.055, 0.11);
    lgtmRimOuter.holes.push(createRoundedRectPath(lgtmW + 0.005, lgtmH + 0.005, 0.09));
    const lgtmRimGeo = new THREE.ExtrudeGeometry(lgtmRimOuter, {
      depth: 0.028,
      bevelEnabled: false,
      curveSegments: 16,
    });
    lgtmRimGeo.translate(0, 0, -0.014);
    lgtmGroup.add(new THREE.Mesh(lgtmRimGeo, this.mat.emeraldGlow));

    const lgtmTex = createLgtmTexture();
    const lgtmTextMat = new THREE.MeshBasicMaterial({
      map: lgtmTex,
      transparent: true,
      depthWrite: false,
    });
    const lgtmFront = new THREE.Mesh(new THREE.PlaneGeometry(lgtmW * 0.96, lgtmH * 0.96), lgtmTextMat);
    lgtmFront.position.z = 0.058;
    lgtmGroup.add(lgtmFront);

    const lgtmBack = new THREE.Mesh(new THREE.PlaneGeometry(lgtmW * 0.96, lgtmH * 0.96), lgtmTextMat);
    lgtmBack.rotation.y = Math.PI;
    lgtmBack.position.z = -0.058;
    lgtmGroup.add(lgtmBack);

    this._registerStation(
      "b108bc00",
      "bot",
      prrCast.character,
      prrCast.officeTitle,
      prrCast.quotes[0],
      prr.group,
      prrPos.clone().add(new THREE.Vector3(0.04, prr.topY + 0.28, 0)),
      prrCast.accent
    );
  }

  /* ============================================================================
   * Floating Orbital Pads for Standing Dwight Schrute 3D Human Models
   * ========================================================================== */

  _createDwightOrbitalPad(idx, angle) {
    const group = new THREE.Group();

    const underSaucer = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.38, 0.15, 44),
      this.mat.bowlSlate
    );
    underSaucer.position.y = -0.075;
    group.add(underSaucer);

    const padTop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.78, 0.78, 0.06, 44),
      this.mat.obsidian
    );
    padTop.position.y = 0.028;
    padTop.receiveShadow = true;
    group.add(padTop);

    const outerBrass = new THREE.Mesh(
      new THREE.TorusGeometry(0.79, 0.024, 14, 52),
      this.mat.brass
    );
    outerBrass.rotation.x = Math.PI / 2;
    outerBrass.position.y = 0.032;
    group.add(outerBrass);

    const glowHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.01, 10, 48),
      this.mat.padGoldRing
    );
    glowHalo.rotation.x = Math.PI / 2;
    glowHalo.position.y = 0.06;
    group.add(glowHalo);

    // Face gently inward-front so Dwight's mustard shirt, tie, and right-hip revolver holster are clearly visible
    const charYaw = Math.cos(angle) < 0 ? 0.38 : -0.38;
    const dwight = this._mount3DCharacter({
      modelUrl: "./assets/models/dwight-schrute.glb?v=7",
      targetHeight: 1.82,
      yaw: charYaw,
      contactRadius: 0.46,
      hitboxRadius: 0.44,
      mountY: 0.058,
    });
    group.add(dwight.group);

    return { group, tileGroup: dwight.modelSlot, topY: dwight.topY };
  }

  /* ============================================================================
   * Delicate Glowing Golden Handoff Filaments & Energy Orbs
   * ========================================================================== */

  _createArc(start, ctrl, end, { id, handoffIds = [], primaryHandoff = null, fromName = "", toName = "", orbCount = 2, speed = 0.24, isOuterLink = false } = {}) {
    const curve = new THREE.QuadraticBezierCurve3(start.clone(), ctrl.clone(), end.clone());

    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xffeec4,
      emissive: 0xffc668,
      emissiveIntensity: isOuterLink ? 0.85 : 1.45,
      transparent: true,
      opacity: isOuterLink ? 0.55 : 0.9,
      roughness: 0.2,
    });
    const core = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 52, isOuterLink ? 0.010 : 0.015, 8, false),
      coreMat
    );
    this.root.add(core);

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffcc70,
      transparent: true,
      opacity: isOuterLink ? 0.12 : 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 44, isOuterLink ? 0.026 : 0.036, 8, false),
      haloMat
    );
    this.root.add(halo);

    let hitMesh = null;
    if (handoffIds.length > 0) {
      hitMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 28, 0.20, 8, false),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hitMesh.userData = {
        pickType: "handoff",
        handoffId: primaryHandoff || handoffIds[0],
        choices: handoffIds,
        fromName,
        toName,
      };
      this.root.add(hitMesh);
      this.pickables.push(hitMesh);
    }

    const orbs = [];
    for (let i = 0; i < orbCount; i++) {
      const orbGroup = new THREE.Group();
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(isOuterLink ? 0.036 : 0.050, 14, 14),
        this.mat.goldGlow
      );
      orbGroup.add(sphere);

      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.goldSpriteTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: isOuterLink ? 0.62 : 0.88,
        })
      );
      sprite.scale.set(isOuterLink ? 0.34 : 0.46, isOuterLink ? 0.34 : 0.46, 1);
      orbGroup.add(sprite);

      this.root.add(orbGroup);
      orbs.push({ group: orbGroup, phase: i / Math.max(1, orbCount) });
    }

    const entry = {
      id,
      curve,
      core,
      halo,
      hitMesh,
      orbs,
      speed,
      baseSpeed: speed,
      isOuterLink,
      handoffIds,
      primaryHandoff: primaryHandoff || handoffIds[0] || null,
      fromName,
      toName,
      isCloudArc: false,
    };
    this.arcs.push(entry);
    return entry;
  }

  _addBrassRimDock(pos) {
    const node = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 12, 12),
      this.mat.brass
    );
    node.position.copy(pos);
    this.root.add(node);
  }

  _buildCoreArcs() {
    // Anchor cos-el cleanly onto David's smoked-glass mezzanine shelf brass rim (r=1.78, y=2.627)
    // and the central pit's inner step brass rim (r=2.28, y=-0.178), clear of piers and characters
    const cosStart = new THREE.Vector3(Math.cos(-2.26) * 1.78, 2.627, Math.sin(-2.26) * 1.78);
    const cosEnd = new THREE.Vector3(Math.cos(-2.72) * 2.28, -0.178, Math.sin(-2.72) * 2.28);
    const cosCtrl = new THREE.Vector3(-1.86, 1.56, -1.24);
    this._addBrassRimDock(cosStart);
    this._addBrassRimDock(cosEnd);

    const cosToEl = handoffsBetween("COS", "EL");
    this._createArc(cosStart, cosCtrl, cosEnd, {
      id: "cos-el",
      handoffIds: cosToEl.length ? cosToEl : ["intake_handoff", "demo_packet", "ac_verification_verdict"],
      primaryHandoff: "intake_handoff",
      fromName: "David Wallace (Chief of Staff)",
      toName: "Michael Scott (Engineering Lead)",
      orbCount: 2,
      speed: 0.21,
    });

    // Anchor el-prr cleanly onto the central pit's inner step brass rim (r=2.28, y=-0.178)
    // and Creed's cantilevered balcony upper brass rim (center 3.74, 2.02, 0.38; r=1.28, y=2.065)
    const prrStart = new THREE.Vector3(Math.cos(0.24) * 2.28, -0.178, Math.sin(0.24) * 2.28);
    const prrEnd = new THREE.Vector3(
      3.74 + Math.cos(2.74) * 1.28,
      2.065,
      0.38 + Math.sin(2.74) * 1.28
    );
    const prrCtrl = new THREE.Vector3(2.16, 1.26, 0.86);
    this._addBrassRimDock(prrStart);
    this._addBrassRimDock(prrEnd);

    const elToPrr = handoffsBetween("EL", "PRR");
    this._createArc(prrStart, prrCtrl, prrEnd, {
      id: "el-prr",
      handoffIds: elToPrr.length ? elToPrr : ["review_request", "review_result", "prebuild_test_plan_request"],
      primaryHandoff: "review_request",
      fromName: "Michael Scott (Engineering Lead)",
      toName: "Creed Bratton (PR Reviewer)",
      orbCount: 2,
      speed: 0.24,
    });
  }

  /* ============================================================================
   * Stations, Micro-Labels, & Dynamic Cloud Agent Ring
   * ========================================================================== */

  _registerStation(id, type, name, roleSub, quoteLine, group, labelWorldPos, dotColor) {
    group.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.pickType = type;
        obj.userData.pickId = id;
        obj.userData.quoteText = quoteLine || "";
        obj.userData.charName = name;
        this.pickables.push(obj);
      }
    });

    const el = document.createElement("button");
    el.type = "button";
    el.className = "station-label";
    el.dataset.id = id;
    el.dataset.type = type;
    el.title = quoteLine ? `"${quoteLine}"` : name;
    el.innerHTML = `
      <span class="st-dot" style="background:${dotColor};box-shadow:0 0 8px ${dotColor}"></span>
      <span class="st-name">${this._esc(name)}</span>
      <span class="st-status">· ${this._esc(roleSub)}</span>
    `;
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      this.onSelect(type, id);
    });
    const leaderEl = document.createElement("div");
    leaderEl.className = "station-leader";
    this.labelLayer.appendChild(leaderEl);
    this.labelLayer.appendChild(el);

    this.stations.set(id, { id, type, name, roleSub, group, labelWorldPos, el, leaderEl, status: "" });
  }

  _clearCloudAgents() {
    const removedMeshes = new Set();
    for (const c of this.cloudEntries) {
      removedMeshes.add(c.tileGroup);
      this.root.remove(c.group);
      c.el.remove();
      if (c.leaderEl) c.leaderEl.remove();
      this.stations.delete(c.id);
    }
    this.tiles = this.tiles.filter((t) => !removedMeshes.has(t.mesh));
    this.holoFloaters = this.holoFloaters.filter((hf) => hf.mesh && hf.mesh.parent && !this.cloudEntries.some((c) => c.group === hf.mesh.parent));
    this.cloudEntries = [];

    this.arcs = this.arcs.filter((a) => {
      if (!a.isCloudArc) return true;
      this.root.remove(a.core);
      this.root.remove(a.halo);
      if (a.hitMesh) this.root.remove(a.hitMesh);
      a.orbs.forEach((o) => this.root.remove(o.group));
      return false;
    });

    this.pickables = this.pickables.filter((m) => m.parent !== null);
  }

  updateFromFeed(feed) {
    if (!feed) return;

    for (const bot of feed.bots || []) {
      const st = this.stations.get(bot.id);
      if (st) {
        st.status = bot.doing_now || "";
        const statusEl = st.el.querySelector(".st-status");
        if (statusEl) {
          statusEl.textContent = st.status ? `· ${st.roleSub} · ${st.status}` : `· ${st.roleSub}`;
        }
      }
    }

    const activeCloud = (feed.cloud_agents || []).filter(
      (c) => (c.status || "").toLowerCase() !== "finished"
    );

    const sig = activeCloud.map((c) => `${c.id}:${c.doing_now}`).join("|");
    if (sig === this._lastCloudSig) return;
    this._lastCloudSig = sig;

    this._clearCloudAgents();
    this.dockingGroup.visible = activeCloud.length === 0;

    if (activeCloud.length === 0) return;

    const presetAngles = {
      1: [2.28],
      2: [2.32, 0.72],
      3: [2.98, 2.18, 0.74],
      4: [3.08, 2.28, 0.74, -0.06],
      5: [3.22, 2.52, 1.98, 0.98, 0.36],
      6: [3.34, 2.74, 2.14, 1.18, 0.72, 0.28],
    };

    const padPositions = [];
    const elCloudHandoffs = handoffsBetween("EL", "CA");
    const cloudCast = OFFICE_CAST.cloud;

    activeCloud.forEach((ca, idx) => {
      const ringIdx = idx < 8 ? 0 : 1;
      const inRingCount = ringIdx === 0 ? Math.min(8, activeCloud.length) : activeCloud.length - 8;
      const inRingPos = ringIdx === 0 ? idx : idx - 8;
      const radius = ringIdx === 0 ? (inRingCount === 6 && inRingPos === 5 ? 5.25 : 4.95) : 6.25;

      let angle;
      if (ringIdx === 0 && presetAngles[inRingCount]) {
        angle = presetAngles[inRingCount][inRingPos];
      } else {
        angle = (inRingPos / Math.max(1, inRingCount)) * Math.PI * 2 + (ringIdx === 1 ? 0.35 : 0.45);
      }

      const px = Math.cos(angle) * radius;
      const pz = Math.sin(angle) * radius;
      const py = ringIdx === 0 ? 0.14 : -0.10;

      const { group, tileGroup, topY } = this._createDwightOrbitalPad(idx, angle);
      group.position.set(px, py, pz);
      this.root.add(group);

      const labelPos = new THREE.Vector3(px, py + topY + 0.24, pz);
      const quoteLine = cloudCast.quotes[idx % cloudCast.quotes.length];
      this._registerStation(
        ca.id,
        "cloud",
        ca.title || "Dwight Schrute",
        ca.doing_now || "Dwight · Cloud Agent",
        quoteLine,
        group,
        labelPos,
        cloudCast.accent
      );

      const st = this.stations.get(ca.id);
      if (st) {
        this.cloudEntries.push({
          id: ca.id,
          group,
          tileGroup,
          baseY: py,
          phase: idx * 1.35,
          el: st.el,
          leaderEl: st.leaderEl,
        });
      }

      // Inner brass rim anchor (radius 0.78 toward center pit, y = py + 0.055) — never touches Dwight's shoes!
      const rimRadius = 0.78;
      const toCenterX = -Math.cos(angle);
      const toCenterZ = -Math.sin(angle);
      const rimAnchor = new THREE.Vector3(
        px + toCenterX * rimRadius,
        py + 0.055,
        pz + toCenterZ * rimRadius
      );
      padPositions.push({ center: new THREE.Vector3(px, py, pz), rim: rimAnchor });

      // Launch cleanly from the central pit's outer brass rim (r = 2.68, y = 0.015) to Dwight's inner brass pad rim
      const start = new THREE.Vector3(Math.cos(angle) * 2.68, 0.015, Math.sin(angle) * 2.68);
      const end = rimAnchor.clone();
      const mid = start.clone().lerp(end, 0.5);
      mid.y = Math.max(start.y, end.y) + 0.28;

      const arc = this._createArc(start, mid, end, {
        id: `el-cloud-${idx}`,
        handoffIds: elCloudHandoffs.length ? elCloudHandoffs : ["build_brief", "build_complete"],
        primaryHandoff: idx % 2 === 0 ? "build_brief" : "build_complete",
        fromName: "Michael Scott (Engineering Lead)",
        toName: `Dwight Schrute (${ca.title || "Cloud Agent"})`,
        orbCount: 1,
        speed: 0.22 + (idx % 3) * 0.03,
      });
      arc.isCloudArc = true;
    });

    if (padPositions.length >= 2) {
      const pairs =
        padPositions.length === 4
          ? [[0, 1], [2, 3]]
          : padPositions.map((_, i) => [i, (i + 1) % padPositions.length]);
      pairs.forEach(([a, b], idx) => {
        const c1 = padPositions[a].center;
        const c2 = padPositions[b].center;
        const dx = c2.x - c1.x;
        const dz = c2.z - c1.z;
        const dist = Math.hypot(dx, dz) || 1;
        const ux = dx / dist;
        const uz = dz / dist;
        // Anchor outer pad-to-pad links cleanly on each pad's brass rim facing the other pad
        const p1 = new THREE.Vector3(c1.x + ux * 0.785, c1.y + 0.055, c1.z + uz * 0.785);
        const p2 = new THREE.Vector3(c2.x - ux * 0.785, c2.y + 0.055, c2.z - uz * 0.785);
        const mid = p1.clone().lerp(p2, 0.5).multiplyScalar(1.06);
        mid.y = Math.min(p1.y, p2.y) - 0.14;
        const link = this._createArc(p1, mid, p2, {
          id: `cloud-link-${idx}`,
          handoffIds: [],
          orbCount: 1,
          speed: 0.15,
          isOuterLink: true,
        });
        link.isCloudArc = true;
      });
    }
  }

  /* ============================================================================
   * Camera Control, Smooth Focus Glide & Handoff Highlighting
   * ========================================================================== */

  setCamera(px, py, pz, tx, ty, tz) {
    this.camAnim = null;
    this.camera.position.set(px, py, pz);
    this.controls.target.set(tx, ty, tz);
    this.controls.update();
  }

  _glideCamera(toPos, toTarget, durationMs = 720) {
    this.camAnim = {
      startTime: performance.now(),
      duration: durationMs,
      fromPos: this.camera.position.clone(),
      toPos: toPos.clone(),
      fromTarget: this.controls.target.clone(),
      toTarget: toTarget.clone(),
    };
  }

  focusHandoff(handoffId) {
    this.focusedHandoffId = handoffId || null;
    const h = handoffId ? handoffById[handoffId] : null;
    if (!h) {
      this._updateArcFocusVisuals();
      return;
    }

    const pair = new Set([h.source, h.target]);
    if (pair.has("COS") && pair.has("EL")) {
      this._glideCamera(new THREE.Vector3(-2.6, 4.4, 10.6), new THREE.Vector3(-0.55, 1.55, -0.75));
    } else if (pair.has("EL") && pair.has("PRR")) {
      this._glideCamera(new THREE.Vector3(2.8, 4.1, 10.8), new THREE.Vector3(1.55, 1.45, 0.15));
    } else if (pair.has("EL") && (pair.has("CA") || pair.has("MAIN"))) {
      this._glideCamera(new THREE.Vector3(0.0, 4.85, 12.2), new THREE.Vector3(0.0, 0.65, 0.55));
    } else {
      this._glideCamera(this.defaultCamPos, this.defaultTarget);
    }

    this._updateArcFocusVisuals();
  }

  clearHandoffFocus() {
    this.focusedHandoffId = null;
    this._updateArcFocusVisuals();
  }

  _updateArcFocusVisuals() {
    const activeId = this.focusedHandoffId;
    for (const a of this.arcs) {
      if (!activeId) {
        a.core.material.emissiveIntensity = a.isOuterLink ? 0.85 : 1.45;
        a.core.material.opacity = a.isOuterLink ? 0.55 : 0.9;
        a.halo.material.opacity = a.isOuterLink ? 0.12 : 0.22;
        a.speed = a.baseSpeed;
        continue;
      }
      const match = a.handoffIds.includes(activeId);
      if (match) {
        a.core.material.emissiveIntensity = 2.6;
        a.core.material.opacity = 1.0;
        a.halo.material.opacity = 0.5;
        a.speed = a.baseSpeed * 1.9;
      } else {
        a.core.material.emissiveIntensity = 0.35;
        a.core.material.opacity = 0.22;
        a.halo.material.opacity = 0.04;
        a.speed = a.baseSpeed * 0.5;
      }
    }
  }

  resetView() {
    this.focusedHandoffId = null;
    this._updateArcFocusVisuals();
    this._glideCamera(this.defaultCamPos, this.defaultTarget, 680);
  }

  /* ============================================================================
   * Pointer Picking & Clean Short Hover Tooltip (No Episode Numbers)
   * ========================================================================== */

  _bindEvents() {
    const dom = this.renderer.domElement;
    this.tooltipEl = document.getElementById("arcTooltip");

    const updatePointer = (ev) => {
      const rect = dom.getBoundingClientRect();
      this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    dom.addEventListener("pointerdown", (ev) => {
      this.downPos = { x: ev.clientX, y: ev.clientY };
    });

    dom.addEventListener("pointermove", (ev) => {
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickables, false);
      const hit = hits[0]?.object;

      if (hit && hit.userData.pickType === "handoff") {
        dom.style.cursor = "pointer";
        if (this.tooltipEl) {
          const h = handoffById[hit.userData.handoffId];
          this.tooltipEl.textContent = `${hit.userData.fromName} ↔ ${hit.userData.toName} · ${h ? h.label : hit.userData.handoffId}`;
          this.tooltipEl.hidden = false;
          this.tooltipEl.style.left = `${Math.min(window.innerWidth - 320, ev.clientX + 14)}px`;
          this.tooltipEl.style.top = `${Math.max(16, ev.clientY - 18)}px`;
        }
      } else if (hit && hit.userData.pickType && hit.userData.quoteText) {
        dom.style.cursor = "pointer";
        if (this.tooltipEl) {
          this.tooltipEl.textContent = `"${hit.userData.quoteText}"`;
          this.tooltipEl.hidden = false;
          this.tooltipEl.style.left = `${Math.min(window.innerWidth - 360, ev.clientX + 14)}px`;
          this.tooltipEl.style.top = `${Math.max(16, ev.clientY - 18)}px`;
        }
      } else {
        dom.style.cursor = "grab";
        if (this.tooltipEl) this.tooltipEl.hidden = true;
      }
    });

    dom.addEventListener("pointerup", (ev) => {
      const dist = Math.hypot(ev.clientX - this.downPos.x, ev.clientY - this.downPos.y);
      if (dist > 6) return;
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickables, false);
      const hit = hits[0]?.object;
      if (!hit || !hit.userData.pickType) return;

      if (hit.userData.pickType === "handoff") {
        this.onSelect("handoff", hit.userData.handoffId, hit.userData.choices);
      } else {
        this.onSelect(hit.userData.pickType, hit.userData.pickId);
      }
    });

    window.addEventListener("resize", () => this._onResize());
  }

  _onResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) this.composer.setSize(w, h);
  }

  /* ============================================================================
   * Animation Loop (Fixed 3D Orientation — Subtle Sculptural Breathe Only)
   * ========================================================================== */

  _animate() {
    requestAnimationFrame(() => this._animate());
    const t = this.clock.getElapsedTime();

    if (this.camAnim) {
      const elapsed = performance.now() - this.camAnim.startTime;
      const p = Math.min(1, elapsed / this.camAnim.duration);
      const ease = 1 - Math.pow(1 - p, 3);
      this.camera.position.lerpVectors(this.camAnim.fromPos, this.camAnim.toPos, ease);
      this.controls.target.lerpVectors(this.camAnim.fromTarget, this.camAnim.toTarget, ease);
      if (p >= 1) this.camAnim = null;
    }

    this.controls.update();

    // Gentle hover on holographic laptops & telemetry bars (humans stay planted solidly!)
    for (const hf of this.holoFloaters) {
      if (hf.mesh && hf.mesh.parent) {
        hf.mesh.position.y = hf.baseY + Math.sin(t * hf.speed + hf.phase) * hf.amp;
      }
    }

    if (this.elPitLight) {
      this.elPitLight.intensity = 1.05 + Math.sin(t * 2.6) * 0.16;
    }
    if (this.mat && this.mat.emeraldGlow) {
      this.mat.emeraldGlow.emissiveIntensity = 1.48 + Math.sin(t * 2.0) * 0.18;
    }

    for (const c of this.cloudEntries) {
      c.group.position.y = c.baseY + Math.sin(t * 1.45 + c.phase) * 0.042;
    }

    for (const a of this.arcs) {
      for (const orb of a.orbs) {
        const u = (orb.phase + t * a.speed) % 1;
        a.curve.getPointAt(u, orb.group.position);
      }
    }

    this._updateLabels();

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _updateLabels() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const v = new THREE.Vector3();
    const visible = [];
    const topSafe = 66;
    const botSafe = h - 66;
    const sideSafe = 14;

    for (const st of this.stations.values()) {
      v.copy(st.labelWorldPos).project(this.camera);
      if (v.z > 1 || v.z < -1) {
        st.el.style.opacity = "0";
        st.el.style.pointerEvents = "none";
        if (st.leaderEl) st.leaderEl.style.opacity = "0";
        st._lx = undefined;
        st._ly = undefined;
        continue;
      }
      const pw = st.el.offsetWidth || 124;
      const ph = st.el.offsetHeight || 24;
      const rawX = (v.x * 0.5 + 0.5) * w;
      const rawY = (-v.y * 0.5 + 0.5) * h;
      const x = Math.max(pw * 0.5 + sideSafe, Math.min(w - pw * 0.5 - sideSafe, rawX));
      const y = Math.max(topSafe, Math.min(botSafe, rawY));
      visible.push({
        st,
        x,
        y,
        anchorX: x,
        anchorY: y,
        w: pw,
        h: ph,
        isCore: st.type === "bot",
      });
    }

    // Deterministic order: core stations first as anchors, then top-to-bottom by screen Y, then id
    visible.sort((a, b) => {
      if (a.isCore !== b.isCore) return a.isCore ? -1 : 1;
      if (Math.abs(a.y - b.y) > 0.5) return a.y - b.y;
      return a.st.id < b.st.id ? -1 : a.st.id > b.st.id ? 1 : 0;
    });

    // Lightweight, jitter-free 2D screen-space vertical stagger & repulsion pass
    const padX = 12;
    const padY = 10;
    for (let iter = 0; iter < 12; iter++) {
      let moved = false;
      for (let i = 0; i < visible.length; i++) {
        const a = visible[i];
        for (let j = i + 1; j < visible.length; j++) {
          const b = visible[j];
          const minDx = (a.w + b.w) * 0.5 + padX;
          const minDy = (a.h + b.h) * 0.5 + padY;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
            const overlapY = minDy - Math.abs(dy);
            const push = overlapY + 1;
            if (a.isCore && !b.isCore) {
              b.y += dy >= 0 ? push : -push;
            } else if (!a.isCore && b.isCore) {
              a.y += dy >= 0 ? -push : push;
            } else {
              // Lift the upper pill preferentially so lower pills stay clear of character torsos
              if (a.y <= b.y) {
                a.y -= push * 0.72;
                b.y += push * 0.28;
              } else {
                b.y -= push * 0.72;
                a.y += push * 0.28;
              }
            }
            a.y = Math.max(topSafe, Math.min(botSafe, a.y));
            b.y = Math.max(topSafe, Math.min(botSafe, b.y));
            moved = true;
          }
        }
      }
      if (!moved) break;
    }

    for (const item of visible) {
      const { st } = item;
      if (st._lx === undefined || Math.hypot(item.x - st._lx, item.y - st._ly) > 100) {
        st._lx = item.x;
        st._ly = item.y;
      } else {
        st._lx += (item.x - st._lx) * 0.45;
        st._ly += (item.y - st._ly) * 0.45;
      }
      st.el.style.transform = `translate(-50%, -50%) translate(${st._lx.toFixed(1)}px, ${st._ly.toFixed(1)}px)`;
      st.el.style.opacity = "1";
      st.el.style.pointerEvents = "auto";

      if (st.leaderEl) {
        const shiftY = st._ly - item.anchorY;
        if (Math.abs(shiftY) > 26) {
          const topY = shiftY < 0 ? st._ly + item.h * 0.5 : item.anchorY;
          const botY = shiftY < 0 ? item.anchorY : st._ly - item.h * 0.5;
          const len = Math.max(0, botY - topY);
          if (len > 4) {
            st.leaderEl.style.transform = `translate(${st._lx.toFixed(1)}px, ${topY.toFixed(1)}px)`;
            st.leaderEl.style.height = `${len.toFixed(1)}px`;
            st.leaderEl.style.opacity = "1";
          } else {
            st.leaderEl.style.opacity = "0";
          }
        } else {
          st.leaderEl.style.opacity = "0";
        }
      }
    }
  }

  _esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
}
