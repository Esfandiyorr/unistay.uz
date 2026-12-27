import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { anonymize } from '@/lib/server/unistay/accounts';
import { query } from '@/lib/server/unistay/db';
import { homeMine } from '@/lib/server/home-facts';
import { sweepLife } from '@/lib/server/life';
import * as access from '@/lib/server/topic-access';
import {
  addDays,
  nextSlot,
  schedule,
  thisWeek,
  type LifePlan,
  type LifeView,
} from '@/lib/life-plan';
import { tashDay } from '@/lib/commerce/time';
import { GET as lifeGet, POST as lifePost } from '@/app/api/life/route';
import { GET as cabinetGet } from '@/app/api/cabinet/route';
import { GET as noticesGet } from '@/app/api/notices/route';
import { POST as searchPost } from '@/app/api/search/route';
import { APP_URL, OWNER_URL, account, call, start, stop, type Person } from './commerce-app';

/* 🎯 23: shaxsiy reja — haqiqiy PostgreSQL va API, sun'iy hisoblar. Tashqi xizmat chaqirilmasligi ham tekshiriladi. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const run = APP_URL && OWNER_URL ? describe : describe.skip;
const API = '/api/life';
const get = (p: Person | null, q = '') => call(lifeGet, p, API + q);
const act = (p: Person | null, body: unknown) => call(lifePost, p, API, body);
const view = async (p: Person) => (await get(p)).json as LifeView;
const done = async (p: Person, body: unknown) => {
  const r = await act(p, body);
  expect(r.status, r.text).toBe(200);
  return r.json as LifeView;
};
const today = () => tashDay(Date.now());
let turn = 0;
const rid = () => 'sinovreja' + String(++turn).padStart(12, '0');
const setup = (over = {}) => ({
  op: 'create',
  rid: rid(),
  goal: 'biznes',
  title: 'Kichik do‘kon ochish',
  start: today(),
  end: addDays(today(), 90),
  minutes: 120,
  days: [1, 2, 3, 4, 5, 6, 7],
  remind: false,
  ...over,
});
const at = (p: LifePlan) => ({ id: p.id, v: p.v });
const week = (p: LifePlan) => thisWeek(schedule(p, today()))!;
const actorOf = (p: Person) => ({ id: p.id, uid: p.id, role: 'student', name: p.name }) as never;
const notices = async (p: Person) =>
  (await call(noticesGet, p, '/api/notices')).json.list as {
    title: string;
    body: string;
    url: string;
  }[];
/** Toshkent vaqti bilan shu kunning soati. */
const hour = (day: string, h: number) => Date.parse(`${day}T00:00:00Z`) + (h - 5) * 3_600_000;

run('23: shaxsiy reja (PostgreSQL)', () => {
  let anvar: Person, malika: Person, admin: Person;
  beforeAll(async () => {
    await start('+life-ai,+my-cabinet,+smart-search');
    anvar = await account('Anvar Sinovov');
    malika = await account('Malika Sinovova', 'student', { group: 'AB-101' });
    admin = await account('Admin Sinovov', 'admin');
  });
  afterAll(stop);

  it('modul yopiq — API, kabinet, bosh sahifa, qidiruv va eslatma yopiq; kirilmagan — 401', async () => {
    const on = process.env.UNISTAY_MODULES;
    process.env.UNISTAY_MODULES = '+my-cabinet,+smart-search';
    try {
      expect((await get(anvar)).status).toBe(404);
      expect((await act(anvar, setup())).status).toBe(404);
      expect((await call(cabinetGet, anvar, '/api/cabinet')).json.life).toBeUndefined();
      expect((await homeMine(actorOf(anvar))).life).toBeUndefined();
      expect(
        (await call(searchPost, anvar, '/api/search', { q: 'reja', ui: 'uz' })).text,
      ).not.toContain('#reja');
    } finally {
      process.env.UNISTAY_MODULES = on;
    }
    expect((await get(null)).status).toBe(401);
    expect((await act(null, setup())).status).toBe(401);
    expect((await call(searchPost, anvar, '/api/search', { q: 'reja', ui: 'uz' })).text).toContain(
      '#reja',
    );
  });

  it('kursi yo‘q odam birinchi rejani tashqi xizmatsiz tuzadi; takror so‘rov ikkinchi reja ochmaydi', async () => {
    const net = vi.spyOn(globalThis, 'fetch');
    expect((await view(anvar)).plans).toEqual([]);
    // reja yo'q: bosh sahifada «0» emas, umuman ko'rsatkich yo'q
    expect((await homeMine(actorOf(anvar))).life).toBeUndefined();
    const body = setup();
    const [a, b] = await Promise.all([act(anvar, body), act(anvar, body)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const v = await view(anvar);
    expect(v.plans).toHaveLength(1);
    const p = v.plans[0];
    const s = schedule(p, today());
    expect(s.over).toBe(0);
    for (const k of s.weeks) {
      expect(k.minutes).toBeLessThanOrEqual(120);
      expect(k.slots.length).toBeGreaterThan(0);
      expect(k.slots.length).toBeLessThanOrEqual(3);
    }
    expect(net).not.toHaveBeenCalled();
    net.mockRestore();
    const cab = (await call(cabinetGet, anvar, '/api/cabinet')).json;
    expect(cab.life).toMatchObject({ v: { n: 1, paused: 0, next: { plan: p.id, days: 0 } } });
    expect((await homeMine(actorOf(anvar))).life).toEqual({ done: 0, total: week(p).slots.length });
  });

  it('120 → 60 daqiqa: bajarilgani saqlanadi, kelgusi ishlar qayta taqsimlanadi, muddat xabari chiqadi', async () => {
    let p = (await view(anvar)).plans[0];
    const first = week(p).slots[0];
    p = (await done(anvar, { op: 'done', ...at(p), ref: first.ref })).plans[0];
    const kept = p.steps.filter((x) => x.done);
    expect(kept).toHaveLength(1);
    const before = schedule(p, today());
    p = (
      await done(anvar, {
        op: 'set',
        ...at(p),
        title: p.title,
        end: p.end,
        minutes: 60,
        days: p.days,
        remind: false,
      })
    ).plans[0];
    expect(p.steps.filter((x) => x.done)).toEqual(kept);
    const after = schedule(p, today());
    expect(after.total).toBe(before.total);
    for (const k of after.weeks.filter((k) => k.w > after.cur))
      expect(k.minutes).toBeLessThanOrEqual(60);
    // eski versiya bilan yozib bo'lmaydi
    const old = await act(anvar, { op: 'pause', id: p.id, v: p.v - 1 });
    expect(old.status).toBe(409);
    expect(old.json.code).toBe('STALE');
    expect((await act(anvar, { op: 'done', ...at(p), ref: first.ref })).status).toBe(409);
    p = (await done(anvar, { op: 'undo', ...at(p), ref: first.ref })).plans[0];
    expect(p.steps.filter((x) => x.done)).toEqual([]);
  });

  it('tahrirlash, surish, qo‘shish, olib tashlash; noto‘g‘ri kiritish rad etiladi', async () => {
    let p = (await view(anvar)).plans[0];
    const one = week(p).slots.find((x) => !x.weekly)!;
    const text = { title: 'Mahalladagi do‘konlarni sanash', ok: 'Ro‘yxat tayyor', minutes: 30 };
    p = (await done(anvar, { op: 'edit', ...at(p), ref: one.ref, ...text })).plans[0];
    expect(p.steps.find((x) => x.id === one.ref)).toMatchObject(text);
    p = (await done(anvar, { op: 'later', ...at(p), ref: one.ref })).plans[0];
    expect(week(p).slots.some((x) => x.ref === one.ref)).toBe(false);
    p = (await done(anvar, { op: 'add', ...at(p), ...text, title: 'Narxlarni yozish', now: true }))
      .plans[0];
    const extra = week(p).slots[0];
    expect(extra.title).toBe('Narxlarni yozish');
    p = (await done(anvar, { op: 'drop', ...at(p), ref: extra.ref })).plans[0];
    expect(p.steps.some((x) => x.id === extra.ref)).toBe(false);
    expect((await act(anvar, { op: 'drop', ...at(p), ref: 'yoqbunday' })).status).toBe(409);
    for (const bad of [
      { start: addDays(today(), -1) },
      { end: addDays(today(), -1) },
      { end: addDays(today(), 365 * 5) },
      { minutes: 7 },
      { minutes: 10_000 },
      { days: [] },
      { days: [8] },
      { goal: 'boylik' },
      { goal: 'own', title: ' ' },
      { start: '2027-02-31' },
      { user: malika.id },
    ])
      expect((await act(anvar, setup(bad))).status, JSON.stringify(bad)).toBe(400);
    // 1 haftalik va 4 yillik reja ham tuziladi, chegara — uchta ochiq reja
    await done(anvar, setup({ goal: 'til', end: addDays(today(), 6) }));
    await done(anvar, setup({ goal: 'own', title: 'Yugurish', end: addDays(today(), 4 * 364) }));
    expect((await act(anvar, setup())).status).toBe(409);
  });

  it('begona reja — 404 va mazmuni chiqmaydi; admin uchun ham yo‘l yo‘q', async () => {
    const p = (await view(anvar)).plans[0];
    for (const who of [malika, admin]) {
      const r = await get(who, '?plan=' + p.id);
      expect(r.status).toBe(404);
      expect(r.text).not.toContain(p.title);
      expect((await view(who)).plans).toEqual([]);
      for (const op of ['pause', 'archive', 'remove'])
        expect((await act(who, { op, ...at(p) })).status).toBe(404);
    }
    // birovning belgisi bilan yangi reja: begonaning rejasi ochilmaydi va almashmaydi
    expect((await act(malika, setup({ rid: p.id.slice(3) }))).status).toBe(409);
    const log = await query<{ x: string }>('select row_to_json(a)::text as x from audit_log a');
    expect(log.map((r) => r.x).join()).not.toContain(p.title);
  });

  it('eslatma: kuniga bitta, maqsad yozilmaydi; tanaffusda va kechasi kelmaydi', async () => {
    let p = (await done(malika, setup({ remind: true }))).plans[0];
    const day = today();
    expect(nextSlot(p, day)?.date).toBe(day);
    expect(await sweepLife(true, hour(day, 7))).toBe(0);
    expect(await sweepLife(true, hour(day, 22))).toBe(0);
    p = (await done(malika, { op: 'pause', ...at(p) })).plans[0];
    expect(await sweepLife(true, hour(day, 10))).toBe(0);
    expect((await homeMine(actorOf(malika))).life).toBeUndefined();
    p = (await done(malika, { op: 'resume', ...at(p) })).plans[0];
    const sent = await Promise.all([
      sweepLife(true, hour(day, 10)),
      sweepLife(true, hour(day, 10)),
    ]);
    expect(sent.sort()).toEqual([0, 1]);
    expect(await sweepLife(true, hour(day, 15))).toBe(0);
    const list = (await notices(malika)).filter((x) => x.url === '/#reja');
    expect(list).toHaveLength(1);
    expect(list[0].title + list[0].body).not.toContain('do‘kon');
    // Anvar eslatmani yoqmagan
    expect((await notices(anvar)).filter((x) => x.url === '/#reja')).toEqual([]);
  });

  it('dars muddati tugaydigan kuni eslatma takrorlanmaydi (faqat kursda o‘qiyotgan odamga)', async () => {
    await query('update life_plans set checked_on = null');
    await query(`delete from notices where url = '/#reja'`);
    const day = today();
    const spy = vi
      .spyOn(access, 'topicAccessList')
      .mockResolvedValue({ topics: [{ state: 'open', due: hour(day, 23) }] } as never);
    expect(await sweepLife(true, hour(day, 10))).toBe(0);
    spy.mockRestore();
    // muddat bo'lmagan kuni xuddi shu odamga keladi
    await query('update life_plans set checked_on = null');
    expect(await sweepLife(true, hour(day, 10))).toBe(1);
  });

  it('arxiv: qaytariladi, faqat arxivdan o‘chiriladi; hisob o‘chsa reja ham o‘chadi', async () => {
    let p = (await view(malika)).plans[0];
    expect((await act(malika, { op: 'remove', ...at(p) })).status).toBe(409);
    let v = await done(malika, { op: 'archive', ...at(p) });
    expect(v.plans).toEqual([]);
    expect(v.archive).toHaveLength(1);
    p = (await get(malika, '?plan=' + p.id)).json;
    expect(p.state).toBe('archived');
    expect((await act(malika, { op: 'done', ...at(p), ref: p.steps[0].id })).status).toBe(409);
    v = await done(malika, { op: 'restore', ...at(p) });
    expect(v.plans[0]).toMatchObject({ state: 'active', remind: false });
    v = await done(malika, { op: 'archive', ...at(v.plans[0]) });
    v = await done(malika, { op: 'remove', ...at(v.archive[0] as never) });
    expect(v.archive).toEqual([]);
    expect((await view(anvar)).plans).toHaveLength(3);
    await anonymize(anvar.id);
    expect(await query('select 1 from life_plans where user_id = $1', [anvar.id])).toEqual([]);
  });

  it('ball va baho jadvallariga hech narsa yozilmagan', async () => {
    const [{ n }] = await query<{ n: number }>(
      "select count(*)::int as n from users where coalesce((data->>'points')::numeric, 0) <> 0",
    );
    expect(n).toBe(0);
  });
});
