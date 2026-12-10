import express from 'express';
import path from 'node:path';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function cookies(req) {
  const out = {};
  for (const p of (req.headers.cookie || '').split(';')) {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  }
  return out;
}

/** Detects markup that a browser would execute — used by simulated "moderator bots". */
export const looksActive = (s) => /<script\b|\bon[a-z]+\s*=|javascript:|<iframe\b|<svg\b|<img\b[^>]*\bsrc\s*=/i.test(String(s));

export function newRouter() {
  const r = express.Router();
  r.use(express.urlencoded({ extended: false, limit: '100kb' }));
  r.use(express.json({ limit: '2mb' }));
  return r;
}

/** Virtual filesystem — traversal labs never touch the real disk. */
export function vfs(files) {
  return {
    read(p) {
      const n = path.posix.normalize(p);
      return Object.prototype.hasOwnProperty.call(files, n) ? files[n] : null;
    },
    list(dir) {
      const d = path.posix.normalize(dir).replace(/\/$/, '') + '/';
      return Object.keys(files).filter((f) => f.startsWith(d) && !f.slice(d.length).includes('/')).map((f) => f.slice(d.length));
    },
    write(p, v) {
      files[path.posix.normalize(p)] = v;
    },
  };
}

export function page(title, BASE, body, { brand = title, nav = [] } = {}) {
  return `<!doctype html><html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#f6f7fb;color:#1f2937}
header{background:#111827;color:#fff;padding:14px 24px;display:flex;gap:20px;align-items:center;flex-wrap:wrap}
header b{font-size:18px;margin-right:auto}header a{color:#c7d2fe;text-decoration:none;font-size:14px}
main{max-width:960px;margin:24px auto;padding:0 16px}.card{background:#fff;border:1px solid #e5e7eb;border-radius:10px;padding:16px;margin-bottom:14px}
input,textarea,select{width:100%;padding:8px 10px;border:1px solid #d1d5db;border-radius:6px;font:inherit;margin:4px 0 10px}
button{background:#4f46e5;color:#fff;border:0;border-radius:6px;padding:8px 14px;font:inherit;cursor:pointer}
table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid #eee;text-align:left}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}.muted{color:#6b7280;font-size:13px}
.err{background:#fef2f2;color:#991b1b;padding:10px;border-radius:6px;white-space:pre-wrap;font-family:monospace;font-size:13px}
.ok{background:#ecfdf5;color:#065f46;padding:10px;border-radius:6px}code,pre{background:#f3f4f6;padding:2px 5px;border-radius:4px}
pre{padding:10px;overflow:auto}
</style></head><body><header><b>${esc(brand)}</b>${nav.map(([h, t]) => `<a href="${BASE}${h}">${esc(t)}</a>`).join('')}</header><main>${body}</main>
<footer class="muted" style="text-align:center;padding:20px">CyberArena o'quv labi — ataylab zaif qilingan · izolyatsiyalangan sessiya</footer></body></html>`;
}
