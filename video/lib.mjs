import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const DIR = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(DIR, '..');
export const BASE = process.env.VIDEO_BASE ?? 'http://127.0.0.1:8090';
export const VIEW = { width: 1600, height: 900 };

/** Ovozli o'qish tezligi (so'z/soniya) — haqiqiy audio bo'lmaganda taxmin uchun. */
export const WPS = 2.0;

export function readEnv(file = path.join(ROOT, '.env.docker')) {
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

const STATE = path.join(DIR, '.state.json');
export const loadState = () => (fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {});
export const saveState = (s) => fs.writeFileSync(STATE, JSON.stringify(s, null, 2));

export async function api(p, { method = 'GET', body, token } = {}) {
  const r = await fetch(`${BASE}/api${p}`, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  return { status: r.status, data };
}

export async function login(loginName, password) {
  const r = await api('/auth/login', { method: 'POST', body: { login: loginName, password } });
  if (r.status !== 200) throw new Error(`login ${loginName}: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data.token;
}

export function psql(sql) {
  return execFileSync('docker', ['exec', 'cyberarena-prod-postgres-1', 'psql', '-U', 'cyberarena', '-d', 'cyberarena', '-tAc', sql], { encoding: 'utf8' });
}

export const words = (s) => s.trim().split(/\s+/).filter(Boolean).length;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function audioDuration(file) {
  if (!fs.existsSync(file)) return null;
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return Number(out.trim());
}

/** Har bir sahifaga qo'shiladi: soxta kursor, bosish to'lqini va ajratib ko'rsatish ramkasi. */
export const OVERLAY_SCRIPT = `
(() => {
  const init = () => {
    document.documentElement.setAttribute('spellcheck', 'false');
    if (document.getElementById('__vcur')) return;
    const st = document.createElement('style');
    st.textContent = \`
      #__vcur{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;transition:transform .65s cubic-bezier(.22,.8,.3,1);transform:translate(800px,450px)}
      #__vcur svg{filter:drop-shadow(0 2px 4px rgba(0,0,0,.6))}
      #__vring{position:fixed;z-index:2147483646;pointer-events:none;border:3px solid #34d399;border-radius:12px;box-shadow:0 0 0 6px rgba(52,211,153,.18),0 0 30px rgba(52,211,153,.45);opacity:0;transition:all .45s ease}
      .__vripple{position:fixed;z-index:2147483646;pointer-events:none;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:rgba(168,85,247,.55);animation:__vr .6s ease-out forwards}
      @keyframes __vr{to{transform:scale(4.5);opacity:0}}\`;
    document.documentElement.appendChild(st);
    const c = document.createElement('div');
    c.id = '__vcur';
    c.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2l16 10-7 1.5L9.5 21z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    document.documentElement.appendChild(c);
    const r = document.createElement('div');
    r.id = '__vring';
    document.documentElement.appendChild(r);
  };
  window.__vInit = init;
  window.__vMove = (x, y) => { init(); document.getElementById('__vcur').style.transform = 'translate(' + (x - 4) + 'px,' + (y - 2) + 'px)'; };
  window.__vRing = (b) => { init(); const r = document.getElementById('__vring'); if (!b) { r.style.opacity = 0; return; }
    Object.assign(r.style, { left: (b.x - 6) + 'px', top: (b.y - 6) + 'px', width: (b.width + 12) + 'px', height: (b.height + 12) + 'px', opacity: 1 }); };
  window.__vRipple = (x, y) => { const d = document.createElement('div'); d.className = '__vripple'; d.style.left = x + 'px'; d.style.top = y + 'px'; document.documentElement.appendChild(d); setTimeout(() => d.remove(), 700); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
`;

/** Sahifa ustidagi qulay amallar: kursorni olib borish, bosish, yozish. */
export function ui(page) {
  const box = async (loc) => {
    await loc.scrollIntoViewIfNeeded().catch(() => {});
    await sleep(250);
    return loc.boundingBox();
  };
  const self = {
    async point(loc, ms = 900) {
      const b = await box(loc);
      if (!b) return;
      await page.evaluate(([x, y, bb]) => { window.__vMove(x, y); window.__vRing(bb); }, [b.x + b.width / 2, b.y + b.height / 2, b]);
      await sleep(ms);
    },
    async unring() {
      await page.evaluate(() => window.__vRing(null)).catch(() => {});
    },
    async click(loc, { ring = true } = {}) {
      const b = await box(loc);
      if (b) {
        await page.evaluate(([x, y, bb, ring]) => { window.__vMove(x, y); if (ring) window.__vRing(bb); }, [b.x + b.width / 2, b.y + b.height / 2, b, ring]);
        await sleep(750);
        await page.evaluate(([x, y]) => window.__vRipple(x, y), [b.x + b.width / 2, b.y + b.height / 2]);
      }
      await loc.click();
      await sleep(200);
      await self.unring();
    },
    async type(loc, text, delay = 55) {
      await self.click(loc, { ring: true });
      await loc.pressSequentially(text, { delay });
      await self.unring();
    },
    async select(loc, value) {
      await self.point(loc, 600);
      await loc.selectOption(value);
      await sleep(300);
      await self.unring();
    },
    async scroll(y) {
      await page.evaluate((y) => {
        const m = document.querySelector('main') ?? document.scrollingElement;
        m.scrollTo({ top: y, behavior: 'smooth' });
      }, y);
      await sleep(700);
    },
  };
  return self;
}

/** Brend uslubidagi slayd (titul, qadamlar, manzil kartochkasi). */
export function cardHtml({ kicker = '', title = '', subtitle = '', steps = [], big = '', note = '' }) {
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  return `<!doctype html><html lang="uz"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&family=JetBrains+Mono:wght@600&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}body{width:100vw;height:100vh;overflow:hidden;font-family:Inter,system-ui,sans-serif;color:#e2e8f0;
background:radial-gradient(900px 500px at 10% -10%,rgba(168,85,247,.28),transparent 60%),radial-gradient(800px 500px at 110% 110%,rgba(16,185,129,.18),transparent 60%),#050816;
display:flex;align-items:center;justify-content:center}
.grid{position:fixed;inset:0;background-image:linear-gradient(rgba(148,163,184,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(148,163,184,.06) 1px,transparent 1px);background-size:40px 40px;mask-image:radial-gradient(circle at center,#000 30%,transparent 75%)}
.wrap{position:relative;max-width:1180px;width:100%;padding:0 60px}
.logo{display:flex;align-items:center;gap:14px;margin-bottom:34px;animation:up .6s both}
.logo i{width:52px;height:52px;border-radius:14px;background:linear-gradient(135deg,#a855f7,#10b981);display:grid;place-items:center;font-style:normal;font-size:26px;color:#050816;font-weight:800}
.logo b{font-size:22px;letter-spacing:.02em;color:#fff}.logo small{display:block;font-size:12px;letter-spacing:.3em;color:#64748b;text-transform:uppercase}
.kicker{font-size:18px;font-weight:700;letter-spacing:.3em;text-transform:uppercase;color:#34d399;animation:up .6s .1s both}
h1{font-size:64px;line-height:1.08;font-weight:800;margin-top:14px;color:#fff;animation:up .6s .2s both}
h1 span{background:linear-gradient(90deg,#c084fc,#34d399);-webkit-background-clip:text;color:transparent}
.sub{font-size:24px;color:#94a3b8;margin-top:18px;max-width:900px;line-height:1.5;animation:up .6s .3s both}
.steps{margin-top:40px;display:grid;gap:16px}
.step{display:flex;gap:20px;align-items:center;padding:20px 24px;border-radius:18px;background:linear-gradient(180deg,rgba(19,26,58,.85),rgba(14,20,48,.85));border:1px solid rgba(148,163,184,.12);font-size:24px;opacity:0;animation:up .6s both}
.step em{font-style:normal;flex:none;width:46px;height:46px;border-radius:12px;display:grid;place-items:center;background:rgba(168,85,247,.2);color:#d8b4fe;font-weight:800;font-size:22px}
.big{margin-top:38px;display:inline-block;font-family:'JetBrains Mono',monospace;font-size:46px;padding:20px 34px;border-radius:18px;background:#0e1430;border:2px solid rgba(52,211,153,.5);color:#fff;box-shadow:0 0 40px rgba(16,185,129,.2);animation:up .6s .4s both}
.note{margin-top:26px;font-size:20px;color:#fbbf24;animation:up .6s .6s both}
@keyframes up{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
</style></head><body><div class="grid"></div><div class="wrap">
<div class="logo"><i>⛨</i><div><b>CYBERARENA</b><small>IT Live Academy</small></div></div>
${kicker ? `<div class="kicker">${esc(kicker)}</div>` : ''}
${title ? `<h1>${title}</h1>` : ''}
${subtitle ? `<p class="sub">${esc(subtitle)}</p>` : ''}
${big ? `<div class="big">${esc(big)}</div>` : ''}
${steps.length ? `<div class="steps">${steps.map((s, i) => `<div class="step" style="animation-delay:${0.4 + i * 0.35}s"><em>${i + 1}</em><span>${esc(s)}</span></div>`).join('')}</div>` : ''}
${note ? `<p class="note">${esc(note)}</p>` : ''}
</div></body></html>`;
}
