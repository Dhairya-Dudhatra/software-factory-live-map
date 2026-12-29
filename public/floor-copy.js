// Plain-English presentation for the Floor. Shared feed and Flow data stay unchanged.
export const PEOPLE = {
  "2639a317": {
    node: "COS", name: "David Wallace", role: "Chief of Staff",
    intro: "Runs the big picture — takes new requests, sets priorities, and shares daily updates.",
    receives: [
      ["Dhairya", "New ideas and requests"],
      ["Michael Scott", "Checked work, ready for a final look"],
    ],
    sends: [
      ["Michael Scott", "New projects, priorities, and final feedback"],
      ["Dhairya", "Approved work and the daily update"],
    ],
  },
  "7f85b4f3": {
    node: "EL", name: "Michael Scott", role: "Engineering Lead",
    intro: "Leads the builders — breaks work into tasks, assigns them out, and keeps everything moving.",
    receives: [
      ["David Wallace", "New projects and final feedback"],
      ["Dwight Schrute", "Finished work"],
      ["Creed Bratton", "Approval or a list of fixes"],
    ],
    sends: [
      ["Dwight Schrute", "Tasks to build and changes to make"],
      ["Creed Bratton", "Checklists and finished work to review"],
      ["David Wallace", "Work that passed its quality check"],
    ],
  },
  "b108bc00": {
    node: "PRR", name: "Creed Bratton", role: "PR Reviewer",
    intro: "Quality checker — reviews finished work to catch mistakes before anything goes live.",
    receives: [["Michael Scott", "The plan for new work, then the finished result"]],
    sends: [["Michael Scott", "Approval, or a list of things to fix"]],
  },
  cloud: {
    node: "BCA", name: "Dwight Schrute", role: "Builder",
    intro: "Hands-on builder — picks up one task at a time, builds it, and sends it back for review.",
    receives: [["Michael Scott", "A task, or requested changes"]],
    sends: [["Michael Scott", "Finished work, with proof that it works"]],
  },
};

export function personFor(type, id) {
  return (type === "cloud" || type === "idle") ? PEOPLE.cloud : (PEOPLE[id] || null);
}

export const PLAIN_NODES = {
  COS: ["David Wallace", PEOPLE["2639a317"].intro],
  EL: ["Michael Scott", PEOPLE["7f85b4f3"].intro],
  PRR: ["Creed Bratton", PEOPLE["b108bc00"].intro],
  BCA: ["Dwight Schrute", PEOPLE.cloud.intro],
  U: ["Dhairya", "Decides what the team should make and gives the final approval."],
  CG: ["Team Notebook", "Keeps useful background information and shares how the team is doing."],
  RCA: ["Creed's Review Helper", "Takes a fresh look at finished work without changing it."],
  VCA: ["David's Checking Helper", "Gives important or unusual work an extra check without changing it."],
  MAIN: ["Final approval", "Where approved changes become part of the product."],
};

// [title, explanation, when it happens, short detail]
const H = {
  requirement: ["Brings in a new idea", "Tells David what is needed so he can decide what comes first.", "When Dhairya has a new request", "New work usually starts with David."],
  direct_ticket: ["Sends a ready-to-start task", "Gives Michael a task that is already clear enough to begin.", "When a task is ready to go straight to Michael", "This is an optional shortcut for well-defined work."],
  context_graph_sync: ["Shares helpful background", "Gives Michael the background he needs to plan and organize the work.", "When Michael is planning new work", "A short summary saves the team from starting from scratch."],
  context_review: ["Shares background for a review", "Gives Creed the context he needs to check finished work fairly.", "When Creed needs to understand a change", "Creed uses this background to compare the result with the original goal."],
  context_health: ["Sends a team health update", "Tells David whether the team is running smoothly and how busy everyone is.", "Four times every weekday", "David includes this update in his evening summary."],
  intake_handoff: ["Sends a new project request", "Turns a new idea or request into a clear plan for Michael's team.", "When David starts, reprioritizes, or cancels work", "Includes the original request, any limits, and the deadline."],
  prebuild_test_plan_request: ["Shares a checklist before starting", "Agrees on what “done” looks like before anyone starts building.", "Before building begins", "Creed prepares a few independent checks to use later."],
  held_back_probes: ["Prepares extra quality checks", "Creed prepares a few independent checks for unusual situations.", "Before building begins", "These checks help catch problems the builder may have missed."],
  build_brief: ["Assigns a task to build", "Hands a focused piece of work to Dwight, with everything he needs to start.", "When Michael is ready to start a task", "Each builder gets one task and checks their own work before handing it back."],
  build_complete: ["Turns in finished work", "Reports back once the work is built and ready to check.", "When Dwight finishes building", "Includes before-and-after pictures and a short recording showing the result."],
  review_request: ["Sends finished work to be checked", "Asks Creed to double-check quality and catch any mistakes.", "When finished work is ready for a second look", "Every new change gets a fresh review."],
  spawn_reviewer: ["Asks for a fresh pair of eyes", "Creed asks a helper to look over the finished work independently.", "At the start of each review", "The helper only reviews the work and does not change it."],
  candidate_findings: ["Reports possible problems", "Sends Creed a list of anything that may need fixing.", "When the independent review finishes", "Creed checks each concern before passing it on."],
  validator_pass: ["Sorts out the important feedback", "Creed separates real problems from minor concerns.", "After the first review", "Only useful, confirmed feedback goes forward."],
  review_result: ["Sends back approval or fixes", "Either signs off or flags what needs another pass.", "After Creed finishes checking the work", "Michael records any feedback and arranges the next step."],
  scoped_fix: ["Asks for specific fixes", "Sends the work back to the same builder to fix only what was flagged.", "When a review finds something to change", "The builder shows before-and-after proof of each fix."],
  demo_packet: ["Delivers the finished update", "Hands over the checked result so David can take a final look.", "Right after a review passes, and at 4:30 PM on weekdays", "Includes a demonstration and proof that the work meets the original request."],
  verification_request: ["Requests an extra check", "Asks a helper to double-check work that is new, sensitive, or affects several areas.", "For the first few projects and for higher-risk changes", "This extra check is optional and does not change the work."],
  verification_result: ["Reports the extra check results", "Tells David whether the work behaved as expected when tried out.", "When the extra check finishes", "David uses these results to make his decision."],
  ac_verification_verdict: ["Gives the final feedback", "Confirms the work is accepted or explains what still needs to change.", "After David checks the finished result", "If the work changes again, David checks it again."],
  daily_digest: ["Sends the evening update", "Shares approved work and any decisions that need Dhairya's attention.", "Weekdays at 5:30 PM California time", "Important questions come with a suggested answer."],
  manual_merge: ["Approves the change", "Gives final approval to add the finished change to the product.", "When Dhairya is happy with the result", "Only Dhairya can give this final approval."],
  post_merge_check: ["Confirms everything still works", "Michael checks the product once more after an approved change is added.", "After Dhairya approves a change", "This makes sure the update works and nothing else has broken."],
};

export const FLOOR_HANDOFF_ORDER = [
  "intake_handoff",
  "prebuild_test_plan_request",
  "build_brief",
  "build_complete",
  "review_request",
  "review_result",
  "demo_packet",
  "ac_verification_verdict",
];
export const FLOOR_EXTRA_HANDOFFS = ["context_graph_sync", "post_merge_check"];

export function plainHandoff(id) {
  const h = H[id];
  return h
    ? { title: h[0], description: h[1], when: h[2], detail: h[3] }
    : { title: "Passes work along", description: "Shares the work and what the next person needs to know.", when: "When the next step is ready", detail: "" };
}

export function plainNode(id) {
  return PLAIN_NODES[id]?.[0] || "Teammate";
}

const ROUTINES = {
  "Weekday Engineering Chase": ["Regular progress check", "Checks on progress and helps anyone who is stuck or waiting on feedback."],
  "Weekday Demo Standup": ["Afternoon show-and-tell", "Michael sends David the day's finished work for a final look."],
  "Demo standup & acceptance verification": ["Afternoon final check", "David reviews Michael's finished work to make sure it does what was asked."],
  "Review new pull requests": ["Check finished work", "Creed looks for mistakes whenever a builder submits new or updated work."],
  "Daily huddle": ["Morning check-in", "David shares a short update on anything broken and the main decision for the day."],
  "Friday weekly review": ["Friday weekly recap", "David looks back on the week and lists decisions waiting for approval."],
  "Factory evening digest": ["End-of-day wrap-up", "David sends one summary of approved work, open decisions, and how the team is doing."],
  "Scheduled routine": ["Regular check-in", "A repeating task that keeps the team on track."],
  "Event-driven routine": ["Check when needed", "Starts automatically when something new needs attention."],
};

const EXACT = {
  "Sets priorities, routes work across the floor, and tracks completion": "Chooses what matters most and follows each project through to completion.",
  "Breaks down tasks into Cloud Agents, tracks CI, and unblocks merges": "Divides projects into tasks, follows progress, and helps the team finish.",
  "Performs full-reread design and correctness reviews on open pull requests": "Looks over each finished change to make sure it works as intended.",
  "Implementation is complete and the pull request is open for review.": "The work is finished and waiting for a quality check.",
  "The cloud agent stopped with an error and needs attention.": "Work stopped because of a problem and needs attention.",
  "Verifying the requested changes and checking the acceptance criteria.": "Checking that the changes do what was asked.",
  "Investigating and measuring current behavior to identify improvements.": "Looking into how things work today to find ways to improve them.",
  "Implementing the assigned task.": "Building the assigned task.",
  "Reviews new pull requests and new commits, and handles direct review requests.": "Checks new and updated work, as well as anything sent directly for review.",
  "No active cloud agents are assigned.": "No builders are working on this right now.",
  "Resolving a cloud agent error": "Helping a builder solve a problem",
  "Coordinating factory work": "Keeping the team's work organized",
  "Core Software Factory operations agent.": "Helps keep the team organized.",
  "Cloud agent task": "An assigned task",
  "On GitHub PR event": "Whenever new or updated work is submitted",
  "On Origin PR event": "Whenever new or updated work is submitted",
  "Open PR for logging cleanup": "Make activity records easier to follow",
  "Failing build triage": "Find out why a project isn't working",
  "Builder · Auth Flow": "Improve how people sign in",
  "Builder · UI Polish": "Make the screens easier to use",
  "Builder · API Schema": "Improve how different parts of the product connect",
  "Builder · E2E Checks": "Check the whole product from start to finish",
  "Builder · Vault Sync": "Improve how private information is protected",
  "Builder · Catalog Sync": "Keep the product catalog up to date",
  "Builder · Metrics": "Improve progress reports",
  "Builder · Docs": "Update the user guides",
  "Builder · Worker": "Improve background tasks",
  "Builder · CLI": "Improve the team's tools",
  "Builder · Infra": "Improve the systems behind the product",
  "Builder · Eval Suite": "Check the quality of the product",
};

const STATUS = {
  "Routing": "Organizing work",
  "Coordinating": "Keeping things on track",
  "Dispatching": "Assigning tasks",
  "Checking CI": "Checking progress",
  "Auditing PRs": "Checking finished work",
  "Reviewing": "Checking quality",
  "Standby": "Available",
  "Monitoring": "Keeping an eye out",
  "Coding": "Building",
  "Running": "Building",
  "PR Open": "Ready for review",
  "Alerting": "Needs help",
  "Writing code": "Building",
  "Running tests": "Checking the work",
  "Capturing demo": "Preparing a demonstration",
  "Draft PR ready": "Ready for review",
  "Overseeing": "Guiding this work",
  "Verifying": "Checking this work",
  "Available for review": "Ready to be checked",
  "Tracking": "Following progress",
};

export function plainStatus(value, fallback = "Available") {
  const s = String(value || "").trim();
  if (!s) return fallback;
  return Object.hasOwn(STATUS, s) ? STATUS[s] : plainText(s, fallback);
}

function activity(s) {
  let m;
  const plural = (x) => /^PRs\b/i.test(x) || /pull requests/i.test(x);
  if ((m = s.match(/^Accepted (.+?) after acceptance-criteria verification(.*)$/i))) {
    return (plural(m[1]) ? "Approved the finished updates" : "Approved a finished update") +
      (/ready for manual merge/i.test(m[2]) ? "; waiting for final approval" : "");
  }
  if ((m = s.match(/^Passed review of (.+?)( with no new findings)?$/i))) {
    return (plural(m[1]) ? "Checked the finished updates" : "Checked a finished update") +
      (m[2] ? " and found no new problems" : " and approved the work");
  }
  if (/^Confirmed review passed for /i.test(s)) return "Confirmed the work passed its quality check";
  if (/^Completed review of /i.test(s)) return "Finished checking the work";
  if ((m = s.match(/^Reviewed (.+)$/i))) return plural(m[1]) ? "Checked the finished updates" : "Checked a finished update";
  if (/^Launched cloud agents/i.test(s)) return "Started builders on new work";
  if ((m = s.match(/^Handed .+ to (.+)$/i))) {
    const names = { "Engineering Lead": "Michael Scott", "PR Reviewer": "Creed Bratton", "Chief of Staff": "David Wallace" };
    return "Passed a task to " + (names[m[1]] || m[1]);
  }
  if ((m = s.match(/^Merged (.+)$/i))) return plural(m[1]) ? "Approved updates were added to the product" : "An approved update was added to the product";
  if ((m = s.match(/^Opened (.+)$/i))) return plural(m[1]) ? "Submitted finished updates for review" : "Submitted a finished update for review";
  if ((m = s.match(/^(\d+) open pull requests? in the review queue$/i))) {
    return m[1] === "1" ? "1 finished task is waiting for review" : m[1] + " finished tasks are waiting for review";
  }
  if ((m = s.match(/^Following up on (\d+) open pull requests?$/i))) {
    return m[1] === "1" ? "Following up on 1 finished task" : "Following up on " + m[1] + " finished tasks";
  }
  if ((m = s.match(/^(Tracking|Overseeing|Reviewing|Verifying with) (\d+) (?:running )?cloud agents?\.?$/i))) {
    const n = Number(m[2]);
    const who = n === 1 ? "1 builder" : n + " builders";
    if (m[1] === "Reviewing") return "Checking work from " + who;
    if (m[1] === "Verifying with") return "Checking results with " + who;
    return "Following the progress of " + who;
  }
  if (/^(?:Phase\s+\S+|[A-Z][A-Z0-9]+-\d+)(?:\s*·.*)?$/.test(s)) {
    return /Performance baseline/i.test(s) ? "Checking how well the product performs" : "Working on the current project";
  }
  return null;
}

export function plainText(value, fallback = "") {
  let s = String(value ?? "").trim();
  if (!s) return fallback;
  if (Object.hasOwn(EXACT, s)) return EXACT[s];
  if (Object.hasOwn(EXACT, s.replace(/\.$/, ""))) return EXACT[s.replace(/\.$/, "")];
  if (Object.hasOwn(STATUS, s)) return STATUS[s];
  const known = activity(s);
  if (known) return known;

  const ticket = "(?:[A-Z][A-Z0-9]+-\\d+|#\\d+)";
  s = s
    .replace(/(?:https?:\/\/|www\.)\S+/gi, "")
    .replace(new RegExp("\\s*\\(\\s*" + ticket + "(?:\\s*(?:,|and)\\s*" + ticket + ")*\\s*\\)", "g"), "")
    .replace(/\b(?:draft\s+)?(?:PRs|pull requests)\s+#\d+(?:(?:\s*,\s*|\s+and\s+)#\d+)*/gi, "finished updates")
    .replace(/\b(?:draft\s+)?(?:PR|pull request)\s*#?\d+/gi, "finished update")
    .replace(/^\s*\[?[A-Z][A-Z0-9]+-\d+\]?\s*[:·—-]?\s*/, "")
    .replace(/\b[A-Z][A-Z0-9]+-\d+\b/g, "")
    .replace(/\bbc-[a-f0-9-]+\b/gi, "")
    .replace(/#\d+\b/g, "")
    .replace(/\bcg\.py\b/gi, "team notes")
    .replace(/\b[a-z][a-z0-9]*_[a-z0-9_]+\b/g, (w) => w.replace(/_/g, " "));

  const phrases = [
    [/\bChief of Staff\b/gi, "David Wallace"],
    [/\bEngineering Lead\b/gi, "Michael Scott"],
    [/\bPR Reviewer\b/gi, "Creed Bratton"],
    [/\bcloud agents\b/gi, "builders"],
    [/\bcloud agent\b/gi, "builder"],
    [/\b(?:draft\s+)?(?:PRs|pull requests)\b/gi, "finished updates"],
    [/\b(?:draft\s+)?(?:PR|pull request)\b/gi, "finished update"],
    [/\bacceptance[- ]criteria\b/gi, "agreed requirements"],
    [/\bCI(?:\/CD)?\b/g, "automatic checks"],
    [/\bQA\b/g, "quality check"],
    [/\bdemo packets?\b/gi, "finished work"],
    [/\bstandups?\b/gi, "team check-in"],
    [/\bhuddle\b/gi, "check-in"],
    [/\btriage\b/gi, "sorting out problems"],
    [/\bsweep\b/gi, "check"],
    [/\bbriefs?\b/gi, "instructions"],
    [/\bdispatch(?:ing)?\b/gi, "assigning"],
    [/\brouting\b/gi, "organizing"],
    [/\bcommits\b/gi, "changes"],
    [/\bcommit\b/gi, "change"],
    [/\brepositories\b|\brepos\b/gi, "projects"],
    [/\brepository\b|\brepo\b/gi, "project"],
    [/\bdeployments?\b|\bdeploys?\b/gi, "release"],
    [/\bUI\b/g, "screens"],
    [/\bAPIs?\b/g, "connections"],
    [/\bE2E\b/gi, "start-to-finish"],
    [/\bYAML\b|\bJSON\b/g, "details"],
    [/\bbugs\b/gi, "problems"],
    [/\bbug\b/gi, "problem"],
    [/\bdigest\b/gi, "summary"],
    [/\bworkflow\b/gi, "process"],
    [/\btickets\b/gi, "tasks"],
    [/\bticket\b/gi, "task"],
    [/\bPT\b/g, "California time"],
  ];
  for (const [re, replacement] of phrases) s = s.replace(re, replacement);
  s = s.replace(/\(\s*\)/g, "").replace(/\s+/g, " ").replace(/\s+([,.;:])/g, "$1").replace(/^[\s:;,·—-]+|[\s:;,·—-]+$/g, "").trim();
  if (!s) return fallback;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Live task titles can be highly technical; describe those tasks in everyday terms.
export function plainTask(agent) {
  const raw = String(agent?.working_on?.title || agent?.title || agent?.name || "");
  const low = raw.toLowerCase();
  if (/reasoning delta|compaction/.test(low)) return "Make assistant notes easier to save";
  const cleaned = plainText(raw, "An assigned task");
  if (Object.hasOwn(EXACT, raw)) return EXACT[raw];
  const technical = /\b(refactor\w*|schema\w*|migrat\w*|backend|frontend|runtime|webhook\w*|endpoint\w*|database|sql|cache\w*|caching|async|sdk|mcp|terraform|kubernetes|docker|lint\w*|regex|serializ\w*|deserializ\w*|payload\w*|pipeline\w*|middleware|telemetry|token\w*|index(?:ing)?|quer(?:y|ies)|auth\w*|oauth|grpc|typescript|javascript|python|rust|cli|infra\w*|regression\w*|sandbox\w*|eval\w*|parser|render\w*|latency|throughput|concurren\w*|idempoten\w*|delta|vector\w*|embedding\w*|orchestrat\w*|sync\w*|logging|logs|vault|catalog|worker\w*|build\w*|test\w*|code|coding)\b/i;
  if (technical.test(cleaned)) {
    if (/\b(auth\w*|oauth|sign.?in|login)\b/.test(low)) return "Improve how people sign in";
    if (/\b(security|vault|protect\w*)\b/.test(low)) return "Make the product safer to use";
    if (/\b(test\w*|eval\w*|verify|verification|review|audit)\b/.test(low)) return "Check that the product works correctly";
    if (/\b(frontend|ui|render\w*|screen\w*)\b/.test(low)) return "Improve what people see on screen";
    if (/\b(cache\w*|caching|latency|performance|throughput|optimi[sz]\w*)\b/.test(low)) return "Make the product faster";
    if (/\b(fix\w*|bug\w*|error\w*|regression\w*|fail\w*)\b/.test(low)) return "Fix a problem in the product";
    if (/\b(database|sql|migrat\w*|storage|store)\b/.test(low)) return "Improve how information is saved";
    if (/\b(logging|logs|telemetry|metrics)\b/.test(low)) return "Improve how the team tracks activity";
    if (/\b(api\w*|sync\w*|webhook\w*|integrat\w*|mcp|endpoint\w*)\b/.test(low)) return "Improve how parts of the product connect";
    return "Improve the product";
  }
  if (/\b[A-Z]{2,}\b|[./\\{}<>]|\b[a-z]+[A-Z]\w*/.test(cleaned)) return "Improve the product";
  return cleaned;
}

export function plainWorkTitle(work, fallback = "") {
  const raw = String(work?.title || "");
  if (!raw) return fallback;
  if (Object.hasOwn(EXACT, raw) || Object.hasOwn(EXACT, raw.replace(/\.$/, "")) || activity(raw)) return plainText(raw, fallback);
  return plainTask({ title: raw });
}

export function plainRoutine(r) {
  const known = ROUTINES[r.name];
  let when = String(r.schedule_label || "");
  if (r.trigger_type === "event") {
    if (/PR|pull request/i.test(when) || r.name === "Review new pull requests") when = "Whenever new or updated work is submitted";
    else if (/CI/.test(when)) when = "Whenever automatic checks finish";
    else if (/message/i.test(when)) when = "When a new message arrives";
    else if (/email/i.test(when)) when = "When a new email arrives";
    else if (/request/i.test(when)) when = "When someone asks";
    else when = "Whenever something new needs attention";
  } else {
    when = plainText(when)
      .replace(/\s*\(California time\)/g, "")
      .replace(/\s+California time/g, "")
      .replace(/\bmin\b/g, "minutes")
      .replace(/^(Weekdays|Weekends|Daily|Monthly|Sundays|Mondays|Tuesdays|Wednesdays|Thursdays|Fridays|Saturdays)\s+(?=\d)/, "$1 at ");
  }
  return {
    name: known?.[0] || plainText(r.name, "Team check-in"),
    summary: known?.[1] || plainText(r.summary),
    when,
  };
}

export function builderStatus(agent) {
  if (agent.status === "running") return "Building";
  if (agent.status === "error") return "Needs help";
  if (agent.status === "pr_open" || agent.pr_status === "open") return "Ready for review";
  return "Working";
}
