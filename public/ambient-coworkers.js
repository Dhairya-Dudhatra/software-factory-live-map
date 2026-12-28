import * as THREE from "https://esm.sh/three@0.170.0";

// Ambient office life only. Pam and Jim are scenery, not bots:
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
        loadTex("./assets/ambient/pam-phone.png?v=32"),
        loadTex("./assets/ambient/pam-typing.png?v=32"),
        loadTex("./assets/ambient/jim-papers.png?v=32"),
        loadTex("./assets/ambient/jim-typing.png?v=32"),
      ]);
      this._addPerson("pam", pamPhone, pamType, 1.46, 0.42, 7.5);
      this._addPerson("jim", jimPapers, jimType, 1.42, 0.62, 9.0);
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
    const halfW = studio.roomW / 2;
    const halfD = studio.roomD / 2;
    const pam = this.people.find((p) => p.name === "pam");
    const jim = this.people.find((p) => p.name === "jim");
    if (pam) {
      const px = -halfW + 2.55;
      const pz = halfD - 1.45;
      pam.group.position.set(px - 0.18, 0.02, pz + 0.02);
    }
    if (jim) {
      const clump = studio._salesClump || { cx: 0.72, cz: 1.05 };
      // Back-right bay chair, facing the desk (+Z).
      jim.group.position.set(clump.cx + 0.50, 0.02, clump.cz - 1.12);
    }
  }

  update(dt, camera) {
    if (!this.ready) return;
    const t = performance.now() / 1000;
    for (const p of this.people) {
      p.group.quaternion.copy(camera.quaternion);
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
