export const loginDesigns = {
  workspace: ['Raqamli ta’lim', 'Digital learning', 'Цифровое обучение'],
  rocket: ['Biznes start', 'Business startup', 'Старт бизнеса'],
  voxel: ['Biznes kubiklari', 'Business blocks', 'Кубики бизнеса'],
  notebook: ['G‘oyalar daftari', 'Idea notebook', 'Блокнот идей'],
  comic: ['Startap komiksi', 'Startup comic', 'Комикс о стартапе'],
  campus: ['Tungi kampus', 'Campus at night', 'Ночной кампус'],
} satisfies Record<string, [string, string, string]>;

export type LoginDesign = keyof typeof loginDesigns;
export function isLoginDesign(id: unknown): id is LoginDesign {
  return typeof id === 'string' && Object.hasOwn(loginDesigns, id);
}

export function loginArt(id: LoginDesign) {
  const name = id === 'workspace' ? 'workspace-poster' : id === 'rocket' ? 'rocket-background' : id;
  return '/legacy/fayllar/auth-' + name + '.webp';
}

export const stickerLabels = {
  services: ['Xizmatlar', 'Services', 'Услуги'],
  courses: ['Kurslar', 'Courses', 'Курсы'],
  library: ['Kutubxona', 'Library', 'Библиотека'],
  test: ['Testlar', 'Tests', 'Тесты'],
  arena: ['O‘yinlar', 'Games', 'Игры'],
  chat: ['Chat', 'Chat', 'Чат'],
  idea: ['G‘oyalar', 'Ideas', 'Идеи'],
  star: ['Yutuqlar', 'Achievements', 'Достижения'],
  think: ['Qahramon', 'Character', 'Персонаж'],
  graduate: ['Talaba', 'Student', 'Студент'],
  globe: ['Mustaqil o‘quvchi', 'Independent learner', 'Самостоятельное обучение'],
  time: ['Tasdiq kutish', 'Approval pending', 'Ожидание подтверждения'],
} satisfies Record<string, [string, string, string]>;
export type Sticker = keyof typeof stickerLabels;
export const loginStickers: Record<LoginDesign, Sticker[]> = {
  workspace: [],
  rocket: [],
  voxel: ['services', 'courses', 'library'],
  notebook: ['services', 'courses', 'library', 'test', 'arena'],
  comic: ['think'],
  campus: ['services', 'courses', 'library'],
};
export const stepStickers: Sticker[] = ['graduate', 'globe', 'time'];
export const stickerPath = (design: LoginDesign, icon: Sticker) =>
  '/legacy/fayllar/emoji/' + design + '/' + icon + '.webp';

/* ✍️ Kirish oynasidagi yozuvlar: tayyor matnlar va administrator yozganlari (lib/server/login-art.ts). Bo'sh
   qoldirilgan til o'zining tayyor matnida qoladi. */
export type LoginTri = { uz: string; en: string; ru: string };
export type LoginWords = { title?: LoginTri; text?: LoginTri };
export type LoginLook = LoginDesign | 'asl';
export const LOGIN_TITLE_MAX = 60,
  LOGIN_TEXT_MAX = 160;
type Tri = [string, string, string];
export const loginWords: Record<LoginLook, { title: Tri; text: Tri }> = {
  asl: {
    title: ['Xush kelibsiz!', 'Welcome!', 'Добро пожаловать!'],
    text: [
      'Davom etish uchun hisobingizga kiring.',
      'Sign in to continue.',
      'Войдите в аккаунт, чтобы продолжить.',
    ],
  },
  workspace: {
    title: [
      'Hamma ishingiz bir joyda.',
      'Everything you need in one place.',
      'Всё нужное в одном месте.',
    ],
    text: [
      'Xizmatlar, o‘qish, kutubxona va shaxsiy reja bitta hisobda.',
      'Services, learning, library and a personal plan in one account.',
      'Услуги, учёба, библиотека и личный план в одном аккаунте.',
    ],
  },
  rocket: {
    title: ['Maqsad sari tezroq', 'Reach goals faster', 'Быстрее к цели'],
    text: [
      'Shaxsiy yordamchingiz doim yoningizda.',
      'Your personal assistant is always with you.',
      'Ваш личный помощник всегда рядом.',
    ],
  },
  voxel: {
    title: ['Sizning shaxsiy yordamchingiz', 'Your personal assistant', 'Ваш личный помощник'],
    text: [
      'Xizmatlar, o‘qish va kutubxona bir joyda.',
      'Services, learning and library in one place.',
      'Услуги, учёба и библиотека в одном месте.',
    ],
  },
  notebook: {
    title: ['Yordam kerakmi? U shu yerda.', 'Need a hand? Start here.', 'Нужна помощь? Она здесь.'],
    text: [
      'Xizmatni tanlang, ishingizni rejalang va bilimingizni oshiring.',
      'Choose a service, plan your work and keep learning.',
      'Выберите услугу, планируйте дела и учитесь новому.',
    ],
  },
  comic: {
    title: ['G‘oyadan natijagacha', 'From idea to result', 'От идеи до результата'],
    text: [
      'Kerakli xizmat va foydali bilim bir joyda.',
      'The services and knowledge you need in one place.',
      'Нужные услуги и полезные знания в одном месте.',
    ],
  },
  campus: {
    title: [
      'Bugun nimada yordam beramiz?',
      'How can we help you today?',
      'Чем помочь вам сегодня?',
    ],
    text: [
      'O‘qish, xizmatlar va kundalik ishlaringiz uchun yordamchi.',
      'Your assistant for learning, services and daily tasks.',
      'Помощник в учёбе, услугах и повседневных делах.',
    ],
  },
};
export const LOGIN_LOOKS = ['asl', ...Object.keys(loginDesigns)] as LoginLook[];
/** O'z logotipi: dark — to'q fon uchun (bo'lmasa, asosiysi oq lavhada turadi). */
export type LoginLogo = { src: string; dark?: string };
