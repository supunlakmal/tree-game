import type { Cue } from "./arcade";
import { Synth } from "./synth";

const STEP = 60 / 112 / 4;
// One root note per world.
const roots = [55, 49, 51.91, 58.27, 46.25, 43.65];

// Fetch during setup, but unlock Web Audio only from a driving gesture.
function loadClip(name: string) {
  return fetch("/audio/" + name + ".wav")
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .catch(() => null);
}

function loop(
  ctx: AudioContext,
  clip: ReturnType<typeof loadClip>,
  out: AudioNode,
) {
  const volume = ctx.createGain();
  volume.gain.value = 0;
  volume.connect(out);
  const source = ctx.createBufferSource();
  source.loop = true;
  source.connect(volume);
  void clip
    .then(async (data) => {
      if (!data) return;
      const buffer = await ctx.decodeAudioData(data);
      if (ctx.state === "closed") return;
      source.buffer = buffer;
      source.start();
    })
    .catch(() => {});
  return { rate: source.playbackRate, gain: volume.gain };
}

// Two-tone wail, silent until a patrol is close.
function createSiren(ctx: AudioContext, out: AudioNode) {
  const volume = ctx.createGain();
  volume.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.frequency.value = 1100;
  const voice = ctx.createOscillator();
  voice.type = "square";
  voice.frequency.value = 680;
  const sweep = ctx.createOscillator();
  sweep.frequency.value = 0.9;
  const depth = ctx.createGain();
  depth.gain.value = 190;
  sweep.connect(depth).connect(voice.frequency);
  voice.connect(filter).connect(volume).connect(out);
  voice.start();
  sweep.start();
  return volume.gain;
}

export class DriveAudio {
  private driveBus?: GainNode;
  private effectBus?: GainNode;
  private musicBus?: GainNode;
  private effects?: Synth;
  private band?: Synth;
  private siren?: AudioParam;
  private music = true;
  private step = 0;
  private nextStep = 0;
  private ending?: ReturnType<typeof setTimeout>;

  constructor(private world: number) {}

  private skidClip = loadClip("skid");
  private skid?: ReturnType<typeof loop>;
  private engineClip = loadClip("sport");
  private exhaustClip = loadClip("exhaust");
  private palmClip = loadClip("palm");
  private context?: AudioContext;
  private motor?: ReturnType<typeof loop>;
  private exhaust?: ReturnType<typeof loop>;
  private gear = 1;
  private shiftUntil = 0;
  private impact?: AudioBuffer;
  private muted = false;
  private active = false;
  private unavailable = false;

  unlock() {
    this.active = true;
    if (this.muted || this.unavailable) return;
    if (!this.context) {
      try {
        const ctx = new AudioContext();
        this.context = ctx;
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -14;
        limiter.ratio.value = 8;
        limiter.connect(ctx.destination);
        const bus = (volume: number) => {
          const gain = ctx.createGain();
          gain.gain.value = volume;
          gain.connect(limiter);
          return gain;
        };
        this.driveBus = bus(1);
        this.effectBus = bus(0.9);
        this.musicBus = bus(this.music ? 0.38 : 0);
        this.effects = new Synth(ctx, this.effectBus);
        this.band = new Synth(ctx, this.musicBus);
        this.siren = createSiren(ctx, this.driveBus);
        this.skid = loop(ctx, this.skidClip, this.driveBus);
        this.motor = loop(ctx, this.engineClip, this.driveBus);
        this.exhaust = loop(ctx, this.exhaustClip, this.driveBus);
        void this.palmClip
          .then(async (data) => {
            if (data) this.impact = await ctx.decodeAudioData(data);
          })
          .catch(() => {});
      } catch {
        this.unavailable = true;
        return;
      }
    }
    if (this.context.state !== "running")
      void this.context.resume().catch(() => {});
  }

  update(
    velocity: number,
    accelerating: boolean,
    drifting: boolean,
    mood: { multiplier: number; patrol: number; boss: boolean },
  ) {
    const ctx = this.context;
    if (!ctx || !this.motor || !this.exhaust || this.muted || !this.active)
      return;
    const now = ctx.currentTime;
    this.skid?.gain.setTargetAtTime(drifting ? 0.22 : 0, now, 0.06);
    this.siren?.setTargetAtTime(
      0.045 * Math.max(0, 1 - mood.patrol / 260),
      now,
      0.12,
    );
    this.playMusic(now, mood.multiplier, mood.boss);
    const speed = Math.abs(velocity);
    // Separate upshift and downshift speeds keep turns from triggering repeated shifts.
    const previous = this.gear;
    if (velocity < 0.32) this.gear = 1;
    else if (velocity > 0.76) this.gear = 3;
    else if (velocity > 0.44 && this.gear === 1) this.gear = 2;
    else if (velocity < 0.61 && this.gear === 3) this.gear = 2;
    if (this.gear > previous) this.shiftUntil = now + 0.09;

    const ratio =
      velocity < 0
        ? 1.2
        : this.gear === 1
          ? 1.85
          : this.gear === 2
            ? 1.08
            : 0.86;
    const throttle = accelerating && now >= this.shiftUntil;
    const pitch = 0.23 + speed * ratio + (throttle ? 0.11 : 0);
    // Match the lower exhaust recording to the higher engine harmonics.
    this.motor.rate.setTargetAtTime(pitch, now, 0.055);
    this.exhaust.rate.setTargetAtTime(2.9 * pitch, now, 0.055);
    this.motor.gain.setTargetAtTime(
      throttle ? 0.28 + speed * 0.1 : 0.06 + speed * 0.07,
      now,
      0.035,
    );
    this.exhaust.gain.setTargetAtTime(throttle ? 0.14 : 0.075, now, 0.065);
  }

  // Schedule slightly ahead so a slow frame never breaks the beat.
  private playMusic(now: number, multiplier: number, boss: boolean) {
    if (!this.music || !this.band) return;
    if (this.nextStep < now) this.nextStep = now + 0.04;
    while (this.nextStep < now + 0.2) {
      this.band.step(
        this.step++,
        this.nextStep,
        roots[this.world] ?? roots[0],
        multiplier,
        boss,
      );
      this.nextStep += STEP;
    }
  }

  cue(cue: Cue) {
    // While the browser still blocks sound, cues would queue up and play at once.
    if (this.context?.state !== "running") return;
    if (!this.muted && this.active) this.effects?.cue(cue);
  }

  setMusic(on: boolean) {
    this.music = on;
    if (this.context)
      this.musicBus?.gain.setTargetAtTime(
        on ? 0.38 : 0,
        this.context.currentTime,
        0.05,
      );
  }

  /** Let the ending ring out before the audio clock stops. */
  finish(best: boolean) {
    const ctx = this.context;
    if (!ctx || this.muted || !this.active) return this.pause();
    this.active = false;
    for (const bus of [this.driveBus, this.musicBus])
      bus?.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    this.effects?.ending(best);
    this.ending = setTimeout(() => this.pause(), 2200);
  }

  hit(speed: number) {
    const ctx = this.context;
    if (!ctx || !this.impact || this.muted || !this.active) return;
    const sound = ctx.createBufferSource();
    sound.buffer = this.impact;
    sound.playbackRate.value = 0.9 + Math.random() * 0.2;
    const volume = ctx.createGain();
    volume.gain.value = 0.48 + speed * 0.28;
    sound.connect(volume).connect(this.effectBus ?? ctx.destination);
    sound.start();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) void this.context?.suspend().catch(() => {});
    else if (this.active) this.unlock();
  }

  pause() {
    this.active = false;
    void this.context?.suspend().catch(() => {});
  }

  dispose() {
    clearTimeout(this.ending);
    void this.context?.close().catch(() => {});
  }
}
