import { describe, expect, it, vi } from 'vitest';
vi.mock('@/components/provider', () => ({ useApp: () => ({ lang: 'uz' }) }));
import { courseTemplate } from '@/components/courses/template';
import { EXAMPLE, exampleOf } from '@/components/courses/terms';
import { BLANK, courseChecks, draftProblems, type WorkDraft } from '@/lib/courses/draft';
import { draftInput } from '@/lib/server/unistay/teacher-courses';
import { groupReport } from '@/lib/courses/group-report';
import { tr } from '@/lib/points';
import type { Lang } from '@/lib/types';

/* [54] shartli misol, [55] uch darsli andoza, [72] rahbar uchun ismsiz hisobot. */
const make = (lang: Lang) =>
  courseTemplate((uz, en, ru, key, vars) => tr(lang, uz, en, ru, key, vars), lang, 'Sinov kursi');
/** O'qituvchi hamma belgili joyni o'z matni bilan almashtirdi. */
const filled = (d: WorkDraft): WorkDraft => {
  let n = 0;
  return JSON.parse(JSON.stringify(d).replace(/\[✍[^\]]*\]/g, () => 'matn ' + ++n));
};

describe('uch darsli andoza', () => {
  it.each(['uz', 'en', 'ru'] as const)(
    '%s: server qabul qiladi va kerakli qismlari bor',
    (lang) => {
      const d = make(lang);
      expect(draftInput.safeParse(d).success).toBe(true);
      expect(d.lang).toBe(lang);
      expect(d.lessons).toHaveLength(3);
      expect(d.lessons.map((l) => !!l.trial)).toEqual([true, false, false]);
      expect(d.lessons[2].quiz!.questions).toHaveLength(2);
      expect(JSON.stringify(d.lessons[1])).toContain(BLANK);
      // narx, foiz yoki muddat va'da qilinmaydi
      expect(JSON.stringify(d)).not.toMatch(/%|so‘m|UZS|сум/);
    },
  );
  it('to‘ldirilmagan andoza ko‘rikka ketmaydi, to‘ldirilgani ketadi', () => {
    const d = make('uz');
    expect(courseChecks(d)).toEqual({ practice: true, filled: false, sample: true });
    const bad = draftProblems(d).filter((p) => p.code === 'blanks');
    expect(bad.map((p) => p.lesson)).toEqual([undefined, ...d.lessons.map((l) => l.id)]);
    const ok = filled(d);
    for (const l of ok.lessons) for (const q of l.quiz?.questions || []) q.answer = q.options![0];
    expect(draftProblems(ok)).toEqual([]);
    expect(courseChecks(ok).filled).toBe(true);
  });
  it('har safar yangi identifikatorlar', () => {
    expect(make('uz').lessons[0].id).not.toBe(make('uz').lessons[0].id);
  });
});

describe('daromad misoli', () => {
  it('amaldagi hisoblash bilan bir xil: 100 000, 50%, 20 000 qaytdi', () => {
    const e = exampleOf();
    expect(EXAMPLE).toEqual({ price: 100_000, bps: 5000, back: 20_000 });
    expect(e.sold).toEqual({ payee: 5_000_000, platform: 5_000_000, surplus: 0 });
    expect(e.left).toEqual({ payee: 4_000_000, platform: 4_000_000, surplus: 0 });
  });
});

describe('rahbar uchun hisobot', () => {
  const lessons = [
    { id: 'a', title: 'Boshlang‘ich', quiz: true },
    { id: 'b', title: 'Dars', quiz: false },
    { id: 'c', title: 'Yakuniy', quiz: true },
  ];
  const row = (i: number, scores: Record<string, number>, read = 3) => ({
    id: 'u' + i,
    name: 'Maxfiy Ism' + i,
    group: 'R-1',
    read,
    at: 1,
    scores,
  });
  it('faqat umumiy sonlar; ism va har kimning natijasi yo‘q', () => {
    const rows = [40, 50, 30, 60, 20].map((n, i) => row(i, { a: n, c: n + 30 }));
    rows.push(row(9, { a: 10 }, 0));
    const r = groupReport({ lessons, rows }, 'R-1')!;
    expect(r).toMatchObject({ people: 6, started: 6, finished: 5 });
    expect(r.growth).toEqual({ people: 5, first: 40, last: 70 });
    expect(r.tests).toEqual([
      { title: 'Boshlang‘ich', taken: 6, avg: 35 },
      { title: 'Yakuniy', taken: 5, avg: 70 },
    ]);
    expect(JSON.stringify(r)).not.toMatch(/Maxfiy|"u\d/);
  });
  it('5 kishidan kam bo‘lsa raqam berilmaydi', () => {
    const rows = [1, 2, 3, 4].map((i) => row(i, { a: 50, c: 60 }));
    expect(groupReport({ lessons, rows }, 'R-1')).toBeNull();
    const five = [...rows, row(5, {}, 0)];
    const r = groupReport({ lessons, rows: five }, 'R-1')!;
    expect(r.tests.map((t) => t.avg)).toEqual([null, null]);
    expect(r.growth).toBeNull();
  });
});
