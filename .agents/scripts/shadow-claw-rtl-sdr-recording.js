/**
 * @fileoverview SigMF recording encoding, metadata generation, and bounded
 * capture controller with copy-on-receive buffer isolation.
 */

export function calculateCaptureBytes(sampleRate, seconds, format) {
  if (!Number.isFinite(sampleRate) || !Number.isFinite(seconds)) return 0;
  const bytesPerComplexSample =
    format === "ci8" ? 2 : format === "ci16_le" ? 4 : 8;
  return Math.max(0, Math.round(sampleRate * seconds * bytesPerComplexSample));
}

export function createSigMfMetadata(receiver, datetime, format = "ci8") {
  return {
    global: {
      "core:datatype": format,
      "core:sample_rate": receiver.sampleRate,
      "core:hw": "RTL2832U",
      "core:description": "ShadowClaw RTL-SDR IQ capture",
      "core:recorder": "ShadowClaw RTL-SDR",
    },
    captures: [
      {
        "core:sample_start": 0,
        "core:frequency": receiver.centerFrequency,
        "core:sample_rate": receiver.sampleRate,
        "core:datetime": datetime,
        "shadow-claw:gain": receiver.gain ?? null,
        "shadow-claw:ppm": Number(receiver.ppm) || 0,
        "shadow-claw:source": receiver.source || "tuner",
      },
    ],
    annotations: [],
  };
}

function quantize(value, minimum, maximum) {
  const clamped = Math.max(-1, Math.min(1, Number(value) || 0));
  return Math.round(
    (clamped * (maximum - minimum)) / 2 + (maximum + minimum) / 2,
  );
}

export function encodeCi8(i, q) {
  const length = Math.min(i?.length || 0, q?.length || 0);
  const output = new Int8Array(length * 2);
  for (let index = 0; index < length; index += 1) {
    output[index * 2] = quantize(i[index], -128, 127);
    output[index * 2 + 1] = quantize(q[index], -128, 127);
  }
  return output;
}

export function encodeCi16(i, q) {
  const length = Math.min(i?.length || 0, q?.length || 0);
  const output = new Int16Array(length * 2);
  for (let index = 0; index < length; index += 1) {
    output[index * 2] = quantize(i[index], -32768, 32767);
    output[index * 2 + 1] = quantize(q[index], -32768, 32767);
  }
  return output.buffer;
}

export function encodeCf32(i, q) {
  const length = Math.min(i?.length || 0, q?.length || 0);
  const output = new Float32Array(length * 2);
  for (let index = 0; index < length; index += 1) {
    output[index * 2] = i[index];
    output[index * 2 + 1] = q[index];
  }
  return output.buffer;
}

export function encodeIqChunk(i, q, format = "ci8") {
  if (format === "ci16_le") return encodeCi16(i, q);
  if (format === "cf32_le") return encodeCf32(i, q);
  return encodeCi8(i, q).buffer;
}

/**
 * Pure, testable capture state machine enforcing:
 * - copy-on-receive buffer isolation (caller arrays may be reused immediately),
 * - exact sample boundaries for timed captures,
 * - bounded memory queue / byte limits to abort safely under backpressure,
 * - explicit cancellation/abort reason tracking.
 */
export class CaptureController {
  /**
   * @param {{ mode?: "manual" | "timed", format?: "ci8" | "ci16_le" | "cf32_le", sampleRate?: number, durationSeconds?: number, maxQueueChunks?: number, maxBytes?: number }} [options]
   */
  constructor(options = {}) {
    this.mode = options.mode === "timed" ? "timed" : "manual";
    this.format = ["ci8", "ci16_le", "cf32_le"].includes(options.format)
      ? options.format
      : "ci8";
    this.sampleRate =
      Number.isFinite(Number(options.sampleRate)) &&
      Number(options.sampleRate) > 0
        ? Number(options.sampleRate)
        : 2048000;
    this.durationSeconds = Math.max(1, Number(options.durationSeconds) || 5);
    this.maxQueueChunks = Math.max(1, Number(options.maxQueueChunks) || 10000);
    this.maxBytes = Math.max(
      1024,
      Number(options.maxBytes) || 256 * 1024 * 1024,
    );
    this.recording = false;
    this.chunks = [];
    this.bytes = 0;
    this.samples = 0;
    this.targetSamples =
      this.mode === "timed"
        ? Math.max(1, Math.round(this.sampleRate * this.durationSeconds))
        : Infinity;
    this.abortReason = null;
    this.startedAt = null;
  }

  start(now = new Date()) {
    this.recording = true;
    this.chunks = [];
    this.bytes = 0;
    this.samples = 0;
    this.abortReason = null;
    this.startedAt = now;
    this.targetSamples =
      this.mode === "timed"
        ? Math.max(1, Math.round(this.sampleRate * this.durationSeconds))
        : Infinity;
  }

  /**
   * Copy, encode, and enqueue an I/Q block.
   * @param {Float32Array} i
   * @param {Float32Array} q
   */
  push(i, q) {
    if (!this.recording) {
      return {
        accepted: false,
        done: false,
        aborted: false,
        reason: "inactive",
      };
    }
    const available = Math.min(i?.length || 0, q?.length || 0);
    if (available === 0) {
      return { accepted: true, done: false, aborted: false, reason: null };
    }
    if (this.chunks.length >= this.maxQueueChunks) {
      this.abort("queue backpressure limit reached");
      return {
        accepted: false,
        done: true,
        aborted: true,
        reason: this.abortReason,
      };
    }
    const remaining =
      this.targetSamples === Infinity
        ? available
        : Math.max(0, this.targetSamples - this.samples);
    const take = Math.min(available, remaining);
    if (take <= 0) {
      this.recording = false;
      return { accepted: false, done: true, aborted: false, reason: null };
    }

    // Copy immediately so caller buffer reuse never mutates captured bytes.
    const iCopy = new Float32Array(take);
    const qCopy = new Float32Array(take);
    for (let idx = 0; idx < take; idx += 1) {
      iCopy[idx] = i[idx];
      qCopy[idx] = q[idx];
    }
    const chunk = encodeIqChunk(iCopy, qCopy, this.format);
    if (this.bytes + chunk.byteLength > this.maxBytes) {
      this.abort("capture memory/disk backpressure limit reached");
      return {
        accepted: false,
        done: true,
        aborted: true,
        reason: this.abortReason,
      };
    }
    this.chunks.push(chunk);
    this.bytes += chunk.byteLength;
    this.samples += take;

    const done =
      this.targetSamples !== Infinity && this.samples >= this.targetSamples;
    if (done) {
      this.recording = false;
    }
    return { accepted: true, done, aborted: false, reason: null };
  }

  stop() {
    this.recording = false;
    return {
      chunks: this.chunks,
      bytes: this.bytes,
      samples: this.samples,
      abortReason: this.abortReason,
    };
  }

  abort(reason = "cancelled") {
    this.recording = false;
    this.abortReason = String(reason);
  }
}
