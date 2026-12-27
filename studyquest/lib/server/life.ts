import 'server-only';
import { z } from 'zod';
import { tashDay, tashTime } from '../commerce/time';
import {
  addStep,
  between,
  dropStep,
  editStep,
  goodDay,
  GOALS,
  later as postpone,
  LIFE,
  lifeMine as mineOf,
  markDone,
  newPlan,
  nextSlot,
  retune,
  shortOf,
  undo,
  weeksOf,
  type LifeData,
  type LifeLinks,
  type LifeMine,
  type LifePlan,
  type LifeState,
  type LifeView,
} from '../life-plan';
import type { Actor } from '../types';
import { moduleOff } from './admin/gate';
import { staleMessage } from './admin/records';
import { ApiError, check } from './auth';
import { clean } from './clean-text';
import { notifyTexts } from './cms/notify';
import { newKey, rowsOf, type Db } from './commerce/core';
import { notice, pushLater } from './commerce/notices';
import { commerceOn } from './commerce/on';
import { grantsOn } from './grants';
import { passportOn } from './passport';
import { closedFor } from './student-limits';
import { topicAccessList } from './topic-access';
import { query, transaction } from './unistay/db';

/* 🎯 23 (modul «life-ai»): shaxsiy reja. Hisob — lib/life-plan.ts, tashqi xizmat va AI yo'q.
   - Reja faqat egasiniki: har so'rovda user_id tekshiriladi, xodim va administrator uchun yo'l yo'q. Maqsad va
     qadam matni jurnalga ham, bildirishnomaga ham yozilmaydi.
   - Ball, XP, baho va kurs jadvallariga hech narsa yozilmaydi.
   - Eslatma: faqat egasi yoqsa, reja faol bo'lsa va bugunga qadam tushsa; kuniga bitta. Dars muddati tugaydigan kuni
     yuborilmaydi (o'sha kuni saytning o'zi dars muddatini eslatadi). */
export const lifeOn = () => commerceOn('life-ai');
type Row = {
  id: string;
  user_id: string;
  state: LifeState;
  remind: boolean;
  data: LifeData;
  v: number;
};
const planOf = (r: Row): LifePlan => ({
  ...r.data,
  id: r.id,
  v: r.v,
  state: r.state,
  remind: r.remind,
});
const gone = () => new ApiError(404, 'Reja topilmadi.');
const stale = () => new ApiError(409, staleMessage, 'STALE');

/** Ruxsati bor va ochiq bo'limlargina: qadam yonidagi havola yopiq sahifaga olib bormaydi. */
async function linksFor(a: Actor): Promise<LifeLinks> {
  const shut = await closedFor(a);
  return {
    ...(shut.includes('lessons') ? {} : { courses: '#courses' }),
    ...(shut.includes('library') || moduleOff('library') ? {} : { library: '#library' }),
    ...(grantsOn() ? { grants: '#grantlar' } : {}),
    ...(passportOn() ? { cv: '#pasport/cv' } : {}),
  };
}
const rowsFor = (a: Actor) =>
  query<Row>('select * from life_plans where user_id = $1 order by created_at, id', [a.id]);
export async function lifeView(a: Actor, now = Date.now()): Promise<LifeView> {
  const [rows, links] = await Promise.all([rowsFor(a), linksFor(a)]);
  const all = rows.map(planOf);
  return {
    today: tashDay(now),
    plans: all.filter((p) => p.state !== 'archived'),
    archive: all
      .filter((p) => p.state === 'archived')
      .reverse()
      .map(shortOf),
    links,
  };
}
/** Arxivdagi bitta reja (faqat o'ziniki). */
export async function lifePlan(a: Actor, id: string): Promise<LifePlan> {
  const [r] = await query<Row>('select * from life_plans where id = $1 and user_id = $2', [
    id,
    a.id,
  ]);
  if (!r) throw gone();
  return planOf(r);
}

const id = z.string().regex(/^lp_[A-Za-z0-9_-]{12,40}$/);
const v = z.number().int().min(0);
const ref = z.string().regex(/^[A-Za-z0-9_@-]{1,40}$/);
export const day = z.string().refine(goodDay, 'Sana noto‘g‘ri.');
export const minutes = z
  .number()
  .int()
  .min(LIFE.minutesMin, 'Haftasiga kamida 30 daqiqa kerak.')
  .max(LIFE.minutesMax)
  .multipleOf(5);
export const days = z
  .array(z.number().int().min(1).max(7))
  .min(1, 'Kamida bitta kunni tanlang.')
  .max(7);
/** Bo'sh nom — tayyor maqsad nomi tanlangan tilda chiqadi; o'z maqsadida nom shart. */
const title = clean(LIFE.title);
const named = (goal: string, t: string) =>
  check(t.length > 1 || (goal !== 'own' && !t), 400, 'Reja nomini yozing.');
const text = {
  title: clean(LIFE.step).pipe(z.string().min(2, 'Vazifani yozing.')),
  ok: clean(LIFE.ok),
  minutes: z.number().int().min(LIFE.stepMin).max(LIFE.stepMax).multipleOf(5),
};
const at = { id, v };
const op = <T extends string, S extends z.ZodRawShape>(name: T, shape: S) =>
  z.object({ op: z.literal(name), ...shape }).strict();
export const lifeInput = z.discriminatedUnion('op', [
  op('create', {
    /** brauzer bergan bir martalik belgi: takror bosilsa ikkinchi reja ochilmaydi */
    rid: z.string().regex(/^[A-Za-z0-9_-]{16,40}$/),
    goal: z.enum(GOALS),
    title,
    start: day,
    end: day,
    minutes,
    days,
    remind: z.boolean(),
  }),
  op('done', { ...at, ref }),
  op('undo', { ...at, ref }),
  op('later', { ...at, ref }),
  op('edit', { ...at, ref, ...text }),
  op('add', { ...at, ...text, now: z.boolean() }),
  op('drop', { ...at, ref }),
  op('set', { ...at, title, end: day, minutes, days, remind: z.boolean() }),
  op('pause', at),
  op('resume', at),
  op('archive', at),
  op('restore', at),
  op('remove', at),
]);
type Input = z.infer<typeof lifeInput>;

function range(start: string, end: string) {
  check(end >= start, 400, 'Yakun sanasi boshlanish sanasidan keyin bo‘lsin.');
  check(weeksOf({ start, end }) <= LIFE.weeks, 400, 'Reja ko‘pi bilan 4 yilga tuziladi.');
}
export async function room(c: Db, a: Actor, archive = false) {
  const [{ n }] = await rowsOf<{ n: number }>(
    c,
    `select count(*)::int as n from life_plans where user_id = $1 and (state = 'archived') = $2`,
    [a.id, archive],
  );
  if (archive) check(n < LIFE.archive, 409, 'Arxiv to‘ldi. Keraksiz rejani o‘chiring.');
  else
    check(
      n < LIFE.open,
      409,
      `Bir vaqtda ko‘pi bilan ${LIFE.open} ta reja yuritiladi. Birini arxivlang.`,
    );
}
export async function lifeAct(a: Actor, x: Input, now = Date.now()): Promise<LifeView> {
  const today = tashDay(now);
  await transaction(async (c) => {
    // bitta odamning amallari navbat bilan: ikki oynadan bosilsa ham chegara va versiya buzilmaydi
    await c.query('select pg_advisory_xact_lock(hashtext($1))', ['life:' + a.id]);
    if (x.op === 'create') return create(c, a, x, today);
    const [r] = await rowsOf<Row>(
      c,
      'select * from life_plans where id = $1 and user_id = $2 for update',
      [x.id, a.id],
    );
    if (!r) throw gone();
    if (r.v !== x.v) throw stale();
    if (x.op === 'remove') {
      check(r.state === 'archived', 409, 'Avval rejani arxivlang.');
      await c.query('delete from life_plans where id = $1', [r.id]);
      return;
    }
    const to = (state: LifeState, ...from: LifeState[]) => {
      if (!from.includes(r.state)) throw stale();
      return { state };
    };
    let next: { data?: LifeData; state?: LifeState; remind?: boolean };
    if (x.op === 'pause') next = to('paused', 'active');
    else if (x.op === 'resume') next = to('active', 'paused');
    else if (x.op === 'archive') {
      next = to('archived', 'active', 'paused');
      await room(c, a, true);
    } else if (x.op === 'restore') {
      // eslatma o'zi yoqilib ketmasin
      next = { ...to('active', 'archived'), remind: false };
      await room(c, a);
    } else {
      check(r.state !== 'archived', 409, 'Arxivdagi reja o‘zgarmaydi. Avval uni qaytaring.');
      next = change(r, x, today, now);
    }
    await c.query(
      `update life_plans set data = $2, state = $3, remind = $4, updated_at = now(), v = v + 1 where id = $1`,
      [r.id, JSON.stringify(next.data || r.data), next.state || r.state, next.remind ?? r.remind],
    );
  });
  return lifeView(a, now);
}
async function create(c: Db, a: Actor, x: Extract<Input, { op: 'create' }>, today: string) {
  const { op: _, rid, remind, ...setup } = x;
  void _;
  const key = 'lp_' + rid;
  const [old] = await rowsOf<{ user_id: string }>(
    c,
    'select user_id from life_plans where id = $1',
    [key],
  );
  if (old) {
    if (old.user_id !== a.id) throw stale();
    return;
  }
  named(x.goal, x.title);
  check(x.start >= today, 400, 'Boshlanish sanasi bugun yoki keyinroq bo‘lsin.');
  check(between(today, x.start) <= 366, 400, 'Boshlanish sanasi juda uzoq.');
  range(x.start, x.end);
  await room(c, a);
  await c.query('insert into life_plans (id, user_id, remind, data) values ($1, $2, $3, $4)', [
    key,
    a.id,
    remind,
    JSON.stringify(newPlan(setup)),
  ]);
}
type Change = Extract<Input, { op: 'done' | 'undo' | 'later' | 'edit' | 'add' | 'drop' | 'set' }>;
function change(r: Row, x: Change, today: string, now: number) {
  const d = r.data;
  if (x.op === 'set') {
    named(d.goal, x.title);
    if (x.end !== d.end) range(d.start, x.end);
    check(x.end === d.end || x.end >= today, 400, 'Yakun sanasi o‘tib ketgan.');
    return { data: retune(d, x), remind: x.remind };
  }
  // tanaffusda bajarilgan ishni belgilash mumkin, reja esa jim turadi
  const fresh = newKey('s');
  const t = 'title' in x ? { title: x.title, ok: x.ok, minutes: x.minutes } : null;
  if (x.op === 'add')
    check(d.steps.filter((k) => !k.rep).length < LIFE.steps, 409, 'Rejada qadam juda ko‘p.');
  const data =
    x.op === 'done'
      ? markDone(d, x.ref, fresh, today, now)
      : x.op === 'undo'
        ? undo(d, x.ref)
        : x.op === 'later'
          ? postpone(d, x.ref, fresh, today)
          : x.op === 'edit'
            ? editStep(d, x.ref, t!)
            : x.op === 'add'
              ? addStep(d, t!, x.now, fresh, today)
              : dropStep(d, x.ref);
  if (!data) throw stale();
  return { data };
}

/* ---------- 🗂 kabinet, «Bugun» va bosh sahifa ---------- */
export async function lifeMine(a: Actor, now = Date.now()): Promise<LifeMine> {
  const rows = await query<Row>(
    `select * from life_plans where user_id = $1 and state <> 'archived' order by created_at, id`,
    [a.id],
  );
  return mineOf(rows.map(planOf), tashDay(now));
}

/* ---------- ⏰ eslatma ---------- */
const EVERY = 10 * 60_000;
const FROM = '09:00';
const TILL = '21:00';
let swept = 0;
/** Bugun asosiy kurs mavzusining ball muddati tugaydimi. */
async function lessonDay(now: number) {
  const { topics } = await topicAccessList(now);
  return topics.some((t) => t.state === 'open' && t.due && tashDay(t.due) === tashDay(now));
}
export async function sweepLife(force = false, now = Date.now()) {
  if (!force && now - swept < EVERY) return 0;
  swept = now;
  const time = tashTime(now);
  if (time < FROM || time >= TILL) return 0;
  const today = tashDay(now);
  // qator shu yerda band qilinadi: ikki nusxa server ham bitta rejani ikki marta ko'rmaydi
  const rows = await query<Row & { role: string }>(
    `update life_plans p set checked_on = $1 from (
       select l.id, u.role from life_plans l join users u on u.id = l.user_id
        where l.state = 'active' and l.remind and (l.checked_on is null or l.checked_on < $1) and u.status = 'active'
        order by l.id for update of l skip locked limit 500) x
      where p.id = x.id returning p.*, x.role`,
    [today],
  );
  const due = rows.flatMap((r) => {
    const x = nextSlot(planOf(r), today);
    return x?.date === today ? [{ ...r, minutes: x.minutes }] : [];
  });
  if (!due.length) return 0;
  const busy = (await lessonDay(now))
    ? new Set(
        (
          await query<{ user_id: string }>(
            `select distinct user_id from course_members where user_id = any($1) and course_id = 'tad-asoslari'`,
            [due.map((r) => r.user_id)],
          )
        ).map((r) => r.user_id),
      )
    : new Set<string>();
  const list = due.filter((r) => !(r.role === 'student' && busy.has(r.user_id)));
  if (!list.length) return 0;
  const T = await notifyTexts();
  await transaction(async (c) => {
    // kalit odam va kun bo'yicha: rejasi bir nechta bo'lsa ham kuniga bitta xabar. Maqsad matni yozilmaydi
    for (const r of list)
      await notice(c, {
        key: `life:${r.user_id}:${today}`,
        to: r.user_id,
        title: T('life-remind.title'),
        body: T('life-remind.text', { minutes: r.minutes }),
        url: '/#reja',
      });
  });
  pushLater();
  return list.length;
}
export async function forgetLifeUser(c: Db, uid: string) {
  await c.query('delete from life_plans where user_id = $1', [uid]);
  await c.query('delete from roadmaps where user_id = $1', [uid]);
}
