export class MockRtlSource {
  constructor(options = {}) {
    this.sampleRate = options.sampleRate || 2048000;
    this.centerFrequency = options.centerFrequency || 100000000;
    this.gain = null;
    this.frequencyCorrection = 0;
    this.directSamplingMethod = 0;
    this.biasTee = false;
    this.commands = [];
  }

  getCommands() {
    return this.commands.slice();
  }

  async setSampleRate(sampleRate) {
    this.commands.push({ name: "sampleRate", value: sampleRate });
    this.sampleRate = sampleRate;
    return sampleRate;
  }

  async setCenterFrequency(frequency) {
    this.commands.push({ name: "centerFrequency", value: frequency });
    this.centerFrequency = frequency;
    return frequency;
  }

  async setParameter(parameter, value) {
    this.commands.push({ name: parameter, value });
    if (parameter === "gain") this.gain = value;
    if (parameter === "frequency_correction") this.frequencyCorrection = value;
    if (parameter === "direct_sampling_method")
      this.directSamplingMethod = value;
    if (parameter === "bias_tee") this.biasTee = value;
  }

  getGain() {
    return this.gain;
  }

  getFrequencyCorrection() {
    return this.frequencyCorrection;
  }

  getDirectSamplingMethod() {
    return this.directSamplingMethod;
  }

  isBiasTeeEnabled() {
    return this.biasTee;
  }

  async startReceiving() {
    this.commands.push({ name: "startReceiving", value: null });
  }

  async readSamples(length) {
    const i = new Float32Array(length);
    const q = new Float32Array(length);
    for (let index = 0; index < length; index += 1) {
      i[index] = Math.sin(index * 0.31) * 0.25;
      q[index] = Math.cos(index * 0.31) * 0.25;
    }
    return {
      I: i,
      Q: q,
      frequency: this.centerFrequency,
      data: { directSampling: this.directSamplingMethod !== 0 },
    };
  }

  async close() {
    this.commands.push({ name: "close", value: null });
  }
}

export class MockSampleReceiver {
  constructor() {
    this.sampleRate = 1024000;
    this.blocks = [];
  }

  setSampleRate(sampleRate) {
    this.sampleRate = sampleRate;
  }

  receiveSamples(block) {
    this.blocks.push({
      I: new Float32Array(block.I),
      Q: new Float32Array(block.Q),
      frequency: block.frequency,
      data: block.data,
    });
  }
}
