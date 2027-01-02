import type { Cue, Power } from "./arcade";

const semitone = (root: number, n: number) => root * 2 ** (n / 12);
const scale = [0, 3, 5, 7, 10];
const note = (i: number) => scale[i % 5] + 12 * Math.floor(i / 5);

/** Every effect and the music are synthesised, so there are no files to load. */
export class Synth {
  private hiss: AudioBuffer;

  constructor(
    private ctx: AudioContext,
    private out: AudioNode,
  ) {
    this.hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate);
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  private envelope(at: number, length: number, volume: number) {
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    gain.connect(this.out);
    return gain;
  }

  tone(
    from: number,
    length: number,
    volume: number,
    {
      at = this.ctx.currentTime,
      to = from,
      type = "triangle" as OscillatorType,
      cutoff = 0,
    } = {},
  ) {
    const source = this.ctx.createOscillator();
    source.type = type;
    source.frequency.setValueAtTime(from, at);
    source.frequency.exponentialRampToValueAtTime(to, at + length);
    const gain = this.envelope(at, length, volume);
    if (cutoff) {
      const filter = this.ctx.createBiquadFilter();
      filter.frequency.value = cutoff;
      source.connect(filter).connect(gain);
    } else source.connect(gain);
    source.start(at);
    source.stop(at + length + 0.02);
  }

  noise(
    length: number,
    volume: number,
    frequency: number,
    at = this.ctx.currentTime,
    type: BiquadFilterType = "bandpass",
  ) {
    const source = this.ctx.createBufferSource();
    source.buffer = this.hiss;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    source.connect(filter).connect(this.envelope(at, length, volume));
    source.start(at);
    source.stop(at + length + 0.02);
  }

  private run(notes: number[], gap: number, length: number, volume: number) {
    const now = this.ctx.currentTime;
    notes.forEach((n, i) =>
      this.tone(semitone(440, n), length, volume, { at: now + i * gap }),
    );
  }

  private power(kind: Power) {
    if (kind === "Nitro") {
      this.tone(110, 0.6, 0.2, { to: 880, type: "sawtooth", cutoff: 1800 });
      this.noise(0.6, 0.25, 2400);
    } else if (kind === "Magnet") {
      this.tone(330, 0.2, 0.22, { to: 660 });
      this.tone(330, 0.3, 0.22, { to: 660, at: this.ctx.currentTime + 0.16 });
    } else if (kind === "Shield") this.run([0, 7, 12], 0.04, 0.7, 0.14);
    else if (kind === "Blast") {
      this.tone(190, 0.7, 0.6, { to: 32, type: "sine" });
      this.noise(0.5, 0.5, 700, undefined, "lowpass");
    } else this.tone(220, 0.4, 0.28, { to: 990 });
  }

  cue(cue: Cue) {
    switch (cue.kind) {
      case "chain": {
        // Each link climbs the scale, so a long chain is audible.
        const pitch = semitone(330, note(Math.min(cue.value - 1, 12)));
        this.tone(pitch, 0.16, 0.2);
        this.tone(pitch * 2, 0.1, 0.07);
        break;
      }
      case "gold":
        this.run([12, 16, 19, 24], 0.055, 0.35, 0.17);
        break;
      case "pickup":
        this.power(cue.power);
        break;
      case "wreck":
        this.tone(130, 0.5, 0.5, { to: 36, type: "sine" });
        this.noise(0.45, 0.4, 1300);
        this.run([7, 12], 0.09, 0.3, 0.14);
        break;
      case "boss":
        this.tone(90, 0.6, 0.6, { to: 30, type: "sine" });
        this.noise(0.35, 0.45, 900);
        this.tone(360, 0.3, 0.14, { to: 180, type: "sawtooth", cutoff: 1500 });
        break;
      case "surge":
        this.tone(220, 0.35, 0.2, { to: 990, type: "sawtooth", cutoff: 2000 });
        break;
      case "portal":
        // A rush of air, then a bright chord on the other side.
        this.noise(0.9, 0.45, 900, undefined, "lowpass");
        this.noise(0.5, 0.25, 3200);
        this.tone(90, 0.7, 0.35, { to: 420, type: "sine" });
        this.run([12, 19, 24], 0.07, 0.8, 0.12);
        break;
      case "burn":
        this.noise(0.6, 0.4, 2600);
        this.tone(160, 0.4, 0.3, { to: 55, type: "sawtooth", cutoff: 700 });
        break;
      case "mine":
        this.tone(110, 0.6, 0.5, { to: 32, type: "sine" });
        this.noise(0.5, 0.45, 800);
        break;
      case "mud":
        this.noise(0.45, 0.35, 420, undefined, "lowpass");
        this.tone(140, 0.3, 0.2, { to: 60, type: "sine" });
        break;
      case "bounce":
        this.tone(180, 0.35, 0.28, { to: 720, type: "sine" });
        break;
      case "storm": {
        // Overlapping gusts that swell with the storm.
        const now = this.ctx.currentTime;
        for (let i = 0; i < 9; i++)
          this.noise(2.2, 0.1, 380 + 130 * (i % 3), now + i * 1.1);
        break;
      }
      case "bust":
        this.tone(240, 0.5, 0.2, { to: 70, type: "sawtooth", cutoff: 900 });
        this.noise(0.3, 0.4, 500);
        break;
      case "jump":
        this.run([0, 7, 14], 0.07, 0.3, 0.17);
        break;
      case "level":
        this.run([0, 4, 7, 12, 16], 0.08, 0.5, 0.19);
        break;
      case "tick":
        this.tone(1050, 0.07, 0.16, { type: "square", cutoff: 2600 });
    }
  }

  ending(best: boolean) {
    if (best) this.run([0, 4, 7, 12, 7, 12, 16, 19], 0.11, 0.6, 0.19);
    else this.run([7, 3, 0, -5], 0.19, 0.6, 0.19);
  }

  /** One sixteenth of the music bar. Layers join as the multiplier rises. */
  step(index: number, at: number, root: number, multiplier: number, boss = false) {
    const beat = index % 16;
    const bass = semitone(root, (boss ? [0, 1, 0, -1] : [0, 0, -4, -2])[Math.floor(index / 16) % 4]);
    // Boss fights add off-beat drums and a clashing stab.
    if (boss && beat % 4 === 2)
      this.tone(110, 0.14, 0.4, { at, to: 45, type: "sine" });
    if (boss && (beat === 6 || beat === 14))
      for (const n of [12, 13, 18])
        this.tone(semitone(root * 2, n), 0.18, 0.07, {
          at,
          type: "sawtooth",
          cutoff: 1400,
        });
    if (beat % 4 === 0) this.tone(135, 0.2, 0.55, { at, to: 42, type: "sine" });
    if (beat % 8 === 4) this.noise(0.13, 0.2, 1900, at);
    if (beat % 2 === 0) this.noise(0.035, 0.07, 7500, at, "highpass");
    if (beat % 4 !== 0)
      this.tone(bass, 0.13, 0.28, { at, type: "sawtooth", cutoff: 420 });
    if (multiplier >= 2 && beat % 2 === 0)
      this.tone(semitone(bass * 4, [0, 7, 12, 7][(beat / 2) % 4]), 0.14, 0.09, {
        at,
        type: "square",
        cutoff: 1700,
      });
    const lead = [12, , , 15, , , 19, , 17, , , 15, , , 10, ,][beat];
    if (multiplier >= 4 && lead !== undefined)
      this.tone(semitone(root * 4, lead), 0.26, 0.1, { at });
  }
}
