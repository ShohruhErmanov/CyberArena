// LSB yashirish/ajratib olish va oddiy statistik tahlil. Sof funksiyalar.
import { ImageError, type Raster } from './png.js';

export const MAX_MESSAGE_CHARS = 200;
/** O'quv formati: "SL" imzosi + 2 bayt uzunlik + UTF-8 matn. Bitlar R, G, B tartibida, kattasidan boshlab. */
const MAGIC = [0x53, 0x4c];
const HEADER = 4;

export const capacityBytes = (img: Raster) => Math.max(0, Math.floor((img.width * img.height * 3) / 8) - HEADER);

/** Baytlarni ketma-ket kanal LSB'lariga yozadi; `startRow` — boshlang'ich qator. */
export function embedBytes(img: Raster, data: Uint8Array, startRow = 0): Raster {
  const start = startRow * img.width * 3;
  if (start + data.length * 8 > img.rgb.length) throw new ImageError("Xabar bu rasm sig'imidan katta");
  const rgb = Uint8Array.from(img.rgb);
  for (let i = 0; i < data.length * 8; i++) rgb[start + i] = (rgb[start + i] & 0xfe) | ((data[i >> 3] >> (7 - (i & 7))) & 1);
  return { width: img.width, height: img.height, rgb };
}

export function encodeMessage(img: Raster, message: string): Raster {
  const body = Buffer.from(message, 'utf8');
  if (!body.length) throw new ImageError("Xabar bo'sh bo'lmasligi kerak");
  if (body.length > capacityBytes(img)) throw new ImageError("Xabar bu rasm sig'imidan katta");
  return embedBytes(img, Buffer.concat([Buffer.from([...MAGIC, body.length >> 8, body.length & 0xff]), body]));
}

/** Imzo topilmasa `null`. Natija boshqaruv belgilaridan tozalanadi. */
export function extractMessage(img: Raster): string | null {
  const byte = (n: number) => {
    let v = 0;
    for (let i = 0; i < 8; i++) v = (v << 1) | (img.rgb[n * 8 + i] & 1);
    return v;
  };
  if (img.rgb.length < HEADER * 8 || byte(0) !== MAGIC[0] || byte(1) !== MAGIC[1]) return null;
  const len = (byte(2) << 8) | byte(3);
  if (!len || len > capacityBytes(img)) return null;
  const out = Buffer.alloc(len);
  for (let i = 0; i < len; i++) out[i] = byte(HEADER + i);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(out).replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '');
  } catch {
    return null;
  }
}

/** LSB tekisligi: har bir kanalning oxirgi biti 0 → qora, 1 → to'liq rang. */
export function lsbPlane(img: Raster): Raster {
  return { width: img.width, height: img.height, rgb: img.rgb.map((v) => (v & 1 ? 255 : 0)) };
}

export function pixelsAt(img: Raster, row: number, count: number): number[][] {
  const start = Math.min(Math.max(0, row), img.height - 1) * img.width;
  const out: number[][] = [];
  for (let i = start; i < Math.min(start + count, img.width * img.height); i++) out.push([img.rgb[i * 3], img.rgb[i * 3 + 1], img.rgb[i * 3 + 2]]);
  return out;
}

export interface LsbStats {
  onesRatio: number;
  /** Yonma-yon piksellarda LSB o'zgarish ulushi (0 — tekis, ~0.5 — tasodifiy). */
  transitionRate: number;
  /** (2k, 2k+1) juftliklar farqi: 0 ga yaqin — juftliklar tenglashgan. */
  pairImbalance: number;
  uniqueColors: number;
  bands: { fromRow: number; toRow: number; transitionRate: number }[];
}

export function analyzeLsb(img: Raster, bandCount = 12): LsbStats {
  const { width, height, rgb } = img;
  const hist = new Uint32Array(256);
  const colors = new Set<number>();
  let ones = 0;
  for (let i = 0; i < rgb.length; i++) {
    ones += rgb[i] & 1;
    hist[rgb[i]]++;
  }
  for (let i = 0; i < rgb.length; i += 3) colors.add((rgb[i] << 16) | (rgb[i + 1] << 8) | rgb[i + 2]);
  let diff = 0;
  for (let k = 0; k < 256; k += 2) diff += Math.abs(hist[k] - hist[k + 1]);

  const bands: LsbStats['bands'] = [];
  let totalFlips = 0;
  let totalPairs = 0;
  const n = Math.min(bandCount, height);
  for (let b = 0; b < n; b++) {
    const from = Math.floor((b * height) / n);
    const to = Math.floor(((b + 1) * height) / n);
    let flips = 0;
    let pairs = 0;
    for (let y = from; y < to; y++)
      for (let i = y * width * 3; i < ((y + 1) * width - 1) * 3; i++) {
        flips += (rgb[i] ^ rgb[i + 3]) & 1;
        pairs++;
      }
    totalFlips += flips;
    totalPairs += pairs;
    bands.push({ fromRow: from, toRow: to - 1, transitionRate: pairs ? flips / pairs : 0 });
  }
  return { onesRatio: ones / rgb.length, transitionRate: totalPairs ? totalFlips / totalPairs : 0, pairImbalance: diff / rgb.length, uniqueColors: colors.size, bands };
}

export interface RasterDiff {
  changedChannels: number;
  changedPixels: number;
  totalPixels: number;
  maxDelta: number;
  psnr: number | null;
}
export function diffRasters(a: Raster, b: Raster): RasterDiff {
  if (a.width !== b.width || a.height !== b.height) throw new ImageError("Rasm o'lchamlari mos emas");
  let changedChannels = 0;
  let maxDelta = 0;
  let sq = 0;
  const px = new Set<number>();
  for (let i = 0; i < a.rgb.length; i++) {
    const d = Math.abs(a.rgb[i] - b.rgb[i]);
    if (!d) continue;
    changedChannels++;
    maxDelta = Math.max(maxDelta, d);
    sq += d * d;
    px.add(Math.floor(i / 3));
  }
  return { changedChannels, changedPixels: px.size, totalPixels: a.width * a.height, maxDelta, psnr: sq ? Math.round(10 * Math.log10((255 * 255) / (sq / a.rgb.length)) * 10) / 10 : null };
}
