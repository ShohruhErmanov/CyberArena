import http from 'node:http';
import jwt from 'jsonwebtoken';
import { prisma } from './lib/prisma.js';
import { config } from './config.js';
import { gatewayBase } from './services/labs.js';

/**
 * Lab gateway. Runs on its own port (separate origin from the platform) so
 * script running inside a vulnerable lab can never read platform storage.
 * Every request is verified server-side against an active LabSession owned by the user.
 */
const cookieName = (sid: string) => `ca_lab_${sid}`;
const sessionCache = new Map<string, { ok: boolean; host: string; port: number; userId: string; exp: number }>();

function parseCookies(h?: string) {
  const out: Record<string, string> = {};
  for (const part of (h ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

async function loadSession(sid: string) {
  const c = sessionCache.get(sid);
  if (c && c.exp > Date.now()) return c;
  const s = await prisma.labSession.findUnique({ where: { id: sid } });
  const ok = !!s && s.status === 'RUNNING' && s.expiresAt > new Date() && !!s.targetHost && !!s.targetPort;
  const v = { ok, host: s?.targetHost ?? '', port: s?.targetPort ?? 0, userId: s?.userId ?? '', exp: Date.now() + 5000 };
  sessionCache.set(sid, v);
  return v;
}

function deny(res: http.ServerResponse, code: number, msg: string) {
  res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(`<!doctype html><html lang="uz"><meta charset="utf-8"><body style="font-family:sans-serif;background:#0b1020;color:#cbd5e1;padding:40px"><h2>CyberArena lab shlyuzi</h2><p>${msg}</p></body>`);
}

export function createGateway() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://gateway');
      const m = url.pathname.match(/^\/s\/([a-z0-9]{20,40})(\/.*)?$/);
      if (url.pathname === '/health') return res.end('ok');
      if (!m) return deny(res, 404, "Noma'lum lab manzili.");
      const sid = m[1];
      const rest = m[2] ?? '/';
      const sess = await loadSession(sid);
      if (!sess.ok) return deny(res, 410, "Bu lab sessiyasi faol emas. Uni CyberArena'dan qayta ishga tushiring.");

      if (rest === '/__enter') {
        const t = url.searchParams.get('t') ?? '';
        let p: jwt.JwtPayload;
        try {
          p = jwt.verify(t, config.gatewaySecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
        } catch {
          return deny(res, 401, "Lab havolasining muddati tugagan. Labni CyberArena'dan qayta oching.");
        }
        if (p.typ !== 'lab-entry' || p.sid !== sid || p.sub !== sess.userId) return deny(res, 403, "Kirish rad etildi.");
        const cookieTok = jwt.sign({ sid, sub: sess.userId, typ: 'lab-cookie' }, config.gatewaySecret, { expiresIn: '6h', algorithm: 'HS256' });
        res.writeHead(302, {
          'set-cookie': `${cookieName(sid)}=${cookieTok}; Path=/s/${sid}/; HttpOnly; SameSite=Lax${gatewayBase().startsWith('https:') ? '; Secure' : ''}`,
          location: `/s/${sid}/`,
          'cache-control': 'no-store',
        });
        return res.end();
      }

      const cookies = parseCookies(req.headers.cookie);
      try {
        const p = jwt.verify(cookies[cookieName(sid)] ?? '', config.gatewaySecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
        if (p.typ !== 'lab-cookie' || p.sid !== sid || p.sub !== sess.userId) throw new Error('mismatch');
      } catch {
        return deny(res, 401, "Bu lab sessiyasiga ruxsatingiz yo'q. Uni CyberArena'dan oching.");
      }

      // Forward to the isolated lab target, removing the gateway credential.
      const fwdCookies = Object.entries(cookies)
        .filter(([k]) => !k.startsWith('ca_lab_'))
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join('; ');
      const headers = { ...req.headers, host: `${sess.host}:${sess.port}` } as http.OutgoingHttpHeaders;
      if (fwdCookies) headers.cookie = fwdCookies;
      else delete headers.cookie;
      headers['x-forwarded-for'] = req.socket.remoteAddress ?? '';
      const upstream = http.request({ host: sess.host, port: sess.port, method: req.method, path: url.pathname + url.search, headers }, (up) => {
        res.writeHead(up.statusCode ?? 502, up.headers);
        up.pipe(res);
      });
      upstream.setTimeout(30000, () => upstream.destroy(new Error('timeout')));
      upstream.on('error', () => {
        if (!res.headersSent) deny(res, 502, "Lab ishga tushmoqda yoki qayta tiklandi. Birozdan keyin sahifani yangilang.");
        else res.end();
      });
      req.pipe(upstream);
    } catch (e) {
      console.error('gateway', e);
      if (!res.headersSent) deny(res, 500, 'Shlyuz xatosi.');
    }
  });
}

export function invalidateGatewaySession(sid: string) {
  sessionCache.delete(sid);
}
