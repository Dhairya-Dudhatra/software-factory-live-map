import * as THREE from "https://esm.sh/three@0.170.0";

// Ambient office life only. Pam, Jim and the other coworkers are scenery, not bots:
// no status pills, no roster entries, no flow nodes, not pickable.

const loader = new THREE.TextureLoader();

function loadTex(url) {
  return loader.loadAsync(url).then((tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    return tex;
  });
}

function makeSprite(tex, height, anchorX) {
  const aspect = tex.image.width / tex.image.height;
  const geo = new THREE.PlaneGeometry(height * aspect, height);
  geo.translate((0.5 - anchorX) * height * aspect, height * 0.5, 0);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.28,
    side: THREE.DoubleSide,
    toneMapped: false,
    depthWrite: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.raycast = () => {};
  return mesh;
}

export class AmbientCoworkers {
  constructor(studio) {
    this.studio = studio;
    this.root = new THREE.Group();
    this.root.name = "ambient-coworkers";
    studio.root.add(this.root);
    this.people = [];
    this.ready = false;
    this._load();
  }

  async _load() {
    try {
      const [pamPhone, pamType, jimPapers, jimType] = await Promise.all([
        loadTex("./assets/ambient/pam-phone.png?v=34"),
        loadTex("./assets/ambient/pam-typing.png?v=34"),
        loadTex("./assets/ambient/jim-papers.png?v=34"),
        loadTex("./assets/ambient/jim-typing.png?v=34"),
      ]);
      this._addPerson("pam", pamPhone, pamType, 1.46, 0.42, 7.5);
      this._addPerson("jim", jimPapers, jimType, 1.42, 0.62, 9.0);
      this.people[this.people.length - 1].flip = true;
      // v34 blueprint coworkers (single seated pose each, no pills, not pickable).
      const extra = await Promise.all(["phyllis", "stanley", "angela", "kevin", "oscar", "meredith"].map(
        (n) => loadTex("./assets/ambient/" + n + ".png?v=34")));
      const flips = { angela: true, jim: true };
      ["phyllis", "stanley", "angela", "kevin", "oscar", "meredith"].forEach((n, i) => {
        this._addPerson(n, extra[i], extra[i], 1.4, 0.5, 8.0 + i);
        if (flips[n]) this.people[this.people.length - 1].flip = true;
      });
      this.ready = true;
      this.layout();
    } catch (err) {
      console.error("[AmbientCoworkers] failed to load", err);
    }
  }

  _addPerson(name, texA, texB, height, anchorX, period) {
    const g = new THREE.Group();
    g.name = "ambient-" + name;
    const a = makeSprite(texA, height, anchorX);
    const b = makeSprite(texB, height, anchorX);
    b.visible = false;
    g.add(a);
    g.add(b);
    this.root.add(g);
    this.people.push({ name, group: g, a, b, period, phase: name === "pam" ? 0 : 2.2 });
  }

  layout() {
    const studio = this.studio;
    // Blueprint coordinates on the 13.8 x 12.6 floor, anchored to the back-left corner.
    const ox = -studio.roomW / 2 + 6.9;
    const oz = -studio.roomD / 2 + 6.3;
    const spots = {
      pam: [-5.78, -1.55],      // inside the curved reception desk, facing her monitor (+X)
      jim: [-1.55, -3.02],      // top horizontal desk of the Jim & Dwight clump, facing Dwight
      phyllis: [2.30 - 1.42, -0.85],
      stanley: [2.30 + 1.42, -0.85],
      angela: [-5.55, 2.06],
      kevin: [-5.55, 4.64],
      oscar: [-3.0, 3.35],
      meredith: [-2.52, 4.55],
    };
    for (const p of this.people) {
      const spot = spots[p.name];
      if (spot) p.group.position.set(ox + spot[0], 0.02, oz + spot[1]);
    }
  }

  update(dt, camera) {
    if (!this.ready) return;
    const t = performance.now() / 1000;
    for (const p of this.people) {
      p.group.quaternion.copy(camera.quaternion);
      if (p.flip) p.group.scale.x = -1;
      const u = ((t + p.phase) % p.period) / p.period;
      const useB = u > 0.52;
      p.a.visible = !useB;
      p.b.visible = useB;
      const bob = Math.sin(t * (p.name === "pam" ? 5.2 : 4.4)) * 0.006;
      p.a.position.y = bob;
      p.b.position.y = bob;
    }
    void dt;
  }
}
