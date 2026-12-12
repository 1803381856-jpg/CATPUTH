import { deflateSync, inflateSync } from 'node:zlib';

// Precompute CRC32 lookup table for PNG chunk integrity
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBytes, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Decode an 8-bit RGBA PNG Buffer into { width, height, rgba }.
 */
export function decodePngRGBA(pngBuffer) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (pngBuffer.length < 33 || !pngBuffer.subarray(0, 8).equals(sig)) {
    throw new Error('Invalid PNG signature');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  const idatChunks = [];

  while (offset + 8 <= pngBuffer.length) {
    const length = pngBuffer.readUInt32BE(offset);
    const type = pngBuffer.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > pngBuffer.length) {
      throw new Error(`Truncated PNG chunk: ${type}`);
    }
    const data = pngBuffer.subarray(dataStart, dataEnd);

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const bitDepth = data[8];
      const colorType = data[9];
      if (bitDepth !== 8 || colorType !== 6) {
        throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
      }
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  if (!width || !height || idatChunks.length === 0) {
    throw new Error('Incomplete PNG image data');
  }

  const raw = inflateSync(Buffer.concat(idatChunks));
  const bpp = 4;
  const stride = width * bpp;
  const rgba = new Uint8ClampedArray(width * height * bpp);

  for (let y = 0; y < height; y++) {
    const rowIn = y * (stride + 1);
    const filter = raw[rowIn];
    const rowOut = y * stride;
    const prevOut = (y - 1) * stride;

    for (let x = 0; x < stride; x++) {
      const rawByte = raw[rowIn + 1 + x];
      const a = x >= bpp ? rgba[rowOut + x - bpp] : 0;
      const b = y > 0 ? rgba[prevOut + x] : 0;
      const c = (x >= bpp && y > 0) ? rgba[prevOut + x - bpp] : 0;

      let val;
      if (filter === 0) val = rawByte;
      else if (filter === 1) val = rawByte + a;
      else if (filter === 2) val = rawByte + b;
      else if (filter === 3) val = rawByte + ((a + b) >> 1);
      else if (filter === 4) val = rawByte + paethPredictor(a, b, c);
      else throw new Error(`Unsupported PNG filter type: ${filter}`);

      rgba[rowOut + x] = val & 0xff;
    }
  }

  return { width, height, rgba };
}

/**
 * Encode an RGBA Uint8ClampedArray/Buffer (width * height * 4) into a valid PNG Buffer.
 */
export function encodePngRGBA(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // filter type 0 (None)
    const srcStart = y * stride;
    raw.set(rgba.subarray(srcStart, srcStart + stride), rowStart + 1);
  }

  const compressed = deflateSync(raw, { level: 6 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Seeded PRNG (Mulberry32) from arbitrary string seed.
 */
export function createPrng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampByte(n) {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

function blendPixel(buf, width, height, x, y, r, g, b, a) {
  if (x < 0 || x >= width || y < 0 || y >= height || a <= 0) return;
  const idx = (y * width + x) * 4;
  const srcA = a / 255;
  const dstA = buf[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  buf[idx] = clampByte((r * srcA + buf[idx] * dstA * (1 - srcA)) / outA);
  buf[idx + 1] = clampByte((g * srcA + buf[idx + 1] * dstA * (1 - srcA)) / outA);
  buf[idx + 2] = clampByte((b * srcA + buf[idx + 2] * dstA * (1 - srcA)) / outA);
  buf[idx + 3] = clampByte(outA * 255);
}

/**
 * Render an authentic vanilla Minecraft RGBA texture (typically 128x128)
 * into a 136x136 perturbed CAPTCHA PNG Buffer.
 * Applies per-challenge deterministic perturbations (micro-offset, drop shadow,
 * block-level RGB jitter, background speckles, and faint anti-OCR interference lines)
 * while keeping original vanilla textures crystal clear for human users.
 */
export function renderTexturePng(texture, seed, options = {}) {
  const {
    difficulty = 'normal',
    isTarget = false,
    perturb = true,
  } = options;

  const srcW = texture.width;
  const srcH = texture.height;
  const src = texture.rgba;

  const padding = 4;
  const outW = srcW + padding * 2; // 136
  const outH = srcH + padding * 2; // 136
  const out = new Uint8ClampedArray(outW * outH * 4);

  if (!perturb) {
    for (let y = 0; y < srcH; y++) {
      for (let x = 0; x < srcW; x++) {
        const sIdx = (y * srcW + x) * 4;
        const a = src[sIdx + 3];
        if (a === 0) continue;
        const dIdx = ((y + padding) * outW + (x + padding)) * 4;
        out[dIdx] = src[sIdx];
        out[dIdx + 1] = src[sIdx + 1];
        out[dIdx + 2] = src[sIdx + 2];
        out[dIdx + 3] = a;
      }
    }
    return encodePngRGBA(outW, outH, out);
  }

  const rng = createPrng(seed);
  const shiftX = Math.round((rng() - 0.5) * 4); // -2..+2
  const shiftY = Math.round((rng() - 0.5) * 4);
  const baseX = padding + shiftX;
  const baseY = padding + shiftY;

  const jitterStrength = difficulty === 'hard' ? 11 : difficulty === 'easy' ? 5 : 8;
  const tintR = Math.round((rng() - 0.5) * 8);
  const tintG = Math.round((rng() - 0.5) * 8);
  const tintB = Math.round((rng() - 0.5) * 8);

  // Precompute 8x8 tile jitter grid so pixel-art blocks shift slightly as coherent patches
  const gridCols = Math.ceil(srcW / 8);
  const gridRows = Math.ceil(srcH / 8);
  const tileDeltas = new Int8Array(gridCols * gridRows);
  for (let i = 0; i < tileDeltas.length; i++) {
    tileDeltas[i] = Math.round((rng() - 0.5) * jitterStrength);
  }

  // 1. Subtle background anti-OCR micro-dust
  const dustCount = difficulty === 'hard' ? 75 : 40;
  for (let i = 0; i < dustCount; i++) {
    const dx = Math.floor(rng() * outW);
    const dy = Math.floor(rng() * outH);
    const v = rng() > 0.5 ? 235 : 28;
    const alpha = Math.floor(14 + rng() * 18);
    blendPixel(out, outW, outH, dx, dy, v, v, v, alpha);
  }

  // 2. Subtle drop shadow (+3px, +3px)
  for (let sy = 0; sy < srcH; sy++) {
    for (let sx = 0; sx < srcW; sx++) {
      const sIdx = (sy * srcW + sx) * 4;
      const sa = src[sIdx + 3];
      if (sa < 96) continue;
      blendPixel(out, outW, outH, baseX + sx + 3, baseY + sy + 3, 18, 16, 22, 48);
    }
  }

  // 3. Copy foreground vanilla pixels with coherent tile + micro RGB jitter
  for (let sy = 0; sy < srcH; sy++) {
    const ty = sy >> 3;
    for (let sx = 0; sx < srcW; sx++) {
      const sIdx = (sy * srcW + sx) * 4;
      const sa = src[sIdx + 3];
      if (sa === 0) continue;

      const tileDelta = tileDeltas[ty * gridCols + (sx >> 3)];
      const micro = Math.round((rng() - 0.5) * 4);
      const r = clampByte(src[sIdx] + tintR + tileDelta + micro);
      const g = clampByte(src[sIdx + 1] + tintG + tileDelta + micro);
      const b = clampByte(src[sIdx + 2] + tintB + tileDelta + micro);
      blendPixel(out, outW, outH, baseX + sx, baseY + sy, r, g, b, sa);
    }
  }

  // 4. Faint anti-OCR diagonal interference lines
  const lineCount = isTarget
    ? (difficulty === 'hard' ? 3 : 2)
    : (difficulty === 'hard' ? 2 : 1);

  for (let l = 0; l < lineCount; l++) {
    const x1 = Math.floor(rng() * 24);
    const y1 = Math.floor(rng() * outH);
    const x2 = outW - 1 - Math.floor(rng() * 24);
    const y2 = Math.floor(rng() * outH);
    const isLight = rng() > 0.5;
    const lr = isLight ? 245 : 22;
    const lg = isLight ? 248 : 22;
    const lb = isLight ? 255 : 30;
    const la = difficulty === 'hard' ? 32 : 22;

    for (let s = 0; s <= outW; s++) {
      const t = s / outW;
      const lx = Math.round(x1 + (x2 - x1) * t);
      const ly = Math.round(y1 + (y2 - y1) * t);
      blendPixel(out, outW, outH, lx, ly, lr, lg, lb, la);
      blendPixel(out, outW, outH, lx, ly + 1, lr, lg, lb, la >> 1);
    }
  }

  return encodePngRGBA(outW, outH, out);
}
