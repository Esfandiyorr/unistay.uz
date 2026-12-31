/* 🧭 Xizmatning aniq nomi va fayl talabi — karta, qidiruv, buyurtma oynasi va server bir xil aytadi.
   Nom yo'nalishdan yasaladi («Kurs ishini tahrirlash», «BMI bo'yicha maslahat»), xizmat id si va eski buyurtmadagi
   nom (terms.name) o'zgarmaydi. Administrator nomni o'zi yozgan bo'lsa, uniki ko'rinadi. */
import { SERVICE_DIRS, serviceKind, type ServiceCard, type ServiceDir, type Tri } from './services';

/** So'zning gapdagi shakllari: uz — tushum kelishigi va asosi; ru — qaratqich va jo'nalish. */
type Forms = {
  card: Tri;
  uz: [acc: string, base: string];
  en: string;
  ru: [gen: string, dat: string];
};
const FORMS: Record<string, Forms> = {
  taqdimot: {
    card: [
      'Taqdimotni tahrirlash va maslahat',
      'Presentation editing and advice',
      'Редактура презентации и консультация',
    ],
    uz: ['Taqdimotni', 'Taqdimot'],
    en: 'Presentation',
    ru: ['презентации', 'презентации'],
  },
  'kurs-ishi': {
    card: [
      'Kurs ishini tahrirlash va maslahat',
      'Course paper editing and advice',
      'Редактура курсовой и консультация',
    ],
    uz: ['Kurs ishini', 'Kurs ishi'],
    en: 'Course paper',
    ru: ['курсовой работы', 'курсовой работе'],
  },
  bmi: {
    card: [
      'BMI bo‘yicha maslahat va tahrir',
      'Graduation thesis advice and editing',
      'Консультация по ВКР и редактура',
    ],
    uz: ['BMIni', 'BMI'],
    en: 'Graduation thesis',
    ru: ['ВКР', 'ВКР'],
  },
  referat: {
    card: [
      'Referat va mustaqil ishni tahrirlash',
      'Essay and assignment editing',
      'Редактура реферата и самостоятельной работы',
    ],
    uz: ['Referat yoki mustaqil ishni', 'Referat yoki mustaqil ish'],
    en: 'Essay or assignment',
    ru: ['реферата или самостоятельной работы', 'реферату или самостоятельной работе'],
  },
  maqola: {
    card: [
      'Ilmiy maqolani tahrirlash va maslahat',
      'Research article editing and advice',
      'Редактура научной статьи и консультация',
    ],
    uz: ['Ilmiy maqolani', 'Ilmiy maqola'],
    en: 'Research article',
    ru: ['научной статьи', 'научной статье'],
  },
};
const ACT: Record<ServiceDir, (f: Forms) => Tri> = {
  consult: (f) => [f.uz[1] + ' bo‘yicha maslahat', f.en + ' advice', 'Консультация по ' + f.ru[1]],
  edit: (f) => [f.uz[0] + ' tahrirlash', f.en + ' editing', 'Редактура ' + f.ru[0]],
  format: (f) => [f.uz[0] + ' rasmiylashtirish', f.en + ' formatting', 'Оформление ' + f.ru[0]],
  check: (f) => [f.uz[0] + ' tekshirish', f.en + ' review', 'Проверка ' + f.ru[0]],
  explain: (f) => [
    f.uz[1] + ' bo‘yicha tushuntirish',
    f.en + ' explanation',
    'Объяснение по ' + f.ru[1],
  ],
  guide: (f) => [
    f.uz[1] + ' bo‘yicha ilmiy yo‘l-yo‘riq',
    f.en + ' academic guidance',
    'Научные рекомендации по ' + f.ru[1],
  ],
};
type Named = { id: string; name: Tri; own?: true };
/** Administrator nomni almashtirganmi (yoki xizmatni o'zi qo'shganmi). */
const renamed = (k: Named) => !!k.own || k.name[0] !== serviceKind(k.id)?.name[0];
/** Kartadagi va oynadagi nom. dir berilsa — shu yo'nalishning aniq nomi. */
export function workName(k: Named, dir?: ServiceDir): Tri {
  const f = FORMS[k.id];
  if (!f || renamed(k)) {
    if (!dir) return k.name;
    return k.name.map((n, i) => n + ' — ' + SERVICE_DIRS[dir][i].toLowerCase()) as Tri;
  }
  return dir ? ACT[dir](f) : f.card;
}
/** Qidiruv uchun: kartadagi nom, asl nomi va hamma yo'nalishlarning aniq nomlari. */
export const workNames = (k: Named & { dirs?: ServiceDir[] }): Tri[] => [
  workName(k),
  ...(workName(k)[0] === k.name[0] ? [] : [k.name]),
  ...(FORMS[k.id] && !renamed(k) ? (k.dirs || []).map((d) => workName(k, d)) : []),
];

/** 📎 must — asl nusxa kerak (tarjima, tahrir, rasmiylashtirish, tekshirish), free — ixtiyoriy (maslahat va boshqalar). */
export type FileNeed = 'must' | 'free';
export const FILE_NEEDS = ['must', 'free'] as const;
const MUST_KIND = new Set(['tarjima']);
const MUST_DIR = new Set<ServiceDir>(['edit', 'format', 'check']);
export function fileNeed(k: { id: string; file?: FileNeed }, dir?: ServiceDir): FileNeed {
  // maslahat, tushuntirish va yo'l-yo'riqda fayl hech qachon shart emas
  if (dir) return MUST_DIR.has(dir) && k.file !== 'free' ? 'must' : 'free';
  return k.file || (MUST_KIND.has(k.id) ? 'must' : 'free');
}

/** 🖼 «Oldin — keyin» misoli. on bo'lmasa — qoralama: faqat administrator ko'radi. */
export type Demo = {
  on?: true;
  /** client — mijoz ishi: muallif ruxsati va shaxsiy ma'lumot tozalangani administrator tomonidan tasdiqlangan */
  from: 'own' | 'client';
  vol: Tri;
  did: Tri;
};
export const DEMO_KEYS = (id: string) =>
  ({
    before: `/visuals/service-work/${id}-before`,
    after: `/visuals/service-work/${id}-after`,
  }) as const;
/** Sayt uchun o'zimiz yasagan misollar (hech kimning ishi emas). Administrator yoqquncha qoralama. */
export const DEMO_BASE: Record<string, Demo & { art: { before: string; after: string } }> = {
  taqdimot: {
    from: 'own',
    vol: ['1 slayd', '1 slide', '1 слайд'],
    did: [
      'Uzun matn uchta qisqa fikrga aylandi. Raqamlar jadval o‘rniga diagrammada. Sarlavha xulosani aytadi. Shrift va ranglar bir xil.',
      'Long text became three short points. The numbers moved into a chart. The title states the conclusion. Fonts and colours match.',
      'Длинный текст стал тремя короткими тезисами. Цифры перенесены в диаграмму. Заголовок сообщает вывод. Шрифты и цвета едины.',
    ],
    art: {
      before: '/service-demo/taqdimot-before.webp',
      after: '/service-demo/taqdimot-after.webp',
    },
  },
};
export type DemoCard = Pick<ServiceCard, 'id' | 'demo'>;
