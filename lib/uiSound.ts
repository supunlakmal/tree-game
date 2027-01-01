let context: AudioContext | undefined;

/** Short click for menu buttons. Call it from a user gesture. */
export function uiSound(strong = false) {
  try {
    if (localStorage.getItem("night-drive-muted") === "true") return;
    context ??= new AudioContext();
    void context.resume();
    const now = context.currentTime;
    const source = context.createOscillator();
    const gain = context.createGain();
    source.type = "triangle";
    source.frequency.setValueAtTime(strong ? 440 : 620, now);
    source.frequency.exponentialRampToValueAtTime(strong ? 880 : 500, now + 0.09);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (strong ? 0.2 : 0.09));
    source.connect(gain).connect(context.destination);
    source.start(now);
    source.stop(now + 0.22);
  } catch {
    /* Sound is optional; the button must still work. */
  }
}
