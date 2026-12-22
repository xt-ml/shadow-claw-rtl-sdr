export class ShadowClawRtlSdrPlayer {
  constructor() {
    this.sampleRate = 48000;
    this.volume = 0.8;
    this.context = null;
    this.gainNode = null;
    this.lastPlayedAt = -1;
    this.activeSources = new Set();
  }

  getContext() {
    if (!this.context) {
      this.context = new AudioContext();
      this.gainNode = this.context.createGain();
      this.gainNode.gain.value = this.volume;
      this.gainNode.connect(this.context.destination);
    }
    if (this.context.state === "suspended") {
      this.context.resume().catch(() => {});
    }
    return this.context;
  }

  play(left, right) {
    const context = this.getContext();
    const now = context.currentTime;
    const duration = left.length / this.sampleRate;
    const startAt =
      this.lastPlayedAt + duration > now
        ? this.lastPlayedAt + duration
        : now + 0.05;
    this.lastPlayedAt = startAt;

    const buffer = context.createBuffer(2, left.length, this.sampleRate);
    buffer.copyToChannel(left, 0);
    buffer.copyToChannel(right, 1);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.gainNode);
    this.activeSources.add(source);
    source.onended = () => this.activeSources.delete(source);
    source.start(startAt);
  }

  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, Number(volume) || 0));
    if (this.gainNode) this.gainNode.gain.value = this.volume;
  }

  getVolume() {
    return this.volume;
  }

  stop() {
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch (_) {}
    }
    this.activeSources.clear();
    this.lastPlayedAt = -1;
  }
}
