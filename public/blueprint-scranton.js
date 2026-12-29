export const MAX_DWIGHTS = 8;

export const DWIGHT_DESK_SLOTS = [
  // Row 1 & Row 2 form one tidy 2x2 center cluster for 1-4 builders, expanding cleanly to 3x2 (5-6) and 4x2 (7-8).
  { deskX: -2.20, deskZ: -1.35, sitX: -2.93, sitZ: -1.35, chairX: -3.07, chairZ: -1.35, yaw: Math.PI / 2 },
  { deskX:  0.50, deskZ: -1.35, sitX: -0.23, sitZ: -1.35, chairX: -0.37, chairZ: -1.35, yaw: Math.PI / 2 },
  { deskX: -2.20, deskZ:  0.75, sitX: -2.93, sitZ:  0.75, chairX: -3.07, chairZ:  0.75, yaw: Math.PI / 2 },
  { deskX:  0.50, deskZ:  0.75, sitX: -0.23, sitZ:  0.75, chairX: -0.37, chairZ:  0.75, yaw: Math.PI / 2 },
  { deskX:  3.20, deskZ: -1.35, sitX:  2.47, sitZ: -1.35, chairX:  2.33, chairZ: -1.35, yaw: Math.PI / 2 },
  { deskX:  3.20, deskZ:  0.75, sitX:  2.47, sitZ:  0.75, chairX:  2.33, chairZ:  0.75, yaw: Math.PI / 2 },
  { deskX:  5.50, deskZ: -1.35, sitX:  4.77, sitZ: -1.35, chairX:  4.63, chairZ: -1.35, yaw: Math.PI / 2 },
  { deskX:  5.50, deskZ:  0.75, sitX:  4.77, sitZ:  0.75, chairX:  4.63, chairZ:  0.75, yaw: Math.PI / 2 },
];

import * as THREE from "https://esm.sh/three@0.170.0";

// v44: shared Scranton finishes, exterior views, and soft grounding.
function createFinishResources(studio) {
  if (studio._scrantonFinish) return studio._scrantonFinish;
  const canvas = (w, h) => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    return c;
  };
  const texture = (c) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  let seed = 44044;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  const fc = canvas(128, 128), f = fc.getContext("2d"), fi = f.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const v = 234 + ((((x >> 1) + (y >> 1)) % 2) ? 6 : -6) + (rnd() - .5) * 24;
    const i = (y * 128 + x) * 4;
    fi.data[i] = fi.data[i + 1] = fi.data[i + 2] = v;
    fi.data[i + 3] = 255;
  }
  f.putImageData(fi, 0, 0);
  const fabric = texture(fc);
  fabric.wrapS = fabric.wrapT = THREE.RepeatWrapping;
  fabric.repeat.set(3, 3);

  // Atlas: left half is furniture contact shading; right half fades away from walls.
  const ac = canvas(256, 128), a = ac.getContext("2d"), ai = a.createImageData(256, 128);
  const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  for (let y = 0; y < 128; y++) for (let x = 0; x < 256; x++) {
    let alpha;
    if (x < 128) {
      const u = Math.abs((x + .5) / 64 - 1), v = Math.abs((y + .5) / 64 - 1);
      alpha = 1 - smooth((Math.pow(Math.pow(u, 4) + Math.pow(v, 4), .25) - .48) / .52);
    } else {
      const u = (x - 128 + .5) / 128;
      alpha = .78 * Math.pow(1 - u, 2.2);
    }
    const i = (y * 256 + x) * 4;
    ai.data[i] = 35; ai.data[i + 1] = 28; ai.data[i + 2] = 23;
    ai.data[i + 3] = Math.round(alpha * 255);
  }
  a.putImageData(ai, 0, 0);
  const shadeMaterial = new THREE.MeshBasicMaterial({
    map: texture(ac), transparent: true, opacity: .23, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  // Neutral, fine-grained veneer preserves the original warm furniture palette.
  const wc = canvas(512, 256), wctx = wc.getContext("2d");
  wctx.fillStyle = "#faf8f5"; wctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 180; i++) {
    const y = rnd() * 256;
    const phase = rnd() * Math.PI * 2;
    const alpha = .018 + rnd() * .045;
    wctx.strokeStyle = i % 5 === 0 ? "rgba(255,255,255,.25)" : "rgba(100,76,52," + alpha + ")";
    wctx.lineWidth = .6 + rnd() * 1.5;
    wctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const yy = y + Math.sin(x / 512 * Math.PI * 2 + phase) * 1.7
        + Math.sin(x / 512 * Math.PI * 4 + y * .04) * .7;
      if (x === 0) wctx.moveTo(x, yy); else wctx.lineTo(x, yy);
    }
    wctx.stroke();
  }
  const wood = texture(wc);
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;

  function exterior(dark) {
    const c = canvas(512, 320), x = c.getContext("2d");
    let s = 2008;
    const random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const sky = x.createLinearGradient(0, 0, 0, 320);
    sky.addColorStop(0, dark ? "#182b49" : "#78acd0");
    sky.addColorStop(.55, dark ? "#304663" : "#a3c6d9");
    sky.addColorStop(1, dark ? "#596078" : "#dfdfcf");
    x.fillStyle = sky; x.fillRect(0, 0, 512, 320);
    if (dark) {
      for (let i = 0; i < 35; i++) {
        x.fillStyle = "rgba(240,237,215," + (.2 + random() * .45) + ")";
        x.fillRect(random() * 512, random() * 145, 1.3, 1.3);
      }
    } else {
      for (let i = 0; i < 15; i++) {
        const cx = random() * 512, cy = 45 + random() * 125, rx = 30 + random() * 65;
        x.save(); x.translate(cx, cy); x.scale(1, .22);
        const cloud = x.createRadialGradient(0, 0, 0, 0, 0, rx);
        cloud.addColorStop(0, "rgba(255,250,237,.65)");
        cloud.addColorStop(1, "rgba(255,250,237,0)");
        x.fillStyle = cloud; x.fillRect(-rx, -rx, rx * 2, rx * 2);
        x.restore();
      }
    }
    x.fillStyle = dark ? "#35445a" : "#a0afa7";
    x.beginPath(); x.moveTo(0, 320);
    for (let i = 0; i <= 32; i++) x.lineTo(i * 16, 190 + Math.sin(i * .43) * 17 + Math.sin(i * 1.2) * 7);
    x.lineTo(512, 320); x.fill();

    for (let layer = 0; layer < 2; layer++) {
      let bx = -15;
      while (bx < 512) {
        const bw = 28 + random() * (layer ? 66 : 45);
        const bh = (layer ? 55 : 40) + random() * (layer ? 85 : 65);
        const by = (layer ? 315 : 270) - bh;
        const palette = dark
          ? (layer ? ["#293446", "#353b49", "#303747", "#3d3d49"] : ["#414e63", "#465064", "#3c4b60"])
          : (layer ? ["#a98970", "#b3a28b", "#8f9b98", "#a77d68", "#b7ad98"] : ["#a5b0ae", "#b1b4aa", "#9eafb0"]);
        x.fillStyle = palette[Math.floor(random() * palette.length)];
        x.fillRect(bx, by, bw, 320 - by);
        x.fillStyle = dark ? "#252f40" : "rgba(87,91,87,.35)";
        x.fillRect(bx - 2, by, bw + 4, 4);
        x.fillRect(bx + bw - 6, by + 4, 6, 320 - by);
        for (let wy = by + 12; wy < 305; wy += 16) for (let wx = bx + 7; wx < bx + bw - 10; wx += 13) {
          const lit = random();
          x.fillStyle = dark
            ? (lit > .66 ? "#d8b77e" : lit > .57 ? "#a88e69" : "#202d40")
            : (layer ? (lit > .5 ? "#687b7e" : "#788989") : "#91a2a3");
          x.fillRect(wx, wy, 6, 9);
          if (layer) {
            x.fillStyle = dark ? "rgba(160,160,160,.18)" : "rgba(235,222,196,.65)";
            x.fillRect(wx - 1, wy + 9, 8, 1.5);
          }
        }
        bx += bw + 3 + random() * 12;
      }
    }
    for (let i = 0; i < 42; i++) {
      const cx = random() * 540 - 14, cy = 292 + random() * 32, r = 13 + random() * 25;
      x.fillStyle = dark ? ["#202f38", "#263842", "#1e2c35"][i % 3] : ["#718b73", "#80957a", "#647f6b", "#8c9c7d"][i % 4];
      x.beginPath(); x.ellipse(cx, cy, r, r * .85, 0, 0, Math.PI * 2); x.fill();
    }
    const sheen = x.createLinearGradient(0, 0, 512, 320);
    sheen.addColorStop(0, "rgba(255,255,255,0)");
    sheen.addColorStop(.43, "rgba(255,255,255,0)");
    sheen.addColorStop(.5, dark ? "rgba(255,255,255,.035)" : "rgba(255,255,255,.11)");
    sheen.addColorStop(.57, "rgba(255,255,255,0)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = sheen; x.fillRect(0, 0, 512, 320);
    return texture(c);
  }

  const windowMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const res = { fabric, wood, shadeMaterial, windowMaterial, day: null, night: null };
  res.applyTheme = (dark) => {
    if (dark && !res.night) res.night = exterior(true);
    if (!dark && !res.day) res.day = exterior(false);
    windowMaterial.map = dark ? res.night : res.day;
    windowMaterial.needsUpdate = true;

    shadeMaterial.opacity = dark ? .28 : .23;
    studio.mat.filteredSun.visible = !dark;
  };
  res.applyTheme(document.documentElement.getAttribute("data-theme") === "dark");
  studio._scrantonFinish = res;
  return res;
}

// v34: Scranton rebuilt to the real Dunder Mifflin blueprint (Jeff Beck, April 2008).
// Coordinates match the approved mockup (/tmp/v34-blueprint) on the 13.8 x 12.6 floor.
// Blueprint top (exterior windows) = -Z, left = -X.

export function buildBlueprintScranton(studio, parent, halfW, halfD) {
// ---------------------------------------------------------------- textures
function canvasTexture(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}
const carpetTex = canvasTexture(256, 256, (c, w, h) => {
  c.fillStyle = "#8d99a6"; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    c.fillStyle = (i + j) % 2 ? "#8793a1" : "#939fab";
    c.fillRect(i * 128 + 2, j * 128 + 2, 124, 124);
  }
  for (let k = 0; k < 2600; k++) {
    c.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.06)";
    c.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
}, 13.8 / 1.2, 12.6 / 1.2);
const finish = createFinishResources(studio);
const oakTex = finish.wood;
function textTex(w, h, draw) { return canvasTexture(w, h, draw); }

// ---------------------------------------------------------------- materials
const std = (color, roughness = 0.65, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const M = {
  carpet: new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.95 }),
  slab: std(0xd9cdb9, 0.9),
  wall: std(0xe9dcc4, 0.92),
  wallTop: std(0xd8c8ac, 0.9),
  base: std(0x6f5a45, 0.7),
  oak: new THREE.MeshStandardMaterial({ map: oakTex, color: 0xd2a066, roughness: 0.58 }),
  oakDark: new THREE.MeshStandardMaterial({ map: oakTex, color: 0xa9743f, roughness: 0.66 }),
  oakLight: new THREE.MeshStandardMaterial({ map: oakTex, color: 0xdcb27c, roughness: 0.5 }),
  cherry: new THREE.MeshStandardMaterial({ map: studio.mat.cherryWood.map, color: 0xfff0e6, roughness: 0.43 }),
  fabric: std(0x8995a1, 0.96, { map: finish.fabric }),
  fabricBlue: std(0x54779e, 0.96, { map: finish.fabric }),
  divider: std(0xb9b2a4, 0.9),
  dividerTrim: std(0x8d8578, 0.7),
  black: std(0x1f2124, 0.5),
  charcoal: std(0x33373c, 0.55),
  metal: std(0x9aa0a6, 0.35, { metalness: 0.6 }),
  white: std(0xf3f1ec, 0.6),
  gray: std(0xc9cdd1, 0.5),
  glass: new THREE.MeshStandardMaterial({ color: 0xdceef3, transparent: true, opacity: 0.10, roughness: 0.08, metalness: 0.05, depthWrite: false }),
  frame: std(0xb8bcc0, 0.4, { metalness: 0.4 }),
  blind: std(0xf1eadb, 0.8),
  blindLight: new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.8, transparent: true, opacity: 0.45 }),
  window: finish.windowMaterial,
  plant: std(0x4f7f3e, 0.8),
  pot: std(0x6b6f74, 0.7),
  cabinet: std(0xb7b1a3, 0.6),
  red: std(0xb23a32, 0.6),
  candy: std(0xf2c14e, 0.4),
  tile: std(0xd8dde0, 0.4),
  counter: std(0xc9b89a, 0.6),
  screen: new THREE.MeshStandardMaterial({ color: 0x1b3a5c, emissive: 0x2d6aa8, emissiveIntensity: 0.55, roughness: 0.3 }),
};


// v45: period office equipment. Repeated surface details share a small set of textures.
const equipmentTex = canvasTexture(1024, 512, (c) => {
  // Top-left: a paper-company spreadsheet.
  c.fillStyle = "#edf1e8"; c.fillRect(0, 0, 512, 256);
  c.fillStyle = "#315f73"; c.fillRect(0, 0, 512, 34);
  c.fillStyle = "#f5f2e6"; c.font = "bold 19px sans-serif"; c.fillText("DUNDER MIFFLIN  |  Paper orders", 12, 24);
  c.fillStyle = "#d4dcd2"; c.fillRect(0, 34, 512, 27);
  c.fillStyle = "#43534d"; c.font = "bold 14px sans-serif";
  ["Item", "Qty", "Size", "Price"].forEach((t,i)=>c.fillText(t,[12,225,315,425][i],53));
  const rows = [["Copy paper","120","Letter","4.50"],["Card stock","45","Legal","6.25"],["Envelopes","200","No. 10","3.80"],["Recycled","80","Letter","5.10"],["Notebooks","60","A5","2.75"],["Labels","30","Letter","7.20"]];
  rows.forEach((r,j)=>{
    const y=61+j*27;
    c.fillStyle=j===2?"#d5e4df":j%2?"#e4e9df":"#f4f3e9";c.fillRect(0,y,512,27);
    c.fillStyle="#59645e";c.font="15px sans-serif";
    r.forEach((t,i)=>c.fillText(t,[12,225,315,425][i],y+19));
  });
  c.fillStyle="#c0cbbf";
  for(const x of [210,300,410])c.fillRect(x,34,1,189);
  c.fillStyle="#d4dcd2";c.fillRect(0,223,512,33);
  c.fillStyle="#315f73";c.fillRect(0,223,130,33);

  // Top-right: keyboard, with the space bar nearest the sitter.
  c.fillStyle="#b9ae96";c.fillRect(512,0,512,256);
  for(let row=0;row<5;row++){
    const y=12+row*36;
    const n=15, gap=6, kw=(488-gap*(n-1))/n;
    for(let col=0;col<n;col++){
      const x=524+col*(kw+gap);
      c.fillStyle=(col===0||col===14||row===0)?"#8e8879":"#e7dfcc";
      c.fillRect(x,y,kw,29);
      c.fillStyle="#a69d88";c.fillRect(x,y+26,kw,3);
    }
  }
  c.fillStyle="#8e8879";c.fillRect(524,192,88,48);c.fillRect(924,192,88,48);
  c.fillStyle="#e7dfcc";c.fillRect(620,192,296,48);

  // Bottom-left: letterhead and printed document.
  c.fillStyle="#f5f1e5";c.fillRect(0,256,512,256);
  c.save();c.translate(36,256);c.scale(2.5,1);c.fillStyle="#315c49";c.font="bold 25px Georgia, serif";c.fillText("DUNDER MIFFLIN",0,35,176);c.restore();
  c.fillStyle="#315c49";c.fillRect(28,302,456,3);
  for(let i=0;i<9;i++){
    c.fillStyle=i===0?"#77796e":"#aaa99d";
    c.fillRect(28,322+i*19,i%3===2?320:452,i===0?6:4);
  }

  // Bottom-right: telephone display and keypad.
  c.fillStyle="#383b3d";c.fillRect(512,256,512,256);
  c.fillStyle="#a7b8a1";c.fillRect(690,276,250,80);
  c.fillStyle="#46594c";c.fillRect(710,296,150,9);c.fillRect(710,320,200,7);
  for(let row=0;row<3;row++)for(let col=0;col<4;col++){
    c.fillStyle=col===0?"#b5ad99":"#d1c9b7";
    c.fillRect(560+col*108,376+row*42,82,28);
  }
});
equipmentTex.wrapS=equipmentTex.wrapT=THREE.ClampToEdgeWrapping;
M.paperEquipment=new THREE.MeshStandardMaterial({map:equipmentTex,roughness:.68});
M.officeScreen=new THREE.MeshStandardMaterial({
  map:equipmentTex,emissive:0xffffff,emissiveMap:equipmentTex,emissiveIntensity:.42,roughness:.32
});
M.beige=std(0xd8ceb8,.62);
M.beigeDark=std(0xb9ae98,.7);
M.coffee=std(0x3c281c,.7);
M.led=M.plant;

function equipmentFace(parent,w,h,x,y,z,region,mat=M.paperEquipment,flat=false) {
  const geo=new THREE.PlaneGeometry(w,h);
  const uv=geo.attributes.uv;
  const col=region%2,row=Math.floor(region/2);
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,
      (col+.004+uv.getX(i)*.992)/2,
      1-(row+.004+(1-uv.getY(i))*.992)/2);
  }
  const o=new THREE.Mesh(geo,mat);
  o.position.set(x,y,z);
  if(flat)o.rotation.x=-Math.PI/2;
  o.receiveShadow=true;
  parent.add(o);
  return o;
}

// ---------------------------------------------------------------- helpers
function box(w, h, d, mat, x, y, z, parent = root, shadow = true) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  o.position.set(x, y, z);
  o.castShadow = shadow; o.receiveShadow = true;
  parent.add(o);
  return o;
}
function cyl(rt, rb, h, mat, x, y, z, parent = root, seg = 24) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  o.position.set(x, y, z);
  o.castShadow = true; o.receiveShadow = true;
  parent.add(o);
  return o;
}
let root;
function grp(x, y, z, ry = 0, parent = root) {
  const g = new THREE.Group();
  g.position.set(x, y, z); g.rotation.y = ry;
  parent.add(g);
  return g;
}
function plane(w, h, tex, x, y, z, ry, parent = root) {
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }));
  o.position.set(x, y, z); o.rotation.y = ry;
  parent.add(o);
  return o;
}

const RW = 13.8, RD = 12.6, hW = RW / 2, hD = RD / 2;
const WALL_H = 2.55;
root = new THREE.Group();
root.name = "blueprint-scranton";
// Anchor to the back-left corner so tier expansions grow to the right/front only.
root.position.set(-halfW + RW / 2, 0, -halfD + RD / 2);
parent.add(root);
const ox = -halfW + RW / 2;
const oz = -halfD + RD / 2;
const meta = { ox, oz, walls: [], glass: [], desks: [], chairs: [], monitors: [] };
studio._blueprintMeta = meta;
function recBox(list, id, cx, cy, cz, w, h, d, extra = {}) {
  list.push({
    id,
    minX: ox + cx - w / 2, maxX: ox + cx + w / 2,
    minY: cy - h / 2, maxY: cy + h / 2,
    minZ: oz + cz - d / 2, maxZ: oz + cz + d / 2,
    ...extra,
  });
}
// Record Scranton perimeter outer walls
recBox(meta.walls, "outer-north", 0, WALL_H / 2, -hD, RW, WALL_H, 0.16);
recBox(meta.walls, "outer-south", 0, WALL_H / 2, hD, RW, WALL_H, 0.16);
recBox(meta.walls, "outer-west", -hW, WALL_H / 2, 0, 0.16, WALL_H, RD);
recBox(meta.walls, "outer-east", hW, WALL_H / 2, 0, 0.16, WALL_H, RD);

function windowOnBack(x, w) {
  box(w, 1.35, 0.04, M.window, x, 1.62, -hD + 0.02, root, false);
  box(w + 0.1, 0.06, 0.07, M.frame, x, 2.32, -hD + 0.03, root, false);
  box(w + 0.18, 0.055, 0.15, M.blind, x, 0.93, -hD + 0.075, root, false);
  box(w, 0.035, 0.055, M.frame, x, 0.975, -hD + 0.045, root, false);
  for (let i = -1; i <= 1; i++) box(0.05, 1.35, 0.07, M.frame, x + i * w / 2, 1.62, -hD + 0.03, root, false);
  // Tilted Venetian slats, raised partway to reveal the view outside.
  box(w, 0.065, 0.09, M.blind, x, 2.265, -hD + 0.085, root, false);
  for (let k = 0; k < 10; k++) {
    const slat = box(w - 0.06, 0.018, 0.065, M.blind, x, 2.215 - k * 0.052, -hD + 0.09, root, false);
    slat.rotation.x = 0.38;
  }
  box(w - 0.04, 0.035, 0.065, M.blind, x, 1.675, -hD + 0.09, root, false);
  for (const side of [-1, 1]) {
    box(0.009, 0.55, 0.009, M.frame, x + side * w * .29, 1.975, -hD + 0.126, root, false);
  }
}
function windowOnLeft(z, d) {
  box(0.04, 1.35, d, M.window, -hW + 0.02, 1.62, z, root, false);
  for (let k = 0; k < 7; k++) box(0.05, 0.025, d - 0.04, M.blind, -hW + 0.08, 2.24 - k * 0.09, z, root, false);
}

// ---------------------------------------------------------------- partitions
// Glass wall with blinds; axis 'x' means the wall runs along X.
function glassWall(axis, a0, a1, fixed, h = 2.35, door = null) {
  const len = a1 - a0;
  const segs = door ? [[a0, door[0]], [door[1], a1]] : [[a0, a1]];
  for (const [s0, s1] of segs) {
    const L = s1 - s0; if (L < 0.02) continue;
    const mid = (s0 + s1) / 2;
    const gh = h - 0.25;
    if (axis === "x") {
      recBox(meta.glass, "glass-x-" + meta.glass.length, mid, h / 2, fixed, L, h, 0.10);
      box(L, gh, 0.03, M.glass, mid, 0.12 + gh / 2, fixed, root, false);
      box(L, 0.08, 0.07, M.frame, mid, h, fixed, root, false);
      box(L, 0.1, 0.07, M.frame, mid, 0.06, fixed, root, false);
      for (let p = s0; p <= s1 + 0.01; p += 1.0) box(0.028, h, 0.04, M.frame, Math.min(p, s1), h / 2, fixed, root, false);
      for (let k = 0; k < 3; k++) box(L - 0.04, 0.010, 0.03, M.blindLight, mid, h - 0.12 - k * 0.085, fixed + 0.04, root, false);
    } else {
      recBox(meta.glass, "glass-z-" + meta.glass.length, fixed, h / 2, mid, 0.10, h, L);
      box(0.03, gh, L, M.glass, fixed, 0.12 + gh / 2, mid, root, false);
      box(0.07, 0.08, L, M.frame, fixed, h, mid, root, false);
      box(0.07, 0.1, L, M.frame, fixed, 0.06, mid, root, false);
      for (let p = s0; p <= s1 + 0.01; p += 1.0) box(0.04, h, 0.028, M.frame, fixed, h / 2, Math.min(p, s1), root, false);
      for (let k = 0; k < 3; k++) box(0.03, 0.010, L - 0.04, M.blindLight, fixed + 0.04, h - 0.12 - k * 0.085, mid, root, false);
    }
  }
  if (door) {
    // door frame
    const [d0, d1] = door;
    if (axis === "x") {
      box(0.06, h, 0.08, M.frame, d0, h / 2, fixed); box(0.06, h, 0.08, M.frame, d1, h / 2, fixed);
      box(d1 - d0, 0.07, 0.08, M.frame, (d0 + d1) / 2, h, fixed);
    } else {
      box(0.08, h, 0.06, M.frame, fixed, h / 2, d0); box(0.08, h, 0.06, M.frame, fixed, h / 2, d1);
      box(0.08, 0.07, d1 - d0, M.frame, fixed, h, (d0 + d1) / 2);
    }
  }
}
function solidWall(axis, a0, a1, fixed, h = WALL_H, t = 0.12, mat = M.wall, door = null, role = "interior") {
  const segs = door ? [[a0, door[0]], [door[1], a1]] : [[a0, a1]];
  for (const [s0, s1] of segs) {
    const L = s1 - s0; if (L < 0.02) continue;
    const mid = (s0 + s1) / 2;
    let mesh;
    if (axis === "x") {
      recBox(meta.walls, "wall-x-" + meta.walls.length, mid, h / 2, fixed, L, h, t, { role });
      mesh = box(L, h, t, mat, mid, h / 2, fixed);
    } else {
      recBox(meta.walls, "wall-z-" + meta.walls.length, fixed, h / 2, mid, t, h, L, { role });
      mesh = box(t, h, L, mat, fixed, h / 2, mid);
    }
    if (mesh) mesh.userData.wallRole = role;
  }
}

// ---------------------------------------------------------------- furniture
function chair(x, z, ry, mat = M.fabricBlue, parent = root) {
  if (parent === root || parent?.name === "dwight-builder-desks") recBox(meta.chairs, "chair-" + meta.chairs.length, x, 0.44, z, 0.48, 0.88, 0.48, { seatY: 0.48, ry });
  const g = grp(x, 0, z, ry, parent);
  g.userData.furniture = "chair";
  g.userData.fx = x; g.userData.fz = z;
  cyl(0.035, 0.035, 0.36, M.charcoal, 0, 0.22, 0, g, 10);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leg = box(0.26, 0.03, 0.04, M.charcoal, Math.cos(a) * 0.13, 0.04, Math.sin(a) * 0.13, g);
    leg.rotation.y = -a;
  }
  box(0.46, 0.08, 0.44, mat, 0, 0.44, 0, g);
  // backrest on local -Z (behind sitter who faces +Z)
  box(0.40, 0.035, 0.38, M.charcoal, 0, 0.385, 0, g, true);
  box(0.44, 0.5, 0.07, mat, 0, 0.74, -0.22, g);
  box(0.035, 0.28, 0.025, M.charcoal, 0, 0.53, -0.265, g, true);
  return g;
}
function monitor(parent, x, y, z, ry = 0, w = 0.5) {
  const g = grp(x, y, z, ry, parent);
  const _wpos = new THREE.Vector3();
  g.updateMatrixWorld(true);
  // Defer world-space position extraction until end or compute from parent
  g.userData._isVerifyMonitor = true;
  // Compact CRT: retain the verified center and face direction.
  cyl(w*.28,w*.31,.025,M.charcoal,0,.0125,-.035,g,20);
  cyl(.10,.12,.075,M.beigeDark,0,.06,-.035,g,16);
  box(w,.355,.065,M.beige,0,.265,-.007,g);
  // One continuous tapered tube housing behind the front bezel.
  const f=[
    [-w*.47,.105,-.039],[w*.47,.105,-.039],[w*.47,.430,-.039],[-w*.47,.430,-.039]
  ];
  const r=[
    [-w*.28,.145,-.19],[w*.28,.145,-.19],[w*.28,.375,-.19],[-w*.28,.375,-.19]
  ];
  const faces=[
    [f[1],r[1],r[2],f[2]],
    [f[3],r[3],r[0],f[0]],
    [f[2],r[2],r[3],f[3]],
    [f[0],r[0],r[1],f[1]],
    [r[1],r[0],r[3],r[2]],
    [f[0],f[1],f[2],f[3]]
  ];
  const positions=[],uvs=[];
  for(const face of faces)for(const i of [0,1,2,0,2,3]){
    positions.push(...face[i]);
    uvs.push(...[[0,0],[1,0],[1,1],[0,1]][i]);
  }
  const rear=new THREE.BufferGeometry();
  rear.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  rear.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  rear.computeVertexNormals();
  const rearMesh=new THREE.Mesh(rear,M.beigeDark);
  rearMesh.castShadow=true;rearMesh.receiveShadow=true;
  g.add(rearMesh);
  box(w-.035,.285,.008,M.charcoal,0,.276,.028,g,false);
  equipmentFace(g,w-.056,.263,0,.276,.033,0,M.officeScreen);
  box(.055,.009,.004,M.beigeDark,-w*.08,.111,.028,g,false);
  box(.012,.009,.004,M.led,w/2-.035,.111,.028,g,false);
  for(let i=0;i<5;i++){
    const vent=box(w*.065,.004,.075,M.charcoal,(i-2)*w*.115,.407,-.108,g,false);
    vent.rotation.x=-Math.atan(.055/.151);
  }
  return g;
}
function keyboard(parent, x, y, z, ry = 0) {
  const g = grp(x, y, z, ry, parent);
  box(.40,.018,.14,M.beigeDark,0,.009,0,g);
  equipmentFace(g,.386,.128,0,.0185,0,1,M.paperEquipment,true);
  return g;
}
function mouse(parent,x,y,z) {
  box(.105,.005,.13,M.charcoal,x,y+.0025,z,parent,false);
  const m=new THREE.Mesh(new THREE.SphereGeometry(1,12,8),M.beige);
  m.scale.set(.027,.018,.041);m.position.set(x,y+.021,z);
  m.castShadow=true;m.receiveShadow=true;parent.add(m);
  box(.003,.003,.032,M.charcoal,x,y+.038,z-.018,parent,false);
}
function phone(parent, x, y, z, ry = 0) {
  const g = grp(x, y, z, ry, parent);
  box(.25,.035,.19,M.black,0,.0175,0,g);
  box(.25,.035,.185,M.charcoal,0,.046,0,g);
  equipmentFace(g,.155,.16,.035,.064,0,3,M.paperEquipment,true);
  // Handset sits along the left side of the base, with earpiece and mouthpiece.
  box(.038,.032,.17,M.black,-.091,.089,0,g);
  box(.058,.043,.052,M.black,-.091,.087,-.069,g);
  box(.058,.043,.052,M.black,-.091,.087,.069,g);
  return g;
}
function papers(parent, x, y, z, ry = 0) {
  const g=grp(x,y,z,ry,parent);
  box(.25,.008,.31,M.beigeDark,.006,.004,.005,g,false);
  box(.24,.012,.30,M.white,0,.014,0,g,false);
  equipmentFace(g,.232,.292,0,.0205,0,2,M.paperEquipment,true);
}
function mug(parent, x, y, z, mat = M.white) {
  cyl(.04,.035,.09,mat,x,y+.045,z,parent,14);
  cyl(.033,.033,.003,M.coffee,x,y+.091,z,parent,14);
  const handle=new THREE.Mesh(new THREE.TorusGeometry(.025,.008,6,12),mat);
  handle.position.set(x+.047,y+.047,z);
  handle.castShadow=true;handle.receiveShadow=true;parent.add(handle);
}
function tray(parent, x, y, z) {
  box(.26,.012,.34,M.charcoal,x,y+.006,z,parent,false);
  for(const side of [-1,1])box(.012,.055,.34,M.charcoal,x+side*.124,y+.032,z,parent,false);
  box(.26,.065,.012,M.charcoal,x,y+.035,z-.164,parent,false);
  box(.235,.025,.30,M.white,x,y+.025,z+.005,parent,false);
  equipmentFace(parent, .22,.28,x,y+.038,z+.005,2,M.paperEquipment,true);
}
// Desk whose sitter sits on local +Z side, facing -Z (toward local -Z).
// w = width across the sitter, d = depth.
function desk(x, z, ry, w = 1.5, d = 0.8, opts = {}, targetParent = root) {
  const isVert = Math.abs(Math.sin(ry)) > 0.5;
  const bw = isVert ? d : w;
  const bd = isVert ? w : d;
  recBox(meta.desks, opts.deskId || ("desk-" + meta.desks.length), x, 0.38, z, bw, 0.76, bd, { ry });
  const g = grp(x, 0, z, ry, targetParent);
  g.userData.furniture = "desk";
  g.userData.fx = x; g.userData.fz = z;
  box(w, 0.05, d, M.oak, 0, 0.735, 0, g);
  box(w - 0.035, 0.025, d - 0.035, M.oakDark, 0, 0.70, 0, g, true);
  box(0.04, 0.7, d - 0.06, M.oakDark, -w / 2 + 0.03, 0.35, 0, g);
  box(0.42, 0.68, d - 0.08, M.oakDark, w / 2 - 0.24, 0.34, 0, g);
  // Three drawer fronts with metal pulls, facing the sitter.
  const drawerX = w / 2 - 0.24, drawerZ = (d - 0.08) / 2;
  for (let k = 0; k < 3; k++) {
    const y = 0.14 + k * 0.215;
    box(0.385, 0.195, 0.012, M.oak, drawerX, y, drawerZ + 0.006, g, true);
    box(0.13, 0.018, 0.025, M.metal, drawerX, y + 0.035, drawerZ + 0.024, g, true);
  }
  box(w - 0.1, 0.5, 0.03, M.oakDark, 0, 0.42, -d / 2 + 0.05, g);
  if (opts.monitor !== false) {
    // monitor toward the far side from sitter, screen faces +Z (the sitter)
    monitor(g, opts.monX ?? -0.05, 0.76, -d / 2 + 0.2, 0);
    keyboard(g, opts.monX ?? -0.05, 0.76, 0.08);
    mouse(g, (opts.monX ?? -0.05) + .28, .76, .09);
  }
  if (opts.phone === true) phone(g, -w / 2 + 0.2, 0.76, -0.05);
  if (opts.papers === true) papers(g, w / 2 - 0.42, 0.76, 0.12, 0.1);
  if (opts.mug) mug(g, w / 2 - 0.2, 0.76, -0.18, opts.mug === "red" ? M.red : M.white);
  if (opts.tray) tray(g, w / 2 - 0.2, 0.76, -0.2);
  if (opts.bobblehead) {
    const bob = grp(-w / 2 + 0.22, 0.76, -d / 2 + 0.18, 0, g);
    cyl(0.07, 0.08, 0.03, M.charcoal, 0, 0.015, 0, bob, 12);
    cyl(0.04, 0.05, 0.1, std(0xd8b25a), 0, 0.08, 0, bob, 10);
    const bh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), std(0xe8c39e));
    bh.position.y = 0.2;
    bob.add(bh);
  }
  return g;
}

function verticalDesk(x, z, sitterSide, opts = {}, targetParent = root) {
  // sitterSide +1 => sitter on +X facing -X; -1 => sitter on -X facing +X
  const ry = sitterSide > 0 ? -Math.PI / 2 : Math.PI / 2;
  return desk(x, z, ry, 1.55, 0.8, opts, targetParent);
}

// ---------------------------------------------------------------- top row rooms
// Elevator lobby + entry vestibule: x [-6.9,-4.75], z [-6.3,-3.75]
const LOBBY_R = -4.75, TOP_FRONT = -3.75;
// elevator doors
box(0.04, 2.1, 1.1, M.metal, -hW + 0.03, 1.05, -5.45, root, false);
box(0.05, 2.1, 0.03, M.charcoal, -hW + 0.05, 1.05, -5.45, root, false);
box(0.9, 0.02, 1.0, M.tile, -6.45, 0.012, -4.4, root, false);
// Brushed trim and call panel frame the existing elevator.
for (const z of [-6.035, -4.865]) box(.075, 2.18, .065, M.oakDark, -hW+.045, 1.09, z, root, true);
box(.075, .065, 1.235, M.oakDark, -hW+.045, 2.15, -5.45, root, true);
box(.035, .19, .105, M.charcoal, -hW+.035, 1.15, -4.70, root, true);
box(.015, .035, .035, M.white, -hW+.058, 1.18, -4.70, root, true);
box(.015, .035, .035, M.white, -hW+.058, 1.11, -4.70, root, true);
// double doors entry -> reception (glass)
box(1.06, 2.1, 0.03, M.glass, -5.8, 1.05, TOP_FRONT, root, false);
box(0.03, 2.1, 0.03, M.frame, -5.8, 1.05, TOP_FRONT, root, false);

// Michael's office: x [-4.75,-1.75], z [-6.3,-3.75]; glass front facing bullpen (+Z), door
const MO_L = -4.75, MO_R = -1.75;
glassWall("x", MO_L, MO_R, TOP_FRONT, 2.4, [-3.0, -2.15]);
glassWall("z", -hD, TOP_FRONT, MO_R);
windowOnBack(-3.25, 2.2);
windowOnBack(-0.15, 2.3);
windowOnBack(3.65, 1.4);

// Michael's desk (cherry), on window side; Michael sits behind it facing +Z
box(1.9, 0.06, 0.85, M.cherry, -3.25, 0.75, -4.98);
box(1.8, 0.66, 0.05, M.cherry, -3.25, 0.38, -5.35);
box(0.45, 0.68, 0.78, M.cherry, -4.0, 0.35, -4.98);
box(0.45, 0.68, 0.78, M.cherry, -2.5, 0.35, -4.98);
// v37c: Michael faces (+0.969, +0.248); put his monitor and keyboard directly in front of him.
monitor(root, -2.583, 0.78, -5.336, -1.821, 0.46);
keyboard(root, -2.851, 0.78, -5.405, -1.821);
phone(root, -2.6, 0.78, -5.08, -1.821);
// World's Best Boss mug
const wbbTex = textTex(128, 64, (c) => { c.fillStyle = "#111"; c.fillRect(0, 0, 128, 64); c.fillStyle = "#fff"; c.font = "bold 17px sans-serif"; c.textAlign = "center"; c.fillText("WORLD'S", 64, 27); c.fillText("BEST BOSS", 64, 50); });
cyl(0.045, 0.04, 0.1, new THREE.MeshStandardMaterial({ map: wbbTex, roughness: 0.4 }), -2.95, 0.83, -4.75, root, 16);
chair(-3.3, -5.52, 0, M.charcoal); // Michael's chair behind him (clear of north wall)
// credenza on side wall
box(0.5, 0.72, 1.5, M.cherry, -4.45, 0.36, -5.0);
// Compact desktop printer on Michael's credenza.
const credenzaPrinter = grp(-4.45, .72, -5.3, Math.PI / 2);
box(.40, .17, .32, M.beigeDark, 0, .085, 0, credenzaPrinter);
box(.41, .035, .33, M.beige, 0, .187, 0, credenzaPrinter);
box(.29, .035, .008, M.charcoal, 0, .105, .164, credenzaPrinter, false);
box(.25, .008, .12, M.white, 0, .09, .20, credenzaPrinter, false);
box(.27, .012, .20, M.white, 0, .211, -.035, credenzaPrinter, false);
box(.012, .012, .006, M.led, .16, .14, .164, credenzaPrinter, false);
const credenzaFiles = grp(-4.45, .72, -4.63);
for (let i = 0; i < 3; i++) {
  box(.30, .065, .20, [M.beige, M.white, M.beige][i], 0, .033 + i * .068, 0, credenzaFiles);
  box(.012, .035, .12, M.beigeDark, .153, .033 + i * .068, 0, credenzaFiles, false);
}
// Dundie award shelf
box(0.5, 0.04, 0.9, M.oakDark, -2.0, 1.5, -6.0);

// ---------------------------------------------------------------- Dunder Mifflin wall landmark
const plaqueTex = textTex(512, 256, (c) => {
  c.fillStyle = "#5a3a22"; c.fillRect(0, 0, 512, 256);
  c.fillStyle = "#1f4d36"; c.fillRect(18, 18, 476, 220);
  c.strokeStyle = "#d8c27a"; c.lineWidth = 6; c.strokeRect(30, 30, 452, 196);
  c.fillStyle = "#f4efe2"; c.textAlign = "center";
  c.font = "bold 62px Georgia, serif"; c.fillText("DUNDER", 256, 100);
  c.fillText("MIFFLIN", 256, 165);
  c.font = "bold 26px Georgia, serif"; c.fillText("PAPER COMPANY", 256, 208);
});
box(0.05, 1.05, 1.95, M.oakDark, -hW + 0.03, 1.62, -1.55);
plane(1.85, 0.95, plaqueTex, -hW + 0.065, 1.62, -1.55, Math.PI / 2);

// ---------------------------------------------------------------- Creed's desk (bottom)
// Creed sits at (0.62, 4.35) facing +X toward his monitor; holds his single red pen in hand.
verticalDesk(1.35, 4.35, -1, { deskId: "desk-creed", mug: "white", papers: true, tray: true });
chair(0.48, 4.35, Math.PI / 2, M.fabricBlue);

// Record Michael's cherry desk as a desk collider
recBox(meta.desks, "desk-michael", -3.25, 0.39, -4.98, 1.9, 0.78, 0.85);

function collectMonitors() {
  meta.monitors.length = 0;
  root.updateMatrixWorld(true);
  const _mp = new THREE.Vector3();
  root.traverse((o) => {
    if (o.userData && o.userData._isVerifyMonitor) {
      o.getWorldPosition(_mp);
      meta.monitors.push({
        id: "mon-" + meta.monitors.length,
        minX: _mp.x - 0.25, maxX: _mp.x + 0.25,
        minY: _mp.y, maxY: _mp.y + 0.45,
        minZ: _mp.z - 0.25, maxZ: _mp.z + 0.25,
      });
    }
  });
}

// v36.1: ceiling removed entirely. No tiles, fluorescent panels, or roof in any mode.
studio._scrantonCeiling = null;

// Dynamic Dwight builder desks: 0 desks when idle (open karate/parkour floor), N desks for N active builders.
// Mount on studio.root (not architectureGroup) so batchStaticGroup never detaches dynamic desks.
collectMonitors();
const baseDesks = meta.desks.slice();
const baseChairs = meta.chairs.slice();
const baseMonitors = meta.monitors.slice();
if (studio._dwightDeskGroup && studio._dwightDeskGroup.parent) {
  studio._dwightDeskGroup.parent.remove(studio._dwightDeskGroup);
}
const dwightDeskGroup = new THREE.Group();
dwightDeskGroup.name = "dwight-builder-desks";
dwightDeskGroup.position.set(ox, 0, oz);
studio.root.add(dwightDeskGroup);
studio._dwightDeskGroup = dwightDeskGroup;

let groundingMesh = null;
function rebuildGrounding() {
  if (studio._scrantonGrounding && studio._scrantonGrounding.parent) {
    studio._scrantonGrounding.parent.remove(studio._scrantonGrounding);
    studio._scrantonGrounding.geometry?.dispose?.();
    studio._scrantonGrounding = null;
  }
  const positions = [], normals = [], uvs = [], indices = [];
  function add(points, coords) {
    const base = positions.length / 3;
    points.forEach(([x, z], i) => {
      positions.push(x, .009, z);
      normals.push(0, 1, 0);
      uvs.push(...coords[i]);
    });
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  function quad(cx, cz, w, d) {
    const x0 = Math.max(-hW, cx - w / 2), x1 = Math.min(hW, cx + w / 2);
    const z0 = Math.max(-hD, cz - d / 2), z1 = Math.min(hD, cz + d / 2);
    const points = [[x0,z0],[x0,z1],[x1,z1],[x1,z0]];
    add(points, points.map(([x,z]) => [
      .005 + .49 * (x - (cx-w/2)) / w,
      .005 + .99 * (z - (cz-d/2)) / d,
    ]));
  }
  for (const d of meta.desks) {
    quad((d.minX+d.maxX)/2-ox+.035, (d.minZ+d.maxZ)/2-oz+.035,
      d.maxX-d.minX+.30, d.maxZ-d.minZ+.30);
  }
  add([[-hW,-hD],[-hW,-hD+.7],[hW,-hD+.7],[hW,-hD]],
      [[.505,.1],[.995,.1],[.995,.9],[.505,.9]]);
  add([[-hW,-hD],[-hW,hD],[-hW+.7,hD],[-hW+.7,-hD]],
      [[.505,.1],[.505,.9],[.995,.9],[.995,.1]]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  const shade = new THREE.Mesh(geo, finish.shadeMaterial);
  shade.name = "scranton-furniture-grounding";
  shade.renderOrder = 2;
  shade.raycast = () => {};
  shade.position.set(ox, 0, oz);
  studio.root.add(shade);
  studio._scrantonGrounding = shade;
}

studio._syncDwightDesks = (count) => {
  const n = Math.max(0, Math.min(MAX_DWIGHTS, count | 0));
  while (dwightDeskGroup.children.length) dwightDeskGroup.remove(dwightDeskGroup.children[0]);
  meta.desks.length = 0;
  meta.desks.push(...baseDesks);
  meta.chairs.length = 0;
  meta.chairs.push(...baseChairs);
  for (let i = 0; i < n; i++) {
    const slot = DWIGHT_DESK_SLOTS[i];
    verticalDesk(slot.deskX, slot.deskZ, -1, {
      deskId: "desk-dwight-" + (i + 1),
      mug: i % 2 === 0 ? "white" : null,
      papers: true,
      phone: i === 0,
      bobblehead: i === 0,
    }, dwightDeskGroup);
    chair(slot.chairX, slot.chairZ, slot.yaw, M.fabricBlue, dwightDeskGroup);
  }
  meta.monitors.length = 0;
  meta.monitors.push(...baseMonitors);
  dwightDeskGroup.updateMatrixWorld(true);
  const _dmp = new THREE.Vector3();
  dwightDeskGroup.traverse((o) => {
    if (o.userData && o.userData._isVerifyMonitor) {
      o.getWorldPosition(_dmp);
      meta.monitors.push({
        id: "mon-" + meta.monitors.length,
        minX: _dmp.x - 0.25, maxX: _dmp.x + 0.25,
        minY: _dmp.y, maxY: _dmp.y + 0.45,
        minZ: _dmp.z - 0.25, maxZ: _dmp.z + 0.25,
      });
    }
  });
  rebuildGrounding();
};

rebuildGrounding();

}
