/**
 * QR code (ISO/IEC 18004) in byte mode, versions 1 to 10: enough for the pagoPA notice
 * (`PAGOPA|002|…`, about 50 characters) and for any short link. Pure: the matrix of modules is
 * drawn by whoever prints it (the PDF of the API, an SVG in the web app). Written after the public
 * description of the standard and Project Nayuki's reference encoder (MIT).
 */

export type QrErrorCorrection = 'L' | 'M' | 'Q' | 'H';

export interface QrCode {
  version: number;
  /** Side in modules (21 for version 1, 4 more per version). */
  size: number;
  errorCorrection: QrErrorCorrection;
  mask: number;
  /** `modules[y][x]`: true is a dark module. No quiet zone: the printer leaves 4 modules around. */
  modules: boolean[][];
}

export type QrResult =
  | { ok: true; code: QrCode }
  | { ok: false; reason: 'qr_too_long' | 'qr_version_invalid' };

export const QR_MAX_VERSION = 10;

// Versions 1..10 (index 0 unused): error correction codewords per block, and number of blocks.
const ECC_PER_BLOCK: Record<QrErrorCorrection, readonly number[]> = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
  Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24],
  H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28],
};
const BLOCKS: Record<QrErrorCorrection, readonly number[]> = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8],
  H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8],
};
const FORMAT_BITS: Record<QrErrorCorrection, number> = { L: 1, M: 0, Q: 3, H: 2 };

/** Modules that carry data and error correction in a version (all but the function patterns). */
function rawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

/** Data codewords (bytes) a version holds at a level of error correction. */
export function qrDataCodewords(version: number, ecc: QrErrorCorrection): number {
  return (
    Math.floor(rawDataModules(version) / 8) -
    (ECC_PER_BLOCK[ecc][version] ?? 0) * (BLOCKS[ecc][version] ?? 0)
  );
}

/** Bytes of text a version holds in byte mode (mode and length indicators taken out). */
export function qrByteCapacity(version: number, ecc: QrErrorCorrection): number {
  const countBits = version < 10 ? 8 : 16;
  return Math.floor((qrDataCodewords(version, ecc) * 8 - 4 - countBits) / 8);
}

function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function reedSolomonDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j] as number, root);
      if (j + 1 < result.length) result[j] = (result[j] as number) ^ (result[j + 1] as number);
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

/** The Reed-Solomon error correction codewords of a block of data (GF(256), polynomial 0x11D). */
export function reedSolomonRemainder(data: readonly number[], degree: number): number[] {
  const divisor = reedSolomonDivisor(degree);
  const result = new Array<number>(degree).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() as number);
    result.push(0);
    divisor.forEach((coef, i) => {
      result[i] = (result[i] as number) ^ gfMultiply(coef, factor);
    });
  }
  return result;
}

/** Mode indicator, length, data, terminator and padding: the data codewords of the version. */
function dataCodewords(bytes: Uint8Array, version: number, ecc: QrErrorCorrection): number[] {
  const bits: number[] = [];
  const append = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  append(0b0100, 4);
  append(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) append(b, 8);
  const capacity = qrDataCodewords(version, ecc) * 8;
  append(0, Math.min(4, capacity - bits.length));
  append(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capacity; pad ^= 0xec ^ 0x11) append(pad, 8);
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8)
    out.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0));
  return out;
}

/** Splits the data in blocks, adds the error correction to each and interleaves them. */
function interleaved(data: readonly number[], version: number, ecc: QrErrorCorrection): number[] {
  const numBlocks = BLOCKS[ecc][version] as number;
  const eccLength = ECC_PER_BLOCK[ecc][version] as number;
  const raw = Math.floor(rawDataModules(version) / 8);
  const shortBlocks = numBlocks - (raw % numBlocks);
  const shortLength = Math.floor(raw / numBlocks);
  const blocks: number[][] = [];
  for (let i = 0, k = 0; i < numBlocks; i++) {
    const dat = data.slice(k, k + shortLength - eccLength + (i < shortBlocks ? 0 : 1));
    k += dat.length;
    const correction = reedSolomonRemainder(dat, eccLength);
    if (i < shortBlocks) dat.push(0);
    blocks.push([...dat, ...correction]);
  }
  const result: number[] = [];
  const width = blocks[0]?.length ?? 0;
  for (let i = 0; i < width; i++)
    blocks.forEach((block, j) => {
      if (i !== shortLength - eccLength || j >= shortBlocks) result.push(block[i] as number);
    });
  return result;
}

function alignmentPositions(version: number): number[] {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = Math.floor((version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
  const result = [6];
  for (let pos = version * 4 + 17 - 7; result.length < count; pos -= step) result.splice(1, 0, pos);
  return result;
}

class Matrix {
  readonly modules: boolean[][];
  readonly reserved: boolean[][];
  constructor(readonly size: number) {
    this.modules = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
    this.reserved = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  }
  setFunction(x: number, y: number, dark: boolean) {
    (this.modules[y] as boolean[])[x] = dark;
    (this.reserved[y] as boolean[])[x] = true;
  }
  isReserved(x: number, y: number): boolean {
    return (this.reserved[y] as boolean[])[x] as boolean;
  }
  get(x: number, y: number): boolean {
    return (this.modules[y] as boolean[])[x] as boolean;
  }
  set(x: number, y: number, dark: boolean) {
    (this.modules[y] as boolean[])[x] = dark;
  }
}

const bit = (value: number, i: number) => ((value >>> i) & 1) !== 0;

function drawFormat(m: Matrix, ecc: QrErrorCorrection, mask: number) {
  const data = (FORMAT_BITS[ecc] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  const bits = ((data << 10) | rem) ^ 0x5412;
  for (let i = 0; i <= 5; i++) m.setFunction(8, i, bit(bits, i));
  m.setFunction(8, 7, bit(bits, 6));
  m.setFunction(8, 8, bit(bits, 7));
  m.setFunction(7, 8, bit(bits, 8));
  for (let i = 9; i < 15; i++) m.setFunction(14 - i, 8, bit(bits, i));
  for (let i = 0; i < 8; i++) m.setFunction(m.size - 1 - i, 8, bit(bits, i));
  for (let i = 8; i < 15; i++) m.setFunction(8, m.size - 15 + i, bit(bits, i));
  m.setFunction(8, m.size - 8, true);
}

function drawFunctionPatterns(m: Matrix, version: number, ecc: QrErrorCorrection) {
  for (let i = 0; i < m.size; i++) {
    m.setFunction(6, i, i % 2 === 0);
    m.setFunction(i, 6, i % 2 === 0);
  }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < m.size && y >= 0 && y < m.size)
          m.setFunction(x, y, dist !== 2 && dist !== 4);
      }
  };
  finder(3, 3);
  finder(m.size - 4, 3);
  finder(3, m.size - 4);
  const positions = alignmentPositions(version);
  const last = positions.length - 1;
  positions.forEach((px, i) => {
    positions.forEach((py, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          m.setFunction(px + dx, py + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    });
  });
  drawFormat(m, ecc, 0);
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const a = m.size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      m.setFunction(a, b, bit(bits, i));
      m.setFunction(b, a, bit(bits, i));
    }
  }
}

function drawCodewords(m: Matrix, data: readonly number[]) {
  let i = 0;
  for (let right = m.size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < m.size; vert++)
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? m.size - 1 - vert : vert;
        if (!m.isReserved(x, y) && i < data.length * 8) {
          m.set(x, y, bit(data[i >>> 3] as number, 7 - (i & 7)));
          i++;
        }
      }
  }
}

function masked(mask: number, x: number, y: number): boolean {
  switch (mask) {
    case 0:
      return (x + y) % 2 === 0;
    case 1:
      return y % 2 === 0;
    case 2:
      return x % 3 === 0;
    case 3:
      return (x + y) % 3 === 0;
    case 4:
      return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
    case 5:
      return ((x * y) % 2) + ((x * y) % 3) === 0;
    case 6:
      return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
    default:
      return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
  }
}

function applyMask(m: Matrix, mask: number) {
  for (let y = 0; y < m.size; y++)
    for (let x = 0; x < m.size; x++)
      if (!m.isReserved(x, y) && masked(mask, x, y)) m.set(x, y, !m.get(x, y));
}

/** The penalty of the standard (runs, 2×2 blocks, finder-like patterns, balance): lower reads better. */
export function qrPenalty(modules: readonly (readonly boolean[])[]): number {
  const size = modules.length;
  const at = (x: number, y: number) => (modules[y] as readonly boolean[])[x] as boolean;
  let penalty = 0;
  const finderLike = [true, false, true, true, true, false, true];
  const lines: boolean[][] = [];
  for (let i = 0; i < size; i++) {
    lines.push(Array.from({ length: size }, (_, k) => at(k, i)));
    lines.push(Array.from({ length: size }, (_, k) => at(i, k)));
  }
  for (const line of lines) {
    let run = 1;
    for (let k = 1; k <= size; k++) {
      if (k < size && line[k] === line[k - 1]) run++;
      else {
        if (run >= 5) penalty += 3 + (run - 5);
        run = 1;
      }
    }
    // 1:1:3:1:1 with four light modules (or the edge) on one side.
    for (let k = 0; k + 7 <= size; k++) {
      if (!finderLike.every((v, d) => line[k + d] === v)) continue;
      const lightBefore = [1, 2, 3, 4].every((d) => k - d < 0 || line[k - d] === false);
      const lightAfter = [0, 1, 2, 3].every((d) => k + 7 + d >= size || line[k + 7 + d] === false);
      if (lightBefore || lightAfter) penalty += 40;
    }
  }
  for (let y = 0; y + 1 < size; y++)
    for (let x = 0; x + 1 < size; x++) {
      const c = at(x, y);
      if (c === at(x + 1, y) && c === at(x, y + 1) && c === at(x + 1, y + 1)) penalty += 3;
    }
  let dark = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (at(x, y)) dark++;
  const total = size * size;
  const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
  return penalty + Math.max(0, k) * 10;
}

/**
 * Encodes text (UTF-8) in byte mode, in the smallest version from `minVersion` that holds it at
 * the level of error correction asked; the mask is the one with the lowest penalty.
 */
export function qrEncode(
  text: string,
  options: { errorCorrection?: QrErrorCorrection; minVersion?: number } = {},
): QrResult {
  const ecc = options.errorCorrection ?? 'M';
  const minVersion = options.minVersion ?? 1;
  if (!Number.isInteger(minVersion) || minVersion < 1 || minVersion > QR_MAX_VERSION)
    return { ok: false, reason: 'qr_version_invalid' };
  const bytes = new TextEncoder().encode(text);
  let version = minVersion;
  while (version <= QR_MAX_VERSION && qrByteCapacity(version, ecc) < bytes.length) version++;
  if (version > QR_MAX_VERSION) return { ok: false, reason: 'qr_too_long' };
  const codewords = interleaved(dataCodewords(bytes, version, ecc), version, ecc);
  let best: { mask: number; modules: boolean[][]; penalty: number } | null = null;
  for (let mask = 0; mask < 8; mask++) {
    const m = new Matrix(version * 4 + 17);
    drawFunctionPatterns(m, version, ecc);
    drawCodewords(m, codewords);
    applyMask(m, mask);
    drawFormat(m, ecc, mask);
    const penalty = qrPenalty(m.modules);
    if (!best || penalty < best.penalty) best = { mask, modules: m.modules, penalty };
  }
  const chosen = best as { mask: number; modules: boolean[][] };
  return {
    ok: true,
    code: {
      version,
      size: version * 4 + 17,
      errorCorrection: ecc,
      mask: chosen.mask,
      modules: chosen.modules,
    },
  };
}

/** The matrix as rows of «1» (dark) and «0» (light): compact for JSON, easy to draw. */
export function qrRows(code: QrCode): string[] {
  return code.modules.map((row) => row.map((dark) => (dark ? '1' : '0')).join(''));
}
