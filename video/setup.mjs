// Video uchun tayyorgarlik: namuna akkauntlar, mentor, viktorina va namuna topshiriq.
// Qayta ishga tushirish xavfsiz: namuna talaba har safar o'chirilib, toza holatdan boshlanadi.
import crypto from 'node:crypto';
import { api, login, loadState, saveState, psql, readEnv } from './lib.mjs';

export const STUDENT = { username: 'aziza_talaba', email: 'aziza.talaba@example.uz', password: 'Aziza2026!' };
export const BOTS = ['jasur_k', 'malika_r'];
export const SAMPLE_TITLE = 'Video uchun namuna topshiriq';
export const SAMPLE_FLAG = 'CA{namuna_flag}';
export const QUIZ_TITLE = 'Namuna jang: kiberxavfsizlik asoslari';

export async function setup() {
  const env = readEnv();
  const st = loadState();
  const admin = await login(env.ADMIN_EMAIL, env.ADMIN_PASSWORD);
  const pw = () => crypto.randomBytes(9).toString('base64url') + 'A1!';

  async function ensureUser(username, role) {
    st.users ??= {};
    if (!st.users[username]) st.users[username] = pw();
    const r = await api('/users/admin/users', { method: 'POST', token: admin, body: { email: `${username}@video.local`, username, password: st.users[username], role } });
    if (r.status !== 201 && r.status !== 409) throw new Error(`user ${username}: ${JSON.stringify(r.data)}`);
    return login(username, st.users[username]);
  }

  const mentor = await ensureUser('ustoz', 'MENTOR');
  const bots = {};
  for (const b of BOTS) bots[b] = await ensureUser(b, 'STUDENT');

  // Reytingda odamlar bo'lishi uchun botlarga bir martalik XP.
  if (!st.botXp) {
    const users = (await api('/users/admin/users', { token: admin })).data;
    for (const [name, amount] of [[BOTS[0], 450], [BOTS[1], 320]]) {
      const u = users.find((x) => x.username === name);
      await api(`/users/admin/users/${u.id}/xp`, { method: 'POST', token: admin, body: { amount, reason: 'Video uchun namuna ball' } });
    }
    st.botXp = true;
  }

  // Namuna talabani o'chirish (ro'yxatdan o'tish sahnasi uni qaytadan yaratadi).
  psql(`DELETE FROM "User" WHERE username = '${STUDENT.username}' OR email = '${STUDENT.email}'`);
  await api('/users/admin/settings', { method: 'PUT', token: admin, body: { registrationOpen: 'true' } });

  // Namuna topshiriq: eskilarini arxivlab, yangisini yaratish.
  const list = (await api('/challenges', { token: mentor })).data;
  for (const c of list.filter((c) => c.title === SAMPLE_TITLE)) await api(`/challenges/${c.id}`, { method: 'DELETE', token: mentor });
  const ch = await api('/challenges', {
    method: 'POST',
    token: mentor,
    body: {
      title: SAMPLE_TITLE,
      description: "Bu topshiriq faqat flag yuborishni ko'rsatish uchun. Flag: CA{namuna_flag}",
      category: 'Namuna',
      difficulty: 'BEGINNER',
      flag: SAMPLE_FLAG,
      status: 'VERIFIED',
      hints: ["Flag tavsifning o'zida yozilgan."],
      learningObjective: "Flag yuborish jarayonini o'rganish.",
      remediation: "Bu namuna topshiriq, tuzatish talab qilinmaydi.",
    },
  });
  if (ch.status !== 201) throw new Error('challenge: ' + JSON.stringify(ch.data));

  // Namuna viktorina.
  const quizzes = (await api('/quizzes', { token: mentor })).data;
  let quiz = quizzes.find((q) => q.title === QUIZ_TITLE);
  if (!quiz) {
    quiz = (
      await api('/quizzes', {
        method: 'POST',
        token: mentor,
        body: {
          title: QUIZ_TITLE,
          questions: [
            { text: "Parolni saqlashning eng xavfsiz usuli qaysi?", options: ['Oddiy matn', 'Base64', 'bcrypt xeshi', 'MD5'], correctIndex: 2, timeLimitSec: 15 },
            { text: 'XSS hujumi qayerda ishga tushadi?', options: ['Serverda', 'Foydalanuvchi brauzerida', "Ma'lumotlar bazasida", 'Routerda'], correctIndex: 1, timeLimitSec: 15 },
            { text: 'HTTPS nimani himoya qiladi?', options: ['Uzatilayotgan maʼlumotni', 'Parol kuchini', 'Server diskini', 'Brauzer tarixini'], correctIndex: 0, timeLimitSec: 15 },
          ],
        },
      })
    ).data;
  }

  saveState(st);
  return { admin, mentor, bots, quizId: quiz.id, sampleChallengeId: ch.data.id };
}

if (process.argv[1]?.endsWith('setup.mjs')) {
  setup()
    .then((r) => console.log('Tayyor:', { quizId: r.quizId, challenge: r.sampleChallengeId }))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
