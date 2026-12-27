import 'server-only';
import { z } from 'zod';
import type { Task } from '../admin/tasks';
import { tashDay } from '../commerce/time';
import { between, GOALS, LIFE } from '../life-plan';
import type { Portfolio } from '../passport';
import {
  ROAD,
  roadGaps,
  roadPlan,
  type Road,
  type RoadAsk,
  type RoadDesk,
  type RoadMine,
  type RoadOne,
  type RoadPerson,
  type RoadRow,
  type RoadState,
} from '../roadmap';
import type { Actor } from '../types';
import { hasDuty, requireDuty } from './admin/duties';
import { staleMessage } from './admin/records';
import { ApiError, check } from './auth';
import { clean } from './clean-text';
import { notifyTexts } from './cms/notify';
import { newKey, rowsOf, uniqueBroken, type Db } from './commerce/core';
import { notice, pushLater } from './commerce/notices';
import { commerceOn } from './commerce/on';
import { day, days, lifeOn, minutes, room } from './life';
import { cvCopy, cvTitles, passportOn } from './passport';
import { auditMust } from './unistay/audit';
import { query, transaction } from './unistay/db';

/* 🗺 Yo'l xaritasi (modul «roadmaps»; «life-ai» ham ochiq bo'lishi kerak).
   - Odam talabini yozadi va xohlasa bitta CV'sini biriktiradi. Biriktirmasa CV'ni hech kim ko'rmaydi: xodimda birovning
     CV'sini ochadigan yo'l yo'q. Nusxada telefon, pochta va manzil bo'lmaydi. Ish tugagach so'rov va CV nusxasi o'chadi.
   - Xodim — administrator yoki «roadmap» vakolati (ikki bosqichli kirish bilan). So'rovni har ochish jurnalda.
   - Xodim so'rovsiz ham tuzib yuborishi mumkin; yuborilguncha odamga ko'rinmaydi.
   - Qabul qilingan xarita odamning shaxsiy rejasi bo'ladi: uni va bajarilishini xodim ko'rmaydi.
   - Talab, CV va xarita matni bildirishnomaga ham, jurnalga ham yozilmaydi; tashqi xizmatga yuborilmaydi. */
export const roadmapsOn = () => lifeOn() && commerceOn('roadmaps');
type Row = {
  id: string;
  user_id: string;
  asked: boolean;
  state: RoadState;
  ask: RoadAsk | null;
  cv: Portfolio | null;
  data: Road | null;
  reason: string;
  sent_at: Date | null;
  created_at: Date;
  updated_at: Date;
  v: number;
};
const stale = () => new ApiError(409, staleMessage, 'STALE');
const gone = () => new ApiError(404, 'Yo‘l xaritasi topilmadi.');
const PER_DAY = 5;

/* ---------- 👤 odamning o'zi ---------- */
export async function roadmapsMine(a: Actor): Promise<RoadMine> {
  const [rows, cvs] = await Promise.all([
    query<Row>(
      `select * from roadmaps where user_id = $1 and (asked or state <> 'open')
        order by updated_at desc limit 50`,
      [a.id],
    ),
    passportOn() ? cvTitles(a) : [],
  ]);
  const ask = rows.find((r) => r.state === 'open');
  const last = rows.find((r) => r.asked);
  return {
    ask: ask
      ? { ...ask.ask!, id: ask.id, v: ask.v, at: ask.created_at.getTime(), cv: ask.cv }
      : null,
    inbox: rows
      .filter((r) => r.state === 'sent')
      .map((r) => ({ id: r.id, v: r.v, at: r.sent_at!.getTime(), road: r.data! })),
    refused:
      last?.state === 'refused' ? { at: last.updated_at.getTime(), reason: last.reason } : null,
    cvs: cvs.map(({ id, title }) => ({ id, title })),
  };
}
const id = z.string().regex(/^rm_[A-Za-z0-9_-]{12,40}$/);
const at = { id, v: z.number().int().min(0) };
const op = <T extends string, S extends z.ZodRawShape>(name: T, shape: S) =>
  z.object({ op: z.literal(name), ...shape }).strict();
export const roadInput = z.discriminatedUnion('op', [
  op('ask', {
    goal: z.enum(GOALS),
    wish: clean(ROAD.wish).pipe(z.string().min(10, 'Talabingizni batafsilroq yozing.')),
    minutes,
    /** o'z CV'sining belgisi; null — biriktirilmaydi */
    cv: z.string().max(60).nullable(),
  }),
  op('withdraw', at),
  op('take', { ...at, start: day, minutes, days, remind: z.boolean() }),
  op('decline', { ...at, reason: clean(ROAD.reason) }),
]);
const lock = (c: Db, uid: string) =>
  c.query('select pg_advisory_xact_lock(hashtext($1))', ['life:' + uid]);
/** Tugagan ish: so'rov va CV nusxasi bazada qolmaydi. */
const finish = (c: Db, r: Row, state: RoadState, reason = '') =>
  c.query(
    `update roadmaps set state = $2, reason = $3, ask = null, cv = null, updated_at = now(), v = v + 1
      where id = $1`,
    [r.id, state, reason],
  );
async function held(c: Db, key: string, ver: number, own?: string) {
  const [r] = await rowsOf<Row>(c, 'select * from roadmaps where id = $1 for update', [key]);
  // yuborilmagan qoralama egasiga ko'rinmaydi
  if (!r || (own && (r.user_id !== own || (r.state === 'open' && !r.asked)))) throw gone();
  if (r.v !== ver) throw stale();
  return r;
}
export async function roadmapAct(
  a: Actor,
  x: z.infer<typeof roadInput>,
  now = Date.now(),
): Promise<RoadMine & { plan?: string }> {
  let plan: string | undefined;
  if (x.op === 'ask') {
    check(!x.cv || passportOn(), 400, 'CV bo‘limi hozir yopiq.');
    const cv = x.cv ? await cvCopy(a, x.cv) : null;
    await transaction(async (c) => {
      await lock(c, a.id);
      const [{ n, open }] = await rowsOf<{ n: number; open: number }>(
        c,
        `select count(*) filter (where created_at > now() - interval '1 day')::int as n,
                count(*) filter (where state = 'open')::int as open
           from roadmaps where user_id = $1 and asked`,
        [a.id],
      );
      check(!open, 409, 'So‘rovingiz yuborilgan. Avval unga javob keladi.');
      check(n < PER_DAY, 429, 'Bugun yetarlicha so‘rov yubordingiz. Ertaga urinib ko‘ring.');
      await c.query(
        'insert into roadmaps (id, user_id, asked, ask, cv) values ($1, $2, true, $3, $4)',
        [
          newKey('rm_'),
          a.id,
          JSON.stringify({ goal: x.goal, wish: x.wish, minutes: x.minutes }),
          cv && JSON.stringify(cv),
        ],
      );
    });
    return roadmapsMine(a);
  }
  await transaction(async (c) => {
    await lock(c, a.id);
    const r = await held(c, x.id, x.v, a.id);
    if (x.op === 'withdraw') {
      if (r.state !== 'open') throw stale();
      return finish(c, r, 'closed');
    }
    if (r.state !== 'sent') throw stale();
    if (x.op === 'decline') return finish(c, r, 'declined', x.reason);
    const today = tashDay(now);
    check(x.start >= today, 400, 'Boshlanish sanasi bugun yoki keyinroq bo‘lsin.');
    check(between(today, x.start) <= 366, 400, 'Boshlanish sanasi juda uzoq.');
    await room(c, a);
    plan = 'lp_' + r.id.slice(3);
    await c.query('insert into life_plans (id, user_id, remind, data) values ($1, $2, $3, $4)', [
      plan,
      a.id,
      x.remind,
      JSON.stringify(roadPlan(r.data!, x)),
    ]);
    await finish(c, r, 'taken');
  });
  return { ...(await roadmapsMine(a)), ...(plan ? { plan } : {}) };
}

/* ---------- 🧑‍💼 xodim ---------- */
type Named = Row & { name: string; login: string | null };
const FROM = 'roadmaps r join users u on u.id = r.user_id';
/** Kirish nomi e-pochta bo'lishi mumkin: uni faqat administrator ko'radi. */
const loginFor = (a: Actor, login: string | null) =>
  a.role === 'admin' || !login?.includes('@') ? login || '' : '';
const rowOf = (a: Actor, r: Named): RoadRow => ({
  id: r.id,
  name: r.name,
  login: loginFor(a, r.login),
  asked: r.asked,
  state: r.state,
  title: r.data?.title || '',
  hasCv: !!r.cv,
  at: r.updated_at.getTime(),
});
export async function roadmapDesk(a: Actor): Promise<RoadDesk> {
  await requireDuty(a, 'roadmap');
  const rows = await query<Named>(
    `(select r.*, u.display_name as name, u.login from ${FROM}
       where r.state in ('open', 'sent') and u.status = 'active' order by r.updated_at limit 300)
     union all
     (select r.*, u.display_name as name, u.login from ${FROM}
       where r.state in ('taken', 'declined', 'refused') and u.status = 'active'
       order by r.updated_at desc limit 50)`,
  );
  return { list: rows.map((r) => rowOf(a, r)) };
}
export async function roadmapOne(a: Actor, key: string): Promise<RoadOne> {
  await requireDuty(a, 'roadmap');
  const [r] = await query<Named>(
    `select r.*, u.display_name as name, u.login from ${FROM}
      where r.id = $1 and r.state <> 'closed' and u.status = 'active'`,
    [key],
  );
  if (!r) throw gone();
  if (r.ask) await auditMust('roadmap.read', a.id, r.id, { cv: !!r.cv });
  return {
    ...rowOf(a, r),
    uid: r.user_id,
    v: r.v,
    ask: r.ask,
    cv: r.cv,
    road: r.data,
    reason: r.reason,
    answers: a.role === 'admin' && passportOn(),
  };
}
/** So'rovsiz yuborish uchun odamni topish. */
export async function roadmapPeople(a: Actor, q: string): Promise<{ people: RoadPerson[] }> {
  await requireDuty(a, 'roadmap');
  const words = q.trim().toLowerCase().slice(0, 80);
  if (words.length < 2) return { people: [] };
  const rows = await query<{ id: string; name: string; login: string | null }>(
    `select id, display_name as name, login from users
      where status = 'active' and (lower(display_name) like $1
            or (lower(login) like $1 and ($2 or position('@' in login) = 0)))
      order by display_name, id limit 20`,
    ['%' + words.replace(/[\\%_]/g, '\\$&') + '%', a.role === 'admin'],
  );
  return { people: rows.map((r) => ({ ...r, login: loginFor(a, r.login) })) };
}

const step = z
  .object({
    title: clean(LIFE.step),
    ok: clean(LIFE.ok),
    minutes: z.number().int().min(LIFE.stepMin).max(LIFE.stepMax).multipleOf(5),
    weekly: z.boolean().optional(),
  })
  .strict();
const road = z
  .object({
    goal: z.enum(GOALS),
    title: clean(LIFE.title),
    note: clean(ROAD.note),
    weeks: z.number().int().min(1).max(ROAD.weeks),
    minutes,
    stages: z
      .array(z.object({ title: clean(ROAD.stage), steps: z.array(step).max(ROAD.steps) }).strict())
      .max(ROAD.stages),
  })
  .strict();
export const roadDeskInput = z.discriminatedUnion('op', [
  op('start', { uid: z.string().min(1).max(140) }),
  op('save', { ...at, road }),
  op('send', { ...at, road }),
  op('recall', at),
  op('refuse', {
    ...at,
    reason: clean(ROAD.reason).pipe(z.string().min(3, 'Sababini yozing.')),
  }),
  op('drop', at),
]);
export async function roadmapDeskAct(
  a: Actor,
  x: z.infer<typeof roadDeskInput>,
): Promise<{ id: string }> {
  await requireDuty(a, 'roadmap');
  if (x.op === 'start') {
    const key = newKey('rm_');
    const made = await query<{ id: string }>(
      `insert into roadmaps (id, user_id, asked, made_by)
       select $1, id, false, $3 from users where id = $2 and status = 'active' returning id`,
      [key, x.uid, a.id],
    );
    check(made.length, 404, 'Foydalanuvchi topilmadi.');
    return { id: key };
  }
  if (x.op === 'send') {
    const gap = roadGaps(x.road);
    check(!gap, 400, gap);
  }
  const T = await notifyTexts();
  const done = await transaction(async (c) => {
    const r = await held(c, x.id, x.v);
    if (r.state !== (x.op === 'recall' ? 'sent' : 'open')) throw stale();
    const tell = (kind: 'sent' | 'refused') =>
      notice(c, {
        key: `roadmap:${kind}:${r.id}:${r.v}`,
        to: r.user_id,
        title: T(`roadmap-${kind}.title`),
        body: T(`roadmap-${kind}.text`),
        url: '/#reja/xarita',
      });
    switch (x.op) {
      case 'save':
      case 'send':
        await c.query(
          `update roadmaps set data = $2, made_by = $3, updated_at = now(), v = v + 1,
                  state = case when $4 then 'sent' else state end,
                  sent_at = case when $4 then now() else sent_at end where id = $1`,
          [r.id, JSON.stringify(x.road), a.id, x.op === 'send'],
        );
        if (x.op === 'send') await tell('sent');
        break;
      case 'recall':
        try {
          await c.query(
            `update roadmaps set state = 'open', sent_at = null, updated_at = now(), v = v + 1 where id = $1`,
            [r.id],
          );
        } catch (e) {
          if (!uniqueBroken(e, 'roadmaps_ask_idx')) throw e;
          throw new ApiError(409, 'Bu odam yangi so‘rov yuborgan. Avval shunga javob bering.');
        }
        break;
      case 'refuse':
        check(r.asked, 409, 'So‘rovsiz qoralama rad etilmaydi, o‘chiriladi.');
        await finish(c, r, 'refused', x.reason);
        await tell('refused');
        break;
      case 'drop':
        check(!r.asked, 409, 'Odamning so‘rovi o‘chirilmaydi. Tuzib yuboring yoki rad eting.');
        await c.query('delete from roadmaps where id = $1', [r.id]);
    }
    return r.id;
  });
  if (x.op !== 'save') await auditMust('roadmap.' + x.op, a.id, done);
  if (x.op === 'send' || x.op === 'refuse') pushLater();
  return { id: done };
}

/** ✅ «Bugungi ishlar»: javob kutayotgan so'rovlar. */
export async function roadmapWork(a: Actor): Promise<Omit<Task, 'v'>[]> {
  if (!(await hasDuty(a, 'roadmap'))) return [];
  const rows = await query<{ id: string; name: string; created_at: Date; ready: boolean }>(
    `select r.id, u.display_name as name, r.created_at, r.data is not null as ready from ${FROM}
      where r.asked and r.state = 'open' and u.status = 'active' order by r.created_at limit 200`,
  );
  return rows.map((r) => ({
    key: 'rm:' + r.id,
    section: 'roadmaps' as const,
    title: 'Yo‘l xaritasi so‘rovi',
    detail: r.name,
    at: r.created_at.getTime(),
    href: '#ishlar/xarita/' + r.id,
    assignable: true,
    status: r.ready ? 'Qoralama bor, yuborilmagan' : 'Yo‘l xaritasi kutilmoqda',
    next: 'check' as const,
  }));
}
