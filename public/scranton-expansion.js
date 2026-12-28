import * as THREE from "https://esm.sh/three@0.170.0";

// Iteration 1 (v32): Dunder Mifflin Scranton set dressing.
// Reception, sales-bullpen clutter, accounting nook, and wall details.
// Everything here is static scenery. Nothing registers a station, label, or roster entry.

function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function mesh(geo, mat, x, y, z, parent) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  parent.add(o);
  return o;
}

function box(w, h, d, mat, x, y, z, parent) {
  return mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, parent);
}

function cyl(rt, rb, h, mat, x, y, z, parent, seg = 20) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, parent);
}

function group(parent, x, y, z, ry = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  parent.add(g);
  return g;
}

function panel(w, h, tex, x, y, z, parent) {
  const o = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

const extraMats = new WeakMap();
function mats(studio) {
  let m = extraMats.get(studio);
  if (m) return m;
  const std = (color, roughness = 0.62, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  m = {
    partition: std(0xc9bfab, 0.86),
    partitionCap: std(0x8d7356, 0.55),
    beigePhone: std(0xd9ccb0, 0.48),
    mugWhite: std(0xf3eee4, 0.38),
    mugRed: std(0xb85c43, 0.4),
    mugGreen: std(0x6e8b83, 0.4),
    coffee: std(0x4b3020, 0.3),
    doorFrame: std(0x4d5555, 0.45),
    handle: std(0xe4e4df, 0.3, { metalness: 0.4 }),
    exit: std(0x3e7654, 0.5),
    mat: std(0x6f756e, 0.9),
    bobble: std(0xc6a34e, 0.45),
    skin: std(0xe0b99a, 0.55),
    hair: std(0x493326, 0.7),
    calc: std(0x2c3136, 0.5),
  };
  extraMats.set(studio, m);
  return m;
}

function phone(studio, parent, x, y, z, ry = 0, light = false) {
  const m = mats(studio);
  const g = group(parent, x, y, z, ry);
  const mat = light ? m.beigePhone : studio.mat.charcoalPlastic;
  box(0.30, 0.065, 0.25, mat, 0, 0.033, 0, g);
  const top = box(0.28, 0.05, 0.21, mat, 0, 0.085, -0.01, g);
  top.rotation.x = 0.16;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      box(0.032, 0.012, 0.026, studio.mat.paperWhite, 0.012 + i * 0.042, 0.118, -0.012 + j * 0.04, g);
    }
  }
  box(0.065, 0.055, 0.28, mat, -0.095, 0.14, 0, g);
  box(0.10, 0.06, 0.07, mat, -0.095, 0.14, -0.11, g);
  box(0.10, 0.06, 0.07, mat, -0.095, 0.14, 0.11, g);
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const t = i / 64;
    pts.push(new THREE.Vector3(
      -0.16 - 0.05 * Math.sin(t * Math.PI) + Math.cos(t * Math.PI * 14) * 0.022,
      0.045 + Math.sin(t * Math.PI * 14) * 0.022,
      -0.09 + t * 0.23
    ));
  }
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.007, 5, false), mat, 0, 0, 0, g);
  return g;
}

function mug(studio, parent, x, y, z, colorMat) {
  const m = mats(studio);
  cyl(0.058, 0.05, 0.13, colorMat, x, y + 0.065, z, parent, 16);
  cyl(0.046, 0.046, 0.006, m.coffee, x, y + 0.132, z, parent, 14);
  const h = mesh(new THREE.TorusGeometry(0.038, 0.012, 8, 14), colorMat, x + 0.066, y + 0.065, z, parent);
  return h;
}

function tray(studio, parent, x, y, z, ry = 0) {
  const g = group(parent, x, y, z, ry);
  for (let i = 0; i < 2; i++) {
    box(0.30, 0.022, 0.36, studio.mat.charcoalPlastic, 0, 0.016 + i * 0.11, 0, g);
    box(0.25, 0.045, 0.30, studio.mat.paperWhite, 0, 0.05 + i * 0.11, 0, g);
    box(0.018, 0.10, 0.36, studio.mat.charcoalPlastic, -0.15, 0.06 + i * 0.11, 0, g);
    box(0.018, 0.10, 0.36, studio.mat.charcoalPlastic, 0.15, 0.06 + i * 0.11, 0, g);
  }
  return g;
}

export function buildReception(studio, parent, halfW, halfD) {
  const m = mats(studio);
  const oak = studio.mat.honeyOak;
  const dark = studio.mat.honeyOakDark;
  const left = -halfW;
  const front = halfD;

  // Coat rack stays, tucked against the left wall behind the entrance doors.
  const rackX = left + 0.38;
  const rackZ = front - 0.28;
  const rackPole = mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.72, 10), studio.mat.trunkWood, rackX, 0.86, rackZ, parent);
  cyl(0.22, 0.26, 0.05, studio.mat.trunkWood, rackX, 0.025, rackZ, parent, 12);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const hook = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 6), studio.mat.trunkWood,
      rackX + Math.sin(a) * 0.08, 1.62, rackZ + Math.cos(a) * 0.08, parent, 6);
    hook.rotation.z = Math.sin(a) * 0.65;
    hook.rotation.x = -Math.cos(a) * 0.65;
  }
  void rackPole;

  // Pam's reception desk, anchored to the left and front walls.
  const px = left + 2.55;
  const pz = front - 1.45;
  const rec = group(parent, px, 0, pz);

  function counterShape(expand = 0) {
    const sh = new THREE.Shape();
    const z0 = -1.05 - expand;
    const z1 = 1.05 + expand;
    sh.moveTo(0.42 - expand, -z0);
    const n = 40;
    for (let i = 0; i <= n; i++) {
      const z = z0 + (z1 - z0) * (i / n);
      const x = 0.98 + expand + 0.22 * (1 - (z / 1.15) ** 2);
      sh.lineTo(x, -z);
    }
    sh.lineTo(0.42 - expand, -z1);
    sh.closePath();
    return sh;
  }
  function extrude(sh, h, y, mat) {
    const geo = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
    geo.rotateX(-Math.PI / 2);
    return mesh(geo, mat, 0, y, 0, rec);
  }
  extrude(counterShape(), 0.78, 0, dark);
  extrude(counterShape(0.05), 0.05, 0.79, oak);
  for (let i = 0; i < 8; i++) {
    const z = -0.92 + i * 0.26;
    const x = 0.995 + 0.22 * (1 - (z / 1.15) ** 2);
    box(0.022, 0.62, 0.016, oak, x, 0.39, z, rec);
  }
  // Inner worktop where Pam works, lower than the visitor counter.
  box(0.52, 0.045, 1.95, oak, 0.28, 0.72, 0.02, rec);
  // L return toward the left wall.
  box(1.45, 0.70, 0.46, dark, -0.42, 0.35, -1.12, rec);
  box(1.55, 0.05, 0.56, oak, -0.42, 0.725, -1.12, rec);

  // Chair is omitted: its tall back sat between the camera and Pam and hid her torso.
  // A low seat cushion keeps the seated read without covering her.

  const mon = studio._createMonitorAndPeripherals(false);
  mon.position.set(0.62, 0.745, -0.78);
  mon.rotation.y = -Math.PI / 2 + 0.55;
  mon.scale.setScalar(0.86);
  rec.add(mon);

  phone(studio, rec, 0.78, 0.845, -0.62, Math.PI / 2, true);
  const papers = studio._createPaperStack(0.035);
  papers.position.set(-0.55, 0.75, -1.12);
  rec.add(papers);

  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xdff5f5, transparent: true, opacity: 0.34, roughness: 0.08, depthWrite: false,
  });
  cyl(0.10, 0.12, 0.022, glass, 0.92, 0.845, -0.02, rec, 18);
  cyl(0.032, 0.036, 0.06, glass, 0.92, 0.885, -0.02, rec, 12);
  const bowl = mesh(new THREE.SphereGeometry(0.18, 22, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), glass, 0.92, 1.05, -0.02, rec);
  bowl.scale.y = 0.78;
  const rim = mesh(new THREE.TorusGeometry(0.18, 0.011, 8, 28), glass, 0.92, 1.05, -0.02, rec);
  rim.rotation.x = Math.PI / 2;
  [0xd94b43, 0xf0b83e, 0x4b9b70, 0x4b83bd, 0xe77c35, 0xd94b43, 0xf0b83e].forEach((c, i) => {
    const a = i * 2.4;
    const rr = i === 6 ? 0 : 0.09;
    mesh(new THREE.SphereGeometry(0.046, 12, 10), new THREE.MeshStandardMaterial({ color: c, roughness: 0.32 }),
      0.92 + Math.cos(a) * rr, 1.00 + (i === 6 ? 0.045 : 0), -0.02 + Math.sin(a) * rr, rec);
  });

  const recSign = canvasTexture(512, 128, (c, w, h) => {
    c.fillStyle = "#faf6eb";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#3b332a";
    c.font = "bold 54px Arial";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("RECEPTION", w / 2, h / 2 + 2);
  });
  const rs = panel(0.58, 0.14, recSign, 1.55, 0.56, 0.02, rec);
  rs.rotation.y = Math.PI / 2;

  // Left wall details. Local +Z points into the room (+X).
  const wall = group(parent, left + 0.012, 0, 0, Math.PI / 2);
  const lx = (z) => -z;

  const logo = canvasTexture(1024, 512, (c, w, h) => {
    c.fillStyle = "#1f4a38";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#d4bc7a";
    c.lineWidth = 14;
    c.strokeRect(22, 22, w - 44, h - 44);
    c.strokeStyle = "#b89a55";
    c.lineWidth = 4;
    c.strokeRect(40, 40, w - 80, h - 80);
    c.fillStyle = "#f6f0df";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 132px Georgia";
    c.fillText("DUNDER", w / 2, 148);
    c.fillText("MIFFLIN", w / 2, 286);
    c.fillStyle = "#d4bc7a";
    c.fillRect(190, 358, w - 380, 5);
    c.font = "bold 52px Arial";
    c.fillStyle = "#e7d7a6";
    c.fillText("PAPER COMPANY", w / 2, 424);
  });
  box(2.15, 1.16, 0.07, studio.mat.cherryWood, lx(pz + 0.15), 1.92, 0.03, wall);
  panel(2.02, 1.04, logo, lx(pz + 0.15), 1.92, 0.07, wall);

  const doorArt = canvasTexture(1024, 1200, (c, w, h) => {
    c.fillStyle = "#c5c0b4";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#ddd6c8";
    c.fillRect(0, 0, w, 620);
    c.fillStyle = "#9a9488";
    c.beginPath();
    c.moveTo(0, h);
    c.lineTo(w, h);
    c.lineTo(w * 0.78, 620);
    c.lineTo(w * 0.22, 620);
    c.closePath();
    c.fill();
    for (let i = 0; i < 11; i++) {
      const y = 500 + i * 52;
      const inset = 110 - i * 5;
      c.fillStyle = i % 2 ? "#aaa498" : "#c8c2b6";
      c.fillRect(inset, y, w - inset * 2, 52);
      c.fillStyle = "#777166";
      c.fillRect(inset, y + 44, w - inset * 2, 8);
    }
    c.strokeStyle = "#3e4544";
    c.lineWidth = 16;
    c.beginPath();
    c.moveTo(80, 340);
    c.lineTo(80, 1120);
    c.moveTo(w - 80, 340);
    c.lineTo(w - 80, 1120);
    c.stroke();
    c.beginPath();
    c.moveTo(60, 640);
    c.lineTo(w - 60, 280);
    c.stroke();
    c.fillStyle = "rgba(186, 216, 226, 0.28)";
    c.fillRect(0, 0, w, h);
  });
  const dz = front - 3.55;
  const dw = 1.72;
  const dh = 2.42;
  box(dw + 0.16, dh + 0.10, 0.08, m.doorFrame, lx(dz), dh / 2, 0.03, wall);
  panel(dw, dh, doorArt, lx(dz), dh / 2, 0.075, wall);
  for (const xx of [-dw / 2, 0, dw / 2]) box(0.06, dh, 0.08, studio.mat.aluminum, lx(dz) + xx, dh / 2, 0.10, wall);
  for (const yy of [0.04, 1.02, dh]) box(dw + 0.06, 0.055, 0.08, studio.mat.aluminum, lx(dz), yy, 0.10, wall);
  for (const xx of [-0.13, 0.13]) box(0.032, 0.38, 0.07, m.handle, lx(dz) + xx, 1.10, 0.16, wall);
  box(0.46, 0.16, 0.06, m.exit, lx(dz), 2.62, 0.08, wall);
  const exit = canvasTexture(256, 96, (c, w, h) => {
    c.fillStyle = "#2f6a48";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#ffffff";
    c.font = "bold 62px Arial";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("EXIT", w / 2, 52);
  });
  panel(0.42, 0.14, exit, lx(dz), 2.62, 0.115, wall);
  box(1.35, 0.012, 0.7, m.mat, left + 0.78, 0.008, dz, parent);

  // Copier and water cooler tucked into the left-front corner, clear of the doors and idle Dwight.
  const cp = group(parent, left + 0.62, 0, front - 0.62, Math.PI / 2);
  box(0.78, 0.78, 0.62, studio.mat.copierWhite, 0, 0.39, 0, cp);
  box(0.82, 0.09, 0.66, studio.mat.dividerTrim, 0, 0.825, 0, cp);
  box(0.58, 0.10, 0.44, studio.mat.copierWhite, 0, 0.92, 0, cp);
  box(0.22, 0.035, 0.15, studio.mat.charcoalPlastic, 0.24, 0.90, 0.18, cp);
  for (let i = 0; i < 2; i++) box(0.64, 0.012, 0.012, studio.mat.aluminum, 0, 0.24 + i * 0.24, 0.315, cp);

  const wcX = left + 0.58;
  const wcZ = front - 1.55;
  box(0.40, 0.92, 0.40, studio.mat.copierWhite, wcX, 0.46, wcZ, parent);
  cyl(0.15, 0.16, 0.40, studio.mat.waterJug, wcX, 1.14, wcZ, parent, 16);

  const plant = studio._createPottedPlant(0.82);
  plant.position.set(left + 1.55, 0, front - 0.48);
  parent.add(plant);
}

export function decorateSalesClump(studio, clump, cx, cz) {
  const m = mats(studio);
  const deskW = 1.48;
  const deskD = 0.84;
  const bays = [
    { sx: -1, sz: 1 },
    { sx: 1, sz: 1 },
    { sx: -1, sz: -1 },
    { sx: 1, sz: -1 },
  ];
  for (const bay of bays) {
    const bx = bay.sx * (deskW / 2 + 0.045);
    const bz = bay.sz * (deskD / 2 + 0.045);
    const g = group(clump, bx, 0.765, bz, bay.sz > 0 ? 0 : Math.PI);
    // Local +Z is the sitter side.
    tray(studio, g, -bay.sx * 0.46, 0, 0.02, 0.08);
    mug(studio, g, bay.sx * 0.18, 0, 0.22, bay.sx > 0 ? m.mugRed : m.mugWhite);
  }

  // Dwight's bobblehead on the front-right desk, toward the aisle.
  const bob = group(clump, 0.28, 0.765, 0.62);
  cyl(0.09, 0.10, 0.03, studio.mat.charcoalPlastic, 0, 0.015, 0, bob, 14);
  cyl(0.055, 0.07, 0.13, m.bobble, 0, 0.095, 0, bob, 12);
  cyl(0.016, 0.016, 0.10, studio.mat.charcoalPlastic, 0, 0.10, 0.055, bob, 8);
  mesh(new THREE.SphereGeometry(0.10, 16, 12), m.skin, 0, 0.27, 0, bob);
  const hair = mesh(new THREE.SphereGeometry(0.105, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), m.hair, 0, 0.29, 0, bob);
  hair.rotation.x = -0.2;
  for (const sx of [-1, 1]) {
    const gl = mesh(new THREE.TorusGeometry(0.032, 0.007, 6, 14), studio.mat.charcoalPlastic, sx * 0.038, 0.275, 0.092, bob);
    void gl;
  }

  // Move Jim's monitor (back-right bay) to the outer side so his face stays visible.
  for (const ch of clump.children) {
    if (!ch.isGroup) continue;
    if (Math.abs(ch.position.x - (0.785 - 0.12)) < 0.06 && ch.position.z < -0.2 && ch.position.y > 0.7) {
      ch.position.x += 0.42;
      ch.rotation.y += 0.45;
    }
  }
  void cx;
  void cz;
}

export function buildAccountingNook(studio, parent, halfW, halfD) {
  const m = mats(studio);
  const oak = studio.mat.honeyOak;
  const dark = studio.mat.honeyOakDark;
  // Anchored to the right wall and the back wall so expansion moves the nook with the room.
  const right = halfW;
  const back = -halfD;

  function desk(x, z, ry) {
    const g = group(parent, x, 0, z, ry);
    const w = 1.32;
    const d = 0.70;
    box(w, 0.06, d, oak, 0, 0.74, 0, g);
    box(0.38, 0.68, d - 0.06, dark, -w / 2 + 0.22, 0.34, 0, g);
    box(0.055, 0.68, d - 0.06, dark, w / 2 - 0.05, 0.34, 0, g);
    box(w - 0.1, 0.40, 0.035, dark, 0, 0.46, -d / 2 + 0.03, g);
    for (let i = 0; i < 3; i++) {
      box(0.32, 0.16, 0.012, oak, -w / 2 + 0.22, 0.13 + i * 0.20, d / 2 - 0.015, g);
      box(0.10, 0.016, 0.02, studio.mat.aluminum, -w / 2 + 0.22, 0.14 + i * 0.20, d / 2 + 0.004, g);
    }
    const mon = studio._createMonitorAndPeripherals(false);
    mon.position.set(0.02, 0.772, -0.10);
    mon.scale.setScalar(0.9);
    g.add(mon);
    phone(studio, g, -0.44, 0.772, -0.06, 0, true);
    tray(studio, g, 0.44, 0.772, -0.04);
    mug(studio, g, 0.40, 0.772, 0.22, m.mugGreen);
    box(0.12, 0.022, 0.16, m.calc, -0.38, 0.782, 0.18, g);
    const chair = studio._createRollingChair(false);
    const off = new THREE.Vector3(0, 0, 0.74).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    chair.position.set(x + off.x, 0, z + off.z);
    chair.rotation.y = ry + Math.PI;
    parent.add(chair);
  }

  // Two desks along the right wall, facing the wall; one desk along the back of the nook.
  desk(right - 0.62, back + 5.05, -Math.PI / 2);
  desk(right - 0.62, back + 6.65, -Math.PI / 2);
  desk(right - 2.45, back + 4.55, 0);

  function part(x1, z1, x2, z2, h) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const g = group(parent, (x1 + x2) / 2, 0, (z1 + z2) / 2, Math.atan2(-(z2 - z1), x2 - x1));
    box(len, h, 0.06, m.partition, 0, h / 2, 0, g);
    box(len + 0.03, 0.04, 0.09, m.partitionCap, 0, h + 0.02, 0, g);
    for (const xx of [-len / 2, len / 2]) box(0.055, h + 0.05, 0.08, studio.mat.aluminum, xx, (h + 0.05) / 2, 0, g);
  }
  // Low partitions. Open aisle on the left toward the bullpen and Creed.
  part(right - 3.5, back + 3.90, right - 0.12, back + 3.90, 0.92);
  part(right - 0.12, back + 3.90, right - 0.12, back + 7.95, 0.88);
  part(right - 1.7, back + 7.95, right - 0.12, back + 7.95, 0.62);
  part(right - 3.5, back + 3.90, right - 3.5, back + 5.30, 0.74);

  box(0.52, 0.82, 0.58, studio.mat.metalCabinet, right - 0.48, 0.41, back + 7.45, parent);
  for (let i = 0; i < 3; i++) box(0.014, 0.018, 0.22, studio.mat.charcoalPlastic, right - 0.75, 0.18 + i * 0.24, back + 7.45, parent);

  const acc = canvasTexture(768, 160, (c, w, h) => {
    c.fillStyle = "#f7f1e2";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#cbb98d";
    c.lineWidth = 8;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.fillStyle = "#2f4038";
    c.font = "bold 78px Arial";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("ACCOUNTING", w / 2, h / 2 + 4);
  });
  box(1.22, 0.28, 0.04, dark, right - 1.05, 1.08, back + 7.99, parent);
  const sign = panel(1.14, 0.22, acc, right - 1.05, 1.08, back + 8.02, parent);
  void sign;
}

export function buildWallDetails(studio, parent, halfW, halfD) {
  const back = group(parent, 0, 0, -halfD + 0.02, 0);
  const water = canvasTexture(768, 512, (c, w, h) => {
    c.fillStyle = "#f4efe2";
    c.fillRect(0, 0, w, h);
    const gr = c.createLinearGradient(0, 24, 0, h);
    gr.addColorStop(0, "#b7ced4");
    gr.addColorStop(1, "#efe6d0");
    c.fillStyle = gr;
    c.fillRect(28, 28, w - 56, h - 56);
    c.fillStyle = "#9aaf86";
    c.fillRect(28, 360, w - 56, 124);
    c.fillStyle = "#b08970";
    c.fillRect(150, 150, 470, 230);
    c.fillStyle = "#d0b08c";
    c.fillRect(150, 138, 470, 28);
    c.fillStyle = "#8d705c";
    c.fillRect(318, 100, 132, 280);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 10; col++) {
        c.fillStyle = (row + col) % 3 ? "#6d888a" : "#8aa3a0";
        c.fillRect(168 + col * 44, 180 + row * 44, 26, 28);
      }
    }
    c.fillStyle = "#5c5f55";
    c.fillRect(364, 318, 42, 64);
    for (const [x, y, r] of [[92, 328, 62], [128, 348, 46], [648, 322, 68], [608, 352, 44], [216, 378, 34], [548, 378, 36]]) {
      c.fillStyle = "rgba(86,118,74,.82)";
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#8b7458";
      c.fillRect(x - 4, y, 8, 62);
    }
    c.fillStyle = "#7d7264";
    c.font = "italic 28px Georgia";
    c.textAlign = "center";
    c.fillText("Scranton", w / 2, 468);
  });
  // Between the conference-room partition and Creed's window.
  box(1.42, 0.98, 0.06, studio.mat.cherryWood, -0.15, 1.78, 0.02, back);
  panel(1.30, 0.86, water, -0.15, 1.78, 0.055, back);

  const cork = canvasTexture(768, 512, (c, w, h) => {
    c.fillStyle = "#c49662";
    c.fillRect(0, 0, w, h);
    let seed = 11;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 2200; i++) {
      c.fillStyle = rnd() > 0.5 ? "rgba(90,60,30,.16)" : "rgba(255,230,180,.2)";
      c.fillRect(rnd() * w, rnd() * h, 3, 3);
    }
    const colors = ["#fff9e9", "#f5df83", "#f4f0e5", "#c6dfd0", "#f2c5b0", "#fff9e9"];
    for (let i = 0; i < 6; i++) {
      const x = 48 + (i % 3) * 236 + rnd() * 16;
      const y = 42 + Math.floor(i / 3) * 230 + rnd() * 12;
      c.save();
      c.translate(x + 86, y + 92);
      c.rotate((rnd() - 0.5) * 0.14);
      c.fillStyle = colors[i];
      c.fillRect(-84, -90, 168, 180);
      c.fillStyle = "#6e6558";
      c.fillRect(-60, -56, 112, 12);
      for (let j = 0; j < 5; j++) c.fillRect(-60, -28 + j * 22, 124 - rnd() * 32, 5);
      c.fillStyle = i % 2 ? "#a84d3c" : "#3f6d83";
      c.beginPath();
      c.arc(0, -74, 8, 0, 7);
      c.fill();
      c.restore();
    }
  });
  box(1.42, 0.98, 0.06, studio.mat.honeyOakDark, 1.55, 1.78, 0.02, back);
  panel(1.30, 0.86, cork, 1.55, 1.78, 0.055, back);
}

export function salesSlotOverride(slot, cx, cz, indexInClump) {
  // Outer-edge standing spots so active Dwight never occupies Jim's chair
  // on the back-right bay of the sales clump.
  const outer = [
    { x: cx - 1.72, z: cz + 1.22 },
    { x: cx + 1.78, z: cz + 1.28 },
    { x: cx - 1.78, z: cz - 1.22 },
    { x: cx + 1.92, z: cz - 0.72 },
  ];
  const p = outer[indexInClump] || outer[0];
  slot.pos.set(p.x, 0, p.z);
  slot.yaw = Math.atan2(12 - p.x, 12 - p.z);
  return slot;
}
