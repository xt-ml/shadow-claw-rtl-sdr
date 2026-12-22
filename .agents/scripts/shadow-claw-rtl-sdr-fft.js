export function computeIqSpectrum(i, q, fftSize = 2048) {
  const size = 1 << Math.max(1, Math.floor(Math.log2(fftSize)));
  const count = Math.min(size, i?.length || 0, q?.length || 0);
  const real = new Float64Array(size);
  const imag = new Float64Array(size);

  for (let index = 0; index < count; index += 1) {
    const position = index % size;
    const window =
      0.42 -
      0.5 * Math.cos((2 * Math.PI * position) / Math.max(1, size - 1)) +
      0.08 * Math.cos((4 * Math.PI * position) / Math.max(1, size - 1));
    real[position] = (i[position] || 0) * window;
    imag[position] = (q[position] || 0) * window;
  }

  for (let index = 1, reversed = 0; index < size; index += 1) {
    let bit = size >> 1;
    while (reversed & bit) {
      reversed ^= bit;
      bit >>= 1;
    }
    reversed ^= bit;
    if (index < reversed) {
      const realSwap = real[index];
      real[index] = real[reversed];
      real[reversed] = realSwap;
      const imagSwap = imag[index];
      imag[index] = imag[reversed];
      imag[reversed] = imagSwap;
    }
  }

  for (let length = 2; length <= size; length <<= 1) {
    const angle = (-2 * Math.PI) / length;
    const cosStep = Math.cos(angle);
    const sinStep = Math.sin(angle);
    for (let offset = 0; offset < size; offset += length) {
      let cos = 1;
      let sin = 0;
      for (let index = 0; index < length / 2; index += 1) {
        const even = offset + index;
        const odd = even + length / 2;
        const oddReal = real[odd] * cos - imag[odd] * sin;
        const oddImag = real[odd] * sin + imag[odd] * cos;
        const evenReal = real[even];
        const evenImag = imag[even];
        real[even] = evenReal + oddReal;
        imag[even] = evenImag + oddImag;
        real[odd] = evenReal - oddReal;
        imag[odd] = evenImag - oddImag;
        const nextCos = cos * cosStep - sin * sinStep;
        sin = cos * sinStep + sin * cosStep;
        cos = nextCos;
      }
    }
  }

  const spectrum = new Float32Array(size);
  for (let index = 0; index < size; index += 1) {
    const magnitude = Math.hypot(real[index], imag[index]) / size;
    spectrum[index] = magnitude > 0 ? 20 * Math.log10(magnitude) : -Infinity;
  }
  const shifted = new Float32Array(size);
  const half = size / 2;
  for (let index = 0; index < size; index += 1) {
    shifted[index] = spectrum[(index + half) % size];
  }
  return shifted;
}
