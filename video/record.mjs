// Sahnalarni haqiqiy platformada bajarib, har birini alohida videoga yozadi.
// Foydalanish: node record.mjs            — barcha sahnalar
//              node record.mjs 05 06      — faqat tanlanganlar
// audio/NN.mp3 mavjud bo'lsa, sahna davomiyligi va har bir beat vaqti ovozga moslashtiriladi.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { io } from 'socket.io-client';
import { BASE, DIR, VIEW, WPS, OVERLAY_SCRIPT, api, audioDuration, login, sleep, ui, words } from './lib.mjs';
import { SCENES } from './scenes.mjs';
import { setup, STUDENT, BOTS } from './setup.mjs';

const OUT = path.join(DIR, 'out', 'scenes');
const TMP = path.join(DIR, 'out', 'tmp');
fs.mkdirSync(OUT, { recursive: true });
const LEAD = 0.8; // sahna boshida ovozdan oldingi pauza (soniya)
const TAIL = 1.2;

const only = process.argv.slice(2);
const scenes = SCENES.filter((s) => !only.length || only.includes(s.id));

async function studentToken() {
  try {
    return await login(STUDENT.username, STUDENT.password);
  } catch {
    const r = await api('/auth/register', { method: 'POST', body: { email: STUDENT.email, username: STUDENT.username, password: STUDENT.password } });
    if (r.status !== 201) throw new Error('student register: ' + JSON.stringify(r.data));
    return r.data.token;
  }
}

function connect(token) {
  return new Promise((resolve, reject) => {
    const s = io(BASE, { auth: { token }, transports: ['websocket'], forceNew: true });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}
const emit = (s, ev, data) => new Promise((r) => s.emit(ev, data, r));

/** Mentor (boshlovchi) va ikki bot o'yinchini boshqaradi. */
async function startBattle(env) {
  const comp = (await api('/competitions', { method: 'POST', token: env.mentor, body: { quizId: env.quizId } })).data;
  const host = await connect(env.mentor);
  await emit(host, 'battle:host', { competitionId: comp.id });
  const sockets = [host];
  // Botlar: biri xato, biri sekin javob beradi — talaba g'olib bo'ladi.
  const plan = { [BOTS[0]]: { delay: 4500, pick: (q) => (q.index === 1 ? 1 : 3) }, [BOTS[1]]: { delay: 6000, pick: (q) => (q.index === 0 ? 2 : 0) } };
  for (const b of BOTS) {
    const s = await connect(env.bots[b]);
    sockets.push(s);
    await emit(s, 'battle:join', { pin: comp.pin });
    s.on('battle:question', (q) => setTimeout(() => s.emit('battle:answer', { competitionId: q.competitionId, index: q.index, choice: plan[b].pick(q) }, () => {}), plan[b].delay));
  }
  return {
    pin: comp.pin,
    start: () => emit(host, 'battle:start', { competitionId: comp.id }),
    next: () => emit(host, 'battle:next', { competitionId: comp.id }),
    close: () => sockets.forEach((s) => s.close()),
  };
}

async function recordScene(browser, scene, env) {
  const audio = audioDuration(path.join(DIR, 'audio', `${scene.id}.mp3`));
  const total = scene.beats.reduce((a, b) => a + words(b.say), 0);
  const speech = audio ?? total / WPS;
  // Har bir beat uchun rejalashtirilgan tugash vaqti (so'zlar ulushiga ko'ra).
  let acc = 0;
  const plannedEnds = scene.beats.map((b) => (acc += (words(b.say) / total) * speech) + LEAD);

  fs.rmSync(TMP, { recursive: true, force: true });
  const ctx = await browser.newContext({ viewport: VIEW, recordVideo: { dir: TMP, size: VIEW }, locale: 'uz-UZ', colorScheme: 'dark' });
  await ctx.addInitScript(OVERLAY_SCRIPT);
  if (scene.auth) {
    const token = await studentToken();
    await ctx.addInitScript((t) => {
      if (location.port === '8090' && !localStorage.getItem('ca_token')) localStorage.setItem('ca_token', t);
    }, token);
  }
  const battle = scene.battle ? await startBattle(env) : null;
  const page = await ctx.newPage();
  const t0 = Date.now();
  const now = () => (Date.now() - t0) / 1000;
  if (scene.start) {
    await page.goto(`${BASE}${scene.start}`, { waitUntil: 'networkidle' });
    await sleep(600);
  } else {
    await page.goto('data:text/html,<body style="margin:0;background:%23050816"></body>');
  }
  // Video boshidagi bo'sh kadrlarni hisobga olish: yozuv t0 dan boshlanadi.
  const offset = now();
  const shared = {};
  const u = ui(page);
  const timings = [];
  for (let i = 0; i < scene.beats.length; i++) {
    const beat = scene.beats[i];
    const start = Math.max(now(), i === 0 ? offset + LEAD : timings[i - 1].end);
    while (now() < start) await sleep(50);
    try {
      await beat.run({ page, u, ctx, shared, battle, env });
    } catch (e) {
      console.error(`  ! ${scene.id} beat ${i + 1}: ${e.message.split('\n')[0]}`);
    }
    const target = offset + plannedEnds[i];
    while (now() < target) await sleep(50);
    timings.push({ start: Number(start.toFixed(2)), end: Number(now().toFixed(2)), say: beat.say });
  }
  await sleep(TAIL * 1000);
  const duration = now();
  battle?.close();
  const video = page.video();
  await ctx.close();
  const src = await video.path();
  fs.copyFileSync(src, path.join(OUT, `${scene.id}.webm`));
  fs.writeFileSync(path.join(OUT, `${scene.id}.json`), JSON.stringify({ id: scene.id, title: scene.title, audio: audio ?? null, audioStart: timings[0].start, duration, timings }, null, 2));
  return { duration, audio };
}

const env = await setup();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
for (const s of scenes) {
  process.stdout.write(`Sahna ${s.id} (${s.title})… `);
  const r = await recordScene(browser, s, env);
  console.log(`${r.duration.toFixed(1)} s${r.audio ? ` (ovoz ${r.audio.toFixed(1)} s)` : ' (taxminiy vaqt)'}`);
}
await browser.close();
console.log('Yozib olish tugadi.');
