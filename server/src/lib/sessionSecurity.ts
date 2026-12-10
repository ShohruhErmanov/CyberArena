// Sessiya va CSRF himoyasi bo'yicha haqiqiy, sof funksiyalar.
// VulnCSRF labidagi so'rov inspektori, SameSite jadvali va sessiya vizualizatsiyasi aynan shularni
// ishlatadi, testlar esa himoya haqiqatan ishlashini isbotlaydi. Platformaning o'z cookie'lari bu
// fayl tomonidan o'zgartirilmaydi.
import crypto from 'node:crypto';

export type SameSite = 'Strict' | 'Lax' | 'None';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Brauzer cookie'ni saytlararo so'rovga qo'shadimi (SameSite qoidalari, soddalashtirilgan). */
export function cookieSentCrossSite(sameSite: SameSite, opts: { crossSite: boolean; method: string; topLevelNavigation: boolean; secure: boolean }): boolean {
  if (!opts.crossSite) return true; // bir xil sayt — doim yuboriladi
  if (sameSite === 'Strict') return false;
  if (sameSite === 'Lax') return opts.topLevelNavigation && SAFE_METHODS.has(opts.method.toUpperCase());
  return opts.secure; // None — faqat Secure bilan qabul qilinadi
}

export interface LabSession {
  id: string;
  csrfSecret: string;
  expiresAt: number;
  revoked?: boolean;
}

export function newSessionId() {
  return 'sess_' + crypto.randomBytes(9).toString('hex');
}
export function newSession(ttlMs: number, now = Date.now()): LabSession {
  return { id: newSessionId(), csrfSecret: crypto.randomBytes(16).toString('hex'), expiresAt: now + ttlMs };
}

/** Synchronizer token: sessiya siriga bog'langan HMAC. */
export function csrfTokenFor(session: LabSession) {
  return crypto.createHmac('sha256', session.csrfSecret).update(session.id).digest('hex').slice(0, 32);
}

function safeEq(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const originOf = (v?: string | null) => {
  if (!v) return null;
  try {
    return new URL(v).origin;
  } catch {
    return null;
  }
};

export interface RequestMeta {
  method: string;
  path: string;
  origin?: string | null;
  referer?: string | null;
  sessionId?: string | null;
  csrfToken?: string | null;
}
export interface Check {
  name: string;
  ok: boolean;
  detail: string;
}
export interface ValidationResult {
  accepted: boolean;
  status: number;
  checks: Check[];
}

/**
 * Holatni o'zgartiruvchi so'rovni tekshirish (chuqur himoya):
 * 1) sessiya mavjud, muddati o'tmagan, bekor qilinmagan;
 * 2) Origin ishonchli (yo'q bo'lsa — Referer kelib chiqishi);
 * 3) CSRF token sessiyaga mos.
 */
export function validateRequest(meta: RequestMeta, store: Map<string, LabSession>, cfg: { trustedOrigins: string[]; now?: number }): ValidationResult {
  const now = cfg.now ?? Date.now();
  const checks: Check[] = [];
  if (SAFE_METHODS.has(meta.method.toUpperCase())) {
    checks.push({ name: 'Usul', ok: true, detail: `${meta.method} — xavfsiz usul, holatni o'zgartirmaydi.` });
    return { accepted: true, status: 200, checks };
  }
  checks.push({ name: 'Usul', ok: true, detail: `${meta.method} — holatni o'zgartiruvchi so'rov, himoya talab qilinadi.` });

  const s = meta.sessionId ? store.get(meta.sessionId) : undefined;
  if (!s) {
    checks.push({ name: 'Sessiya', ok: false, detail: "Sessiya topilmadi (yo'q yoki aylantirilgan eski identifikator)." });
    return { accepted: false, status: 401, checks };
  }
  if (s.revoked) {
    checks.push({ name: 'Sessiya', ok: false, detail: 'Sessiya bekor qilingan (logout).' });
    return { accepted: false, status: 401, checks };
  }
  if (s.expiresAt <= now) {
    checks.push({ name: 'Sessiya', ok: false, detail: "Sessiya muddati tugagan." });
    return { accepted: false, status: 401, checks };
  }
  checks.push({ name: 'Sessiya', ok: true, detail: 'Faol sessiya.' });

  const origin = originOf(meta.origin) ?? originOf(meta.referer);
  const source = originOf(meta.origin) ? 'Origin' : originOf(meta.referer) ? 'Referer' : null;
  if (!origin || !cfg.trustedOrigins.includes(origin)) {
    checks.push({ name: 'Kelib chiqish', ok: false, detail: origin ? `${source}: ${origin} — ishonchli ro'yxatda yo'q.` : "Origin ham, Referer ham yo'q — so'rov rad etiladi." });
    return { accepted: false, status: 403, checks };
  }
  checks.push({ name: 'Kelib chiqish', ok: true, detail: `${source}: ${origin} — ishonchli.` });

  if (!meta.csrfToken) {
    checks.push({ name: 'CSRF token', ok: false, detail: "Token yuborilmagan." });
    return { accepted: false, status: 403, checks };
  }
  if (!safeEq(meta.csrfToken, csrfTokenFor(s))) {
    checks.push({ name: 'CSRF token', ok: false, detail: 'Token sessiyaga mos emas.' });
    return { accepted: false, status: 403, checks };
  }
  checks.push({ name: 'CSRF token', ok: true, detail: 'Token sessiyaga mos.' });
  return { accepted: true, status: 200, checks };
}

/** Autentifikatsiyadan keyin sessiya identifikatorini almashtirish (fixation himoyasi). */
export function rotateSession(store: Map<string, LabSession>, oldId: string, ttlMs: number, now = Date.now()): LabSession {
  store.delete(oldId);
  const s = newSession(ttlMs, now);
  store.set(s.id, s);
  return s;
}
export function logout(store: Map<string, LabSession>, id: string) {
  const s = store.get(id);
  if (s) s.revoked = true;
}

export interface CookieOptions {
  httpOnly: boolean;
  secure: boolean;
  sameSite: SameSite;
  path: string;
  maxAgeSec?: number;
}
/** Tavsiya etilgan sessiya cookie sozlamalari. */
export const SECURE_SESSION_COOKIE: CookieOptions = { httpOnly: true, secure: true, sameSite: 'Lax', path: '/', maxAgeSec: 3600 };

export function serializeCookie(name: string, value: string, o: CookieOptions) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${o.path}`];
  if (o.maxAgeSec) parts.push(`Max-Age=${o.maxAgeSec}`);
  if (o.httpOnly) parts.push('HttpOnly');
  if (o.secure) parts.push('Secure');
  parts.push(`SameSite=${o.sameSite}`);
  return parts.join('; ');
}

/** Cookie atributlarining xavfsizlik bahosi. */
export function assessCookie(o: Pick<CookieOptions, 'httpOnly' | 'secure' | 'sameSite'>) {
  const issues: string[] = [];
  if (!o.httpOnly) issues.push("HttpOnly yo'q — JavaScript cookie'ni o'qiy oladi (XSS bo'lsa sessiya xavf ostida).");
  if (!o.secure) issues.push("Secure yo'q — cookie shifrlanmagan HTTP orqali ham yuboriladi.");
  if (o.sameSite === 'None') issues.push('SameSite=None — cookie saytlararo so\'rovlarga ham qo\'shiladi (CSRF xavfi).');
  const level = issues.length === 0 ? 'yaxshi' : issues.length === 1 ? "o'rtacha" : 'zaif';
  return { level, issues };
}
