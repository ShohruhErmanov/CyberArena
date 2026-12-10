import path from 'node:path';
import { newRouter, page, esc, vfs } from '../lib.js';

export default async function vulnfiles({ BASE, flag }) {
  const fs = vfs({
    '/srv/files/public/readme.txt': "FileDrop'ga xush kelibsiz. Ochiq fayllar shu yerda.",
    '/srv/files/public/handbook.txt': "Xodimlar qo'llanmasi v3. Mehribon bo'ling.",
    '/srv/files/shared/team-notes.txt': "Kundalik yig'ilish soat 10:00 ga ko'chirildi.",
    '/srv/files/shared/.hr-salaries-2026.csv': `name,salary\nalice,72000\nbob,68000\n# export-id ${flag('files-exposure')}\n`,
    '/srv/secret/server.key': `-----BEGIN LAB KEY-----\n${flag('files-traversal')}\n-----END LAB KEY-----\n`,
    '/etc/hostname': 'filedrop-lab\n',
  });
  const uploads = new Map();
  const EXEC = ['.php', '.phtml', '.jsp', '.cgi', '.asp', '.aspx'];
  const nav = [['/', 'Fayllar'], ['/shared/', 'Umumiy'], ['/upload', 'Yuklash']];
  const P = (t, b) => page(t, BASE, b, { brand: 'FileDrop', nav });
  const r = newRouter();

  r.get('/', (_req, res) =>
    res.send(
      P('FileDrop', `<div class="card"><h2>Ochiq fayllar</h2>${fs
        .list('/srv/files/public')
        .map((f) => `<p><a href="${BASE}/download?name=${encodeURIComponent(f)}">${esc(f)}</a></p>`)
        .join('')}</div><div class="card"><h3>Siz yuklagan fayllar</h3>${[...uploads.keys()].map((n) => `<p><a href="${BASE}/uploads/${encodeURIComponent(n)}">${esc(n)}</a></p>`).join('') || '<p class="muted">Hozircha yo\'q</p>'}</div>`),
    ),
  );

  // VULNERABLE: single-pass "sanitiser" then path join (on a virtual FS).
  r.get('/download', (req, res) => {
    const name = String(req.query.name || '').replace('../', '');
    const content = fs.read(path.posix.join('/srv/files/public', name));
    if (content === null) return res.status(404).type('text/plain').send('fayl topilmadi');
    res.type('text/plain').send(content);
  });

  // VULNERABLE: directory listing shows hidden files.
  r.get('/shared/', (_req, res) =>
    res.send(P('/shared/ papkasi', `<div class="card"><h3>/shared/ papkasi tarkibi</h3>${fs.list('/srv/files/shared').map((f) => `<p><a href="${BASE}/shared/${encodeURIComponent(f)}">${esc(f)}</a></p>`).join('')}</div>`)),
  );
  r.get('/shared/:name', (req, res) => {
    const c = fs.read('/srv/files/shared/' + path.posix.basename(req.params.name));
    if (c === null) return res.status(404).send('topilmadi');
    res.type('text/plain').send(c);
  });

  r.get('/upload', (_req, res) =>
    res.send(
      P('Yuklash', `<div class="card"><h2>Rasm yuklash</h2><input type="file" id="f"><button onclick="up()">Yuklash</button><div id="o" style="margin-top:10px"></div></div>
      <script>async function up(){const f=document.getElementById('f').files[0];if(!f)return;const b=await new Promise(r=>{const fr=new FileReader();fr.onload=()=>r(fr.result.split(',')[1]||'');fr.readAsDataURL(f);});
      const r=await fetch('${BASE}/api/upload',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({filename:f.name,contentType:f.type||'application/octet-stream',data:b})});
      const d=await r.json();document.getElementById('o').innerHTML='<div class="'+(r.ok?'ok':'err')+'">'+(d.url?'Yuklandi: <a href="'+d.url+'">'+d.url+'</a>':d.error)+'</div>';}</script>`),
    ),
  );

  r.post('/api/upload', (req, res) => {
    const { filename, contentType, data } = req.body || {};
    // VULNERABLE: trusts the client-declared content type only.
    if (!String(contentType).startsWith('image/')) return res.status(400).json({ error: 'Faqat rasmlarga ruxsat beriladi' });
    const name = path.posix.basename(String(filename || 'file')).slice(0, 80);
    if (uploads.size > 50) return res.status(400).json({ error: 'Yuklash limiti tugadi' });
    uploads.set(name, { contentType: String(contentType), data: Buffer.from(String(data || ''), 'base64').subarray(0, 512 * 1024) });
    res.json({ url: `${BASE}/uploads/${encodeURIComponent(name)}` });
  });

  r.get('/uploads/:name', (req, res) => {
    const u = uploads.get(req.params.name);
    if (!u) return res.status(404).send('topilmadi');
    if (EXEC.includes(path.posix.extname(req.params.name).toLowerCase())) {
      // Simulated server-side execution of an uploaded script.
      return res.type('text/plain').send(`[handler] ${req.params.name} server skripti sifatida ishga tushirildi\n[natija] ${flag('files-upload')}\n`);
    }
    res.setHeader('content-type', u.contentType);
    res.send(u.data);
  });

  return r;
}
