import * as THREE from "https://esm.sh/three@0.170.0";

// v36: Realistic 3D seated coworker GLB models (matching production GLB realism).
// Ambient office life only: no status pills, no roster entries, no flow nodes, not pickable.

const CHARACTER_CONFIGS = [
  { id: "pam",      name: "Pam Beesly",      modelUrl: "./assets/models/coworker-pam.glb?v=37c",      targetHeight: 1.30, x: -5.90, z: -1.55, yaw: Math.PI / 2,  phase: 0.0 },
  { id: "jim",      name: "Jim Halpert",     modelUrl: "./assets/models/coworker-jim.glb?v=37c",      targetHeight: 1.38, x: -1.55, z: -2.35, yaw: 0,            phase: 1.1 },
  { id: "phyllis",  name: "Phyllis Vance",   modelUrl: "./assets/models/coworker-phyllis.glb?v=37c",  targetHeight: 1.30, x:  0.96, z: -0.25, yaw: Math.PI / 2,  phase: 2.3 },
  { id: "stanley",  name: "Stanley Hudson",  modelUrl: "./assets/models/coworker-stanley.glb?v=37c",  targetHeight: 1.34, x:  3.64, z: -0.25, yaw: -Math.PI / 2, phase: 3.4 },
  { id: "angela",   name: "Angela Martin",   modelUrl: "./assets/models/coworker-angela.glb?v=37c",   targetHeight: 1.24, x: -5.55, z:  2.10, yaw: 0,            phase: 4.5 },
  { id: "kevin",    name: "Kevin Malone",    modelUrl: "./assets/models/coworker-kevin.glb?v=37c",    targetHeight: 1.36, x: -5.55, z:  4.60, yaw: Math.PI,      phase: 5.2 },
  { id: "oscar",    name: "Oscar Martinez",  modelUrl: "./assets/models/coworker-oscar.glb?v=37c",    targetHeight: 1.33, x: -3.55, z:  3.35, yaw: -Math.PI / 2, phase: 0.7 },
  { id: "meredith", name: "Meredith Palmer", modelUrl: "./assets/models/coworker-meredith.glb?v=37c", targetHeight: 1.31, x: -2.60, z:  4.35, yaw: Math.PI / 2,  phase: 1.9 },
];

function disableRaycast(obj) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
      c.raycast = () => {};
    }
  });
}

export class AmbientCoworkers {
  constructor(studio) {
    this.studio = studio;
    this.group = new THREE.Group();
    this.group.name = "ambient-coworkers";
    this.studio.scene.add(this.group);
    this.items = [];
    this.people = [];
    this.ready = false;
    this._t = 0;
    this._build();
  }

  _build() {
    let pending = CHARACTER_CONFIGS.length;
    const markDone = () => {
      pending = Math.max(0, pending - 1);
      if (pending === 0) {
        this.ready = true;
        this.layout();
      }
    };

    for (const cfg of CHARACTER_CONFIGS) {
      const rig = new THREE.Group();
      rig.name = "ambient-" + cfg.id;
      rig.userData.ambientId = cfg.id;
      rig.userData.ambientName = cfg.name;
      rig.userData.assetType = "glb";
      rig.userData.modelUrl = cfg.modelUrl;
      rig.userData.loaded = false;

      const modelSlot = new THREE.Group();
      rig.add(modelSlot);
      this.group.add(rig);

      const item = { cfg, rig, modelSlot, name: cfg.id, group: rig, seatContactY: 0.48, assetType: "glb", loaded: false };
      this.items.push(item);
      this.people.push(item);

      this.studio._loadGLBCached(cfg.modelUrl)
        .then((templateScene) => {
          const root = templateScene.clone(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = box.getSize(new THREE.Vector3());
          const center = box.getCenter(new THREE.Vector3());
          const scale = size.y > 0.001 ? cfg.targetHeight / size.y : 1.0;
          root.scale.setScalar(scale);
          root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
          disableRaycast(root);
          modelSlot.add(root);
          rig.userData.loaded = true;
          item.loaded = true;
        })
        .catch((err) => {
          console.error("[AmbientCoworkers] Failed to load GLB:", cfg.modelUrl, err);
        })
        .finally(markDone);
    }
    this.layout();
  }

  layout() {
    const ox = this.studio.scrantonOffsetX || 0;
    const oz = this.studio.scrantonOffsetZ || 0;
    for (const it of this.items) {
      it.rig.position.set(ox + it.cfg.x, 0, oz + it.cfg.z);
      it.rig.rotation.y = it.cfg.yaw;
    }
  }

  update(dt) {
    if (!this.ready || !this.items.length) return;
    this._t += Math.min(dt, 0.05);
    const t = this._t;
    for (const it of this.items) {
      const p = it.cfg.phase;
      it.modelSlot.position.y = Math.sin(t * 1.45 + p) * 0.004;
      it.modelSlot.rotation.y = Math.sin(t * 0.45 + p) * 0.035;
    }
  }
}
