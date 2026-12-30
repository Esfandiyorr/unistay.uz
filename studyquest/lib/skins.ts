/* 🎨 Dizaynlar ro‘yxati (versiyali). Har dizayn: kalit, nomi, kimga ochiq (hamma / Premium), holati, ranglari, shriftlari,
   namuna rasmi va o‘z rasmlari: bosh sahifa rasmlari (yigit, qiz, neytral), mavzu muqovalari (kurs/mavzu bo‘yicha) va
   bo‘lim rasmlari. Bu rasmlar — dizayn kutubxonasining tayyor qismi (lib/illustrations.ts); administrator
   qo‘shganlari va almashtirganlari bazada saqlanadi. «Asl dizayn» — hamma uchun standart: hech narsa o‘zgarmaydi. Yangi dizayn qo‘shish = shu ro‘yxatga
   bitta yozuv + public/skins/<kalit>/ papkasi + app/skins.css da [data-skin="<kalit>"] bilan cheklangan uslublar.
   Dizaynni e’lon qilish faqat tanlov imkonini ochadi — hech kimning ko‘rinishi majburan almashmaydi.
   Ma’lumotlar bazasidan yoki yuklangan fayllardan HTML/CSS/JS bajarilmaydi: rasmlar faqat <img> orqali chiqadi. */
import type { Lang } from './types';

import { BASE_SPEC, type ThemeBase, type Palette as ThemePalette } from './cms/theme';
export const SKINS_VERSION = 2;
export const DEFAULT_SKIN = 'asl';

type Tri = [string, string, string];
type Palette = Record<
  | 'page'
  | 'card'
  | 'soft'
  | 'line'
  | 'title'
  | 'text'
  | 'name'
  | 'link'
  | 'date'
  | 'pen'
  | 'button'
  | 'buttonText',
  string
>;
export type SkinDef = {
  key: string;
  name: Tri;
  note: Tri;
  /** free — hamma uchun; premium — faqat faol Premium obunachi o‘zi tanlab saqlasa */
  access: 'free' | 'premium';
  /** active — tanlash mumkin; draft — hali yopiq; retired — eski (tanlaganlar asl dizaynga qaytadi) */
  status: 'active' | 'draft' | 'retired';
  colors?: { light: Palette; dark: Palette };
  fonts?: { title: string; text: string; hand: string };
  /** sozlamalardagi kichik namuna */
  preview: string;
  /** bosh sahifa rasmlari: [yigit, qiz, neytral, qo‘shimchalar…] */
  heroes: string[];
  /** mavzu muqovalari (<kurs id>/<mavzu id> → rasm) */
  covers: Record<string, string>;
  /** bo‘lim rasmlari (tezkor havolalar) */
  sections: Record<'courses' | 'library' | 'arena' | 'services' | 'team', string>;
};

export type IllustratedSkin = Exclude<ThemeBase, 'asl' | 'daftar'>;
export const isIllustrated = (key: string): key is IllustratedSkin =>
  key !== 'asl' && key !== 'daftar' && Object.hasOwn(BASE_SPEC, key);
/** Bosh sahifaning qo'shimcha rasmlari — shu dizaynning o'z uslubida, odamsiz (fayl: hero-<nom>.webp). */
const EXTRA_HEROES: Record<IllustratedSkin, string[]> = {
  voxel: ['rocket', 'desk'],
  notebook: ['plan', 'backpack'],
  comic: ['rocket', 'strip'],
  campus: ['desk', 'library'],
};
function illustrated(key: IllustratedSkin, name: Tri, note: Tri): SkinDef {
  const spec = BASE_SPEC[key],
    dir = '/skins/' + key + '/';
  const file = (s: string) => dir + s + '.webp';
  const palette = (p: ThemePalette): Palette => ({
    ...p,
    line: p.border,
    name: p.link,
    date: p.accent,
    pen: p.progress,
  });
  return {
    key,
    name,
    note,
    status: 'active',
    access: 'premium',
    preview: file('preview'),
    colors: { light: palette(spec.colors.light), dark: palette(spec.colors.dark) },
    fonts: { title: spec.fonts.h1.font, text: spec.fonts.body.font, hand: spec.fonts.deco.font },
    heroes: ['boy', 'girl', 'neutral', ...EXTRA_HEROES[key]].map((x) => file('hero-' + x)),
    covers: Object.fromEntries(
      Array.from({ length: 15 }, (_, i) => ['tad-asoslari/m' + (i + 1), file('cover-m' + (i + 1))]),
    ),
    sections: {
      courses: file('courses'),
      library: file('library'),
      arena: file('arena'),
      services: file('services'),
      team: file('team'),
    },
  };
}
const D = '/skins/daftar/';
export const SKINS: SkinDef[] = [
  {
    key: 'asl',
    name: ['Asl dizayn', 'Original design', 'Исходный дизайн'],
    note: [
      'Hamma uchun standart ko‘rinish.',
      'The standard look for everyone.',
      'Стандартный вид для всех.',
    ],
    access: 'free',
    status: 'active',
    preview: '/skins/asl/preview.webp',
    heroes: [],
    covers: {},
    sections: { courses: '', library: '', arena: '', services: '', team: '' },
  },
  {
    key: 'daftar',
    name: ['Daftar', 'Notebook', 'Тетрадь'],
    note: [
      'Qog‘oz daftar uslubi: tinch ranglar, qo‘lda yozilgan sana va chizma rasmlar.',
      'A paper notebook look: calm colours, a handwritten date and drawn pictures.',
      'Стиль бумажной тетради: спокойные цвета, рукописная дата и рисунки.',
    ],
    access: 'premium',
    status: 'active',
    colors: {
      light: {
        page: '#FCF7EF',
        card: '#FFFAF2',
        soft: '#FAF0E3',
        line: '#D6CFC2',
        title: '#221F19',
        text: '#49463E',
        name: '#16533E',
        link: '#16533E',
        date: '#B34014',
        pen: '#EF692C',
        button: '#1E201C',
        buttonText: '#FFFAF2',
      },
      dark: {
        page: '#1E2424',
        card: '#293130',
        soft: '#252C2B',
        line: '#3C4644',
        title: '#F9F3E7',
        text: '#E0DBCF',
        name: '#AAE2C9',
        link: '#AAE2C9',
        date: '#FFB488',
        pen: '#FF9662',
        button: '#FFF5DE',
        buttonText: '#20221E',
      },
    },
    fonts: { title: 'DM Serif Display', text: 'DM Sans', hand: 'Caveat' },
    preview: D + 'preview.webp',
    heroes: [D + 'hero-boy.webp', D + 'hero-girl.webp', D + 'hero-neutral.webp'],
    covers: {
      'tad-asoslari/m1': D + 'cover-shop.webp',
      'tad-asoslari/m2': D + 'cover-customer.webp',
      'tad-asoslari/m3': D + 'cover-prototype.webp',
      'tad-asoslari/m4': D + 'cover-register.webp',
      'tad-asoslari/m5': D + 'cover-tax.webp',
      'tad-asoslari/m6': D + 'cover-model.webp',
      'tad-asoslari/m7': D + 'cover-crm.webp',
      'tad-asoslari/m8': D + 'cover-ads.webp',
      'tad-asoslari/m9': D + 'cover-pitch.webp',
      'tad-asoslari/m10': D + 'cover-sales.webp',
      'tad-asoslari/m11': D + 'cover-price.webp',
      'tad-asoslari/m12': D + 'cover-cash.webp',
      'tad-asoslari/m13': D + 'cover-finance.webp',
      'tad-asoslari/m14': D + 'cover-export.webp',
      'tad-asoslari/m15': D + 'cover-group.webp',
    },
    sections: {
      courses: D + 'cap.webp',
      library: D + 'book.webp',
      arena: D + 'flags.webp',
      services: D + 'idea.webp',
      team: D + 'cover-team.webp',
    },
  },
  illustrated(
    'voxel',
    ['Biznes kubiklari', 'Business blocks', 'Бизнес-кубики'],
    [
      'Rangli kublar va bosqichma-bosqich o‘qish.',
      'Colourful blocks and step-by-step progress.',
      'Яркие кубики и пошаговое обучение.',
    ],
  ),
  illustrated(
    'notebook',
    ['G‘oyalar daftari', 'Idea journal', 'Блокнот идей'],
    [
      'Qog‘oz varaqlar, eskizlar va rangli yorliqlar.',
      'Paper sheets, sketches and colourful tabs.',
      'Бумажные листы, эскизы и цветные вкладки.',
    ],
  ),
  illustrated(
    'comic',
    ['Startap komiksi', 'Startup comic', 'Комикс о стартапе'],
    [
      'Komiks kadrlari va yorqin nishonlar.',
      'Comic panels and bold badges.',
      'Кадры комикса и яркие значки.',
    ],
  ),
  illustrated(
    'campus',
    ['Tungi kampus', 'Night campus', 'Ночной кампус'],
    [
      'Kampus manzarasi va sokin moviy ranglar.',
      'Campus views in calm blue tones.',
      'Вид на кампус в спокойных синих тонах.',
    ],
  ),
];

export const skinOf = (key: unknown) => SKINS.find((s) => s.key === key);
/** Tanlash mumkin bo‘lgan dizayn (ro‘yxatda bor va e’lon qilingan). */
export const isSkin = (key: unknown): key is string => skinOf(key)?.status === 'active';
export const skinName = (s: SkinDef, lang: Lang) =>
  s.name[lang === 'en' ? 1 : lang === 'ru' ? 2 : 0];
export const skinNote = (s: SkinDef, lang: Lang) =>
  s.note[lang === 'en' ? 1 : lang === 'ru' ? 2 : 0];

/** Tasodifiy, lekin har foydalanuvchida barqaror boshlang‘ich rasm (sahifa yangilanganda sakramaydi). */
export function heroIndex(seed: string, count: number) {
  if (count < 1) return 0;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h % count;
}
