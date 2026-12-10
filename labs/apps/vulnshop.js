import initSqlJs from 'sql.js';
import { newRouter, page, esc, looksActive } from '../lib.js';

export default async function vulnshop({ BASE, flag }) {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  db.run(`
    CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price INTEGER, description TEXT, hidden INTEGER DEFAULT 0);
    CREATE TABLE staff_vault (id INTEGER PRIMARY KEY, label TEXT, secret TEXT);
    INSERT INTO products VALUES
      (1,'Xaker xudisi',45,'Issiq, qora, sirli.',0),
      (2,'Mexanik klaviatura',89,'Tungi ishlar uchun shiqillaydigan tugmalar.',0),
      (3,'USB rezina o''rdak',15,'Mutlaqo zararsiz yumshoq o''yinchoq.',0),
      (4,'Stikerlar to''plami',5,'Noutbukingizni bezang.',0),
      (99,'Golden Flag Poster',9999,'Cheklangan nashrdagi kolleksiya posteri.',0);
    INSERT INTO staff_vault VALUES (1,'payment-gateway-key','${flag('shop-sqli')}'),(2,'izoh','kalitlarni har chorakda almashtirish');
  `);
  const user = { name: 'student', balance: 100, orders: [1003, 1004] };
  const orders = {
    1001: { id: 1001, owner: 'store-owner', item: 'Golden Flag Poster', total: 0, note: `Egasi uchun zaxira nusxa. Ichki raqam: ${flag('shop-idor')}` },
    1002: { id: 1002, owner: 'alice', item: "Stikerlar to'plami", total: 5, note: 'Sovg\'a sifatida o\'rab bering' },
    1003: { id: 1003, owner: 'student', item: 'Xaker xudisi', total: 45, note: 'O\'lcham: M' },
    1004: { id: 1004, owner: 'student', item: "Stikerlar to'plami", total: 5, note: '' },
  };
  const reviews = { 1: [{ by: 'alice', text: 'Juda yoqdi, juda qulay!' }], 2: [], 3: [], 4: [], 99: [] };
  const nav = [['/', 'Do\'kon'], ['/orders', 'Buyurtmalarim'], ['/cart', 'To\'lov']];
  const P = (t, b) => page(t, BASE, `<p class="muted">Foydalanuvchi: <b>${user.name}</b> · Hamyon: <b>$${user.balance}</b></p>${b}`, { brand: 'VulnShop', nav });

  const r = newRouter();

  r.get('/', (req, res) => {
    const q = String(req.query.q ?? '');
    let rows = [];
    let error = '';
    try {
      // VULNERABLE: user input concatenated into SQL.
      const out = db.exec(`SELECT id, name, price, description FROM products WHERE hidden = 0 AND name LIKE '%${q}%'`);
      rows = out[0]?.values ?? [];
    } catch (e) {
      error = `SQL xatosi: ${e.message}`;
    }
    res.send(
      P(
        'VulnShop',
        `<form class="card"><input name="q" placeholder="Mahsulot qidirish" value="${esc(q)}"><button>Qidirish</button></form>
        ${error ? `<div class="err">${esc(error)}</div>` : ''}
        <div class="grid">${rows
          .map((p) => `<div class="card"><h3><a href="${BASE}/product/${esc(p[0])}">${esc(p[1])}</a></h3><p>$${esc(p[2])}</p><p class="muted">${esc(p[3])}</p></div>`)
          .join('')}</div>`,
      ),
    );
  });

  r.get('/product/:id', (req, res) => {
    const out = db.exec('SELECT id,name,price,description FROM products WHERE id = ' + Number(req.params.id));
    const p = out[0]?.values?.[0];
    if (!p) return res.status(404).send(P('Topilmadi', '<p>Bunday mahsulot yo\'q</p>'));
    const list = reviews[p[0]] ?? (reviews[p[0]] = []);
    const active = list.some((x) => looksActive(x.text));
    res.send(
      P(
        p[1],
        `<div class="card"><h2>${esc(p[1])}</h2><p>$${p[2]}</p><p>${esc(p[3])}</p>
        <button onclick="addToCart(${p[0]}, ${p[2]})">Savatga qo'shish</button></div>
        <h3>Sharhlar</h3>${list.map((x) => `<div class="card"><b>${esc(x.by)}</b><div>${x.text}</div></div>`).join('') || '<p class="muted">Hozircha sharhlar yo\'q</p>'}
        ${active ? `<!-- moderator-bot: sharhlarni moderatsiya qilishda faol kontent ishga tushdi. isbot=${flag('shop-xss')} -->` : ''}
        <form class="card" method="post" action="${BASE}/product/${p[0]}/review"><textarea name="text" placeholder="Sharh yozing"></textarea><button>Sharh qoldirish</button></form>
        <script>function addToCart(id, price){const c=JSON.parse(localStorage.cart||'[]');c.push({id,price,qty:1});localStorage.cart=JSON.stringify(c);alert('Savatga qo\'shildi');}</script>`,
      ),
    );
  });

  r.post('/product/:id/review', (req, res) => {
    const id = Number(req.params.id);
    // VULNERABLE: stored and later rendered without encoding.
    (reviews[id] ??= []).push({ by: user.name, text: String(req.body.text ?? '').slice(0, 2000) });
    res.redirect(`${BASE}/product/${id}`);
  });

  r.get('/orders', (_req, res) => {
    res.send(
      P('Buyurtmalarim', `<div class="card"><table><tr><th>#</th><th>Mahsulot</th><th>Jami</th></tr>${user.orders
        .map((id) => `<tr><td><a href="${BASE}/orders/${id}">${id}</a></td><td>${esc(orders[id].item)}</td><td>$${orders[id].total}</td></tr>`)
        .join('')}</table></div>`),
    );
  });

  r.get('/orders/:id', (req, res) => {
    // VULNERABLE: no ownership check (IDOR).
    const o = orders[req.params.id];
    if (!o) return res.status(404).send(P('Topilmadi', '<p>Buyurtma topilmadi</p>'));
    res.send(P(`Buyurtma ${o.id}`, `<div class="card"><h2>Buyurtma #${o.id}</h2><p>Mijoz: ${esc(o.owner)}</p><p>Mahsulot: ${esc(o.item)}</p><p>Jami: $${o.total}</p><p>Izoh: ${esc(o.note)}</p></div>`));
  });

  r.get('/cart', (_req, res) => {
    res.send(
      P(
        'To\'lov',
        `<div class="card"><h2>Savatingiz</h2><div id="cart"></div><button onclick="checkout()">To'lash</button><button onclick="localStorage.cart='[]';location.reload()" style="background:#6b7280">Tozalash</button><div id="out" style="margin-top:10px"></div></div>
        <script>
        const cart=JSON.parse(localStorage.cart||'[]');
        document.getElementById('cart').innerHTML=cart.length?cart.map(i=>'<p>Mahsulot #'+i.id+' × '+i.qty+' — $'+i.price+'</p>').join(''):'<p class="muted">Savat bo\'sh</p>';
        async function checkout(){const r=await fetch('${BASE}/api/checkout',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:cart})});const d=await r.json();document.getElementById('out').innerHTML='<div class="'+(r.ok?'ok':'err')+'">'+d.message+'</div>';if(r.ok)localStorage.cart='[]';}
        </script>`,
      ),
    );
  });

  r.post('/api/checkout', (req, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!items.length) return res.status(400).json({ message: 'Savat bo\'sh' });
    // VULNERABLE: trusts client-supplied price and quantity.
    const total = items.reduce((s, i) => s + Number(i.price) * Number(i.qty), 0);
    if (!Number.isFinite(total)) return res.status(400).json({ message: 'Savat noto\'g\'ri' });
    if (total > user.balance) return res.status(402).json({ message: `Mablag' yetarli emas: jami $${total}, hamyonda $${user.balance}` });
    user.balance -= total;
    const id = 1005 + user.orders.length;
    const names = items.map((i) => (db.exec('SELECT name FROM products WHERE id=' + Number(i.id))[0]?.values?.[0]?.[0]) ?? 'Noma\'lum');
    orders[id] = { id, owner: 'student', item: names.join(', '), total, note: '' };
    user.orders.push(id);
    const poster = items.some((i) => Number(i.id) === 99 && Number(i.qty) > 0);
    res.json({ message: `#${id} buyurtma qabul qilindi. $${total} yechildi.` + (poster ? ` Golden Flag Poster sertifikatingiz: ${flag('shop-logic')}` : '') });
  });

  return r;
}
