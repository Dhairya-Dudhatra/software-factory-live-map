export const OFFICE_CAST = {
  "2639a317": {
    character: "David Wallace",
    officeTitle: "CFO · Corporate",
    botRole: "Chief of Staff",
    avatar: "./assets/avatars/david-wallace.png?v=perf4",
    accent: "#a86f38",
  },
  "7f85b4f3": {
    character: "Michael Scott",
    officeTitle: "Regional Manager",
    botRole: "Engineering Lead",
    avatar: "./assets/avatars/michael-scott.webp?v=perf4",
    accent: "#2c5282",
  },
  "b108bc00": {
    character: "Creed Bratton",
    officeTitle: "Quabity Assuance",
    botRole: "PR Reviewer",
    avatar: "./assets/avatars/creed-bratton.png?v=perf4",
    accent: "#1f8a5b",
  },
  cloud: {
    character: "Dwight Schrute",
    officeTitle: "Assistant (to the) Regional Manager",
    botRole: "Cloud Agent",
    avatar: "./assets/avatars/dwight-schrute.png?v=perf4",
    accent: "#a86f38",
  },
};

export function getCastFor(type, id) {
  if (type === "cloud" || type === "idle") return OFFICE_CAST.cloud;
  return OFFICE_CAST[id] || OFFICE_CAST.cloud;
}

// The Office-inspired engineering banter for the 3D floor. Conditions keep every line consistent with the live feed.
const BANTER = {
  "2639a317": [
    ["I don't think I need to wait out this problem. I just have to wait out Michael."],
    ["Michael, a new idea is wonderful. So is finishing the old one."],
    ["It's a mess, what a mess! Let's take a deep breath and start with the first item."],
    ["You are a nice guy, Michael. The answer about the office karaoke budget is still no."],
    ["Michael, what say we order some pasta and talk about why {cloudCount} Dwights are working?", "many"],
    ["May God guide you in your quest... to get everyone's work approved before 4:30.", "pr"],
    ["That's not the plan I remember. That's some weird creature living in the plan."],
    ["Let's talk priorities — and please tell Michael lunch is not a team meeting."],
  ],
  "7f85b4f3": [
    ["I didn't say prod was ready — I declared it."],
    ["I'm not superstitious about Friday deploys, but I am a little stitious."],
    ["Sometimes I start a sprint and don't even know where the scope is going. I just hope we ship it along the way."],
    ["Would I rather my releases be feared or loved? Easy. Both. I want users to be afraid of how much they love this deploy."],
    ["No question about it. I am ready to merge on a Friday again."],
    ["Well, well, well, how the turntables... CI is green now, Creed."],
    ["No! God, please no! Not another merge conflict!"],
    ["Explain this stack trace to me like I'm five."],
    ["You miss 100% of the deploys you don't ship. — Wayne Gretzky — Michael Scott"],
    ["Fool me once, hotfix one. Fool me twice, rollback three."],
  ],
  "b108bc00": [
    ["Quabity Assuance! Every week I'm supposed to spot-check the build pipeline. The one sprint I skip it, prod catches fire."],
    ["Nobody merges past Creed Bratton and gets away with it. The last dev to try? His git blame says Creed Bratton."],
    ["If I can't block a PR at 4:59 on a Friday, then what's this all been about?"],
    ["I've been involved in a number of monorepos, both as a maintainer and a contributor. More fun as a contributor, more blame as a maintainer."],
    ["BOBODDY! What does the first B stand for? Breaking changes! I like it!"],
    ["You're paying way too much for cloud compute, man. Who's your infra guy?"],
    ["Just pretend like we're reviewing the diff until CI turns green."],
    ["Cool beans, man. I live by the dead-letter queue. We should hang out there and throw stale PRs down there."],
    ["I keep legacy cron jobs running on a damp server under my desk. Very reliable, but the logs smell like death."],
  ],
  cloud: [
    ["Question: which desk is best? Fact: mine. Bears. Beets. Battlestar Galactica."],
    ["Before I hand in my work I ask: 'Would an idiot skip checking this?' If yes, I do not do that thing."],
    ["Through sheer concentration, I can finish a task without once looking at the clock."],
    ["Identity theft is not a joke, Michael! Millions of families suffer every year!"],
    ["False. My work is perfect. Your checklist is simply weak.", "pr_open"],
    ["I am Assistant Regional Manager. — Assistant TO the Regional Manager."],
    ["I have already completed today's work. Tomorrow's work should be afraid."],
    ["The most important tool in this office is discipline. The second is beets."],
    ["I'm faster than 80% of this office. The other 20% haven't noticed me yet.", "running"],
    ["There are {cloudCount} Dwights on this floor. Finally, a reasonable workforce.", "many"],
  ],
  idle_karate: [
    ["HI-YAH! No tickets? Then I defend prod from imaginary bugs."],
    ["Black belt in Goju-Ryu... and zero backlog."],
    ["Today's opponent: imaginary scope creep. Spoiler: I win."],
  ],
  idle_parkour: [
    ["PARKOUR! Shortest path between two empty sprints."],
    ["Hardcore parkour! Waiting for Michael to assign a ticket."],
    ["Point A to Point B, as creatively as possible — zero tickets in between."],
  ],
};

export function pickBanter(type, id, feed, history = [], extra = null) {
  const castKey = type === "idle"
    ? (extra?.idleMode === "parkour" ? "idle_parkour" : "idle_karate")
    : type === "cloud" ? "cloud" : (BANTER[id] ? id : "cloud");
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
