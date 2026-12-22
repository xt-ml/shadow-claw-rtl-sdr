export function calculateCaptureBytes(sampleRate, seconds, format) {
  if (!Number.isFinite(sampleRate) || !Number.isFinite(seconds)) return 0;
  const bytesPerComplexSample =
    format === "ci8" ? 2 : format === "ci16_le" ? 4 : 8;
  return sampleRate * seconds * bytesPerComplexSample;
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
