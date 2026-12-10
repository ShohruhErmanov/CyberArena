import { newRouter, page, esc, cookies, looksActive, vfs } from '../lib.js';

export default async function vulnblog({ BASE, flag }) {
  const posts = [
    { id: 1, title: 'Salom, dunyo', body: 'TinyCMS asosidagi yangi blogimga xush kelibsiz!', comments: [{ by: 'oquvchi1', text: 'Mavzu chiroyli ekan!' }] },
    { id: 2, title: 'Nega serverni ko\'chirdim', body: 'Ko\'chirish muammosiz o\'tdi. Har ehtimolga qarshi eski sozlamalarning zaxira nusxasini saqlab qo\'ydim.', comments: [] },
  ];
  const fs = vfs({
    '/var/www/themes/dark.css': 'body{background:#0f172a;color:#e2e8f0}a{color:#93c5fd}.card{background:#1e293b;border-color:#334155}',
    '/var/www/themes/light.css': 'body{background:#fff}',
    '/var/www/config/settings.ini': `[cms]\nname=TinyCMS\nsecret_key=${flag('blog-traversal')}\n`,
    '/etc/hostname': 'tinycms-lab\n',
  });
  const nav = [['/', 'Bosh sahifa'], ['/about', 'Blog haqida']];
  const P = (t, b, theme = 'dark.css') =>
    page(t, BASE, `<link rel="stylesheet" href="${BASE}/theme?file=${theme}">${b}`, { brand: 'TinyCMS Blog', nav });

  const r = newRouter();
  r.use((req, res, next) => {
    // VULNERABLE: authorization state stored in a client-editable cookie.
    if (!cookies(req).blog_role) res.setHeader('set-cookie', `blog_role=guest; Path=${BASE || '/'}`);
    next();
  });

  r.get('/', (_req, res) =>
    res.send(P('Blog', posts.map((p) => `<div class="card"><h2><a href="${BASE}/post/${p.id}">${esc(p.title)}</a></h2><p>${esc(p.body)}</p></div>`).join(''))),
  );
  r.get('/about', (_req, res) => res.send(P('Blog haqida', '<div class="card"><p>Shaxsiy blog. Adminlar kontentni admin bo\'limidan boshqaradi.</p></div>')));

  r.get('/post/:id', (req, res) => {
    const p = posts.find((x) => x.id === Number(req.params.id));
    if (!p) return res.status(404).send(P('Topilmadi', '<p>Topilmadi</p>'));
    const active = p.comments.some((c) => looksActive(c.text));
    res.send(
      P(
        p.title,
        `<div class="card"><h2>${esc(p.title)}</h2><p>${esc(p.body)}</p></div><h3>Izohlar</h3>
        ${p.comments.map((c) => `<div class="card"><b>${esc(c.by)}</b><div class="comment">${c.text}</div></div>`).join('')}
        ${active ? `<!-- author-bot: izohlar ko'rib chiqildi; muallif sessiyasida faol kontent ishga tushdi. isbot=${flag('blog-xss')} -->` : ''}
        <form class="card" method="post" action="${BASE}/post/${p.id}/comment"><input name="by" placeholder="Ism"><textarea name="text" placeholder="Izoh"></textarea><button>Izoh qoldirish</button></form>`,
      ),
    );
  });

  r.post('/post/:id/comment', (req, res) => {
    const p = posts.find((x) => x.id === Number(req.params.id));
    if (p) p.comments.push({ by: String(req.body.by || 'anon').slice(0, 40), text: String(req.body.text || '').slice(0, 2000) });
    res.redirect(`${BASE}/post/${req.params.id}`);
  });

  // VULNERABLE: path traversal in the theme loader.
  r.get('/theme', (req, res) => {
    const f = fs.read('/var/www/themes/' + String(req.query.file || 'dark.css'));
    if (f === null) return res.status(404).type('text/plain').send('mavzu topilmadi');
    res.type('text/css').send(f);
  });

  r.get('/robots.txt', (_req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /admin\nDisallow: /backup/\n'));
  r.get('/backup/', (_req, res) => res.send(P('/backup/ papkasi', `<div class="card"><h3>/backup/ papkasi tarkibi</h3><a href="${BASE}/backup/config.php.bak">config.php.bak</a></div>`)));
  r.get('/backup/config.php.bak', (_req, res) =>
    res.type('text/plain').send(`<?php\n// eski server sozlamalari\n$db_user = 'blog';\n$db_pass = 'Spring2019';\n$deploy_token = '${flag('blog-misconfig')}';\n`),
  );

  r.get('/admin', (req, res) => {
    if (cookies(req).blog_role !== 'admin') return res.status(403).send(P('Ruxsat yo\'q', '<div class="err">Faqat adminlar uchun.</div>'));
    res.send(
      P(
        'Admin',
        `<div class="card"><h2>Admin paneli</h2><p class="ok">Xush kelibsiz, administrator. Litsenziya kaliti: ${flag('blog-bac')}</p></div>
        <form class="card" method="post" action="${BASE}/admin/settings"><label>Sayt nomi</label><input name="title" value="TinyCMS Blog"><button>Saqlash</button></form>`,
      ),
    );
  });
  // VULNERABLE (bug bounty finding): state change with no CSRF token.
  r.post('/admin/settings', (req, res) => {
    if (cookies(req).blog_role !== 'admin') return res.status(403).send('ruxsat yo\'q');
    res.send(P('Saqlandi', '<div class="ok">Sozlamalar saqlandi.</div>'));
  });

  return r;
}
