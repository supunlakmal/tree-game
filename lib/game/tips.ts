import type { Hud } from "./arcade";

interface Tip {
  id: string;
  text: string;
  /** When the tip becomes useful. */
  show: (hud: Hud) => boolean;
  /** When the player has clearly got it. */
  done: (hud: Hud) => boolean;
}

// In order of importance; only the first open one is shown.
const tips: Tip[] = [
  {
    id: "smash",
    text: "Drive into trees. Each one buys you time",
    show: () => true,
    done: (hud) => hud.hits >= 2,
  },
  {
    id: "portal",
    text: "Steer left or right. The red portal is harder and pays more",
    show: (hud) => hud.resting,
    done: (hud) => hud.world > 1,
  },
  {
    id: "boss",
    text: "Pick up a shield, nitro or blast, then ram the red boss",
    show: (hud) => hud.goal.kind === "boss",
    done: (hud) => hud.goal.kind === "boss" && hud.progress > 0,
  },
  {
    id: "patrol",
    text: "Patrols cost you 4 seconds. Avoid them, or ram them with a power-up",
    show: (hud) => hud.cops > 0,
    done: (hud) => hud.wrecks > 0,
  },
  {
    id: "chain",
    text: "Hit the next tree within 4 seconds to build a chain",
    show: (hud) => hud.hits >= 2,
    done: (hud) => hud.longest >= 6,
  },
  {
    id: "drift",
    text: "Turn while smashing a tree to score double",
    show: (hud) => hud.hits >= 8,
    done: (hud) => hud.drifts >= 2,
  },
];

const SECONDS = 7;

/** Picks tips during a run and remembers which ones were learned. */
export class TipGuide {
  private shownAt = new Map<string, number>();
  constructor(private learned: string[]) {}

  next(hud: Hud): { text: string | null; learned: string[] } {
    for (const tip of tips) {
      if (this.learned.includes(tip.id) || !tip.show(hud)) continue;
      if (!this.shownAt.has(tip.id)) this.shownAt.set(tip.id, hud.elapsed);
      const seen = hud.elapsed - this.shownAt.get(tip.id)! > SECONDS;
      if (tip.done(hud) || seen) {
        this.learned = [...this.learned, tip.id];
        continue;
      }
      return { text: tip.text, learned: this.learned };
    }
    return { text: null, learned: this.learned };
  }
}
