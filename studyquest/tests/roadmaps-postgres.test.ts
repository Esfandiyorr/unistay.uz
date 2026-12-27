import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { anonymize } from '@/lib/server/unistay/accounts';
import { query } from '@/lib/server/unistay/db';
import { staffAct } from '@/lib/server/admin/duties';
import { roadmapWork } from '@/lib/server/roadmaps';
import { addDays, type LifeView } from '@/lib/life-plan';
import { tashDay } from '@/lib/commerce/time';
import { newSetup, type PassportView } from '@/lib/passport';
import type { RoadDesk, RoadMine, RoadOne } from '@/lib/roadmap';
import { GET as mineGet, POST as minePost } from '@/app/api/roadmaps/route';
import { GET as deskGet, POST as deskPost } from '@/app/api/roadmaps/desk/route';
import { GET as lifeGet } from '@/app/api/life/route';
import { GET as passGet } from '@/app/api/passport/route';
import { GET as noticesGet } from '@/app/api/notices/route';
import { APP_URL, OWNER_URL, account, call, start, stop, type Person } from './commerce-app';

/* 🗺 Yo'l xaritasi — haqiqiy PostgreSQL va API, sun'iy hisoblar. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const run = APP_URL && OWNER_URL ? describe : describe.skip;
const MINE = '/api/roadmaps';
const DESK = '/api/roadmaps/desk';
const ON = '+life-ai,+roadmaps,+passport,+staff-duties,+admin-tasks';
const mine = async (p: Person) => (await call(mineGet, p, MINE)).json as RoadMine;
const act = (p: Person | null, body: unknown) => call(minePost, p, MINE, body);
const desk = (p: Person | null, q = '') => call(deskGet, p, DESK + q);
const work = (p: Person | null, body: unknown) => call(deskPost, p, DESK, body);
const one = async (p: Person, id: string) => {
  const r = await desk(p, '?id=' + id);
  expect(r.status, r.text).toBe(200);
  return r.json as RoadOne;
};
const today = () => tashDay(Date.now());
const WISH = 'Olti oyda savdo bo‘yicha ish topmoqchiman';
const ask = (over = {}) => ({
  op: 'ask',
  goal: 'kasb',
  wish: WISH,
  minutes: 120,
  cv: null,
  ...over,
});
const road = (over = {}) => ({
  goal: 'kasb',
  title: 'Savdo mutaxassisi yo‘li',
  note: 'Avval asosini mustahkamlang',
  weeks: 8,
  minutes: 120,
  stages: [
    {
      title: 'Birinchi bosqich',
      steps: [
        { title: 'Vakansiyalarni ko‘rish', ok: '5 ta talab yozildi', minutes: 60 },
        { title: 'Mashq', ok: '', minutes: 60, weekly: true },
      ],
    },
  ],
  ...over,
});
const take = (over = {}) => ({
  op: 'take',
  start: today(),
  minutes: 60,
  days: [1, 2, 3, 4, 5, 6, 7],
  remind: false,
  ...over,
});
const actorOf = (p: Person, role: string) => ({ id: p.id, uid: p.id, role, name: p.name }) as never;

run('yo‘l xaritasi (PostgreSQL)', () => {
  let anvar: Person, malika: Person, admin: Person, helper: Person, teacher: Person;
  beforeAll(async () => {
    await start(ON);
    admin = await account('Admin Sinovov', 'admin');
    anvar = await account('Anvar Sinovov');
    malika = await account('Malika Sinovova');
    helper = await account('Yordamchi Sinovov', 'moderator');
    teacher = await account('Ustoz Sinovov', 'teacher');
    await staffAct(actorOf(admin, 'admin'), {
      op: 'duties',
      uid: helper.id,
      duties: ['roadmap'],
      v: 0,
    });
  });
  afterAll(stop);

  it('modul yoki «Rejam» yopiq — hammaga yopiq; kirilmagan — 401; vakolatsiz — 403', async () => {
    for (const list of ['+life-ai', '+roadmaps']) {
      process.env.UNISTAY_MODULES = list;
      expect((await call(mineGet, anvar, MINE)).status).toBe(404);
      expect((await act(anvar, ask())).status).toBe(404);
      expect((await desk(admin)).status).toBe(404);
    }
    process.env.UNISTAY_MODULES = ON;
    expect((await call(mineGet, null, MINE)).status).toBe(401);
    expect((await desk(null)).status).toBe(401);
    for (const who of [anvar, teacher]) {
      expect((await desk(who)).status).toBe(403);
      expect((await desk(who, '?q=anvar')).status).toBe(403);
      expect((await work(who, { op: 'start', uid: malika.id })).status).toBe(403);
    }
    // ikki bosqichli kirishsiz administrator ham kira olmaydi
    const weak = await account('Zaif Sinovov', 'admin', { mfa: false });
    expect((await desk(weak)).json.code).toBe('MFA_REQUIRED');
  });

  it('talab + CV → vakolatli xodim o‘qiydi, tuzadi, yuboradi → odam qabul qiladi, rejasi faqat o‘ziniki', async () => {
    const pass = async () => (await call(passGet, anvar, '/api/passport')).json as PassportView;
    await query(
      `insert into passports (user_id, data) values ($1, $2)
       on conflict (user_id) do update set data = excluded.data`,
      [anvar.id, JSON.stringify({ about: 'Savdoda ikki yil', phone: '+998900000001' })],
    );
    const view = await pass();
    const setup = newSetup(view, 'job', 'uz');
    setup.contact.phone = true;
    await query(
      `insert into passport_cvs (id, user_id, title, data) values ('cv_sinov1234567', $1, 'Ish uchun', $2)`,
      [anvar.id, JSON.stringify(setup)],
    );
    // birovning CV'sini biriktirib bo'lmaydi
    expect((await act(malika, ask({ cv: 'cv_sinov1234567' }))).status).toBe(404);
    expect((await mine(malika)).ask).toBeNull();
    const two = await Promise.all([
      act(anvar, ask({ cv: 'cv_sinov1234567' })),
      act(anvar, ask({ cv: 'cv_sinov1234567' })),
    ]);
    expect(two.map((r) => r.status).sort()).toEqual([200, 409]);

    const ready = (p: Person, role: string) =>
      ({ ...(actorOf(p, role) as object), mfaReady: true }) as never;
    expect(await roadmapWork(ready(helper, 'moderator'))).toMatchObject([
      { section: 'roadmaps', detail: anvar.name, status: 'Yo‘l xaritasi kutilmoqda' },
    ]);
    expect(await roadmapWork(ready(teacher, 'teacher'))).toEqual([]);
    const list = ((await desk(helper)).json as RoadDesk).list;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: anvar.name, asked: true, hasCv: true, state: 'open' });
    const id = list[0].id;
    let x = await one(helper, id);
    expect(x.ask!.wish).toBe(WISH);
    expect(JSON.stringify(x.cv)).toContain('Savdoda ikki yil');
    expect(JSON.stringify(x.cv)).not.toContain('998900000001');
    // «Men haqimda» javoblari havolasi faqat administratorga
    expect(x.answers).toBe(false);
    expect((await one(admin, id)).answers).toBe(true);
    const log = await query<{ actor_id: string }>(
      `select actor_id from audit_log where action = 'roadmap.read' and target = $1`,
      [id],
    );
    expect(log.map((r) => r.actor_id)).toEqual([helper.id, admin.id]);

    // to'liq bo'lmagani qoralamada saqlanadi, yuborilmaydi
    expect(
      (await work(helper, { op: 'send', id, v: x.v, road: road({ stages: [] }) })).status,
    ).toBe(400);
    expect(
      (await work(helper, { op: 'save', id, v: x.v, road: road({ stages: [] }) })).status,
    ).toBe(200);
    expect((await work(admin, { op: 'send', id, v: x.v, road: road() })).json.code).toBe('STALE');
    expect((await mine(anvar)).inbox).toEqual([]);
    x = await one(helper, id);
    expect((await work(helper, { op: 'send', id, v: x.v, road: road() })).status).toBe(200);
    const bell = (await call(noticesGet, anvar, '/api/notices')).json.list as {
      title: string;
      body: string;
      url: string;
    }[];
    expect(bell).toHaveLength(1);
    expect(bell[0].url).toBe('/#reja/xarita');
    expect(bell[0].title + bell[0].body).not.toContain('Savdo');

    const got = (await mine(anvar)).inbox[0];
    expect(got.road.title).toBe('Savdo mutaxassisi yo‘li');
    // begona odam qabul qila olmaydi
    expect((await act(malika, take({ id, v: got.v }))).status).toBe(404);
    expect((await act(anvar, take({ id, v: got.v, start: addDays(today(), -1) }))).status).toBe(
      400,
    );
    const done = await act(anvar, take({ id, v: got.v }));
    expect(done.status, done.text).toBe(200);
    expect((await act(anvar, take({ id, v: got.v }))).status).toBe(409);
    const life = (await call(lifeGet, anvar, '/api/life')).json as LifeView;
    expect(life.plans).toHaveLength(1);
    expect(life.plans[0]).toMatchObject({
      id: done.json.plan,
      minutes: 60,
      road: ['Birinchi bosqich'],
    });
    // so'rov va CV nusxasi o'chgan, xodim faqat «qabul qilindi»ni ko'radi
    const [row] = await query('select ask, cv, state from roadmaps where id = $1', [id]);
    expect(row).toEqual({ ask: null, cv: null, state: 'taken' });
    const after = await desk(helper, '?id=' + id);
    expect(after.text).not.toContain(done.json.plan);
    expect((await call(lifeGet, helper, '/api/life?plan=' + done.json.plan)).status).toBe(404);
  });

  it('so‘rovsiz yuborish, qaytarib olish, rad etish; qoralama odamga ko‘rinmaydi', async () => {
    const people = (await desk(helper, '?q=MALIKA')).json.people as { id: string }[];
    expect(people.map((p) => p.id)).toEqual([malika.id]);
    await query(`update users set login = 'malika@sinov.test' where id = $1`, [malika.id]);
    expect((await desk(helper, '?q=malika')).text).not.toContain('@');
    expect((await desk(helper, '?q=sinov.test')).json.people).toEqual([]);
    expect((await desk(admin, '?q=sinov.test')).json.people).toHaveLength(1);

    const { id } = (await work(helper, { op: 'start', uid: malika.id })).json as { id: string };
    expect(await mine(malika)).toMatchObject({ ask: null, inbox: [] });
    expect((await act(malika, { op: 'withdraw', id, v: 0 })).status).toBe(404);
    expect((await work(helper, { op: 'refuse', id, v: 0, reason: 'Kerak emas' })).status).toBe(409);
    await work(helper, { op: 'send', id, v: 0, road: road() });
    expect((await mine(malika)).inbox).toHaveLength(1);
    expect((await work(helper, { op: 'recall', id, v: 1 })).status).toBe(200);
    expect((await mine(malika)).inbox).toEqual([]);
    await work(helper, { op: 'send', id, v: 2, road: road({ title: 'Tuzatilgan' }) });
    const x = (await mine(malika)).inbox[0];
    expect(x.road.title).toBe('Tuzatilgan');
    await act(malika, { op: 'decline', id, v: x.v, reason: 'Vaqtim yo‘q' });
    expect((await one(helper, id)).reason).toBe('Vaqtim yo‘q');
    expect((await call(lifeGet, malika, '/api/life')).json.plans).toEqual([]);

    // qoralamani o'chirish mumkin, odamning so'rovini — yo'q
    const draft = (await work(admin, { op: 'start', uid: malika.id })).json.id;
    expect((await work(admin, { op: 'drop', id: draft, v: 0 })).status).toBe(200);
    await act(malika, ask());
    const mineAsk = (await mine(malika)).ask!;
    expect((await work(admin, { op: 'drop', id: mineAsk.id, v: mineAsk.v })).status).toBe(409);
    await work(admin, { op: 'refuse', id: mineAsk.id, v: mineAsk.v, reason: 'Talab noaniq' });
    expect((await mine(malika)).refused!.reason).toBe('Talab noaniq');
  });

  it('bekor qilingan so‘rov o‘chadi va xodimga ko‘rinmaydi; kuniga chegara; hisob o‘chsa hammasi o‘chadi', async () => {
    let id = '';
    for (let i = 0; i < 4; i++) {
      expect((await act(malika, ask())).status).toBe(200);
      const a = (await mine(malika)).ask!;
      id = a.id;
      await act(malika, { op: 'withdraw', id, v: a.v });
    }
    expect((await act(malika, ask())).status).toBe(429);
    expect((await desk(helper, '?id=' + id)).status).toBe(404);
    expect(await query('select 1 from roadmaps where ask is not null or cv is not null')).toEqual(
      [],
    );
    const log = await query<{ x: string }>('select row_to_json(a)::text as x from audit_log a');
    expect(log.map((r) => r.x).join()).not.toMatch(/Savdo|savdo|Vaqtim|noaniq/);
    await anonymize(malika.id);
    expect(await query('select 1 from roadmaps where user_id = $1', [malika.id])).toEqual([]);
  });

  it('vakolat olinsa keyingi so‘rovdayoq yopiladi', async () => {
    await staffAct(actorOf(admin, 'admin'), { op: 'duties', uid: helper.id, duties: [], v: 1 });
    expect((await desk(helper)).status).toBe(403);
  });
});
