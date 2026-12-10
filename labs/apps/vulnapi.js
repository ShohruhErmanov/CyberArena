import crypto from 'node:crypto';
import { newRouter, page } from '../lib.js';

export default async function vulnapi({ BASE, PORT, flag }) {
  const INTERNAL = crypto.randomBytes(16).toString('hex');
  const users = {
    1: { id: 1, username: 'admin', displayName: 'Platforma admini', email: 'admin@teamhub.lab', role: 'admin', apiKey: flag('api-bola'), password: crypto.randomBytes(12).toString('hex') },
    2: { id: 2, username: 'student', displayName: 'Talaba', email: 'student@teamhub.lab', role: 'user', apiKey: null, password: 'student' },
    3: { id: 3, username: 'bob', displayName: 'Bob', email: 'bob@teamhub.lab', role: 'user', apiKey: null, password: crypto.randomBytes(12).toString('hex') },
  };
  const tokens = new Map();
  const view = ({ password: _p, ...u }) => u;

  const r = newRouter();
  const auth = (req, res, next) => {
    const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const u = tokens.get(t);
    if (!u) return res.status(401).json({ error: 'Bearer token yo\'q yoki noto\'g\'ri' });
    req.u = users[u];
    next();
  };

  r.get('/', (_req, res) =>
    res.send(
      page('TeamHub API', BASE, `<div class="card"><h2>TeamHub REST API v1</h2><p>Asosiy URL: <code>${BASE}/api/v1</code>. Istalgan HTTP mijozdan foydalaning. Demo akkaunt: <code>student / student</code>.</p></div>
      <div class="card"><h3>Endpointlar</h3><table>
      <tr><td><code>POST /api/v1/login</code></td><td>{"username","password"} → {"token"}</td></tr>
      <tr><td><code>GET /api/v1/me</code></td><td>Sizning profilingiz (Bearer token)</td></tr>
      <tr><td><code>PATCH /api/v1/me</code></td><td>Profilni yangilash: {"displayName"}</td></tr>
      <tr><td><code>GET /api/v1/users/{id}</code></td><td>Jamoa a'zosining ochiq kartochkasi</td></tr>
      <tr><td><code>GET /api/v1/admin/vault</code></td><td>Faqat adminlar uchun</td></tr>
      <tr><td><code>POST /api/v1/avatar/import</code></td><td>{"url"} — avatar rasmini URL orqali import qilish</td></tr>
      </table></div>
      <div class="card"><h3>Infratuzilma</h3><p class="muted"><code>http://localhost:8080/internal/metadata</code> manzilidagi metadata xizmatiga faqat ichki tarmoqdan murojaat qilish mumkin.</p></div>
      <div class="card"><h3>Eskirgan</h3><p class="muted"><code>GET /api/v1/debug/config</code> — olib tashlanishi rejalashtirilgan, foydalanmang.</p></div>
      <div class="card"><h3>Sinab ko'rish</h3><textarea id="body" rows="3">{"username":"student","password":"student"}</textarea>
      <input id="path" value="/api/v1/login"><select id="m"><option>POST</option><option>GET</option><option>PATCH</option></select><input id="tok" placeholder="Bearer token (ixtiyoriy)">
      <button onclick="go()">Yuborish</button><pre id="out"></pre></div>
      <script>async function go(){const m=document.getElementById('m').value;const h={'content-type':'application/json'};const t=document.getElementById('tok').value;if(t)h.authorization='Bearer '+t;
      const r=await fetch('${BASE}'+document.getElementById('path').value,{method:m,headers:h,body:m==='GET'?undefined:document.getElementById('body').value});document.getElementById('out').textContent=r.status+'\\n'+await r.text();}</script>`, { brand: 'TeamHub API' }),
    ),
  );

  r.post('/api/v1/login', (req, res) => {
    const u = Object.values(users).find((x) => x.username === req.body?.username && x.password === req.body?.password);
    if (!u) return res.status(401).json({ error: 'login yoki parol noto\'g\'ri' });
    const t = crypto.randomBytes(16).toString('hex');
    tokens.set(t, u.id);
    res.json({ token: t, userId: u.id });
  });

  r.get('/api/v1/me', auth, (req, res) => res.json(view(req.u)));

  // VULNERABLE: mass assignment — every property in the body is copied onto the user.
  r.patch('/api/v1/me', auth, (req, res) => {
    const { id: _id, ...body } = req.body || {};
    Object.assign(req.u, body);
    res.json(view(req.u));
  });

  // VULNERABLE: BOLA + excessive data exposure — no ownership check, full object returned.
  r.get('/api/v1/users/:id', auth, (req, res) => {
    const u = users[req.params.id];
    if (!u) return res.status(404).json({ error: 'topilmadi' });
    res.json(view(u));
  });

  r.get('/api/v1/admin/vault', auth, (req, res) => {
    if (req.u.role !== 'admin') return res.status(403).json({ error: 'faqat adminlar uchun' });
    res.json({ vault: [{ name: 'backup-encryption-key', value: flag('api-mass') }] });
  });

  // VULNERABLE: debug endpoint left enabled.
  r.get('/api/v1/debug/config', (_req, res) =>
    res.json({ env: 'staging', db: 'sqlite::memory:', featureFlags: { avatars: true }, debugToken: flag('api-exposure') }),
  );

  // Internal-only endpoint: refuses requests that do not come from the server itself.
  r.get('/internal/metadata', (req, res) => {
    if (req.headers['x-internal-request'] !== INTERNAL) return res.status(403).json({ error: 'faqat ichki tarmoq uchun' });
    res.json({ instance: 'teamhub-api-1', region: 'lab-1', serviceAccountToken: flag('api-ssrf') });
  });

  // VULNERABLE: SSRF with a naive deny-list. The lab sandbox has no outbound network,
  // so only the lab's own "internal network" (loopback:8080) is simulated as reachable.
  r.post('/api/v1/avatar/import', auth, async (req, res) => {
    const raw = String(req.body?.url ?? '');
    if (/localhost/i.test(raw)) return res.status(400).json({ error: 'ichki manzillarga ruxsat yo\'q' });
    let u;
    try {
      u = new URL(raw);
    } catch {
      return res.status(400).json({ error: 'URL noto\'g\'ri' });
    }
    if (!['http:', 'https:'].includes(u.protocol)) return res.status(400).json({ error: 'qo\'llab-quvvatlanmaydigan sxema' });
    const loopback = ['127.0.0.1', '0.0.0.0', '[::1]', '0', '127.1', '2130706433'].includes(u.hostname) || /^127\./.test(u.hostname);
    if (!loopback || (u.port || '80') !== '8080')
      return res.status(502).json({ error: `${u.host} ga ulanib bo'lmadi (lab muhitida tashqi tarmoq yo'q)` });
    const p = u.pathname.startsWith(BASE + '/') ? u.pathname : BASE + u.pathname;
    try {
      const up = await fetch(`http://127.0.0.1:${PORT}${p}${u.search}`, { headers: { 'x-internal-request': INTERNAL }, redirect: 'manual' });
      const text = (await up.text()).slice(0, 1000);
      res.json({ imported: false, reason: 'javob rasm emas', status: up.status, preview: text });
    } catch {
      res.status(502).json({ error: 'yuklab bo\'lmadi' });
    }
  });

  return r;
}
