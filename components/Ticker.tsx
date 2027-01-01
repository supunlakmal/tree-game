import { useEffect, useRef, useState } from "react";

/** A number that rolls to its new value instead of jumping. */
export function Ticker({ value }: { value: number }) {
  const text = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  // Stays the same on purpose: after the first draw the effect owns the text.
  const [first] = useState(() => value.toLocaleString());
  useEffect(() => {
    const from = shown.current;
    if (from === value) return;
    const element = text.current!;
    const write = (next: number) => {
      shown.current = next;
      element.textContent = next.toLocaleString();
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return write(value);
    element.animate(
      [{ transform: "scale(1.16)", color: "#ffda70" }, { transform: "none" }],
      { duration: 300, easing: "ease-out" },
    );
    const start = performance.now();
    let frame = requestAnimationFrame(function roll(now) {
      const t = Math.min(1, Math.max(0, now - start) / 420);
      write(Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(roll);
    });
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return (
    <span className="ticker" ref={text}>
      {first}
    </span>
  );
}
