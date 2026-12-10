import crypto from 'node:crypto';
import { newRouter, page, esc, cookies } from '../lib.js';

const b64u = (b) => Buffer.from(b).toString('base64url');

export default async function vulnauth({ BASE, flag }) {
  const SECRET = crypto.randomBytes(32);
  const WEAK = ['123456', 'password', 'qwerty123', 'letmein', 'Welcome1', 'Summer2024!', 'iloveyou', 'admin123', 'Passw0rd', 'football'];
  const users = {
    student: { password: 'student', role: 'user', secret: 'Bu yerda ko\'radigan narsa yo\'q.' },
    mlopez: { password: 'Summer2024!', role: 'staff', secret: `Xodimlar portaliga kirish kodi: ${flag('auth-enum')}` },
    admin: { password: crypto.randomBytes(16).toString('hex'), role: 'admin', secret: `Admin tiklash kaliti: ${flag('auth-reset')}`, resetCode: null },
  };
  const sessions = new Map();
  const nav = [['/', 'Kirish'], ['/dashboard', 'Panel'], ['/reset', 'Parolni unutdim'], ['/help', 'Yordam'], ['/security-training', 'Xavfsizlik treningi']];
  const P = (t, b) => page(t, BASE, b, { brand: 'SecureCorp Portal', nav });
  const current = (req) => sessions.get(cookies(req).auth_sess);

  const sign = (payload) => {
    const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const p = b64u(JSON.stringify(payload));
    return `${h}.${p}.${crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`;
  };
  // VULNERABLE: the token header decides how (or whether) the signature is checked.
  const verify = (tok) => {
    const [h, p, s] = String(tok).split('.');
    if (!h || !p) return null;
    let header, payload;
    try {
      header = JSON.parse(Buffer.from(h, 'base64url').toString());
      payload = JSON.parse(Buffer.from(p, 'base64url').toString());
    } catch {
      return null;
    }
    if (String(header.alg).toLowerCase() === 'none') return payload;
    if (header.alg !== 'HS256') return null;
    const expect = crypto.createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url');
    return s === expect ? payload : null;
  };

  const r = newRouter();

  r.get('/', (req, res) =>
    res.send(
      P('Kirish', `<div class="card" style="max-width:420px"><h2>Tizimga kirish</h2>${req.query.e ? `<div class="err">${esc(req.query.e)}</div>` : ''}
      <form method="post" action="${BASE}/login"><input name="username" placeholder="Foydalanuvchi nomi"><input name="password" type="password" placeholder="Parol"><button>Kirish</button></form>
      <p class="muted">Demo akkaunt: student / student</p></div>`),
    ),
  );

  r.post('/login', (req, res) => {
    const u = users[req.body.username];
    // VULNERABLE: different messages reveal which usernames exist; no rate limiting.
    if (!u) return res.redirect(`${BASE}/?e=${encodeURIComponent('Bunday foydalanuvchi nomli akkaunt yo\'q')}`);
    if (u.password !== req.body.password) return res.redirect(`${BASE}/?e=${encodeURIComponent('Parol noto\'g\'ri')}`);
    const sid = crypto.randomBytes(16).toString('hex');
    sessions.set(sid, req.body.username);
    res.setHeader('set-cookie', `auth_sess=${sid}; Path=${BASE || '/'}; HttpOnly`);
    res.redirect(`${BASE}/dashboard`);
  });

  r.get('/dashboard', (req, res) => {
    const name = current(req);
    if (!name) return res.redirect(`${BASE}/?e=${encodeURIComponent('Iltimos, tizimga kiring')}`);
    const u = users[name];
    const token = sign({ sub: name, role: u.role === 'admin' ? 'admin' : 'user', iat: Math.floor(Date.now() / 1000) });
    res.send(
      P('Panel', `<div class="card"><h2>Xush kelibsiz, ${esc(name)}</h2><p>Rol: ${esc(u.role)}</p><p>${esc(u.secret)}</p></div>
      <div class="card"><h3>API kirish</h3><p>Sizning API tokeningiz:</p><pre style="white-space:pre-wrap;word-break:break-all">${token}</pre>
      <p class="muted">Uni <code>GET ${BASE}/api/profile</code> va <code>GET ${BASE}/api/vip</code> uchun <code>Authorization: Bearer &lt;token&gt;</code> ko'rinishida ishlating.</p></div>`),
    );
  });

  r.get('/api/profile', (req, res) => {
    const p = verify((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    if (!p) return res.status(401).json({ error: 'token noto\'g\'ri' });
    res.json({ user: p.sub, role: p.role });
  });
  r.get('/api/vip', (req, res) => {
    const p = verify((req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
    if (!p) return res.status(401).json({ error: 'token noto\'g\'ri' });
    if (p.role !== 'vip') return res.status(403).json({ error: 'vip roli talab qilinadi', yourRole: p.role });
    res.json({ vault: flag('auth-token') });
  });

  r.get('/reset', (req, res) =>
    res.send(
      P('Parolni tiklash', `${req.query.m ? `<div class="ok">${esc(req.query.m)}</div>` : ''}${req.query.e ? `<div class="err">${esc(req.query.e)}</div>` : ''}
      <div class="card"><h3>1. Kod so'rash</h3><form method="post" action="${BASE}/reset/request"><input name="username" placeholder="Foydalanuvchi nomi"><button>Kod yuborish</button></form></div>
      <div class="card"><h3>2. Tasdiqlash</h3><form method="post" action="${BASE}/reset/confirm"><input name="username" placeholder="Foydalanuvchi nomi"><input name="code" placeholder="3 xonali kod"><input name="password" placeholder="Yangi parol"><button>Parolni tiklash</button></form></div>`),
    ),
  );
  r.post('/reset/request', (req, res) => {
    const u = users[req.body.username];
    // VULNERABLE: tiny code space, no expiry.
    if (u) u.resetCode = String(crypto.randomInt(0, 1000)).padStart(3, '0');
    res.redirect(`${BASE}/reset?m=${encodeURIComponent('Agar akkaunt mavjud bo\'lsa, kod emailga yuborildi.')}`);
  });
  r.post('/reset/confirm', (req, res) => {
    const u = users[req.body.username];
    // VULNERABLE: unlimited guesses.
    if (!u || !u.resetCode || u.resetCode !== String(req.body.code)) return res.status(400).redirect(`${BASE}/reset?e=${encodeURIComponent('Kod noto\'g\'ri')}`);
    u.password = String(req.body.password || '');
    u.resetCode = null;
    res.redirect(`${BASE}/?e=${encodeURIComponent('Parol o\'zgartirildi. Iltimos, tizimga kiring.')}`);
  });

  r.get('/help', (_req, res) =>
    res.send(P('Yordam', `<div class="card"><h2>Yordam xizmati</h2><p>Xodimlarning foydalanuvchi nomi ismning bosh harfi va familiyadan iborat, hammasi kichik harflarda (masalan, John Doe → <code>jdoe</code>).</p><p>Savollar bormi? Yordam xizmati rahbari <b>Maria Lopez</b> bilan bog'laning.</p></div>`)),
  );
  r.get('/security-training', (_req, res) =>
    res.send(P('Trening', `<div class="card"><h2>Hech qachon ishlatmaslik kerak bo'lgan parollar</h2><ol>${WEAK.map((w) => `<li><code>${esc(w)}</code></li>`).join('')}</ol><p class="muted">So'nggi ichki auditimizda aniqlangan.</p></div>`)),
  );
  return r;
}
