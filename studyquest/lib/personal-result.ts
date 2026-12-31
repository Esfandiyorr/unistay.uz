/* 📈 35: mustaqil o'qiydigan odamning shaxsiy natijasi — bajarilgan mashqlar, to'g'ri javoblar ulushi va avvalgi
   urinishlarga nisbatan o'sish. Bu guruh bahosi emas: jurnal, ball va reyting hisobiga umuman ta'sir qilmaydi.
   Hisob faqat serverda saqlangan natijalardan: soxta yoki taxminiy son yo'q. */

/** Bitta urinish: nechta savoldan nechtasi to'g'ri. series — faqat bir xil mashq o'zaro taqqoslanadi. */
export type ResultRun = { series: string; at: number; right: number; total: number };
/** Taqdimot ichidagi mavzu testi: serverda urinishlar alohida saqlanmaydi, faqat jami to'g'ri topilgani bor. */
export type TopicResult = { right: number; total: number };
export type PersonalResult = {
  /** bajarilgan mashqlar soni: test urinishlari, xatolar mashqi, yakuniy sinovlar va ishlangan mavzu testlari */
  done: number;
  right: number;
  total: number;
  /** to'g'ri javoblar ulushi, 0–100; savol bo'lmasa — null */
  pct: number | null;
  /** oxirgi urinish avvalgilarining o'rtachasidan necha punkt farq qiladi; taqqoslab bo'lmasa — null */
  growth: number | null;
  /** o'sish uchun yana nima kerak: first — hali mashq yo'q, again — bir mashqni qayta ishlash kerak */
  need?: 'first' | 'again';
};

const pct = (r: { right: number; total: number }) => (r.right * 100) / r.total;

export function personalResult(runs: ResultRun[], topics: TopicResult[]): PersonalResult {
  const ok = runs.filter((r) => r.total > 0).sort((a, b) => a.at - b.at);
  const all = [...ok, ...topics.filter((t) => t.total > 0)];
  const right = all.reduce((n, r) => n + Math.min(r.right, r.total), 0),
    total = all.reduce((n, r) => n + r.total, 0);
  const by = new Map<string, ResultRun[]>();
  for (const r of ok) by.set(r.series, [...(by.get(r.series) || []), r]);
  const steps = [...by.values()]
    .filter((list) => list.length > 1)
    .map((list) => {
      const before = list.slice(0, -1);
      return pct(list[list.length - 1]) - before.reduce((n, r) => n + pct(r), 0) / before.length;
    });
  const growth = steps.length
    ? Math.round(steps.reduce((n, x) => n + x, 0) / steps.length) || 0
    : null;
  return {
    done: all.length,
    right,
    total,
    pct: total ? Math.round((right * 100) / total) : null,
    growth,
    ...(growth === null ? { need: all.length ? ('again' as const) : ('first' as const) } : {}),
  };
}
