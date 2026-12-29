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
  if (parent === root) recBox(meta.chairs, "chair-" + meta.chairs.length, x, 0.44, z, 0.48, 0.88, 0.48, { seatY: 0.48, ry });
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
function plant(x, z, s = 1) {
  cyl(0.2 * s, 0.16 * s, 0.34 * s, M.pot, x, 0.17 * s, z);
  const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.36 * s, 1), M.plant);
  f.position.set(x, 0.62 * s, z); f.castShadow = true; root.add(f);
}
// Desk whose sitter sits on local +Z side, facing -Z (toward local -Z).
// w = width across the sitter, d = depth.
function desk(x, z, ry, w = 1.5, d = 0.8, opts = {}) {
  const isVert = Math.abs(Math.sin(ry)) > 0.5;
  const bw = isVert ? d : w;
  const bd = isVert ? w : d;
  recBox(meta.desks, "desk-" + meta.desks.length, x, 0.38, z, bw, 0.76, bd, { ry });
  const g = grp(x, 0, z, ry);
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
  return g;
}
function partition(x1, z1, x2, z2, h = 0.62) {
  const L = Math.hypot(x2 - x1, z2 - z1);
  const g = grp((x1 + x2) / 2, 0, (z1 + z2) / 2, Math.atan2(-(z2 - z1), x2 - x1));
  g.userData.furniture = "partition";
  box(L, h, 0.06, M.divider, 0, h / 2, 0, g);
  box(L + 0.02, 0.035, 0.08, M.dividerTrim, 0, h + 0.015, 0, g);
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
const MO_L = -4.75, MO_R = -1.75, CF_R = 1.45;
glassWall("x", MO_L, MO_R, TOP_FRONT, 2.4, [-3.0, -2.15]);
glassWall("z", -hD, TOP_FRONT, MO_R);
windowOnBack(-3.25, 2.2);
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
const wbb = cyl(0.045, 0.04, 0.1, new THREE.MeshStandardMaterial({ map: wbbTex, roughness: 0.4 }), -2.95, 0.83, -4.75, root, 16);
chair(-3.3, -5.52, 0, M.charcoal); // Michael's chair behind him (clear of north wall)
chair(-3.75, -4.32, Math.PI, M.fabric); // guest chairs
chair(-2.8, -4.32, Math.PI, M.fabric);
// credenza on side wall
box(0.5, 0.72, 1.5, M.cherry, -4.45, 0.36, -5.0);
// Compact desktop printer replaces the plain block on Michael's credenza.
const credenzaPrinter=grp(-4.45,.72,-5.3,Math.PI/2);
box(.40,.17,.32,M.beigeDark,0,.085,0,credenzaPrinter);
box(.41,.035,.33,M.beige,0,.187,0,credenzaPrinter);
box(.29,.035,.008,M.charcoal,0,.105,.164,credenzaPrinter,false);
box(.25,.008,.12,M.white,0,.09,.20,credenzaPrinter,false);
box(.27,.012,.20,M.white,0,.211,-.035,credenzaPrinter,false);
box(.012,.012,.006,M.led,.16,.14,.164,credenzaPrinter,false);
const credenzaFiles=grp(-4.45,.72,-4.63);
for(let i=0;i<3;i++){
  box(.30,.065,.20,[M.beige,M.white,M.beige][i],0,.033+i*.068,0,credenzaFiles);
  box(.012,.035,.12,M.beigeDark,.153,.033+i*.068,0,credenzaFiles,false);
}
// Dundie award shelf hint
box(0.5, 0.04, 0.9, M.oakDark, -2.0, 1.5, -6.0);

// Conference room: x [-1.75, 1.45]
glassWall("x", MO_R, CF_R, TOP_FRONT, 2.4, [-1.45, -0.65]);
glassWall("z", -hD, TOP_FRONT, CF_R);
windowOnBack(-0.15, 2.3);
box(2.3, 0.06, 0.95, M.oak, -0.15, 0.74, -5.05);
for (const lx of [-1.0, 0.7]) box(0.08, 0.7, 0.7, M.oakDark, lx, 0.35, -5.05);
for (const cx of [-1.0, -0.15, 0.7]) { chair(cx, -5.85, 0, M.charcoal); chair(cx, -4.25, Math.PI, M.charcoal); }
chair(-1.6, -5.05, -Math.PI / 2, M.charcoal); chair(1.25, -5.05, Math.PI / 2, M.charcoal);
// whiteboard on right wall
const wbTex = textTex(256, 160, (c) => { c.fillStyle = "#fbfbf8"; c.fillRect(0, 0, 256, 160); c.strokeStyle = "#c33"; c.lineWidth = 4; c.beginPath(); c.moveTo(30, 120); c.lineTo(90, 80); c.lineTo(150, 95); c.lineTo(220, 40); c.stroke(); c.strokeStyle = "#36c"; c.beginPath(); c.moveTo(30, 60); c.lineTo(220, 70); c.stroke(); });
box(0.04, 0.95, 1.5, M.frame, CF_R - 0.05, 1.55, -5.1);
plane(1.42, 0.87, wbTex, CF_R - 0.08, 1.55, -5.1, -Math.PI / 2);

// Break room: x [2.75, 4.55]... top-right, left of annex? Blueprint: break room top right, annex below it on far right.
const ANNEX_L = 4.55;
windowOnBack(3.65, 1.2);
// v37a: removed stray break-room table, chairs, and tall red cabinet/vending box.

// Annex: far right column x [4.55, 6.9], z [-6.3, 6.3]
// East window pane sat in the cutaway opening and read as a freestanding whiteboard (item 7). Removed.
// annex desks (stubs)
desk(5.75, -3.9, Math.PI, 1.4, 0.75, { mug: "white" });
chair(5.75, -4.6, 0, M.fabricBlue);
desk(5.75, 0.2, -Math.PI / 2, 1.3, 0.75);
chair(6.45, 0.2, -Math.PI / 2, M.fabricBlue);
desk(5.75, 4.3, Math.PI / 2, 1.3, 0.75);
chair(5.05, 4.3, Math.PI / 2, M.fabricBlue);

// ---------------------------------------------------------------- reception
// Curved desk: opening faces -X (left wall / Pam inside), bulge toward +X (bullpen)
const RC = { x: -5.75, z: -1.55 };
function arcBand(cx, cz, r0, r1, a0, a1, h, y, mat) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r1, a0, a1, false);
  s.absarc(0, 0, r0, a1, a0, true);
  const geo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 48 });
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat);
  m.position.set(cx, y, cz);
  m.castShadow = true; m.receiveShadow = true;
  root.add(m);
  return m;
}
// angles: shape Y maps to -Z after rotateX. Use angles so arc spans the right side.
// Extrude shape is in XY, rotateX(-90): (x, y) -> (x, 0, -y). So angle a -> (cos a, -sin a) in XZ.
// Right side (+X) is angle 0. Span from -80deg to +80deg covers the bulge to +X.
const A0 = THREE.MathUtils.degToRad(-78), A1 = THREE.MathUtils.degToRad(78);
arcBand(RC.x, RC.z, 1.02, 1.2, A0, A1, 0.74, 0, M.oakDark);        // front panel
arcBand(RC.x, RC.z, 0.62, 1.02, A0, A1, 0.72, 0, M.oak);            // work surface
arcBand(RC.x, RC.z, 1.0, 1.26, A0, A1, 0.05, 1.02, M.oakLight);     // raised counter lip
arcBand(RC.x, RC.z, 1.0, 1.2, A0, A1, 0.28, 0.74, M.oakDark);       // counter riser
// returns at both ends of the curve, running back toward the left wall
for (const s of [-1, 1]) {
  const ang = s < 0 ? A0 : A1;
  const ex = RC.x + Math.cos(ang) * 0.92, ez = RC.z - Math.sin(ang) * 0.92;
  const g = grp(ex - 0.42, 0, ez, 0);
  box(0.86, 0.72, 0.5, M.oak, 0, 0.36, 0, g);
  box(0.9, 0.05, 0.56, M.oakLight, 0, 1.045, 0, g);
}
// Pam's workstation: Pam sits inside the curve at x ~ -5.95, facing +X.
// Work surface top is y=0.72 between r 0.62 and 1.02 -> x from -5.13 to -4.73 at z = RC.z.
const PAM = { x: -5.78, z: RC.z };
// monitor directly in front of Pam, screen facing her (-X)
monitor(root, -4.98, 0.72, RC.z + 0.02, -Math.PI / 2, 0.46);
keyboard(root, -5.32, 0.72, RC.z + 0.02, -Math.PI / 2);
phone(root, -5.25, 0.72, RC.z - 0.42, -Math.PI / 2);
papers(root, -5.3, 0.72, RC.z + 0.38, 0.2);
// candy dish on the raised counter
cyl(0.13, 0.08, 0.1, new THREE.MeshStandardMaterial({ color: 0xdff1f7, transparent: true, opacity: 0.55, roughness: 0.1 }), RC.x + 1.12, 1.12, RC.z + 0.35, root, 20);
for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), [M.red, M.candy, M.fabricBlue][i % 3]); s.position.set(RC.x + 1.12 + Math.cos(i) * 0.06, 1.17, RC.z + 0.35 + Math.sin(i * 2) * 0.06); root.add(s); }
// Pam's chair behind her (toward left wall / entrance side)
chair(PAM.x - 0.12, PAM.z, Math.PI / 2, M.fabricBlue, root, false);
// waiting chairs along left wall
for (const z of [-2.75, -2.1, -0.95, -0.3]) {
  const g = grp(-hW + 0.36, 0, z, Math.PI / 2);
  box(0.5, 0.08, 0.48, M.fabric, 0, 0.42, 0, g);
  box(0.5, 0.5, 0.07, M.fabric, 0, 0.7, -0.22, g);
  for (const [lx, lz] of [[-0.2, -0.18], [0.2, -0.18], [-0.2, 0.18], [0.2, 0.18]]) box(0.04, 0.4, 0.04, M.metal, lx, 0.2, lz, g);
}
// Dunder Mifflin plaque on left wall above waiting area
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

// copier between reception and accounting
// Multifunction office copier; local +Z faces the bullpen.
const copier = grp(-6.25, 0, 0.95, Math.PI / 2);
box(.64,.08,.68,M.charcoal,0,.04,0,copier);
box(.68,.62,.73,M.beige,0,.39,0,copier);
for(let i=0;i<3;i++){
  const y=.18+i*.19;
  box(.62,.17,.018,M.beigeDark,0,y,.373,copier,false);
  box(.22,.025,.025,M.charcoal,0,y+.035,.39,copier,false);
  box(.07,.028,.006,M.white,-.22,y+.005,.385,copier,false);
}
box(.64,.08,.70,M.charcoal,0,.75,0,copier);
box(.40,.012,.32,M.white,0,.797,.12,copier,false);
for(const side of [-1,1])box(.10,.25,.70,M.beigeDark,side*.28,.86,0,copier);
box(.46,.25,.20,M.charcoal,0,.86,-.25,copier);
box(.70,.13,.75,M.beige,0,1.035,0,copier);
box(.60,.07,.57,M.beigeDark,0,1.135,-.055,copier);
box(.48,.025,.35,M.charcoal,0,1.182,-.06,copier,false);
const feeder=box(.40,.012,.29,M.white,0,1.207,-.075,copier,false);
feeder.rotation.x=-.08;
box(.30,.045,.16,M.charcoal,.17,1.115,.315,copier);

box(.12,.008,.08,M.led,.11,1.141,.315,copier,false);
for(let i=0;i<3;i++)box(.023,.009,.035,M.white,.21+i*.032,1.141,.315,copier,false);
box(.50,.025,.05,M.beigeDark,0,.035,.36,copier,false);

// ---------------------------------------------------------------- sales clumps
// Jim & Dwight clump — clear 1.40m aisle in front of Michael's/Conference glass wall (z = -3.75)
const JD = { x: -1.55 };
// Jim's desk: horizontal, Jim sits on -Z side (z = -2.35) facing +Z (down toward his monitor & Dwight)
desk(JD.x, -1.65, Math.PI, 2.3, 0.8, { mug: "white", tray: true });
chair(JD.x, -2.35, 0, M.fabricBlue, root, false); // Jim GLB includes chair
function verticalDesk(x, z, sitterSide, opts = {}) {
  // sitterSide +1 => sitter on +X facing -X; -1 => sitter on -X facing +X
  const ry = sitterSide > 0 ? -Math.PI / 2 : Math.PI / 2;
  return desk(x, z, ry, 1.7, 0.8, opts);
}
verticalDesk(JD.x - 0.62, -0.25, -1, { monitor: true });   // empty sales desk (later Pam)
verticalDesk(JD.x + 0.62, -0.25, +1, { mug: "white" });    // Dwight
chair(JD.x - 1.34, -0.25, Math.PI / 2, M.fabricBlue);      // empty seat facing +X
chair(JD.x + 1.34, -0.25, -Math.PI / 2, M.fabricBlue);     // Dwight's chair facing -X
// low dividers: between Jim's desk and lower pair, and between the lower pair
// Dwight's bobblehead
const bob = grp(JD.x + 0.62, 0.76, 0.38);
cyl(0.07, 0.08, 0.03, M.charcoal, 0, 0.015, 0, bob, 12);
cyl(0.04, 0.05, 0.1, std(0xd8b25a), 0, 0.08, 0, bob, 10);
const bh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), std(0xe8c39e)); bob.add(bh); bh.position.y = 0.2;

// Phyllis & Stanley clump, to the right of Jim & Dwight
const PS = { x: 2.30 };
desk(PS.x, -1.65, Math.PI, 2.3, 0.8, { monitor: true });  // Andy's desk (season 4+), empty
chair(PS.x, -2.35, 0, M.fabricBlue);
verticalDesk(PS.x - 0.62, -0.25, -1, { mug: "red" });     // Phyllis (left) sits at x=0.96 facing +X
verticalDesk(PS.x + 0.62, -0.25, +1, { mug: "white" });   // Stanley (right) sits at x=3.64 facing -X
chair(PS.x - 1.34, -0.25, Math.PI / 2, M.fabricBlue, root, false);     // Phyllis GLB includes chair
chair(PS.x + 1.34, -0.25, -Math.PI / 2, M.fabricBlue, root, false);    // Stanley GLB includes chair

// ---------------------------------------------------------------- accounting (bottom-left)
// Canonical blueprint: horizontal half-wall separates Reception/Copier from Accounting (z = 1.45).
// Angela top horizontal desk facing down (+Z), Kevin bottom horizontal desk facing up (-Z),
// Oscar right vertical desk directly abutting Angela & Kevin's right end, facing left (-X).
solidWall("x", -hW, -3.95, 1.45, 1.08, 0.12, M.wall, null, "accounting-half-wall");
desk(-5.55, 2.75, Math.PI, 1.8, 0.78, { mug: "white" });   // Angela sits at (-5.55, 2.10) facing +Z
chair(-5.55, 2.10, 0, M.fabricBlue, root, false);                       // Angela GLB includes chair
desk(-5.55, 3.95, 0, 1.8, 0.78, { mug: "red" });           // Kevin sits at (-5.55, 4.60) facing -Z
chair(-5.55, 4.60, Math.PI, M.fabricBlue, root, false);                 // Kevin GLB includes chair
verticalDesk(-4.22, 3.35, +1, { mug: "white" });           // Oscar sits at (-3.55, 3.35) facing -X
chair(-3.55, 3.35, -Math.PI / 2, M.fabricBlue, root, false);            // Oscar GLB includes chair
// File cabinets along back/south wall of accounting (clear of Kevin's chair)
for (const x of [-6.3]) {
  box(0.68, 1.20, 0.48, M.cabinet, x, 0.60, 5.75);
  for (let k = 0; k < 4; k++) box(0.6, 0.02, 0.01, M.charcoal, x, 0.2 + k * 0.28, 5.50, root, false);
}

// ---------------------------------------------------------------- Meredith & Creed (bottom)
// Meredith & Ryan pair: Meredith sits on left (-2.60, 4.35) facing +X toward Ryan's desk
verticalDesk(-1.90, 4.35, -1, { mug: "white" });
verticalDesk(-0.70, 4.35, +1, { monitor: true, papers: true });
chair(-2.60, 4.35, Math.PI / 2, M.fabricBlue, root, false);             // Meredith GLB includes chair
chair(0.02, 4.35, -Math.PI / 2, M.fabricBlue);             // Ryan chair facing -X

// Creed & Devin pair: Creed sits at (0.62, 4.35) facing +X toward his monitor & Devin's desk
verticalDesk(1.35, 4.35, -1, { mug: "white", papers: true, tray: true });
verticalDesk(2.55, 4.35, +1, { monitor: true, papers: true, mug: "white" });
chair(0.48, 4.35, Math.PI / 2, M.fabricBlue);             // Creed sits in this chair, facing +X toward his monitor
chair(3.26, 4.35, -Math.PI / 2, M.fabricBlue);             // Partner (Devin) chair across from Creed
// v39: no desk pen; Creed holds the single red pen in his hand.

// ---------------------------------------------------------------- kitchen & restrooms
// v37b: subtle low-profile Kitchen & Break Room floor zone along east wall (no empty void, no tall clutter)
// v37c: low-profile kitchenette — warm floor patch close to carpet tone, short counter with sink, under-counter fridge, bistro table.
const kitchenTileMat = std(0xffffff, 0.9, {map:canvasTexture(256,256,(c,w,h)=>{
  c.fillStyle="#aaa69b";c.fillRect(0,0,w,h);
  c.fillStyle="#c5c0b2";c.fillRect(3,3,w-6,h-6);
},8,20)});
// Keep the kitchen floor subdued and close to the surrounding carpet.
kitchenTileMat.color.set(0xb5b7b4);
const kitchenFloor = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 5.2), kitchenTileMat);
kitchenFloor.rotation.x = -Math.PI / 2;
kitchenFloor.position.set(5.7, 0.006, 0.9);
kitchenFloor.receiveShadow = true;
root.add(kitchenFloor);
// Short counter run against the east wall
box(0.58, 0.86, 2.2, M.oakLight, 6.56, 0.43, -0.6);
box(0.62, 0.04, 2.26, M.counter, 6.55, 0.88, -0.6);
// Sink basin + faucet
box(.42,.014,.48,M.metal,6.52,.907,-.25);
box(.34,.006,.39,M.charcoal,6.52,.916,-.25,root,false);
box(.30,.005,.35,M.gray,6.52,.920,-.25,root,false);
cyl(.025,.025,.004,M.charcoal,6.52,.924,-.25,root,12);
cyl(.032,.032,.018,M.metal,6.76,.909,-.25,root,12);
cyl(.014,.014,.20,M.metal,6.76,1.009,-.25,root,10);
box(.19,.026,.026,M.metal,6.675,1.105,-.25);
cyl(.014,.014,.06,M.metal,6.59,1.078,-.25,root,10);
box(.035,.025,.10,M.metal,6.76,.94,-.12,root,false);

// Coffee maker and glass-like carafe on the existing counter.
const coffeeMaker=grp(6.54,.90,-1.35,-Math.PI/2);
box(.23,.025,.23,M.charcoal,0,.0125,0,coffeeMaker);
box(.23,.29,.065,M.charcoal,0,.17,-.082,coffeeMaker);
box(.23,.055,.23,M.black,0,.29,0,coffeeMaker);
cyl(.065,.072,.15,M.coffee,0,.102,.025,coffeeMaker,16);
cyl(.066,.066,.018,M.black,0,.184,.025,coffeeMaker,16);
cyl(.058,.058,.055,M.gray,0,.23,.025,coffeeMaker,12);
box(.025,.09,.035,M.black,.087,.11,.025,coffeeMaker);
box(.018,.012,.008,M.led,.075,.285,.117,coffeeMaker,false);
mug(root,6.36,.90,-1.13);
mug(root,6.40,.90,-.98,M.red);

// A single neat stack of plates at the other end of the counter.
for(let i=0;i<3;i++)cyl(.115,.10,.012,M.white,6.56,.908+i*.014,.32,root,20);
// Cabinet doors and handles on the existing kitchen counter.
for (let k = 0; k < 4; k++) {
  const z = -1.425 + k * .55;
  box(.012, .69, .012, M.oakDark, 6.264, .43, z + .275, root, true);
  box(.025, .018, .15, M.metal, 6.25, .70, z + (k % 2 ? -.12 : .12), root, true);
}
// Under-counter height fridge beside the counter (low, 0.9m)
box(0.58, 0.90, 0.62, M.white, 6.56, 0.45, 0.86);
box(.018,.035,.58,M.charcoal,6.265,.035,.86,root,false);
box(.022,.012,.60,M.gray,6.262,.64,.86,root,false);
box(.035,.17,.025,M.metal,6.245,.76,.62,root,false);
box(.035,.32,.025,M.metal,6.245,.43,.62,root,false);

// Bistro table + 2 muted chairs
cyl(0.42, 0.42, 0.035, M.oakLight, 5.35, 0.72, 2.55);
cyl(0.045, 0.045, 0.70, M.metal, 5.35, 0.35, 2.55);
chair(5.35, 1.92, 0, M.fabric);
chair(5.35, 3.18, Math.PI, M.fabric);
// Darryl's office (added later) along bottom wall - low stub

// wall art: watercolor + bulletin on back? place on left wall near accounting
box(0.04, 0.7, 1.0, M.oakDark, -hW + 0.03, 1.7, 2.6);
// Record Michael's cherry desk and Reception counter as desk colliders
recBox(meta.desks, "desk-michael", -3.25, 0.39, -4.98, 1.9, 0.78, 0.85);
recBox(meta.desks, "desk-reception-curve", RC.x + 0.78, 0.52, RC.z, 0.72, 1.05, 2.2);
// Collect all monitor world positions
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

// v36.1: ceiling removed entirely. No tiles, fluorescent panels, or roof in any mode.
studio._scrantonCeiling = null;

// v37 furniture declutter: keep occupied blueprint desks and landmarks only.
(function declutterFurniture() {
  const dropDesks = [
    [5.75, -3.9], [5.75, 0.2], [5.75, 4.3],
    [JD.x - 0.62, -0.25],
    [PS.x, -1.65],
    [-0.70, 4.35],
    [2.55, 4.35],
  ];
  const dropChairs = [
    [5.75, -4.6], [6.45, 0.2], [5.05, 4.3],
    [JD.x - 1.34, -0.25],
    [PS.x, -2.35],
    [0.02, 4.35],
    [3.26, 4.35],
    [0.62, 4.98],
    [-3.75, -4.32], [-2.8, -4.32],
  ];
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.18;
  root.traverse((o) => {
    const kind = o.userData && o.userData.furniture;
    if (!kind) return;
    const pt = [o.userData.fx, o.userData.fz];
    const list = kind === "desk" ? dropDesks : dropChairs;
    if (list.some((d) => near(pt, d))) {
      o.visible = false;
      o.userData.decluttered = true;
    }
  });
  // plants
  root.traverse((o) => {
    if (o.geometry && o.geometry.type === "IcosahedronGeometry") o.visible = false;
  });
  root.traverse((o) => {
    if (o.userData && o.userData.furniture === "partition") o.visible = false;
  });
  // Keep one accounting file cabinet; hide the duplicate pair.
  const cabKeep = [];
  root.children.forEach((o) => {
    if (!o.isMesh || !o.geometry || o.geometry.type !== "BoxGeometry") return;
    const pr = o.geometry.parameters || {};
    if (Math.abs((pr.width || 0) - 0.68) < 0.01 && Math.abs((pr.height || 0) - 1.20) < 0.01 && Math.abs(o.position.z - 5.75) < 0.05) {
      cabKeep.push(o);
    }
  });
  cabKeep.slice(1).forEach((o) => { o.visible = false; });
  // waiting-room chairs along the left wall
  root.children.forEach((o) => {
    if (o.isGroup && Math.abs(o.position.x - (-hW + 0.36)) < 0.05 && o.position.z < 0 && o.position.z > -3.1) o.visible = false;
  });
  meta.desks = meta.desks.filter((d) => {
    const cx = (d.minX + d.maxX) / 2 - ox;
    const cz = (d.minZ + d.maxZ) / 2 - oz;
    return !dropDesks.some((p) => near([cx, cz], p));
  });
  meta.chairs = meta.chairs.filter((d) => {
    const cx = (d.minX + d.maxX) / 2 - ox;
    const cz = (d.minZ + d.maxZ) / 2 - oz;
    return !dropChairs.some((p) => near([cx, cz], p));
  });
  studio._furnitureDeclutter = { dropDesks: dropDesks.length, dropChairs: dropChairs.length };
})();



// v44: soft grounding beneath existing furniture and along the perimeter walls.
(function addGrounding() {
  const positions = [], normals = [], uvs = [], indices = [];
  // Corners follow upward-facing winding: near/left convention is checked below.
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
  quad(-.15,-5.05,2.7,1.35);
  quad(RC.x+.65,RC.z,1.35,2.9);
  quad(-6.25,.95,1.15,1.1);
  quad(-6.3,5.75,1.05,.85);
  quad(6.53,-.32,1.02,3.55);
  quad(-5.425,1.45,3.35,.52);
  add([[-hW,-hD],[-hW,-hD+.7],[hW,-hD+.7],[hW,-hD]],
      [[.505,.1],[.995,.1],[.995,.9],[.505,.9]]);
  add([[-hW,-hD],[-hW,hD],[-hW+.7,hD],[-hW+.7,-hD]],
      [[.505,.1],[.505,.9],[.995,.9],[.995,.1]]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  geo.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  const shade = new THREE.Mesh(geo,finish.shadeMaterial);
  shade.name = "scranton-furniture-grounding";
  shade.renderOrder = 2;
  shade.raycast = () => {};
  root.add(shade);
})();

}
