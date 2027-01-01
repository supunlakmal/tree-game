import { useEffect, useRef, useState } from "react";
import type { Hud } from "@/lib/game/arcade";
import { TipGuide } from "@/lib/game/tips";

const key = "palmageddon-tips";

/** Short hints for a player's first runs. */
export function Tips({ hud }: { hud: Hud }) {
  const guide = useRef<TipGuide | null>(null);
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!guide.current) {
      let learned: string[] = [];
      try {
        learned = JSON.parse(localStorage.getItem(key) || "[]");
      } catch {}
      guide.current = new TipGuide(learned);
    }
    const tip = guide.current.next(hud);
    setText(tip.text);
    try {
      localStorage.setItem(key, JSON.stringify(tip.learned));
    } catch {}
  }, [hud]);
  return text ? (
    <div className="tip" role="status" key={text}>
      {text}
    </div>
  ) : null;
}
