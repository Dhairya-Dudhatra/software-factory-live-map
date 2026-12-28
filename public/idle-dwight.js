// Idle Dwight Schrute — Alternating Goju-Ryu Karate Kata (S2E6) & Hardcore Parkour (S6E1)
// Renders in the open Scranton bullpen foreground whenever 0 cloud agents are active.

const BONE_NAMES = [
  "Hips", "Spine", "Chest", "Neck", "Head",
  "LeftUpperArm", "LeftForearm", "LeftHand",
  "RightUpperArm", "RightForearm", "RightHand",
  "LeftThigh", "LeftShin", "LeftFoot",
  "RightThigh", "RightShin", "RightFoot",
];

const EASINGS = {
  linear: (t) => t,
  easeInOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  snapOut: (t) => 1 - Math.pow(1 - t, 3.2),
  easeIn: (t) => t * t * t,
  smooth: (t) => t * t * (3 - 2 * t),
  bounce: (t) => {
    const u = 1 - Math.pow(1 - t, 2.6);
    return u + Math.sin(t * Math.PI) * 0.055;
  },
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// ============================================================================
// KARATE KATA POSE LIBRARY (The Fight, S2E6) — ~7.8s cycle
// Facing slightly toward the isometric camera (+Z/+X, wyaw = 0.28)
// ============================================================================
const K_YAW = 0.28;

const K_READY = {
  wx: 0, wz: 0, wyaw: K_YAW, hx: 0, hy: 0, hz: 0,
  b: {
    Spine: [0.02, 0, 0],
    Head: [-0.02, 0, 0],
    LeftUpperArm: [0, 0, 0.07], RightUpperArm: [0, 0, -0.07],
    LeftForearm: [-0.08, 0, 0], RightForearm: [-0.08, 0, 0],
  },
};

const K_BOW = {
  wx: 0, wz: 0, wyaw: K_YAW, hx: 0, hy: -0.04, hz: 0,
  b: {
    Hips: [0.18, 0, 0],
    Spine: [0.30, 0, 0],
    Chest: [0.28, 0, 0],
    Neck: [0.12, 0, 0],
    Head: [0.16, 0, 0],
    LeftUpperArm: [-0.14, 0, 0.04], RightUpperArm: [-0.14, 0, -0.04],
    LeftForearm: [-0.08, 0, 0], RightForearm: [-0.08, 0, 0],
    LeftThigh: [-0.18, 0, 0], RightThigh: [-0.18, 0, 0],
    LeftShin: [0.14, 0, 0], RightShin: [0.14, 0, 0],
  },
};

const K_STEP_OUT = {
  wx: 0, wz: 0.04, wyaw: K_YAW, hx: 0.05, hy: 0.04, hz: 0,
  b: {
    Hips: [0.05, 0, 0],
    Spine: [0.04, 0, 0],
    LeftThigh: [-0.45, 0.12, 0.30], LeftShin: [0.75, 0, 0], LeftFoot: [-0.20, 0, 0],
    RightThigh: [-0.22, -0.06, -0.15], RightShin: [0.36, 0, 0], RightFoot: [-0.14, 0, 0],
    LeftUpperArm: [-0.35, 0.12, 0.30], LeftForearm: [-1.45, 0, -0.18],
    RightUpperArm: [-0.35, -0.12, -0.30], RightForearm: [-1.45, 0, 0.18],
  },
};

const K_HORSE = {
  wx: 0, wz: 0.06, wyaw: K_YAW, hx: 0, hy: -0.24, hz: 0,
  b: {
    Hips: [0.07, 0, 0],
    Spine: [0.06, 0, 0],
    Chest: [0.04, 0, 0],
    Head: [-0.08, 0.03, 0],
    LeftThigh: [-0.78, 0.18, 0.44], LeftShin: [1.18, 0, -0.14], LeftFoot: [-0.38, 0, -0.26],
    RightThigh: [-0.78, -0.18, -0.44], RightShin: [1.18, 0, 0.14], RightFoot: [-0.38, 0, 0.26],
    LeftUpperArm: [-0.42, 0.16, 0.36], LeftForearm: [-1.74, 0, -0.22],
    RightUpperArm: [-0.42, -0.16, -0.36], RightForearm: [-1.74, 0, 0.22],
  },
};

// Double defensive X-block (rising high cross-forearm block)
const K_XBLOCK_LOW = {
  wx: 0, wz: 0.06, wyaw: K_YAW, hx: 0, hy: -0.27, hz: 0,
  b: {
    Hips: [0.12, 0, 0], Spine: [0.08, 0, 0], Chest: [0.06, 0, 0], Head: [-0.14, 0, 0],
    LeftThigh: [-0.84, 0.18, 0.46], LeftShin: [1.26, 0, -0.14], LeftFoot: [-0.40, 0, -0.26],
    RightThigh: [-0.84, -0.18, -0.46], RightShin: [1.26, 0, 0.14], RightFoot: [-0.40, 0, 0.26],
    LeftUpperArm: [-0.78, 0.42, -0.22], LeftForearm: [-0.62, -0.15, -0.32],
    RightUpperArm: [-0.78, -0.42, 0.22], RightForearm: [-0.62, 0.15, 0.32],
  },
};

const K_XBLOCK_HIGH = {
  wx: 0, wz: 0.06, wyaw: K_YAW, hx: 0, hy: -0.21, hz: 0.02,
  b: {
    Hips: [0.04, 0, 0], Spine: [0.02, 0, 0], Chest: [-0.04, 0, 0], Head: [0.02, 0, 0],
    LeftThigh: [-0.74, 0.18, 0.44], LeftShin: [1.14, 0, -0.14], LeftFoot: [-0.38, 0, -0.25],
    RightThigh: [-0.74, -0.18, -0.44], RightShin: [1.14, 0, 0.14], RightFoot: [-0.38, 0, 0.25],
    LeftUpperArm: [-2.08, 0.38, 0.32], LeftForearm: [-1.12, -0.28, -0.58],
    RightUpperArm: [-2.02, -0.38, -0.32], RightForearm: [-1.12, 0.28, 0.58],
  },
};

// Front bow-and-arrow stance + snappy stepping lunge punch!
const K_LUNGE_PUNCH = {
  wx: 0.10, wz: 0.22, wyaw: K_YAW + 0.24, hx: 0, hy: -0.22, hz: 0.08,
  b: {
    Hips: [0.10, -0.28, 0],
    Spine: [0.08, -0.26, 0.04],
    Chest: [0.04, -0.36, 0.04],
    Head: [-0.10, 0.52, -0.04],
    // Front left leg deeply bent, back right leg braced straight
    LeftThigh: [-0.92, 0.08, 0.14], LeftShin: [1.28, 0, 0], LeftFoot: [-0.34, 0, 0],
    RightThigh: [0.46, -0.12, -0.14], RightShin: [0.22, 0, 0], RightFoot: [-0.26, 0, 0],
    // Snappy left lunge punch extended straight out, right chambered at hip!
    LeftUpperArm: [-1.52, 0.22, 0.24], LeftForearm: [-0.08, 0, -0.04],
    RightUpperArm: [0.28, -0.20, -0.32], RightForearm: [-1.85, 0, 0.22],
  },
};

// Twisting right knife-hand karate chop (shoulders + spine + hips rotating into strike!)
const K_CHOP_R = {
  wx: 0.06, wz: 0.18, wyaw: K_YAW - 0.14, hx: 0, hy: -0.26, hz: 0.06,
  b: {
    Hips: [0.08, 0.26, 0],
    Spine: [0.06, 0.30, -0.06],
    Chest: [0.04, 0.44, -0.05],
    Head: [-0.08, -0.46, 0.05],
    LeftThigh: [-0.82, 0.18, 0.44], LeftShin: [1.22, 0, -0.15], LeftFoot: [-0.38, 0, -0.25],
    RightThigh: [-0.82, -0.18, -0.44], RightShin: [1.22, 0, 0.15], RightFoot: [-0.38, 0, 0.25],
    // Right knife-hand slicing diagonally across!
    RightUpperArm: [-1.42, -0.48, -0.68], RightForearm: [-0.14, 0.15, 0.12], RightHand: [0, 0, -0.18],
    LeftUpperArm: [-0.36, 0.24, 0.38], LeftForearm: [-1.84, 0, -0.22],
  },
};

// Spinning backfist / elbow strike — coiled mid-spin (wyaw + PI) & snap finish (wyaw + 2*PI)
const K_SPIN_MID = {
  wx: 0.02, wz: 0.12, wyaw: K_YAW - Math.PI, hx: 0, hy: -0.14, hz: 0,
  b: {
    Hips: [0.08, -0.30, 0], Spine: [0.06, -0.24, 0], Chest: [0.04, -0.32, 0], Head: [-0.06, -0.48, 0],
    LeftThigh: [-0.46, 0.08, 0.18], LeftShin: [0.78, 0, 0], LeftFoot: [-0.28, 0, 0],
    RightThigh: [-0.52, -0.08, -0.16], RightShin: [0.92, 0, 0], RightFoot: [0.10, 0, 0],
    LeftUpperArm: [-1.05, 0.35, 0.65], LeftForearm: [-1.62, 0, -0.30],
    RightUpperArm: [-1.20, -0.45, -0.78], RightForearm: [-1.48, 0, 0.25],
  },
};

const K_SPIN_STRIKE = {
  wx: 0.02, wz: 0.12, wyaw: K_YAW - Math.PI * 2, hx: 0, hy: -0.23, hz: 0.05,
  b: {
    Hips: [0.08, -0.24, 0], Spine: [0.06, -0.28, 0.05], Chest: [0.04, -0.42, 0.05], Head: [-0.06, 0.56, -0.04],
    LeftThigh: [-0.78, 0.18, 0.42], LeftShin: [1.18, 0, -0.14], LeftFoot: [-0.38, 0, -0.24],
    RightThigh: [-0.78, -0.18, -0.42], RightShin: [1.18, 0, 0.14], RightFoot: [-0.38, 0, 0.24],
    // Whipping right backfist / elbow follow-through!
    RightUpperArm: [-1.38, -0.68, -0.95], RightForearm: [-0.35, 0.22, 0.20],
    LeftUpperArm: [-0.55, 0.26, 0.42], LeftForearm: [-1.76, 0, -0.24],
  },
};

// High chamber on slightly bent standing left leg
const K_CHAMBER = {
  wx: 0, wz: 0.08, wyaw: K_YAW - Math.PI * 2, hx: 0.08, hy: -0.10, hz: 0,
  b: {
    Hips: [-0.06, 0.22, 0.12],
    Spine: [-0.05, -0.08, 0.08],
    Chest: [0.04, -0.14, 0.05],
    Head: [0.06, -0.06, -0.14],
    LeftThigh: [-0.24, 0, -0.10], LeftShin: [0.44, 0, 0], LeftFoot: [-0.20, 0, 0],
    RightThigh: [-1.44, -0.12, -0.18], RightShin: [1.88, 0, 0], RightFoot: [0.24, 0, 0],
    LeftUpperArm: [-0.95, 0.26, 0.54], LeftForearm: [-1.52, 0, -0.26],
    RightUpperArm: [-0.88, -0.26, -0.58], RightForearm: [-1.48, 0, 0.26],
  },
};

// Snappy Side Kick (hips open sideways, torso counterbalanced!)
const K_SIDE_KICK = {
  wx: 0, wz: 0.08, wyaw: K_YAW - Math.PI * 2 + 0.42, hx: 0.14, hy: -0.07, hz: 0,
  b: {
    Hips: [-0.14, 0.55, 0.36],
    Spine: [-0.08, -0.22, 0.22],
    Chest: [0.04, -0.32, 0.14],
    Head: [0.10, -0.45, -0.34],
    LeftThigh: [-0.16, 0.15, -0.20], LeftShin: [0.28, 0, 0], LeftFoot: [-0.12, 0, 0.12],
    RightThigh: [-1.55, -0.22, -0.58], RightShin: [0.10, 0, 0], RightFoot: [0.15, 0, 0.25],
    LeftUpperArm: [-1.08, 0.34, 0.78], LeftForearm: [-1.26, 0, -0.24],
    RightUpperArm: [-0.68, -0.38, -0.86], RightForearm: [-1.22, 0, 0.22],
  },
};

// Front Snap Kick (hips square, right leg snapping straight forward!)
const K_FRONT_KICK = {
  wx: 0, wz: 0.10, wyaw: K_YAW - Math.PI * 2, hx: 0.09, hy: -0.06, hz: 0,
  b: {
    Hips: [-0.24, 0.18, 0.14],
    Spine: [-0.14, -0.10, 0.08],
    Chest: [0.04, -0.14, 0.05],
    Head: [0.18, -0.06, -0.14],
    LeftThigh: [-0.14, 0, -0.12], LeftShin: [0.26, 0, 0], LeftFoot: [-0.12, 0, 0.06],
    RightThigh: [-1.76, -0.08, -0.12], RightShin: [0.08, 0, 0], RightFoot: [0.42, 0, 0],
    LeftUpperArm: [-1.02, 0.28, 0.62], LeftForearm: [-1.36, 0, -0.22],
    RightUpperArm: [-0.82, -0.28, -0.66], RightForearm: [-1.32, 0, 0.22],
  },
};

// Deep-breath Kiai settle (chest rises, hands sweeping gracefully down)
const K_KIAI_RISE = {
  wx: 0, wz: 0.04, wyaw: K_YAW - Math.PI * 2, hx: 0, hy: -0.08, hz: 0,
  b: {
    Hips: [0.02, 0, 0], Spine: [-0.04, 0, 0], Chest: [-0.08, 0, 0], Head: [0.06, 0, 0],
    LeftThigh: [-0.36, 0.12, 0.26], LeftShin: [0.60, 0, -0.08], LeftFoot: [-0.24, 0, -0.16],
    RightThigh: [-0.36, -0.12, -0.26], RightShin: [0.60, 0, 0.08], RightFoot: [-0.24, 0, 0.16],
    LeftUpperArm: [-1.35, 0.22, 0.72], LeftForearm: [-0.72, 0, -0.20],
    RightUpperArm: [-1.35, -0.22, -0.72], RightForearm: [-0.72, 0, 0.20],
  },
};

const K_KIAI_SETTLE = {
  wx: 0, wz: 0, wyaw: K_YAW - Math.PI * 2, hx: 0, hy: -0.04, hz: 0,
  b: {
    Hips: [0.04, 0, 0], Spine: [0.02, 0, 0], Chest: [0.02, 0, 0], Head: [-0.02, 0, 0],
    LeftThigh: [-0.18, 0.06, 0.12], LeftShin: [0.32, 0, 0], LeftFoot: [-0.14, 0, 0],
    RightThigh: [-0.18, -0.06, -0.12], RightShin: [0.32, 0, 0], RightFoot: [-0.14, 0, 0],
    LeftUpperArm: [-0.42, 0.18, 0.24], LeftForearm: [-0.62, 0, -0.16],
    RightUpperArm: [-0.42, -0.18, -0.24], RightForearm: [-0.62, 0, 0.16],
  },
};

const K_BOW_END = { ...K_BOW, wyaw: K_YAW - Math.PI * 2 };
const K_READY_END = { ...K_READY, wyaw: K_YAW - Math.PI * 2 };

const KARATE_TRACK = [
  { t: 0.00, ...K_READY },
  { t: 0.05, ...K_BOW, ease: "easeInOut" },
  { t: 0.09, ...K_BOW, ease: "linear" },
  { t: 0.13, ...K_READY, ease: "snapOut" },
  { t: 0.16, ...K_STEP_OUT, ease: "easeIn" },
  { t: 0.21, ...K_HORSE, ease: "snapOut" },
  { t: 0.24, ...K_XBLOCK_LOW, ease: "easeIn" },
  { t: 0.29, ...K_XBLOCK_HIGH, ease: "snapOut" },
  { t: 0.32, ...K_XBLOCK_HIGH, ease: "linear" },
  { t: 0.38, ...K_LUNGE_PUNCH, ease: "snapOut" },
  { t: 0.42, ...K_LUNGE_PUNCH, ease: "linear" },
  { t: 0.47, ...K_CHOP_R, ease: "snapOut" },
  { t: 0.51, ...K_CHOP_R, ease: "linear" },
  { t: 0.55, ...K_SPIN_MID, ease: "easeIn" },
  { t: 0.60, ...K_SPIN_STRIKE, ease: "snapOut" },
  { t: 0.63, ...K_SPIN_STRIKE, ease: "linear" },
  { t: 0.68, ...K_CHAMBER, ease: "easeInOut" },
  { t: 0.73, ...K_SIDE_KICK, ease: "snapOut" },
  { t: 0.76, ...K_SIDE_KICK, ease: "linear" },
  { t: 0.79, ...K_CHAMBER, ease: "easeInOut" },
  { t: 0.83, ...K_FRONT_KICK, ease: "snapOut" },
  { t: 0.86, ...K_FRONT_KICK, ease: "linear" },
  { t: 0.89, ...K_HORSE, wyaw: K_YAW - Math.PI * 2, hy: -0.14, ease: "bounce" },
  { t: 0.92, ...K_KIAI_RISE, ease: "easeInOut" },
  { t: 0.95, ...K_KIAI_SETTLE, ease: "smooth" },
  { t: 0.975, ...K_BOW_END, ease: "easeInOut" },
  { t: 1.00, ...K_READY_END, ease: "easeInOut" },
];

// ============================================================================
// HARDCORE PARKOUR POSE LIBRARY (Gossip, S6E1) — ~8.6s cycle
// Obstacles in local space:
//   Coffee table at (-0.32, 0, 0.02), tabletop y = 0.48
//   Stacked Dunder Mifflin paper boxes at (+0.78, 0, 0.04), top y = 0.58
// ============================================================================
const YAW_R = Math.PI * 0.48;
const YAW_L = -Math.PI * 0.52;

const P_CROUCH_POINT = {
  wx: -1.42, wz: 0.04, wyaw: YAW_R, hx: 0, hy: -0.23, hz: 0,
  b: {
    Hips: [0.24, 0, 0], Spine: [0.18, -0.16, 0], Chest: [0.12, -0.22, 0], Head: [-0.28, 0.34, 0],
    LeftThigh: [-0.90, 0.08, 0.16], LeftShin: [1.32, 0, 0], LeftFoot: [-0.36, 0, 0],
    RightThigh: [-0.64, -0.08, -0.14], RightShin: [1.04, 0, 0], RightFoot: [-0.36, 0, 0],
    // Two-finger dramatic point toward the obstacle course!
    RightUpperArm: [-1.46, -0.16, -0.14], RightForearm: [-0.12, 0, 0],
    LeftUpperArm: [-0.38, 0.22, 0.44], LeftForearm: [-1.38, 0, 0],
  },
};

const P_RUN_A = (wx, wz, wyaw) => ({
  wx, wz, wyaw, hx: 0, hy: -0.06, hz: 0,
  b: {
    Hips: [0.26, 0.15, 0], Spine: [0.14, -0.15, 0], Chest: [0.08, -0.24, 0], Head: [-0.28, 0.20, 0],
    LeftThigh: [-1.12, 0, 0.08], LeftShin: [1.48, 0, 0], LeftFoot: [-0.20, 0, 0],
    RightThigh: [0.60, 0, -0.08], RightShin: [0.80, 0, 0], RightFoot: [0.28, 0, 0],
    LeftUpperArm: [0.76, 0, 0.22], LeftForearm: [-1.54, 0, 0],
    RightUpperArm: [-1.08, 0, -0.22], RightForearm: [-1.60, 0, 0],
  },
});

const P_RUN_B = (wx, wz, wyaw) => ({
  wx, wz, wyaw, hx: 0, hy: -0.06, hz: 0,
  b: {
    Hips: [0.26, -0.15, 0], Spine: [0.14, 0.15, 0], Chest: [0.08, 0.24, 0], Head: [-0.28, -0.20, 0],
    RightThigh: [-1.12, 0, -0.08], RightShin: [1.48, 0, 0], RightFoot: [-0.20, 0, 0],
    LeftThigh: [0.60, 0, 0.08], LeftShin: [0.80, 0, 0], LeftFoot: [0.28, 0, 0],
    RightUpperArm: [0.76, 0, -0.22], RightForearm: [-1.54, 0, 0],
    LeftUpperArm: [-1.08, 0, 0.22], LeftForearm: [-1.60, 0, 0],
  },
});

// Plant crouch before coffee table speed-vault
const P_VAULT_PLANT = {
  wx: -0.78, wz: 0.04, wyaw: YAW_R, hx: 0, hy: -0.20, hz: 0,
  b: {
    Hips: [0.36, 0, 0], Spine: [0.22, -0.10, 0], Chest: [0.14, -0.12, 0], Head: [-0.36, 0.14, 0],
    LeftThigh: [-0.94, 0, 0.14], LeftShin: [1.38, 0, 0], LeftFoot: [-0.38, 0, 0],
    RightThigh: [-0.74, 0, -0.14], RightShin: [1.18, 0, 0], RightFoot: [-0.36, 0, 0],
    // Right hand reaching forward toward the coffee table!
    RightUpperArm: [-1.32, -0.12, -0.22], RightForearm: [-0.22, 0, 0],
    LeftUpperArm: [0.72, 0, 0.36], LeftForearm: [-0.95, 0, 0],
  },
};

// One-hand Speed-Vault over coffee table (-0.32): right hand plants on table, legs sweep cleanly over!
const P_SPEED_VAULT = {
  wx: -0.30, wz: 0.04, wyaw: YAW_R - 0.32, hx: 0, hy: 0.44, hz: 0,
  b: {
    Hips: [0.28, -0.26, -0.34],
    Spine: [0.16, 0.18, 0.18],
    Chest: [0.08, 0.16, 0.14],
    Head: [-0.28, 0.24, -0.10],
    // Legs swept cleanly sideways & tucked high above tabletop
    LeftThigh: [-1.22, 0.18, 0.48], LeftShin: [1.65, 0, 0], LeftFoot: [0.32, 0, 0],
    RightThigh: [-0.98, -0.10, 0.18], RightShin: [1.45, 0, 0], RightFoot: [0.28, 0, 0],
    // Right arm pushing down off tabletop, left arm flaring upward for balance!
    RightUpperArm: [-0.62, 0.14, -0.28], RightForearm: [-0.14, 0, 0],
    LeftUpperArm: [-0.85, 0.12, 1.42], LeftForearm: [-0.55, 0, 0],
  },
};

// Tight bent-knee landing & gather between coffee table and Dunder Mifflin boxes
const P_MID_LAND = {
  wx: 0.20, wz: 0.04, wyaw: YAW_R, hx: 0, hy: -0.24, hz: 0,
  b: {
    Hips: [0.34, 0, 0], Spine: [0.20, 0, 0], Chest: [0.12, 0, 0], Head: [-0.36, 0, 0],
    LeftThigh: [-0.98, 0.08, 0.18], LeftShin: [1.44, 0, 0], LeftFoot: [-0.40, 0, 0],
    RightThigh: [-0.86, -0.08, -0.18], RightShin: [1.32, 0, 0], RightFoot: [-0.38, 0, 0],
    LeftUpperArm: [0.84, 0, 0.36], LeftForearm: [-0.92, 0, 0],
    RightUpperArm: [0.84, 0, -0.36], RightForearm: [-0.92, 0, 0],
  },
};

// Explosive Tucked-Knee Leap over the stacked Dunder Mifflin paper boxes (+0.78, height 0.58m)!
const P_BOX_LEAP = {
  wx: 0.80, wz: 0.04, wyaw: YAW_R - 0.18, hx: 0, hy: 0.66, hz: 0,
  b: {
    Hips: [0.26, -0.20, 0.08],
    Spine: [0.14, 0.14, -0.06],
    Chest: [0.06, 0.12, 0],
    Head: [-0.26, 0.22, 0],
    // Both knees tucked extra high to clear the 0.58m box stack!
    LeftThigh: [-1.52, 0.14, 0.26], LeftShin: [1.98, 0, 0], LeftFoot: [0.34, 0, 0],
    RightThigh: [-1.32, -0.14, -0.24], RightShin: [1.88, 0, 0], RightFoot: [0.34, 0, 0],
    // Arms flung wide for glorious parkour balance!
    LeftUpperArm: [-0.52, 0, 1.56], LeftForearm: [-0.46, 0, 0],
    RightUpperArm: [-0.68, 0, -1.56], RightForearm: [-0.50, 0, 0],
  },
};

// Dramatic 3-Point Superhero Crouch Landing!
const P_HERO_LAND = {
  wx: 1.42, wz: 0.04, wyaw: 0.36, hx: 0, hy: -0.32, hz: 0,
  b: {
    Hips: [0.44, -0.18, 0], Spine: [0.28, 0.12, 0], Chest: [0.18, 0.14, 0], Head: [-0.52, -0.14, 0],
    LeftThigh: [-1.20, 0.18, 0.34], LeftShin: [1.66, 0, -0.10], LeftFoot: [-0.38, 0, -0.20],
    RightThigh: [-0.90, -0.14, -0.26], RightShin: [1.48, 0, 0.10], RightFoot: [-0.38, 0, 0.18],
    // Right hand touching carpet, left arm swept dramatically back!
    RightUpperArm: [-1.20, 0.18, -0.16], RightForearm: [-0.16, 0, 0],
    LeftUpperArm: [0.70, 0.16, 0.98], LeftForearm: [-0.44, 0, 0],
  },
};

// Triumphant two-arm victory fist pump!
const P_VICTORY_PUMP = {
  wx: 1.42, wz: 0.04, wyaw: 0.22, hx: 0, hy: 0.04, hz: 0,
  b: {
    Hips: [-0.04, 0, 0], Spine: [-0.08, 0, 0], Chest: [-0.10, 0, 0], Head: [0.06, 0, 0],
    LeftThigh: [-0.10, 0.08, 0.16], LeftShin: [0.18, 0, 0], LeftFoot: [-0.08, 0, 0],
    RightThigh: [-0.10, -0.08, -0.16], RightShin: [0.18, 0, 0], RightFoot: [-0.08, 0, 0],
    LeftUpperArm: [-2.48, 0.16, 0.56], LeftForearm: [-0.52, 0, -0.14],
    RightUpperArm: [-2.48, -0.16, -0.56], RightForearm: [-0.52, 0, 0.14],
  },
};

// Proud glance back-left toward Michael Scott's glass office!
const P_GLANCE_MICHAEL = {
  wx: 1.42, wz: 0.04, wyaw: -0.35, hx: 0, hy: 0.0, hz: 0,
  b: {
    Hips: [0, -0.12, 0], Spine: [-0.02, -0.18, 0], Chest: [-0.04, -0.26, 0], Head: [-0.04, -0.55, 0],
    LeftThigh: [-0.08, 0.06, 0.14], LeftShin: [0.16, 0, 0], LeftFoot: [-0.08, 0, 0],
    RightThigh: [-0.08, -0.06, -0.14], RightShin: [0.16, 0, 0], RightFoot: [-0.08, 0, 0],
    LeftUpperArm: [-1.15, 0.22, 0.58], LeftForearm: [-1.45, 0, -0.18],
    RightUpperArm: [-1.15, -0.22, -0.58], RightForearm: [-1.45, 0, 0.18],
  },
};

const PARKOUR_TRACK = [
  { t: 0.00, ...P_CROUCH_POINT },
  { t: 0.08, ...P_CROUCH_POINT, ease: "linear" },
  { t: 0.13, ...P_RUN_A(-1.22, 0.04, YAW_R), ease: "easeIn" },
  { t: 0.19, ...P_RUN_B(-0.98, 0.04, YAW_R), ease: "linear" },
  { t: 0.24, ...P_VAULT_PLANT, ease: "easeInOut" },
  { t: 0.31, ...P_SPEED_VAULT, ease: "snapOut" },
  { t: 0.38, ...P_MID_LAND, ease: "bounce" },
  { t: 0.43, ...P_MID_LAND, hy: -0.26, ease: "easeIn" },
  { t: 0.52, ...P_BOX_LEAP, ease: "snapOut" },
  { t: 0.62, ...P_HERO_LAND, ease: "bounce" },
  { t: 0.69, ...P_HERO_LAND, ease: "linear" },
  { t: 0.75, ...P_VICTORY_PUMP, ease: "snapOut" },
  { t: 0.80, ...P_GLANCE_MICHAEL, ease: "easeInOut" },
  { t: 0.85, ...P_GLANCE_MICHAEL, ease: "linear" },
  // Jog cleanly around the front (wz = +0.52) back to the start mark so he never clips the obstacles!
  { t: 0.89, ...P_RUN_A(0.75, 0.52, YAW_L), ease: "easeInOut" },
  { t: 0.93, ...P_RUN_B(-0.15, 0.54, YAW_L), ease: "linear" },
  { t: 0.97, ...P_RUN_A(-1.05, 0.40, YAW_L), ease: "linear" },
  { t: 1.00, ...P_CROUCH_POINT, ease: "easeInOut" },
];

// ============================================================================
// TRANSITION TRACKS (~1.5s catching breath, scanning bullpen, adjusting tie)
// ============================================================================
function buildTransitionTrack(fromPose, toPose, scanX, scanZ) {
  const breathe = {
    wx: scanX, wz: scanZ, wyaw: 0.22, hx: 0, hy: -0.04, hz: 0,
    b: {
      Hips: [0.06, 0, 0], Spine: [0.08, 0, 0], Chest: [0.06, 0, 0], Head: [-0.08, -0.35, 0],
      LeftThigh: [-0.14, 0.05, 0.10], LeftShin: [0.24, 0, 0], LeftFoot: [-0.10, 0, 0],
      RightThigh: [-0.14, -0.05, -0.10], RightShin: [0.24, 0, 0], RightFoot: [-0.10, 0, 0],
      // Hands on hips / catching breath
      LeftUpperArm: [-0.15, 0.18, 0.42], LeftForearm: [-1.18, 0, -0.38],
      RightUpperArm: [-0.15, -0.18, -0.42], RightForearm: [-1.18, 0, 0.38],
    },
  };
  const adjustTie = {
    wx: scanX, wz: scanZ, wyaw: 0.34, hx: 0, hy: 0, hz: 0,
    b: {
      Hips: [0, 0, 0], Spine: [0.02, 0.06, 0], Chest: [0.02, 0.08, 0], Head: [-0.04, 0.38, 0],
      LeftUpperArm: [-0.04, 0, 0.08], LeftForearm: [-0.12, 0, 0],
      // Right hand briefly straightening mustard tie!
      RightUpperArm: [-0.72, -0.36, -0.22], RightForearm: [-1.62, 0.18, 0.32],
    },
  };
  return [
    { t: 0.00, ...fromPose },
    { t: 0.32, ...breathe, ease: "easeInOut" },
    { t: 0.66, ...adjustTie, ease: "easeInOut" },
    { t: 1.00, ...toPose, ease: "easeInOut" },
  ];
}

const TRANS_K_TO_P = buildTransitionTrack(
  { ...K_READY, wyaw: K_YAW },
  P_CROUCH_POINT,
  -0.65,
  0.34
);

const TRANS_P_TO_K = buildTransitionTrack(
  { ...P_CROUCH_POINT, wyaw: YAW_R },
  { ...K_READY, wyaw: K_YAW },
  -0.65,
  0.30
);

// Super-cycle durations (seconds)
const DUR_KARATE = 7.8;
const DUR_T1 = 1.5;
const DUR_PARKOUR = 8.6;
const DUR_T2 = 1.5;
const TOTAL_CYCLE = DUR_KARATE + DUR_T1 + DUR_PARKOUR + DUR_T2;

const PAPER_DIRS = [
  { vx:  0.42, vy: 1.38, vz:  0.36, rx: 4.2, ry: 2.1, rz: 3.0 },
  { vx: -0.36, vy: 1.52, vz:  0.44, rx: -3.8, ry: 3.2, rz: -2.4 },
  { vx:  0.54, vy: 1.24, vz: -0.28, rx: 3.4, ry: -2.8, rz: 4.1 },
  { vx: -0.24, vy: 1.62, vz: -0.34, rx: -4.4, ry: -1.9, rz: 2.8 },
  { vx:  0.20, vy: 1.44, vz:  0.52, rx: 2.9, ry: 3.6, rz: -3.5 },
  { vx: -0.48, vy: 1.18, vz:  0.18, rx: -3.2, ry: 2.4, rz: 3.8 },
];

function createDunderMifflinBoxTexture(THREE) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#c8a472";
  ctx.fillRect(0, 0, 256, 192);
  // Subtle cardboard fiber lines
  ctx.fillStyle = "rgba(95, 65, 32, 0.08)";
  for (let y = 0; y < 192; y += 6) ctx.fillRect(0, y, 256, 2);
  // Tape strip across top
  ctx.fillStyle = "#d9bd91";
  ctx.fillRect(0, 0, 256, 22);
  // White Dunder Mifflin label
  ctx.fillStyle = "#f7f5ef";
  ctx.fillRect(28, 52, 200, 92);
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 4;
  ctx.strokeRect(32, 56, 192, 84);
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 20px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("DUNDER MIFFLIN", 128, 92);
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.fillStyle = "#475569";
  ctx.fillText("PREMIUM COPY PAPER", 128, 118);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class IdleDwightController {
  constructor({ THREE, studio, anchorPos }) {
    this.THREE = THREE;
    this.studio = studio;
    this.anchorPos = anchorPos.clone();

    this.active = false;
    this.loaded = false;
    this.loading = false;
    this.elapsed = 0;
    this.mode = "karate"; // "karate" | "parkour"
    this._previewLock = null; // optional { mode, normT } for deterministic keyframe capture

    this.root = new THREE.Group();
    this.root.position.copy(this.anchorPos);
    this.root.visible = false;

    this.dwightRoot = new THREE.Group();
    this.root.add(this.dwightRoot);

    this.modelSlot = new THREE.Group();
    this.dwightRoot.add(this.modelSlot);

    this.bones = {};
    this.restPos = {};
    this.rig = null;
    this.hitbox = null;
    this.contactShadow = null;
    this.swooshMesh = null;
    this.parkourGroup = null;
    this.flyingPapers = [];

    this._buildSupportingVisuals();
  }

  _buildSupportingVisuals() {
    const { THREE, studio } = this;

    // Ground contact shadow that follows Dwight's (wx, wz)
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.96, 0.96),
      new THREE.MeshBasicMaterial({
        map: studio._contactShadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.014;
    this.dwightRoot.add(this.contactShadow);

    // Invisible click hitbox that follows Dwight
    this.hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.46, 1.82, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this.hitbox.position.y = 0.91;
    this.hitbox.userData = {
      pickType: "idle",
      pickId: "dwight-standby",
      charName: "Dwight Schrute",
    };
    this.dwightRoot.add(this.hitbox);

    // Crisp subtle golden/white Karate strike swoosh arc
    const swooshGeo = new THREE.RingGeometry(0.38, 0.56, 20, 1, -0.4, Math.PI * 0.95);
    const swooshMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.swooshMesh = new THREE.Mesh(swooshGeo, swooshMat);
    this.swooshMesh.position.set(0, 1.24, 0.16);
    this.swooshMesh.rotation.x = Math.PI * 0.46;
    this.swooshMesh.visible = false;
    this.dwightRoot.add(this.swooshMesh);

    // Temporary Parkour Props (coffee table + stacked Dunder Mifflin paper boxes + 6 loose sheets)
    this.parkourGroup = new THREE.Group();
    this.parkourGroup.scale.setScalar(0.0001);
    this.parkourGroup.visible = false;

    // 1. Low bullpen coffee table at (-0.32, 0, 0.02), top at y = 0.48
    const tableGroup = new THREE.Group();
    const oakMat = studio.mat?.honeyOak || new THREE.MeshStandardMaterial({ color: 0xc89a64, roughness: 0.7 });
    const darkMetal = studio.mat?.charcoalPlastic || new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.65 });
    const tTop = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.045, 0.58), oakMat);
    tTop.position.y = 0.46;
    tTop.castShadow = true;
    tTop.receiveShadow = true;
    tableGroup.add(tTop);
    for (const [lx, lz] of [[-0.36, -0.23], [0.36, -0.23], [-0.36, 0.23], [0.36, 0.23]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.44, 0.045), darkMetal);
      leg.position.set(lx, 0.22, lz);
      leg.castShadow = true;
      tableGroup.add(leg);
    }
    tableGroup.position.set(-0.32, 0, 0.02);
    this.parkourGroup.add(tableGroup);

    // 2. Stacked pair of Dunder Mifflin cardboard paper boxes at (+0.78, 0, 0.04), total height = 0.58m
    const dmTex = createDunderMifflinBoxTexture(THREE);
    const boxSideMat = new THREE.MeshStandardMaterial({ map: dmTex, roughness: 0.88 });
    const boxPlainMat = new THREE.MeshStandardMaterial({ color: 0xc6a16f, roughness: 0.90 });
    const boxMats = [boxPlainMat, boxPlainMat, boxPlainMat, boxPlainMat, boxSideMat, boxSideMat];

    const boxStack = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.30, 0.36), boxMats);
    b1.position.set(0, 0.15, 0);
    b1.castShadow = true;
    b1.receiveShadow = true;
    boxStack.add(b1);

    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.28, 0.34), boxMats);
    b2.position.set(0.015, 0.44, -0.01);
    b2.rotation.y = 0.16;
    b2.castShadow = true;
    b2.receiveShadow = true;
    boxStack.add(b2);

    boxStack.position.set(0.78, 0, 0.04);
    this.parkourGroup.add(boxStack);

    // 3. Six loose printer sheets resting on the coffee table that blast upward on the speed-vault!
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xfdfcf8, roughness: 0.85, side: THREE.DoubleSide });
    this.flyingPapers = PAPER_DIRS.map((dir, i) => {
      const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.005, 0.27), paperMat);
      const basePos = new THREE.Vector3(-0.30 + (i - 2.5) * 0.025, 0.488 + i * 0.006, 0.02 + ((i % 3) - 1) * 0.025);
      const baseRotY = (i - 2.5) * 0.11;
      sheet.position.copy(basePos);
      sheet.rotation.y = baseRotY;
      sheet.castShadow = true;
      this.parkourGroup.add(sheet);
      return { mesh: sheet, basePos, baseRotY, dir };
    });

    this.root.add(this.parkourGroup);

    // Rig interface compatible with camera-navigation.js
    this.rig = {
      group: this.root,
      modelSlot: this.modelSlot,
      topY: 1.76,
      faceLocal: new THREE.Vector3(0, 1.56, 0.06),
      hitbox: this.hitbox,
    };
  }

  async _ensureLoaded() {
    if (this.loaded || this.loading) return;
    this.loading = true;
    const { THREE, studio } = this;
    try {
      await studio.initialRender;
      let gltf = null;
      for (let attempt = 0; ; attempt++) {
        try {
          gltf = await studio.gltfLoader.loadAsync("./assets/models/dwight-schrute-rigged.glb?v=31");
          break;
        } catch (err) {
          if (attempt >= 3) throw err;
          await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        }
      }
      const model = gltf.scene;
      const maxAniso = studio.renderer?.capabilities?.getMaxAnisotropy?.() || 8;
      model.traverse((obj) => {
        if (obj.isBone && BONE_NAMES.includes(obj.name)) {
          this.bones[obj.name] = obj;
          this.restPos[obj.name] = obj.position.clone();
        }
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!m) continue;
            if ("envMapIntensity" in m) m.envMapIntensity = 0.52;
            if (m.map) {
              m.map.colorSpace = THREE.SRGBColorSpace;
              m.map.anisotropy = maxAniso;
              m.map.generateMipmaps = true;
              m.map.minFilter = THREE.LinearMipmapLinearFilter;
              m.map.magFilter = THREE.LinearFilter;
              m.map.needsUpdate = true;
            }
            for (const tk of ["normalMap", "roughnessMap", "metalnessMap", "aoMap"]) {
              if (m[tk]) {
                m[tk].anisotropy = maxAniso;
                m[tk].needsUpdate = true;
              }
            }
            m.needsUpdate = true;
          }
        }
      });

      // Normalize height to 1.76m (matching active Dwight) with feet grounded at y = 0
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const scale = size.y > 0.01 ? 1.76 / size.y : 1;
      model.scale.setScalar(scale);
      model.updateMatrixWorld(true);
      const box2 = new THREE.Box3().setFromObject(model);
      model.position.set(
        -(box2.min.x + box2.max.x) * 0.5,
        -box2.min.y,
        -(box2.min.z + box2.max.z) * 0.5
      );
      this.modelSlot.add(model);
      this.rig.topY = 1.76;
      this.rig.faceLocal = new THREE.Vector3(0, 1.56, 0.08);
      this.loaded = true;
      this._applyPoseAt(this.elapsed);
    } catch (err) {
      console.warn("[IdleDwight] rigged model load failed:", err);
    } finally {
      this.loading = false;
    }
  }

  setAnchor(pos) {
    this.anchorPos.copy(pos);
    this.root.position.copy(pos);
  }

  setActive(active) {
    if (this.active === active) return;
    this.active = active;
    this.root.visible = active;
    if (active) {
      this._ensureLoaded();
    } else {
      this.parkourGroup.visible = false;
      this.swooshMesh.visible = false;
    }
  }

  getRig() {
    return this.rig;
  }

  getMode() {
    return this.mode;
  }

  getStatusText() {
    return this.mode === "parkour"
      ? "Standby · Hardcore Parkour"
      : "Standby · Karate Drill";
  }

  getLabelWorldPos(target) {
    const out = target || new this.THREE.Vector3();
    const hy = this.bones.Hips && this.restPos.Hips
      ? Math.max(-0.25, this.bones.Hips.position.y - this.restPos.Hips.y)
      : 0;
    return out.set(
      this.anchorPos.x + this.dwightRoot.position.x,
      this.anchorPos.y + this.rig.topY + 0.28 + Math.max(0, hy * 0.7),
      this.anchorPos.z + this.dwightRoot.position.z
    );
  }

  /** Optional deterministic preview helper for verification captures */
  setPhaseForPreview(mode, normT) {
    if (!mode) {
      this._previewLock = null;
      return;
    }
    const clamped = Math.max(0, Math.min(1, Number(normT) || 0));
    this._previewLock = { mode, normT: clamped };
    if (mode === "karate") this.elapsed = clamped * DUR_KARATE;
    else if (mode === "parkour") this.elapsed = DUR_KARATE + DUR_T1 + clamped * DUR_PARKOUR;
    else if (mode === "t1") this.elapsed = DUR_KARATE + clamped * DUR_T1;
    else if (mode === "t2") this.elapsed = DUR_KARATE + DUR_T1 + DUR_PARKOUR + clamped * DUR_T2;
    this._applyPoseAt(this.elapsed);
  }

  update(dt) {
    if (!this.active) return;
    if (!this._previewLock) {
      this.elapsed = (this.elapsed + dt) % TOTAL_CYCLE;
    }
    if (!this.loaded) return;
    this._applyPoseAt(this.elapsed);
  }

  _evalTrack(keys, t, breathTime) {
    let k0 = keys[0];
    let k1 = keys[keys.length - 1];
    for (let i = 0; i < keys.length - 1; i++) {
      if (t >= keys[i].t && t <= keys[i + 1].t) {
        k0 = keys[i];
        k1 = keys[i + 1];
        break;
      }
    }
    const span = Math.max(1e-5, k1.t - k0.t);
    const raw = Math.max(0, Math.min(1, (t - k0.t) / span));
    const easeFn = EASINGS[k1.ease || "easeInOut"] || EASINGS.easeInOut;
    const u = easeFn(raw);

    const wx = lerp(k0.wx || 0, k1.wx || 0, u);
    const wz = lerp(k0.wz || 0, k1.wz || 0, u);
    const wyaw = lerp(k0.wyaw || 0, k1.wyaw || 0, u);
    this.dwightRoot.position.set(wx, 0, wz);
    this.dwightRoot.rotation.set(0, wyaw, 0);

    const hx = lerp(k0.hx || 0, k1.hx || 0, u);
    const hy = lerp(k0.hy || 0, k1.hy || 0, u);
    const hz = lerp(k0.hz || 0, k1.hz || 0, u);

    // Subtle secondary torso breathing
    const breath = Math.sin(breathTime * 2.6) * 0.018;

    for (const name of BONE_NAMES) {
      const b = this.bones[name];
      if (!b) continue;
      if (name === "Hips") {
        b.position.set(this.restPos.Hips.x + hx, this.restPos.Hips.y + hy, this.restPos.Hips.z + hz);
      } else {
        b.position.copy(this.restPos[name]);
      }
      const r0 = (k0.b && k0.b[name]) || [0, 0, 0];
      const r1 = (k1.b && k1.b[name]) || [0, 0, 0];
      let rx = lerp(r0[0], r1[0], u);
      const ry = lerp(r0[1], r1[1], u);
      const rz = lerp(r0[2], r1[2], u);
      if (name === "Chest") rx += breath;
      b.rotation.set(rx, ry, rz);
    }

    // Contact shadow shrinks & softens slightly during midair leaps
    if (this.contactShadow) {
      const lift = Math.max(0, hy);
      const s = Math.max(0.55, 1 - lift * 0.55);
      this.contactShadow.scale.set(s, s, 1);
      this.contactShadow.material.opacity = Math.max(0.24, 0.72 - lift * 0.55);
    }
  }

  _updateFlyingPapers(parkourNormT) {
    // Blast upward when Dwight hits the speed-vault over the coffee table (t = 0.29..0.68)
    const startT = 0.29;
    const endT = 0.68;
    if (parkourNormT < startT || parkourNormT > endT) {
      for (const p of this.flyingPapers) {
        p.mesh.position.copy(p.basePos);
        p.mesh.rotation.set(0, p.baseRotY, 0);
      }
      return;
    }
    const elapsedSec = (parkourNormT - startT) * DUR_PARKOUR;
    const g = 2.6;
    for (let i = 0; i < this.flyingPapers.length; i++) {
      const p = this.flyingPapers[i];
      const { vx, vy, vz, rx, ry, rz } = p.dir;
      const flutter = Math.sin(elapsedSec * 7.5 + i * 1.4) * 0.06;
      const x = p.basePos.x + vx * elapsedSec + flutter;
      const y = Math.max(0.015, p.basePos.y + vy * elapsedSec - 0.5 * g * elapsedSec * elapsedSec);
      const z = p.basePos.z + vz * elapsedSec + Math.cos(elapsedSec * 6.2 + i) * 0.04;
      p.mesh.position.set(x, y, z);
      if (y > 0.025) {
        p.mesh.rotation.set(rx * elapsedSec, p.baseRotY + ry * elapsedSec, rz * elapsedSec);
      } else {
        p.mesh.rotation.set(0, p.baseRotY + ry * 0.5, 0);
      }
    }
  }

  _updateSwoosh(karateNormT) {
    if (!this.swooshMesh) return;
    // Flash on right knife-hand chop (0.44..0.50) and spinning backfist (0.57..0.63)
    const chopWindow = karateNormT >= 0.44 && karateNormT <= 0.50;
    const spinWindow = karateNormT >= 0.57 && karateNormT <= 0.63;
    if (!chopWindow && !spinWindow) {
      this.swooshMesh.visible = false;
      return;
    }
    const u = chopWindow
      ? (karateNormT - 0.44) / 0.06
      : (karateNormT - 0.57) / 0.06;
    const alpha = Math.sin(u * Math.PI) * 0.55;
    this.swooshMesh.visible = alpha > 0.02;
    this.swooshMesh.material.opacity = alpha;
    this.swooshMesh.rotation.z = chopWindow ? -0.4 + u * 1.6 : 0.6 - u * 2.2;
    this.swooshMesh.position.y = chopWindow ? 1.18 : 1.26;
  }

  _applyPoseAt(t) {
    if (t < DUR_KARATE) {
      const nt = t / DUR_KARATE;
      this.mode = "karate";
      this._evalTrack(KARATE_TRACK, nt, t);
      this._updateSwoosh(nt);
      this.parkourGroup.visible = false;
      this.parkourGroup.scale.setScalar(0.0001);
    } else if (t < DUR_KARATE + DUR_T1) {
      const nt = (t - DUR_KARATE) / DUR_T1;
      this.mode = nt > 0.55 ? "parkour" : "karate";
      this._evalTrack(TRANS_K_TO_P, nt, t);
      this.swooshMesh.visible = false;
      // Smoothly scale parkour obstacles in during the second half of transition
      const s = EASINGS.snapOut(Math.max(0, Math.min(1, (nt - 0.25) / 0.65)));
      this.parkourGroup.visible = s > 0.01;
      this.parkourGroup.scale.setScalar(Math.max(0.0001, s));
      this._updateFlyingPapers(0);
    } else if (t < DUR_KARATE + DUR_T1 + DUR_PARKOUR) {
      const nt = (t - DUR_KARATE - DUR_T1) / DUR_PARKOUR;
      this.mode = "parkour";
      this._evalTrack(PARKOUR_TRACK, nt, t);
      this.swooshMesh.visible = false;
      this.parkourGroup.visible = true;
      this.parkourGroup.scale.setScalar(1);
      this._updateFlyingPapers(nt);
    } else {
      const nt = (t - DUR_KARATE - DUR_T1 - DUR_PARKOUR) / DUR_T2;
      this.mode = nt > 0.55 ? "karate" : "parkour";
      this._evalTrack(TRANS_P_TO_K, nt, t);
      this.swooshMesh.visible = false;
      // Smoothly scale parkour obstacles out during the first half of transition
      const s = 1 - EASINGS.easeInOut(Math.max(0, Math.min(1, nt / 0.65)));
      this.parkourGroup.visible = s > 0.01;
      this.parkourGroup.scale.setScalar(Math.max(0.0001, s));
      this._updateFlyingPapers(0);
    }
  }
}
