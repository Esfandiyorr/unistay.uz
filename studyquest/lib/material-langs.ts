import type { Lang } from './types';

/* 🌐 27: kurs materiali haqiqatan qaysi tilda. Interfeys tili bilan aralashmaydi: tarjima qilinmagan matn, video yoki
   test boshqa til yorlig'ini olmaydi. Tayyor taqdimotlar bo'yicha qiymat fayllarning o'zidan tekshirilgan
   (tests/material-langs.test.ts har safar qayta tekshiradi); administrator kurs kartasida o'zi belgilashi mumkin. */

/** Til belgilari hamma joyda bir xil: UZ, EN, RU (kirish oynasi, menyu, kabinet, kurs kartasi). */
export const LANG_TAGS: [Lang, string, string][] = [
  ['uz', 'UZ', 'O‘zbekcha'],
  ['en', 'EN', 'English'],
  ['ru', 'RU', 'Русский'],
];
export const langTags = (list: readonly Lang[]) =>
  LANG_TAGS.filter(([id]) => list.includes(id))
    .map(([, tag]) => tag)
    .join(', ');
export const isLang = (v: unknown): v is Lang => LANG_TAGS.some(([id]) => id === v);

export const MATERIALS = ['text', 'video', 'test'] as const;
export type Material = (typeof MATERIALS)[number];
/** Kursda bor material turi va uning tillari. Ro'yxat bo'sh — material bor, lekin tili hali ko'rsatilmagan. */
export type CourseLangs = Partial<Record<Material, Lang[]>>;

/** Asosiy fan taqdimotlari (mavzu-N.html): matni o'zbekcha va inglizcha. Restoran kursiniki — faqat o'zbekcha. */
export const legacyText = (id: string): Lang[] => (/^m\d{1,2}$/.test(id) ? ['uz', 'en'] : ['uz']);
/** 4- va 5-mavzuda test yo'q (krossvord va masala); restoran testlari faqat o'zbekcha. */
export const legacyTest = (id: string): Lang[] | null =>
  id === 'm4' || id === 'm5' ? null : legacyText(id);
/** Animatsion videolar (M10, R1, R2): ovozi ham, subtitri ham o'zbekcha. */
export const LEGACY_VIDEO: Lang[] = ['uz'];

type LessonLike = {
  id: string;
  draft?: boolean;
  legacyFile?: string;
  legacyVideo?: string;
  parts?: { video: boolean; quiz: boolean };
};
/**
 * Kurs materiali tillari. changed — administrator testini almashtirgan mavzular (ular faqat bitta tilda);
 * youtube — «Mavzu videolari»dan havola qo'yilgan mavzular (havolaning tili noma'lum).
 * Kurs bo'ylab umumiy til — hamma darsda bori: bitta mavzusi tarjima qilingan kurs «EN» deb yozilmaydi.
 */
export function courseLangs(
  lessons: LessonLike[],
  own: Lang | undefined,
  changed: ReadonlySet<string>,
  youtube: ReadonlySet<string>,
): CourseLangs {
  const got: Record<Material, Lang[][]> = { text: [], video: [], test: [] };
  for (const l of lessons) {
    if (l.draft) continue;
    if (l.legacyFile) {
      got.text.push(legacyText(l.id));
      const test = legacyTest(l.id);
      if (test) got.test.push(changed.has(l.id) ? ['uz'] : test);
      if (l.legacyVideo) got.video.push(LEGACY_VIDEO);
    } else if (own) {
      got.text.push([own]);
      if (l.parts?.quiz) got.test.push([own]);
      if (l.parts?.video) got.video.push([own]);
    }
    if (youtube.has(l.id)) got.video.push([]);
  }
  const out: CourseLangs = {};
  for (const k of MATERIALS)
    if (got[k].length)
      out[k] = LANG_TAGS.map(([id]) => id).filter((id) => got[k].every((x) => x.includes(id)));
  return out;
}
