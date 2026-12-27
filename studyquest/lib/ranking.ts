/* 🏆 Reytingda kim kimni ko'radi (administrator sozlaydi: Sayt boshqaruvi → «Reyting»):
     group — har kim faqat o'z guruhini (standart);
     all   — umumiy reyting: hamma guruhlar birga.
   Guruhi yo'q odamga ikkala holatda ham ro'yxat berilmaydi: saytda ro'yxatdan o'tish hammaga ochiq, reyting esa
   qatnashchilarning ismi va ballidan iborat. Administrator doim hammani ko'radi. */
export type RankingScope = 'group' | 'all';
export type RankingSetting = { scope: RankingScope; at: number; by: string };

export const rankingScopeOf = (v: unknown): RankingScope => (v === 'all' ? 'all' : 'group');

/** O'quvchi shu qatorni ko'radimi (group — uning tasdiqlangan guruhi, bo'lmasa ''). */
export const learnerSees =
  (group: string, scope: RankingScope) =>
  (r: { classId: string }): boolean =>
    !!group && (scope === 'all' || r.classId === group);
