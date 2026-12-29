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
