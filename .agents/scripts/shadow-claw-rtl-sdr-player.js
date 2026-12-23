/**
 * @fileoverview Web Audio output player with graceful degradation when
 * `AudioContext` is unavailable or suspended.
 */
export class ShadowClawRtlSdrPlayer {
  constructor() {
    this.sampleRate = 48000;
    this.volume = 0.8;
    this.muted = false;
    this.context = null;
    this.gainNode = null;
    this.lastPlayedAt = -1;
    this.activeSources = new Set();
  }

  /**
   * @returns {typeof AudioContext | null}
   */
  _getAudioContextCtor() {
    return (
      globalThis.AudioContext ||
      /** @type {any} */ (globalThis).webkitAudioContext ||
      null
    );
  }

  /**
   * @returns {boolean}
   */
  isAvailable() {
    return typeof this._getAudioContextCtor() === "function";
  }

  /**
   * @returns {AudioContext | null}
   */
  getContext() {
    if (!this.context) {
      const AudioCtor = this._getAudioContextCtor();
      if (typeof AudioCtor !== "function") {
        return null;
      }
      try {
        this.context = new AudioCtor();
        this.gainNode = this.context.createGain();
        this.gainNode.gain.value = this.muted ? 0 : this.volume;
        this.gainNode.connect(this.context.destination);
      } catch (_) {
        this.context = null;
        this.gainNode = null;
        return null;
      }
    }
    if (this.context.state === "suspended") {
      this.context.resume?.().catch(() => {});
    }
    return this.context;
  }

  /**
   * @param {Float32Array} left
   * @param {Float32Array} right
   */
  play(left, right) {
    const context = this.getContext();
    if (!context || !left?.length || !right?.length) return;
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

  /**
   * @param {number} volume Gain between 0 and 1.
   */
  setVolume(volume) {
    this.volume = Math.max(0, Math.min(1, Number(volume) || 0));
    if (this.gainNode) {
      this.gainNode.gain.value = this.muted ? 0 : this.volume;
    }
  }

  /**
   * @returns {number}
   */
  getVolume() {
    return this.volume;
  }

  /**
   * @param {boolean} muted
   */
  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.gainNode) {
      this.gainNode.gain.value = this.muted ? 0 : this.volume;
    }
  }

  /**
   * @returns {boolean}
   */
  isMuted() {
    return this.muted;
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
