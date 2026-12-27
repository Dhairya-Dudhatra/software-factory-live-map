// Shared Software Factory flow. YAML values are the canonical handoff templates.
export const nodes = [
  {
    "id": "VCA",
    "label": "Verification Cloud Agent",
    "sub": "Optional · read-only verification",
    "tone": "cyan",
    "x": 1170,
    "y": 100,
    "description": "Optional read-only acceptance-criteria verification for the Chief of Staff.",
    "rules": [
      "Used for the first five trial tickets and for high-risk or multi-repo pull requests.",
      "Returns live probe results to the Chief of Staff."
    ]
  },
  {
    "id": "COS",
    "label": "Chief of Staff",
    "botId": "2639a317",
    "sub": "Front door",
    "tone": "brass",
    "x": 700,
    "y": 100,
    "description": "The single front door to the factory. Delegates work and verifies acceptance criteria end to end.",
    "rules": [
      "Delegates intake to the Engineering Lead.",
      "Verifies acceptance criteria end to end before accepting a change.",
      "Sends Dhairya the consolidated digest and Demo Page at 5:30 PM PT."
    ]
  },
  {
    "id": "CG",
    "label": "Grok Bot / Context Graph Sync",
    "botId": "8fa725ec",
    "sub": "Context packs & factory health",
    "tone": "oak",
    "x": 230,
    "y": 100,
    "description": "Maintains the context graph and supplies focused context and factory health.",
    "rules": [
      "Sends cg.py brief context packs of about 1,500 tokens to the Engineering Lead.",
      "Sends cg.py brief --pr context to the PR Reviewer.",
      "Sends health.json to the Chief of Staff four times per weekday."
    ]
  },
  {
    "id": "U",
    "label": "Dhairya",
    "sub": "Requirements · merge · escalations",
    "tone": "cream",
    "x": 1170,
    "y": 360,
    "description": "Sets requirements, manually merges draft pull requests, and decides one-way-door escalations.",
    "rules": [
      "Chief of Staff is the single front door.",
      "Can also send a direct ticket or agent-ready work to the Engineering Lead.",
      "Receives the 5:30 PM PT digest.",
      "Only Dhairya manually merges draft pull requests."
    ]
  },
  {
    "id": "EL",
    "label": "Engineering Lead",
    "botId": "7f85b4f3",
    "sub": "Loop owner",
    "tone": "cyan",
    "x": 700,
    "y": 360,
    "description": "Owns the factory loop, from build briefs and reviews through demo packets and post-merge checks.",
    "rules": [
      "Dispatches one ephemeral Builder Cloud Agent per pull request or branch.",
      "Records review comments on Linear and routes scoped fixes to the same builder.",
      "Allows up to two fix rounds, then one fresh-branch recovery.",
      "Runs one post-merge check after Dhairya merges."
    ]
  },
  {
    "id": "PRR",
    "label": "PR Reviewer",
    "botId": "b108bc00",
    "sub": "Coordinator",
    "tone": "green",
    "x": 230,
    "y": 360,
    "description": "Prepares held-back test probes and coordinates independent reviews.",
    "rules": [
      "Keeps one to three edge-case probes private before the build.",
      "Spawns a fresh read-only Reviewer Cloud Agent for every review.",
      "Runs a separate validator pass that drops about 90% of noise.",
      "Posts inline GitHub comments only; read-only on Linear."
    ]
  },
  {
    "id": "RCA",
    "label": "Reviewer Cloud Agent",
    "sub": "Ephemeral · read-only review",
    "tone": "green",
    "x": 230,
    "y": 620,
    "description": "Fresh, ephemeral read-only agent that rereads every changed file on every push.",
    "rules": [
      "Full reread of all changed files on every push.",
      "Checks acceptance criteria and held-back probes.",
      "Returns raw candidate findings to the PR Reviewer for validation."
    ]
  },
  {
    "id": "MAIN",
    "label": "Post-Merge Check",
    "sub": "Default branch · main",
    "tone": "oak",
    "x": 1170,
    "y": 620,
    "description": "After Dhairya manually merges to main, the Engineering Lead checks the merged change.",
    "rules": [
      "Dhairya manually merges draft pull requests to main.",
      "Engineering Lead runs one inexpensive check on main CI and a targeted regression test."
    ]
  },
  {
    "id": "BCA",
    "label": "Builder Cloud Agent",
    "sub": "One per PR / branch",
    "tone": "cyan",
    "x": 700,
    "y": 620,
    "description": "Ephemeral cloud agent that builds the change and returns a draft pull request with evidence.",
    "rules": [
      "One builder per pull request or branch.",
      "Draft pull requests only; never merges.",
      "Self-audits every acceptance criterion before handoff.",
      "Uploads screenshots, video, and manifest to Linear or the pull request; never commits binaries."
    ]
  }
];

export const edges = [
  {
    "id": "requirement",
    "source": "U",
    "target": "COS",
    "handoff": "requirement",
    "label": "Requirement",
    "description": "Requirement",
    "dashed": false
  },
  {
    "id": "direct_ticket",
    "source": "U",
    "target": "EL",
    "handoff": "direct_ticket",
    "label": "Direct ticket",
    "description": "Direct ticket or agent-ready",
    "dashed": true
  },
  {
    "id": "context_graph_sync",
    "source": "CG",
    "target": "EL",
    "handoff": "context_graph_sync",
    "label": "cg.py brief",
    "description": "cg.py brief ~1500 tok",
    "dashed": true
  },
  {
    "id": "context_review",
    "source": "CG",
    "target": "PRR",
    "handoff": "context_review",
    "label": "cg.py brief --pr",
    "description": "cg.py brief --pr",
    "dashed": true
  },
  {
    "id": "context_health",
    "source": "CG",
    "target": "COS",
    "handoff": "context_health",
    "label": "health.json",
    "description": "health.json",
    "dashed": true
  },
  {
    "id": "intake_handoff",
    "source": "COS",
    "target": "EL",
    "handoff": "intake_handoff",
    "label": "1 · intake_handoff",
    "description": "1. Intake Handoff · Ticket ID, Repo, Original Ask",
    "dashed": false
  },
  {
    "id": "prebuild_test_plan_request",
    "source": "EL",
    "target": "PRR",
    "handoff": "prebuild_test_plan_request",
    "label": "2 · prebuild_test_plan",
    "description": "2. Pre-Build Test Plan Req · Current Spec + ACs",
    "dashed": false
  },
  {
    "id": "held_back_probes",
    "source": "PRR",
    "target": "PRR",
    "handoff": "held_back_probes",
    "label": "Held-back probes",
    "description": "Held-back probes 1-3",
    "dashed": true
  },
  {
    "id": "build_brief",
    "source": "EL",
    "target": "BCA",
    "handoff": "build_brief",
    "label": "3 · build_brief",
    "description": "3. Build Brief · Spec + cg.py + Skills + Checklist",
    "dashed": false
  },
  {
    "id": "build_complete",
    "source": "BCA",
    "target": "EL",
    "handoff": "build_complete",
    "label": "4 · build_complete",
    "description": "4. Draft PR + Evidence Packet · Self-Audit + Screenshots + MP4 + manifest.json",
    "dashed": false
  },
  {
    "id": "review_request",
    "source": "EL",
    "target": "PRR",
    "handoff": "review_request",
    "label": "5 · review_request",
    "description": "5. Review Req · PR + head_sha + Ticket + Evidence",
    "dashed": false
  },
  {
    "id": "spawn_reviewer",
    "source": "PRR",
    "target": "RCA",
    "handoff": "spawn_reviewer",
    "label": "Spawn read-only",
    "description": "Spawn Read-Only · Full Reread on Every Push",
    "dashed": false
  },
  {
    "id": "candidate_findings",
    "source": "RCA",
    "target": "PRR",
    "handoff": "candidate_findings",
    "label": "Candidate findings",
    "description": "Raw Candidate Findings",
    "dashed": false
  },
  {
    "id": "validator_pass",
    "source": "PRR",
    "target": "PRR",
    "handoff": "validator_pass",
    "label": "Validator pass",
    "description": "Separate Validator Pass · Drop ~90% Noise",
    "dashed": false
  },
  {
    "id": "review_result",
    "source": "PRR",
    "target": "EL",
    "handoff": "review_result",
    "label": "5b · review_result",
    "description": "5b. Inline GitHub Comments Only · Read-Only on Linear",
    "dashed": false
  },
  {
    "id": "scoped_fix",
    "source": "EL",
    "target": "BCA",
    "handoff": "scoped_fix",
    "label": "Scoped fix · max 2",
    "description": "Scoped Fix Prompt max 2 rounds",
    "dashed": false
  },
  {
    "id": "demo_packet",
    "source": "EL",
    "target": "COS",
    "handoff": "demo_packet",
    "label": "6 · demo_packet",
    "description": "6. Demo Packet immediate & 4:30 PM PT · Spec + ACs + SHA + Logs + MP4",
    "dashed": false
  },
  {
    "id": "verification_request",
    "source": "COS",
    "target": "VCA",
    "handoff": "verification_request",
    "label": "Optional verify",
    "description": "First 5 tickets & High-Risk",
    "dashed": true
  },
  {
    "id": "verification_result",
    "source": "VCA",
    "target": "COS",
    "handoff": "verification_result",
    "label": "Live probe result",
    "description": "Live Probe Result",
    "dashed": true
  },
  {
    "id": "ac_verification_verdict",
    "source": "COS",
    "target": "EL",
    "handoff": "ac_verification_verdict",
    "label": "6b · REJECTED",
    "description": "6b. REJECTED: Failed AC + Expected vs Observed",
    "dashed": false
  },
  {
    "id": "daily_digest",
    "source": "COS",
    "target": "U",
    "handoff": "daily_digest",
    "label": "7 · 5:30 PM PT digest",
    "description": "7. ACCEPTED: 5:30 PM PT Digest + Demo Page",
    "dashed": false
  },
  {
    "id": "manual_merge",
    "source": "U",
    "target": "MAIN",
    "handoff": "manual_merge",
    "label": "Manual merge",
    "description": "Manual Human Merge",
    "dashed": false
  },
  {
    "id": "post_merge_check",
    "source": "MAIN",
    "target": "EL",
    "handoff": "post_merge_check",
    "label": "8 · Post-merge check",
    "description": "8. Post-Merge Check · main CI + Regression Test",
    "dashed": false
  }
];

export const handoffs = [
  {
    "id": "requirement",
    "label": "Requirement",
    "source": "U",
    "target": "COS",
    "trigger": "When Dhairya brings a new requirement",
    "rules": [
      "Chief of Staff is the single front door for new work."
    ]
  },
  {
    "id": "direct_ticket",
    "label": "Direct ticket",
    "source": "U",
    "target": "EL",
    "trigger": "When a ticket is sent directly or is agent-ready",
    "rules": [
      "Optional path that sends work straight to the Engineering Lead."
    ]
  },
  {
    "id": "context_graph_sync",
    "label": "Context Graph Sync",
    "source": "CG",
    "target": "EL",
    "trigger": "When context is needed for planning, building, or review",
    "rules": [
      "Engineering Lead receives cg.py brief packs of about 1,500 tokens.",
      "PR Reviewer receives cg.py brief --pr context.",
      "Chief of Staff receives health.json four times per weekday."
    ]
  },
  {
    "id": "context_review",
    "label": "Context Graph Sync · Review",
    "source": "CG",
    "target": "PRR",
    "trigger": "When the PR Reviewer needs pull request context",
    "rules": [
      "Provides cg.py brief --pr context to the PR Reviewer."
    ],
    "group": "context_graph_sync"
  },
  {
    "id": "context_health",
    "label": "Context Graph Sync · Health",
    "source": "CG",
    "target": "COS",
    "trigger": "Four times per weekday",
    "rules": [
      "Sends health.json status and active slot usage to the Chief of Staff.",
      "Factory health is included in the 5:30 PM PT digest."
    ],
    "group": "context_graph_sync"
  },
  {
    "id": "intake_handoff",
    "label": "intake_handoff",
    "source": "COS",
    "target": "EL",
    "trigger": "When the Chief of Staff delegates, reprioritizes, or cancels work",
    "rules": [
      "Includes the ticket, repositories, and Dhairya's verbatim requirement.",
      "Carries explicit constraints and deadlines.",
      "Action is start, reprioritize, or cancel."
    ],
    "yaml": "type: intake_handoff\nticket_id: AIOS-XXXX\nrepos: [\"appcd-dev/stackgen-guild\"]\noriginal_user_ask: \"<verbatim requirement from Dhairya>\"\npriority: high | normal\nconstraints: [\"<explicit user constraints or deadlines>\"]\naction: start | reprioritize | cancel"
  },
  {
    "id": "prebuild_test_plan_request",
    "label": "prebuild_test_plan",
    "source": "EL",
    "target": "PRR",
    "trigger": "Before the build begins",
    "rules": [
      "Sends the current specification and numbered acceptance criteria.",
      "PR Reviewer privately stores one to three held-back edge-case probes.",
      "May return non-secret test plan notes."
    ],
    "yaml": "type: prebuild_test_plan_request\nticket_id: AIOS-XXXX\nrepos: [\"appcd-dev/stackgen-guild\"]\ncurrent_spec: \"<rewritten Current Spec from Linear>\"\nacceptance_criteria:\n  - \"AC1: ...\"\n  - \"AC2: ...\""
  },
  {
    "id": "held_back_probes",
    "label": "Held-back probes",
    "source": "PRR",
    "target": "PRR",
    "trigger": "Before the build begins",
    "rules": [
      "PR Reviewer keeps one to three edge-case probes private for the review stage."
    ]
  },
  {
    "id": "build_brief",
    "label": "build_brief",
    "source": "EL",
    "target": "BCA",
    "trigger": "When the Engineering Lead starts a build",
    "rules": [
      "One ephemeral builder per pull request or branch.",
      "Includes the specification, context pack, skills, and evidence checklist.",
      "Draft pull request only; the builder never merges.",
      "Builder self-audits every acceptance criterion before handoff."
    ],
    "yaml": "type: build_brief\nticket_id: AIOS-XXXX\nrepo: appcd-dev/stackgen-guild\nbase_branch: main\ncurrent_spec: \"<Current Spec + numbered ACs>\"\ncontext_pack: \"<output of cg.py brief --ticket AIOS-XXXX (~1500 tokens)>\"\nskills_to_follow:\n  - boot-stackgen-guild # or boot-infraops\n  - capture-pr-demo\nevidence_checklist:\n  screenshots: [\"<screen/state before & after>\"]\n  demo_video_scenarios: [\"AC1 happy path\", \"AC2 edge case\", \"reload persistence\"]\nrules:\n  - \"Draft PR only; auto-merge OFF; never merge\"\n  - \"Run builder self-audit against every AC before handoff\"\n  - \"Upload screenshots/MP4/manifest.json to Linear/PR; never commit binaries\""
  },
  {
    "id": "build_complete",
    "label": "build_complete",
    "source": "BCA",
    "target": "EL",
    "trigger": "When the builder's draft pull request is ready for review",
    "rules": [
      "Includes the draft pull request, base and head commits, risk tier, and CI status.",
      "Includes self-audit results and reversible decisions.",
      "Evidence includes before and after screenshots, a 30–90 second H.264 video, and manifest.json."
    ],
    "yaml": "type: build_complete\nticket_id: AIOS-XXXX\npr_url: \"https://github.com/appcd-dev/.../pull/NNN\"\nbase_sha: \"<sha>\"\nhead_sha: \"<sha>\"\nrisk_tier: low-risk | medium-risk | high-risk\nci_status: green\nself_audit:\n  invariants_verified: [\"...\"]\n  risky_areas: [\"...\"]\n  commands_run: [\"...\"]\ndecisions_logged: [\"<2-way-door decisions + reversibility>\"]\nevidence_packet:\n  manifest_url: \"<Linear/PR attachment>\"\n  screenshots: [\"before.png\", \"after.png\"]\n  demo_video: \"demo.mp4 (30-90s H.264, 1440x900)\""
  },
  {
    "id": "review_request",
    "label": "review_request",
    "source": "EL",
    "target": "PRR",
    "trigger": "When a draft pull request is ready for review",
    "rules": [
      "Sends the pull request, head commit, ticket, and evidence link.",
      "Every push requires a full reread of all changed files."
    ],
    "yaml": "type: review_request\nticket_id: AIOS-XXXX\npr_url: \"https://github.com/appcd-dev/.../pull/NNN\"\nhead_sha: \"<sha>\"\nreview_round: 1 # full reread of all changed files on every push (PR #2876 rule)\nevidence_packet_url: \"<link>\""
  },
  {
    "id": "spawn_reviewer",
    "label": "Spawn reviewer",
    "source": "PRR",
    "target": "RCA",
    "trigger": "For each review",
    "rules": [
      "Spawns a fresh read-only Reviewer Cloud Agent.",
      "The agent rereads all changed files and checks acceptance criteria and held-back probes."
    ]
  },
  {
    "id": "candidate_findings",
    "label": "Candidate findings",
    "source": "RCA",
    "target": "PRR",
    "trigger": "When the read-only review finishes",
    "rules": [
      "Returns raw candidate findings to the PR Reviewer.",
      "A separate validator pass checks these findings before anything is posted."
    ]
  },
  {
    "id": "validator_pass",
    "label": "Validator pass",
    "source": "PRR",
    "target": "PRR",
    "trigger": "After candidate findings return",
    "rules": [
      "A separate validator pass drops about 90% of noise.",
      "Only inline GitHub comments are posted; never a summary review.",
      "PR Reviewer is read-only on Linear."
    ]
  },
  {
    "id": "review_result",
    "label": "review_result",
    "source": "PRR",
    "target": "EL",
    "trigger": "After review and validation",
    "rules": [
      "Verdict is approved or changes requested.",
      "Review comments are inline GitHub comments only.",
      "Engineering Lead records posted comments on Linear."
    ],
    "yaml": "type: review_result\nticket_id: AIOS-XXXX\npr_url: \"https://github.com/appcd-dev/.../pull/NNN\"\nhead_sha: \"<sha>\"\nverdict: approved | changes_requested\ninline_comment_count: 2\none_way_door_flags: []"
  },
  {
    "id": "scoped_fix",
    "label": "Scoped fix",
    "source": "EL",
    "target": "BCA",
    "trigger": "When review requests changes",
    "rules": [
      "Send the fix to the same Builder Cloud Agent.",
      "Limit edits to the requested change and provide before and after proof.",
      "Up to two rounds, followed by one fresh-branch recovery."
    ]
  },
  {
    "id": "demo_packet",
    "label": "demo_packet",
    "source": "EL",
    "target": "COS",
    "trigger": "Immediately after review passes, and batched at 4:30 PM PT on weekdays",
    "rules": [
      "Includes the specification, acceptance criteria, head commit, logs, and demo evidence.",
      "Chief of Staff verifies acceptance criteria end to end."
    ],
    "yaml": "type: demo_packet\nticket_id: AIOS-XXXX\npr_url: \"https://github.com/appcd-dev/.../pull/NNN\"\nhead_sha: \"<sha>\"\nrisk_tier: low-risk | medium-risk | high-risk\ncurrent_spec_and_acs: [\"AC1: ...\", \"AC2: ...\"]\nci_and_test_logs: \"<links>\"\nscreenshots: [\"before.png\", \"after.png\"]\ndemo_video: \"demo.mp4\"\nmanifest_json: \"<AC-to-timestamp map>\""
  },
  {
    "id": "verification_request",
    "label": "Verification request",
    "source": "COS",
    "target": "VCA",
    "trigger": "First five trial tickets, and high-risk or multi-repo pull requests",
    "rules": [
      "Optional read-only verification of acceptance criteria for the Chief of Staff."
    ]
  },
  {
    "id": "verification_result",
    "label": "Live probe result",
    "source": "VCA",
    "target": "COS",
    "trigger": "When optional verification finishes",
    "rules": [
      "Returns live probe results to the Chief of Staff for the acceptance verdict."
    ]
  },
  {
    "id": "ac_verification_verdict",
    "label": "ac_verification_verdict",
    "source": "COS",
    "target": "EL",
    "trigger": "After the Chief of Staff verifies acceptance criteria",
    "rules": [
      "Accepted changes go into the 5:30 PM PT digest.",
      "Rejected changes return to the Engineering Lead with the failed criterion and expected versus observed results.",
      "Any newer commit invalidates the verdict."
    ],
    "yaml": "type: ac_verification_verdict\nticket_id: AIOS-XXXX\nhead_sha: \"<sha>\" # any newer commit invalidates this verdict\nverdict: ACCEPTED | REJECTED\nac_grades:\n  - ac: AC1\n    result: PASS\n    proof: \"00:04-00:19 in demo.mp4\"\n  - ac: AC2\n    result: FAIL\n    expected: \"...\"\n    observed: \"...\""
  },
  {
    "id": "daily_digest",
    "label": "Daily digest",
    "source": "COS",
    "target": "U",
    "trigger": "5:30 PM PT",
    "rules": [
      "Accepted draft pull requests include the link, risk tier, key decisions, and demo.",
      "One-way-door escalations include one question and a recommended option.",
      "Includes factory health and active slot usage."
    ]
  },
  {
    "id": "manual_merge",
    "label": "Manual merge",
    "source": "U",
    "target": "MAIN",
    "trigger": "When Dhairya approves and merges a draft pull request",
    "rules": [
      "Only Dhairya manually merges to main.",
      "Builders create draft pull requests and never merge."
    ]
  },
  {
    "id": "post_merge_check",
    "label": "Post-Merge Check",
    "source": "MAIN",
    "target": "EL",
    "trigger": "Once, after Dhairya manually merges to main",
    "rules": [
      "Engineering Lead checks that main CI is green.",
      "Runs a targeted regression test on main to close the loop."
    ]
  }
];

export const strip = [
  "intake_handoff",
  "build_brief",
  "build_complete",
  "prebuild_test_plan_request",
  "review_request",
  "review_result",
  "demo_packet",
  "ac_verification_verdict",
  "context_graph_sync",
  "post_merge_check"
];

export const commonRules = [
  "Every handoff names the exact Linear ticket ID, repository, and, once code exists, head_sha.",
  "No handoff relies on hidden chat transcripts."
];

export const nodeById = Object.fromEntries(nodes.map((n) => [n.id, n]));
export const handoffById = Object.fromEntries(handoffs.map((h) => [h.id, h]));

export function handoffsBetween(a, b) {
  return edges
    .filter((e) => (e.source === a && e.target === b) || (e.source === b && e.target === a))
    .map((e) => e.handoff);
}

export function handoffsForNode(id) {
  return edges.filter((e) => e.source === id || e.target === id).map((e) => e.handoff);
}
