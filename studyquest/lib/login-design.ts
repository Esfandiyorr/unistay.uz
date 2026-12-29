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
  voxel: ['courses', 'idea', 'star'],
  notebook: ['courses', 'library', 'test', 'arena', 'chat'],
  comic: ['think'],
  campus: ['courses', 'library', 'arena'],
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
    title: ['Bilimdan biznes sari.', 'From learning to building.', 'От знаний к бизнесу.'],
    text: [
      'Kurslar, jonli testlar va o‘yinlar bir joyda.',
      'Courses, live quizzes and games in one place.',
      'Курсы, живые тесты и игры в одном месте.',
    ],
  },
  rocket: {
    title: ['Biznes start', 'Business startup', 'Старт бизнеса'],
    text: ['Bilimdan biznes sari.', 'From learning to building.', 'От знаний к бизнесу.'],
  },
  voxel: {
    title: [
      'Bilimingni qadamma-qadam qur',
      'Build your knowledge step by step',
      'Строй свои знания шаг за шагом',
    ],
    text: [
      'Kursni tanla, mashq qil va natijangni kuzat.',
      'Choose a course, practise and track your progress.',
      'Выбери курс, практикуйся и следи за результатами.',
    ],
  },
  notebook: {
    title: ['G‘oyani yoz. Sinab ko‘r.', 'Write it down. Try it out.', 'Запиши идею. Попробуй.'],
    text: [
      'Darslardan ilhom ol, testlarda bilimingni tekshir.',
      'Get inspired by lessons and test your knowledge.',
      'Вдохновляйся уроками и проверяй знания в тестах.',
    ],
  },
  comic: {
    title: [
      'G‘oyadan ilk mahsulotgacha',
      'From idea to first product',
      'От идеи до первого продукта',
    ],
    text: [
      'O‘rganganlaringni o‘z loyihangda sinab ko‘r.',
      'Try what you learn in your own project.',
      'Примени новые знания в своём проекте.',
    ],
  },
  campus: {
    title: ['Bugun nimani o‘rganamiz?', 'What will we learn today?', 'Что изучим сегодня?'],
    text: [
      'Unistay.uz bilan darslaringni davom ettir.',
      'Continue learning with Unistay.uz.',
      'Продолжай учиться с Unistay.uz.',
    ],
  },
};
export const LOGIN_LOOKS = ['asl', ...Object.keys(loginDesigns)] as LoginLook[];
/** O'z logotipi: dark — to'q fon uchun (bo'lmasa, asosiysi oq lavhada turadi). */
export type LoginLogo = { src: string; dark?: string };
