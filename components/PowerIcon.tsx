import type { Power } from "@/lib/game/arcade";

const shapes: Record<Power, string> = {
  Nitro:
    "M10 3h4v2.2c2 .7 3 2 3 4V19a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V9.2c0-2 1-3.3 3-4ZM8 2h8M12.8 9.5 10 14h4l-2.8 4",
  Magnet:
    "M5 4h4.5v8a2.5 2.5 0 0 0 5 0V4H19v8a7 7 0 0 1-14 0ZM5 8h4.5M14.5 8H19",
  Shield: "M12 2.5 20 5.5v6c0 5-3.4 8.4-8 10-4.6-1.6-8-5-8-10v-6ZM12 7v9M8.5 10.5h7",
  Blast:
    "M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.8 2.8M16.2 16.2 19 19M19 5l-2.8 2.8M7.8 16.2 5 19M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  Ramp: "m5 11 7-7 7 7M5 16l7-7 7 7M5 21l7-7 7 7",
};

export function PowerIcon({ power }: { power: Power }) {
  return (
    <svg className="power-icon" viewBox="0 0 24 24" aria-hidden>
      <path d={shapes[power]} />
    </svg>
  );
}
