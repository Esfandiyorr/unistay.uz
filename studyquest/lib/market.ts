import { z } from 'zod';
import type { Lang } from './types';

/* 🛍 20: foydalanuvchilar bozori — server ham, brauzer ham ishlatadigan sof qoidalar (server: lib/server/market/).
   Pul bu yerda yo'q: sayt to'lov olmaydi, komissiya ushlamaydi va yetkazib berishga kafolat bermaydi. */

export const FORMS = ['thing', 'digital'] as const;
export type Form = (typeof FORMS)[number];
export const CATS = [
  'craft',
  'template',
  'creative',
  'startup',
  'book',
  'tech',
  'clothes',
  'home',
  'other',
] as const;
export type Cat = (typeof CATS)[number];
/** Qaysi tur qaysi ko'rinishda bo'lishi mumkin. */
export const CATS_OF: Record<Form, Cat[]> = {
  thing: ['craft', 'creative', 'startup', 'book', 'tech', 'clothes', 'home', 'other'],
  digital: ['template', 'creative', 'startup', 'other'],
};
export const CONDS = ['new', 'good', 'used', 'order', 'proto', 'ready'] as const;
export type Cond = (typeof CONDS)[number];
export const CONDS_OF: Record<Form, Cond[]> = {
  thing: ['new', 'good', 'used', 'order', 'proto'],
  digital: ['ready', 'order', 'proto'],
};
/** Umumiy hudud: faqat viloyat darajasida. Aniq manzil so'ralmaydi va e'londa yozilmaydi. */
export const AREAS = [
  'surxondaryo',
  'andijon',
  'buxoro',
  'fargona',
  'jizzax',
  'namangan',
  'navoiy',
  'qashqadaryo',
  'qoraqalpogiston',
  'samarqand',
  'sirdaryo',
  'toshkent',
  'toshkent-v',
  'xorazm',
  'online',
] as const;
export type Area = (typeof AREAS)[number];
export const SHIPS = ['meet', 'post', 'online'] as const;
export type Ship = (typeof SHIPS)[number];
export const SHIPS_OF: Record<Form, Ship[]> = { thing: ['meet', 'post'], digital: ['online'] };
/** Kimniki: o'zi yaratgan, o'zining buyumi, huquq egasi yozma ruxsat bergan. */
export const ORIGINS = ['made', 'owned', 'permit'] as const;
export type Origin = (typeof ORIGINS)[number];
export const ORIGINS_OF: Record<Form, Origin[]> = {
  thing: ['made', 'owned', 'permit'],
  digital: ['made', 'permit'],
};
/** Xaridor nimaga haqli bo'ladi. */
export const RIGHTS = ['thing', 'personal', 'business', 'full'] as const;
export type Rights = (typeof RIGHTS)[number];
export const RIGHTS_OF: Record<Form, Rights[]> = {
  thing: ['thing', 'personal', 'business', 'full'],
  digital: ['personal', 'business', 'full'],
};

export const MARKET = {
  title: 80,
  titleMin: 4,
  about: 600,
  aboutMin: 20,
  format: 80,
  pics: 5,
  /** so'm */
  priceMin: 500,
  priceMax: 1_000_000_000,
  /** bitta odamning saytdagi va tekshiruvdagi e'lonlari */
  active: 20,
  drafts: 20,
  message: 1000,
  page: 24,
  /** oxirgi xabardan shuncha kun o'tgan suhbat o'chadi */
  chatDays: 180,
} as const;

export type MarketData = {
  form: Form;
  cat: Cat;
  title: string;
  about: string;
  pics: string[];
  cond: Cond;
  /** so'm; null — «Kelishiladi» */
  price: number | null;
  area: Area | '';
  ship: Ship[];
  origin: Origin | '';
  rights: Rights;
  /** raqamli: fayl turi va hajmi («PPTX, 24 slayd») */
  format: string;
};
export const EMPTY_ITEM: MarketData = {
  form: 'thing',
  cat: 'craft',
  title: '',
  about: '',
  pics: [],
  cond: 'new',
  price: null,
  area: '',
  ship: [],
  origin: '',
  rights: 'thing',
  format: '',
};
export const PIC = /^[A-Za-z0-9_-]{16,64}$/;
/** Qoralama to'liq bo'lmasligi mumkin, lekin tanlovlar bir-biriga mos bo'ladi. */
export function fitItem(d: MarketData): MarketData {
  const f = d.form;
  const one = <T>(v: T, list: readonly T[]) => (list.includes(v) ? v : list[0]);
  return {
    ...d,
    cat: one(d.cat, CATS_OF[f]),
    cond: one(d.cond, CONDS_OF[f]),
    rights: one(d.rights, RIGHTS_OF[f]),
    origin: d.origin && ORIGINS_OF[f].includes(d.origin) ? d.origin : '',
    ship: f === 'digital' ? ['online'] : SHIPS_OF[f].filter((s) => d.ship.includes(s)),
    area: f === 'digital' ? 'online' : d.area === 'online' ? '' : d.area,
    format: f === 'digital' ? d.format : '',
    pics: [...new Set(d.pics)].slice(0, MARKET.pics),
  };
}

export const FIELDS = [
  'form',
  'cat',
  'title',
  'about',
  'pics',
  'cond',
  'price',
  'area',
  'ship',
  'origin',
  'rights',
  'format',
] as const satisfies readonly (keyof MarketData)[];
export type Field = (typeof FIELDS)[number];
/** Shular o'zgarsa saytdagi nusxa darhol almashmaydi: moderator qayta ko'radi. Narx, hudud va topshirish usuli —
    tayyor ro'yxatdan yoki son, ularda yashirin matn bo'lmaydi, shuning uchun darhol yangilanadi. */
export const KEY_FIELDS: Field[] = [
  'form',
  'cat',
  'title',
  'about',
  'pics',
  'cond',
  'origin',
  'rights',
  'format',
];
export const itemChanges = (a: MarketData, b: MarketData): Field[] =>
  FIELDS.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
export const needsCheck = (changed: Field[]) => changed.some((k) => KEY_FIELDS.includes(k));

/* ---------- 🙈 ommaga chiqmaydigan ma'lumot ---------- */
export const PRIVATE = ['phone', 'card', 'email', 'link', 'address'] as const;
export type Private = (typeof PRIVATE)[number];
const CARD = /(?<!\d)\d{4}([ .-]?)\d{4}\1\d{4}\1\d{4}(?!\d)/;
const PHONES = [
  // +998 90 123 45 67, 998901234567
  /(?<!\d)\+?998[\s().-]{0,3}(?:\d[\s().-]{0,3}){8}\d(?!\d)/,
  // 90 123 45 67, (90) 123-45-67
  /(?<!\d)\(?\d{2}\)?[\s.-]{0,2}\d{3}[\s.-]\d{2}[\s.-]\d{2}(?!\d)/,
  // 901234567
  /(?<!\d)(?:20|33|50|55|7[0-9]|88|9[0134579])\d{7}(?!\d)/,
  // boshqa davlat: +7 …
  /(?<!\d)\+(?:\d[\s().-]{0,2}){9,14}\d(?!\d)/,
];
const EMAIL = /[\w.+-]+\s?@\s?[a-z0-9-]+\.[a-z]{2,}/i;
const LINKS = [
  /https?:\/\/|www\.|(?<![\w-])t\.me(?![a-z])/i,
  /(?<![\w.])@[a-z0-9_]{4,}/i,
  /(?<![\w-])[a-z0-9-]{2,}\.(?:uz|com|ru|org|net|me|io|app|site|store|shop|online|link)(?![a-z])/i,
];
const ADDRESS = [
  /(?:ko.?chasi|кўчаси|mahallasi|маҳалласи|mavzesi|мавзеси|улица|(?<![а-яё])ул\.|street)[^\n]{0,24}\d{1,4}/i,
  /(?<!\d)\d{1,4}\s?[-–]?\s?(?:uy|xonadon|kvartira|кв\.?|дом)(?![a-zа-яё‘’'ʻ])/i,
  /(?:дом|(?<![а-яё])кв\.?|квартира)\s?№?\s?\d{1,4}/i,
];
/** Matndagi telefon, karta, e-pochta, havola va aniq manzil. Taxminiy: qolganini moderator ko'radi. */
export function privateIn(text: string): Private[] {
  const s = String(text || '');
  const card = CARD.test(s);
  const rest = s.replace(new RegExp(CARD, 'g'), ' ');
  return PRIVATE.filter((k) =>
    k === 'card'
      ? card
      : k === 'phone'
        ? PHONES.some((r) => r.test(rest))
        : k === 'email'
          ? EMAIL.test(s)
          : k === 'link'
            ? LINKS.some((r) => r.test(s.replace(EMAIL, ' ')))
            : ADDRESS.some((r) => r.test(s)),
  );
}

export type Gap = Field | 'private';
/** Tekshiruvga yuborish uchun nima yetishmaydi. */
export function itemGaps(d: MarketData): Gap[] {
  const out: Gap[] = [];
  if (d.title.length < MARKET.titleMin) out.push('title');
  if (d.about.length < MARKET.aboutMin) out.push('about');
  if (!d.pics.length) out.push('pics');
  if (!d.area) out.push('area');
  if (!d.ship.length) out.push('ship');
  if (!d.origin) out.push('origin');
  if (d.form === 'digital' && d.format.length < 2) out.push('format');
  if ([d.title, d.about, d.format].some((t) => privateIn(t).length)) out.push('private');
  return out;
}

/* ---------- 📜 sabablar va tekshiruv ---------- */
/** Qoidalar bo'limlari (matni — lib/market-text.ts). Rad etish va shikoyat sabablari ham shulardan. */
export const RULES = ['illegal', 'fraud', 'private', 'rights', 'graded'] as const;
export type Rule = (typeof RULES)[number];
/** Moderator qarori: qoida + sifat. */
export const REASONS = [...RULES, 'quality', 'other'] as const;
export type Reason = (typeof REASONS)[number];
/** Shikoyat sababi. */
export const COMPLAINTS = [...RULES, 'sold', 'rude', 'other'] as const;
export type Complaint = (typeof COMPLAINTS)[number];
/** Moderator tasdiqlashdan oldin shularni ko'rganini belgilaydi. */
export const SEEN = ['allowed', 'private', 'rights', 'graded', 'clear'] as const;
export type Seen = (typeof SEEN)[number];
export const BAN_DAYS = [7, 30, 90, 0] as const;

/* Moderatorga ishora: matnda shu so'zlar bor. O'zi hech narsani rad etmaydi. */
const HINTS: [Rule, RegExp][] = [
  [
    'graded',
    /kurs ishi|diplom ishi|bitiruv ishi|referat|mustaqil ish|laboratoriya ishi|test javob|imtihon|курсов|диплом|реферат|контрольн|ответы к|coursework|essay|thesis|exam answer/i,
  ],
  [
    'illegal',
    /qurol|pichoq|o.?q-dori|nasha|giyoh|spirt|aroq|vino|pivo|sigaret|tamaki|vape|nos(?![a-z])|dori(?![a-z])|tabletka|antibiotik|оруж|нож|наркот|водк|вино|пиво|сигарет|вейп|таблет|лекарств|weapon|knife|vodka|cigarette|pills/i,
  ],
  [
    'private',
    /pasport|passport|jshshir|pinfl|sim.?karta|akkaunt|account|baza(?:si|lar)|mijozlar ro.?yxati|паспорт|пинфл|сим.?карт|аккаунт|база данных|список клиентов/i,
  ],
  [
    'rights',
    /crack|krek|litsenziya kalit|aktivat|premium akkaunt|pirat|skaner(?:langan)? kitob|кряк|ключ актив|взлом|пиратск|отсканир|keygen|activation key/i,
  ],
  [
    'fraud',
    /oldindan to.?lov|garov|100 ?% ?daromad|kafolatlangan daromad|предоплат|гарантированн\S* доход|prepay|guaranteed income/i,
  ],
];
export const itemHints = (d: Pick<MarketData, 'title' | 'about' | 'format'>) => {
  const text = [d.title, d.about, d.format].join('\n');
  return HINTS.flatMap(([rule, re]) => {
    const m = re.exec(text);
    return m ? [{ rule, word: m[0] }] : [];
  });
};

/* ---------- 📦 javoblar ---------- */
export type Stage = 'draft' | 'review' | 'done';
export type Place = 'none' | 'live' | 'sold' | 'archive' | 'removed';
export type ItemCard = Pick<MarketData, 'form' | 'cat' | 'title' | 'cond' | 'price' | 'area'> & {
  id: string;
  pic: string;
  at: number;
  seller: string;
  mine?: true;
};
export type MarketList = {
  list: ItemCard[];
  /** keyingi sahifa bor */
  more: boolean;
  total: number;
  /** egasi qoidalarni tasdiqlaganmi — tasdiqlanmaguncha hech narsa nashr qilinmaydi */
  open: boolean;
};
export type Appeal = {
  text: string;
  at: number;
  state: 'open' | 'granted' | 'denied';
  answer: string;
};
export type Decision = {
  id: string;
  kind: 'reject' | 'remove' | 'ban';
  reason: Reason;
  note: string;
  at: number;
  until: number | null;
  appeal: Appeal | null;
  v: number;
};
/** Boshqa odamga ko'rinadigan e'lon. */
export type ItemPage = {
  id: string;
  place: 'live' | 'sold' | 'archive';
  data: MarketData;
  at: number;
  seller: string;
  mine: boolean;
  /** shu e'lon bo'yicha mening suhbatim */
  chat?: string;
  /** sotuvchini men bloklaganman */
  blocked?: true;
};
export type MyItem = {
  id: string;
  stage: Stage;
  place: Place;
  title: string;
  pic: string;
  price: number | null;
  form: Form;
  upd: number;
  /** suhbatlar va o'qilmagan xabarlari */
  chats: number;
  fresh: number;
  decision: Decision | null;
};
export type MyMarket = { list: MyItem[]; ban: Decision | null; open: boolean };
export type MyCase = {
  item: MyItem;
  data: MarketData;
  pub: MarketData | null;
  changed: Field[];
  open: boolean;
  ban: Decision | null;
  v: number;
};
export type ChatRow = {
  id: string;
  item: { id: string; title: string; pic: string; place: Place };
  /** men — sotuvchi yoki xaridor */
  as: 'seller' | 'buyer';
  who: string;
  last: { text: string; at: number; mine: boolean } | null;
  fresh: number;
};
export type Blocked = { id: string; who: string; at: number };
export type ChatList = { list: ChatRow[]; blocked: Blocked[]; ban: Decision | null };
export type ChatMsg = { id: number; mine: boolean; text: string; at: number };
export type ChatPage = {
  chat: ChatRow;
  messages: ChatMsg[];
  /** yozib bo'lmaydi: men bloklaganman, u bloklagan yoki suhbat yopiq, e'lon olib tashlangan, bozorda cheklanganman */
  shut: '' | 'mine' | 'theirs' | 'removed' | 'ban';
  /** suhbatdosh oxirgi o'qigan xabar */
  seen: number;
  /** shu suhbatdagi savdo: faqat holat va narx (tiyin) — tannarx xaridorga chiqmaydi */
  deal?: { state: DealState; price: number };
};
export type RulesState = {
  /** hozirgi matn nusxasi */
  hash: string;
  ok: boolean;
  /** egasi oxirgi marta tasdiqlagan payt */
  at: number | null;
  /** tasdiqlangandan keyin matn o'zgargan */
  changed: boolean;
};

export type RulesText = { id: string; title: string; points: string[] }[];
export type RulesDesk = RulesState & {
  texts: Record<Lang, RulesText>;
  chief: boolean;
  /** [15] tovar shartlari: alohida matn va alohida tasdiq; blanks — hali to'ldirilmagan [joy] bor */
  terms: RulesState & { texts: Record<Lang, RulesText>; blanks: boolean };
};
/** Xaridorga: oxirgi tasdiqlangan shartlar; hali tasdiqlanmagan bo'lsa — null. */
export type TermsPage = { texts: Record<Lang, RulesText>; at: number } | null;

/* 👮 moderator bo'limi */
export type DeskItem = {
  id: string;
  title: string;
  pic: string;
  form: Form;
  cat: Cat;
  stage: Stage;
  place: Place;
  seller: string;
  at: number;
  reports: number;
  /** oldin qaytarilgan yoki olib tashlangan */
  again: boolean;
};
export type MarketDesk = {
  list: DeskItem[];
  rules: RulesState;
  chief: boolean;
};
export type SellerFacts = {
  name: string;
  since: number;
  live: number;
  sold: number;
  removed: number;
  ban: Decision | null;
};
export type DeskCase = {
  row: DeskItem;
  data: MarketData;
  pub: MarketData | null;
  changed: Field[];
  hints: { rule: Rule; word: string }[];
  seller: SellerFacts;
  decisions: Decision[];
  /** ochiq shikoyat (bo'lsa) */
  report: string | null;
  own: boolean;
  admin: boolean;
  open: boolean;
  log: { action: string; by: string; at: number; reason: string }[];
  v: number;
};
export type ReportRow = {
  id: string;
  reason: Complaint;
  item: { id: string; title: string; place: Place };
  chat: boolean;
  at: number;
  /** shu e'lon yoki suhbatga nechta ochiq shikoyat */
  n: number;
  state: 'open' | 'kept' | 'acted';
};
export type AppealRow = { decision: Decision; who: string; item: string | null; title: string };
export type ReportsDesk = { reports: ReportRow[]; appeals: AppealRow[]; done: ReportRow[] };
export type ReportCase = {
  row: ReportRow;
  data: MarketData;
  /** shikoyat qilinganlar: e'londa — sotuvchi, suhbatda — ikkinchi tomon */
  about: SellerFacts & { side: 'seller' | 'buyer' };
  texts: { reason: Complaint; text: string; at: number; by: string }[];
  /** suhbat haqidagi shikoyatda: shikoyatgacha bo'lgan oxirgi xabarlar */
  messages: { by: 'seller' | 'buyer'; text: string; at: number }[] | null;
  answer: string;
  own: boolean;
  admin: boolean;
  v: number;
};
export type AppealCase = {
  row: AppealRow;
  item: DeskItem | null;
  data: MarketData | null;
  who: SellerFacts;
  /** qarorni kim chiqargan va u — menmi */
  by: string;
  own: boolean;
  admin: boolean;
  v: number;
};
/* 🤝 [16] savdo: faqat moliyaviy vakolatli administratorga (summalar tiyinda) */
export type DealState = 'agreed' | 'handed' | 'cancelled';
export type DealBuyer = { chat: string; name: string };
export type DealView = {
  id: string;
  item: string | null;
  title: string;
  buyer: string;
  price: number;
  cost: number | null;
  state: DealState;
  at: number;
  handed?: number;
  log: {
    state: DealState;
    price: number;
    cost: number | null;
    note: string;
    at: number;
    by: string;
  }[];
  money: { no: number; kind: 'income' | 'refund'; method: string; op: string }[];
  v: number;
};
export type MarketDeals = { list: DealView[]; buyers: DealBuyer[] };
/** 🗂 kabinet va «Bugun». */
export type CabinetMarket = {
  live: number;
  review: number;
  /** qaytarilgan yoki olib tashlangan, egasidan ish kutayotgan e'lon */
  fix?: { id: string; title: string; at: number; n: number };
  /** o'qilmagan xabari bor suhbatlar: oxirgisi */
  reply?: { id: string; title: string; at: number; n: number };
  /** javob kelgan e'lonlar soni */
  items: number;
};

const enumOr = <T extends readonly [string, ...string[]]>(list: T) =>
  z.union([z.enum(list), z.literal('')]);
export const marketData = z
  .object({
    form: z.enum(FORMS),
    cat: z.enum(CATS),
    title: z.string().max(MARKET.title),
    about: z.string().max(MARKET.about),
    pics: z.array(z.string().regex(PIC)).max(MARKET.pics, `Ko‘pi bilan ${MARKET.pics} ta rasm.`),
    cond: z.enum(CONDS),
    price: z
      .number()
      .int('Narxni butun so‘mda yozing.')
      .min(MARKET.priceMin, `Narx kamida ${MARKET.priceMin} so‘m.`)
      .max(MARKET.priceMax, 'Narx juda katta.')
      .nullable(),
    area: enumOr(AREAS),
    ship: z.array(z.enum(SHIPS)).max(SHIPS.length),
    origin: enumOr(ORIGINS),
    rights: z.enum(RIGHTS),
    format: z.string().max(MARKET.format),
  })
  .strict();
