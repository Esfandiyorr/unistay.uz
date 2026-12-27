import { describe, expect, it } from 'vitest';
import { readRoad, roadGaps, roadPlan, type Road } from '@/lib/roadmap';
import { retune, schedule } from '@/lib/life-plan';

/* 🗺 Yo'l xaritasi: matnni o'qish, tekshirish va shaxsiy rejaga aylantirish. */
const DAY1 = '2026-12-28';
const step = (title: string, minutes = 60, weekly = false) => ({
  title,
  ok: '',
  minutes,
  ...(weekly ? { weekly } : {}),
});
const road = (over: Partial<Road> = {}): Road => ({
  goal: 'kasb',
  title: 'SMM mutaxassisi',
  note: '',
  weeks: 8,
  minutes: 120,
  stages: [
    { title: 'Boshlash', steps: [step('Kurs tanlash'), step('Reja'), step('Mashq', 90, true)] },
    { title: 'Amaliyot', steps: [step('Birinchi ish', 240)] },
  ],
  ...over,
});
describe('yo‘l xaritasi', () => {
  it('matndan o‘qiydi: bosqich, vaqt, mezon, haftalik; ro‘yxat belgilari tashlanadi', () => {
    expect(
      readRoad(
        '## **Asosiy ko‘nikmalar**\n- Kurs tanlash | 32 daqiqa | Kurs tanlandi\n2. Reja yozish\n---\nhar hafta: Dars | 180\n\n# Amaliyot\n* Ish | 99999',
      ),
    ).toEqual([
      {
        title: 'Asosiy ko‘nikmalar',
        steps: [
          { title: 'Kurs tanlash', ok: 'Kurs tanlandi', minutes: 30 },
          { title: 'Reja yozish', ok: '', minutes: 60 },
          { title: 'Dars', ok: '', minutes: 180, weekly: true },
        ],
      },
      { title: 'Amaliyot', steps: [{ title: 'Ish', ok: '', minutes: 600 }] },
    ]);
    expect(readRoad(' \n ')).toEqual([]);
    expect(readRoad('3 ta mijoz topish')[0].steps[0].title).toBe('3 ta mijoz topish');
  });
  it('to‘liq bo‘lmagan xarita yuborilmaydi', () => {
    expect(roadGaps(road())).toBe('');
    expect(roadGaps(road({ title: '' }))).toContain('nomini');
    expect(roadGaps(road({ stages: [] }))).toContain('bosqich');
    expect(roadGaps(road({ stages: [{ title: 'Bir', steps: [step('')] }] }))).toContain('nomsiz');
    expect(
      roadGaps(road({ stages: [{ title: 'Bir', steps: [step('Mashq', 60, true)] }] })),
    ).toContain('bir martalik');
  });
  it('shaxsiy rejaga aylanadi: vaqtdan oshmaydi, bosqichlar tartibi va nomi saqlanadi', () => {
    const d = roadPlan(road(), { start: DAY1, minutes: 60, days: [3, 1, 3] });
    expect(d.days).toEqual([1, 3]);
    expect(d.road).toEqual(['Boshlash', 'Amaliyot']);
    const s = schedule(d, DAY1);
    expect(s.total).toBe(3);
    for (const k of s.weeks) expect(k.minutes).toBeLessThanOrEqual(60);
    expect(s.weeks[0].slots[0].title).toBe('Kurs tanlash');
    expect(s.weeks.find((k) => k.slots.some((x) => x.ref === '2x1'))!.w).toBeGreaterThanOrEqual(4);
    // muddat uzaysa tayyor shablon bosqichlari qo'shilib qolmaydi
    const long = retune(d, { title: d.title, end: '2027-12-31', minutes: 60, days: d.days });
    expect(long.weekly).toHaveLength(2);
    expect(long.steps).toEqual(d.steps);
  });
});
