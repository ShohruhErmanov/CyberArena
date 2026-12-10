import { newRouter, page, esc } from '../lib.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export default async function vulnbank({ BASE, flag }) {
  const accounts = { student: { balance: 100, email: 'student@bank.lab' }, alice: { balance: 5000 }, bob: { balance: 2500 } };
  const voucher = { code: 'WELCOME50', value: 50, used: false };
  let redemptions = 0;
  const log = [];
  const nav = [['/', 'Hisob'], ['/transfer', 'O\'tkazma'], ['/vouchers', 'Vaucherlar'], ['/settings', 'Sozlamalar']];
  const P = (t, b) => page(t, BASE, b, { brand: 'VulnBank', nav });
  const me = accounts.student;
  const r = newRouter();

  r.get('/', (req, res) => {
    const rich = me.balance >= 10000;
    res.send(
      P('Hisob', `${req.query.m ? `<div class="ok">${esc(req.query.m)}</div>` : ''}${req.query.e ? `<div class="err">${esc(req.query.e)}</div>` : ''}
      <div class="card"><h2>Balans: ${me.balance.toLocaleString()} kredit</h2><p class="muted">Hisob egasi: student · ${esc(me.email)}</p>
      ${rich ? `<p class="ok">Premium daraja ochildi! Sertifikat: ${flag('bank-logic')}</p>` : ''}
      ${redemptions >= 2 ? `<p class="ok">Vaucher auditida anomaliya: ${flag('bank-race')}</p>` : ''}</div>
      <div class="card"><h3>Amallar tarixi</h3>${log.slice(-10).reverse().map((l) => `<p class="muted">${esc(l)}</p>`).join('') || '<p class="muted">Amallar yo\'q</p>'}</div>`),
    );
  });

  r.get('/transfer', (_req, res) =>
    res.send(P('O\'tkazma', `<form class="card" method="post" action="${BASE}/transfer"><label>Kimga</label><select name="to"><option>alice</option><option>bob</option></select><label>Summa</label><input name="amount" type="number"><button>Yuborish</button></form>`)),
  );
  r.post('/transfer', (req, res) => {
    const to = accounts[req.body.to];
    const amount = Number(req.body.amount);
    if (!to || req.body.to === 'student' || !Number.isFinite(amount)) return res.redirect(`${BASE}/?e=${encodeURIComponent('O\'tkazma noto\'g\'ri')}`);
    // VULNERABLE: sign of the amount is never validated.
    if (amount > me.balance) return res.redirect(`${BASE}/?e=${encodeURIComponent('Mablag\' yetarli emas')}`);
    me.balance -= amount;
    to.balance += amount;
    log.push(`O'tkazma ${amount} → ${req.body.to}`);
    res.redirect(`${BASE}/?m=${encodeURIComponent('O\'tkazma bajarildi')}`);
  });

  r.get('/vouchers', (_req, res) =>
    res.send(P('Vaucherlar', `<div class="card"><p>Yangi mijozlar <code>WELCOME50</code> vaucherini oladi (bir marta ishlatiladi).</p><form method="post" action="${BASE}/vouchers/redeem"><input name="code" value="WELCOME50"><button>Ishlatish</button></form></div>`)),
  );
  r.post('/vouchers/redeem', async (req, res) => {
    if (String(req.body.code).toUpperCase() !== voucher.code) return res.redirect(`${BASE}/?e=${encodeURIComponent('Noma\'lum vaucher')}`);
    // VULNERABLE: check-then-act with slow I/O in between (TOCTOU race).
    if (voucher.used) return res.redirect(`${BASE}/?e=${encodeURIComponent('Vaucher allaqachon ishlatilgan')}`);
    await sleep(600); // "fraud check" call to a slow service
    voucher.used = true;
    me.balance += voucher.value;
    redemptions += 1;
    log.push(`Vaucher ishlatildi +${voucher.value}`);
    res.redirect(`${BASE}/?m=${encodeURIComponent('Vaucher ishlatildi')}`);
  });

  r.get('/settings', (_req, res) =>
    res.send(P('Sozlamalar', `<form class="card" method="post" action="${BASE}/settings/email"><label>Email</label><input name="email" value="${esc(me.email)}"><button>Yangilash</button></form>`)),
  );
  // VULNERABLE (bug bounty finding): no CSRF token on a state-changing request.
  r.post('/settings/email', (req, res) => {
    me.email = String(req.body.email || '').slice(0, 100);
    log.push('Email o\'zgartirildi');
    res.redirect(`${BASE}/?m=${encodeURIComponent('Email yangilandi')}`);
  });

  return r;
}
