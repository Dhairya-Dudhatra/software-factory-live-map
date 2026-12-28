import * as THREE from "https://esm.sh/three@0.170.0";

let cache = null;

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvasTexture(w, h, draw, repeat = false) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  return t;
}

function skyline(ctx, w, h, variant) {
  const rnd = seeded(variant ? 917 : 412);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#527f9f");
  sky.addColorStop(0.30, "#83aac0");
  sky.addColorStop(0.60, "#c4d3d3");
  sky.addColorStop(0.78, "#eee3cf");
  sky.addColorStop(1, "#d8d5c9");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const glow = ctx.createRadialGradient(w * 0.72, h * 0.65, 10, w * 0.72, h * 0.65, w * 0.48);
  glow.addColorStop(0, "rgba(255,241,211,0.65)");
  glow.addColorStop(1, "rgba(255,241,211,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Soft, elongated daylight clouds.
  for (let i = 0; i < 34; i++) {
    const x = rnd() * w;
    const y = h * (0.08 + rnd() * 0.43);
    const rx = 90 + rnd() * 260;
    const ry = 9 + rnd() * 25;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, "rgba(255,252,242,0.30)");
    g.addColorStop(1, "rgba(255,252,242,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  }

  function building(x, top, bw, base, color, side, detail) {
    ctx.fillStyle = color;
    ctx.fillRect(x, top, bw, h - top);
    ctx.fillStyle = side;
    ctx.fillRect(x + bw * 0.72, top, bw * 0.28, h - top);
    if (detail > 0) {
      const stepX = detail === 1 ? 9 : 8;
      const stepY = detail === 1 ? 12 : 11;
      for (let y = top + 9; y < h; y += stepY) {
        for (let xx = x + 5; xx < x + bw - 5; xx += stepX) {
          const r = rnd();
          const right = xx > x + bw * 0.72;
          if (r > 0.88) ctx.fillStyle = detail === 1 ? "rgba(244,226,190,0.38)" : "rgba(246,222,177,0.72)";
          else if (r > 0.55) ctx.fillStyle = right ? "rgba(220,231,230,0.13)" : "rgba(225,235,233,0.30)";
          else ctx.fillStyle = right ? "rgba(20,38,51,0.25)" : "rgba(25,46,59,0.17)";
          ctx.fillRect(xx, y, detail === 1 ? 4 : 4.5, detail === 1 ? 6 : 6.5);
        }
      }
      ctx.fillStyle = "rgba(255,250,235,0.25)";
      ctx.fillRect(x, top, bw, 2);
    }
    if (base) {
      ctx.fillStyle = side;
      ctx.fillRect(x + bw * 0.2, top - base, bw * 0.6, base);
    }
  }

  // Distant atmospheric towers.
  for (let x = -20; x < w;) {
    const bw = 28 + rnd() * 65;
    const top = h * (0.36 + rnd() * 0.25);
    building(x, top, bw, rnd() > 0.6 ? 16 : 0, "#a9b9bb", "#9eafb3", 0);
    x += bw + rnd() * 8;
  }

  function empire(cx, top, scale) {
    ctx.save();
    ctx.translate(cx, 0);
    ctx.scale(scale, 1);
    const tiers = [
      [150, 0.60], [116, 0.49], [88, 0.30], [68, 0.265], [46, 0.235], [28, 0.205], [15, 0.18]
    ];
    // Draw from the broad base upward; top is the spire tip.
    const baseTop = top;
    const levels = [
      { bw: 158, y: 510 },
      { bw: 122, y: 455 },
      { bw: 94, y: 405 },
      { bw: 72, y: 205 },
      { bw: 54, y: 170 },
      { bw: 36, y: 143 },
      { bw: 20, y: 112 },
    ];
    void tiers;
    ctx.fillStyle = "#596f7b";
    ctx.fillRect(-2.5, baseTop, 5, 130);
    ctx.fillRect(-6, baseTop + 55, 12, 8);
    for (const l of levels) {
      const y = baseTop + l.y - 100;
      const bw = l.bw;
      ctx.fillStyle = "#607782";
      ctx.fillRect(-bw / 2, y, bw, h);
      ctx.fillStyle = "#405968";
      ctx.fillRect(bw * 0.18, y, bw * 0.32, h);
      ctx.fillStyle = "#a0aaa6";
      ctx.fillRect(-bw / 2, y, bw, 4);
      for (let xx = -bw / 2 + 6; xx < bw / 2 - 3; xx += 8) {
        ctx.fillStyle = xx > bw * 0.18 ? "rgba(30,49,61,0.35)" : "rgba(218,222,209,0.38)";
        ctx.fillRect(xx, y + 8, 2.5, h - y);
      }
      for (let yy = y + 12; yy < h; yy += 12) {
        ctx.fillStyle = "rgba(65,84,91,0.35)";
        ctx.fillRect(-bw / 2, yy, bw, 2);
      }
    }
    ctx.restore();
  }

  function chrysler(cx, top, scale) {
    ctx.save();
    ctx.translate(cx, 0);
    ctx.scale(scale, 1);
    ctx.fillStyle = "#d4d8d0";
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.lineTo(-3, top + 125);
    ctx.lineTo(3, top + 125);
    ctx.closePath();
    ctx.fill();

    building(-48, top + 270, 96, 0, "#71858c", "#4e6571", 2);
    building(-37, top + 205, 74, 0, "#829397", "#566d77", 2);

    for (let i = 0; i < 5; i++) {
      const bw = 68 - i * 11;
      const bottom = top + 222 - i * 23;
      const peak = bottom - 48 + i * 2;
      ctx.fillStyle = i % 2 ? "#b8c2bf" : "#c9cec6";
      ctx.beginPath();
      ctx.moveTo(-bw / 2, bottom);
      ctx.quadraticCurveTo(-bw * 0.42, peak + 12, 0, peak);
      ctx.quadraticCurveTo(bw * 0.42, peak + 12, bw / 2, bottom);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#6e838b";
      for (let j = -2; j <= 2; j++) {
        const xx = j * bw * 0.16;
        ctx.beginPath();
        ctx.moveTo(xx, bottom - 17);
        ctx.lineTo(xx - 3.5, bottom - 5);
        ctx.lineTo(xx + 3.5, bottom - 5);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawLandmark(draw, cx, scale) {
    ctx.save();
    ctx.translate(cx, h * 0.70);
    ctx.scale(scale, 1.12);
    ctx.translate(-cx, -h * 0.70);
    draw();
    ctx.restore();
  }

  // Middle layer.
  const palette = [
    ["#718894", "#536d7b"],
    ["#87969a", "#627985"],
    ["#657f8d", "#486474"],
    ["#9a9d96", "#747f80"],
    ["#5d7786", "#435e70"],
    ["#7d8d91", "#5b717c"],
  ];
  for (let x = -30; x < w;) {
    const bw = 45 + rnd() * 85;
    const top = h * (0.43 + rnd() * 0.23);
    const p = palette[Math.floor(rnd() * palette.length)];
    building(x, top, bw, 0, p[0], p[1], 1);
    if (rnd() > 0.45) building(x + bw * 0.18, top - 25 - rnd() * 35, bw * 0.62, 0, p[0], p[1], 1);
    x += bw + 3 + rnd() * 12;
  }

  if (!variant) {
    drawLandmark(() => empire(w * 0.73, h * 0.06, 1.0), w * 0.73, 1.65);
    drawLandmark(() => chrysler(w * 0.20, h * 0.12, 1.0), w * 0.20, 1.55);
  } else {
    drawLandmark(() => chrysler(w * 0.62, h * 0.10, 1.0), w * 0.62, 1.65);
  }

  const haze = ctx.createLinearGradient(0, h * 0.48, 0, h * 0.88);
  haze.addColorStop(0, "rgba(235,231,218,0)");
  haze.addColorStop(0.65, "rgba(235,231,218,0.25)");
  haze.addColorStop(1, "rgba(225,224,213,0.42)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, w, h);

  // Nearer foreground blocks, lower so the landmarks remain readable.
  for (let x = -40; x < w;) {
    const bw = 65 + rnd() * 115;
    const top = h * (0.64 + rnd() * 0.18);
    const p = palette[Math.floor(rnd() * palette.length)];
    building(x, top, bw, 0, p[0], p[1], 2);
    if (rnd() > 0.5) {
      ctx.fillStyle = p[1];
      ctx.fillRect(x + bw * 0.22, top - 18, bw * 0.5, 18);
      ctx.fillRect(x + bw * 0.5, top - 48, 3, 32);
    }
    if (rnd() > 0.65) {
      ctx.fillStyle = "#59615e";
      ctx.fillRect(x + bw * 0.65, top - 24, 18, 18);
      ctx.fillRect(x + bw * 0.65 + 2, top - 6, 2, 6);
      ctx.fillRect(x + bw * 0.65 + 14, top - 6, 2, 6);
    }
    x += bw + 4 + rnd() * 10;
  }
  const low = ctx.createLinearGradient(0, h * 0.78, 0, h);
  low.addColorStop(0, "rgba(218,220,211,0)");
  low.addColorStop(1, "rgba(218,220,211,0.30)");
  ctx.fillStyle = low;
  ctx.fillRect(0, 0, w, h);
}

function resources(keep) {
  if (cache) return cache;
  const track = (o) => { keep(o); return o; };
  const std = (p) => track(new THREE.MeshStandardMaterial(p));
  const basic = (p) => track(new THREE.MeshBasicMaterial(p));

  const walnutTex = canvasTexture(1024, 1024, (c, w, h) => {
    const r = seeded(71);
    const rows = 8;
    for (let row = 0; row < rows; row++) {
      let x = -Math.floor(r() * 400);
      while (x < w) {
        const len = 320 + Math.floor(r() * 300);
        const l = 20 + r() * 7;
        c.fillStyle = 'hsl(25, 27%, ' + l + '%)';
        c.fillRect(x, row * h / rows, len, h / rows);
        for (let k = 0; k < 42; k++) {
          const yy = row * h / rows + r() * h / rows;
          c.strokeStyle = r() > 0.5 ? "rgba(15,10,8,0.13)" : "rgba(190,145,105,0.10)";
          c.lineWidth = 0.6 + r() * 1.5;
          c.beginPath();
          c.moveTo(x, yy);
          c.bezierCurveTo(x + len * 0.3, yy + (r() - 0.5) * 5, x + len * 0.7, yy + (r() - 0.5) * 5, x + len, yy);
          c.stroke();
        }
        c.fillStyle = "rgba(12,10,9,0.48)";
        c.fillRect(x, row * h / rows, 2, h / rows);
        x += len;
      }
      c.fillStyle = "rgba(12,10,9,0.45)";
      c.fillRect(0, row * h / rows, w, 2);
    }
  }, true);

  const rugTex = canvasTexture(1024, 768, (c, w, h) => {
    const r = seeded(19);
    c.fillStyle = "#c8c1b2";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#d8d1c2";
    c.fillRect(28, 28, w - 56, h - 56);
    c.strokeStyle = "#59636a";
    c.lineWidth = 5;
    c.strokeRect(42, 42, w - 84, h - 84);
    c.strokeStyle = "#a99a80";
    c.lineWidth = 2;
    c.strokeRect(54, 54, w - 108, h - 108);
    // Restrained linear weave.
    for (let x = 80; x < w - 80; x += 32) {
      c.fillStyle = "rgba(91,101,105,0.13)";
      c.fillRect(x, 72, 10, h - 144);
    }
    for (let y = 0; y < h; y += 3) {
      c.fillStyle = y % 2 ? "rgba(255,255,255,0.08)" : "rgba(40,40,35,0.055)";
      c.fillRect(0, y, w, 1);
    }
    for (let i = 0; i < 18000; i++) {
      c.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.10)" : "rgba(30,30,30,0.07)";
      c.fillRect(r() * w, r() * h, 2, 2);
    }
  });

  const artTex = canvasTexture(512, 640, (c, w, h) => {
    c.fillStyle = "#e9e2d3";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#b97850";
    c.beginPath();
    c.arc(w * 0.60, h * 0.36, 132, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#263f4b";
    c.beginPath();
    c.moveTo(70, 540);
    c.lineTo(70, 300);
    c.arc(190, 300, 120, Math.PI, 0);
    c.lineTo(310, 540);
    c.closePath();
    c.fill();
    c.fillStyle = "#c5b69b";
    c.fillRect(270, 355, 172, 185);
    c.strokeStyle = "#e9e2d3";
    c.lineWidth = 5;
    for (let y = 375; y < 535; y += 22) {
      c.beginPath(); c.moveTo(270, y); c.lineTo(442, y); c.stroke();
    }
  });

  const screenTex = canvasTexture(512, 320, (c, w, h) => {
    c.fillStyle = "#e9edf0"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#233746"; c.fillRect(0, 0, w, 38);
    c.fillStyle = "#d3dce1"; c.fillRect(0, 38, 100, h - 38);
    for (let i = 0; i < 3; i++) {
      c.fillStyle = "#ffffff"; c.fillRect(120 + i * 124, 60, 110, 65);
      c.fillStyle = "#526d7d"; c.fillRect(132 + i * 124, 76, 65, 8);
      c.fillStyle = "#9cabb3"; c.fillRect(132 + i * 124, 96, 42, 8);
    }
    c.fillStyle = "#fff"; c.fillRect(120, 142, 358, 150);
    c.strokeStyle = "#3e7186"; c.lineWidth = 5;
    c.beginPath();
    [260, 240, 248, 210, 220, 180, 168].forEach((y, i) => {
      if (i === 0) c.moveTo(140 + i * 52, y); else c.lineTo(140 + i * 52, y);
    });
    c.stroke();
  });

  const skyA = canvasTexture(2048, 1024, (c, w, h) => skyline(c, w, h, 0));
  const skyB = canvasTexture(2048, 1024, (c, w, h) => skyline(c, w, h, 1));

  cache = {
    walnut: std({ map: walnutTex, roughness: 0.43, metalness: 0.03 }),
    darkWood: std({ color: 0x3d2b22, roughness: 0.38, metalness: 0.05 }),
    woodMid: std({ color: 0x5b3e2d, roughness: 0.42, metalness: 0.04 }),
    slate: std({ color: 0x252d33, roughness: 0.48, metalness: 0.18 }),
    black: std({ color: 0x171c20, roughness: 0.32, metalness: 0.62 }),
    brass: std({ color: 0xa88b59, roughness: 0.36, metalness: 0.72 }),
    rug: std({ map: rugTex, roughness: 0.98 }),
    leather: std({ color: 0x6d4935, roughness: 0.46, metalness: 0.02 }),
    stone: std({ color: 0xd8d2c5, roughness: 0.65 }),
    green: std({ color: 0x244f40, roughness: 0.28, metalness: 0.12, side: THREE.DoubleSide }),
    leaf: std({ color: 0x315c3c, roughness: 0.62, side: THREE.DoubleSide }),
    leaf2: std({ color: 0x426e43, roughness: 0.58, side: THREE.DoubleSide }),
    leaf3: std({ color: 0x294b32, roughness: 0.65, side: THREE.DoubleSide }),
    paper: std({ color: 0xf1ede3, roughness: 0.85 }),
    silver: std({ color: 0xaeb5b8, roughness: 0.3, metalness: 0.7 }),
    lamp: basic({ color: 0xffe6b5 }),
    skyA: basic({ map: skyA, toneMapped: false }),
    skyB: basic({ map: skyB, toneMapped: false }),
    art: basic({ map: artTex }),
    screen: basic({ map: screenTex }),
    glass: std({ color: 0xc5e2ed, transparent: true, opacity: 0.075, roughness: 0.05, metalness: 0.1, depthWrite: false }),
    books: [0x8b5b43, 0xd1c5aa, 0x344d59, 0x6c7165, 0x2d3033, 0xa48a62].map((color) => std({ color, roughness: 0.8 })),
  };
  return cache;
}

export function buildNewYorkHQ(studio, parent, keep) {
  const m = resources(keep);
  const ny = studio.nyLayout;
  const { W, D, H } = ny;
  const g = new THREE.Group();
  g.name = "New York Corporate HQ";
  g.position.set(ny.x, ny.y, ny.z);
  parent.add(g);

  function mesh(geo, mat, x, y, z, p = g, shadow = true) {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    o.castShadow = shadow;
    o.receiveShadow = true;
    p.add(o);
    return o;
  }
  function box(w, h, d, mat, x, y, z, p = g, shadow = true) {
    return mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, p, shadow);
  }
  function cyl(rt, rb, h, mat, x, y, z, p = g, seg = 24) {
    return mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, p);
  }
  function rod(a, b, radius, mat, p = g) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b);
    const delta = vb.clone().sub(va);
    const o = cyl(radius, radius, delta.length(), mat, 0, 0, 0, p, 10);
    o.position.copy(va).add(vb).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return o;
  }

  // Layered floating plinth with a fine brass reveal.
  box(W + 0.24, 0.34, D + 0.24, m.slate, 0, -0.25, 0);
  box(W + 0.25, 0.018, D + 0.25, m.brass, 0, -0.075, 0);
  box(W + 0.24, 0.07, D + 0.24, m.black, 0, -0.025, 0);
  box(W - 0.18, 0.12, D - 0.18, m.black, 0, -0.47, 0);
  const floor = mesh(new THREE.PlaneGeometry(W, D), m.walnut, 0, 0.012, 0, g, false);
  floor.rotation.x = -Math.PI / 2;

  // Slate perimeter inlay.
  box(W, 0.012, 0.16, m.slate, 0, 0.018, D / 2 - 0.08, g, false);
  box(0.16, 0.012, D, m.slate, W / 2 - 0.08, 0.018, 0, g, false);

  const rug = box(3.65, 0.018, 2.85, m.rug, -0.05, 0.026, 0.05, g, false);
  rug.rotation.y = 0.18;

  // Panoramic corner glazing. Skyline panels are opaque backdrops behind subtle glass.
  function panorama(length, x, z, rot, sky, panels) {
    const p = new THREE.Group();
    p.position.set(x, 0, z);
    p.rotation.y = rot;
    g.add(p);
    const back = mesh(new THREE.PlaneGeometry(length, H), sky, 0, H / 2, -0.025, p, false);
    back.receiveShadow = false;
    box(length + 0.10, H + 0.08, 0.10, m.slate, 0, H / 2, -0.10, p, true);
    const glass = mesh(new THREE.PlaneGeometry(length, H), m.glass, 0, H / 2, 0.025, p, false);
    glass.receiveShadow = false;
    glass.renderOrder = 2;
    for (let i = 0; i <= panels; i++) {
      box(0.055, H + 0.06, 0.10, m.black, -length / 2 + i * length / panels, H / 2, 0.025, p);
    }
    for (const y of [0.035, H, H * 0.76]) {
      box(length + 0.06, y === H ? 0.09 : 0.045, 0.11, m.black, 0, y, 0.025, p);
    }
  }
  const glassBackLen = W - 1.35;
  panorama(glassBackLen, -W / 2 + glassBackLen / 2, -D / 2, 0, m.skyA, 4);
  const glassLeftLen = D - 1.45;
  // Left wall: local +x of a plane rotated +90° points toward -z.
  panorama(glassLeftLen, -W / 2, -D / 2 + glassLeftLen / 2, Math.PI / 2, m.skyB, 3);

  // Walnut feature wall and built-in executive bookcase on the back-right.
  const bookX = W / 2 - 0.675;
  box(1.35, H, 0.12, m.darkWood, bookX, H / 2, -D / 2 - 0.02);
  box(1.22, 2.35, 0.08, m.black, bookX, 1.20, -D / 2 + 0.06);
  for (const sx of [-0.64, 0.64]) {
    box(0.065, 2.48, 0.43, m.woodMid, bookX + sx, 1.24, -D / 2 + 0.25);
  }
  const rnd = seeded(83);
  for (let s = 0; s < 5; s++) {
    const y = 0.10 + s * 0.56;
    box(1.30, 0.055, 0.44, m.woodMid, bookX, y, -D / 2 + 0.25);
    if (s === 4) break;
    if (s === 0) {
      box(1.18, 0.48, 0.38, m.darkWood, bookX, y + 0.27, -D / 2 + 0.25);
      box(0.30, 0.018, 0.025, m.brass, bookX, y + 0.40, -D / 2 + 0.45);
      continue;
    }
    let bx = bookX - 0.55;
    const count = s === 2 ? 5 : 8;
    for (let i = 0; i < count; i++) {
      const bw = 0.055 + rnd() * 0.045;
      const bh = 0.25 + rnd() * 0.16;
      box(bw, bh, 0.23, m.books[Math.floor(rnd() * m.books.length)], bx + bw / 2, y + 0.03 + bh / 2, -D / 2 + 0.26);
      bx += bw + 0.012;
    }
    if (s === 2) {
      cyl(0.07, 0.11, 0.25, m.stone, bookX + 0.32, y + 0.155, -D / 2 + 0.26);
      cyl(0.045, 0.07, 0.10, m.stone, bookX + 0.32, y + 0.32, -D / 2 + 0.26);
    } else {
      box(0.30, 0.045, 0.23, m.paper, bookX + 0.35, y + 0.055, -D / 2 + 0.26);
      box(0.26, 0.04, 0.21, m.books[2], bookX + 0.35, y + 0.098, -D / 2 + 0.26);
    }
    box(1.16, 0.012, 0.025, m.lamp, bookX, y + 0.525, -D / 2 + 0.40, g, false);
  }

  // Fluted walnut wall with framed contemporary artwork.
  const artZ = D / 2 - 0.725;
  box(0.12, H, 1.45, m.darkWood, -W / 2 - 0.02, H / 2, artZ);
  for (let i = 0; i < 12; i++) {
    box(0.035, H - 0.08, 0.035, m.woodMid, -W / 2 + 0.055, H / 2, D / 2 - 1.39 + i * 0.12);
  }
  box(0.07, 1.30, 1.04, m.black, -W / 2 + 0.10, 1.65, artZ);
  box(0.025, 1.20, 0.94, m.paper, -W / 2 + 0.145, 1.65, artZ);
  const art = mesh(new THREE.PlaneGeometry(0.78, 1.02), m.art, -W / 2 + 0.162, 1.65, artZ, g, false);
  art.rotation.y = Math.PI / 2;

  // Low open cutaway edges.
  box(W + 0.12, 0.12, 0.10, m.slate, 0, 0.06, D / 2 + 0.02);
  box(0.10, 0.12, D + 0.12, m.slate, W / 2 + 0.02, 0.06, 0);

  // Executive desk aligned with David's unchanged seated pose.
  const desk = new THREE.Group();
  const yaw = 0.58;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  desk.position.set(ny.davidX + fx * 1.10, 0, ny.davidZ + fz * 1.10);
  desk.rotation.y = yaw;
  g.add(desk);

  box(2.15, 0.075, 0.90, m.darkWood, 0, 0.75, 0, desk);
  box(2.17, 0.018, 0.92, m.brass, 0, 0.706, 0, desk);
  box(2.08, 0.055, 0.84, m.woodMid, 0, 0.675, 0, desk);
  for (const sx of [-0.91, 0.91]) {
    box(0.10, 0.66, 0.72, m.black, sx, 0.34, 0, desk);
  }
  box(1.72, 0.49, 0.055, m.woodMid, 0, 0.40, 0.32, desk);
  for (let i = 0; i < 23; i++) {
    box(0.035, 0.47, 0.025, m.darkWood, -0.81 + i * 0.0735, 0.40, 0.357, desk);
  }
  box(0.86, 0.012, 0.43, m.leather, 0, 0.795, -0.10, desk);

  // Slim monitor turned toward David, positioned off-center to preserve his face.
  const mon = new THREE.Group();
  mon.position.set(-0.43, 0.79, 0.16);
  mon.rotation.y = Math.PI - 0.18;
  desk.add(mon);
  box(0.25, 0.018, 0.17, m.black, 0, 0.009, 0, mon);
  box(0.035, 0.18, 0.035, m.silver, 0, 0.10, 0, mon);
  box(0.62, 0.38, 0.028, m.black, 0, 0.34, 0, mon);
  const scr = mesh(new THREE.PlaneGeometry(0.58, 0.34), m.screen, 0, 0.34, 0.016, mon, false);
  scr.receiveShadow = false;
  box(0.10, 0.018, 0.006, m.silver, 0, 0.34, -0.017, mon);

  // Open laptop on the visitor-facing side.
  const lap = new THREE.Group();
  lap.position.set(0.40, 0.795, 0.08);
  lap.rotation.y = -0.25;
  desk.add(lap);
  box(0.38, 0.018, 0.27, m.silver, 0, 0.009, 0, lap);
  box(0.32, 0.004, 0.15, m.black, 0, 0.020, -0.025, lap, false);
  const lid = new THREE.Group();
  lid.position.set(0, 0.018, 0.13);
  lid.rotation.x = 0.22;
  lap.add(lid);
  box(0.38, 0.26, 0.014, m.silver, 0, 0.13, 0, lid);

  // Brass banker's lamp with deep green glass shade.
  const lamp = new THREE.Group();
  lamp.position.set(0.83, 0.79, 0.18);
  desk.add(lamp);
  cyl(0.11, 0.13, 0.035, m.brass, 0, 0.018, 0, lamp);
  cyl(0.018, 0.022, 0.34, m.brass, 0, 0.20, 0, lamp);
  const shadeTop = mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), m.green, 0, 0.37, 0, lamp);
  shadeTop.scale.set(0.20, 0.10, 0.115);
  box(0.34, 0.018, 0.17, m.lamp, 0, 0.365, 0, lamp, false);
  rod([0, 0.32, 0], [0.12, 0.37, 0], 0.012, m.brass, lamp);

  box(0.30, 0.025, 0.36, m.paper, 0.77, 0.805, -0.23, desk).rotation.y = 0.16;
  box(0.28, 0.018, 0.34, m.books[2], 0.77, 0.827, -0.23, desk).rotation.y = 0.10;
  cyl(0.045, 0.038, 0.10, m.stone, 0.05, 0.85, 0.25, desk);

  // Two cognac leather visitor chairs, kept toward the open right side.
  function visitorChair(x, z, rot) {
    const c = new THREE.Group();
    c.position.set(x, 0, z);
    c.rotation.y = rot;
    g.add(c);
    box(0.52, 0.10, 0.50, m.leather, 0, 0.45, 0, c);
    const b = box(0.52, 0.52, 0.09, m.leather, 0, 0.73, -0.23, c);
    b.rotation.x = -0.12;
    for (const sx of [-0.27, 0.27]) {
      rod([sx, 0.02, 0.23], [sx, 0.65, 0.18], 0.018, m.black, c);
      rod([sx, 0.02, -0.23], [sx, 0.65, -0.20], 0.018, m.black, c);
      box(0.065, 0.045, 0.48, m.darkWood, sx, 0.66, 0, c);
    }
  }
  visitorChair(1.65, 1.05, -2.48);

  // Fiddle-leaf fig with individually curved leaves.
  const plant = new THREE.Group();
  plant.position.set(W / 2 - 0.48, 0, -0.35);
  g.add(plant);
  cyl(0.25, 0.19, 0.43, m.stone, 0, 0.225, 0, plant);
  cyl(0.255, 0.255, 0.035, m.brass, 0, 0.43, 0, plant);
  cyl(0.22, 0.22, 0.015, m.darkWood, 0, 0.45, 0, plant);
  rod([0, 0.43, 0], [0.03, 1.85, -0.02], 0.025, m.woodMid, plant);

  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(-0.10, 0.06, -0.19, 0.16, -0.13, 0.25);
  leafShape.bezierCurveTo(-0.23, 0.36, -0.12, 0.49, 0, 0.48);
  leafShape.bezierCurveTo(0.13, 0.49, 0.22, 0.35, 0.13, 0.25);
  leafShape.bezierCurveTo(0.19, 0.14, 0.09, 0.05, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 8);
  const lp = leafGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i), y = lp.getY(i);
    lp.setZ(i, 0.10 * Math.sin(y / 0.48 * Math.PI) - Math.abs(x) * 0.22);
  }
  leafGeo.computeVertexNormals();

  for (let i = 0; i < 25; i++) {
    const a = i * 2.39996;
    const y = 0.72 + (i / 24) * 1.17;
    const reach = 0.16 + 0.20 * Math.sin((i / 25) * Math.PI);
    const ex = Math.cos(a) * reach, ez = Math.sin(a) * reach;
    rod([0.01, y - 0.12, 0], [ex, y, ez], 0.009, m.woodMid, plant);
    const pivot = new THREE.Group();
    pivot.position.set(ex, y, ez);
    pivot.rotation.y = Math.atan2(ex, ez);
    plant.add(pivot);
    const leaf = mesh(leafGeo, [m.leaf, m.leaf2, m.leaf3][i % 3], 0, 0, 0, pivot);
    leaf.rotation.x = 0.65 + (i % 4) * 0.16;
    const sc = 0.72 + (i % 5) * 0.065;
    leaf.scale.setScalar(sc);
  }

  // Soft shadow cast onto the presentation ground beneath the floating office.
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(W + 2.8, D + 2.8),
    studio._nyShadowMaterial || (studio._nyShadowMaterial = new THREE.MeshBasicMaterial({
      map: studio._contactShadowTex, transparent: true, opacity: 0.85, depthWrite: false,
    }))
  );
  keep(studio._nyShadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(ny.x + 0.45, -0.32, ny.z + 0.55);
  parent.add(shadow);

  return g;
}

export function createChartTexture() {
  return canvasTexture(512, 384, (c, w, h) => {
    c.fillStyle = "#f5f3eb"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#344e68";
    c.font = "600 30px sans-serif";
    c.fillText("SCRANTON  /  WEEKLY", 34, 49);
    c.strokeStyle = "#c9c8bf"; c.lineWidth = 2;
    c.beginPath(); c.moveTo(48, 90); c.lineTo(48, 326); c.lineTo(474, 326); c.stroke();
    const vals = [80, 112, 98, 145, 174, 205];
    vals.forEach((v, i) => {
      c.fillStyle = i === vals.length - 1 ? "#4d7b70" : "#7893a5";
      c.fillRect(78 + i * 62, 324 - v, 34, v);
    });
    c.strokeStyle = "#b56b43"; c.lineWidth = 5;
    c.beginPath();
    vals.forEach((v, i) => {
      const x = 95 + i * 62, y = 300 - v;
      if (!i) c.moveTo(x, y); else c.lineTo(x, y);
    });
    c.stroke();
  });
}
