// Sintetik namuna rasmlar: hammasi kodda chiziladi, haqiqiy shaxs yoki kompaniya ma'lumoti yo'q.
// Ayrim namunalar (topshiriq va ish fayllari) har bir talaba uchun HMAC asosida alohida yaratiladi,
// shuning uchun topilgan javobni boshqa talabaga berib bo'lmaydi.
import crypto from 'node:crypto';
import { config } from '../config.js';
import { encodeBmp, encodePng, type PngOptions, type Raster } from './png.js';
import { embedBytes, encodeMessage } from './lsb.js';

export type SampleSet = 'gallery' | 'cover' | 'meta' | 'struct' | 'extract' | 'pair' | 'detect' | 'case';
type Scene = 'sky' | 'mountain' | 'city' | 'logo' | 'chart' | 'network' | 'photo' | 'sea';

interface SampleSpec {
  id: string;
  set: SampleSet;
  name: string;
  caption: string;
  scene: Scene;
  seed: number;
  width?: number;
  height?: number;
  format?: 'png' | 'bmp';
  text?: Record<string, string>;
  exif?: Record<string, string>;
  level?: number;
  trailing?: (userId: string) => Buffer;
  /** Xabar labning o'z formatida yoziladi (ajratgich uni topa oladi). */
  message?: (userId: string) => string;
  /** Noma'lum formatdagi yuk: tasodifiy ko'rinishdagi baytlar. */
  noisePayload?: { bytes: number; startRow: number };
}

// ---------------------------------------------------------------------------
// Har bir talabaga xos qiymatlar
// ---------------------------------------------------------------------------
const mac = (userId: string, purpose: string) => crypto.createHmac('sha256', config.flagSecret).update(`stego:${purpose}:${userId}`).digest();
const digits = (userId: string, purpose: string) => String(1000 + (mac(userId, purpose).readUInt32BE(0) % 9000));
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const extractCode = (userId: string) => `QORA-${digits(userId, 'extract')}`;
export const encodePhrase = (userId: string) => `LSB mashq ${digits(userId, 'encode')}`;
export const caseCode = (userId: string) => `ST-${digits(userId, 'case')}`;
export const caseMessage = (userId: string) =>
  `[UYDIRMA O'QUV MATNI] Loyiha ZAFAR: namuna hujjat nusxasi tayyor. Uchrashuv kodi: ${caseCode(userId)}. Rasmni ko'rgach o'chirib tashlang. Bu matn faqat SecureTech o'quv ishi uchun yozilgan.`;
export const trailingCount = (userId: string) => 40 + (mac(userId, 'trailing')[0] % 60);
export const bitsWord = (userId: string) => {
  const m = mac(userId, 'bits');
  return [m[0], m[1], m[2]].map((b) => LETTERS[b % 26]).join('');
};

// ---------------------------------------------------------------------------
// Sahnalar
// ---------------------------------------------------------------------------
/** Takrorlanuvchan psevdotasodif (mulberry32). Kriptografik emas — faqat rasm chizish uchun. */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function draw(scene: Scene, seed: number, w: number, h: number): Raster {
  const r = prng(seed);
  const ph = [r() * 6, r() * 6, r() * 6];
  const buildings = Array.from({ length: 12 }, () => ({ x: Math.floor(r() * w), bw: 10 + Math.floor(r() * 14), top: 0.35 + r() * 0.4, tone: 18 + Math.floor(r() * 22) }));
  const bars = Array.from({ length: 7 }, () => 0.2 + r() * 0.6);
  const nodes = Array.from({ length: 7 }, () => ({ x: w * (0.1 + r() * 0.8), y: h * (0.12 + r() * 0.76) }));
  const at = (x: number, y: number): RGB => {
    const u = x / w;
    const v = y / h;
    switch (scene) {
      case 'mountain': {
        const ridge1 = 0.5 + 0.12 * Math.sin(u * 7 + ph[0]) + 0.05 * Math.sin(u * 19 + ph[1]);
        const ridge2 = 0.7 + 0.08 * Math.sin(u * 5 + ph[2]);
        if (v > ridge2) return mix([34, 78, 66], [20, 48, 44], (v - ridge2) / 0.3);
        if (v > ridge1) return mix([88, 102, 140], [52, 70, 104], (v - ridge1) / 0.4);
        return mix([126, 176, 224], [238, 214, 190], v / 0.6);
      }
      case 'city': {
        const b = buildings.find((k) => x >= k.x && x < k.x + k.bw && v > k.top);
        if (b) {
          const win = (x - b.x) % 5 > 2 && y % 7 > 3 && ((x * 7 + y * 13 + seed) >> 2) % 3 !== 0;
          return win ? [246, 208, 120] : [b.tone, b.tone + 6, b.tone + 22];
        }
        return mix([22, 18, 62], [120, 64, 118], v);
      }
      case 'logo': {
        const d = Math.hypot(x - w / 2, y - h / 2) / (h / 2);
        if (d < 0.3) return [240, 244, 250];
        if (d < 0.52) return [74, 92, 220];
        if (d < 0.72) return [36, 190, 160];
        return [18, 22, 44];
      }
      case 'chart': {
        const i = Math.floor(u * 7);
        const inBar = (u * 7) % 1 > 0.22 && v < 0.9 && v > 0.9 - bars[Math.min(i, 6)];
        if (inBar) return i % 2 ? [60, 180, 160] : [100, 110, 230];
        if (Math.abs(v - 0.9) < 0.012) return [150, 156, 170];
        return [244, 246, 250];
      }
      case 'network': {
        for (const n of nodes) if (Math.hypot(x - n.x, y - n.y) < 6) return [80, 220, 190];
        for (let i = 1; i < nodes.length; i++) {
          const a = nodes[i - 1];
          const b = nodes[i];
          const t = Math.min(1, Math.max(0, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2)));
          if (Math.hypot(x - a.x - t * (b.x - a.x), y - a.y - t * (b.y - a.y)) < 1) return [90, 108, 170];
        }
        return mix([14, 18, 40], [26, 34, 66], v);
      }
      case 'sea':
        if (v > 0.55) return mix([30, 110, 150], [12, 50, 92], (v - 0.55) / 0.45);
        if (Math.hypot(x - w * 0.7, y - h * 0.32) < h * 0.11) return [255, 232, 170];
        return mix([94, 142, 206], [250, 190, 150], v / 0.55);
      default: {
        if (Math.hypot(x - w * 0.3, y - h * 0.35) < h * 0.12) return [255, 240, 196];
        const hill = 0.74 + 0.07 * Math.sin(u * 6 + ph[0]);
        if (v > hill) return mix([66, 126, 84], [36, 84, 60], (v - hill) / 0.3);
        return mix([70, 120, 200], [206, 222, 240], v / 0.8);
      }
    }
  };
  const rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = at(x, y);
      for (let k = 0; k < 3; k++) {
        // "photo" — kamera shovqini: toza rasmning ham LSB tekisligi tasodifiy ko'rinadi.
        const noise = scene === 'photo' ? (r() + r() + r() - 1.5) * 9 : 0;
        rgb[(y * w + x) * 3 + k] = Math.min(255, Math.max(0, Math.floor(c[k] + noise)));
      }
    }
  return { width: w, height: h, rgb };
}

function noiseBytes(seed: number, n: number) {
  const r = prng(seed ^ 0x5eed);
  return Uint8Array.from({ length: n }, () => Math.floor(r() * 256));
}

// ---------------------------------------------------------------------------
// Katalog
// ---------------------------------------------------------------------------
const cam = (date: string): Record<string, string> => ({ Make: 'DemoCam', Model: 'DC-100', Software: 'DemoCam 1.0', DateTime: date });

const SPECS: SampleSpec[] = [
  // Kolleksiya — 2-modul
  { id: 'g-mountain', set: 'gallery', name: 'tog-manzara.png', caption: "Tog' manzarasi", scene: 'mountain', seed: 11, exif: cam('2026:03:14 10:12:05') },
  { id: 'g-office', set: 'gallery', name: 'tarmoq-chizma.png', caption: 'Tarmoq sxemasi', scene: 'network', seed: 12, text: { Title: 'Tarmoq sxemasi', Software: 'ChizmaPro 4.2' } },
  { id: 'g-city', set: 'gallery', name: 'tungi-shahar.png', caption: 'Tungi shahar', scene: 'city', seed: 13, exif: cam('2039:01:01 00:00:00') },
  { id: 'g-report', set: 'gallery', name: 'hisobot-rasmi.jpg', caption: 'Hisobot diagrammasi', scene: 'chart', seed: 14, text: { Software: 'ChizmaPro 4.2' } },
  { id: 'g-bmp', set: 'gallery', name: 'dengiz.bmp', caption: 'Dengiz (BMP)', scene: 'sea', seed: 15, format: 'bmp' },
  { id: 'g-sea', set: 'gallery', name: 'dengiz.png', caption: 'Dengiz (PNG)', scene: 'sea', seed: 15, exif: cam('2026:06:02 18:40:11') },

  // Simulyator uchun toza rasmlar — 3–4-modullar va namoyish
  { id: 'cover-sky', set: 'cover', name: 'osmon.png', caption: 'Osmon', scene: 'sky', seed: 21 },
  { id: 'cover-mountain', set: 'cover', name: 'tog.png', caption: "Tog'lar", scene: 'mountain', seed: 22 },
  { id: 'cover-logo', set: 'cover', name: 'logo.png', caption: 'Logotip', scene: 'logo', seed: 23 },
  { id: 'cover-photo', set: 'cover', name: 'shovqinli-surat.png', caption: 'Shovqinli surat', scene: 'photo', seed: 24 },

  // 2-topshiriq: metadata
  { id: 'm-1', set: 'meta', name: 'sayohat-01.png', caption: 'Sayohat 01', scene: 'mountain', seed: 31, exif: cam('2026:05:02 09:15:41') },
  { id: 'm-2', set: 'meta', name: 'sayohat-02.png', caption: 'Sayohat 02', scene: 'sky', seed: 32, exif: cam('2026:05:02 09:21:07') },
  { id: 'm-3', set: 'meta', name: 'sayohat-03.png', caption: 'Sayohat 03', scene: 'sea', seed: 33, exif: { ...cam('2026:05:02 23:58:30'), Software: 'StegoDemo 0.3' }, text: { Comment: 'mode=lsb;channels=rgb;order=msb' } },
  { id: 'm-4', set: 'meta', name: 'sayohat-04.png', caption: 'Sayohat 04', scene: 'city', seed: 34, exif: cam('2026:05:02 21:03:55'), text: { Comment: 'Tungi ko\'rinish' } },

  // 3-topshiriq: fayl tuzilmasi
  { id: 's-1', set: 'struct', name: 'ilova-1.png', caption: 'Ilova 1', scene: 'logo', seed: 41 },
  { id: 's-2', set: 'struct', name: 'ilova-2.jpg', caption: 'Ilova 2', scene: 'network', seed: 42, trailing: (u) => Buffer.from("UYDIRMA QO'SHIMCHA MA'LUMOT. ".repeat(8).slice(0, trailingCount(u)), 'latin1') },
  { id: 's-3', set: 'struct', name: 'ilova-3.png', caption: 'Ilova 3', scene: 'chart', seed: 43, level: 0 },
  { id: 's-4', set: 'struct', name: 'ilova-4.bmp', caption: 'Ilova 4', scene: 'sky', seed: 44, format: 'bmp' },

  // 5-topshiriq: talabaga xos yashirin kod
  { id: 'x-hidden', set: 'extract', name: 'xat-ilovasi.png', caption: 'Xat ilovasi', scene: 'sea', seed: 51, message: (u) => `O'quv xabari. Topilgan kod: ${extractCode(u)}` },

  // 5-modul: bir xil manzara, biri toza, biri yuklangan
  { id: 'p-a', set: 'pair', name: 'juftlik-A.png', caption: 'Juftlik A', scene: 'sky', seed: 61 },
  { id: 'p-b', set: 'pair', name: 'juftlik-B.png', caption: 'Juftlik B', scene: 'sky', seed: 61, noisePayload: { bytes: 1800, startRow: 0 } },
  { id: 'p-c', set: 'pair', name: 'juftlik-C.png', caption: 'Kamera surati', scene: 'photo', seed: 62, exif: cam('2026:04:11 12:30:00') },

  // 6-topshiriq: shubhali rasmlarni topish
  { id: 'd-1', set: 'detect', name: 'namuna-1.png', caption: 'Namuna 1', scene: 'mountain', seed: 71, exif: cam('2026:07:01 08:00:12') },
  { id: 'd-2', set: 'detect', name: 'namuna-2.png', caption: 'Namuna 2', scene: 'sea', seed: 72, exif: cam('2026:07:01 08:04:50'), noisePayload: { bytes: 2100, startRow: 0 } },
  { id: 'd-3', set: 'detect', name: 'namuna-3.png', caption: 'Namuna 3', scene: 'photo', seed: 73, exif: cam('2026:07:01 08:09:31') },
  { id: 'd-4', set: 'detect', name: 'namuna-4.png', caption: 'Namuna 4', scene: 'logo', seed: 74, text: { Software: 'ChizmaPro 4.2' }, level: 0 },
  { id: 'd-5', set: 'detect', name: 'namuna-5.png', caption: 'Namuna 5', scene: 'sky', seed: 75, exif: cam('2026:07:01 08:15:02'), noisePayload: { bytes: 1800, startRow: 50 } },
  { id: 'd-6', set: 'detect', name: 'namuna-6.png', caption: 'Namuna 6', scene: 'chart', seed: 76, text: { Software: 'ChizmaPro 4.2' } },

  // SecureTech ishi: 6-modul, 7- va 8-topshiriqlar
  { id: 'c-1', set: 'case', name: 'ofis-tabriknoma.png', caption: 'Tabriknoma', scene: 'logo', seed: 81, width: 96, height: 72, text: { Software: 'ChizmaPro 4.2', Title: 'Bayram tabriknomasi' } },
  { id: 'c-2', set: 'case', name: 'mahsulot-banner.png', caption: 'Mahsulot banneri', scene: 'sky', seed: 82, width: 96, height: 72, exif: { Software: 'PixHide Demo 2.1', DateTime: '2026:02:17 23:47:10', Artist: 'xodim-07' }, text: { Title: 'Mahsulot banneri' }, message: caseMessage },
  { id: 'c-3', set: 'case', name: 'jamoa-tadbiri.png', caption: 'Jamoa tadbiri', scene: 'photo', seed: 83, width: 96, height: 72, exif: cam('2026:02:14 16:20:44') },
  { id: 'c-4', set: 'case', name: 'hisobot-grafigi.png', caption: 'Hisobot grafigi', scene: 'chart', seed: 84, width: 96, height: 72, text: { Software: 'ChizmaPro 4.2', Title: 'Choraklik grafik' }, level: 0 },
];
const BY_ID = new Map(SPECS.map((s) => [s.id, s]));
export const SAMPLE_IDS = SPECS.map((s) => s.id);
export const sampleNames = (set: SampleSet) => SPECS.filter((s) => s.set === set).map((s) => s.name);
export const sampleIdsOf = (set: SampleSet) => SPECS.filter((s) => s.set === set).map((s) => s.id);

export interface BuiltSample {
  id: string;
  set: SampleSet;
  name: string;
  caption: string;
  mime: string;
  file: Buffer;
  raster: Raster;
}

const cache = new Map<string, BuiltSample>();
const CACHE_MAX = 200;

export function buildSample(id: string, userId: string): BuiltSample | null {
  const s = BY_ID.get(id);
  if (!s) return null;
  const key = s.message || s.trailing ? `${id}:${userId}` : id;
  const hit = cache.get(key);
  if (hit) return hit;
  let raster = draw(s.scene, s.seed, s.width ?? 160, s.height ?? 120);
  if (s.message) raster = encodeMessage(raster, s.message(userId));
  if (s.noisePayload) raster = embedBytes(raster, noiseBytes(s.seed, s.noisePayload.bytes), s.noisePayload.startRow);
  const opts: PngOptions = { text: s.text, exif: s.exif, level: s.level, trailing: s.trailing?.(userId) };
  const file = s.format === 'bmp' ? encodeBmp(raster) : encodePng(raster, opts);
  const built: BuiltSample = { id, set: s.set, name: s.name, caption: s.caption, mime: s.format === 'bmp' ? 'image/bmp' : 'image/png', file, raster };
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, built);
  return built;
}

export const dataUrl = (mime: string, buf: Buffer) => `data:${mime};base64,${buf.toString('base64')}`;

/** 4-topshiriq: talabaga xos uch harf LSB'larga yozilgan 8 ta piksel. */
export function bitsPixels(userId: string): number[][] {
  const base = draw('mountain', 91, 8, 1).rgb;
  const jitter = mac(userId, 'bits-base');
  const start = Uint8Array.from(base, (v, i) => Math.min(250, Math.max(4, v + (jitter[i % 32] % 24) - 12)));
  const out = embedBytes({ width: 8, height: 1, rgb: start }, Buffer.from(bitsWord(userId), 'latin1'));
  return Array.from({ length: 8 }, (_, i) => [...out.rgb.subarray(i * 3, i * 3 + 3)]);
}
