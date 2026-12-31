import { describe, expect, it } from 'vitest';
import { personalResult, type ResultRun } from '@/lib/personal-result';

/* 📈 35: shaxsiy natija hisobi */
const run = (series: string, at: number, right: number, total = 10): ResultRun => ({
  series,
  at,
  right,
  total,
});
describe('shaxsiy natija', () => {
  it('hech narsa ishlanmagan: son o‘rniga nima kerakligi', () => {
    expect(personalResult([], [])).toEqual({
      done: 0,
      right: 0,
      total: 0,
      pct: null,
      growth: null,
      need: 'first',
    });
  });
  it('bitta urinish: ulush bor, o‘sish yo‘q', () => {
    expect(personalResult([run('q:a', 1, 6)], [])).toMatchObject({
      done: 1,
      pct: 60,
      growth: null,
      need: 'again',
    });
  });
  it('o‘sish faqat bir xil mashq ichida; tartib vaqt bo‘yicha', () => {
    expect(personalResult([run('q:a', 1, 2), run('q:b', 2, 9)], []).growth).toBeNull();
    const r = personalResult([run('q:a', 3, 9), run('q:a', 1, 4), run('q:a', 2, 6)], []);
    expect(r).toMatchObject({ done: 3, growth: 40 });
    expect(r.need).toBeUndefined();
  });
  it('pasayish ham yashirilmaydi, o‘zgarmagani 0', () => {
    expect(personalResult([run('x', 1, 8), run('x', 2, 5)], []).growth).toBe(-30);
    expect(personalResult([run('x', 1, 5), run('x', 2, 5)], []).growth).toBe(0);
  });
  it('mavzu testi ulushga kiradi, lekin o‘sish hisobiga aralashmaydi; ulush 100% dan oshmaydi', () => {
    expect(personalResult([], [{ right: 12, total: 10 }])).toMatchObject({
      done: 1,
      pct: 100,
      growth: null,
      need: 'again',
    });
  });
});
