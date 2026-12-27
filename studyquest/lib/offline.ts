/* 📥 24: internetsiz dars — server va brauzer uchun umumiy turlar (modul «offline»). Telefondagi mantiq —
   public/offline-core.js: uni sayt ham, internetsiz sahifa (public/offline.html) ham ishlatadi. */
export type PartKind = 'text' | 'pics' | 'quiz';
export type PackItem = { id: string; bytes: number; hash: string; type: string; part: PartKind };
export type OfflinePlace = { lesson: string; slide: number; at: number };
export type LessonInfo = {
  id: string;
  title: string;
  course: string;
  courseTitle: string;
  /** kursdagi tartib raqami (1 dan) */
  topic: number;
};
export type Manifest = LessonInfo & {
  ver: string;
  /** versiya raqami va shu versiya serverda paydo bo'lgan payt */
  n: number;
  at: number;
  slides: number;
  /** test nashri: savollar o'zgarsa eski javob ball bermaydi */
  qv: string;
  questions: number;
  items: PackItem[];
};
/** Telefondagi har nusxa uchun: hali ruxsat bormi va eng yangi versiyasi qaysi. */
export type PackState = { ok: true; ver: string; n: number } | { ok: false; why: 'closed' };
export type OfflineHome = {
  user: string;
  lessons: LessonInfo[];
  packs: Record<string, PackState>;
  places: Record<string, OfflinePlace>;
  /** xodimga: saqlashga ruxsatni o'zi boshqaradigan kurslar */
  manage?: { id: string; title: string; allowed: boolean; paid: boolean }[];
};
export type OpKind = 'test' | 'seen' | 'place';
/** Nega ball yozilmadi yoki nega tekshirish kerak. */
export type OpWhy =
  | 'late' // mavzu hozir ball uchun ochiq emas (muddati o'tgan yoki o'qish rejimi)
  | 'attempts' // ikki urinish ishlatilgan
  | 'staff' // xodimga ball yozilmaydi
  | 'newer' // boshqa qurilmada yangiroq joy bor
  | 'off' // «Davom etish» bo'limi yopiq
  | 'version' // savollar yangilangan
  | 'closed'; // dars endi ochiq emas
export type OpResult = {
  id: string;
  state: 'accepted' | 'review';
  why?: OpWhy;
  right?: number;
  total?: number;
  /** savol → to'g'rimi (to'g'ri variantning o'zi berilmaydi) */
  marks?: Record<string, boolean>;
  /** mavzu balining o'zgarishi va hozirgi qiymati */
  added?: number;
  points?: number;
};
export type SyncReply = { results: OpResult[]; places: Record<string, OfflinePlace> };
