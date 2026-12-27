export const OFFICE_CAST = {
  "2639a317": {
    character: "David Wallace",
    officeTitle: "CFO · Corporate",
    botRole: "Chief of Staff",
    avatar: "./assets/avatars/david-wallace.png",
    accent: "#e2b676",
    quotes: [
      {
        text: "I don't think I need to wait out Dunder Mifflin. I think I just have to wait out you.",
        episode: "S5E23 · Broke",
      },
      {
        text: "You are a nice guy, Michael. I just don't think you're a serious candidate.",
        episode: "S4E08 · The Deposition",
      },
      {
        text: "Well, that's not the David Wallace that I remember. That is some sort of weird creature that lives in David Wallace's house.",
        episode: "S6E15 · Sabre",
      },
      {
        text: "Suck It! Well, it's a mess, what a mess! Whatcha gonna do? You're gonna take out your Suck It and you suck it!",
        episode: "S8E23 · Turf War",
      },
    ],
  },
  "7f85b4f3": {
    character: "Michael Scott",
    officeTitle: "Regional Manager",
    botRole: "Engineering Lead",
    avatar: "./assets/avatars/michael-scott.png",
    accent: "#62f0ff",
    quotes: [
      {
        text: "Would I rather be feared or loved? Easy. Both. I want people to be afraid of how much they love me.",
        episode: "S2E06 · The Fight",
      },
      {
        text: "Sometimes I'll start a sentence, and I don't even know where it's going. I just hope I find it along the way.",
        episode: "S5E12 · The Duel",
      },
      {
        text: "I'm not superstitious, but I am a little stitious.",
        episode: "S4E01 · Fun Run",
      },
      {
        text: "I declare bankruptcy!",
        episode: "S4E04 · Money",
      },
    ],
  },
  "b108bc00": {
    character: "Creed Bratton",
    officeTitle: "Quabity Assuance",
    botRole: "PR Reviewer",
    avatar: "./assets/avatars/creed-bratton.png",
    accent: "#34d399",
    quotes: [
      {
        text: "Quabity Assuance! No, no, no, no, but I'm getting close.",
        episode: "S3E20 · Product Recall",
      },
      {
        text: "Every week I'm supposed to take four hours and do a quality spot-check at the paper mill. Of course, the one year I blow it off, this happens.",
        episode: "S3E20 · Product Recall",
      },
      {
        text: "Nobody steals from Creed Bratton and gets away with it. The last person to do this disappeared. His name? Creed Bratton.",
        episode: "S4E04 · Money",
      },
      {
        text: "If I can't scuba, then what's this all been about? What am I working toward?",
        episode: "S6E08 · Koi Pond",
      },
    ],
  },
  cloud: {
    character: "Dwight Schrute",
    officeTitle: "Assistant (to the) Regional Manager",
    botRole: "Cloud Agent",
    avatar: "./assets/avatars/dwight-schrute.png",
    accent: "#e2b676",
    quotes: [
      {
        text: "Whenever I'm about to do something, I think, 'Would an idiot do that?' And if they would, I do not do that thing.",
        episode: "S3E16 · Business School",
      },
      {
        text: "Bears. Beets. Battlestar Galactica.",
        episode: "S3E21 · Product Recall",
      },
      {
        text: "Identity theft is not a joke, Jim! Millions of families suffer every year!",
        episode: "S3E21 · Product Recall",
      },
      {
        text: "Through concentration, I can raise and lower my cholesterol at will.",
        episode: "S2E19 · Michael's Birthday",
      },
    ],
  },
};

export function getCastFor(type, id) {
  if (type === "cloud") return OFFICE_CAST.cloud;
  return OFFICE_CAST[id] || OFFICE_CAST.cloud;
}
