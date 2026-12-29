import { isLoginDesign, type LoginDesign, type LoginLogo, type LoginWords } from './login-design';

/* 🔑 Kirish oynasining rasmi (asl dizayn). Administrator bir nechta rasm qo'yadi va qaysi biri ko'rinishini tanlaydi
   yoki rasmlar o'zi navbat bilan almashadi (har kuni, hafta yoki oy — Toshkent vaqti bilan). Tayyor rasmlar kodda,
   yuklanganlari serverda (lib/server/login-art.ts). Bu fayl brauzerda ham ishlaydi. */
export const LOGIN_MODES = ['fixed', 'day', 'week', 'month'] as const;
export type LoginMode = (typeof LOGIN_MODES)[number];
/** full — rasm butun ekranda (chap tomoni bo'sh bo'lgani yaxshi); side — faqat o'ng yarmida */
export const LOGIN_LAYOUTS = ['full', 'side'] as const;
export type LoginLayout = (typeof LOGIN_LAYOUTS)[number];
export type LoginScene = {
  design?: LoginDesign;
  /** administrator yozgan sarlavha va izoh (shu ko'rinish uchun), o'z logotipi */
  words?: LoginWords;
  logo?: LoginLogo;
  id: string;
  src: string;
  small?: string;
  smallW?: number;
  w: number;
  h: number;
  layout: LoginLayout;
  /** yozuv turadigan tomonning och rangi (#rrggbb) */
  wall: string;
  /** chap tomoni tinch va och: yozuv ustiga qo'shimcha parda kerak emas */
  calm: boolean;
};
export type LoginPicture = LoginScene & {
  name: string;
  builtin: boolean;
  /** navbat bilan almashishda qatnashadi */
  rotate: boolean;
  at: number;
  by: string;
};
export const DEFAULT_SCENE: LoginScene = {
  id: 'xona',
  src: '/skins/asl/study-room.webp',
  w: 1586,
  h: 992,
  layout: 'full',
  wall: '#f7eae3',
  calm: true,
};
/** Saytning tayyor rasmlari (nomi — uch tilda, faqat administrator ko'radi). */
export const BUILTIN_SCENES: (LoginScene & { name: [string, string, string] })[] = [
  { ...DEFAULT_SCENE, name: ['O‘quv xonasi', 'Study room', 'Учебная комната'] },
  {
    id: 'tog-tongi',
    src: '/skins/asl/tog-tongi.webp',
    w: 1920,
    h: 1200,
    layout: 'full',
    wall: '#fae9dc',
    calm: true,
    name: ['Tog‘ tongi', 'Mountain sunrise', 'Рассвет в горах'],
  },
  {
    id: 'bahor',
    src: '/skins/asl/bahor.webp',
    w: 1920,
    h: 1200,
    layout: 'full',
    wall: '#eaf2ec',
    calm: true,
    name: ['Bahor va gumbazlar', 'Spring and domes', 'Весна и купола'],
  },
];

const DAY = 86_400_000;
const TASHKENT = 5 * 3_600_000;
/** Navbat raqami: kun, hafta (dushanbadan) yoki oy almashganda bittaga oshadi. */
export function turnOf(mode: Exclude<LoginMode, 'fixed'>, now: number) {
  const day = Math.floor((now + TASHKENT) / DAY);
  if (mode === 'day') return day;
  // 1970-01-01 — payshanba
  if (mode === 'week') return Math.floor((day + 3) / 7);
  const d = new Date(now + TASHKENT);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
}
/** Keyingi almashish vaqti (Toshkent bo'yicha yarim tunda). */
export function nextTurn(mode: Exclude<LoginMode, 'fixed'>, now: number) {
  const day = Math.floor((now + TASHKENT) / DAY);
  if (mode === 'day') return (day + 1) * DAY - TASHKENT;
  if (mode === 'week') return (turnOf('week', now) + 1) * 7 * DAY - 3 * DAY - TASHKENT;
  const d = new Date(now + TASHKENT);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - TASHKENT;
}
/** Hozir ko'rinadigan rasm. Tanlangani o'chirilgan bo'lsa yoki navbat bo'sh bo'lsa — birinchi tayyor rasm. */
export function pickScene(
  all: LoginPicture[],
  mode: LoginMode,
  current: string,
  now: number,
): LoginPicture {
  if (mode === 'fixed') return all.find((x) => x.id === current) || all[0];
  const pool = all.filter((x) => x.rotate);
  return pool.length ? pool[turnOf(mode, now) % pool.length] : all[0];
}
const HEX = /^#[0-9a-f]{6}$/;
const words = (v: unknown) =>
  v === undefined ||
  (!!v &&
    typeof v === 'object' &&
    Object.values(v).every(
      (t) => !!t && ['uz', 'en', 'ru'].every((l) => typeof (t as never)[l] === 'string'),
    ));
/** Serverdan yoki qurilma xotirasidan kelgan yozuv to'g'rimi (manzil faqat shu saytniki). */
export function isScene(v: unknown): v is LoginScene {
  const x = v as LoginScene | null;
  const local = (s: unknown) =>
    typeof s === 'string' && /^\/(?:api\/site\/img|skins)\/[\w./-]+$/.test(s);
  return (
    !!x &&
    typeof x === 'object' &&
    typeof x.id === 'string' &&
    (x.design === undefined || isLoginDesign(x.design)) &&
    words(x.words) &&
    (x.logo === undefined ||
      (!!x.logo && local(x.logo.src) && (x.logo.dark === undefined || local(x.logo.dark)))) &&
    local(x.src) &&
    (x.small === undefined || local(x.small)) &&
    x.w > 0 &&
    x.h > 0 &&
    (LOGIN_LAYOUTS as readonly string[]).includes(x.layout) &&
    HEX.test(x.wall) &&
    typeof x.calm === 'boolean'
  );
}
