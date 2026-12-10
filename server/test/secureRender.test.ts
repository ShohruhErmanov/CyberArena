// Xavfsiz chiqarish testlari: ekranlash ishonchsiz matnni ma'lumot sifatida saqlaydi,
// URL sxemasi tekshiruvi xavfli sxemalarni rad etadi. Hech qanday skript bajarilmaydi.
import { describe, expect, it } from 'vitest';
import { escapeHtml, looksActive, safeHref } from '../src/lib/outputSafety.js';

describe('HTML escaping treats untrusted text as data', () => {
  it('neutralises tag boundaries so markup cannot activate', () => {
    expect(escapeHtml('<b>hi</b>')).toBe('&lt;b&gt;hi&lt;/b&gt;');
    expect(escapeHtml('<img src=x onerror=y>')).not.toContain('<img');
    expect(escapeHtml('a < b && c > d')).toBe('a &lt; b &amp;&amp; c &gt; d');
  });

  it('is idempotent-safe for plain text (no false changes beyond the five chars)', () => {
    expect(escapeHtml("O'Brien & Co")).toBe('O&#39;Brien &amp; Co');
    expect(escapeHtml('oddiy matn 123')).toBe('oddiy matn 123');
  });

  it('escaped output contains no live angle-bracket tag', () => {
    const payloads = ['<script>x</script>', '<svg onload=x>', '<iframe src=x>'];
    for (const p of payloads) expect(/<[a-z]/i.test(escapeHtml(p))).toBe(false);
  });
});

describe('active-content detection (used only for the educational indicator)', () => {
  it('flags markup that a browser would execute', () => {
    expect(looksActive('<script>alert(1)</script>')).toBe(true);
    expect(looksActive('<img src=x onerror=foo>')).toBe(true);
    expect(looksActive('<a href="javascript:foo">x</a>')).toBe(true);
    expect(looksActive('<svg onload=foo>')).toBe(true);
  });
  it('does not flag harmless text or inert markup', () => {
    expect(looksActive('Juda foydali, rahmat!')).toBe(false);
    expect(looksActive('<b>qalin</b>')).toBe(false);
    expect(looksActive('narx 5 < 10')).toBe(false);
  });
});

describe('URL scheme validation rejects unsafe schemes', () => {
  it('accepts http, https, mailto and relative URLs', () => {
    expect(safeHref('https://misol.uz/sahifa')).toBe('https://misol.uz/sahifa');
    expect(safeHref('http://misol.uz')).toBe('http://misol.uz/');
    expect(safeHref('mailto:a@b.uz')).toBe('mailto:a@b.uz');
    expect(safeHref('/ichki/yo\'l')).toMatch(/^http:\/\/lab\.local\//);
  });
  it('rejects javascript:, data: and other dangerous schemes', () => {
    expect(safeHref('javascript:alert(1)')).toBe('#');
    expect(safeHref('JavaScript:alert(1)')).toBe('#');
    expect(safeHref('data:text/html,<script>x</script>')).toBe('#');
    expect(safeHref('vbscript:msgbox(1)')).toBe('#');
    expect(safeHref('   javascript:alert(1)')).toBe('#');
  });
});
