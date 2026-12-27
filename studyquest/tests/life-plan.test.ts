import { describe, expect, it } from 'vitest';
import {
  addDays,
  addStep,
  dropStep,
  editStep,
  GOALS,
  later,
  lifeMine,
  LIFE,
  markDone,
  newPlan,
  retune,
  schedule,
  stepOf,
  undo,
  type Goal,
  type LifeData,
  type LifePlan,
} from '@/lib/life-plan';
import { lifeWords } from '@/lib/life-text';

/* 🎯 23: jadval hisobi. Kun — sun'iy, tashqi xizmat yo'q. */
const DAY1 = '2027-01-04'; // dushanba
const make = (goal: Goal, weeks: number, minutes = 120, days = [1, 3, 6]) =>
  newPlan({ goal, title: 'Sinov', start: DAY1, end: addDays(DAY1, weeks * 7 - 1), minutes, days });
const rows = (d: LifeData, today = DAY1) =>
  schedule(d, today).weeks.map((k) => k.slots.map((x) => [x.tpl, x.minutes]));
function sound(d: LifeData, today: string) {
  const s = schedule(d, today);
  for (const k of s.weeks.filter((x) => x.w >= s.cur)) {
    expect(k.slots.length).toBeGreaterThan(0);
    const done = k.slots.filter((x) => x.done);
    if (done.length <= LIFE.perWeek) expect(k.slots.length).toBeLessThanOrEqual(LIFE.perWeek);
    if (done.reduce((a, x) => a + x.minutes, 0) <= d.minutes)
      expect(k.minutes).toBeLessThanOrEqual(d.minutes);
  }
  return s;
}
describe('23: shaxsiy reja hisobi', () => {
  it('ikki soatli hafta: 20 + 60 + 40 daqiqa, qulay kunlarga bo‘linadi', () => {
    const d = make('biznes', 1);
    expect(rows(d)).toEqual([
      [
        ['biznes-1-1', 20],
        ['biznes-1-2', 60],
        ['biznes-1-3', 40],
      ],
    ]);
    const s = schedule(d, DAY1);
    expect(s.over).toBe(0);
    expect(s.weeks[0].slots.map((x) => x.date)).toEqual(['2027-01-04', '2027-01-06', '2027-01-09']);
  });
  it('hamma maqsad, muddat va vaqtda jami vaqt oshmaydi, har haftada 1–3 vazifa', () => {
    for (const g of GOALS)
      for (const weeks of [1, 2, 4, 13, 26, 52, 104, 156, 208])
        for (const m of [30, 60, 90, 120, 300, 1200]) {
          const d = make(g, weeks, m);
          const s = sound(d, DAY1);
          expect(d.weekly.length).toBe(weeks < 3 ? 1 : weeks < 6 ? 2 : weeks < 10 ? 3 : 4);
          // hamma qadam jadvalda to'liq bor
          for (const x of d.steps)
            expect(
              s.weeks
                .flatMap((k) => k.slots)
                .reduce((a, y) => a + (y.ref === x.id ? y.minutes : 0), 0),
            ).toBe(x.minutes);
          if (weeks >= 8) expect(s.weeks.length).toBeGreaterThanOrEqual(weeks);
        }
  });
  it('120 → 60: bajarilgani saqlanadi, qolgani qayta taqsimlanadi', () => {
    let d = make('biznes', 1);
    d = markDone(d, '1a', 'x1', DAY1, 5)!;
    const next = retune(d, { title: d.title, end: d.end, minutes: 60, days: d.days });
    expect(next.steps.find((x) => x.id === '1a')).toEqual(d.steps.find((x) => x.id === '1a'));
    const s = sound(next, DAY1);
    expect(s.done).toBe(1);
    expect(s.weeks.map((k) => k.slots.map((x) => x.minutes))).toEqual([
      [20, 40],
      [20, 40],
    ]);
    expect(s.over).toBe(1);
    // bir hafta to'liq bajarilgandan keyin vaqt kamaysa — shu haftaga yangi vazifa qo'shilmaydi
    let all = markDone(d, '1b', 'x2', DAY1, 6)!;
    all = retune(all, { title: '', end: d.end, minutes: 60, days: d.days });
    expect(schedule(all, DAY1).weeks[0].slots.every((x) => x.done)).toBe(true);
  });
  it('bajarilmagan vazifa joriy haftaga o‘tadi, tarix o‘z haftasida qoladi', () => {
    const d = markDone(make('biznes', 13), '1a', 'x', DAY1, 5)!;
    const s = sound(d, addDays(DAY1, 21));
    expect(s.cur).toBe(3);
    expect(s.weeks[0]).toMatchObject({ w: 0, slots: [{ ref: '1a', done: 5 }] });
    expect(s.weeks[1]).toMatchObject({ w: 3, slots: [{ ref: '1b' }, { ref: '1c' }, {}] });
  });
  it('haftalik mashg‘ulot: bajarish, qaytarish, o‘tkazib yuborish va to‘xtatish', () => {
    const d = make('til', 13, 180);
    const ref = schedule(d, DAY1).weeks[0].slots.find((x) => x.weekly)!.ref;
    const done = markDone(d, ref, 'w1', DAY1, 9)!;
    expect(done.steps.at(-1)).toMatchObject({ id: 'w1', rep: '0@0', minutes: 150 });
    expect(markDone(done, ref, 'w2', DAY1, 9)).toBeNull();
    expect(undo(done, 'w1')).toEqual(d);
    expect(markDone(d, '0@1', 'w3', DAY1, 9)).toBeNull();
    const skip = later(d, ref, 'w4', DAY1)!;
    expect(schedule(skip, DAY1).weeks[0].slots.some((x) => x.weekly)).toBe(false);
    expect(schedule(skip, DAY1).weeks[1].slots.some((x) => x.weekly)).toBe(true);
    const off = dropStep(d, ref)!;
    expect(
      schedule(off, DAY1)
        .weeks.flatMap((k) => k.slots)
        .some((x) => x.ref === '0@1'),
    ).toBe(false);
  });
  it('surish, tahrirlash, qo‘shish va o‘chirish', () => {
    const d = make('biznes', 4);
    const moved = later(d, '1a', 'x', DAY1)!;
    expect(schedule(moved, DAY1).weeks[0].slots.some((x) => x.ref === '1a')).toBe(false);
    expect(schedule(moved, DAY1).weeks[1].slots[0].ref).toBe('1a');
    const t = { title: 'O‘z ishim', ok: 'Tugadi', minutes: 25 };
    expect(editStep(d, '1a', t)!.steps[0]).toMatchObject(t);
    const added = addStep(d, t, true, 'mine', DAY1);
    expect(schedule(added, DAY1).weeks[0].slots[0]).toMatchObject({ ref: 'mine', ...t });
    expect(dropStep(added, 'mine')).toEqual(d);
    const done = markDone(d, '1a', 'x', DAY1, 1)!;
    expect(dropStep(done, '1a')).toBeNull();
    expect(editStep(done, '1a', t)).toBeNull();
    for (const f of [markDone(d, 'yo‘q', 'x', DAY1, 1), later(d, '9@0', 'x', DAY1), undo(d, '1a')])
      expect(f).toBeNull();
  });
  it('muddat uzaysa bosqich qo‘shiladi, qisqarsa hech narsa o‘chmaydi', () => {
    const d = make('kasb', 1);
    const long = retune(d, { ...d, end: addDays(DAY1, 26 * 7 - 1) });
    expect([long.weekly.length, long.steps.length]).toEqual([4, 12]);
    const short = retune(long, { ...long, end: d.end });
    expect(short.steps.length).toBe(12);
    expect(schedule(short, DAY1).over).toBeGreaterThan(0);
  });
  it('tanaffusda va boshlanmagan rejada «Bugun» bo‘sh; bir nechta rejadan eng yaqini', () => {
    const p = (over: Partial<LifePlan>): LifePlan => ({
      ...make('biznes', 4, 120, [3]),
      id: 'a',
      v: 0,
      state: 'active',
      remind: false,
      ...over,
    });
    expect(lifeMine([p({ state: 'paused' })], DAY1)).toEqual({ n: 1, paused: 1 });
    expect(lifeMine([p({})], '2026-12-30')).toEqual({ n: 1, paused: 0 });
    const m = lifeMine([p({}), p({ id: 'b', days: [1] })], DAY1);
    expect(m.next).toMatchObject({ plan: 'b', days: 0, tpl: 'biznes-1-1' });
    expect(m.week!.done).toBe(0);
  });
  it('har shablon qadamining uch tilda nomi va mezoni bor', () => {
    for (const i of [0, 1, 2]) {
      const W = lifeWords((...x) => x[i] as string);
      for (const g of GOALS) {
        const d = make(g, 52);
        for (const x of [...d.steps, ...d.weekly]) {
          expect(stepOf(x.tpl)).toBeTruthy();
          expect(W.step[x.tpl!].every((t) => t.length > 2)).toBe(true);
        }
        for (let k = 1; k <= 4; k++) expect(W.stage[g + '-' + k]).toBeTruthy();
      }
    }
  });
});
