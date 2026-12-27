export const OFFICE_CAST = {
  "2639a317": {
    character: "David Wallace",
    officeTitle: "CFO · Corporate",
    botRole: "Chief of Staff",
    avatar: "./assets/avatars/david-wallace.png",
    accent: "#a86f38",
  },
  "7f85b4f3": {
    character: "Michael Scott",
    officeTitle: "Regional Manager",
    botRole: "Engineering Lead",
    avatar: "./assets/avatars/michael-scott.png",
    accent: "#2c5282",
  },
  "b108bc00": {
    character: "Creed Bratton",
    officeTitle: "Quabity Assuance",
    botRole: "PR Reviewer",
    avatar: "./assets/avatars/creed-bratton.png",
    accent: "#1f8a5b",
  },
  cloud: {
    character: "Dwight Schrute",
    officeTitle: "Assistant (to the) Regional Manager",
    botRole: "Cloud Agent",
    avatar: "./assets/avatars/dwight-schrute.png",
    accent: "#a86f38",
  },
};

export function getCastFor(type, id) {
  if (type === "cloud") return OFFICE_CAST.cloud;
  return OFFICE_CAST[id] || OFFICE_CAST.cloud;
}

// The Office-inspired engineering banter for the 3D floor. Conditions keep every line consistent with the live feed.
const BANTER = {
  "2639a317": [
    ["I don't think I need to wait out this outage. I think I just have to wait out Michael."],
    ["Suck It was a pivot. This backlog is a priority."],
    ["It's a mess, what a mess! Whatcha gonna do? Pull out your rollback script and roll it back!"],
    ["You are a nice guy, Michael. I just don't think you're a serious candidate for prod access."],
    ["Michael, what say we order up some pasta and talk about why {cloudCount} Dwights are running?", "many"],
    ["May God guide you in your quest... to get {prCount} open {prNoun} merged before 4:30.", "pr"],
    ["That's not the deploy pipeline I remember. That's some weird creature living in prod."],
    ["Let's circle back on velocity — and please tell Michael not to deploy from New York."],
  ],
  "7f85b4f3": [
    ["I didn't just push a hotfix — I declared it."],
    ["I'm not superstitious about Friday deploys, but I am a little stitious."],
    ["Sometimes I'll kick off a sprint and not even know where it's going. I just hope CI passes along the way."],
    ["Would I rather my PRs be feared or merged? Easy. Both. I want CI to be afraid of how fast it passes."],
    ["No question about it. I am ready to get hurt again. Merging on a Friday."],
    ["Well, well, well, how the turntables... CI is green now, Creed."],
    ["Hotfix! Rollback! Re-deploy! Parkour!"],
    ["No! God, please no! A merge conflict on main?!"],
    ["You miss 100% of the deploys you don't push. — Wayne Gretzky — Michael Scott"],
    ["Explain this architecture to me like I'm five. Actually, like I'm a PM."],
  ],
  "b108bc00": [
    ["Quabity Assuance! Every week I'm supposed to review four PRs. The one sprint I skip it, prod catches fire."],
    ["Nobody merges past Creed Bratton. The last guy who force-pushed? His name was Creed Bratton."],
    ["If I can't nitpick variable names at 5 PM on a Friday, what's this all been about?"],
    ["I've been involved in a number of codebases, both as maintainer and contributor. More fun as contributor, more money as maintainer."],
    ["BOBODDY! What does the first B stand for? Branch protection."],
    ["You're paying way too much for cloud compute, man. Who's your compute guy?"],
    ["Just pretend like we're reviewing until the build passes."],
    ["I left my full architecture review at www.creedthoughts.gov.www/creedthoughts."],
    ["Cool beans, man. I live by the quarry. We should hang out and drop tables there."],
  ],
  cloud: [
    ["Question: which branch is best? Fact: mine. Bears. Builds. Battlestar Galactica."],
    ["Before every commit I ask: 'Would an idiot merge without tests?' If yes, I do not do that thing."],
    ["Through sheer concentration, I can raise and lower my test coverage at will."],
    ["Identity theft is not a joke, Michael! Millions of cloud agents suffer every sprint!"],
    ["False. My PR has zero bugs. Your linter is simply weak.", "pr_open"],
    ["I am Assistant Regional Compiler. — Assistant TO the Regional Compiler."],
    ["Security in this repo is shameful. I could push to main right now."],
    ["R is the most menacing language. That's why it's called Rust, not Mukduk."],
    ["I'm faster than 80% of all CI runners.", "running"],
    ["There are {cloudCount} Dwights on this floor. We need a tighter sprint queue.", "many"],
  ],
};

export function pickBanter(type, id, feed, history = []) {
  const castKey = type === "cloud" ? "cloud" : (BANTER[id] ? id : "cloud");
  const clouds = feed?.cloud_agents || [];
  const isPr = (a) => a && (a.status === "pr_open" || a.pr_status === "open");
  const cloudCount = clouds.length;
  const runningCount = clouds.filter((a) => a.status === "running").length;
  const prCount = clouds.filter(isPr).length;
  const entity = (type === "cloud" ? clouds : (feed?.bots || [])).find((e) => e.id === id);
  const activity = String(entity?.doing_now || "").toLowerCase();
  const prOpen = type === "cloud" && (entity?.status === "pr_open" || (entity?.status !== "running" && isPr(entity)));
  const running = type === "cloud" && entity?.status === "running";
  const testing = running && /test|verif|check/.test(activity);
  const coding = running && !testing && /cod|writ|build|implement/.test(activity);
  const conditions = {
    empty: cloudCount === 0,
    many: cloudCount > 1,
    manyRunning: runningCount > 1,
    running: type === "cloud" ? running : runningCount > 0,
    pr: prCount > 0,
    nopr: prCount === 0,
    pr_open: prOpen,
    coding,
    testing,
    coordinating: /rout|coord|plan|schedul/.test(activity),
    dispatching: /dispatch|cod|writ|build|lead/.test(activity),
    reviewing: /audit|review|verif/.test(activity),
  };
  const values = { cloudCount, runningCount, prCount, prNoun: prCount === 1 ? "PR" : "PRs" };
  let pool = (BANTER[castKey] || []).filter(([, c]) => !c || conditions[c]);
  // For cloud agents, strongly favor lines that match their current state.
  if (type === "cloud") {
    const specific = pool.filter(([, c]) => ["pr_open", "running", "coding", "testing"].includes(c));
    const freshSpecific = specific.filter(([q]) => !history.includes(q));
    if (freshSpecific.length && Math.random() < 0.75) pool = freshSpecific;
  }
  let fresh = pool.filter(([q]) => !history.includes(q));
  if (!fresh.length) {
    const last = history[history.length - 1];
    history.length = 0;
    if (last) history.push(last);
    fresh = pool.filter(([q]) => q !== last);
  }
  if (!fresh.length) fresh = pool;
  // Give live, context-specific lines a little extra weight.
  const weighted = fresh.flatMap((entry) => entry[1] ? [entry, entry] : [entry]);
  const chosen = weighted[Math.floor(Math.random() * weighted.length)];
  if (!chosen) return "";
  history.push(chosen[0]);
  return chosen[0].replace(/\{(\w+)\}/g, (m, k) => Object.prototype.hasOwnProperty.call(values, k) ? String(values[k]) : m);
}
