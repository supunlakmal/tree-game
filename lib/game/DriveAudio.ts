// Fetch during setup, but unlock Web Audio only from a driving gesture.
function loadClip(name: string) {
  return fetch("/audio/" + name + ".wav")
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .catch(() => null);
}

export class DriveAudio {
  private engineClip = loadClip("engine");
  private palmClip = loadClip("palm");
  private context?: AudioContext;
  private motor?: AudioBufferSourceNode;
  private volume?: GainNode;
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
        const volume = ctx.createGain();
        volume.gain.value = 0;
        volume.connect(ctx.destination);
        this.volume = volume;
        const motor = ctx.createBufferSource();
        motor.loop = true;
        motor.connect(volume);
        this.motor = motor;
        void this.engineClip
          .then(async (data) => {
            if (!data) return;
            const buffer = await ctx.decodeAudioData(data);
            if (ctx.state === "closed") return;
            motor.buffer = buffer;
            motor.start();
          })
          .catch(() => {});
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

  update(speed: number, accelerating: boolean) {
    const ctx = this.context;
    if (!ctx || !this.motor || !this.volume || this.muted || !this.active)
      return;
    const rpm = speed * 1.8 + (accelerating ? 0.32 : 0);
    this.motor.playbackRate.setTargetAtTime(0.85 + rpm, ctx.currentTime, 0.09);
    this.volume.gain.setTargetAtTime(0.1 + rpm * 0.075, ctx.currentTime, 0.06);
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
