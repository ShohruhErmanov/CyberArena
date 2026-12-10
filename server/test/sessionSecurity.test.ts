// Sessiya va CSRF himoya funksiyalari haqiqatan ishlashini isbotlovchi testlar (faqat sintetik ma'lumot).
import { describe, expect, it } from 'vitest';
import {
  type LabSession,
  assessCookie,
  cookieSentCrossSite,
  csrfTokenFor,
  logout,
  newSession,
  rotateSession,
  serializeCookie,
  SECURE_SESSION_COOKIE,
  validateRequest,
} from '../src/lib/sessionSecurity.js';

const ORIGIN = 'https://bank.lab.local';
const HOUR = 3600_000;
function setup() {
  const store = new Map<string, LabSession>();
  const s = newSession(HOUR);
  store.set(s.id, s);
  const ok = { method: 'POST', path: '/transfer', origin: ORIGIN, sessionId: s.id, csrfToken: csrfTokenFor(s) };
  return { store, s, ok, cfg: { trustedOrigins: [ORIGIN] } };
}

describe('SameSite rules', () => {
  const x = (method: string, top: boolean) => ({ crossSite: true, method, topLevelNavigation: top, secure: true });
  it('Strict never sends cross-site', () => {
    expect(cookieSentCrossSite('Strict', x('GET', true))).toBe(false);
    expect(cookieSentCrossSite('Strict', x('POST', true))).toBe(false);
  });
  it('Lax sends only on top-level safe navigation', () => {
    expect(cookieSentCrossSite('Lax', x('GET', true))).toBe(true);
    expect(cookieSentCrossSite('Lax', x('POST', true))).toBe(false);
    expect(cookieSentCrossSite('Lax', x('GET', false))).toBe(false);
  });
  it('None sends cross-site only with Secure', () => {
    expect(cookieSentCrossSite('None', x('POST', false))).toBe(true);
    expect(cookieSentCrossSite('None', { ...x('POST', false), secure: false })).toBe(false);
  });
  it('same-site requests always carry the cookie', () => {
    expect(cookieSentCrossSite('Strict', { crossSite: false, method: 'POST', topLevelNavigation: false, secure: true })).toBe(true);
  });
});

describe('request validation chain', () => {
  it('accepts a fully valid request', () => {
    const { store, ok, cfg } = setup();
    expect(validateRequest(ok, store, cfg)).toMatchObject({ accepted: true, status: 200 });
  });
  it('lets safe methods through without state-change checks', () => {
    const { store, cfg } = setup();
    expect(validateRequest({ method: 'GET', path: '/balance' }, store, cfg).accepted).toBe(true);
  });
  it('rejects missing and mismatched tokens with 403', () => {
    const { store, ok, cfg } = setup();
    expect(validateRequest({ ...ok, csrfToken: null }, store, cfg).status).toBe(403);
    expect(validateRequest({ ...ok, csrfToken: '0'.repeat(32) }, store, cfg).status).toBe(403);
    expect(validateRequest({ ...ok, csrfToken: 'short' }, store, cfg).status).toBe(403);
  });
  it('token from another session does not validate', () => {
    const { store, ok, cfg } = setup();
    const other = newSession(HOUR);
    store.set(other.id, other);
    expect(validateRequest({ ...ok, csrfToken: csrfTokenFor(other) }, store, cfg).status).toBe(403);
  });
  it('rejects untrusted or absent origin, falls back to Referer', () => {
    const { store, ok, cfg } = setup();
    expect(validateRequest({ ...ok, origin: 'https://boshqa-sayt.lab.local' }, store, cfg).status).toBe(403);
    expect(validateRequest({ ...ok, origin: 'https://bank.lab.local.boshqa-sayt.lab.local' }, store, cfg).status).toBe(403);
    expect(validateRequest({ ...ok, origin: null, referer: null }, store, cfg).status).toBe(403);
    expect(validateRequest({ ...ok, origin: null, referer: `${ORIGIN}/transfer` }, store, cfg).status).toBe(200);
  });
  it('rejects expired, revoked and unknown sessions with 401', () => {
    const { store, s, ok, cfg } = setup();
    expect(validateRequest(ok, store, { ...cfg, now: s.expiresAt + 1 }).status).toBe(401);
    logout(store, s.id);
    expect(validateRequest(ok, store, cfg).status).toBe(401);
    expect(validateRequest({ ...ok, sessionId: 'sess_unknown' }, store, cfg).status).toBe(401);
  });
});

describe('session rotation (fixation defense)', () => {
  it('issues a new id and invalidates the old one', () => {
    const { store, s, ok, cfg } = setup();
    const n = rotateSession(store, s.id, HOUR);
    expect(n.id).not.toBe(s.id);
    expect(store.has(s.id)).toBe(false);
    expect(validateRequest(ok, store, cfg).status).toBe(401);
    expect(validateRequest({ ...ok, sessionId: n.id, csrfToken: csrfTokenFor(n) }, store, cfg).status).toBe(200);
  });
  it('session ids are unpredictable and unique', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newSession(HOUR).id));
    expect(ids.size).toBe(200);
  });
});

describe('cookie configuration', () => {
  it('recommended session cookie is HttpOnly, Secure, SameSite=Lax', () => {
    const h = serializeCookie('session', 'x', SECURE_SESSION_COOKIE);
    expect(h).toContain('HttpOnly');
    expect(h).toContain('Secure');
    expect(h).toContain('SameSite=Lax');
    expect(h).toContain('Max-Age=3600');
  });
  it('grades the three inspector samples', () => {
    expect(assessCookie({ secure: false, httpOnly: false, sameSite: 'None' }).level).toBe('zaif');
    expect(assessCookie({ secure: true, httpOnly: true, sameSite: 'Lax' })).toEqual({ level: 'yaxshi', issues: [] });
    expect(assessCookie({ secure: true, httpOnly: true, sameSite: 'Strict' }).issues).toHaveLength(0);
  });
});
