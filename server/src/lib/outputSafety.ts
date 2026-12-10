// Chiqishni xavfsiz berish primitivlari. Frontend virtual brauzeri va xavfsizlik testlari
// aynan shu funksiyalardan foydalanadi — ko'rsatiladigan himoya haqiqatan ishlashini isbotlaydi.

const HTML_ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** HTML matn konteksti uchun ekranlash: < > & " ' zararsizlanadi. */
export function escapeHtml(input: string): string {
  return input.replace(/[&<>"']/g, (c) => HTML_ENTITIES[c]);
}

/** Matnda brauzer bajaradigan faol kontent bo'lishi mumkinligini aniqlaydi (ta'lim ko'rsatkichi uchun). */
export function looksActive(input: string): boolean {
  return /<script\b|\son\w+\s*=|javascript:|<iframe\b|<svg\b|<img\b[^>]*\bon\w+|<[a-z]+[^>]*\son\w+\s*=/i.test(input);
}

const SAFE_SCHEMES = new Set(['http:', 'https:', 'mailto:']);

/** URL sxemasini ruxsat ro'yxati bilan tekshiradi; javascript:/data: va boshqalar '#' ga almashtiriladi. */
export function safeHref(raw: string, origin = 'http://lab.local'): string {
  try {
    const u = new URL(raw, origin);
    return SAFE_SCHEMES.has(u.protocol) ? u.href : '#';
  } catch {
    return '#';
  }
}
