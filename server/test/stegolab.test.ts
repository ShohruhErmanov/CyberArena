import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import zlib from 'node:zlib';
import { startServers, login } from './helpers.js';
import { prisma } from '../src/lib/prisma.js';
import { CHALLENGES, EXERCISES, MODULES, REPORT_SLUG, TASKS, type Activity } from '../src/stego/content.js';
import { crc32, decodePng, encodeBmp, encodePng, ImageError, inspectFile, MAX_FILE_BYTES, type Raster } from '../src/stego/png.js';
import { analyzeLsb, capacityBytes, diffRasters, encodeMessage, extractMessage } from '../src/stego/lsb.js';
import { bitsWord, buildSample, caseCode, caseMessage, encodePhrase, extractCode, SAMPLE_IDS, trailingCount } from '../src/stego/samples.js';

// ---------------------------------------------------------------------------
// Sof birlik testlari: kodek va LSB
// ---------------------------------------------------------------------------
const flat = (w: number, h: number, v = 180): Raster => ({ width: w, height: h, rgb: new Uint8Array(w * h * 3).fill(v) });
const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
const rawPng = (w: number, h: number, colorType: number, idat: Buffer, interlace = 0) => {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, colorType, 0, 0, interlace], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
};

describe('stego codec and LSB engine', () => {
  it('round-trips pixels through PNG for every sample', () => {
    for (const id of SAMPLE_IDS) {
      const s = buildSample(id, 'user-x')!;
      if (s.mime === 'image/png') expect(Buffer.compare(decodePng(s.file).rgb as Uint8Array, s.raster.rgb)).toBe(0);
    }
  });

  it('decodes all five PNG row filters and RGBA input', () => {
    // 2x5 RGBA, har bir qator boshqa filtr bilan; barcha piksellar (10,20,30,255).
    const px = [10, 20, 30, 255];
    const rows: number[][] = [
      [0, ...px, ...px],
      [1, ...px, 0, 0, 0, 0],
      [2, 0, 0, 0, 0, 0, 0, 0, 0],
      [3, ...px.map((v) => v - (v >> 1)), 0, 0, 0, 0],
      [4, 0, 0, 0, 0, 0, 0, 0, 0],
    ];
    const out = decodePng(rawPng(2, 5, 6, zlib.deflateSync(Buffer.from(rows.flat()))));
    expect([...out.rgb]).toEqual(Array.from({ length: 10 }, () => [10, 20, 30]).flat());
  });

  it('hides and recovers text, changing only least significant bits', () => {
    const cover = buildSample('cover-sky', 'u')!.raster;
    for (const msg of ['Salom', "O'zbekcha matn вЂ” Р¶ рџ™‚", 'x'.repeat(200)]) {
      const stego = encodeMessage(cover, msg);
      expect(extractMessage(decodePng(encodePng(stego)))).toBe(msg);
      const d = diffRasters(cover, stego);
      expect(d.maxDelta).toBe(1);
      expect(d.changedChannels).toBeLessThanOrEqual((Buffer.byteLength(msg) + 4) * 8);
    }
    expect(extractMessage(cover)).toBeNull();
  });

  it('matches the documented example 10110100 -> 10110101', () => {
    const out = encodeMessage(flat(20, 20, 0b10110100), 'A').rgb;
    // В«SВ» imzosi = 01010011: ikkinchi bit 1
    expect(out[0]).toBe(0b10110100);
    expect(out[1]).toBe(0b10110101);
  });

  it('refuses messages above capacity', () => {
    const tiny = flat(8, 8);
    expect(capacityBytes(tiny)).toBe(20);
    expect(() => encodeMessage(tiny, 'x'.repeat(21))).toThrow(ImageError);
  });

  it('rejects malformed, oversized and bomb-like images', () => {
    const good = encodePng(flat(16, 16));
    expect(() => decodePng(Buffer.from('<svg onload=1></svg>'.repeat(5)))).toThrow(/PNG fayl emas/);
    expect(() => decodePng(encodeBmp(flat(16, 16)))).toThrow(ImageError);
    const broken = Buffer.from(good);
    broken[20] ^= 0xff;
    expect(() => decodePng(broken)).toThrow(/CRC/);
    expect(() => decodePng(good.subarray(0, good.length - 14))).toThrow(ImageError);
    expect(() => decodePng(Buffer.concat([good, Buffer.alloc(MAX_FILE_BYTES)]))).toThrow(/hajmi/);
    expect(() => decodePng(rawPng(50_000, 50_000, 2, zlib.deflateSync(Buffer.alloc(10))))).toThrow(/juda katta/);
    expect(() => decodePng(rawPng(4, 4, 2, zlib.deflateSync(Buffer.alloc(20_000_000))))).toThrow(ImageError);
    expect(() => decodePng(rawPng(4, 4, 3, zlib.deflateSync(Buffer.alloc(20))))).toThrow(/qo'llab-quvvatlanadi/);
    expect(() => decodePng(rawPng(4, 4, 2, zlib.deflateSync(Buffer.alloc(52)), 1))).toThrow(/qo'llab-quvvatlanadi/);
  });

  it('reports accurate metadata and file structure', () => {
    const png = encodePng(flat(30, 10), { text: { Comment: 'izoh' }, exif: { Make: 'DemoCam', DateTime: '2026:01:02 03:04:05' }, trailing: Buffer.alloc(7) });
    const r = inspectFile('rasm.jpg', png);
    expect(r).toMatchObject({ format: 'PNG', mime: 'image/png', extensionMime: 'image/jpeg', width: 30, height: 10, colorMode: 'RGB', bitsPerPixel: 24, rawBytes: 900, trailingBytes: 7, sizeBytes: png.length });
    expect(r.text).toEqual({ Comment: 'izoh' });
    expect(r.exif).toEqual({ Make: 'DemoCam', DateTime: '2026:01:02 03:04:05' });
    const bmp = inspectFile('a.bmp', encodeBmp(flat(30, 10)));
    expect(bmp).toMatchObject({ format: 'BMP', mime: 'image/bmp', width: 30, height: 10, bitsPerPixel: 24, trailingBytes: 0 });
  });

  it('statistics separate the stego samples from clean and noisy ones', () => {
    const bands = (id: string) => analyzeLsb(buildSample(id, 'u')!.raster).bands.map((b) => b.transitionRate);
    const jump = (id: string) => bands(id).some((v, i, a) => i > 0 && Math.abs(v - a[i - 1]) > 0.2);
    expect(['d-1', 'd-2', 'd-3', 'd-4', 'd-5', 'd-6'].filter(jump)).toEqual(['d-2', 'd-5']);
    expect(Math.min(...bands('d-3'))).toBeGreaterThan(0.45);
    expect(['c-1', 'c-2', 'c-3', 'c-4'].filter(jump)).toEqual(['c-2']);
  });
});

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------
let s: Awaited<ReturnType<typeof startServers>>;
let st1: string, st2: string, mentor: string, admin: string;
let id1: string, id2: string;
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const get = (p: string, t: string) => request(s.server).get(`/api/stego-lab${p}`).set(auth(t));
const post = (p: string, t: string, body: object = {}) => request(s.server).post(`/api/stego-lab${p}`).set(auth(t)).send(body);

async function register(username: string) {
  const r = await request(s.server).post('/api/auth/register').send({ email: `${username}@test.io`, username, password: 'StegoStudent123' });
  const u = await prisma.user.findUniqueOrThrow({ where: { username } });
  return [r.body.token as string, u.id] as const;
}
const xpOf = async (userId: string) => (await prisma.studentProfile.findUniqueOrThrow({ where: { userId } })).xp;
const hasBadge = async (userId: string) => !!(await prisma.userAchievement.findFirst({ where: { userId, achievement: { key: 'STEGO_DETECTIVE' } } }));

beforeAll(async () => {
  s = await startServers();
  [st1, id1] = await register('stego_one');
  [st2, id2] = await register('stego_two');
  mentor = await login(s.server, 'mentor', 'Mentor123!');
  admin = await login(s.server, 'admin', 'Admin123!');
});
afterAll(async () => {
  await s.close();
  await prisma.$disconnect();
});

async function stegoImage(token: string, message: string) {
  const r = await post('/simulator/encode', token, { sampleId: 'cover-sky', message });
  expect(r.status).toBe(200);
  return r.body.image as string;
}

/** Matnli va rasmli javoblar talaba kabi vositalardan olinadi. */
async function solution(a: Activity, token: string, userId: string) {
  const text: Record<string, string> = {
    'flip.bin': '10110101', 'flip.dec': '181', 'letter.bits': '01001011', 'letter.ch': 'k', 'capacity.n': '7 200', 'compare.max': '1',
    'stego-metadata.soft': 'stegodemo 0.3', 'stego-investigation.soft': 'PixHide Demo 2.1',
  };
  const out: Record<string, unknown> = {};
  for (const f of a.fields) {
    const want = a.expect[f.id];
    if (typeof want !== 'function') out[f.id] = want;
    else if (f.kind === 'image') out[f.id] = await stegoImage(token, a.key === 'roundtrip' ? 'Salom lab' : (await get(`/challenges/${a.key}`, token)).body.phrase);
    else if (`${a.key}.${f.id}` === 'custody.hash') out[f.id] = (await get('/samples/c-1/inspect', token)).body.sha256.slice(0, 8);
    else if (f.id === 'tail') out[f.id] = String((await get('/samples/s-2/inspect', token)).body.trailingBytes);
    else if (a.key === 'stego-lsb-bits') {
      const bits = ((await get(`/challenges/${a.key}`, token)).body.pixels as number[][]).flat().map((v) => v & 1).join('');
      out[f.id] = f.id === 'first' ? bits.slice(0, 8) : bits.match(/.{8}/g)!.map((b) => String.fromCharCode(parseInt(b, 2))).join('');
    } else if (f.id === 'code') {
      const m = (await post('/simulator/extract', token, { sampleId: a.key === 'stego-encode-extract' ? 'x-hidden' : 'c-2' })).body.message as string;
      out[f.id] = m.match(/(QORA|ST)-\d{4}/)![0];
    } else out[f.id] = text[`${a.key}.${f.id}`];
  }
  expect(Object.values(out).every((v) => v !== undefined), `${a.key} uchun javob yo'q (${userId})`).toBe(true);
  return out;
}
async function submitFlag(token: string, slug: string, flag: string) {
  const c = await prisma.labChallenge.findUniqueOrThrow({ where: { slug } });
  return request(s.server).post(`/api/challenges/${c.id}/submit`).set(auth(token)).send({ flag });
}
const goodReport = (userId: string) => ({
  file: 1,
  observations: "Metadata: Software maydoni PixHide Demo 2.1, vaqt 23:47. LSB tekisligining yuqori qatorlarida shovqin bor. jamoa-tadbiri rasmi kamera shovqini tufayli toza deb topildi.",
  evidence: [0, 2, 3, 5],
  message: caseMessage(userId),
  verdict: 1,
  conclusion: "Faylda yashirin xabar borligi uchta mustaqil belgi bilan tasdiqlandi, ishonch darajasi yuqori, shaxs esa aniqlanmagan.",
  measures: [0, 2, 3],
  recommendations: 'Shlyuzda rasmlarni qayta kodlash, metadatani tozalash va ruxsat etilgan dasturlar siyosatini joriy qilish kerak.',
});

describe('Steganography Lab API', () => {
  it('requires authentication on every endpoint group', async () => {
    for (const p of ['/overview', '/modules/intro', '/modules/intro/tasks', '/samples?set=case', '/samples/c-2/inspect', '/challenges/stego-detect', '/report', '/instructor/overview'])
      expect((await request(s.server).get(`/api/stego-lab${p}`)).status, p).toBe(401);
    expect((await request(s.server).post('/api/stego-lab/simulator/encode').send({ sampleId: 'cover-sky', message: 'x' })).status).toBe(401);
  });

  it('is listed as a lab and exposes 6 modules and 8 challenges with the required XP', async () => {
    const labs = await request(s.server).get('/api/labs').set(auth(st1));
    expect(labs.body.some((l: { slug: string }) => l.slug === 'stegolab')).toBe(true);
    expect((await request(s.server).post('/api/labs/stegolab/sessions').set(auth(st1))).status).toBe(400);
    const r = await get('/overview', st1);
    expect(r.body.modules).toHaveLength(6);
    expect(r.body.exercises).toHaveLength(8);
    const by = (d: string) => r.body.exercises.filter((e: { difficulty: string }) => e.difficulty === d).map((e: { xpReward: number }) => e.xpReward);
    expect(by('EASY')).toEqual([50, 50, 50]);
    expect(by('MEDIUM')).toEqual([100, 100, 100]);
    expect(by('HARD')).toEqual([150, 150]);
    expect(r.body.rewards).toEqual({ bonusXp: 200, bonusAwarded: false, badgeKey: 'STEGO_DETECTIVE', badgeEarned: false });
    for (const m of MODULES) expect((await get(`/modules/${m.key}`, st1)).status).toBe(200);
  });

  it('never leaks answers, reports, hints or other labs XP defaults', async () => {
    for (const m of MODULES) {
      const t = await get(`/modules/${m.key}/tasks`, st1);
      expect(t.body.tasks).toHaveLength(TASKS[m.key].length);
      for (const x of t.body.tasks) {
        expect(x).not.toHaveProperty('expect');
        expect(x.report).toBeNull();
      }
      expect(JSON.stringify((await get(`/modules/${m.key}`, st1)).body)).not.toMatch(/"correct"|"explanation"/);
    }
    for (const slug of Object.keys(CHALLENGES)) {
      const c = await get(`/challenges/${slug}`, st1);
      expect(c.status).toBe(200);
      expect(c.body).not.toHaveProperty('expect');
      expect(c.body).not.toHaveProperty('report');
    }
    for (const e of EXERCISES) {
      const r = await get(`/exercises/${e.slug}`, st1);
      expect(r.body.exercise).not.toHaveProperty('hints');
      expect(r.body.review).toBeNull();
      expect((await post(`/exercises/${e.slug}/answer`, st1, { choice: 0 })).status).toBe(400);
    }
    const other = await prisma.labChallenge.findFirstOrThrow({ where: { project: { slug: 'vulncsrf' }, difficulty: 'EASY' } });
    expect(other.xpReward).toBe(150);
  });

  it('serves samples by catalogue id only', async () => {
    const list = await get('/samples?set=gallery', st1);
    expect(list.body).toHaveLength(6);
    expect(list.body[0].image).toMatch(/^data:image\/png;base64,/);
    expect((await get('/samples?set=../../etc', st1)).status).toBe(400);
    expect((await get(`/samples/${encodeURIComponent('../../../etc/passwd')}/inspect`, st1)).status).toBe(404);
    expect((await get('/samples/__proto__/inspect', st1)).status).toBe(404);
    expect((await get('/modules/constructor/tasks', st1)).status).toBe(404);
    const px = await get('/samples/cover-sky/pixels?count=4', st1);
    expect(px.body.pixels).toEqual([0, 1, 2, 3].map((i) => [...buildSample('cover-sky', id1)!.raster.rgb.subarray(i * 3, i * 3 + 3)]));
  });

  it('simulator encodes and extracts on every cover sample', async () => {
    for (const { id } of (await get('/samples?set=cover', st1)).body) {
      const enc = await post('/simulator/encode', st1, { sampleId: id, message: "O'quv xabari 1" });
      expect(enc.status).toBe(200);
      expect(enc.body.diff.maxDelta).toBe(1);
      const ext = await post('/simulator/extract', st1, { image: enc.body.image });
      expect(ext.body).toMatchObject({ found: true, message: "O'quv xabari 1" });
      expect((await post('/simulator/extract', st1, { sampleId: id })).body.found).toBe(false);
    }
  });

  it('simulator rejects invalid messages, wrong types and oversized files', async () => {
    const enc = (b: object) => post('/simulator/encode', st1, b).then((r) => r.status);
    expect(await enc({ sampleId: 'cover-sky', message: '' })).toBe(400);
    expect(await enc({ sampleId: 'cover-sky', message: 'x'.repeat(201) })).toBe(400);
    expect(await enc({ sampleId: 'cover-sky', message: 'a\u0000b' })).toBe(400);
    expect(await enc({ sampleId: 'c-2', message: 'x' })).toBe(400);
    expect(await enc({ sampleId: 'nope', message: 'x' })).toBe(404);
    const png = encodePng(flat(16, 16));
    const ext = (image: string) => post('/simulator/extract', st1, { image });
    const b64 = (b: Buffer) => b.toString('base64');
    expect((await ext(`data:image/jpeg;base64,${b64(png)}`)).status).toBe(415);
    expect((await ext(`data:text/html;base64,${b64(Buffer.from('<script>'))}`)).status).toBe(415);
    expect((await ext(`data:image/png;base64,${b64(Buffer.from('MZ bu dastur fayli, rasm emas. '.repeat(4)))}`)).status).toBe(400);
    expect((await ext('data:image/png;base64,!!!notbase64!!!')).status).toBe(400);
    expect((await ext(`data:image/png;base64,${b64(Buffer.alloc(MAX_FILE_BYTES + 10))}`)).status).toBe(413);
    expect((await post('/simulator/extract', st1, { image: '/etc/passwd' })).status).toBe(415);
    expect((await ext(`data:image/png;base64,${b64(png)}`)).body.found).toBe(false);
  });

  it('gives each student personal secrets', async () => {
    expect([extractCode(id1), caseCode(id1), encodePhrase(id1), bitsWord(id1)]).not.toEqual([extractCode(id2), caseCode(id2), encodePhrase(id2), bitsWord(id2)]);
    expect(trailingCount(id1)).toBeGreaterThanOrEqual(40);
    const mine = await solution(CHALLENGES['stego-encode-extract'], st1, id1);
    const stolen = await post('/challenges/stego-encode-extract/check', st2, { answers: mine });
    expect(stolen.body.correct).toBe(false);
    expect(stolen.body).not.toHaveProperty('flag');
  });

  it('validates answers on the server without revealing which field failed', async () => {
    expect((await post('/challenges/stego-detect/check', st2, { answers: {} })).status).toBe(400);
    expect((await post('/challenges/stego-detect/check', st2, { answers: { files: [99], sign: 0, traps: [0, 0], one: 0 } })).status).toBe(400);
    const r = await post('/challenges/stego-detect/check', st2, { answers: { files: [0, 1, 2, 3, 4, 5], sign: 1, traps: [1, 0], one: 1 } });
    expect(r.body).toMatchObject({ correct: false, score: 3, total: 4 });
    expect(r.body).not.toHaveProperty('fields');
    expect((await post('/challenges/nope/check', st2, { answers: {} })).status).toBe(404);
  });

  it('locks the final report until the investigation is solved', async () => {
    const r = await get('/report', st1);
    expect(r.body).toMatchObject({ unlocked: false, form: null, submitted: null });
    expect((await post('/report', st1, goodReport(id1))).status).toBe(403);
  });

  it('completes all modules, grants the 200 XP bonus exactly once and survives reset', async () => {
    const before = await xpOf(id1);
    let bonuses = 0;
    for (const m of MODULES) {
      for (const t of TASKS[m.key]) {
        const r = await post(`/modules/${m.key}/tasks/${t.key}`, st1, { answers: await solution(t, st1, id1) });
        expect(r.body.correct, `${m.key}/${t.key}: ${JSON.stringify(r.body)}`).toBe(true);
        expect(r.body.report.length).toBeGreaterThan(0);
        bonuses += r.body.bonusXp;
      }
      const isLast = m === MODULES[MODULES.length - 1];
      if (isLast) expect(await xpOf(id1)).toBe(before);
      const quiz = await post(`/modules/${m.key}/quiz`, st1, { answers: m.quiz.map((x) => x.correct) });
      expect(quiz.body.passed).toBe(true);
    }
    expect(bonuses).toBe(0); // oxirgi qadam viktorina edi
    expect(await xpOf(id1)).toBe(before + 200);
    const ov = await get('/overview', st1);
    expect(ov.body.moduleStates.every((x: { completed: boolean }) => x.completed)).toBe(true);
    expect(ov.body.rewards.bonusAwarded).toBe(true);
    expect(await hasBadge(id1)).toBe(false);

    // Qayta boshlash progressni tozalaydi, lekin bonus qayta berilmaydi.
    expect((await post('/modules/intro/reset', st1)).body.reset).toBe(true);
    expect((await get('/overview', st1)).body.moduleStates[0]).toMatchObject({ completed: false, tasksDone: 0 });
    const intro = MODULES[0];
    await post('/modules/intro/quiz', st1, { answers: intro.quiz.map((x) => x.correct) });
    for (const t of TASKS.intro) await post(`/modules/intro/tasks/${t.key}`, st1, { answers: await solution(t, st1, id1) });
    expect((await get('/overview', st1)).body.moduleStates[0].completed).toBe(true);
    expect(await xpOf(id1)).toBe(before + 200);
  });

  it('keeps a module incomplete when only the quiz is passed', async () => {
    await post('/modules/intro/quiz', st2, { answers: MODULES[0].quiz.map((x) => x.correct) });
    const st = (await get('/modules/intro/tasks', st2)).body;
    expect(st.state).toMatchObject({ quizPassed: true, completed: false, tasksDone: 0 });
    const wrong = await post('/modules/intro/tasks/identify', st2, { answers: { a: 0 } });
    expect(wrong.body).toMatchObject({ correct: false, fields: { a: false }, report: null });
  });

  it('solves every challenge once, then the report unlocks the badge without duplicate XP', async () => {
    let expected = 0;
    for (const e of EXERCISES.filter((x) => x.slug !== REPORT_SLUG)) {
      const r = await post(`/challenges/${e.slug}/check`, st1, { answers: await solution(CHALLENGES[e.slug], st1, id1) });
      expect(r.body.correct, e.slug).toBe(true);
      const sub = await submitFlag(st1, e.slug, r.body.flag);
      expect(sub.body).toMatchObject({ correct: true, xpAwarded: { EASY: 50, MEDIUM: 100, HARD: 150 }[e.difficulty] });
      expected += sub.body.xpAwarded;
      const again = await submitFlag(st1, e.slug, r.body.flag);
      expect(again.body).toMatchObject({ alreadySolved: true, xpAwarded: 0 });
      // Boshqa talaba bu flagdan foydalana olmaydi.
      expect((await submitFlag(st2, e.slug, r.body.flag)).body.correct).toBe(false);
    }
    expect(expected).toBe(600);
    expect(await hasBadge(id1)).toBe(false);

    const form = await get('/report', st1);
    expect(form.body.unlocked).toBe(true);
    const bad = await post('/report', st1, { ...goodReport(id1), message: caseMessage(id2) });
    expect(bad.body.passed).toBe(false);
    expect(bad.body).not.toHaveProperty('flag');
    expect((await post('/report', st1, { ...goodReport(id1), observations: 'qisqa' })).status).toBe(400);
    const spam = await post('/report', st1, { ...goodReport(id1), evidence: [0, 1, 2, 3, 4, 5, 6], measures: [0, 1, 2, 3, 4], observations: 'a '.repeat(60), conclusion: 'a '.repeat(40), recommendations: 'b '.repeat(40) });
    expect(spam.body.passed).toBe(false);

    const [a, b] = await Promise.all([post('/report', st1, goodReport(id1)), post('/report', st1, goodReport(id1))]);
    expect(a.body).toMatchObject({ passed: true, total: 100 });
    expect(b.body.passed).toBe(true);
    expect(await prisma.labEvidence.count({ where: { userId: id1, challenge: { slug: REPORT_SLUG } } })).toBe(1);
    const subs = await Promise.all([submitFlag(st1, REPORT_SLUG, a.body.flag), submitFlag(st1, REPORT_SLUG, a.body.flag)]);
    expect(subs.reduce((n, r) => n + r.body.xpAwarded, 0)).toBe(150);

    expect(await hasBadge(id1)).toBe(true);
    expect(await prisma.userAchievement.count({ where: { userId: id1, achievement: { key: 'STEGO_DETECTIVE' } } })).toBe(1);
    expect((await get('/overview', st1)).body.rewards.badgeEarned).toBe(true);
    const ids = (await prisma.labChallenge.findMany({ where: { project: { slug: 'stegolab' } } })).map((c) => c.id);
    const sum = await prisma.xPTransaction.aggregate({ _sum: { amount: true }, where: { userId: id1, refId: { in: [...ids, 'stegolab:all-modules', 'STEGO_DETECTIVE'] } } });
    expect(sum._sum.amount).toBe(950);
  });

  it('applies the existing hint penalty to stego challenges', async () => {
    const c = await prisma.labChallenge.findUniqueOrThrow({ where: { slug: 'stego-concepts' } });
    const h = await request(s.server).post(`/api/challenges/${c.id}/hints/0/unlock`).set(auth(st2));
    expect(h.body.potentialXp).toBe(45);
    const r = await post('/challenges/stego-concepts/check', st2, { answers: await solution(CHALLENGES['stego-concepts'], st2, id2) });
    expect((await submitFlag(st2, 'stego-concepts', r.body.flag)).body.xpAwarded).toBe(45);
  });

  it('instructor panel is role protected, group scoped and uses the existing review flow', async () => {
    expect((await get('/instructor/overview', st1)).status).toBe(403);
    const scoped = await get('/instructor/overview', mentor);
    expect(scoped.status).toBe(200);
    expect(scoped.body.students.some((x: { id: string }) => x.id === id1)).toBe(false);
    expect((await get('/instructor/overview?groupId=boshqa', mentor)).status).toBe(403);

    const g = await prisma.group.findFirstOrThrow({ where: { mentor: { username: 'mentor' } } });
    await prisma.user.update({ where: { id: id1 }, data: { groupId: g.id } });
    const r = await get(`/instructor/overview?groupId=${g.id}`, mentor);
    const row = r.body.students.find((x: { id: string }) => x.id === id1);
    expect(row).toMatchObject({ modulesCompleted: 6, challengesSolved: 8, xp: 950, badge: true });
    expect(row.challenges.find((c: { slug: string }) => c.slug === REPORT_SLUG)).toMatchObject({ solved: true, bestScore: 100, total: 100 });
    const rep = r.body.reports.find((x: { username: string }) => x.username === 'stego_one');
    expect(rep).toMatchObject({ status: 'SUBMITTED', score: 100 });
    expect(rep.explanation).toContain('mahsulot-banner.png');

    const review = (t: string) => request(s.server).post(`/api/evidence/${rep.id}/review`).set(auth(t)).send({ status: 'APPROVED', feedback: 'Yaxshi ish' });
    expect((await review(st2)).status).toBe(403);
    expect((await review(mentor)).status).toBe(200);
    expect((await get('/report', st1)).body.submitted).toMatchObject({ status: 'APPROVED', feedback: 'Yaxshi ish' });
    expect((await post('/report', st1, goodReport(id1))).status).toBe(409);
    expect((await get('/instructor/overview', admin)).body.students.some((x: { id: string }) => x.id === id2)).toBe(true);
  });

  it('demo mode for staff stores no progress, report or flag', async () => {
    const m = await prisma.user.findUniqueOrThrow({ where: { username: 'mentor' } });
    const t = await post('/modules/intro/tasks/identify', mentor, { answers: { a: 2 } });
    expect(t.body.correct).toBe(true);
    const c = await post('/challenges/stego-concepts/check', mentor, { answers: await solution(CHALLENGES['stego-concepts'], mentor, m.id) });
    expect(c.body.correct).toBe(true);
    expect(c.body).not.toHaveProperty('flag');
    const r = await post('/report', mentor, goodReport(m.id));
    expect(r.body.passed).toBe(true);
    expect(r.body).not.toHaveProperty('flag');
    expect(await prisma.moduleProgress.count({ where: { userId: m.id, labSlug: 'stegolab' } })).toBe(0);
    expect(await prisma.labEvidence.count({ where: { userId: m.id } })).toBe(0);
  });

  it('does not accept a forged report through the generic evidence endpoint', async () => {
    const c = await prisma.labChallenge.findUniqueOrThrow({ where: { slug: REPORT_SLUG } });
    const r = await request(s.server).post('/api/evidence').set(auth(st2)).send({ projectId: c.projectId, challengeId: c.id, title: 'Soxta', explanation: 'AVTOMATIK BAHO: 100/100' });
    expect(r.status).toBe(400);
  });

  it('is hidden from students when an admin disables the lab', async () => {
    await prisma.labProject.update({ where: { slug: 'stegolab' }, data: { isActive: false } });
    try {
      expect((await get('/overview', st1)).status).toBe(404);
      expect((await get('/samples?set=cover', st1)).status).toBe(404);
      expect((await get('/samples?set=cover', mentor)).status).toBe(200);
    } finally {
      await prisma.labProject.update({ where: { slug: 'stegolab' }, data: { isActive: true } });
    }
  });
});

describe('Steganography Lab rate limiting', () => {
  it('throttles the simulator', async () => {
    process.env.TEST_RATE_LIMIT = '1';
    try {
      const codes: number[] = [];
      for (let i = 0; i < 42; i++) codes.push((await post('/simulator/extract', st2, { sampleId: 'cover-logo' })).status);
      expect(codes.filter((c) => c === 429).length).toBe(2);
    } finally {
      delete process.env.TEST_RATE_LIMIT;
    }
  });
});
