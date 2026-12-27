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
      "Suck It was a pivot. This backlog is a priority.",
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
      "Would I rather my PRs be feared or merged? Easy. Both. I want CI to be afraid of how fast it passes.",
      "I didn't just push a hotfix — I declared it.",
      "I'm not superstitious about Friday deploys, but I am a little stitious.",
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
      "Quabity Assuance. Every week I'm supposed to review four PRs. The one sprint I skip it, prod catches fire.",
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
      "Question: which branch is best? Fact: mine. Bears. Builds. Battlestar Galactica.",
      "Before every commit I ask: 'Would an idiot merge without tests?' If yes, I do not do that thing.",
      "Through sheer concentration, I can raise and lower my test coverage at will.",
      "Identity theft is not a joke, Michael. Millions of cloud agents suffer every sprint.",
    ],
  },
};

export function getCastFor(type, id) {
  if (type === "cloud") return OFFICE_CAST.cloud;
  return OFFICE_CAST[id] || OFFICE_CAST.cloud;
}
