export const OFFICE_CAST = {
  "2639a317": {
    character: "David Wallace",
    officeTitle: "CFO · Corporate",
    botRole: "Chief of Staff",
    avatar: "./assets/avatars/david-wallace.png",
    tile: "./assets/avatars/david-wallace-tile.jpg",
    depth: "./assets/avatars/david-wallace-depth.png",
    normal: "./assets/avatars/david-wallace-normal.png",
    accent: "#a86f38",
    quotes: [
      "Let's circle back on velocity — and please tell Michael not to deploy to prod from New York.",
      "I don't care how many cloud agents Michael spun up, just tell me if the sprint ships by Friday.",
      "Keep the pipeline green and keep Creed off the merge button.",
      "I'll approve the sprint plan as soon as Michael stops calling it a surprise party.",
    ],
  },
  "7f85b4f3": {
    character: "Michael Scott",
    officeTitle: "Regional Manager",
    botRole: "Engineering Lead",
    avatar: "./assets/avatars/michael-scott.png",
    tile: "./assets/avatars/michael-scott-tile.jpg",
    depth: "./assets/avatars/michael-scott-depth.png",
    normal: "./assets/avatars/michael-scott-normal.png",
    accent: "#2c5282",
    quotes: [
      "Sometimes I'll kick off a sprint and not even know where it's going. I just hope CI passes along the way.",
      "I want my pull requests to be feared and merged. Mostly merged.",
      "I didn't just push a hotfix — I declared it.",
      "Friday deploys are my favorite. The weekend gives the bugs time to settle in.",
    ],
  },
  "b108bc00": {
    character: "Creed Bratton",
    officeTitle: "Quabity Assuance",
    botRole: "PR Reviewer",
    avatar: "./assets/avatars/creed-bratton.png",
    tile: "./assets/avatars/creed-bratton-tile.jpg",
    depth: "./assets/avatars/creed-bratton-depth.png",
    normal: "./assets/avatars/creed-bratton-normal.png",
    accent: "#1f8a5b",
    quotes: [
      "Quabity Assuance. I review every PR. The one week I skip, the copier catches fire.",
      "Nobody merges past Creed Bratton. The last guy who force-pushed? His name was Creed Bratton.",
      "If I can't nitpick variable names at 5 PM on a Friday, what's this all been about?",
      "Didn't read the diff. Loved the vibes. LGTM.",
    ],
  },
  cloud: {
    character: "Dwight Schrute",
    officeTitle: "Assistant (to the) Regional Manager",
    botRole: "Cloud Agent",
    avatar: "./assets/avatars/dwight-schrute.png",
    tile: "./assets/avatars/dwight-schrute-tile.jpg",
    depth: "./assets/avatars/dwight-schrute-depth.png",
    normal: "./assets/avatars/dwight-schrute-normal.png",
    accent: "#a86f38",
    quotes: [
      "Fact: my branch is the strongest branch. I reinforced it with beet pulp.",
      "Before every commit I check: would an idiot merge this? Then I add another test.",
      "I can detect a missing unit test by the smell of the keyboard.",
      "Every cloud agent gets a unique commit signature. Mine is a beet.",
    ],
  },
};

export function getCastFor(type, id) {
  if (type === "cloud") return OFFICE_CAST.cloud;
  return OFFICE_CAST[id] || OFFICE_CAST.cloud;
}

// Original, situational banter for the 3D floor. Conditions keep every line consistent with the live feed.
const BANTER = {
  "2639a317": [
    ["Michael's demo is at 4:30. I've booked a deep breath for 4:29."],
    ["Love the energy. Do these {cloudCount} cloud agents have an actual spec?", "many"],
    ["New York wants velocity metrics. I sent a photo of {cloudCount} Dwights.", "many"],
    ["{prCount} open {prNoun}. I'll coordinate reviews. Who's coordinating Michael?", "pr"],
    ["{runningCount} Dwights are building. Is this a sprint or a tiny uprising?", "manyRunning"],
    ["I'm routing work from New York. Michael uses paper airplanes.", "coordinating"],
    ["Can we add 'no fireworks' to the demo's acceptance criteria?"],
    ["Michael says we're 'basically done.' I'm billing that as a new phase."],
    ["Standup is fifteen minutes. Michael's dance is not a status update."],
    ["Empty bullpen. Enjoying the quiet before Michael gets an idea.", "empty"],
    ["No open PRs. Creed is on a well-earned, deeply suspicious break.", "nopr"],
    ["If Michael deploys Friday, I'm moving corporate to the moon."],
  ],
  "7f85b4f3": [
    ["Dispatched {cloudCount} Dwights before coffee. That's real leadership.", "many"],
    ["I start sprints with no idea where they're going. Fingers crossed for CI."],
    ["Green build? All me. Red build? That's a Creed problem."],
    ["{prCount} open {prNoun}! Sprint's basically done. Who wants sheet cake?", "pr"],
    ["{runningCount} Dwights working. I'm supervising from my spinning chair.", "running"],
    ["Standup is a vibe. Today's vibe: please don't ask about tests."],
    ["I wrote the acceptance criteria: everyone must love the feature."],
    ["Sending out Dwights is like sending kids to college. They fix bugs.", "dispatching"],
    ["No Dwights? I'll do the coding myself. Dwight? Come back, Dwight?", "empty"],
    ["David wants a demo at 4:30. My victory speech is booked for 4:15."],
    ["No rollback plan needed. Every deploy of mine is a masterpiece."],
    ["My velocity is completely off the charts. I deleted the chart."],
  ],
  "b108bc00": [
    ["Quabity Assuance. Skip one review, and the copier catches fire."],
    ["Left a nit on line 42. Nobody understands it. Bug's gone, though."],
    ["Merge without tests? Not on my watch. Well, maybe on Tuesdays."],
    ["{prCount} open {prNoun}. I can smell an untested edge case from here.", "pr"],
    ["Auditing PRs. If a diff stares back, I approve it out of respect.", "reviewing"],
    ["My LGTM stamp lives in a shoebox. The shoebox wants more tests."],
    ["All of Dwight's tests passed. That's exactly what worries me."],
    ["Found a leap-day bug. I've personally lived through nine of them."],
    ["No open PRs. Either the code is perfect, or it's hiding from me.", "nopr"],
    ["{runningCount} Dwights coding. I'm reviewing bugs they haven't written yet.", "running"],
    ["I read the last line of a diff. Then I stare at the author."],
    ["CI went green after I whispered to the server. Don't ask what."],
  ],
  cloud: [
    ["Fact: my branch has zero lint errors and superior soil acidity.", "pr_open"],
    ["PR is open. I am guarding my desk until Creed signs off.", "pr_open"],
    ["My PR is waiting. I opened a second PR to review the first one.", "pr_open"],
    ["Creed, the merge button is three inches from your hand. I measured.", "pr_open"],
    ["Awaiting review. Filed my PR under 'excellent.' Others: compost.", "pr_open"],
    ["Writing code now. Every function is in straight rows, like beets.", "coding"],
    ["I type with gloves on. This keyboard has not earned my trust.", "running"],
    ["Running tests. Any failing test goes to the barn for retraining.", "testing"],
    ["Bears. Builds. Battlestar Galactica. Currently benchmarking all three.", "running"],
    ["Would an idiot merge this code? I add another test, just in case."],
    ["There are {cloudCount} of me here. I am the most Dwight of them all.", "many"],
    ["Michael calls me a cloud agent. I'm Assistant to the Compiler."],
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
    cloud: cloudCount > 0,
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
