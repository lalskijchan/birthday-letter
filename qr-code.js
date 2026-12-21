(() => {
  const size = 33;
  const dataCodewords = 80;
  const errorCodewords = 20;
  const target = new URL("letter.html", window.location.href).href;
  const bytes = Array.from(new TextEncoder().encode(target));

  if (bytes.length > 78) {
    throw new RangeError("The letter URL is too long for this QR code.");
  }

  const bits = [];
  const appendBits = (value, length) => {
    for (let i = length - 1; i >= 0; i--) {
      bits.push((value >>> i) & 1);
    }
  };

  appendBits(0b0100, 4);
  appendBits(bytes.length, 8);
  for (const byte of bytes) appendBits(byte, 8);
  for (let i = 0; i < Math.min(4, dataCodewords * 8 - bits.length); i++) bits.push(0);
  while (bits.length % 8) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    data.push(bits.slice(i, i + 8).reduce((value, bit) => (value << 1) | bit, 0));
  }
  for (let pad = 0; data.length < dataCodewords; pad++) {
    data.push(pad % 2 === 0 ? 0xec : 0x11);
  }

  const multiply = (left, right) => {
    let result = 0;
    while (right) {
      if (right & 1) result ^= left;
      left <<= 1;
      if (left & 0x100) left ^= 0x11d;
      right >>>= 1;
    }
    return result;
  };

  let generator = [1];
  let root = 1;
  for (let i = 0; i < errorCodewords; i++) {
    const next = Array(generator.length + 1).fill(0);
    for (let j = 0; j < generator.length; j++) {
      next[j] ^= generator[j];
      next[j + 1] ^= multiply(generator[j], root);
    }
    generator = next;
    root = multiply(root, 2);
  }

  const remainder = [...data, ...Array(errorCodewords).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const factor = remainder[i];
    if (factor === 0) continue;
    for (let j = 0; j < generator.length; j++) {
      remainder[i + j] ^= multiply(generator[j], factor);
    }
  }
  const codewords = [...data, ...remainder.slice(data.length)];
  const matrix = Array.from({ length: size }, () => Array(size).fill(null));

  const set = (x, y, value) => {
    if (x >= 0 && x < size && y >= 0 && y < size) matrix[y][x] = value;
  };
  const finder = (centerX, centerY) => {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        set(centerX + dx, centerY + dy, distance !== 2 && distance !== 4);
      }
    }
  };

  finder(3, 3);
  finder(size - 4, 3);
  finder(3, size - 4);

  for (let i = 8; i < size - 8; i++) {
    if (matrix[6][i] === null) set(i, 6, i % 2 === 0);
    if (matrix[i][6] === null) set(6, i, i % 2 === 0);
  }
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      set(26 + dx, 26 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }

  const formatPositions = [];
  for (let i = 0; i <= 5; i++) formatPositions.push([8, i]);
  formatPositions.push([8, 7], [8, 8], [7, 8]);
  for (let i = 9; i < 15; i++) formatPositions.push([14 - i, 8]);
  for (const [x, y] of formatPositions) set(x, y, false);
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, false);
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, false);
  set(8, size - 8, true);

  let bitIndex = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right--;
    for (let vertical = 0; vertical < size; vertical++) {
      const y = upward ? size - 1 - vertical : vertical;
      for (let offset = 0; offset < 2; offset++) {
        const x = right - offset;
        if (matrix[y][x] !== null) continue;
        const bit = bitIndex < codewords.length * 8
          ? (codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1
          : 0;
        set(x, y, Boolean(bit ^ ((x + y) % 2 === 0 ? 1 : 0)));
        bitIndex++;
      }
    }
    upward = !upward;
  }

  let format = 0b01000;
  let value = format << 10;
  for (let i = 14; i >= 10; i--) {
    if ((value >>> i) & 1) value ^= 0x537 << (i - 10);
  }
  format = ((format << 10) | value) ^ 0x5412;
  formatPositions.forEach(([x, y], i) => set(x, y, ((format >>> i) & 1) !== 0));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, ((format >>> i) & 1) !== 0);
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, ((format >>> i) & 1) !== 0);
  set(8, size - 8, true);

  const quietZone = 4;
  const viewSize = size + quietZone * 2;
  const squares = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (matrix[y][x]) {
        squares.push(`<rect x="${x + quietZone}" y="${y + quietZone}" width="1" height="1"/>`);
      }
    }
  }
  document.querySelector("#qr-code").innerHTML =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" role="img" aria-label="Codice QR per aprire la lettera"><rect width="${viewSize}" height="${viewSize}" fill="white"/><g fill="#17314c">${squares.join("")}</g></svg>`;
})();
