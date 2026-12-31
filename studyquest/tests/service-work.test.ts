import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_BASE, fileNeed, workName, workNames } from '../lib/service-work';
import { onDay, quoteOf, type Tariff } from '../lib/service-tariff';
import { SERVICE_KINDS } from '../lib/services';
import { canonPlan, planDraft, planInput, planOf } from '../components/backoffice/plan-fields';

/* [44] [45] [46] [47] — aniq nomlar, fayl talabi, ish rejasi va «oldin — keyin» misoli. */
const kind = (id: string) => SERVICE_KINDS.find((k) => k.id === id)!;

describe('[46] ilmiy yordam nomlari', () => {
  it('yo‘nalishdan aniq nom yasaladi, xizmat id va asl nomi o‘zgarmaydi', () => {
    expect(workName(kind('kurs-ishi'), 'edit')[0]).toBe('Kurs ishini tahrirlash');
    expect(workName(kind('bmi'), 'consult')[0]).toBe('BMI bo‘yicha maslahat');
    expect(kind('kurs-ishi').name[0]).not.toBe(workName(kind('kurs-ishi'))[0]);
  });
  it('hech bir nom ishni yozib berishni va’da qilmaydi', () => {
    for (const k of SERVICE_KINDS.filter((x) => x.help))
      for (const n of workNames(k))
        expect(n.join(' | ')).not.toMatch(/yozib ber|yozish\b|write for|written for|написание/i);
  });
  it('administrator nomni almashtirsa uniki ko‘rinadi', () => {
    const k = { ...kind('bmi'), name: ['Diplom', 'Diploma', 'Диплом'] as [string, string, string] };
    expect(workName(k)[0]).toBe('Diplom');
    expect(workName(k, 'edit')[0]).toMatch(/^Diplom — /);
  });
  it('qidiruv yo‘nalish nomlarini va eski nomni biladi', () => {
    const all = workNames(kind('bmi')).map((n) => n[0]);
    expect(all).toContain('BMI bo‘yicha maslahat');
    expect(all).toContain(kind('bmi').name[0]);
  });
});

describe('[44] fayl talabi', () => {
  it('tarjima va tahrirda shart, maslahatda ixtiyoriy', () => {
    expect(fileNeed(kind('tarjima'))).toBe('must');
    expect(fileNeed(kind('kurs-ishi'), 'edit')).toBe('must');
    expect(fileNeed(kind('kurs-ishi'), 'consult')).toBe('free');
  });
  it('administrator sozlamasi maslahatni majburiy qila olmaydi', () => {
    expect(fileNeed({ id: 'bmi', file: 'must' }, 'consult')).toBe('free');
    expect(fileNeed({ id: 'tarjima', file: 'free' })).toBe('free');
  });
  it('kun almashsa eski soat qolib ketmaydi', () => {
    expect(onDay({ ready: '2027-01-10', time: '18:00' }, '2027-01-12').time).toBeUndefined();
    expect(onDay({ ready: '2027-01-10', time: '18:00' }, '2027-01-10').time).toBe('18:00');
  });
});

describe('[45] katta buyurtma rejasi', () => {
  const t: Tariff = {
    unit: 'slayd',
    base: 5000,
    min: 5,
    max: 60,
    days: 3,
    fixes: 2,
    plan: { from: 30, first: 2, steps: ['Reja', 'Namuna', 'To‘liq ish'], accept: 'Ma’qullangan' },
  } as Tariff;
  const at = (qty: number) => quoteOf(t, { qty, extras: [], rush: false });
  it('30 slaydda 2 slaydlik namuna, kichik ishda reja majburlanmaydi', () => {
    expect(at(30).plan).toEqual({
      first: 2,
      steps: ['Reja', 'Namuna', 'To‘liq ish'],
      accept: 'Ma’qullangan',
    });
    expect(at(29).plan).toBeUndefined();
  });
  it('shakl bo‘sh bo‘lsa hech narsa yuborilmaydi', () => {
    const d = { ...planDraft({}), ready: '' };
    expect(planInput(d)).toEqual({});
    expect(planOf(d)).toBeUndefined();
    // soat kunsiz yuborilmaydi
    expect(planInput({ ...d, time: '18:00' })).toEqual({});
    expect(canonPlan(planDraft({}))).toBe(canonPlan(planDraft({ offer: {} })));
  });
});

describe('[47] oldin — keyin', () => {
  it('o‘zimiz yasagan misol qoralamada va rasmlari joyida', () => {
    for (const d of Object.values(DEMO_BASE)) {
      expect(d.on).toBeUndefined();
      expect(d.from).toBe('own');
      for (const f of Object.values(d.art)) expect(existsSync('public' + f)).toBe(true);
    }
  });
});
