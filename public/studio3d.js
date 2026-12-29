import { handoffsBetween, handoffById } from "./factory-flow-data.js?v=39";
import { escapeHtml } from "./factory-inspector.js?v=39";
import { OFFICE_CAST } from "./office-cast.js?v=39";
import { personFor, plainStatus, plainHandoff, plainNode, plainTask, builderStatus } from "./floor-copy.js?v=39";
import * as THREE from "https://esm.sh/three@0.170.0";
import { OrbitControls } from "https://esm.sh/three@0.170.0/examples/jsm/controls/OrbitControls.js";
import { installCameraNavigation } from "./camera-navigation.js?v=perf1";
import { buildNewYorkHQ, createChartTexture } from "./new-york-hq.js?v=39";
import { IdleDwightController } from "./idle-dwight.js?v=39";
import { buildBlueprintScranton } from "./blueprint-scranton.js?v=39";
import { installVerifyHook } from "./verify-hook.js?v=39";
import { installWalkMode } from "./walk-mode.js?v=perf1b";
import { WorkFlow3D } from "./work-flow-3d.js?v=perf3";
import { AmbientCoworkers } from "./ambient-coworkers.js?v=39";
import { GLTFLoader } from "https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js";

/* ============================================================================
 * Classic Scranton Cutaway — Procedural Architectural Textures
 * ========================================================================== */

function isDarkTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark";
}

function createScrantonBackdropTexture(dark = isDarkTheme()) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(512, 460, 80, 512, 512, 740);
  if (dark) {
    // Dark mode: deep neutral surround. The office keeps its own warm lighting.
    g.addColorStop(0.0, "#2a2e34");
    g.addColorStop(0.55, "#22262b");
    g.addColorStop(1.0, "#181b1f");
  } else {
    g.addColorStop(0.0, "#f7f4ee");
    g.addColorStop(0.55, "#f2eee6");
    g.addColorStop(1.0, "#e7e1d6");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 1024);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDaylightPMREM(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0xe8e4dc);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfffaf2).multiplyScalar(1.35), side: THREE.DoubleSide })
  );
  ceiling.position.set(0, 10, 0);
  ceiling.rotation.x = Math.PI / 2;
  envScene.add(ceiling);

  const sunWindow = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff0d4).multiplyScalar(1.5), side: THREE.DoubleSide })
  );
  sunWindow.position.set(-10, 5, -10);
  sunWindow.lookAt(0, 1, 0);
  envScene.add(sunWindow);

  const frontFill = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xf4f7fb).multiplyScalar(1.15), side: THREE.DoubleSide })
  );
  frontFill.position.set(10, 5, 10);
  frontFill.lookAt(0, 1, 0);
  envScene.add(frontFill);

  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 28),
    new THREE.MeshBasicMaterial({ color: 0x6c7a89, side: THREE.DoubleSide })
  );
  floorBounce.position.set(0, -6, 0);
  floorBounce.rotation.x = -Math.PI / 2;
  envScene.add(floorBounce);

  const envRT = pmrem.fromScene(envScene, 0.04);
  disposeObjectTree(envScene);
  pmrem.dispose();
  return envRT.texture;
}

function scrantonRandom(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function scrantonTexture(size, pixel, { repeatX = 1, repeatY = 1, color = true } = {}) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  const rnd = scrantonRandom(30030);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const v = pixel(x, y, rnd() - 0.5);
      const i = (y * size + x) * 4;
      img.data[i] = v[0];
      img.data[i + 1] = v[1];
      img.data[i + 2] = v[2];
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (color) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function carpetWeave(x, y) {
  // Alternating commercial carpet tiles with an interlaced loop-pile weave.
  const horizontal = ((x >= 256) !== (y >= 256));
  const u = horizontal ? x : y;
  const v = horizontal ? y : x;
  const warp = Math.sin((u / 8) * Math.PI * 2);
  const weft = Math.cos((v / 8) * Math.PI * 2);
  const over = ((Math.floor(u / 8) + Math.floor(v / 8)) % 2 === 0) ? 1 : -1;
  return warp * 0.35 + weft * 0.25 + over * 0.40;
}

function createScrantonCarpetTexture() {
  return scrantonTexture(512, (x, y, n) => {
    const w = carpetWeave(x, y);
    const tile = ((x >= 256) !== (y >= 256)) ? 2.5 : -2.5;
    const seam = (x === 0 || y === 0 || x === 256 || y === 256) ? -9 : 0;
    const broad = Math.sin(x / 512 * Math.PI * 4) * Math.cos(y / 512 * Math.PI * 2) * 2;
    const d = w * 7 + n * 24 + tile + seam + broad;
    return [91 + d, 103 + d, 116 + d];
  }, { repeatX: 9, repeatY: 8 });
}

function createScrantonCarpetBump() {
  return scrantonTexture(512, (x, y, n) => {
    const h = 128 + carpetWeave(x, y) * 42 + n * 90;
    return [h, h, h];
  }, { repeatX: 9, repeatY: 8, color: false });
}

function createScrantonPlasterTexture(color = true) {
  return scrantonTexture(512, (x, y, n) => {
    const a = x / 512 * Math.PI * 2;
    const b = y / 512 * Math.PI * 2;
    const cloud = Math.sin(a * 2 + Math.sin(b * 3)) * 2.2
      + Math.cos(b * 4 + Math.sin(a * 3)) * 1.8
      + Math.sin(a * 11 + b * 7) * 1.1;
    if (!color) {
      const h = 128 + cloud * 3 + n * 65;
      return [h, h, h];
    }
    const d = cloud + n * 12;
    return [211 + d, 190 + d, 160 + d];
  }, { color });
}

function scrantonWallGeometry(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  // Box faces: +x, -x, +y, -y, +z, -z. Keep plaster grain at a consistent scale.
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) {
    const [su, sv] = dims[Math.floor(i / 4)];
    uv.setXY(i, uv.getX(i) * su / 2.4, uv.getY(i) * sv / 2.4);
  }
  return geo;
}

function createScrantonWoodTexture(base, seed = 0) {
  return scrantonTexture(512, (x, y, n) => {
    const u = x / 512;
    const v = y / 512;
    const flow = v
      + 0.018 * Math.sin(u * Math.PI * 2 + seed)
      + 0.009 * Math.sin(u * Math.PI * 4 + v * Math.PI * 2 + seed * 1.7)
      + 0.004 * Math.cos(u * Math.PI * 6 - v * Math.PI * 4);
    const rings = Math.sin(flow * Math.PI * 2 * 18 + Math.sin(flow * Math.PI * 2 * 3) * 1.4);
    const fine = Math.sin(flow * Math.PI * 2 * 73 + Math.sin(u * Math.PI * 2) * 0.8);
    const pore = Math.pow(Math.max(0, Math.sin(flow * Math.PI * 2 * 41 + 0.7)), 12);
    const tone = Math.sin(flow * Math.PI * 2 * 4 + seed);
    const d = rings * 0.065 + fine * 0.035 - pore * 0.13 + tone * 0.09 + n * 0.035;
    return base.map((c, i) => c * (1 + d) + (i === 0 ? 0 : d * 8));
  });
}

function createHoneyOakTexture() {
  return createScrantonWoodTexture([190, 132, 77], 0.4);
}

// Warm only Scranton surfaces; the separate New York office keeps its original lighting.
function warmScrantonMaterial(material, strength = 1) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      "outgoingLight = outgoingLight * vec3(" +
        (1 + 0.055 * strength).toFixed(3) + ", " +
        (1 + 0.012 * strength).toFixed(3) + ", " +
        (1 - 0.075 * strength).toFixed(3) + ") + diffuseColor.rgb * vec3(0.035, 0.025, 0.014) * " +
        strength.toFixed(3) + ";\n#include <opaque_fragment>"
    );
  };
  material.customProgramCacheKey = () => "scranton-warm-" + strength;
  return material;
}

function createFilteredSunTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(512, 512);
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const u = x / 511;
      const v = y / 511;
      const edge = Math.min(1, u / 0.12, (1 - u) / 0.12, v / 0.12, (1 - v) / 0.18);
      const stripe = 0.5 + 0.5 * Math.cos(v * Math.PI * 2 * 13);
      const mullion = Math.min(1, Math.abs(u - 0.5) / 0.035);
      const i = (y * 512 + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 235;
      img.data[i + 2] = 196;
      img.data[i + 3] = Math.round(255 * Math.max(0, edge) * Math.pow(stripe, 2) * mullion);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMichaelPlaqueTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#1d2228";
  ctx.fillRect(0, 0, 512, 192);

  ctx.strokeStyle = "#d8d0c2";
  ctx.lineWidth = 8;
  ctx.strokeRect(12, 12, 488, 168);

  ctx.fillStyle = "#f7f4ee";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 50px Inter, -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("MICHAEL SCOTT", 256, 74);

  ctx.fillStyle = "#d8c3a0";
  ctx.font = "600 28px Inter, -apple-system, BlinkMacSystemFont, sans-serif";
  ctx.fillText("TEAM LEAD", 256, 130);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createQaTentTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#faf8f3";
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = "#cfc8bc";
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 148);

  ctx.fillStyle = "#222933";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 34px Inter, -apple-system, sans-serif";
  ctx.fillText("Quality", 128, 60);
  ctx.fillText("Checker", 128, 106);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createLgtmMonitorTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 300;
  const ctx = c.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 512, 300);
  grad.addColorStop(0, "#1c6e4b");
  grad.addColorStop(1, "#25855a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 300);

  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 476, 264);

  ctx.fillStyle = "#ecfdf5";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "800 72px Inter, -apple-system, sans-serif";
  ctx.fillText("APPROVED", 256, 142);

  ctx.fillStyle = "rgba(236,253,245,0.85)";
  ctx.font = "600 24px Inter, -apple-system, sans-serif";
  ctx.fillText("CHECKED AND READY", 256, 224);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createMonitorScreenTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#1d2733";
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = "#2b3b4e";
  ctx.fillRect(0, 0, 256, 22);

  const rows = [
    [16, 36, 92, "#63b3ed"],
    [16, 52, 148, "#a0aec0"],
    [28, 68, 118, "#68d391"],
    [28, 84, 168, "#e2e8f0"],
    [16, 100, 104, "#f6ad55"],
    [28, 116, 134, "#a0aec0"],
    [16, 132, 84, "#63b3ed"],
  ];
  for (const [x, y, w, col] of rows) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, 7);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  g.addColorStop(0, "rgba(22, 28, 36, 0.38)");
  g.addColorStop(0.55, "rgba(22, 28, 36, 0.16)");
  g.addColorStop(1, "rgba(22, 28, 36, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function createAmberPulseTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
  g.addColorStop(0.0, "#fff8eb");
  g.addColorStop(0.3, "#e59a3c");
  g.addColorStop(0.65, "rgba(184, 122, 53, 0.25)");
  g.addColorStop(1.0, "rgba(184, 122, 53, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const sharedResources = new WeakSet();
const geometryCache = new Map();
const materialCache = new Map();

function sharedGeometry(Type, ...args) {
  const key = Type.name + ":" + args.join(",");
  let geometry = geometryCache.get(key);
  if (!geometry) {
    geometry = new Type(...args);
    geometryCache.set(key, geometry);
    sharedResources.add(geometry);
  }
  return geometry;
}

function sharedMaterial(Type, params) {
  const key = Type.name + ":" + JSON.stringify(params, (k, v) => v?.isTexture ? v.uuid : v);
  let material = materialCache.get(key);
  if (!material) {
    material = new Type(params);
    materialCache.set(key, material);
    sharedResources.add(material);
  }
  return material;
}

function corporateArcMaterial(state) {
  return sharedMaterial(THREE.MeshBasicMaterial, {
    color: state === 1 ? 0x164f78 : 0x285f80,
    transparent: true,
    opacity: state === 0 ? 0.88 : state === 1 ? 1 : 0.16,
    depthWrite: false,
  });
}

function reviewArcMaterial(state) {
  return sharedMaterial(THREE.MeshBasicMaterial, {
    color: state === 1 ? 0xb45309 : 0xd97706,
    transparent: true,
    opacity: state === 0 ? 0.94 : state === 1 ? 1 : 0.12,
    depthWrite: false,
  });
}

function arcMaterial(state) {
  return sharedMaterial(THREE.MeshBasicMaterial, {
    color: state === 1 ? 0xd97706 : 0xb87a35,
    transparent: true,
    opacity: state === 0 ? 0.42 : state === 1 ? 0.92 : 0.10,
    depthWrite: false,
  });
}

const styleCache = new WeakMap();

function setStyle(el, prop, value) {
  let cache = styleCache.get(el);
  if (!cache) {
    cache = Object.create(null);
    styleCache.set(el, cache);
  }
  if (cache[prop] === value) return;
  cache[prop] = value;
  el.style[prop] = value;
}

function disposeObjectTree(obj) {
  if (obj.userData.sharedModel) return;
  if (obj.geometry && !obj.isSprite && !sharedResources.has(obj.geometry)) obj.geometry.dispose();
  const materials = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
  for (const material of materials) {
    if (!sharedResources.has(material)) material.dispose();
  }
  for (const child of obj.children) disposeObjectTree(child);
}

function clearGroup(group) {
  for (const child of [...group.children]) {
    disposeObjectTree(child);
    group.remove(child);
  }
}

// Merge static opaque office props by material and shadow settings.
function batchStaticGroup(group) {
  group.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const visit = (obj) => {
    if (obj !== group && obj.name.startsWith("cutaway-")) return;
    // Declutter hides furniture by visible=false before this merge. Skip hidden
    // subtrees so merged batches do not bring removed desks, plants, or partitions back.
    if (obj !== group && obj.visible === false) return;
    collect(obj);
    for (const child of obj.children) visit(child);
  };
  const collect = (obj) => {
    if (!obj.isMesh || obj.isSkinnedMesh || Array.isArray(obj.material)) return;
    const material = obj.material;
    const geometry = obj.geometry;
    if (!material || material.transparent || !material.visible) return;
    if (!geometry.attributes.position || !geometry.attributes.normal || !geometry.attributes.uv) return;
    const key = material.uuid + ":" + obj.castShadow + ":" + obj.receiveShadow + ":" + obj.renderOrder;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(obj);
  };
  visit(group);

  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  const normalMatrix = new THREE.Matrix3();

  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    let vertexCount = 0;
    let indexCount = 0;
    for (const mesh of meshes) {
      const g = mesh.geometry;
      vertexCount += g.attributes.position.count;
      indexCount += g.index ? g.index.count : g.attributes.position.count;
    }
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const uvs = new Float32Array(vertexCount * 2);
    const indices = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount);
    let vo = 0;
    let io = 0;
    for (const mesh of meshes) {
      const g = mesh.geometry;
      const { position, normal, uv } = g.attributes;
      matrix.multiplyMatrices(inverse, mesh.matrixWorld);
      normalMatrix.getNormalMatrix(matrix);
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(matrix);
        n.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize();
        p.toArray(positions, (vo + i) * 3);
        n.toArray(normals, (vo + i) * 3);
        uvs[(vo + i) * 2] = uv.getX(i);
        uvs[(vo + i) * 2 + 1] = uv.getY(i);
      }
      const count = g.index ? g.index.count : position.count;
      const flip = matrix.determinant() < 0;
      for (let i = 0; i < count; i += 3) {
        const a = g.index ? g.index.getX(i) : i;
        const b = g.index ? g.index.getX(i + 1) : i + 1;
        const c = g.index ? g.index.getX(i + 2) : i + 2;
        indices[io++] = vo + a;
        indices[io++] = vo + (flip ? c : b);
        indices[io++] = vo + (flip ? b : c);
      }
      vo += position.count;
    }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
    merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    merged.setIndex(new THREE.BufferAttribute(indices, 1));
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    const first = meshes[0];
    const batch = new THREE.Mesh(merged, first.material);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.renderOrder = first.renderOrder;
    group.add(batch);
    for (const mesh of meshes) {
      mesh.removeFromParent();
      if (!sharedResources.has(mesh.geometry)) mesh.geometry.dispose();
    }
  }

  const freeze = (obj) => {
    for (const child of [...obj.children]) {
      freeze(child);
      if (!child.isMesh && !child.isSprite && !child.isLight && child.children.length === 0) child.removeFromParent();
    }
    obj.updateMatrix();
    obj.matrixAutoUpdate = false;
  };
  freeze(group);
}

/* ============================================================================
 * Classic Scranton Cutaway 3D Office (Option A) — Exported as OrbitalStudio3D
 * ========================================================================== */

export class OrbitalStudio3D {
  constructor(container, labelLayer, { onSelect } = {}) {
    this.container = container;
    this.labelLayer = labelLayer;
    this.onSelect = onSelect || (() => {});

    this.stations = new Map();
    this.cloudEntries = [];
    this.arcs = [];
    this.pickables = [];
    this.focusedHandoffId = null;
    this._userInteracted = false;

    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(-9, -9);
    this.downPos = { x: 0, y: 0 };
    this.gltfLoader = new GLTFLoader();
    this.modelCache = new Map();
    this.initialRender = new Promise((resolve) => { this._resolveInitialRender = resolve; });
    this._modelBounds = new WeakMap();
    this._scratch = new THREE.Vector3();
    this._visibleLabels = [];
    this._frame = () => this._animate();
    this._raf = 0;
    this._cloudSig = null;
    this._labelObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const st = this.stations.get(entry.target.dataset.key);
        if (st && st.el === entry.target) st._sizeDirty = true;
      }
    });
    this._pendingModels = 0;
    this._loadedModelCount = 0;
    this._contactShadowTex = createContactShadowTexture();
    this._amberSpriteTex = createAmberPulseTexture();

    // Layout state (dynamically scales when cloud agents exceed 4)
    this.layoutTier = -1;
    this.roomW = 13.8;
    this.roomD = 12.6;
    this.bullpenSlots = [];
    this._salesClump = null;
    this.coreAnchors = {};

    // Classic elevated isometric cutaway vantage matching Option A
    this.defaultCamPos = new THREE.Vector3(12.2, 10.6, 12.6);
    this.defaultTarget = new THREE.Vector3(-0.3, 0.72, -0.2);
    this.camAnim = null;

    this._initScene();
    this._buildMaterials();
    for (const material of Object.values(this.mat)) sharedResources.add(material);
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.architectureGroup = new THREE.Group();
    this.root.add(this.architectureGroup);

    this.bullpenGroup = new THREE.Group();
    this.root.add(this.bullpenGroup);

    this.coreCastGroup = new THREE.Group();
    this.root.add(this.coreCastGroup);

    this.cloudGroup = new THREE.Group();
    this.root.add(this.cloudGroup);

    this.arcGroup = new THREE.Group();
    this.root.add(this.arcGroup);

    this.idleDwight = new IdleDwightController({
      THREE,
      studio: this,
      anchorPos: new THREE.Vector3(-0.55, 0, 1.75),
    });
    this.root.add(this.idleDwight.root);

    this.ambientCoworkers = new AmbientCoworkers(this);
    this._applyLayoutTier(0, true);
    this._buildCoreCast();
    this._positionCoreCast();
    this._rebuildArcs();
    this._bindEvents();
    this._flowV35 = new WorkFlow3D(this);
    this._initCameraNavigation();
    installWalkMode(this);
    installVerifyHook(this, THREE);
    this._rebuildArcs();
    this._animate();
  }

  _initScene() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = createScrantonBackdropTexture();
    this._backdropDark = isDarkTheme();

    this.camera = new THREE.PerspectiveCamera(32, w / h, 0.1, 140);
    this.camera.position.copy(this.defaultCamPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene.environment = createDaylightPMREM(this.renderer);
    if ("environmentIntensity" in this.scene) {
      this.scene.environmentIntensity = 0.65;
    }

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, {
      enableDamping: false,
      dampingFactor: 0.35,
      enablePan: true,
      autoRotate: false,
      mouseButtons: { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE },
      touches: { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE },
      screenSpacePanning: false,
      minAzimuthAngle: -Infinity,
      maxAzimuthAngle: Infinity,
      minDistance: 3.4,
      maxDistance: 42,
      minPolarAngle: 0.78,
      maxPolarAngle: Math.PI / 2 - 0.12,
      rotateSpeed: 0.55,
      panSpeed: 1,
      zoomSpeed: 0.9,
    });
    this.controls.target.copy(this.defaultTarget);
    this.controls.update();

    // Balanced bright Scranton daylight lighting tuned so all 4 3D faces stay crisp & natural
    const hemi = new THREE.HemisphereLight(0xfff5e6, 0xa9a69e, 0.88);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffefd9, 1.65);
    keyLight.position.set(11.0, 17.0, 12.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 100;
    keyLight.shadow.camera.left = -14;
    keyLight.shadow.camera.right = 14;
    keyLight.shadow.camera.top = 14;
    keyLight.shadow.camera.bottom = -14;
    keyLight.shadow.bias = -0.00035;
    keyLight.shadow.normalBias = 0.025;
    keyLight.shadow.radius = 3;
    keyLight.shadow.intensity = 0.78;
    this.scene.add(keyLight.target);
    this.scene.add(keyLight);
    this.keyLight = keyLight;

    // Warm window sunlight from the back Venetian-blind windows
    const windowSun = new THREE.DirectionalLight(0xffe2b8, 0.48);
    windowSun.position.set(-10.0, 9.5, -10.5);
    this.scene.add(windowSun);

    // Gentle front fill so characters' faces never sit in harsh shadow or wash out
    const faceFill = new THREE.DirectionalLight(0xf3f7ff, 0.48);
    faceFill.position.set(6.0, 4.5, 13.5);
    this.scene.add(faceFill);
    this.scene.add(faceFill.target);
    this.faceFill = faceFill;

    // Localized daylight separates the cool Manhattan office from the warm branch.
    this.nyDaylight = new THREE.PointLight(0xbcdcfb, 22, 8.5, 1.35);
    this.scene.add(this.nyDaylight);
    this.nyLampLight = new THREE.PointLight(0xffc982, 1.4, 2.6, 1.5);
    this.scene.add(this.nyLampLight);

    // Warm, localized daylight and face fill for the Scranton branch only.
    this.scrantonLights = [0.34, 0.30, 0.30, 0.28].map((intensity) => {
      const light = new THREE.PointLight(0xffe3bd, intensity, 5.2, 0);
      this.scene.add(light);
      return light;
    });

    // Dark mode dims the office lighting but keeps enough fill for faces and labels.
    // Light mode retains the original daylight values exactly.
    const baseLights = this.scene.children
      .filter((obj) => obj.isLight)
      .map((light) => ({ light, intensity: light.intensity, darkScale: light === faceFill ? 0.70 : 0.46 }));
    const applyLighting = (dark) => {
      for (const { light, intensity, darkScale } of baseLights) {
        light.intensity = dark ? intensity * darkScale : intensity;
      }
      if ("environmentIntensity" in this.scene) {
        this.scene.environmentIntensity = dark ? 0.65 * 0.50 : 0.65;
      }
    };
    if (this._backdropDark) applyLighting(true);
    window.addEventListener("lbm-themechange", () => {
      const dark = isDarkTheme();
      if (dark === this._backdropDark || !this.scene) return;
      const prev = this.scene.background;
      this.scene.background = createScrantonBackdropTexture(dark);
      this._backdropDark = dark;
      applyLighting(dark);
      if (prev && prev.dispose) prev.dispose();
    });
  }

  _buildMaterials() {
    const carpetTex = createScrantonCarpetTexture();
    const carpetBump = createScrantonCarpetBump();
    const plasterTex = createScrantonPlasterTexture();
    const plasterBump = createScrantonPlasterTexture(false);
    const oakTex = createHoneyOakTexture();
    const cherryTex = createScrantonWoodTexture([112, 49, 32], 1.3);

    this.mat = {
      carpet: new THREE.MeshStandardMaterial({
        map: carpetTex,
        bumpMap: carpetBump,
        bumpScale: 0.018,
        roughness: 0.98,
        metalness: 0.0,
      }),
      wallPlaster: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: plasterTex,
        bumpMap: plasterBump,
        bumpScale: 0.012,
        roughness: 0.94,
        metalness: 0.0,
      }),
      wallCutRim: new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: plasterTex,
        bumpMap: plasterBump,
        bumpScale: 0.006,
        roughness: 0.86,
        metalness: 0.0,
      }),
      baseboard: new THREE.MeshStandardMaterial({
        color: 0x8d745b,
        roughness: 0.72,
        metalness: 0.0,
      }),
      honeyOak: new THREE.MeshPhysicalMaterial({
        map: oakTex,
        bumpMap: oakTex,
        bumpScale: 0.006,
        clearcoat: 0.22,
        clearcoatRoughness: 0.42,
        roughness: 0.52,
        metalness: 0.0,
      }),
      honeyOakDark: new THREE.MeshStandardMaterial({
        map: oakTex,
        bumpMap: oakTex,
        bumpScale: 0.005,
        color: 0xd2b493,
        roughness: 0.64,
        metalness: 0.0,
      }),
      cherryWood: new THREE.MeshPhysicalMaterial({
        map: cherryTex,
        bumpMap: cherryTex,
        bumpScale: 0.004,
        clearcoat: 0.08,
        clearcoatRoughness: 0.5,
        specularIntensity: 0.25,
        envMapIntensity: 0.35,
        roughness: 0.58,
        metalness: 0.0,
      }),
      cherryWoodDark: new THREE.MeshStandardMaterial({
        map: cherryTex,
        bumpMap: cherryTex,
        bumpScale: 0.006,
        color: 0xb99a8c,
        roughness: 0.52,
        metalness: 0.0,
      }),
      michaelBlind: new THREE.MeshStandardMaterial({
        color: 0xe2d6bf,
        emissive: 0x6e5b40,
        emissiveIntensity: 0.16,
        roughness: 0.68,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
      sconceGlow: new THREE.MeshBasicMaterial({ color: 0xffedc8 }),
      filteredSun: new THREE.MeshBasicMaterial({
        map: createFilteredSunTexture(),
        transparent: true,
        opacity: 0.15,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
      aluminum: new THREE.MeshStandardMaterial({
        color: 0xb5bcc4,
        roughness: 0.34,
        metalness: 0.68,
      }),
      glassPartition: new THREE.MeshPhysicalMaterial({
        color: 0xd4e8ef,
        transparent: true,
        opacity: 0.17,
        clearcoat: 1.0,
        roughness: 0.08,
        metalness: 0.02,
        transmission: 0.0,
        depthWrite: false,
      }),
      windowSky: new THREE.MeshBasicMaterial({
        color: 0xfff8e7,
      }),
      woodBlind: new THREE.MeshStandardMaterial({
        color: 0xc99c68,
        roughness: 0.65,
        metalness: 0.0,
      }),
      dividerFabric: new THREE.MeshStandardMaterial({
        color: 0x9ca4ad,
        roughness: 0.92,
        metalness: 0.0,
      }),
      dividerTrim: new THREE.MeshStandardMaterial({
        color: 0xd5d8dc,
        roughness: 0.55,
        metalness: 0.1,
      }),
      chairBlue: new THREE.MeshStandardMaterial({
        color: 0x3b536b,
        roughness: 0.82,
        metalness: 0.02,
      }),
      charcoalPlastic: new THREE.MeshStandardMaterial({
        color: 0x262b31,
        roughness: 0.55,
        metalness: 0.12,
      }),
      metalCabinet: new THREE.MeshStandardMaterial({
        color: 0x7c838b,
        roughness: 0.48,
        metalness: 0.38,
      }),
      copierWhite: new THREE.MeshStandardMaterial({
        color: 0xe6e4de,
        roughness: 0.52,
        metalness: 0.05,
      }),
      waterJug: new THREE.MeshPhysicalMaterial({
        color: 0x7cc4f0,
        transparent: true,
        opacity: 0.62,
        roughness: 0.15,
        metalness: 0.0,
      }),
      paperWhite: new THREE.MeshStandardMaterial({
        color: 0xfaf8f3,
        roughness: 0.85,
        metalness: 0.0,
      }),
      cork: new THREE.MeshStandardMaterial({
        color: 0xb98552,
        roughness: 0.92,
        metalness: 0.0,
      }),
      plantPot: new THREE.MeshStandardMaterial({
        color: 0x5c636a,
        roughness: 0.72,
        metalness: 0.04,
      }),
      leafGreen: new THREE.MeshStandardMaterial({
        color: 0x456b38,
        roughness: 0.74,
        metalness: 0.0,
      }),
      leafLight: new THREE.MeshStandardMaterial({
        color: 0x588244,
        roughness: 0.72,
        metalness: 0.0,
      }),
      trunkWood: new THREE.MeshStandardMaterial({
        color: 0x6b4b32,
        roughness: 0.88,
        metalness: 0.0,
      }),
      monitorScreen: new THREE.MeshBasicMaterial({
        map: createMonitorScreenTexture(),
      }),
      lgtmScreen: new THREE.MeshBasicMaterial({
        map: createLgtmMonitorTexture(),
      }),
      michaelPlaque: new THREE.MeshBasicMaterial({
        map: createMichaelPlaqueTexture(),
      }),
      qaTent: new THREE.MeshBasicMaterial({
        map: createQaTentTexture(),
      }),
      amberGlow: new THREE.MeshBasicMaterial({
        color: 0xd98a2b,
      }),
    };
    for (const name of ["carpet", "wallPlaster", "wallCutRim", "baseboard", "honeyOak", "honeyOakDark", "cherryWood", "cherryWoodDark", "dividerFabric"]) {
      warmScrantonMaterial(this.mat[name]);
    }
  }

  /* ============================================================================
   * Dynamic Bullpen Tier Calculation (Scales to 0, 1, 2, 4, 6, 8, 12+ Dwights)
   * ========================================================================== */

  _computeTierForCount(count) {
    if (count <= 4) return 0; // 1 clump (4 desks)
    return Math.ceil(count / 4) - 1; // tier 1 = 2 clumps (8 desks), tier 2 = 3 clumps (12 desks), etc.
  }

  _applyLayoutTier(tier, immediateCamera = false) {
    if (this.layoutTier === tier) return;
    this.layoutTier = tier;

    const clumpCount = tier + 1; // 1, 2, 3, ...
    const cols = clumpCount === 1 ? 1 : Math.min(2, clumpCount);
    const rows = Math.ceil(clumpCount / cols);

    // Expand room footprint cleanly so aisles, Michael's office, Conference Room, Reception, and Creed QA never collide
    this.roomW = 13.8 + (cols - 1) * 4.4;
    this.roomD = 12.6 + (rows - 1) * 4.2;

    const halfW = this.roomW / 2;
    const halfD = this.roomD / 2;

    // Separate elevated Manhattan office behind the Scranton back wall.
    this.nyLayout = {
      x: 9.8 + (this.roomW - 13.8) * 0.5,
      y: 3.15,
      z: -halfD - 4.4 - 2.4,
      W: 5.8,
      D: 4.8,
      H: 2.85,
      davidX: -0.65,
      davidZ: -0.85,
    };
    const ny = this.nyLayout;
    this.nyDaylight.position.set(ny.x + 1.0, ny.y + 4.0, ny.z + 2.0);
    this.nyLampLight.position.set(ny.x - 0.9, ny.y + 1.65, ny.z + 0.1);

    // Update shadow camera bounds to include both offices.
    const shadowExtent = Math.max(this.roomW + 6.5, this.roomD + 11.5) * 0.78 + 3.5;
    if (this.keyLight) {
      const center = new THREE.Vector3(1.8, 0, -4.6);
      this.keyLight.target.position.copy(center);
      this.keyLight.target.updateMatrixWorld();
      this.keyLight.position.set(center.x + 11, 23, center.z + 12.5);
      this.keyLight.shadow.camera.left = -shadowExtent;
      this.keyLight.shadow.camera.right = shadowExtent;
      this.keyLight.shadow.camera.top = shadowExtent;
      this.keyLight.shadow.camera.bottom = -shadowExtent;
      this.keyLight.shadow.camera.updateProjectionMatrix();
    }

    // Core zone anchors relative to room walls (exact Option A composition)
    this.coreAnchors = {
      // David Wallace — New York Corporate HQ
      cosPos: new THREE.Vector3(ny.x + ny.davidX, ny.y + 0.035, ny.z + ny.davidZ),
      // Michael Scott — Back-left glass-walled Regional Manager's Office (along X = -halfW)
      elPos: new THREE.Vector3(-halfW + 3.60, 0, -halfD + 0.78),
      // Creed Bratton — standing beside his desk in the bottom Creed pair (blueprint)
      prrPos: new THREE.Vector3(-halfW + 7.52, 0, -halfD + 10.65),
    };

    const warmPositions = [
      [0.7, 3.8, 1.8],
      [-halfW + 2.5, 2.4, -halfD + 6.2],
      [halfW - 2.0, 2.5, -halfD + 3.0],
      [-halfW + 2.0, 2.8, halfD - 2.0],
    ];
    this.scrantonLights.forEach((light, i) => light.position.set(...warmPositions[i]));

    // Rebuild room architecture & bullpen clumps
    this._rebuildArchitecture(halfW, halfD);
    this._rebuildBullpenClumps(clumpCount, cols, rows);
    this._prepareCutaways();
    for (const cut of Object.values(this._cutaways)) batchStaticGroup(cut.group);
    batchStaticGroup(this.architectureGroup);
    batchStaticGroup(this.bullpenGroup);

    // Fit both offices into the area between the header and bottom controls.
    this._fitOverview();
    this._rebuildNYHighlight();
    this.ambientCoworkers?.layout();

    if (immediateCamera) {
      this.camera.position.copy(this.defaultCamPos);
      this.controls.target.copy(this.defaultTarget);
      this.controls.update();
    } else if (!this._userInteracted) {
      if (this._focusedCharacter) {
        this._refocusAfterLayout = true;
      } else {
        this._moveCamera({ pos: this.defaultCamPos, target: this.defaultTarget });
      }
    }
  }

  /* ============================================================================
   * Cutaway Room Architecture & Iconic Option A Props
   * ========================================================================== */

  _rebuildArchitecture(halfW, halfD) {
    clearGroup(this.architectureGroup);

    const g = this.architectureGroup;
    const wallH = 3.05;
    const wallT = 0.24;
    const lowWallH = 0.28;

    // 1. Floor slab & Scranton slate-blue carpet
    const floor = new THREE.Mesh(
      sharedGeometry(THREE.BoxGeometry, this.roomW, 0.16, this.roomD),
      this.mat.carpet
    );
    floor.position.set(0, -0.08, 0);
    floor.receiveShadow = true;
    g.add(floor);

    // Subtle cutaway plinth under floor
    const plinth = new THREE.Mesh(
      sharedGeometry(THREE.BoxGeometry, this.roomW + wallT * 2, 0.14, this.roomD + wallT * 2),
      this.mat.wallCutRim
    );
    plinth.position.set(0, -0.21, 0);
    plinth.receiveShadow = true;
    g.add(plinth);

    // Soft grounded shadow halo around cutaway diorama
    const dioramaShadow = new THREE.Mesh(
      sharedGeometry(THREE.PlaneGeometry, this.roomW + 4.2, this.roomD + 4.2),
      sharedMaterial(THREE.MeshBasicMaterial, {
        map: this._contactShadowTex,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
    );
    dioramaShadow.rotation.x = -Math.PI / 2;
    dioramaShadow.position.set(0.35, -0.285, 0.35);
    g.add(dioramaShadow);

    // 2. Back-left full wall (X = -halfW)
    const leftWall = new THREE.Mesh(
      scrantonWallGeometry(wallT, wallH, this.roomD + wallT * 2),
      this.mat.wallPlaster
    );
    leftWall.position.set(-halfW - wallT / 2, wallH / 2 - 0.16, 0);
    leftWall.castShadow = true;
    leftWall.receiveShadow = true;
    g.add(leftWall);

    const leftWallCap = new THREE.Mesh(
      sharedGeometry(THREE.BoxGeometry, wallT + 0.01, 0.04, this.roomD + wallT * 2 + 0.01),
      this.mat.wallCutRim
    );
    leftWallCap.position.set(-halfW - wallT / 2, wallH - 0.15, 0);
    g.add(leftWallCap);

    // 3. Back-right full wall (Z = -halfD)
    const backWall = new THREE.Mesh(
      scrantonWallGeometry(this.roomW + wallT * 2, wallH, wallT),
      this.mat.wallPlaster
    );
    backWall.position.set(0, wallH / 2 - 0.16, -halfD - wallT / 2);
    backWall.castShadow = true;
    backWall.receiveShadow = true;
    g.add(backWall);

    const backWallCap = new THREE.Mesh(
      sharedGeometry(THREE.BoxGeometry, this.roomW + wallT * 2 + 0.01, 0.04, wallT + 0.01),
      this.mat.wallCutRim
    );
    backWallCap.position.set(0, wallH - 0.15, -halfD - wallT / 2);
    g.add(backWallCap);

    // 4. Low cutaway walls on the front-right (X = +halfW) and front-left (Z = +halfD)
    const frontWall = new THREE.Mesh(
      sharedGeometry(THREE.BoxGeometry, this.roomW + wallT * 2, lowWallH, wallT),
      this.mat.wallCutRim
    );
    frontWall.position.set(0, lowWallH / 2 - 0.16, halfD + wallT / 2);
    frontWall.receiveShadow = true;
    g.add(frontWall);

    const rightWall = new THREE.Mesh(
      sharedGeometry(THREE.BoxGeometry, wallT, lowWallH, this.roomD + wallT * 2),
      this.mat.wallCutRim
    );
    rightWall.position.set(halfW + wallT / 2, lowWallH / 2 - 0.16, 0);
    rightWall.receiveShadow = true;
    g.add(rightWall);

    // Baseboards along the two full walls
    const baseLeft = new THREE.Mesh(
      sharedGeometry(THREE.BoxGeometry, 0.03, 0.12, this.roomD),
      this.mat.baseboard
    );
    baseLeft.position.set(-halfW + 0.015, 0.06, 0);
    g.add(baseLeft);

    const baseBack = new THREE.Mesh(
      sharedGeometry(THREE.BoxGeometry, this.roomW, 0.12, 0.03),
      this.mat.baseboard
    );
    baseBack.position.set(0, 0.06, -halfD + 0.015);
    g.add(baseBack);

    // 5. Daylight Windows with Wooden Venetian Blinds (Conference Room + Creed QA Corner)

    this._buildScrantonWarmDetails(g, halfW, halfD);

    buildNewYorkHQ(this, g, (resource) => sharedResources.add(resource));

    // 6-9. v34 blueprint rebuild: elevator lobby, Michael's office and conference room on the
    // top wall, reception, Jim & Dwight and Phyllis & Stanley clumps, bottom-left accounting,
    // Meredith & Creed, kitchen, restrooms, break room and annex.
    buildBlueprintScranton(this, g, halfW, halfD);
  }

  _addVenetianWindow(parent, x, y, z, rotY, w, h) {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;

    // Bright daylight pane
    const pane = new THREE.Mesh(sharedGeometry(THREE.PlaneGeometry, w, h), this.mat.windowSky);
    pane.position.z = 0.015;
    wg.add(pane);

    // Aluminum outer frame
    const frameT = 0.06;
    const topBar = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, w + frameT * 2, frameT, 0.07), this.mat.aluminum);
    topBar.position.set(0, h / 2 + frameT / 2, 0.03);
    wg.add(topBar);

    const botBar = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, w + frameT * 2, frameT * 1.2, 0.10), this.mat.aluminum);
    botBar.position.set(0, -h / 2 - frameT / 2, 0.04);
    wg.add(botBar);

    for (const sx of [-w / 2 - frameT / 2, 0, w / 2 + frameT / 2]) {
      const post = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, frameT, h + frameT, 0.07), this.mat.aluminum);
      post.position.set(sx, 0, 0.03);
      wg.add(post);
    }

    // Warm wooden Venetian blind slats (partially lowered)
    const slatCount = 12;
    const blindH = h * 0.62;
    for (let i = 0; i < slatCount; i++) {
      const sy = h / 2 - 0.06 - (i / slatCount) * blindH;
      const slat = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, w - 0.08, 0.014, 0.042), this.mat.woodBlind);
      slat.position.set(0, sy, 0.055);
      slat.rotation.x = 0.35;
      wg.add(slat);
    }

    parent.add(wg);
  }

  _addGlassPartition(parent, x1, z1, x2, z2, height = 2.65, doorwayGap = null) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const totalLen = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    const pg = new THREE.Group();
    pg.position.set(x1, 0, z1);
    pg.rotation.y = angle;

    // Top aluminum header rail spans full length
    const topRail = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.055, 0.06, totalLen), this.mat.aluminum);
    topRail.position.set(0, height, totalLen / 2);
    pg.add(topRail);

    const segments = doorwayGap
      ? [
          [0, doorwayGap[0]],
          [doorwayGap[1], totalLen],
        ]
      : [[0, totalLen]];

    for (const [s0, s1] of segments) {
      const segLen = s1 - s0;
      if (segLen < 0.08) continue;
      const mid = (s0 + s1) / 2;

      // Bottom aluminum track
      const botRail = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.055, 0.055, segLen), this.mat.aluminum);
      botRail.position.set(0, 0.0275, mid);
      pg.add(botRail);

      // Mid chair-rail transom bar
      const midRail = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.04, 0.032, segLen), this.mat.aluminum);
      midRail.position.set(0, 0.96, mid);
      pg.add(midRail);

      // Glass sheet
      const glass = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.016, height - 0.08, segLen - 0.04), this.mat.glassPartition);
      glass.position.set(0, height / 2, mid);
      pg.add(glass);

      // End & intermediate mullions
      const panels = Math.max(1, Math.round(segLen / 1.25));
      for (let i = 0; i <= panels; i++) {
        const mz = s0 + (i / panels) * segLen;
        const post = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.05, height, 0.05), this.mat.aluminum);
        post.position.set(0, height / 2, mz);
        pg.add(post);
      }
    }

    parent.add(pg);
  }

  _createRollingChair(isExecutive = false) {
    const cg = new THREE.Group();
    const fabricMat = isExecutive ? this.mat.charcoalPlastic : this.mat.chairBlue;

    // 5-star caster base
    const stem = new THREE.Mesh(sharedGeometry(THREE.CylinderGeometry, 0.03, 0.035, 0.36, 10), this.mat.charcoalPlastic);
    stem.position.y = 0.22;
    cg.add(stem);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leg = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.032, 0.028, 0.26), this.mat.charcoalPlastic);
      leg.position.set(Math.sin(a) * 0.13, 0.055, Math.cos(a) * 0.13);
      leg.rotation.y = a;
      cg.add(leg);
    }

    // Seat cushion
    const seat = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.46, 0.075, 0.44), fabricMat);
    seat.position.y = 0.43;
    seat.castShadow = true;
    seat.receiveShadow = true;
    cg.add(seat);

    // Backrest
    const backH = isExecutive ? 0.62 : 0.46;
    const back = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.44, backH, 0.07), fabricMat);
    back.position.set(0, 0.46 + backH / 2, -0.20);
    back.rotation.x = -0.10;
    back.castShadow = true;
    cg.add(back);

    // Armrests
    for (const sx of [-0.24, 0.24]) {
      const arm = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.04, 0.035, 0.30), this.mat.charcoalPlastic);
      arm.position.set(sx, 0.60, -0.02);
      cg.add(arm);
      const armPost = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.03, 0.16, 0.03), this.mat.charcoalPlastic);
      armPost.position.set(sx, 0.51, -0.02);
      cg.add(armPost);
    }

    return cg;
  }

  _createPottedPlant(scale = 1.0) {
    const pg = new THREE.Group();
    pg.scale.setScalar(scale);

    const pot = new THREE.Mesh(sharedGeometry(THREE.CylinderGeometry, 0.22, 0.16, 0.38, 16), this.mat.plantPot);
    pot.position.y = 0.19;
    pot.castShadow = true;
    pot.receiveShadow = true;
    pg.add(pot);

    const trunk = new THREE.Mesh(sharedGeometry(THREE.CylinderGeometry, 0.032, 0.045, 0.65, 8), this.mat.trunkWood);
    trunk.position.y = 0.62;
    trunk.castShadow = true;
    pg.add(trunk);

    const clusterOffsets = [
      [0, 1.08, 0, 0.32],
      [-0.18, 0.96, 0.14, 0.24],
      [0.20, 0.98, -0.10, 0.25],
      [0.10, 1.24, 0.12, 0.22],
      [-0.14, 1.18, -0.16, 0.22],
      [0.02, 0.86, 0.20, 0.20],
    ];
    clusterOffsets.forEach(([x, y, z, r], idx) => {
      const leaf = new THREE.Mesh(
        sharedGeometry(THREE.DodecahedronGeometry, r, 1),
        idx % 2 === 0 ? this.mat.leafGreen : this.mat.leafLight
      );
      leaf.position.set(x, y, z);
      leaf.castShadow = true;
      pg.add(leaf);
    });

    return pg;
  }

  _createMonitorAndPeripherals(isLgtm = false) {
    const mg = new THREE.Group();

    // Stand base + neck
    const base = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.22, 0.018, 0.16), this.mat.charcoalPlastic);
    base.position.y = 0.009;
    mg.add(base);

    const neck = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.045, 0.16, 0.035), this.mat.charcoalPlastic);
    neck.position.set(0, 0.09, -0.02);
    mg.add(neck);

    // Bezel
    const bezel = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.56, 0.34, 0.032), this.mat.charcoalPlastic);
    bezel.position.set(0, 0.30, 0);
    bezel.castShadow = true;
    mg.add(bezel);

    // Screen
    const screen = new THREE.Mesh(
      sharedGeometry(THREE.PlaneGeometry, 0.51, 0.29),
      isLgtm ? this.mat.lgtmScreen : this.mat.monitorScreen
    );
    screen.position.set(0, 0.30, 0.018);
    mg.add(screen);

    // Keyboard & mouse in front
    const kb = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.38, 0.014, 0.13), this.mat.charcoalPlastic);
    kb.position.set(0, 0.007, 0.22);
    mg.add(kb);

    const mouse = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.055, 0.016, 0.085), this.mat.charcoalPlastic);
    mouse.position.set(0.26, 0.008, 0.22);
    mg.add(mouse);

    return mg;
  }

  _createDeskPhone() {
    const pg = new THREE.Group();
    const body = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.16, 0.05, 0.17), this.mat.charcoalPlastic);
    body.position.y = 0.025;
    pg.add(body);
    const handset = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.045, 0.035, 0.18), this.mat.charcoalPlastic);
    handset.position.set(-0.05, 0.06, 0);
    pg.add(handset);
    return pg;
  }

  _createPaperStack(h = 0.055) {
    const st = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.22, h, 0.28), this.mat.paperWhite);
    st.position.y = h / 2;
    st.castShadow = true;
    return st;
  }

  _addPartitionBlinds(parent, x1, z1, x2, z2, height = 2.65) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const bg = new THREE.Group();
    bg.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    bg.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
    parent.add(bg);
    if (!this._blindMaterial) {
      this._blindMaterial = new THREE.MeshStandardMaterial({ color: 0xd8cbb4, roughness: 0.72 });
      sharedResources.add(this._blindMaterial);
    }
    const panels = Math.max(1, Math.round(len / 1.25));
    for (let p = 0; p < panels; p++) {
      const pw = len / panels;
      const x = -len / 2 + (p + 0.5) * pw;
      const head = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, pw - 0.08, 0.065, 0.10), this.mat.aluminum);
      head.position.set(x, height - 0.07, 0.045);
      bg.add(head);
      const count = 6;
      for (let i = 0; i < count; i++) {
        const slat = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, pw - 0.12, 0.018, 0.075), this._blindMaterial);
        slat.position.set(x, height - 0.14 - i * 0.085, 0.055);
        slat.rotation.x = 0.48;
        slat.castShadow = true;
        bg.add(slat);
      }
      const bottom = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, pw - 0.10, 0.035, 0.085), this.mat.aluminum);
      bottom.position.set(x, height - 0.14 - count * 0.085, 0.055);
      bg.add(bottom);
      for (const side of [-0.30, 0.30]) {
        const cord = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.009, 0.55, 0.009), this._blindMaterial);
        cord.position.set(x + side * pw, height - 0.38, 0.09);
        bg.add(cord);
      }
    }
  }

  _buildConferenceRoom(parent, halfW, halfD) {
    const xEnd = -halfW + 5.35;
    const zEnd = -halfD + 4.05;

    this._addGlassPartition(parent, -halfW + 3.45, zEnd, xEnd, zEnd, 2.65, [0.45, 1.45]);
    this._addGlassPartition(parent, xEnd, -halfD, xEnd, zEnd, 2.65, null);
    this._addPartitionBlinds(parent, xEnd, -halfD, xEnd, zEnd);
    this._addPartitionBlinds(parent, -halfW + 3.45, zEnd, -halfW + 3.90, zEnd);
    this._addPartitionBlinds(parent, -halfW + 4.90, zEnd, xEnd, zEnd);

    const add = (geo, mat, x, y, z, parentObj = parent) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(x, y, z);
      o.castShadow = true;
      o.receiveShadow = true;
      parentObj.add(o);
      return o;
    };
    const box = (w, h, d, mat, x, y, z, obj = parent) =>
      add(sharedGeometry(THREE.BoxGeometry, w, h, d), mat, x, y, z, obj);

    const cx = -halfW + 2.40;
    const cz = -halfD + 2.02;
    const tableH = 0.74;
    const shape = new THREE.Shape();
    const halfStraight = 1.02;
    const radius = 0.62;
    shape.moveTo(-halfStraight, -radius);
    shape.lineTo(halfStraight, -radius);
    shape.absarc(halfStraight, 0, radius, -Math.PI / 2, Math.PI / 2, false);
    shape.lineTo(-halfStraight, radius);
    shape.absarc(-halfStraight, 0, radius, Math.PI / 2, Math.PI * 1.5, false);
    const tableGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.065, bevelEnabled: true, bevelSegments: 2,
      steps: 1, bevelSize: 0.025, bevelThickness: 0.018, curveSegments: 20,
    });
    const uv = tableGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3.3 + 0.5, uv.getY(i) / 1.3 + 0.5);
    const top = add(tableGeo, this.mat.honeyOak, cx, tableH - 0.035, cz);
    top.rotation.x = -Math.PI / 2;

    for (const sx of [-0.95, 0.95]) {
      box(0.16, 0.68, 0.68, this.mat.honeyOakDark, cx + sx, 0.34, cz);
      box(0.48, 0.045, 0.88, this.mat.charcoalPlastic, cx + sx, 0.025, cz);
    }

    const chairs = [];
    for (const sx of [-1.02, 0, 1.02]) {
      chairs.push([cx + sx, cz - 0.91, 0]);
      chairs.push([cx + sx, cz + 0.91, Math.PI]);
    }
    chairs.push([cx - 1.98, cz, Math.PI / 2]);
    chairs.push([cx + 1.98, cz, -Math.PI / 2]);
    chairs.forEach(([x, z, ry], i) => {
      const ch = this._createRollingChair(false);
      ch.position.set(x, 0, z);
      ch.rotation.y = ry + (i % 3 - 1) * 0.07;
      parent.add(ch);
    });

    for (const sx of [-1.02, 0, 1.02]) {
      for (const side of [-1, 1]) {
        const pad = box(0.25, 0.012, 0.32, this.mat.paperWhite, cx + sx, tableH + 0.055, cz + side * 0.32);
        pad.rotation.y = sx * 0.08;
        box(0.012, 0.012, 0.16, this.mat.charcoalPlastic, cx + sx + 0.18, tableH + 0.056, cz + side * 0.32);
      }
    }
    add(sharedGeometry(THREE.CylinderGeometry, 0.13, 0.15, 0.055, 20), this.mat.charcoalPlastic, cx, tableH + 0.075, cz);
    for (const [x, z] of [[cx - 0.52, cz - 0.12], [cx + 0.55, cz + 0.16]]) {
      add(sharedGeometry(THREE.CylinderGeometry, 0.043, 0.036, 0.095, 16), this.mat.paperWhite, x, tableH + 0.095, z);
    }

    const easel = new THREE.Group();
    easel.position.set(-halfW + 4.72, 0, -halfD + 1.05);
    easel.rotation.y = 0.62;
    parent.add(easel);
    const leg = (a, b) => {
      const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
      const d = vb.clone().sub(va);
      const o = add(new THREE.CylinderGeometry(0.022, 0.028, d.length(), 10), this.mat.honeyOakDark, 0, 0, 0, easel);
      o.position.copy(va).add(vb).multiplyScalar(0.5);
      o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    };
    leg([-0.43, 0, 0.18], [-0.20, 2.12, -0.05]);
    leg([0.43, 0, 0.18], [0.20, 2.12, -0.05]);
    leg([0, 0, -0.52], [0, 2.02, -0.05]);
    if (!this._chartMaterial) {
      this._chartMaterial = new THREE.MeshBasicMaterial({ map: createChartTexture() });
      sharedResources.add(this._chartMaterial);
    }
    const board = new THREE.Group();
    board.position.set(0, 1.43, 0.10);
    board.rotation.x = -0.10;
    easel.add(board);
    box(1.12, 0.88, 0.055, this.mat.aluminum, 0, 0, 0, board);
    add(sharedGeometry(THREE.PlaneGeometry, 1.05, 0.81), this._chartMaterial, 0, 0, 0.031, board);
    box(1.12, 0.035, 0.15, this.mat.aluminum, 0, -0.46, 0.05, board);

    box(1.65, 0.62, 0.36, this.mat.honeyOakDark, -halfW + 3.25, 0.31, -halfD + 0.23);
    box(1.70, 0.035, 0.40, this.mat.honeyOak, -halfW + 3.25, 0.64, -halfD + 0.23);

    const p1 = this._createPottedPlant(0.88);
    p1.position.set(-halfW + 0.43, 0, -halfD + 0.43);
    parent.add(p1);
    const p2 = this._createPottedPlant(1.0);
    p2.position.set(xEnd + 0.55, 0, -halfD + 0.85);
    parent.add(p2);
  }

  _buildScrantonWarmDetails(g, halfW, halfD) {
    // Soft bands of sunlight filtered through the window blinds.
    const patches = [
      [-halfW + 2.0, halfD - 3.0, 2.8, 3.6, 0.35],
      [1.0, 1.9, 3.6, 4.2, -0.55],
      [halfW - 3.0, -halfD + 3.5, 3.0, 3.4, -0.35],
      [-halfW + 1.8, -halfD + 6.0, 2.2, 2.8, 0.2],
      [2.8, halfD - 2.2, 3.2, 3.0, -0.55],
    ];
    for (const [x, z, w, d, rot] of patches) {
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(w, d), this.mat.filteredSun);
      patch.rotation.order = "YXZ";
      patch.rotation.x = -Math.PI / 2;
      patch.rotation.y = rot;
      patch.position.set(x, 0.004, z);
      patch.renderOrder = 1;
      g.add(patch);
    }

    // Small warm wall sconces on the Scranton perimeter.
    const sconces = [
      [-halfW + 0.06, -halfD + 1.0, true],
      [-halfW + 0.06, halfD - 3.2, true],
      [-halfW + 0.06, halfD - 0.8, true],
      [-halfW + 6.4, -halfD + 0.06, false],
      [halfW - 0.8, -halfD + 0.06, false],
    ];
    for (const [x, z, left] of sconces) {
      const base = new THREE.Mesh(
        sharedGeometry(THREE.BoxGeometry, left ? 0.06 : 0.46, 0.10, left ? 0.46 : 0.06),
        this.mat.charcoalPlastic
      );
      base.position.set(x, 2.48, z);
      g.add(base);
      const lamp = new THREE.Mesh(
        sharedGeometry(THREE.BoxGeometry, left ? 0.10 : 0.40, 0.045, left ? 0.40 : 0.10),
        this.mat.sconceGlow
      );
      lamp.position.set(x + (left ? 0.04 : 0), 2.43, z + (left ? 0 : 0.04));
      g.add(lamp);
    }
  }

  _addMichaelBlinds(parent, x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const bg = new THREE.Group();
    bg.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2);
    bg.rotation.y = Math.atan2(-(z2 - z1), x2 - x1);
    parent.add(bg);

    const height = 2.65;
    const panels = Math.max(1, Math.round(len / 1.25));
    // Tilt slats toward the office interior so an outside viewer sees between them.
    const centerX = (x1 + x2) / 2, centerZ = (z1 + z2) / 2;
    const officeX = -this.roomW / 2 + 1.74, officeZ = -this.roomD / 2 + 5.90;
    const normalX = Math.sin(bg.rotation.y), normalZ = Math.cos(bg.rotation.y);
    const inward = Math.sign((officeX - centerX) * normalX + (officeZ - centerZ) * normalZ) || 1;
    const add = (w, h, d, mat, x, y, z) => {
      const mesh = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      bg.add(mesh);
      return mesh;
    };

    for (let p = 0; p < panels; p++) {
      const pw = len / panels;
      const x = -len / 2 + (p + 0.5) * pw;
      // Lower each blind about halfway, leaving the lower glass open to the desk.
      const count = panels === 3 && p === 1 ? 11 : 12;
      const spacing = 0.088;
      const top = height - 0.17;
      add(pw - 0.07, 0.065, 0.11, this.mat.aluminum, x, height - 0.075, 0.055);
      for (let i = 0; i < count; i++) {
        const slat = add(pw - 0.12, 0.018, 0.052, this.mat.michaelBlind, x, top - i * spacing, 0.055);
        slat.rotation.x = inward * 0.30;
      }
      const bottomY = top - count * spacing;
      add(pw - 0.09, 0.045, 0.095, this.mat.michaelBlind, x, bottomY, 0.055);
      const cordH = top - bottomY + 0.06;
      for (const side of [-0.30, 0.30]) {
        for (const face of [-1, 1]) {
          const cord = add(0.008, cordH, 0.008, this.mat.michaelBlind,
            x + side * pw, (top + bottomY) / 2, 0.055 + face * 0.055);
          cord.castShadow = false;
        }
      }
      const pull = add(0.009, 0.24, 0.009, this.mat.michaelBlind,
        x + pw * 0.36, bottomY - 0.12, 0.075);
      pull.castShadow = false;
    }
  }

  _buildMichaelOffice(parent, halfW, halfD) {
    const zStart = -halfD + 4.05;
    const zEnd = -halfD + 7.75;
    const xEnd = -halfW + 3.48;

    // Glass walls enclosing Michael Scott's office (with doorway on front-right)
    this._addGlassPartition(parent, -halfW, zStart, xEnd, zStart, 2.65, null);
    this._addGlassPartition(parent, xEnd, zStart, xEnd, zEnd, 2.65, [1.15, 2.65]);
    this._addGlassPartition(parent, -halfW, zEnd, xEnd, zEnd, 2.65, null);

    this._addMichaelBlinds(parent, xEnd, zStart, xEnd, zStart + 1.15);
    this._addMichaelBlinds(parent, xEnd, zStart + 2.65, xEnd, zEnd);
    this._addMichaelBlinds(parent, -halfW, zEnd, xEnd, zEnd);
    this._addMichaelBlinds(parent, -halfW, zStart, xEnd, zStart);

    // MICHAEL SCOTT / REGIONAL MANAGER plaque on back-left wall
    const plaqueFrame = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.05, 0.62, 1.56), this.mat.charcoalPlastic);
    plaqueFrame.position.set(-halfW + 0.03, 2.18, zStart + 1.85);
    parent.add(plaqueFrame);

    const plaqueFace = new THREE.Mesh(sharedGeometry(THREE.PlaneGeometry, 1.48, 0.54), this.mat.michaelPlaque);
    plaqueFace.position.set(-halfW + 0.06, 2.18, zStart + 1.85);
    plaqueFace.rotation.y = Math.PI / 2;
    parent.add(plaqueFace);

    // Framed certificate beside plaque
    const cert = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.04, 0.52, 0.40), this.mat.charcoalPlastic);
    cert.position.set(-halfW + 0.03, 2.14, zStart + 0.62);
    parent.add(cert);
    const certPaper = new THREE.Mesh(sharedGeometry(THREE.PlaneGeometry, 0.32, 0.44), this.mat.paperWhite);
    certPaper.position.set(-halfW + 0.055, 2.14, zStart + 0.62);
    certPaper.rotation.y = Math.PI / 2;
    parent.add(certPaper);

    // Credenza behind Michael's desk
    const credenza = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.50, 0.72, 2.15), this.mat.cherryWoodDark);
    credenza.position.set(-halfW + 0.30, 0.36, zStart + 1.85);
    credenza.castShadow = true;
    credenza.receiveShadow = true;
    parent.add(credenza);

    // Michael's dark cherry executive desk (positioned cleanly in front of Michael's seated GLB)
    const deskX = -halfW + 2.28;
    const deskZ = zStart + 1.72;
    const deskH = 0.74;

    const deskTopGeo = new THREE.BoxGeometry(0.90, 0.055, 1.80);
    // Run the cherry grain along the long dimension of the executive desktop.
    const deskUV = deskTopGeo.attributes.uv;
    for (let i = 8; i < 24; i++) deskUV.setXY(i, deskUV.getY(i), deskUV.getX(i));
    const deskTop = new THREE.Mesh(deskTopGeo, this.mat.cherryWood);
    deskTop.position.set(deskX, deskH, deskZ);
    deskTop.castShadow = true;
    deskTop.receiveShadow = true;
    parent.add(deskTop);

    // Modesty panel & dual drawer pedestals
    const modesty = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.04, 0.66, 1.66), this.mat.cherryWoodDark);
    modesty.position.set(deskX + 0.36, 0.35, deskZ);
    parent.add(modesty);

    for (const sz of [-0.62, 0.62]) {
      const ped = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.76, 0.70, 0.44), this.mat.cherryWoodDark);
      ped.position.set(deskX, 0.35, deskZ + sz);
      ped.castShadow = true;
      parent.add(ped);
    }

    // Raised cherry edge, recessed drawer fronts, and brass pulls.
    const deskDetail = (w, h, d, mat, x, y, z) => {
      const mesh = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, w, h, d), mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    deskDetail(0.86, 0.045, 1.74, this.mat.cherryWoodDark, deskX, deskH - 0.047, deskZ);
    deskDetail(0.88, 0.055, 1.76, this.mat.cherryWoodDark, deskX, 0.035, deskZ);
    for (const sz of [-0.62, 0, 0.62]) {
      if (sz === 0) {
        deskDetail(0.018, 0.43, 0.68, this.mat.cherryWood, deskX + 0.388, 0.37, deskZ);
      } else {
        for (let row = 0; row < 3; row++) {
          const y = 0.15 + row * 0.205;
          deskDetail(0.018, 0.18, 0.39, this.mat.cherryWood, deskX + 0.388, y, deskZ + sz);
          deskDetail(0.035, 0.018, 0.13, this.mat.amberGlow, deskX + 0.414, y, deskZ + sz);
        }
        const side = Math.sign(sz);
        deskDetail(0.64, 0.52, 0.018, this.mat.cherryWood, deskX, 0.36, deskZ + sz + side * 0.226);
      }
    }

    // Desk accessories (keeping center line clear so Michael's face & mug are 100% visible)
    const papers = this._createPaperStack(0.04);
    papers.position.set(deskX + 0.05, deskH + 0.028, deskZ + 0.48);
    papers.rotation.y = 0.12;
    parent.add(papers);

    const phone = this._createDeskPhone();
    phone.position.set(deskX - 0.10, deskH + 0.028, deskZ - 0.60);
    phone.rotation.y = Math.PI / 2;
    parent.add(phone);

    // World's Best Boss mug
    if (!this._michaelMugMaterial) {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 256;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#faf8f3";
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = "#292622";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 43px sans-serif";
      for (const cx of [128, 384]) {
        ctx.fillText("World's", cx, 72);
        ctx.fillText("Best", cx, 124);
        ctx.fillText("Boss", cx, 176);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      this._michaelMugMaterial = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32 });
      sharedResources.add(this._michaelMugMaterial);
    }
    const mugGroup = new THREE.Group();
    mugGroup.position.set(deskX + 0.14, deskH + 0.028, deskZ - 0.28);
    mugGroup.rotation.y = -Math.PI / 4;
    mugGroup.scale.setScalar(1.3);
    parent.add(mugGroup);
    const mug = new THREE.Mesh(sharedGeometry(THREE.CylinderGeometry, 0.052, 0.047, 0.125, 32), this._michaelMugMaterial);
    mug.position.y = 0.0625;
    mug.castShadow = true;
    mugGroup.add(mug);
    const coffee = new THREE.Mesh(sharedGeometry(THREE.CircleGeometry, 0.044, 24), this.mat.cherryWoodDark);
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = 0.126;
    mugGroup.add(coffee);
    const handle = new THREE.Mesh(sharedGeometry(THREE.TorusGeometry, 0.032, 0.010, 8, 20), this.mat.paperWhite);
    handle.position.set(0, 0.064, -0.060);
    handle.rotation.y = Math.PI / 2;
    mugGroup.add(handle);

    // Small grey filing cabinet in corner
    const smallCab = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.50, 0.74, 0.46), this.mat.metalCabinet);
    smallCab.position.set(-halfW + 0.36, 0.37, zStart + 0.36);
    smallCab.castShadow = true;
    parent.add(smallCab);
  }

  _buildReceptionCorner(parent, halfW, halfD) {
    // Wooden coat rack near back-left foreground
    const rackX = -halfW + 0.55;
    const rackZ = halfD - 2.35;
    const rackPole = new THREE.Mesh(sharedGeometry(THREE.CylinderGeometry, 0.03, 0.035, 1.72, 10), this.mat.trunkWood);
    rackPole.position.set(rackX, 0.86, rackZ);
    rackPole.castShadow = true;
    parent.add(rackPole);
    const rackBase = new THREE.Mesh(sharedGeometry(THREE.CylinderGeometry, 0.22, 0.26, 0.05, 12), this.mat.trunkWood);
    rackBase.position.set(rackX, 0.025, rackZ);
    parent.add(rackBase);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const hook = new THREE.Mesh(sharedGeometry(THREE.CylinderGeometry, 0.014, 0.014, 0.22, 6), this.mat.trunkWood);
      hook.position.set(rackX + Math.sin(a) * 0.08, 1.62, rackZ + Math.cos(a) * 0.08);
      hook.rotation.z = Math.sin(a) * 0.65;
      hook.rotation.x = -Math.cos(a) * 0.65;
      parent.add(hook);
    }

    // Water cooler with translucent blue jug
    const wcX = -halfW + 0.55;
    const wcZ = halfD - 3.35;
    const wcBody = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.42, 0.96, 0.42), this.mat.copierWhite);
    wcBody.position.set(wcX, 0.48, wcZ);
    wcBody.castShadow = true;
    parent.add(wcBody);

    const jug = new THREE.Mesh(sharedGeometry(THREE.CylinderGeometry, 0.16, 0.16, 0.44, 18), this.mat.waterJug);
    jug.position.set(wcX, 1.18, wcZ);
    parent.add(jug);

    // Potted ficus plant beside water cooler
    const plant = this._createPottedPlant(0.95);
    plant.position.set(-halfW + 0.62, 0, halfD - 4.18);
    parent.add(plant);

    // Multifunction office copier/printer
    const cpX = -halfW + 0.85;
    const cpZ = halfD - 1.18;
    const cpBase = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.76, 0.82, 0.72), this.mat.copierWhite);
    cpBase.position.set(cpX, 0.41, cpZ);
    cpBase.castShadow = true;
    cpBase.receiveShadow = true;
    parent.add(cpBase);

    const cpTop = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.74, 0.12, 0.68), this.mat.dividerTrim);
    cpTop.position.set(cpX, 0.88, cpZ);
    parent.add(cpTop);

    const cpPanel = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.28, 0.04, 0.16), this.mat.charcoalPlastic);
    cpPanel.position.set(cpX + 0.24, 0.95, cpZ + 0.20);
    cpPanel.rotation.z = -0.25;
    parent.add(cpPanel);

    // Curved honey-oak Reception Desk (Pam's desk!)
    const recGroup = new THREE.Group();
    recGroup.position.set(-halfW + 2.55, 0, halfD - 1.45);
    recGroup.rotation.y = 0.25;

    const rOut = 1.45;
    const rIn = 0.82;
    const aStart = -Math.PI * 0.45;
    const aEnd = Math.PI * 0.35;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, rOut, aStart, aEnd, false);
    shape.absarc(0, 0, rIn, aEnd, aStart, true);
    shape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.98, bevelEnabled: false, curveSegments: 24 });
    bodyGeo.rotateX(Math.PI / 2);
    const recBody = new THREE.Mesh(bodyGeo, this.mat.honeyOakDark);
    recBody.position.y = 0.98;
    recBody.castShadow = true;
    recBody.receiveShadow = true;
    recGroup.add(recBody);

    const topGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, curveSegments: 24 });
    topGeo.rotateX(Math.PI / 2);
    const recTop = new THREE.Mesh(topGeo, this.mat.honeyOak);
    recTop.position.y = 1.04;
    recTop.castShadow = true;
    recGroup.add(recTop);

    // Reception chair behind curved desk
    const recChair = this._createRollingChair(true);
    recChair.position.set(-0.15, 0, -0.10);
    recChair.rotation.y = 0.3;
    recGroup.add(recChair);

    // Colorful candy bowl on reception counter
    const bowl = new THREE.Mesh(sharedGeometry(THREE.CylinderGeometry, 0.14, 0.09, 0.09, 16), this.mat.paperWhite);
    bowl.position.set(0.88, 1.08, -0.68);
    recGroup.add(bowl);
    const candyColors = [0xe53e3e, 0x3182ce, 0xecc94b, 0x38a169, 0xed8936];
    candyColors.forEach((col, i) => {
      const c = new THREE.Mesh(
        sharedGeometry(THREE.SphereGeometry, 0.032, 8, 8),
        sharedMaterial(THREE.MeshStandardMaterial, { color: col, roughness: 0.35 })
      );
      const a = (i / candyColors.length) * Math.PI * 2;
      c.position.set(0.88 + Math.cos(a) * 0.055, 1.13, -0.68 + Math.sin(a) * 0.055);
      recGroup.add(c);
    });

    parent.add(recGroup);
  }

  _buildCreedCorner(parent, halfW, halfD) {
    // Tall grey filing cabinet + binders on top
    const tallCab = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.76, 1.48, 0.56), this.mat.metalCabinet);
    tallCab.position.set(halfW - 3.35, 0.74, -halfD + 0.36);
    tallCab.castShadow = true;
    tallCab.receiveShadow = true;
    parent.add(tallCab);

    // Binders on top of tall cabinet
    const binderColors = [0x2b4c7e, 0x2f6f4e, 0x8b3a3a, 0x3d4852];
    binderColors.forEach((col, i) => {
      const b = new THREE.Mesh(
        sharedGeometry(THREE.BoxGeometry, 0.075, 0.28, 0.24),
        sharedMaterial(THREE.MeshStandardMaterial, { color: col, roughness: 0.6 })
      );
      b.position.set(halfW - 3.55 + i * 0.095, 1.62, -halfD + 0.36);
      parent.add(b);
    });

    // Low grey filing cabinet beside it
    const lowCab = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 1.18, 0.78, 0.54), this.mat.metalCabinet);
    lowCab.position.set(halfW - 1.32, 0.39, -halfD + 0.35);
    lowCab.castShadow = true;
    lowCab.receiveShadow = true;
    parent.add(lowCab);

    // Cork bulletin board with pinned paper notes above the low cabinet
    const boardFrame = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 1.36, 0.88, 0.05), this.mat.honeyOak);
    boardFrame.position.set(halfW - 1.42, 1.82, -halfD + 0.04);
    parent.add(boardFrame);

    const boardCork = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 1.26, 0.78, 0.055), this.mat.cork);
    boardCork.position.set(halfW - 1.42, 1.82, -halfD + 0.045);
    parent.add(boardCork);

    const notes = [
      [-0.42, 0.14, 0.22, 0.26, 0xfaf8f3],
      [-0.12, 0.18, 0.16, 0.16, 0xfef08a],
      [0.16, 0.12, 0.24, 0.28, 0xfaf8f3],
      [0.44, 0.16, 0.15, 0.15, 0xfde68a],
      [-0.26, -0.18, 0.26, 0.22, 0xfaf8f3],
      [0.12, -0.18, 0.20, 0.22, 0xdbf4ff],
    ];
    for (const [nx, ny, nw, nh, col] of notes) {
      const note = new THREE.Mesh(
        sharedGeometry(THREE.PlaneGeometry, nw, nh),
        sharedMaterial(THREE.MeshBasicMaterial, { color: col })
      );
      note.position.set(halfW - 1.42 + nx, 1.82 + ny, -halfD + 0.08);
      parent.add(note);
    }

    // Potted plant in far-right corner
    const qaPlant = this._createPottedPlant(1.08);
    qaPlant.position.set(halfW - 0.56, 0, -halfD + 1.15);
    parent.add(qaPlant);

    // Creed's honey-oak QA desk (positioned right in front of Creed)
    const dx = halfW - 2.38;
    const dz = -halfD + 2.86;
    const deskH = 0.74;

    const top = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 1.88, 0.055, 0.88), this.mat.honeyOak);
    top.position.set(dx, deskH, dz);
    top.castShadow = true;
    top.receiveShadow = true;
    parent.add(top);

    const modesty = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 1.78, 0.66, 0.04), this.mat.honeyOakDark);
    modesty.position.set(dx, 0.35, dz + 0.36);
    parent.add(modesty);

    for (const sx of [-0.66, 0.66]) {
      const ped = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.46, 0.70, 0.78), this.mat.honeyOakDark);
      ped.position.set(dx + sx, 0.35, dz);
      ped.castShadow = true;
      parent.add(ped);
    }

    // Blue-grey chair slightly offset beside desk so Creed stands cleanly
    const qaChair = this._createRollingChair(false);
    qaChair.position.set(dx - 0.82, 0, dz + 0.65);
    qaChair.rotation.y = 2.45;
    parent.add(qaChair);

    // Monitor with subtle green LGTM screen angled toward viewer
    const mon = this._createMonitorAndPeripherals(true);
    mon.position.set(dx - 0.38, deskH + 0.028, dz - 0.06);
    mon.rotation.y = 0.32;
    parent.add(mon);

    // Desk phone
    const phone = this._createDeskPhone();
    phone.position.set(dx + 0.16, deskH + 0.028, dz + 0.05);
    parent.add(phone);

    // Grounded white Quality Assurance desktop tent sign
    const tentGroup = new THREE.Group();
    tentGroup.position.set(dx + 0.56, deskH + 0.028, dz + 0.16);
    tentGroup.rotation.y = 0.28;
    const tentFront = new THREE.Mesh(sharedGeometry(THREE.PlaneGeometry, 0.36, 0.22), this.mat.qaTent);
    tentFront.position.set(0, 0.10, 0.048);
    tentFront.rotation.x = -0.35;
    tentGroup.add(tentFront);
    const tentBack = new THREE.Mesh(sharedGeometry(THREE.PlaneGeometry, 0.36, 0.22), this.mat.paperWhite);
    tentBack.position.set(0, 0.10, -0.048);
    tentBack.rotation.y = Math.PI;
    tentBack.rotation.x = -0.35;
    tentGroup.add(tentBack);
    parent.add(tentGroup);
  }

  /* ============================================================================
   * Dynamically Scaling Honey-Oak Scranton Bullpen Desk Clumps (2x2 Quads)
   * ========================================================================== */

  _createBullpenQuadClump(cx, cz) {
    const cg = new THREE.Group();
    cg.position.set(cx, 0, cz);

    const deskW = 1.48;
    const deskD = 0.84;
    const deskH = 0.74;
    const divH = 0.94;

    // Cross-shaped low grey fabric privacy dividers
    const divLong = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, deskW * 2 + 0.12, divH, 0.065), this.mat.dividerFabric);
    divLong.position.set(0, divH / 2, 0);
    divLong.castShadow = true;
    divLong.receiveShadow = true;
    cg.add(divLong);

    const divLongTrim = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, deskW * 2 + 0.14, 0.035, 0.075), this.mat.dividerTrim);
    divLongTrim.position.set(0, divH + 0.015, 0);
    cg.add(divLongTrim);

    const divCross = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.065, divH, deskD * 2 + 0.12), this.mat.dividerFabric);
    divCross.position.set(0, divH / 2, 0);
    divCross.castShadow = true;
    divCross.receiveShadow = true;
    cg.add(divCross);

    const divCrossTrim = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.075, 0.035, deskD * 2 + 0.14), this.mat.dividerTrim);
    divCrossTrim.position.set(0, divH + 0.015, 0);
    cg.add(divCrossTrim);

    // 4 honey-oak desks in the quad (2 on +Z side, 2 on -Z side)
    const bays = [
      { sx: -1, sz: 1, faceZ: 1 },  // front-left bay
      { sx: 1, sz: 1, faceZ: 1 },   // front-right bay
      { sx: -1, sz: -1, faceZ: -1 }, // back-left bay
      { sx: 1, sz: -1, faceZ: -1 },  // back-right bay
    ];

    const slots = [];
    for (const bay of bays) {
      const bx = bay.sx * (deskW / 2 + 0.045);
      const bz = bay.sz * (deskD / 2 + 0.045);

      const top = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, deskW, 0.05, deskD), this.mat.honeyOak);
      top.position.set(bx, deskH, bz);
      top.castShadow = true;
      top.receiveShadow = true;
      cg.add(top);

      // Drawer pedestal on outer edge
      const ped = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.42, 0.70, deskD - 0.08), this.mat.honeyOakDark);
      ped.position.set(bx + bay.sx * (deskW / 2 - 0.24), 0.35, bz);
      ped.castShadow = true;
      cg.add(ped);

      // Leg panel on inner edge
      const leg = new THREE.Mesh(sharedGeometry(THREE.BoxGeometry, 0.05, 0.70, deskD - 0.10), this.mat.honeyOakDark);
      leg.position.set(bx - bay.sx * (deskW / 2 - 0.06), 0.35, bz);
      cg.add(leg);

      // Desktop monitor, keyboard & phone
      const mon = this._createMonitorAndPeripherals(false);
      mon.position.set(bx - bay.sx * 0.12, deskH + 0.025, bz - bay.faceZ * 0.14);
      mon.rotation.y = bay.faceZ > 0 ? 0 : Math.PI;
      cg.add(mon);

      const phone = this._createDeskPhone();
      phone.position.set(bx + bay.sx * 0.44, deskH + 0.025, bz - bay.faceZ * 0.18);
      cg.add(phone);

      const papers = this._createPaperStack(0.05);
      papers.position.set(bx + bay.sx * 0.46, deskH + 0.025, bz + bay.faceZ * 0.18);
      cg.add(papers);

      // Blue-grey rolling chair tucked cleanly beside the standing bay
      const ch = this._createRollingChair(false);
      ch.position.set(bx - bay.sx * 0.28, 0, bz + bay.faceZ * 0.68);
      ch.rotation.y = bay.faceZ > 0 ? Math.PI + bay.sx * 0.25 : bay.sx * 0.25;
      cg.add(ch);

      // Standing Dwight slot: clear carpet space right beside the desk, never overlapping chair or desk!
      const standX = cx + bx + bay.sx * 0.42;
      const standZ = cz + bz + bay.faceZ * 0.88;
      // Face smoothly toward camera (+X, +Z) so every Dwight's face is crisp and visible
      const standYaw = Math.atan2(12 - standX, 12 - standZ);
      slots.push({
        pos: new THREE.Vector3(standX, 0, standZ),
        yaw: standYaw,
      });
    }

    return { group: cg, slots };
  }

  _rebuildBullpenClumps(clumpCount, cols, rows) {
    clearGroup(this.bullpenGroup);

    this.bullpenSlots = [];
    this._salesClump = null;

    // v34: the blueprint furniture (Jim & Dwight, Phyllis & Stanley, Meredith & Creed clumps)
    // is built by buildBlueprintScranton. Active builder Dwights stand in clear aisle spots
    // around the Jim & Dwight clump, never in Jim's, Dwight's or the empty sales seat.
    const ox = -this.roomW / 2 + 6.9;
    const oz = -this.roomD / 2 + 6.3;
    this._salesClump = { cx: ox - 1.55, cz: oz - 1.5, group: this.bullpenGroup };
    const base = [
      [-3.05, 0.95],
      [-0.35, 2.35],
      [1.55, 1.55],
      [3.25, -3.35],
    ];
    const faceCam = (x, z) => Math.atan2(12 - x, 12 - z);
    for (const [x, z] of base) {
      this.bullpenSlots.push({ pos: new THREE.Vector3(ox + x, 0, oz + z), yaw: faceCam(ox + x, oz + z) });
    }
    // Extra builders (tier > 0): standing rows in the space the room gains on the right.
    const extra = Math.max(0, clumpCount - 1) * 4;
    const rightEdge = this.roomW / 2;
    for (let i = 0; i < extra; i++) {
      const col = Math.floor(i / 6);
      const row = i % 6;
      const x = ox + 7.35 + col * 1.3;
      const z = oz - 4.6 + row * 1.75;
      if (x > rightEdge - 0.6) continue;
      this.bullpenSlots.push({ pos: new THREE.Vector3(x, 0, z), yaw: faceCam(x, z) });
    }
  }

  /* ============================================================================
   * 3D GLB Character Loader (100% Untouched Models & Face-Preserving Shading)
   * ========================================================================== */

  _loadGLBCached(url) {
    if (!this.modelCache.has(url)) {
      const loadWithRetry = async () => {
        await this.initialRender;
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
              // Gentle envMapIntensity so native PBR skin & hair stay natural in bright daylight
              if ("envMapIntensity" in m) m.envMapIntensity = 0.52;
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
      p.catch(() => {
        if (this.modelCache.get(url) === p) this.modelCache.delete(url);
      });
    }
    return this.modelCache.get(url);
  }

  _updateGlbsReadyFlag() {
    if (typeof window !== "undefined") {
      window.__GLBS_READY = this._pendingModels === 0 && this._loadedModelCount >= 3;
    }
  }

  _mount3DCharacter({
    modelUrl,
    targetHeight = 1.72,
    yaw = 0,
    contactRadius = 0.50,
    hitboxRadius = 0.45,
    mountY = 0,
  }) {
    const group = new THREE.Group();

    const shadow = new THREE.Mesh(
      sharedGeometry(THREE.PlaneGeometry, contactRadius * 2.2, contactRadius * 2.2),
      sharedMaterial(THREE.MeshBasicMaterial, {
        map: this._contactShadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = mountY + 0.006;
    group.add(shadow);

    const hitbox = new THREE.Mesh(
      sharedGeometry(THREE.CylinderGeometry, hitboxRadius, hitboxRadius, targetHeight, 16),
      sharedMaterial(THREE.MeshBasicMaterial, { visible: false })
    );
    hitbox.position.y = mountY + targetHeight * 0.5;
    group.add(hitbox);

    const modelSlot = new THREE.Group();
    modelSlot.position.y = mountY;
    modelSlot.rotation.y = yaw;
    group.add(modelSlot);

    const rig = { group, modelSlot, hitbox, topY: mountY + targetHeight };
    this._pendingModels += 1;
    this._updateGlbsReadyFlag();

    this._loadGLBCached(modelUrl)
      .then(async (templateScene) => {
        if (!group.parent) return;

        const clone = templateScene.clone(true);
        if (modelUrl && modelUrl.includes("creed-bratton.glb")) {
          await this._applyCreedSeatedDelta(clone);
        }
        let bounds = (modelUrl && modelUrl.includes("creed-bratton.glb")) ? null : this._modelBounds.get(templateScene);
        if (!bounds) {
          const box = new THREE.Box3().setFromObject((modelUrl && modelUrl.includes("creed-bratton.glb")) ? clone : templateScene);
          bounds = { box, size: box.getSize(new THREE.Vector3()), center: box.getCenter(new THREE.Vector3()) };
          if (!(modelUrl && modelUrl.includes("creed-bratton.glb"))) this._modelBounds.set(templateScene, bounds);
        }
        const { box, size, center } = bounds;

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
              obj.userData.charName = pickMeta.charName;
              this.pickables.push(obj);
            }
          }
        });

        // v39: keep the single red pen baked into Creed's hand. Do not repaint it away.
        if (modelUrl && modelUrl.includes("creed-bratton")) {
          this._creedHandPenCleaned = { cleaned: false, cleanedVerts: 0, cleanedTexels: 0 };
        }
        clone.userData.sharedModel = true;
        modelSlot.add(clone);
        let faceLocal = this._faceCache?.get(templateScene);
        if (!faceLocal) {
          const head = new THREE.Box3();
          const v = new THREE.Vector3();
          templateScene.updateMatrixWorld(true);
          templateScene.traverse((obj) => {
            if (!obj.isMesh || !obj.geometry?.attributes.position) return;
            const attr = obj.geometry.attributes.position;
            for (let i = 0; i < attr.count; i++) {
              v.fromBufferAttribute(attr, i).applyMatrix4(obj.matrixWorld);
              const y = (v.y - box.min.y) / size.y;
              if (y >= 0.90 && y <= 0.97) head.expandByPoint(v);
            }
          });
          if (!head.isEmpty()) {
            faceLocal = head.getCenter(new THREE.Vector3());
            faceLocal.sub(new THREE.Vector3(center.x, box.min.y, center.z)).multiplyScalar(scale);
            faceLocal.y = targetHeight * 0.915;
            if (!this._faceCache) this._faceCache = new WeakMap();
            this._faceCache.set(templateScene, faceLocal);
          }
        }
        rig.faceLocal = faceLocal || null;
        this._loadedModelCount += 1;
        if (this._focusedCharacter && this._rigFor(this._focusedCharacter) === rig && !this._userInteracted) {
          this.focusCharacterFace(this._focusedCharacter);
        }
      })
      .catch((err) => {
        console.error("[Studio3D] Failed to load GLB:", modelUrl, err);
      })
      .finally(() => {
        this._pendingModels = Math.max(0, this._pendingModels - 1);
        this._updateGlbsReadyFlag();
      });

    return rig;
  }

  /* ============================================================================
   * Core Cast (David Wallace, Michael Scott, Creed Bratton)
   * ========================================================================== */



  async _applyCreedSeatedDelta(clone) {
    // Pose the original Creed mesh into the seated variant without shipping a second GLB.
    // The delta is applied to both the body and the separate face mesh, so the head stays attached.
    if (!this._creedSeatedDelta) {
      const res = await fetch("./assets/models/creed-seated-delta.bin.gz?v=39");
      if (!res.ok) throw new Error("creed seated delta " + res.status);
      const buf = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      const view = new DataView(buf);
      const hlen = view.getUint32(0, true);
      const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hlen)));
      this._creedSeatedDelta = { header, buf, base: 4 + hlen };
    }
    const { header, buf, base } = this._creedSeatedDelta;
    const scale = header.scale || 10000;
    clone.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
      const spec = header.meshes.find((m) => m.name === obj.name);
      if (!spec) return;
      const geom = obj.geometry.clone();
      obj.geometry = geom;
      const pos = geom.attributes.position;
      const nrm = geom.attributes.normal;
      if (pos.count !== spec.count) {
        console.warn("[Studio3D] Creed seated delta count mismatch", obj.name, pos.count, spec.count);
        return;
      }
      const dpos = new Int16Array(buf, base + spec.posOffset, spec.count * 3);
      const dnrm = new Int16Array(buf, base + spec.nrmOffset, spec.count * 3);
      for (let i = 0; i < spec.count; i++) {
        pos.setXYZ(i, pos.getX(i) + dpos[i * 3] / scale, pos.getY(i) + dpos[i * 3 + 1] / scale, pos.getZ(i) + dpos[i * 3 + 2] / scale);
        if (nrm) nrm.setXYZ(i, nrm.getX(i) + dnrm[i * 3] / scale, nrm.getY(i) + dnrm[i * 3 + 1] / scale, nrm.getZ(i) + dnrm[i * 3 + 2] / scale);
      }
      pos.needsUpdate = true;
      if (nrm) nrm.needsUpdate = true;
      geom.computeBoundingBox();
      geom.computeBoundingSphere();
    });
  }

  _cleanCreedBakedHandPen(modelRoot) {
    let cleanedVerts = 0;
    let cleanedTexels = 0;
    modelRoot.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry?.attributes?.position) return;
      const gname = (obj.name || "").toLowerCase();
      if (gname.includes("head")) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const tex = mat && mat.map;
      const img = tex && tex.image;
      const uvAttr = obj.geometry.attributes.uv;
      const posAttr = obj.geometry.attributes.position;
      if (!img || !uvAttr || !posAttr || !img.width || !img.height) return;

      // Clone geometry & material texture at runtime so cached template/disk GLB stays untouched
      const geom = obj.geometry.clone();
      obj.geometry = geom;
      const pos = geom.attributes.position;
      const uv = geom.attributes.uv;

      const w = img.width;
      const h = img.height;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      const idata = ctx.getImageData(0, 0, w, h);
      const px = idata.data;

      // Identify red-pen vertices in Creed's right-hand/chest area (z > 0.11, y in [1.22..1.54])
      const flipY = tex.flipY !== false;
      const penIdx = [];
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        if (vz < 0.11 || vy < 1.22 || vy > 1.55 || vx < -0.10 || vx > 0.29) continue;
        const u = Math.max(0, Math.min(1, uv.getX(i)));
        const v = Math.max(0, Math.min(1, uv.getY(i)));
        const ix = Math.min(w - 1, Math.floor(u * (w - 1)));
        const iy = Math.min(h - 1, Math.floor((flipY ? (1 - v) : v) * (h - 1)));
        const off = (iy * w + ix) * 4;
        const r = px[off], g = px[off + 1], b = px[off + 2];
        if (r > 125 && (r - g) > 38 && (r - b) > 38) {
          penIdx.push({ i, ix, iy });
        }
      }

      // Repaint crimson-red pen texels (with 4px halo) to Creed's natural warm skin tone
      const skinR = 216, skinG = 176, skinB = 150;
      const rad = 4;
      for (const p of penIdx) {
        for (let dy = -rad; dy <= rad; dy++) {
          const yy = p.iy + dy;
          if (yy < 0 || yy >= h) continue;
          for (let dx = -rad; dx <= rad; dx++) {
            const xx = p.ix + dx;
            if (xx < 0 || xx >= w) continue;
            const o = (yy * w + xx) * 4;
            const r = px[o], g = px[o + 1], b = px[o + 2];
            if (r > 115 && (r - g) > 30 && (r - b) > 30) {
              px[o] = skinR;
              px[o + 1] = skinG;
              px[o + 2] = skinB;
              cleanedTexels++;
            }
          }
        }
        // Pull protruding pen tip vertices gently inward into the palm so no pen stub sticks out
        const vx = pos.getX(p.i), vy = pos.getY(p.i), vz = pos.getZ(p.i);
        if (vz > 0.175 || vy > 1.40) {
          pos.setXYZ(
            p.i,
            vx * 0.65 + 0.015 * 0.35,
            Math.min(vy, 1.385),
            Math.min(vz, 0.175)
          );
          cleanedVerts++;
        }
      }

      if (penIdx.length > 0) {
        ctx.putImageData(idata, 0, 0);
        pos.needsUpdate = true;
        geom.computeVertexNormals();
        const newTex = new THREE.CanvasTexture(canvas);
        newTex.colorSpace = THREE.SRGBColorSpace;
        newTex.flipY = tex.flipY;
        newTex.needsUpdate = true;
        const newMat = mat.clone();
        newMat.map = newTex;
        newMat.needsUpdate = true;
        obj.material = newMat;
      }
    });
    this._creedHandPenCleaned = { cleaned: cleanedVerts > 0 || cleanedTexels > 0, cleanedVerts, cleanedTexels };
  }

  _buildCoreCast() {
    // 1. David Wallace (Chief of Staff) — Seated at Conference Room table
    const cosCast = OFFICE_CAST["2639a317"];
    this.cosRig = this._mount3DCharacter({
      modelUrl: "./assets/models/david-wallace.glb?v=23",
      targetHeight: 1.62,
      yaw: 0.58,
      contactRadius: 0.62,
      hitboxRadius: 0.52,
    });
    this.coreCastGroup.add(this.cosRig.group);

    this._registerStation(
      "2639a317",
      "bot",
      cosCast.character,
      personFor("bot", "2639a317").role,
      this.cosRig.group,
      new THREE.Vector3(0, this.cosRig.topY + 0.28, 0),
      cosCast.accent
    );

    // 2. Michael Scott (Engineering Lead) — Seated behind desk in glass Manager's Office
    const elCast = OFFICE_CAST["7f85b4f3"];
    this.elRig = this._mount3DCharacter({
      modelUrl: "./assets/models/michael-scott.glb?v=23",
      targetHeight: 1.66,
      yaw: 1.32,
      contactRadius: 0.66,
      hitboxRadius: 0.54,
    });
    this.coreCastGroup.add(this.elRig.group);

    this._registerStation(
      "7f85b4f3",
      "bot",
      elCast.character,
      personFor("bot", "7f85b4f3").role,
      this.elRig.group,
      new THREE.Vector3(0, this.elRig.topY + 0.28, 0),
      elCast.accent
    );

    // 3. Creed Bratton (PR Reviewer) — seated at his desk on the bottom wall
    const prrCast = OFFICE_CAST["b108bc00"];
    this.prrRig = this._mount3DCharacter({
      modelUrl: "./assets/models/creed-bratton.glb?v=27",
      targetHeight: 1.78,
      yaw: Math.PI / 2,
      contactRadius: 0.46,
      hitboxRadius: 0.42,
    });
    this.coreCastGroup.add(this.prrRig.group);

    this._registerStation(
      "b108bc00",
      "bot",
      prrCast.character,
      personFor("bot", "b108bc00").role,
      this.prrRig.group,
      new THREE.Vector3(0, this.prrRig.topY + 0.28, 0),
      prrCast.accent
    );
  }

  _positionCoreCast() {
    if (!this.cosRig || !this.elRig || !this.prrRig) return;
    const { cosPos, elPos, prrPos } = this.coreAnchors;

    this.cosRig.group.position.copy(cosPos);
    this.elRig.group.position.copy(elPos);
    // Michael sits on the window side of his top-wall office, facing his door and the bullpen (+Z).
    this.elRig.group.rotation.y = 0;
    this.prrRig.group.rotation.y = 0;
    this.prrRig.group.position.copy(prrPos);

    const cosSt = this.stations.get("bot:2639a317");
    if (cosSt) cosSt.labelWorldPos.copy(cosPos).add(new THREE.Vector3(0, this.cosRig.topY + 0.30, 0));

    const elSt = this.stations.get("bot:7f85b4f3");
    if (elSt) elSt.labelWorldPos.copy(elPos).add(new THREE.Vector3(0, this.elRig.topY + 0.30, 0));

    const prrSt = this.stations.get("bot:b108bc00");
    if (prrSt) prrSt.labelWorldPos.copy(prrPos).add(new THREE.Vector3(0, this.prrRig.topY + 0.30, 0));
  }

  _registerStation(id, type, name, statusText, group, labelWorldPos, accentHex) {
    const key = `${type}:${id}`;
    group.traverse((obj) => {
      if (obj.isMesh && !obj.userData.pickType) {
        obj.userData.pickType = type;
        obj.userData.pickId = id;
        obj.userData.charName = name;
        this.pickables.push(obj);
      }
    });

    const el = document.createElement("button");
    el.type = "button";
    el.className = "station-label";
    el.dataset.key = key;
    const person = personFor(type, id);
    const initialStatus = type === "bot" && person ? "Getting started" : statusText;
    el.innerHTML = '<span class="st-dot" style="background:' + accentHex + '"></span><span class="st-copy"><span class="st-name">' +
      this._esc(name) + '</span><span class="st-status">' + this._esc((type === "bot" && person ? person.role + " · " : "") + initialStatus) + '</span></span>';
    el.addEventListener("pointerdown", (ev) => {
      ev.stopPropagation();
    });
    el.addEventListener("pointerup", (ev) => {
      ev.stopPropagation();
    });
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.onSelect(type, id);
    });
    this.labelLayer.appendChild(el);
    this._labelObserver.observe(el);

    const leaderEl = document.createElement("span");
    leaderEl.className = "station-leader";
    this.labelLayer.appendChild(leaderEl);

    this.stations.set(key, {
      id,
      type,
      name,
      statusText,
      group,
      labelWorldPos: labelWorldPos.clone(),
      el,
      leaderEl,
      accentHex,
    });
  }

  /* ============================================================================
   * Subtle Architectural Workflow Lines (Warm Amber/Brass)
   * ========================================================================== */

  _clearArcs() {
    for (const a of this.arcs) {
      if (a.hitMesh) {
        const idx = this.pickables.indexOf(a.hitMesh);
        if (idx >= 0) this.pickables.splice(idx, 1);
      }
    }
    clearGroup(this.arcGroup);
    this.arcs = [];
  }

  _addWorkflowArc({ id, from, to, liftY = 0.06, handoffIds = [], primaryHandoff = null, fromName = "", toName = "", speed = 0.16, orbCount = 1 }) {
    const mid = from.clone().lerp(to, 0.5);
    mid.y = Math.max(from.y, to.y) + liftY;
    const curve = new THREE.QuadraticBezierCurve3(from, mid, to);

    const core = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.013, 8, false), arcMaterial(0));
    this.arcGroup.add(core);

    let hitMesh = null;
    if (handoffIds.length > 0) {
      hitMesh = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 24, 0.18, 8, false),
                sharedMaterial(THREE.MeshBasicMaterial, { visible: false })
      );
      hitMesh.userData = {
        pickType: "handoff",
        handoffId: primaryHandoff || handoffIds[0],
        choices: handoffIds,
        fromName,
        toName,
      };
      this.arcGroup.add(hitMesh);
      this.pickables.push(hitMesh);
    }

    const orbs = [];
    for (let i = 0; i < orbCount; i++) {
      const orbGroup = new THREE.Group();
      const sphere = new THREE.Mesh(sharedGeometry(THREE.SphereGeometry, 0.036, 12, 12), this.mat.amberGlow);
      orbGroup.add(sphere);

      const sprite = new THREE.Sprite(
        sharedMaterial(THREE.SpriteMaterial, {
          map: this._amberSpriteTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.72,
        })
      );
      sprite.scale.set(0.28, 0.28, 1);
      orbGroup.add(sprite);

      this.arcGroup.add(orbGroup);
      orbs.push({ group: orbGroup, phase: i / Math.max(1, orbCount) });
    }

    const entry = {
      id,
      curve,
      core,
      hitMesh,
      orbs,
      speed,
      baseSpeed: speed,
      handoffIds,
      primaryHandoff: primaryHandoff || handoffIds[0] || null,
      fromName,
      toName,
    };
    this.arcs.push(entry);
    return entry;
  }

  _rebuildArcs() {
    this._clearArcs();
    if (this._flowV35) {
      this._flowV35.rebuild(this.lastFeed || null);
    }
  }

  /* ============================================================================
   * Live Feed Sync (Updates Status Dots & Dynamically Scales Dwight Bullpen)
   * ========================================================================== */

  updateFromFeed(feed) {
    if (!feed) return;

    // Update core bot labels
    for (const bot of feed.bots || []) {
      const st = this.stations.get(`bot:${bot.id}`);
      if (!st) continue;
      const person = personFor("bot", bot.id);
      const activity = plainStatus(bot.doing_now, "Available");
      const statusText = person ? person.role + " · " + activity : activity;
      st.statusText = statusText;
      const sEl = st.el.querySelector(".st-status");
      if (sEl && sEl.textContent !== statusText) sEl.textContent = statusText;
      const dot = st.el.querySelector(".st-dot");
      if (dot) setStyle(dot, "background", bot.status === "active" ? "#1f8a5b" : "#9aa3ad");
    }

    // Sync cloud agents (Dwight Schrutes) & dynamically expand bullpen if N > 4
    this.lastFeed = feed;
    if (this._flowV35) this._flowV35.rebuild(feed);
    const agents = Array.isArray(feed.cloud_agents) ? feed.cloud_agents : [];
    const neededTier = this._computeTierForCount(agents.length);
    const layoutChanged = neededTier !== this.layoutTier;
    if (layoutChanged) {
      this._applyLayoutTier(neededTier, false);
      this._positionCoreCast();
      if (this._refocusAfterLayout) {
        this._refocusAfterLayout = false;
        if (this._focusedCharacter) this.focusCharacterFace(this._focusedCharacter);
      }
    }

    const cloudSig = JSON.stringify(agents.map((a) => [a.id, a.title, a.name, a.status, a.pr_status]));
    if (layoutChanged || cloudSig !== this._cloudSig) {
      this._cloudSig = cloudSig;
      this._syncCloudAgents(agents);
      this._rebuildArcs();
    }
  }

  _syncCloudAgents(agents) {
    // Remove previous cloud stations & models cleanly
    for (const entry of this.cloudEntries) {
      const key = `cloud:${entry.id}`;
      const st = this.stations.get(key);
      if (st) {
        st.el.remove();
        if (st.leaderEl) st.leaderEl.remove();
        this.stations.delete(key);
      }
      if (st) this._labelObserver.unobserve(st.el);
      const removed = new Set();
      entry.group.traverse((obj) => removed.add(obj));
      this.pickables = this.pickables.filter((obj) => !removed.has(obj));
      disposeObjectTree(entry.group);
      this.cloudGroup.remove(entry.group);
    }
    this.cloudEntries = [];

    agents.forEach((agent, idx) => {
      const slot = this.bullpenSlots[idx] || {
        pos: new THREE.Vector3((idx % 4) * 2.0 - 3.0, 0, 3.0 + Math.floor(idx / 4) * 2.0),
        yaw: 0.72,
      };

      const rig = this._mount3DCharacter({
        modelUrl: "./assets/models/dwight-schrute.glb?v=23",
        targetHeight: 1.76,
        yaw: slot.yaw,
        contactRadius: 0.44,
        hitboxRadius: 0.28,
      });
      rig.group.position.copy(slot.pos);
      this.cloudGroup.add(rig.group);

      const isRunning = agent.status === "running";
      const accent = isRunning ? "#1f8a5b" : "#b87a35";
      const rawTask = plainTask(agent);
      const shortTask = rawTask.length > 26 ? rawTask.slice(0, 25).trimEnd() + "…" : rawTask;
      const statusText = "Builder · " + shortTask;
      const labelTitle = agents.length > 1 ? ("Dwight Schrute #" + (idx + 1)) : "Dwight Schrute";

      this._registerStation(
        agent.id,
        "cloud",
        labelTitle,
        statusText,
        rig.group,
        slot.pos.clone().add(new THREE.Vector3(0, rig.topY + 0.26, 0)),
        accent
      );

      this.renderer.shadowMap.needsUpdate = true;
      this.cloudEntries.push({
        id: agent.id,
        group: rig.group,
        rig,
      });
    });

    this._setIdleDwightActive(agents.length === 0);
  }

  _setIdleDwightActive(active) {
    if (!this.idleDwight) return;
    const key = "idle:dwight-standby";
    this.idleDwight.setActive(active);
    if (active) {
      if (!this.stations.has(key)) {
        const pos = this.idleDwight.getLabelWorldPos(new THREE.Vector3());
        this._registerStation(
          "dwight-standby",
          "idle",
          "Dwight Schrute",
          this.idleDwight.getStatusText(),
          this.idleDwight.root,
          pos,
          "#d97706"
        );
      }
      if (this.idleDwight.hitbox && !this.pickables.includes(this.idleDwight.hitbox)) {
        this.pickables.push(this.idleDwight.hitbox);
      }
    } else {
      const st = this.stations.get(key);
      if (st) {
        st.el.remove();
        if (st.leaderEl) st.leaderEl.remove();
        this._labelObserver.unobserve(st.el);
        this.stations.delete(key);
      }
      if (this.idleDwight.hitbox) {
        const idx = this.pickables.indexOf(this.idleDwight.hitbox);
        if (idx >= 0) this.pickables.splice(idx, 1);
      }
      if (this._focusedCharacter === key) {
        this._focusedCharacter = null;
      }
    }
  }

  /* ============================================================================
   * Handoff Focus & Camera Presets (including face-verification helper)
   * ========================================================================== */

  focusHandoff(handoff) {
    this.focusedHandoffId = handoff ? (typeof handoff === "string" ? handoff : handoff.id) : null;
    this._applyArcHighlight();
  }

  clearHandoffFocus() {
    this.focusedHandoffId = null;
    this._applyArcHighlight();
  }

  _applyArcHighlight() {
    for (const a of this.arcs) {
      const focused = !this.focusedHandoffId || a.handoffIds.includes(this.focusedHandoffId);
      const state = !this.focusedHandoffId ? 0 : focused ? 1 : 2;
      a.core.material = a.corporate ? corporateArcMaterial(state) : a.review ? reviewArcMaterial(state) : arcMaterial(state);
      if (a.reviewExtras) {
        for (const extra of a.reviewExtras) {
          extra.mesh.visible = state !== 2;
        }
      }
      a.speed = this.focusedHandoffId && focused ? a.baseSpeed * 1.9 : a.baseSpeed;
      for (const orb of a.orbs) {
        orb.group.visible = focused;
      }
    }
  }

  /** Helper for inspecting any station or close-up face angle smoothly or instantaneously */
  /* ============================================================================
   * Pointer Events, Raycasting & Resize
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
      if (this._cameraDragging) {
        dom.style.cursor = "grabbing";
        if (this.tooltipEl) this.tooltipEl.hidden = true;
        return;
      }
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickables, false);
      const charHit = hits.find((h) => {
        const t = h.object.userData?.pickType;
        return t === "bot" || t === "cloud" || t === "idle";
      });
      const hit = (charHit || hits[0])?.object;

      if (hit && hit.userData.pickType === "handoff") {
        dom.style.cursor = "pointer";
        if (this.tooltipEl) {
          const h = handoffById[hit.userData.handoffId];
          this.tooltipEl.textContent = h ? plainNode(h.source) + " → " + plainNode(h.target) + " · " + plainHandoff(h.id).title : "See how work is shared";
          this.tooltipEl.hidden = false;
          setStyle(this.tooltipEl, "transform", "translate3d(" + Math.min(window.innerWidth - 320, ev.clientX + 14) + "px, " + Math.max(16, ev.clientY - 18) + "px, 0)");
        }
      } else if (hit && hit.userData.pickType && hit.userData.charName) {
        dom.style.cursor = "pointer";
        if (this.tooltipEl && this.banter) {
          this.tooltipEl.hidden = true;
        } else if (this.tooltipEl) {
          this.tooltipEl.textContent = "Click to learn about " + hit.userData.charName;
          this.tooltipEl.hidden = false;
          setStyle(this.tooltipEl, "transform", "translate3d(" + Math.min(window.innerWidth - 320, ev.clientX + 14) + "px, " + Math.max(16, ev.clientY - 18) + "px, 0)");
        }
      } else {
        dom.style.cursor = "grab";
        if (this.tooltipEl) this.tooltipEl.hidden = true;
      }
      if (ev.pointerType !== "touch") {
        const key = hit && (hit.userData.pickType === "bot" || hit.userData.pickType === "cloud" || hit.userData.pickType === "idle")
          ? hit.userData.pickType + ":" + hit.userData.pickId : null;
        this._setHoveredCharacter(key);
      }
    });

    dom.addEventListener("pointerleave", () => {
      this._setHoveredCharacter(null);
      if (this.tooltipEl) this.tooltipEl.hidden = true;
    });
    this.labelLayer.addEventListener("pointerover", (ev) => {
      if (ev.pointerType === "touch") return;
      const label = ev.target.closest?.(".station-label");
      if (label) this._setHoveredCharacter(label.dataset.key);
    });
    this.labelLayer.addEventListener("pointerout", (ev) => {
      if (ev.pointerType === "touch") return;
      const label = ev.target.closest?.(".station-label");
      if (!label) return;
      const to = ev.relatedTarget?.closest?.(".station-label");
      if (to === label) return;
      this._setHoveredCharacter(to ? to.dataset.key : null);
    });
    this.labelLayer.addEventListener("focusin", (ev) => {
      const label = ev.target.closest?.(".station-label");
      if (label && label.matches(":focus-visible")) this._setHoveredCharacter(label.dataset.key);
    });
    this.labelLayer.addEventListener("focusout", (ev) => {
      if (ev.target.closest?.(".station-label")) this._setHoveredCharacter(null);
    });

    dom.addEventListener("pointerup", (ev) => {
      if (ev.button !== 0 || ev.shiftKey || ev.altKey || !this.downPos) return;
      const dist = Math.hypot(ev.clientX - this.downPos.x, ev.clientY - this.downPos.y);
      if (dist > 6 || this._cameraDragMoved) return;
      updatePointer(ev);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.pickables, false);
      const hit = hits[0] && hits[0].object;
      if (!hit || !hit.userData.pickType) return;
      if (this._walkMode) return;

      if (hit.userData.pickType === "handoff") {
        this.onSelect("handoff", hit.userData.handoffId, hit.userData.choices);
      } else {
        this.onSelect(hit.userData.pickType, hit.userData.pickId);
      }
    });

    const scheduleResize = () => {
      clearTimeout(this._resizeTimer);
      this._resizeTimer = setTimeout(() => {
        this._resizeTimer = null;
        if (!document.hidden) this._onResize();
      }, 80);
    };
    window.addEventListener("resize", scheduleResize, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        cancelAnimationFrame(this._raf);
        this._raf = 0;
      } else if (!this._raf) {
        if (this._shellHidden && !this._resolveInitialRender) return;
        this._onResize();
        this._animate();
      }
    });
  }

  _onResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this._width && h === this._height && dpr === this.renderer.getPixelRatio()) return;
    this._width = w;
    this._height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (dpr !== this.renderer.getPixelRatio()) this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    for (const st of this.stations.values()) st._sizeDirty = true;
    if (this.nyLayout) {
      this._fitOverview();
      if (this._viewOffset) this._setViewOffset(this._viewOffset.x, this._viewOffset.y);
      if (this._walkMode && this._restoreWalkCamera) {
        this._restoreWalkCamera();
      } else if (this._focusedCharacter && !this._userInteracted) {
        this.focusCharacterFace(this._focusedCharacter, true);
      } else if (this._activeCameraView && this._activeCameraView !== "overview") {
        this._moveCamera(this._presetView(this._activeCameraView), true);
      } else if (!this._userInteracted) {
        this._moveCamera({ pos: this.defaultCamPos, target: this.defaultTarget }, true);
      }
    }
  }

  /* ============================================================================
   * Animation Loop & 2D Collision-Free Label Projection
   * ========================================================================== */

  setShellVisible(visible) {
    const wasHidden = this._shellHidden === true;
    this._shellHidden = !visible;
    this._walkKeys?.clear();
    if (!visible) {
      // Allow one initial frame so model loading and feed polling can still start.
      if (!this._resolveInitialRender) {
        cancelAnimationFrame(this._raf);
        this._raf = 0;
      }
      return;
    }
    if (wasHidden) {
      this.clock.getDelta();
      this._onResize();
      if (this._walkMode) this._restoreWalkCamera?.();
      for (const st of this.stations.values()) st._sizeDirty = true;
    }
    if (!document.hidden && !this._raf) this._animate();
    if (wasHidden && this._walkMode) this._setActiveCameraView?.("walk");
  }

  _animate() {
    if (document.hidden || (this._shellHidden && !this._resolveInitialRender)) {
      this._raf = 0;
      return;
    }
    this._raf = requestAnimationFrame(this._frame);
    const dt = Math.min(this.clock.getDelta(), 0.25);
    const t = this.clock.elapsedTime;

    if (this._walkMode) { this._updateWalkMode?.(dt); } else { this._updateCameraNavigation(dt); }
    if (this._flowV35) this._flowV35.update(dt, this.camera);

    for (const a of this.arcs) {
      for (const orb of a.orbs) {
        const u = (orb.phase + t * a.speed) % 1;
        a.curve.getPointAt(u, orb.group.position);
      }
    }

    if (this.ambientCoworkers) this.ambientCoworkers.update(dt, this.camera);
    if (this.idleDwight?.active) {
      this.idleDwight.update(dt);
      const st = this.stations.get("idle:dwight-standby");
      if (st) {
        this.idleDwight.getLabelWorldPos(st.labelWorldPos);
        const nextStatus = this.idleDwight.getStatusText();
        if (st.statusText !== nextStatus) {
          st.statusText = nextStatus;
          const sub = st.el.querySelector(".st-status");
          if (sub) sub.textContent = nextStatus;
          st._sizeDirty = true;
        }
      }
    }
    this._updateCutaways(dt);
    if (this._walkMode && this._syncZoneVisibility) this._syncZoneVisibility(true);
    this._updateLocationLabels();
    this._updateLabels();
    this.banter?.frame();
    const _flowOv = document.getElementById("flowOverlay");
    if (!_flowOv || _flowOv.hidden) this.renderer.render(this.scene, this.camera);
    if (this._resolveInitialRender) {
      const resolve = this._resolveInitialRender;
      this._resolveInitialRender = null;
      // Let the initial WebGL render finish before starting network requests.
      setTimeout(resolve, 100);
    }
  }

  _setHoveredCharacter(key) {
    if (this._hoveredCharacter === key) return;
    this._hoveredCharacter = key;
    this.banter?.onHover(key);
  }

  getBanterAnchor(key) {
    const st = this.stations.get(key);
    if (!st || st._lx === undefined || st._ly === undefined) return null;
    const w = this._width || this.container.clientWidth || window.innerWidth;
    const h = this._height || this.container.clientHeight || window.innerHeight;
    const project = (offset) => {
      const v = this._scratch.copy(st.labelWorldPos);
      v.y += offset;
      v.project(this.camera);
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, z: v.z };
    };
    const head = project(-0.28);
    const face = project(-0.52);
    const chin = project(-0.82);
    if (head.z > 1 || head.z < -1) return null;
    const label = st.el.getBoundingClientRect();
    const faceHalf = Math.max(14, Math.abs(chin.y - head.y) * 0.42);
    const dist = this.camera.position.distanceTo(st.labelWorldPos);
    return {
      x: label.left + label.width / 2,
      headY: head.y,
      dist,
      label: { left: label.left, right: label.right, top: label.top, bottom: label.bottom },
      face: { left: face.x - faceHalf, right: face.x + faceHalf, top: head.y, bottom: Math.max(chin.y, head.y + 20) },
    };
  }

  _updateLabels() {
    const w = this._width || this.container.clientWidth || window.innerWidth;
    const h = this._height || this.container.clientHeight || window.innerHeight;
    const v = this._scratch;
    const visible = this._visibleLabels;
    visible.length = 0;
    const topSafe = 68;
    const botSafe = h - 68;
    const sideSafe = 14;

    for (const st of this.stations.values()) {
      v.copy(st.labelWorldPos).project(this.camera);
      const inNYView = Boolean(this._nySelected || (this._walkMode && this._walkZone === "ny"));
      const outsideFocus = Boolean(this._focusedCharacter) || (inNYView && st.id !== "2639a317");
      if (v.z > 1 || v.z < -1 || outsideFocus) {
        setStyle(st.el, "opacity", "0");
        setStyle(st.el, "pointerEvents", "none");
        if (st.leaderEl) setStyle(st.leaderEl, "opacity", "0");
        st._lx = undefined;
        st._ly = undefined;
        continue;
      }
      if (st._sizeDirty !== false) {
        st._pw = st.el.offsetWidth || 124;
        st._ph = st.el.offsetHeight || 24;
        st._sizeDirty = false;
      }
      const dist = this.camera.position.distanceTo(st.labelWorldPos);
      const rawX = (v.x * 0.5 + 0.5) * w;
      const rawY = (-v.y * 0.5 + 0.5) * h;
      // In Walk Mode, never clamp off-screen or far-away pills onto screen edges
      if (this._walkMode && (dist > 15.0 || rawX < 10 || rawX > w - 10 || rawY < topSafe - 16 || rawY > botSafe + 16)) {
        setStyle(st.el, "opacity", "0");
        setStyle(st.el, "pointerEvents", "none");
        if (st.leaderEl) setStyle(st.leaderEl, "opacity", "0");
        st._lx = undefined;
        st._ly = undefined;
        continue;
      }
      const walkScale = this._walkMode ? (dist < 2.2 ? 0.96 : Math.max(0.64, Math.min(0.92, 2.7 / (dist + 0.7)))) : 1.0;
      const walkOpacity = this._walkMode ? (dist > 11.0 ? 0.55 : dist > 7.5 ? 0.78 : 0.96) : 1.0;
      const pw = st._pw * walkScale;
      const ph = st._ph * walkScale;
      if (rawX < pw * 0.5 + 6 || rawX > w - pw * 0.5 - 6 || rawY < ph * 0.5 + 6 || rawY > h - ph * 0.5 - 6) {
        setStyle(st.el, "opacity", "0");
        setStyle(st.el, "pointerEvents", "none");
        if (st.leaderEl) setStyle(st.leaderEl, "opacity", "0");
        st._lx = undefined;
        st._ly = undefined;
        continue;
      }
      const x = rawX;
      const y = rawY;
      const item = st._layout || (st._layout = { st, isCore: st.type === "bot" });
      item.x = x;
      item.y = y;
      item.anchorX = x;
      item.anchorY = y;
      item.w = pw;
      item.h = ph;
      item.scale = walkScale;
      item.opacity = walkOpacity;
      item.dist = dist;
      visible.push(item);
    }

    visible.sort((a, b) => {
      if (a.isCore !== b.isCore) return a.isCore ? -1 : 1;
      if (Math.abs(a.y - b.y) > 0.5) return a.y - b.y;
      return a.st.id < b.st.id ? -1 : a.st.id > b.st.id ? 1 : 0;
    });

    const padX = 10;
    const padY = 8;
    for (let iter = 0; iter < 14; iter++) {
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

    // Keep character pills clear of the architectural location markers.
    if (this.locationLabels) {
      for (const item of visible) {
        for (const el of Object.values(this.locationLabels)) {
          const r = el._anchorRect;
          if (!r) continue;
          const minX = (item.w + r.w) / 2 + 8;
          const minY = (item.h + r.h) / 2 + 7;
          const dx = item.x - r.x, dy = item.y - r.y;
          if (Math.abs(dx) < minX && Math.abs(dy) < minY) {
            const options = [
              { x: r.x - minX, y: item.y },
              { x: r.x + minX, y: item.y },
              { x: item.x, y: r.y - minY },
              { x: item.x, y: r.y + minY },
            ].filter(o => o.x - item.w / 2 >= sideSafe && o.x + item.w / 2 <= w - sideSafe &&
              o.y >= topSafe && o.y <= botSafe);
            options.sort((a, b) => Math.hypot(a.x - item.x, a.y - item.y) - Math.hypot(b.x - item.x, b.y - item.y));
            if (options.length) {
              item.x = options[0].x;
              item.y = options[0].y;
            }
          }
        }
      }
    }

    for (const item of visible) {
      const { st } = item;
      if (st._lx === undefined || Math.hypot(item.x - st._lx, item.y - st._ly) > 100) {
        st._lx = item.x;
        st._ly = item.y;
      } else {
        st._lx += (item.x - st._lx) * 0.45;
        st._ly += (item.y - st._ly) * 0.45;
        if (Math.abs(item.x - st._lx) < 0.05) st._lx = item.x;
        if (Math.abs(item.y - st._ly) < 0.05) st._ly = item.y;
      }
      const sc = item.scale ?? 1.0;
      // v37c: one label per person — hide the name pill while that person's speech bubble is showing.
      const banterEl = document.getElementById("officeBanter");
      const speaking = Boolean(banterEl && !banterEl.hidden && banterEl.dataset.key === (st.type + ":" + st.id));
      st.el.classList.toggle("is-speaking", speaking);
      st.leaderEl?.classList.toggle("is-speaking", speaking);
      if (speaking) {
        setStyle(st.el, "opacity", "0");
        setStyle(st.el, "pointerEvents", "none");
        if (st.leaderEl) setStyle(st.leaderEl, "opacity", "0");
        continue;
      }
      setStyle(st.el, "transform", `translate(-50%, -50%) translate3d(${st._lx.toFixed(1)}px, ${st._ly.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`);
      setStyle(st.el, "opacity", String(item.opacity ?? 1));
      setStyle(st.el, "pointerEvents", "auto");

      if (st.leaderEl) {
        const shiftY = st._ly - item.anchorY;
        if (Math.abs(shiftY) > 26) {
          const topY = shiftY < 0 ? st._ly + item.h * 0.5 : item.anchorY;
          const botY = shiftY < 0 ? item.anchorY : st._ly - item.h * 0.5;
          const len = Math.max(0, botY - topY);
          if (len > 4) {
            setStyle(st.leaderEl, "transform", `translate3d(${st._lx.toFixed(1)}px, ${topY.toFixed(1)}px, 0)`);
            setStyle(st.leaderEl, "height", `${len.toFixed(1)}px`);
            setStyle(st.leaderEl, "opacity", "1");
          } else {
            setStyle(st.leaderEl, "opacity", "0");
          }
        } else {
          setStyle(st.leaderEl, "opacity", "0");
        }
      }
    }
  }

  _styleCorporateArc(a) {
    const from = a.curve.v0.clone();
    const to = a.curve.v2.clone();
    const c1 = from.clone().lerp(to, 0.28);
    const c2 = from.clone().lerp(to, 0.70);
    c1.y = Math.max(from.y, to.y) + 2.75;
    c2.y = Math.max(from.y, to.y) + 2.35;
    c1.z -= 0.85;
    c2.z -= 1.35;
    a.curve = new THREE.CubicBezierCurve3(from, c1, c2, to);
    a.corporate = true;
    a.core.geometry.dispose();
    a.core.geometry = new THREE.TubeGeometry(a.curve, 100, 0.032, 10, false);
    a.core.material = corporateArcMaterial(0);
    if (a.hitMesh) {
      a.hitMesh.geometry.dispose();
      a.hitMesh.geometry = new THREE.TubeGeometry(a.curve, 60, 0.16, 8, false);
    }
    const halo = new THREE.Mesh(
      new THREE.TubeGeometry(a.curve, 100, 0.085, 10, false),
      sharedMaterial(THREE.MeshBasicMaterial, { color: 0x6eabc5, transparent: true, opacity: 0.16, depthWrite: false })
    );
    this.arcGroup.add(halo);

    for (const point of [from, to]) {
      const marker = new THREE.Mesh(
        sharedGeometry(THREE.SphereGeometry, 0.095, 20, 16),
        sharedMaterial(THREE.MeshBasicMaterial, { color: 0x285f80 })
      );
      marker.position.copy(point);
      this.arcGroup.add(marker);
      const ring = new THREE.Mesh(
        sharedGeometry(THREE.TorusGeometry, 0.18, 0.022, 8, 40),
        sharedMaterial(THREE.MeshBasicMaterial, { color: 0x467f9c, transparent: true, opacity: 0.8, depthWrite: false })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(point);
      this.arcGroup.add(ring);
    }
    const second = a.orbs[0].group.clone();
    this.arcGroup.add(second);
    a.orbs.push({ group: second, phase: 0.5 });
    for (const orb of a.orbs) {
      orb.group.children[0].material = sharedMaterial(THREE.MeshBasicMaterial, { color: 0x245d83 });
      orb.group.children[0].scale.setScalar(1.65);
      orb.group.children[1].material = sharedMaterial(THREE.SpriteMaterial, {
        map: this._amberSpriteTex, color: 0x75b9dc, transparent: true, depthWrite: false, opacity: 0.65,
      });
    }
    a.speed = a.baseSpeed = 0.12;
  }

  _styleReviewArc(a) {
    if (!a) return;
    // Michael -> Creed: lift the handoff into a clear gold arc above the bullpen desks,
    // matching the raised corporate arc instead of a faint line on the carpet.
    const from = a.curve.v0.clone();
    const to = a.curve.v2.clone();
    from.y = 1.05;
    to.y = 1.05;
    const c1 = from.clone().lerp(to, 0.30);
    const c2 = from.clone().lerp(to, 0.70);
    c1.y = 3.05;
    c2.y = 3.05;
    a.curve = new THREE.CubicBezierCurve3(from, c1, c2, to);
    a.review = true;
    a.core.geometry.dispose();
    a.core.geometry = new THREE.TubeGeometry(a.curve, 96, 0.034, 10, false);
    a.core.material = reviewArcMaterial(0);
    if (a.hitMesh) {
      a.hitMesh.geometry.dispose();
      a.hitMesh.geometry = new THREE.TubeGeometry(a.curve, 60, 0.17, 8, false);
    }
    a.reviewExtras = [];
    const halo = new THREE.Mesh(
      new THREE.TubeGeometry(a.curve, 96, 0.09, 10, false),
      sharedMaterial(THREE.MeshBasicMaterial, { color: 0xf59e0b, transparent: true, opacity: 0.22, depthWrite: false })
    );
    this.arcGroup.add(halo);
    a.reviewExtras.push({ mesh: halo });

    for (const point of [from, to]) {
      const marker = new THREE.Mesh(
        sharedGeometry(THREE.SphereGeometry, 0.10, 20, 16),
        sharedMaterial(THREE.MeshBasicMaterial, { color: 0xd97706 })
      );
      marker.position.copy(point);
      this.arcGroup.add(marker);
      a.reviewExtras.push({ mesh: marker });
      const ring = new THREE.Mesh(
        sharedGeometry(THREE.TorusGeometry, 0.19, 0.024, 8, 40),
        sharedMaterial(THREE.MeshBasicMaterial, { color: 0xf59e0b, transparent: true, opacity: 0.9, depthWrite: false })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.copy(point);
      this.arcGroup.add(ring);
      a.reviewExtras.push({ mesh: ring });
    }
    const second = a.orbs[0].group.clone();
    this.arcGroup.add(second);
    a.orbs.push({ group: second, phase: 0.5 });
    for (const orb of a.orbs) {
      orb.group.children[0].material = sharedMaterial(THREE.MeshBasicMaterial, { color: 0xfbbf24 });
      orb.group.children[0].scale.setScalar(1.9);
      orb.group.children[1].material = sharedMaterial(THREE.SpriteMaterial, {
        map: this._amberSpriteTex, color: 0xf59e0b, transparent: true, depthWrite: false, opacity: 0.85,
      });
      orb.group.children[1].scale.set(0.42, 0.42, 1);
    }
    a.speed = a.baseSpeed = 0.12;
  }

  _rebuildNYHighlight() {
    if (!this.nyHighlight) {
      this.nyHighlight = new THREE.Group();
      this.root.add(this.nyHighlight);
    }
    clearGroup(this.nyHighlight);
    const { x, y, z, W, D } = this.nyLayout;
    const mat = sharedMaterial(THREE.MeshBasicMaterial, { color: 0xc58b32 });
    const hw = W / 2 + 0.20, hd = D / 2 + 0.20;
    for (const side of [-1, 1]) {
      const a = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.065, 0.065), mat);
      a.position.set(x, y - 0.06, z + side * hd);
      this.nyHighlight.add(a);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.065, hd * 2), mat);
      b.position.set(x + side * hw, y - 0.06, z);
      this.nyHighlight.add(b);
    }
    this.nyHighlight.visible = Boolean(this._nySelected);
  }

  _safeViewport() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    let top = 64;
    const header = document.querySelector(".top-overlay");
    if (header) {
      for (const child of header.children) {
        const r = child.getBoundingClientRect();
        if (r.height) top = Math.max(top, r.bottom + 8);
      }
    }
    const controls = document.querySelector(".bottom-dock-controls");
    let bottom = h - 68;
    if (controls) {
      const r = controls.getBoundingClientRect();
      if (r.height) bottom = Math.min(bottom, r.top - 8);
    }
    return { left: w < 700 ? 10 : 18, right: w - (w < 700 ? 10 : 18), top, bottom, w, h };
  }

  _fitPoints(points, rect) {
    const { w, h } = rect;
    const cam = this.camera.clone();
    cam.aspect = w / h;
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    const dir = new THREE.Vector3(11.6, 10.6, 12.6).normalize();
    const center = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());

    const solve = (dist) => {
      const target = center.clone();
      let bounds;
      for (let i = 0; i < 6; i++) {
        cam.position.copy(target).addScaledVector(dir, dist);
        cam.lookAt(target);
        cam.updateMatrixWorld(true);
        bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
        for (const point of points) {
          const v = point.clone().project(cam);
          const px = (v.x * 0.5 + 0.5) * w;
          const py = (-v.y * 0.5 + 0.5) * h;
          bounds.minX = Math.min(bounds.minX, px);
          bounds.maxX = Math.max(bounds.maxX, px);
          bounds.minY = Math.min(bounds.minY, py);
          bounds.maxY = Math.max(bounds.maxY, py);
        }
        const worldH = 2 * dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
        const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
        const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
        const dx = (bounds.minX + bounds.maxX - rect.left - rect.right) / 2;
        const dy = (bounds.minY + bounds.maxY - rect.top - rect.bottom) / 2;
        target.addScaledVector(right, dx / w * worldH * cam.aspect);
        target.addScaledVector(up, -dy / h * worldH);
      }
      cam.position.copy(target).addScaledVector(dir, dist);
      cam.lookAt(target);
      cam.updateMatrixWorld(true);
      let fits = true;
      for (const point of points) {
        const v = point.clone().project(cam);
        const px = (v.x * 0.5 + 0.5) * w;
        const py = (-v.y * 0.5 + 0.5) * h;
        if (px < rect.left || px > rect.right || py < rect.top || py > rect.bottom) fits = false;
      }
      return { fits, pos: cam.position.clone(), target };
    };

    let lo = 3, hi = 160;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      if (solve(mid).fits) hi = mid;
      else lo = mid;
    }
    return solve(hi);
  }

  _nyBounds() {
    const n = this.nyLayout;
    const pts = [];
    for (const x of [n.x - n.W / 2, n.x + n.W / 2]) {
      for (const z of [n.z - n.D / 2, n.z + n.D / 2]) {
        for (const y of [n.y - 0.15, n.y + n.H]) pts.push(new THREE.Vector3(x, y, z));
      }
    }
    return pts;
  }

  _fitOverview() {
    const hw = this.roomW / 2, hd = this.roomD / 2;
    const pts = this._nyBounds();
    for (const x of [-hw, hw]) {
      for (const z of [-hd, hd]) {
        pts.push(new THREE.Vector3(x, -0.1, z));
      }
    }
    pts.push(new THREE.Vector3(-hw, 2.65, -hd));
    pts.push(new THREE.Vector3(-hw, 2.65, hd));
    pts.push(new THREE.Vector3(hw, 2.65, -hd));
    const view = this._fitPoints(pts, this._safeViewport());
    this.defaultCamPos.copy(view.pos);
    this.defaultTarget.copy(view.target);
    this.camera.far = Math.max(140, view.pos.distanceTo(view.target) * 3);
    this.camera.updateProjectionMatrix();
    this.controls.maxDistance = Math.min(46, Math.max(26, view.pos.distanceTo(view.target) * 1.25));
  }

  _nyFocusView() {
    const rect = this._safeViewport();
    const card = document.getElementById("inspectorCard");
    if (card && card.classList.contains("open")) {
      const left = card.offsetLeft;
      if (left > rect.w * 0.4) rect.right = Math.min(rect.right, left - 28);
      else {
        const top = card.offsetTop;
        if (top > rect.h * 0.35) rect.bottom = Math.min(rect.bottom, top - 16);
      }
    }
    rect.left += 12;
    rect.top += 12;
    rect.bottom -= 12;
    return this._fitPoints(this._nyBounds(), rect);
  }

  _updateLocationLabels() {
    if (!this.nyLayout) return;
    if (!this.locationLabels) {
      const make = (text, cls) => {
        const el = document.createElement("div");
        el.className = "location-label " + cls;
        el.textContent = text;
        this.labelLayer.appendChild(el);
        return el;
      };
      this.locationLabels = {
        ny: make("NEW YORK · CORPORATE HQ", "location-label-ny"),
        scranton: make("SCRANTON BRANCH", "location-label-scranton"),
      };
      const card = document.getElementById("inspectorCard");
      if (card) {
        this._inspectorObserver = new MutationObserver(() => this._syncInspectorSelection());
        this._inspectorObserver.observe(card, { attributes: true, attributeFilter: ["class", "data-open-id", "data-open-type"] });
      }
    }
    const n = this.nyLayout;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const anchors = {
      ny: new THREE.Vector3(n.x + n.W / 2 - 0.65, n.y - 0.72, n.z + n.D / 2 + 0.10),
      scranton: new THREE.Vector3(this.roomW * 0.22, -0.65, this.roomD / 2 + 0.95),
    };
    for (const [key, el] of Object.entries(this.locationLabels)) {
      const v = anchors[key].project(this.camera);
      const bw = el.offsetWidth || 150;
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      const visible = !this._walkMode && !this._focusedCharacter && v.z > -1 && v.z < 1 && x >= bw / 2 + 8 && x <= w - bw / 2 - 8 && y >= 8 && y <= h - 8 &&
        !(this._nySelected && key === "scranton");
      setStyle(el, "opacity", visible ? "1" : "0");
      const cx = x;
      el._anchorRect = visible ? { x: cx, y, w: bw, h: el.offsetHeight || 22 } : null;
      setStyle(el, "transform", "translate(-50%, -50%) translate3d(" + cx.toFixed(1) + "px, " + y.toFixed(1) + "px, 0)");
    }
  }

  _esc(s) {
    return escapeHtml(s);
  }
}

installCameraNavigation(OrbitalStudio3D, THREE);
