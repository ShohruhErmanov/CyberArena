// Steganografiya labi uchun kichik, qat'iy rasm kodeki (PNG va namunalar uchun BMP).
// Faqat xotirada ishlaydi: fayl tizimi, tashqi dastur yoki tarmoq ishlatilmaydi.
// Yuklangan fayl hech qachon bajarilmaydi — u faqat cheklangan bayt massivi sifatida o'qiladi.
import zlib from 'node:zlib';
import crypto from 'node:crypto';

export const MAX_FILE_BYTES = 512 * 1024;
export const MAX_SIDE = 1024;
export const MAX_PIXELS = 512 * 512;

/** Foydalanuvchiga ko'rsatish xavfsiz bo'lgan rasm xatosi. */
export class ImageError extends Error {}

export interface Raster {
  width: number;
  height: number;
  /** RGB, har bir piksel uchun 3 bayt. */
  rgb: Uint8Array;
}
export interface PngOptions {
  text?: Record<string, string>;
  exif?: Record<string, string>;
  /** zlib darajasi: 0 — siqilmagan (hajm anomaliyasini ko'rsatish uchun). */
  level?: number;
  /** IEND dan keyin qo'shiladigan baytlar (fayl tuzilmasi mashqi uchun). */
  trailing?: Buffer;
}

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(buf: Uint8Array) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

// ---------------------------------------------------------------------------
// EXIF (TIFF, big-endian, faqat ASCII teglar)
// ---------------------------------------------------------------------------
const EXIF_TAGS: Record<string, number> = { ImageDescription: 0x010e, Make: 0x010f, Model: 0x0110, Software: 0x0131, DateTime: 0x0132, Artist: 0x013b, Copyright: 0x8298 };
const EXIF_NAMES = new Map(Object.entries(EXIF_TAGS).map(([k, v]) => [v, k]));

function buildExif(fields: Record<string, string>) {
  const entries = Object.entries(fields)
    .map(([k, v]) => ({ tag: EXIF_TAGS[k], value: Buffer.from(`${v}\0`, 'utf8') }))
    .filter((e) => e.tag !== undefined)
    .sort((a, b) => a.tag - b.tag);
  const ifd = Buffer.alloc(2 + entries.length * 12 + 4);
  ifd.writeUInt16BE(entries.length, 0);
  const values: Buffer[] = [];
  let offset = 8 + ifd.length;
  entries.forEach((e, i) => {
    const p = 2 + i * 12;
    ifd.writeUInt16BE(e.tag, p);
    ifd.writeUInt16BE(2, p + 2); // ASCII
    ifd.writeUInt32BE(e.value.length, p + 4);
    if (e.value.length <= 4) e.value.copy(ifd, p + 8);
    else {
      ifd.writeUInt32BE(offset, p + 8);
      values.push(e.value);
      offset += e.value.length;
    }
  });
  return Buffer.concat([Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8]), ifd, ...values]);
}

const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim().slice(0, 300);

function parseExif(b: Buffer): Record<string, string> {
  const out: Record<string, string> = {};
  if (b.length < 14) return out;
  const order = b.toString('latin1', 0, 2);
  if (order !== 'MM' && order !== 'II') return out;
  const le = order === 'II';
  const u16 = (p: number) => (le ? b.readUInt16LE(p) : b.readUInt16BE(p));
  const u32 = (p: number) => (le ? b.readUInt32LE(p) : b.readUInt32BE(p));
  if (u16(2) !== 42) return out;
  const ifd = u32(4);
  if (ifd + 2 > b.length) return out;
  const n = Math.min(u16(ifd), 64);
  for (let i = 0; i < n; i++) {
    const p = ifd + 2 + i * 12;
    if (p + 12 > b.length) break;
    const name = EXIF_NAMES.get(u16(p));
    const count = u32(p + 4);
    if (!name || u16(p + 2) !== 2 || count > 1024) continue;
    const at = count <= 4 ? p + 8 : u32(p + 8);
    if (at + count > b.length) continue;
    out[name] = clean(b.toString('utf8', at, at + count));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Kodlash
// ---------------------------------------------------------------------------
export function encodePng(img: Raster, opts: PngOptions = {}): Buffer {
  const { width, height, rgb } = img;
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height); // har bir qatorda filtr 0
  for (let y = 0; y < height; y++) raw.set(rgb.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const parts: Uint8Array[] = [SIGNATURE, chunk('IHDR', ihdr)];
  for (const [k, v] of Object.entries(opts.text ?? {})) parts.push(chunk('tEXt', Buffer.concat([Buffer.from(k, 'latin1'), Buffer.from([0]), Buffer.from(v, 'latin1')])));
  if (opts.exif) parts.push(chunk('eXIf', buildExif(opts.exif)));
  parts.push(chunk('IDAT', zlib.deflateSync(raw, { level: opts.level ?? 9 })), chunk('IEND', Buffer.alloc(0)));
  if (opts.trailing) parts.push(opts.trailing);
  return Buffer.concat(parts);
}

export function encodeBmp({ width, height, rgb }: Raster): Buffer {
  const stride = Math.ceil((width * 3) / 4) * 4;
  const out = Buffer.alloc(54 + stride * height);
  out.write('BM', 0, 'latin1');
  out.writeUInt32LE(out.length, 2);
  out.writeUInt32LE(54, 10);
  out.writeUInt32LE(40, 14);
  out.writeInt32LE(width, 18);
  out.writeInt32LE(height, 22);
  out.writeUInt16LE(1, 26);
  out.writeUInt16LE(24, 28);
  out.writeUInt32LE(stride * height, 34);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const s = (y * width + x) * 3;
      const d = 54 + (height - 1 - y) * stride + x * 3;
      out[d] = rgb[s + 2];
      out[d + 1] = rgb[s + 1];
      out[d + 2] = rgb[s];
    }
  return out;
}

// ---------------------------------------------------------------------------
// Dekodlash (faqat 8 bitli RGB/RGBA, interlace'siz PNG)
// ---------------------------------------------------------------------------
export interface PngChunk {
  type: string;
  length: number;
}
export interface PngInfo {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  interlace: number;
  chunks: PngChunk[];
  text: Record<string, string>;
  exif: Record<string, string>;
  trailingBytes: number;
}

function walk(buf: Buffer): { info: PngInfo; idat: Buffer } {
  if (buf.length > MAX_FILE_BYTES) throw new ImageError(`Fayl hajmi ${MAX_FILE_BYTES / 1024} KB dan oshmasligi kerak`);
  if (buf.length < 45 || !buf.subarray(0, 8).equals(SIGNATURE)) throw new ImageError("Bu PNG fayl emas: fayl imzosi mos kelmadi");
  const info: PngInfo = { width: 0, height: 0, bitDepth: 0, colorType: 0, interlace: 0, chunks: [], text: {}, exif: {}, trailingBytes: 0 };
  const idat: Buffer[] = [];
  let p = 8;
  let ended = false;
  while (p < buf.length) {
    if (p + 12 > buf.length || info.chunks.length > 512) throw new ImageError('PNG tuzilmasi buzilgan');
    const length = buf.readUInt32BE(p);
    if (length > buf.length - p - 12) throw new ImageError('PNG tuzilmasi buzilgan');
    const type = buf.toString('latin1', p + 4, p + 8);
    if (!/^[A-Za-z]{4}$/.test(type)) throw new ImageError('PNG tuzilmasi buzilgan');
    const data = buf.subarray(p + 8, p + 8 + length);
    if (crc32(buf.subarray(p + 4, p + 8 + length)) !== buf.readUInt32BE(p + 8 + length)) throw new ImageError("PNG bo'lagining nazorat yig'indisi (CRC) noto'g'ri");
    if ((info.chunks.length === 0) !== (type === 'IHDR')) throw new ImageError('PNG sarlavhasi (IHDR) topilmadi');
    info.chunks.push({ type, length });
    p += length + 12;
    if (type === 'IHDR') {
      if (length !== 13) throw new ImageError("PNG sarlavhasi noto'g'ri");
      info.width = data.readUInt32BE(0);
      info.height = data.readUInt32BE(4);
      info.bitDepth = data[8];
      info.colorType = data[9];
      info.interlace = data[12];
      if (!info.width || !info.height || info.width > MAX_SIDE || info.height > MAX_SIDE || info.width * info.height > MAX_PIXELS)
        throw new ImageError(`Rasm o'lchami juda katta: ko'pi bilan ${MAX_PIXELS.toLocaleString('en-US')} piksel va har tomoni ${MAX_SIDE} px`);
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'tEXt') {
      const z = data.indexOf(0);
      if (z > 0 && z < 80 && Object.keys(info.text).length < 32) info.text[clean(data.toString('latin1', 0, z))] = clean(data.toString('latin1', z + 1));
    } else if (type === 'eXIf') info.exif = parseExif(data);
    else if (type === 'IEND') {
      ended = true;
      break;
    }
  }
  if (!ended || !idat.length) throw new ImageError('PNG fayl tugallanmagan');
  info.trailingBytes = buf.length - p;
  return { info, idat: Buffer.concat(idat) };
}

export const readPngInfo = (buf: Buffer) => walk(buf).info;

export function decodePng(buf: Buffer): Raster {
  const { info, idat } = walk(buf);
  const { width, height } = info;
  if (info.bitDepth !== 8 || (info.colorType !== 2 && info.colorType !== 6) || info.interlace !== 0)
    throw new ImageError("Faqat 8 bitli RGB/RGBA, interlace'siz PNG qo'llab-quvvatlanadi");
  const bpp = info.colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const expected = (stride + 1) * height;
  let raw: Buffer;
  try {
    // maxOutputLength — "zlib bomba"dan himoya: kutilgandan bitta ham ortiq bayt ochilmaydi.
    raw = zlib.inflateSync(idat, { maxOutputLength: expected });
  } catch {
    throw new ImageError("Rasm ma'lumotini ochib bo'lmadi");
  }
  if (raw.length !== expected) throw new ImageError("Rasm ma'lumoti o'lchamga mos emas");
  const px = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    if (filter > 4) throw new ImageError("Noma'lum PNG filtri");
    for (let i = 0; i < stride; i++) {
      const v = raw[y * (stride + 1) + 1 + i];
      const a = i >= bpp ? px[y * stride + i - bpp] : 0;
      const b = y ? px[(y - 1) * stride + i] : 0;
      const c = y && i >= bpp ? px[(y - 1) * stride + i - bpp] : 0;
      let pred = 0;
      if (filter === 1) pred = a;
      else if (filter === 2) pred = b;
      else if (filter === 3) pred = (a + b) >> 1;
      else if (filter === 4) {
        const q = a + b - c;
        const pa = Math.abs(q - a);
        const pb = Math.abs(q - b);
        const pc = Math.abs(q - c);
        pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[y * stride + i] = (v + pred) & 0xff;
    }
  }
  if (bpp === 3) return { width, height, rgb: px };
  const rgb = new Uint8Array(width * height * 3);
  for (let i = 0, j = 0; i < px.length; i += 4) {
    rgb[j++] = px[i];
    rgb[j++] = px[i + 1];
    rgb[j++] = px[i + 2];
  }
  return { width, height, rgb };
}

// ---------------------------------------------------------------------------
// Fayl inspektori: faqat faktlar, hukm chiqarmaydi
// ---------------------------------------------------------------------------
const EXT_MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', bmp: 'image/bmp', gif: 'image/gif', webp: 'image/webp' };
const COLOR_MODE: Record<number, string> = { 0: 'Kulrang', 2: 'RGB', 3: 'Indeksli palitra', 4: 'Kulrang + alfa', 6: 'RGBA' };

export interface FileReport {
  fileName: string;
  extension: string;
  extensionMime: string;
  signature: string;
  format: string;
  mime: string;
  sizeBytes: number;
  width: number;
  height: number;
  colorMode: string;
  bitsPerPixel: number;
  rawBytes: number;
  chunks: PngChunk[];
  text: Record<string, string>;
  exif: Record<string, string>;
  trailingBytes: number;
  sha256: string;
}

export function sniffFormat(buf: Buffer): 'PNG' | 'BMP' | 'JPEG' | 'GIF' | null {
  if (buf.subarray(0, 8).equals(SIGNATURE)) return 'PNG';
  if (buf.length > 54 && buf.toString('latin1', 0, 2) === 'BM') return 'BMP';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'JPEG';
  if (buf.toString('latin1', 0, 4) === 'GIF8') return 'GIF';
  return null;
}

export function inspectFile(fileName: string, buf: Buffer): FileReport {
  const extension = (fileName.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? '').toLowerCase();
  const base = {
    fileName,
    extension,
    extensionMime: EXT_MIME[extension] ?? "noma'lum",
    signature: [...buf.subarray(0, 8)].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' '),
    sizeBytes: buf.length,
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
  };
  const format = sniffFormat(buf);
  if (format === 'PNG') {
    const i = readPngInfo(buf);
    const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[i.colorType] ?? 3;
    const bitsPerPixel = channels * i.bitDepth;
    return { ...base, format, mime: 'image/png', width: i.width, height: i.height, colorMode: COLOR_MODE[i.colorType] ?? "noma'lum", bitsPerPixel, rawBytes: Math.ceil((i.width * i.height * bitsPerPixel) / 8), chunks: i.chunks, text: i.text, exif: i.exif, trailingBytes: i.trailingBytes };
  }
  if (format === 'BMP') {
    const width = buf.readInt32LE(18);
    const height = Math.abs(buf.readInt32LE(22));
    const bitsPerPixel = buf.readUInt16LE(28);
    return { ...base, format, mime: 'image/bmp', width, height, colorMode: 'RGB', bitsPerPixel, rawBytes: Math.ceil((width * height * bitsPerPixel) / 8), chunks: [], text: {}, exif: {}, trailingBytes: Math.max(0, buf.length - buf.readUInt32LE(2)) };
  }
  throw new ImageError("Fayl formati qo'llab-quvvatlanmaydi");
}
