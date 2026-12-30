// Fetch during setup, but unlock Web Audio only from a driving gesture.
function loadClip(name: string) {
  return fetch("/audio/" + name + ".wav")
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .catch(() => null);
}

function loop(ctx: AudioContext, clip: ReturnType<typeof loadClip>) {
  const volume = ctx.createGain();
  volume.gain.value = 0;
  volume.connect(ctx.destination);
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

export class DriveAudio {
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
        this.skid = loop(ctx, this.skidClip);
        this.motor = loop(ctx, this.engineClip);
        this.exhaust = loop(ctx, this.exhaustClip);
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

  update(velocity: number, accelerating: boolean, drifting: boolean) {
    const ctx = this.context;
    if (!ctx || !this.motor || !this.exhaust || this.muted || !this.active)
      return;
    const now = ctx.currentTime;
    this.skid?.gain.setTargetAtTime(drifting ? 0.22 : 0, now, 0.06);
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

  hit(speed: number) {
    const ctx = this.context;
    if (!ctx || !this.impact || this.muted || !this.active) return;
    const sound = ctx.createBufferSource();
    sound.buffer = this.impact;
    sound.playbackRate.value = 0.9 + Math.random() * 0.2;
    const volume = ctx.createGain();
    volume.gain.value = 0.48 + speed * 0.28;
    sound.connect(volume).connect(ctx.destination);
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
    void this.context?.close().catch(() => {});
  }
}
