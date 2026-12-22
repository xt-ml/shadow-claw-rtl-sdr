export function parseSigMfMetadata(metadata) {
  const capture = metadata?.captures?.[0] || {};
  return {
    format: metadata?.global?.["core:datatype"] || "ci8",
    sampleRate: Number(
      metadata?.global?.["core:sample_rate"] ||
        capture["core:sample_rate"] ||
        0,
    ),
    centerFrequency: Number(capture["core:frequency"] || 0),
  };
}

export function replayDuration(byteLength, sampleRate, format) {
  if (
    !Number.isFinite(byteLength) ||
    !Number.isFinite(sampleRate) ||
    sampleRate <= 0
  )
    return 0;
  const bytesPerComplexSample =
    format === "ci8" ? 2 : format === "ci16_le" ? 4 : 8;
  return byteLength / bytesPerComplexSample / sampleRate;
}

export function replayPosition(byteOffset, byteLength) {
  if (!byteLength) return 0;
  return Math.max(0, Math.min(1, byteOffset / byteLength));
}

export function bytesPerReplayComplexSample(format) {
  if (format === "ci16_le") return 4;
  if (format === "cf32_le") return 8;
  return 2;
}

export function decodeSigMfBlock(
  arrayBuffer,
  format,
  sampleOffset = 0,
  sampleLength,
) {
  if (!arrayBuffer) {
    return { I: new Float32Array(), Q: new Float32Array(), frequency: 0 };
  }
  const bytesPerComplexSample = bytesPerReplayComplexSample(format);
  const availableSamples = Math.floor(
    arrayBuffer.byteLength / bytesPerComplexSample,
  );
  if (sampleOffset >= availableSamples) {
    return { I: new Float32Array(), Q: new Float32Array() };
  }
  const start = Math.max(0, sampleOffset);
  const count = Math.max(
    0,
    Math.min(
      sampleLength ?? availableSamples - start,
      availableSamples - start,
    ),
  );
  const i = new Float32Array(count);
  const q = new Float32Array(count);

  if (format === "ci8") {
    const samples = new Int8Array(arrayBuffer);
    for (let index = 0; index < count; index += 1) {
      i[index] = samples[(start + index) * 2] / 128;
      q[index] = samples[(start + index) * 2 + 1] / 128;
    }
  } else if (format === "ci16_le") {
    const samples = new Int16Array(arrayBuffer);
    for (let index = 0; index < count; index += 1) {
      i[index] = samples[(start + index) * 2] / 32768;
      q[index] = samples[(start + index) * 2 + 1] / 32768;
    }
  } else {
    const samples = new Float32Array(arrayBuffer);
    for (let index = 0; index < count; index += 1) {
      i[index] = samples[(start + index) * 2];
      q[index] = samples[(start + index) * 2 + 1];
    }
  }

  return { I: i, Q: q };
}

export class SigMfReplaySource {
  constructor(arrayBuffer, format, centerFrequency, sampleRate) {
    this.arrayBuffer = arrayBuffer;
    this.format = format;
    this.centerFrequency = centerFrequency;
    this.sampleRate = sampleRate;
    this.sampleOffset = 0;
    this.atEnd = false;
    this.eofDispatched = false;
    this._readLock = Promise.resolve();
  }

  async setSampleRate(sampleRate) {
    this.sampleRate = sampleRate;
    return sampleRate;
  }

  async setCenterFrequency(frequency) {
    this.centerFrequency = frequency;
    return frequency;
  }

  async setParameter() {}

  async startReceiving() {
    this.sampleOffset = 0;
    this.atEnd = false;
    this.eofDispatched = false;
  }

  async readSamples(length) {
    const run = async () => this.readSamplesSerial(length);
    const result = this._readLock.then(run, run);
    this._readLock = result.catch(() => {});
    return result;
  }

  async readSamplesSerial(length) {
    const block = decodeSigMfBlock(
      this.arrayBuffer,
      this.format,
      this.sampleOffset,
      length,
    );
    if (block.I.length === 0) {
      this.atEnd = true;
      if (!this.eofDispatched) {
        this.eofDispatched = true;
        if (
          typeof window !== "undefined" &&
          typeof CustomEvent !== "undefined"
        ) {
          window.dispatchEvent(
            new CustomEvent("shadow-claw-rtl-sdr-replay-eof"),
          );
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
      return {
        I: block.I,
        Q: block.Q,
        frequency: this.centerFrequency,
        data: { replay: true, replayEnd: true },
      };
    }
    this.sampleOffset += block.I.length;
    if (typeof window !== "undefined" && typeof CustomEvent !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("shadow-claw-rtl-sdr-replay-progress", {
          detail: {
            sampleOffset: this.sampleOffset,
            sampleCount:
              this.arrayBuffer.byteLength /
              bytesPerReplayComplexSample(this.format),
          },
        }),
      );
    }
    const playbackDuration = block.I.length / this.sampleRate;
    if (playbackDuration > 0) {
      await new Promise((resolve) =>
        setTimeout(resolve, playbackDuration * 1000),
      );
    }
    return {
      I: block.I,
      Q: block.Q,
      frequency: this.centerFrequency,
      data: { replay: true },
    };
  }

  async close() {}
}

export class SigMfReplaySourceProvider {
  constructor(arrayBuffer, format, centerFrequency, sampleRate) {
    this.arrayBuffer = arrayBuffer;
    this.format = format;
    this.centerFrequency = centerFrequency;
    this.sampleRate = sampleRate;
  }

  async get() {
    return new SigMfReplaySource(
      this.arrayBuffer,
      this.format,
      this.centerFrequency,
      this.sampleRate,
    );
  }
}
