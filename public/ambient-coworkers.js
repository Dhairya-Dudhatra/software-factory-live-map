import * as THREE from "https://esm.sh/three@0.170.0";

// v35: Real 3D articulated seated coworkers (zero flat billboard sprites).
// Ambient office life only: no status pills, no roster entries, no flow nodes, not pickable.

function mat(color, roughness = 0.72, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, ...extra });
}

function disableRaycast(obj) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
      c.raycast = () => {};
    }
  });
}

// Build an articulated 3D seated humanoid facing local +Z, seated on a chair cushion at y = 0.48.
function buildSeatedPerson(cfg) {
  const root = new THREE.Group();
  root.name = "ambient-" + cfg.id;

  const skin = mat(cfg.skin, 0.62);
  const hair = mat(cfg.hair, 0.78);
  const top = mat(cfg.top, 0.78);
  const shirt = mat(cfg.shirt || 0xf4f4f2, 0.72);
  const pants = mat(cfg.pants || 0x2d3238, 0.82);
  const shoe = mat(0x1f1d1b, 0.55);
  const tieMat = cfg.tie ? mat(cfg.tie, 0.65) : null;
  const eyeMat = mat(0x1b1d20, 0.25);
  const lipMat = mat(cfg.lips || 0xb8766a, 0.6);

  const wScale = cfg.widthScale || 1.0;   // shoulder/torso breadth
  const hScale = cfg.heightScale || 1.0;  // upper body height
  const belly = cfg.belly || 0;           // extra torso depth for Kevin / Stanley

  const seatY = 0.48; // matches chair cushion top

  // ---- Pelvis / Hips seated cleanly on chair cushion (y = 0.48) ----
  const hipGeo = new THREE.BoxGeometry(0.32 * wScale, 0.12, 0.26 + belly * 0.4);
  const hips = new THREE.Mesh(hipGeo, pants);
  hips.position.set(0, seatY + 0.06, -0.02);
  root.add(hips);

  // ---- Seated Legs (thighs extending forward +Z under desk, shins down to floor y = 0) ----
  for (const s of [-1, 1]) {
    const legX = s * 0.095 * wScale;
    // Thigh (horizontal along +Z)
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068 * Math.sqrt(wScale), 0.28, 6, 10), pants);
    thigh.rotation.x = Math.PI / 2;
    thigh.position.set(legX, seatY + 0.06, 0.19);
    root.add(thigh);
    // Shin (vertical from knee down to ankle)
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.054 * Math.sqrt(wScale), 0.34, 6, 10), pants);
    shin.position.set(legX, 0.25, 0.34);
    root.add(shin);
    // Shoe resting cleanly on floor (y = 0..0.07)
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.07, 0.20), shoe);
    foot.position.set(legX, 0.035, 0.40);
    root.add(foot);
  }

  // ---- Upper body pivot (for subtle breathing) ----
  const upper = new THREE.Group();
  upper.position.set(0, seatY + 0.11, -0.03);
  root.add(upper);

  // Torso
  const torsoH = 0.44 * hScale;
  const torsoW = 0.34 * wScale;
  const torsoD = 0.21 + belly;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, torsoH, torsoD), top);
  torso.position.set(0, torsoH * 0.5, belly * 0.35);
  upper.add(torso);

  // Cardigan / jacket open front showing inner shirt + optional tie
  if (cfg.cardigan || cfg.jacket) {
    const inner = new THREE.Mesh(new THREE.BoxGeometry(torsoW * 0.44, torsoH * 0.92, 0.025), shirt);
    inner.position.set(0, torsoH * 0.5, torsoD * 0.5 + belly * 0.35 + 0.005);
    upper.add(inner);
  }
  if (tieMat) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.052, torsoH * 0.72, 0.022), tieMat);
    tie.position.set(0, torsoH * 0.46, torsoD * 0.5 + belly * 0.35 + 0.016);
    upper.add(tie);
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.048, 0.028), tieMat);
    knot.position.set(0, torsoH * 0.84, torsoD * 0.5 + belly * 0.35 + 0.018);
    upper.add(knot);
  }
  // Collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.088, 0.05, 12), shirt);
  collar.position.set(0, torsoH + 0.015, 0.01);
  upper.add(collar);

  // ---- Neck & Head pivot (for subtle natural glances) ----
  const headPivot = new THREE.Group();
  headPivot.position.set(0, torsoH + 0.05, 0.01);
  upper.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.08, 12), skin);
  neck.position.set(0, 0.02, 0);
  headPivot.add(neck);

  // Sculpted head
  const headR = 0.115 * (cfg.headScale || 1.0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(headR, 18, 14), skin);
  head.scale.set(0.92, 1.08, 0.96);
  head.position.set(0, 0.135, 0.01);
  headPivot.add(head);

  // Ears
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), skin);
    ear.position.set(s * headR * 0.90, 0.13, 0.0);
    headPivot.add(ear);
  }

  // Eyes, brows, nose, mouth (on +Z face)
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), eyeMat);
    eye.position.set(s * 0.036, 0.148, headR * 0.88);
    headPivot.add(eye);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.01), hair);
    brow.position.set(s * 0.036, 0.170, headR * 0.89);
    headPivot.add(brow);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.036, 8), skin);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.128, headR * 0.96);
  headPivot.add(nose);

  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.008, 0.008), lipMat);
  mouth.position.set(0, 0.095, headR * 0.88);
  headPivot.add(mouth);

  // Mustache (Stanley)
  if (cfg.mustache) {
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.018, 0.018), hair);
    stache.position.set(0, 0.106, headR * 0.92);
    headPivot.add(stache);
  }

  // Glasses (Stanley, Phyllis)
  if (cfg.glasses) {
    const frameMat = mat(0x222428, 0.3, { metalness: 0.5 });
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.004, 6, 14), frameMat);
      ring.position.set(s * 0.036, 0.148, headR * 0.96);
      headPivot.add(ring);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.005, 0.005), frameMat);
    bridge.position.set(0, 0.150, headR * 0.96);
    headPivot.add(bridge);
  }

  // ---- Character-specific Hair ----
  const hs = cfg.hairStyle || "short";
  if (hs === "bald-fringe") {
    // Kevin / Stanley: open crown, hair fringe on sides and back
    const backFringe = new THREE.Mesh(new THREE.CylinderGeometry(headR * 0.96, headR * 0.92, 0.075, 16, 1, false, Math.PI * 0.35, Math.PI * 1.3), hair);
    backFringe.position.set(0, 0.14, 0.0);
    headPivot.add(backFringe);
  } else if (hs === "bun") {
    // Angela: neat blonde hair cap + tight back bun
    const cap = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.03, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hair);
    cap.position.set(0, 0.145, 0.005);
    headPivot.add(cap);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), hair);
    bun.position.set(0, 0.16, -headR * 0.98);
    headPivot.add(bun);
  } else if (hs === "curly-bob") {
    // Phyllis: fuller curly bob framing face
    const cap = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.12, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), hair);
    cap.position.set(0, 0.15, -0.005);
    headPivot.add(cap);
    for (const s of [-1, 1]) {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 10), hair);
      curl.position.set(s * headR * 0.92, 0.10, -0.01);
      headPivot.add(curl);
    }
    const back = new THREE.Mesh(new THREE.BoxGeometry(headR * 1.9, 0.15, 0.09), hair);
    back.position.set(0, 0.09, -headR * 0.72);
    headPivot.add(back);
  } else if (hs === "long-wavy") {
    // Pam / Meredith: shoulder-length hair cascading behind & beside ears
    const cap = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.06, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.60), hair);
    cap.position.set(0, 0.15, 0.005);
    headPivot.add(cap);
    const back = new THREE.Mesh(new THREE.BoxGeometry(headR * 1.85, 0.24, 0.09), hair);
    back.position.set(0, 0.05, -headR * 0.68);
    headPivot.add(back);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.16, 6, 8), hair);
      side.position.set(s * headR * 0.92, 0.06, 0.01);
      headPivot.add(side);
    }
  } else {
    // Jim / Oscar: sculpted short hair with slight volume on top
    const cap = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.05, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), hair);
    cap.position.set(0, 0.152, 0.008);
    headPivot.add(cap);
    if (cfg.tousled) {
      const tuft = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.08), hair);
      tuft.position.set(0.01, 0.245, 0.055);
      tuft.rotation.x = -0.25;
      headPivot.add(tuft);
    }
  }

  // ---- Articulated Arms & Hands resting forward on desk/keyboard ----
  const arms = [];
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(s * (torsoW * 0.5 + 0.045), torsoH * 0.84, 0.02);
    upper.add(shoulder);

    // Upper arm angled slightly forward & down
    const uArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048 * Math.sqrt(wScale), 0.20, 6, 10), top);
    uArm.position.set(0, -0.11, 0.06);
    uArm.rotation.x = -0.45;
    shoulder.add(uArm);

    // Forearm pivot at elbow reaching forward onto keyboard (y ~ 0.78)
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.21, 0.13);
    shoulder.add(elbow);

    const fArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.040 * Math.sqrt(wScale), 0.20, 6, 10), cfg.shortSleeve ? skin : top);
    fArm.rotation.x = Math.PI / 2 - 0.12;
    fArm.position.set(-s * 0.03, 0.01, 0.12);
    elbow.add(fArm);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), skin);
    hand.scale.set(1.0, 0.65, 1.2);
    hand.position.set(-s * 0.05, 0.005, 0.24);
    elbow.add(hand);

    arms.push({ side: s, shoulder, elbow });
  }

  // Pam occasionally holds phone handset near ear (left arm raised slightly in phone pose)
  if (cfg.pose === "phone") {
    const left = arms[0];
    left.elbow.rotation.x = -0.85;
    left.elbow.rotation.y = 0.25;
  }

  disableRaycast(root);
  return { root, upper, headPivot, arms };
}

const CHARACTER_CONFIGS = [
  {
    id: "pam",
    spot: [-5.78, -1.55],
    ry: Math.PI / 2, // faces +X toward curved reception monitor & bullpen
    skin: 0xf1c7a8,
    hair: 0x8b4a2b,
    hairStyle: "long-wavy",
    top: 0xd48c98, // soft rose cardigan
    cardigan: true,
    shirt: 0xfaf5ef,
    pants: 0x3b3f48,
    widthScale: 0.92,
    heightScale: 0.96,
    pose: "typing",
  },
  {
    id: "jim",
    spot: [-1.55, -2.35],
    ry: 0, // faces +Z toward his monitor & Dwight
    skin: 0xefc3a2,
    hair: 0x5c3c24,
    hairStyle: "short",
    tousled: true,
    top: 0xf4f6f9, // crisp white dress shirt
    shirt: 0xf4f6f9,
    tie: 0x243b5e, // navy tie
    pants: 0x383e46,
    widthScale: 1.0,
    heightScale: 1.06,
    pose: "typing",
  },
  {
    id: "phyllis",
    spot: [0.96, -0.25],
    ry: Math.PI / 2, // faces +X toward her monitor & Stanley
    skin: 0xf0c4a6,
    hair: 0x7c3f28,
    hairStyle: "curly-bob",
    glasses: true,
    top: 0x7b3348, // burgundy cardigan
    cardigan: true,
    shirt: 0xf2e4d8,
    pants: 0x353338,
    widthScale: 1.12,
    heightScale: 0.95,
    belly: 0.04,
    pose: "typing",
  },
  {
    id: "stanley",
    spot: [3.64, -0.25],
    ry: -Math.PI / 2, // faces -X toward his monitor & Phyllis
    skin: 0x6f462f,
    lips: 0x583624,
    hair: 0x262424,
    hairStyle: "bald-fringe",
    mustache: true,
    glasses: true,
    top: 0x45494f, // dark grey suit jacket
    jacket: true,
    shirt: 0xeaeef2,
    tie: 0x7a242c,
    pants: 0x2e3136,
    widthScale: 1.24,
    heightScale: 1.0,
    belly: 0.09,
    pose: "papers",
  },
  {
    id: "angela",
    spot: [-5.55, 2.10],
    ry: 0, // faces +Z down toward her monitor & Kevin
    skin: 0xf4cfb4,
    hair: 0xd9b86c,
    hairStyle: "bun",
    top: 0x9b9588, // conservative grey-beige cardigan
    cardigan: true,
    shirt: 0xf9f8f5,
    pants: 0x2f3136,
    widthScale: 0.84,
    heightScale: 0.88,
    pose: "typing",
  },
  {
    id: "kevin",
    spot: [-5.55, 4.60],
    ry: Math.PI, // faces -Z up toward his monitor & Angela
    skin: 0xf1c2a0,
    hair: 0x423023,
    hairStyle: "bald-fringe",
    top: 0x8eb4d4, // light blue dress shirt
    shirt: 0x8eb4d4,
    tie: 0x353c48,
    pants: 0x2f3238,
    widthScale: 1.32,
    heightScale: 1.0,
    belly: 0.13,
    pose: "typing",
  },
  {
    id: "oscar",
    spot: [-3.55, 3.35],
    ry: -Math.PI / 2, // faces -X toward his monitor & Angela/Kevin
    skin: 0xc9936d,
    hair: 0x1e1c1a,
    hairStyle: "short",
    top: 0xdce6f0, // neat dress shirt
    shirt: 0xdce6f0,
    tie: 0x2b4b6f,
    pants: 0x2e343c,
    widthScale: 1.02,
    heightScale: 1.0,
    pose: "typing",
  },
  {
    id: "meredith",
    spot: [-2.60, 4.35],
    ry: Math.PI / 2, // faces +X toward her monitor & Ryan
    skin: 0xf2c6a8,
    hair: 0xa63a22, // red hair
    hairStyle: "long-wavy",
    top: 0x6f7c58, // casual olive cardigan
    cardigan: true,
    shirt: 0xf3eadc,
    pants: 0x3a3d42,
    widthScale: 1.0,
    heightScale: 0.96,
    pose: "typing",
  },
];

export class AmbientCoworkers {
  constructor(studio) {
    this.studio = studio;
    this.root = new THREE.Group();
    this.root.name = "ambient-coworkers";
    studio.root.add(this.root);
    this.people = [];
    this.ready = false;
    this._build();
  }

  _build() {
    for (let i = 0; i < CHARACTER_CONFIGS.length; i++) {
      const cfg = CHARACTER_CONFIGS[i];
      const rig = buildSeatedPerson(cfg);
      rig.root.rotation.y = cfg.ry;
      this.root.add(rig.root);
      this.people.push({
        name: cfg.id,
        cfg,
        group: rig.root,
        rig,
        isSprite: false,
        seatContactY: 0.48,
        forward: [Math.sin(cfg.ry), Math.cos(cfg.ry)],
        phase: i * 1.37,
      });
    }
    this.ready = true;
    this.layout();
  }

  layout() {
    const studio = this.studio;
    const ox = -studio.roomW / 2 + 6.9;
    const oz = -studio.roomD / 2 + 6.3;
    for (const p of this.people) {
      const [sx, sz] = p.cfg.spot;
      p.group.position.set(ox + sx, 0, oz + sz);
      p.group.rotation.y = p.cfg.ry;
    }
  }

  update(dt, _camera) {
    if (!this.ready) return;
    const t = performance.now() / 1000;
    for (const p of this.people) {
      const ph = p.phase;
      // Gentle breathing
      p.rig.upper.position.y = 0.59 + Math.sin(t * 1.6 + ph) * 0.005;
      // Subtle natural head glance toward monitor & neighbors
      p.rig.headPivot.rotation.y = Math.sin(t * 0.55 + ph) * 0.14;
      p.rig.headPivot.rotation.x = 0.06 + Math.sin(t * 0.8 + ph * 1.3) * 0.04;
      // Subtle typing / desk activity animation
      const typingSpeed = p.cfg.pose === "papers" ? 1.8 : 6.2;
      const typingAmp = p.cfg.pose === "papers" ? 0.03 : 0.055;
      for (const a of p.rig.arms) {
        a.elbow.rotation.x = Math.sin(t * typingSpeed + ph + a.side * 1.2) * typingAmp;
      }
    }
    void dt;
  }
}
