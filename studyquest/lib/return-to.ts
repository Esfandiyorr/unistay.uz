/* 🔙 Mehmon kurs yoki xizmatni tanlab, keyin kirsa (yoki ro'yxatdan o'tsa) — aynan o'sha joyga qaytadi.
   Faqat shu ro'yxatdagi ichki bo'limlar qabul qilinadi: tashqi manzil, kalitli havola, boshqaruv bo'limi va kirish
   oynasining o'zi hech qachon qaytish manzili bo'lmaydi. Qaytish hech narsa sotib olmaydi — faqat sahifani ochadi. */
export type EntryMode = 'login' | 'signup';
export const LOGIN_HASH = 'login';
export const SIGNUP_HASH = 'royxat';

const ROOMS = new Set([
  'arena',
  'ariza',
  'badges',
  'bozor',
  'course',
  'courses',
  'grantlar',
  'lesson',
  'library',
  'profile',
  'reja',
  'services',
  'sinov',
  'xaridlar',
  'yangiliklar',
]);
export const RETURN_MAX = 200;
/** Ikki soatdan eski tanlov unutiladi (boshqa kuni kirgan odam kutilmagan sahifaga tushmasin). */
export const RETURN_TTL = 2 * 3600_000;

export const isEntry = (hash: string) => {
  const v = hash.replace(/^#/, '');
  return v === LOGIN_HASH || v === SIGNUP_HASH;
};
export const entryMode = (hash: string): EntryMode =>
  hash.replace(/^#/, '') === SIGNUP_HASH ? 'signup' : 'login';
/** Tekshirilgan ichki manzil yoki ''. */
export function safeReturn(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const v = raw.replace(/^#/, '');
  if (!v || v.length > RETURN_MAX || !/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.~%-]+)*$/.test(v)) return '';
  if (/(?:^|\/)\.{1,2}(?:\/|$)/.test(v)) return '';
  return ROOMS.has(v.split('/')[0]) ? v : '';
}
export function readReturn(raw: string | null, now = Date.now()): string {
  try {
    const v = JSON.parse(raw || 'null') as { to?: unknown; at?: unknown } | null;
    if (!v || typeof v.at !== 'number' || v.at > now + 60_000 || now - v.at > RETURN_TTL) return '';
    return safeReturn(v.to);
  } catch {
    return '';
  }
}
/** Shu manzil sotib olinadigan narsami: qaytgach «xaridni davom ettiring» deyiladi. */
export const isProductHash = (to: string) =>
  /^course\/[^/]+$/.test(to) || /^services\/xizmat\/[^/]+$/.test(to);

/* ---------- shu oynaning xotirasi (sessionStorage): serverga hech narsa yuborilmaydi ---------- */
const KEY = 'unistay-qaytish';
const PICK = 'unistay-tanlov';

/** exact — tugma aytgan aniq joy: undan keyingi manzil almashishi uni umumiy sahifa bilan almashtirmaydi. */
let exactAt = 0;
export function keepReturn(to: string, exact = false) {
  if (!exact && Date.now() - exactAt < 1000) return;
  exactAt = exact ? Date.now() : 0;
  try {
    const v = safeReturn(to);
    if (v) sessionStorage.setItem(KEY, JSON.stringify({ to: v, at: Date.now() }));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* xotira yopiq — odam bosh sahifaga qaytadi, xolos */
  }
}
export function peekReturn(): string {
  try {
    return readReturn(sessionStorage.getItem(KEY));
  } catch {
    return '';
  }
}
/** Kirgandan keyin: manzil bir marta olinadi. Mahsulot bo'lsa, sahifasi uni «siz tanlagan» deb ko'rsatadi. */
export function takeReturn(): string {
  const to = peekReturn();
  try {
    sessionStorage.removeItem(KEY);
    if (to && isProductHash(to)) sessionStorage.setItem(PICK, to);
  } catch {
    /* yuqoridagidek */
  }
  return to;
}
/** Mahsulot sahifasi: odam aynan shu mahsulotni tanlab kirganmi (bir marta javob beradi). */
export function takePick(hash: string): boolean {
  try {
    if (sessionStorage.getItem(PICK) !== hash) return false;
    sessionStorage.removeItem(PICK);
    return true;
  } catch {
    return false;
  }
}
