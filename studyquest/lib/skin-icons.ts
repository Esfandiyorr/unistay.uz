import catalog from '@/public/legacy/fayllar/emoji/catalog.json';
import { isIllustrated } from './skins';

export const icons = catalog.icons;
export const groups = catalog.groups;
export const navIcons: Record<string, string> = {
  bozor: 'shop',
  home: 'home',
  courses: 'courses',
  course: 'courses',
  badges: 'trophy',
  library: 'library',
  arena: 'arena',
  profile: 'profile',
  chat: 'chat',
  ranking: 'chart',
  services: 'services',
  quiz: 'test',
  savollar: 'help',
  yangiliklar: 'bell',
  mashq: 'test',
  xaridlar: 'cart',
  reja: 'document',
  grantlar: 'graduate',
  telefonda: 'bag',
  pasport: 'profile',
};
export const visualIcons: Record<string, string> = {
  ...catalog.siteVisuals,
  ...Object.fromEntries(
    Object.entries({
      start: 'rocket',
      courses: 'courses',
      group: 'team',
      deadlines: 'time',
      purchases: 'cash',
      teach: 'graduate',
      market: 'shop',
      grants: 'globe',
      plan: 'scoring',
      passport: 'document',
      invite: 'handshake',
      orders: 'receipt',
      asks: 'chat',
      saved: 'library',
      awards: 'trophy',
      security: 'shield',
      design: 'idea',
      course: 'courses',
    }).map(([k, id]) => ['/visuals/cabinet/' + k, id]),
  ),
  '/visuals/quiz/test': 'test',
  '/visuals/home/team': 'team',
  ...Object.fromEntries(Object.entries(navIcons).map(([k, id]) => ['/visuals/nav/' + k, id])),
};
const normal = (e: string) => e.replace(/\ufe0f/g, '');
const byGlyph = new Map(icons.map((i) => [normal(i.emoji), i.id]));
byGlyph.set('💡', 'idea');
export const iconFor = (e: string, path = '') => visualIcons[path] || byGlyph.get(normal(e));
export function iconPath(skin: string, id?: string) {
  return isIllustrated(skin) && id && icons.some((i) => i.id === id)
    ? '/legacy/fayllar/emoji/' + skin + '/' + id + '.webp'
    : '';
}

export function iconUses(id: string) {
  return Object.entries(visualIcons)
    .filter(([, i]) => i === id)
    .map(([p]) => p);
}
export function symbolLabel(id: string) {
  return icons.find((i) => i.id === id)?.label || id;
}
export function placementTitle(path: string) {
  const [, , area, name] = path.split('/');
  const id = visualIcons[path] || name;
  const label = symbolLabel(id);
  if (area === 'topics')
    return (
      name.split('-')[0].slice(1) +
      '-mavzu · ' +
      label +
      ' (' +
      (name.endsWith('icon') ? 'belgi' : name.endsWith('1') ? 'chap' : 'o‘ng') +
      ')'
    );
  if (area === 'cabinet')
    return (
      (
        {
          start: 'Boshlash',
          courses: 'Kurslar',
          group: 'Guruh',
          deadlines: 'Muddatlar',
          purchases: 'Xaridlar',
          teach: 'O‘qitish',
          market: 'Bozor',
          grants: 'Grantlar',
          plan: 'Reja',
          passport: 'Pasport',
          invite: 'Taklif',
          orders: 'Buyurtmalar',
          asks: 'Muloqot',
          saved: 'Saqlangan kitoblar',
          awards: 'Yutuqlar',
          security: 'Xavfsizlik',
          design: 'Dizaynlar',
          course: 'Kurs muqovasi',
        } as Record<string, string>
      )[name] || label
    );
  if (area === 'nav')
    return (
      (
        {
          badges: 'Yutuqlar',
          ranking: 'Reyting',
          profile: 'Profil',
          home: 'Bosh sahifa',
          pasport: 'Pasport',
          reja: 'Reja',
          telefonda: 'Telefonda',
          savollar: 'Savollar',
          yangiliklar: 'Yangiliklar',
          mashq: 'Mashq',
          xaridlar: 'Xaridlar',
          grantlar: 'Grantlar',
          course: 'Kurs',
          bozor: 'Bozor',
        } as Record<string, string>
      )[name] || label
    );
  return (
    (
      {
        library: 'Kutubxona',
        arena: 'O‘yinlar',
        courses: 'Kurslar',
        team: 'Birga o‘rganish',
        services: 'Xizmatlar',
        chat: 'Muloqot',
        test: 'Testlar',
        trophy: 'Yutuqlar',
      } as Record<string, string>
    )[id] || label
  );
}
