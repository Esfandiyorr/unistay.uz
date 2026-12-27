import 'server-only';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import texts from '../lesson-offline.generated.json';
import type {
  LessonInfo,
  Manifest,
  OfflineHome,
  OpResult,
  OpWhy,
  PackItem,
  PackState,
  SyncReply,
} from '../offline';
import { course as mainCourse, extraCourses, extraLessons, lessons } from '../seed';
import type { Actor, Course, Lesson } from '../types';
import { ApiError, check } from './auth';
import { rowsOf, type Db } from './commerce/core';
import { commerceOn } from './commerce/on';
import { coursePaid, openCourses } from './course-access';
import { withCourse, withLimits } from './lesson-view';
import { bankOf, isChoice, noteArenaAnswers, plain, qid } from './mistakes';
import { repository } from './repository';
import { placeFrom, placesOf } from './resume';
import { closedFor } from './student-limits';
import { audit } from './unistay/audit';
import { openCourseFile } from './unistay/course-files';
import { madeOn } from './unistay/course-made';
import { query, transaction } from './unistay/db';
import { scoringFor } from './unistay/lesson-open';
import { offlinePoints } from './unistay/lesson-points';

/* 📥 24 (modul «offline»): darsni telefonga saqlash va internetsiz ishlangan mashqni qabul qilish.
   - Saqlash: kurs egasi (o'qituvchi) yoki administrator ruxsat bergan, bepul va shu odamga hozir ochiq dars. Pullik
     kurs va yakuniy imtihon doim onlayn: ruxsat tugaganini internetsiz telefon bila olmaydi.
   - Mashq savollari to'g'ri javobsiz beriladi. Javobni server tekshiradi: telefon hisoblagan ball ham, vaqt ham
     so'ralmaydi va olinmaydi.
   - Har amal (foydalanuvchi, amal belgisi) bo'yicha bir marta hisoblanadi, natijasi saqlanadi: tasdiq yo'lda
     yo'qolib qayta yuborilsa, o'sha javob qaytadi.
   - Ball qoidasi onlayn darsdagi bilan bitta (offlinePoints): hafta va urinish javob SERVERGA KELGAN paytda
     tekshiriladi, telefon soati hech narsani hal qilmaydi. */
export const offlineOn = () => commerceOn('offline');
const MAIN = mainCourse.id;
const CHUNK = 12_000;
const DAY_OPS = 400;
type Texts = Record<string, { title: string; body: string }[]>;

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const short = (v: unknown) => sha(JSON.stringify(v)).slice(0, 16);

/* ---------- ruxsat ---------- */

const permitted = async () =>
  new Set(
    (await query<{ course_id: string }>('select course_id from offline_permits where allowed')).map(
      (r) => r.course_id,
    ),
  );
type Open = LessonInfo & { made?: boolean };
/** Shu odam hozir telefonga saqlay oladigan darslar. Yuklash, tekshirish va qabul qilish — hammasi shu ro'yxatdan. */
async function openLessons(a: Actor): Promise<Map<string, Open>> {
  const out = new Map<string, Open>();
  const allow = await permitted();
  if (!allow.size) return out;
  for (const id of [...allow]) if (await coursePaid(id)) allow.delete(id);
  if (a.role === 'student' && (await closedFor(a)).includes('lessons')) return out;
  const add = (list: Lesson[], c: { id: string; title: string }, made = false) =>
    list.forEach((l, i) =>
      out.set(l.id, {
        id: l.id,
        title: l.title,
        course: c.id,
        courseTitle: c.title,
        topic: (l.order ?? i) + 1,
        ...(made ? { made } : {}),
      }),
    );
  if (allow.delete(MAIN)) {
    const view: { lessonAccess?: Record<string, { state?: string }>; course?: { ok?: boolean } } =
      {};
    await withCourse(a, view);
    await withLimits(a, view);
    if (a.role !== 'student' || view.course?.ok)
      add(
        lessons.filter(
          (l) =>
            (texts as Texts)[l.id] &&
            (a.role !== 'student' ||
              (view.lessonAccess?.[l.id] && view.lessonAccess[l.id].state !== 'locked')),
        ),
        mainCourse,
      );
  }
  if (!allow.size) return out;
  const extras = extraCourses.filter((c) => allow.has(c.id));
  const repo = await repository();
  const made: Course[] = [];
  if (madeOn())
    for (const id of allow)
      if (!extras.some((c) => c.id === id)) {
        const c = (await repo.get('courses', id)) as Course | null;
        if (c?.made && c.published) made.push(c);
      }
  const mine = await openCourses(a, [...extras, ...made] as { id: string; ownerId?: string }[]);
  for (const c of extras)
    if (mine.has(c.id))
      add(
        extraLessons.filter(
          (l) => l.courseId === c.id && !l.draft && !l.exam && (texts as Texts)[l.id],
        ),
        c,
      );
  for (const c of made)
    if (mine.has(c.id)) {
      const rows = await query<{ id: string; title: string; position: number }>(
        'select id, title, position from lessons where course_id = $1 and published order by position, id',
        [c.id],
      );
      add(
        rows.map((r) => ({ id: r.id, title: r.title, order: r.position }) as Lesson),
        c,
        true,
      );
    }
  return out;
}
const closed = () =>
  new ApiError(403, 'Bu darsni telefonga saqlab bo‘lmaydi: u faqat onlayn ochiladi.', 'ONLINE');

/* ---------- mazmun ---------- */

type Content = {
  ver: string;
  slides: number;
  qv: string;
  questions: number;
  items: PackItem[];
  /** rasm bo'lagi qayerdan olinadi */
  pics: Record<string, { cover?: string; file?: string }>;
  body: Map<string, Buffer>;
};
/** Testning javobsiz ko'rinishi: faqat variantli savollar. */
async function quizOf(lesson: string) {
  const bank = await bankOf(lesson);
  const list = (bank?.q || []).flatMap((q, i) =>
    isChoice(q) ? [{ i, id: qid(lesson, q), q: plain(q.q), a: q.a.map(plain), c: q.c }] : [],
  );
  return {
    list,
    qv: list.length ? short(list) : '',
    open: list.map(({ id, q, a }) => ({ id, q, a })),
  };
}
const memo = new Map<string, Content>();
async function contentOf(l: Open): Promise<Content> {
  let slides: { title: string; body: string; image?: string }[] = [];
  let stamp = '';
  const quiz = l.made ? { qv: '', open: [] } : await quizOf(l.id);
  if (l.made) {
    const [row] = await query<{ at: Date; slides: typeof slides | null }>(
      `select updated_at at, data -> 'slides' slides from lessons where id = $1 and published`,
      [l.id],
    );
    check(row, 404, 'Dars topilmadi.');
    slides = row.slides || [];
    stamp = String(new Date(row.at).getTime());
  } else slides = (texts as Texts)[l.id] || [];
  const key = [l.id, stamp, quiz.qv].join('|');
  const old = memo.get(key);
  if (old) return old;
  const items: PackItem[] = [],
    body = new Map<string, Buffer>(),
    pics: Content['pics'] = {};
  const put = (id: string, b: Buffer, type: string, part: PackItem['part'], keep = true) => {
    items.push({ id, bytes: b.length, hash: sha(b), type, part });
    if (keep) body.set(id, b);
  };
  // matn: bo'laklarga bo'linadi — uzilsa faqat qolgan bo'laklar olinadi
  const images: string[] = [];
  let part: unknown[] = [],
    size = 0,
    n = 0;
  const flush = () => {
    if (part.length) put('t' + n++, Buffer.from(JSON.stringify(part)), 'application/json', 'text');
    part = [];
    size = 0;
  };
  slides.forEach((s, i) => {
    const pic = s.image ? 'p' + (images.push(s.image) - 1) : '';
    const row = { i, title: s.title || '', body: s.body || '', ...(pic ? { pic } : {}) };
    size += row.body.length;
    part.push(row);
    if (size >= CHUNK) flush();
  });
  flush();
  if (l.made)
    for (const [i, file] of images.entries()) {
      const f = await openCourseFile({ id: '', role: 'admin' } as Actor, file).catch(() => null);
      if (!f || !f.meta.contentType.startsWith('image/')) continue;
      pics['p' + i] = { file };
      put('p' + i, f.body, f.meta.contentType, 'pics', false);
    }
  else {
    const f = path.join(process.cwd(), 'public', 'covers', l.id + '.svg');
    const b = await readFile(f).catch(() => null);
    if (b) {
      pics.cover = { cover: f };
      put('cover', b, 'image/svg+xml', 'pics');
    }
  }
  if (quiz.open.length)
    put('q', Buffer.from(JSON.stringify(quiz.open)), 'application/json', 'quiz');
  const v: Content = {
    ver: short(items.map((x) => [x.id, x.hash]).concat([['qv', quiz.qv]])),
    slides: slides.length,
    qv: quiz.qv,
    questions: quiz.open.length,
    items,
    pics,
    body,
  };
  if (memo.size > 60) memo.clear();
  memo.set(key, v);
  return v;
}
/** Versiya raqami: mazmun birinchi marta o'zgargan payt va tartibi (o'quvchiga «2-versiya»). */
async function versionOf(lesson: string, ver: string) {
  for (let i = 0; i < 5; i++) {
    const [row] = await query<{ n: number; at: Date }>(
      'select n, at from offline_versions where lesson_id = $1 and ver = $2',
      [lesson, ver],
    );
    if (row) return { n: row.n, at: new Date(row.at).getTime() };
    await query(
      `insert into offline_versions (lesson_id, ver, n)
       select $1, $2, coalesce(max(n), 0) + 1 from offline_versions where lesson_id = $1
       on conflict do nothing`,
      [lesson, ver],
    );
  }
  throw new ApiError(503, 'Dars versiyasi aniqlanmadi. Qayta urinib ko‘ring.');
}

/* ---------- o'qish ---------- */

const KEY = /^[A-Za-z0-9_-]{1,120}$/;
export async function offlineHome(a: Actor, have: string[]): Promise<OfflineHome> {
  const open = await openLessons(a);
  const packs: Record<string, PackState> = {};
  for (const id of have.filter((x) => KEY.test(x)).slice(0, 100)) {
    const l = open.get(id);
    if (!l) packs[id] = { ok: false, why: 'closed' };
    else {
      const { ver } = await contentOf(l);
      packs[id] = { ok: true, ver, n: (await versionOf(id, ver)).n };
    }
  }
  const manage = await managed(a);
  return {
    user: a.id,
    lessons: [...open.values()].map(({ made: _made, ...l }) => l),
    packs,
    places: await placesOf(a),
    ...(manage.length ? { manage } : {}),
  };
}
export async function offlinePack(a: Actor, lesson: string): Promise<Manifest> {
  const l = (await openLessons(a)).get(lesson);
  if (!l) throw closed();
  const c = await contentOf(l);
  const { made: _made, ...info } = l;
  return {
    ...info,
    ver: c.ver,
    ...(await versionOf(lesson, c.ver)),
    slides: c.slides,
    qv: c.qv,
    questions: c.questions,
    items: c.items,
  };
}
export async function offlineItem(a: Actor, lesson: string, ver: string, item: string) {
  const l = (await openLessons(a)).get(lesson);
  if (!l) throw closed();
  const c = await contentOf(l);
  // yuklash paytida dars yangilangan: telefon yangi ro'yxatni oladi, eski to'liq nusxa joyida turadi
  if (c.ver !== ver)
    throw new ApiError(409, 'Dars yangilandi. Yuklash qaytadan boshlanadi.', 'STALE');
  const it = c.items.find((x) => x.id === item);
  check(it, 404, 'Topilmadi.');
  const body =
    c.body.get(item) ||
    (await openCourseFile({ id: '', role: 'admin' } as Actor, c.pics[item].file!)).body;
  return { body, type: it!.type };
}

/* ---------- saqlashga ruxsat (kurs egasi) ---------- */

async function managed(a: Actor): Promise<NonNullable<OfflineHome['manage']>> {
  if (a.role !== 'admin' && a.role !== 'teacher') return [];
  const list: { id: string; title: string }[] =
    a.role === 'admin' ? [mainCourse, ...extraCourses.filter((c) => !c.closed)] : [];
  if (madeOn())
    list.push(
      ...(await query<{ id: string; title: string }>(
        `select id, title from course_works where live_version is not null and archived_at is null
           and ($1::text is null or owner_id = $1) order by title limit 200`,
        [a.role === 'admin' ? null : a.id],
      )),
    );
  const allow = await permitted();
  return Promise.all(
    list.map(async (c) => ({
      id: c.id,
      title: c.title,
      allowed: allow.has(c.id),
      paid: await coursePaid(c.id),
    })),
  );
}
export async function permitCourse(a: Actor, course: string, allow: boolean) {
  const c = (await managed(a)).find((x) => x.id === course);
  check(c, 404, 'Kurs topilmadi.');
  check(!allow || !c!.paid, 409, 'Pullik kurs darslari faqat onlayn ochiladi.');
  await query(
    `insert into offline_permits (course_id, allowed, by_id) values ($1, $2, $3)
     on conflict (course_id) do update set allowed = excluded.allowed, by_id = excluded.by_id, updated_at = now()`,
    [course, allow, a.id],
  );
  await audit('offline.permit', a.id, course, { allow });
  return offlineHome(a, []);
}

/* ---------- navbatni qabul qilish ---------- */

const lessonKey = z.string().regex(KEY);
const base = {
  id: z.string().regex(/^[A-Za-z0-9_-]{16,40}$/),
  seq: z.number().int().min(0).max(2_000_000_000),
  lesson: lessonKey,
  ver: z.string().regex(/^[a-f0-9]{16}$/),
};
const opInput = z.discriminatedUnion('kind', [
  z
    .object({
      ...base,
      kind: z.literal('test'),
      attempt: z.number().int().min(1).max(10_000),
      qv: z.string().regex(/^[a-f0-9]{16}$/),
      picks: z.record(z.string().max(40), z.number().int().min(0).max(20)),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('seen'),
      slides: z.array(z.number().int().min(0).max(999)).max(400),
    })
    .strict(),
  z
    .object({
      ...base,
      kind: z.literal('place'),
      slide: z.number().int().min(0).max(999),
      base: z.number().int().min(0),
    })
    .strict(),
]);
type Op = z.infer<typeof opInput>;
export const offlineInput = z.discriminatedUnion('op', [
  z
    .object({
      op: z.literal('sync'),
      /** navbat egasi: boshqa hisob kirgan bo'lsa hech narsa qabul qilinmaydi */
      user: z.string().min(1).max(200),
      device: z.string().regex(/^[a-z0-9]{8,24}$/),
      ops: z.array(opInput).max(50),
    })
    .strict(),
  z.object({ op: z.literal('permit'), course: lessonKey, allow: z.boolean() }).strict(),
]);
type SyncInput = Extract<z.infer<typeof offlineInput>, { op: 'sync' }>;

const stored = async (c: Db | null, user: string, id: string): Promise<OpResult | undefined> => {
  const text = 'select state, result from offline_ops where user_id = $1 and id = $2',
    args = [user, id];
  type Row = { state: OpResult['state']; result: Omit<OpResult, 'id' | 'state'> };
  const [row] = c ? await rowsOf<Row>(c, text, args) : await query<Row>(text, args);
  return row && { ...row.result, id, state: row.state };
};
async function apply(
  a: Actor,
  op: Op,
  device: string,
  open: Map<string, Open>,
  now: number,
): Promise<OpResult> {
  const old = await stored(null, a.id, op.id);
  if (old) return old;
  const l = open.get(op.lesson);
  const res: Omit<OpResult, 'id' | 'state'> & { why?: OpWhy } = {};
  let state: OpResult['state'] = 'accepted';
  let points: { slides?: number[]; right?: number[] } | null = null;
  let notes: { t: string; k: string; ok: boolean }[] = [];
  const scored = !!l && !l.made && l.course === MAIN;
  const { kind, id: _id, seq, lesson, ver, ...rest } = op;
  if (!l) {
    // ish yo'qolmaydi: javoblar yoziladi, lekin yopiq dars bo'yicha natija ochilmaydi
    state = 'review';
    res.why = 'closed';
  } else if (op.kind === 'test') {
    const quiz = l.made ? null : await quizOf(op.lesson);
    if (!quiz || quiz.qv !== op.qv) {
      state = 'review';
      res.why = 'version';
    } else {
      const marks = quiz.list.map((q) => ({ i: q.i, id: q.id, ok: op.picks[q.id] === q.c }));
      res.total = marks.length;
      res.right = marks.filter((m) => m.ok).length;
      res.marks = Object.fromEntries(marks.map((m) => [m.id, m.ok]));
      if (scored) points = { right: marks.filter((m) => m.ok).map((m) => m.i) };
      notes = marks
        .filter((m) => op.picks[m.id] !== undefined)
        .map((m) => ({ t: op.lesson, k: m.id, ok: m.ok }));
    }
  } else if (op.kind === 'seen') {
    if (op.ver !== (await contentOf(l)).ver) res.why = 'version';
    else if (scored) points = { slides: op.slides };
  } else {
    const { slides } = await contentOf(l);
    const r = await placeFrom(
      a,
      {
        course: l.course,
        lesson: op.lesson,
        slide: Math.min(op.slide, Math.max(0, slides - 1)),
        base: op.base,
      },
      now,
    );
    if (r !== 'saved') res.why = r;
  }
  const scoring = points ? await scoringFor(a, op.lesson) : null;
  const done = await transaction(async (c) => {
    // amal avval band qilinadi: bir vaqtda kelgan takrori shu yerda kutadi va tayyor natijani oladi
    const [mine] = await rowsOf<{ id: string }>(
      c,
      `insert into offline_ops (user_id, id, device, seq, kind, lesson_id, ver, attempt, data, state, result)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) on conflict (user_id, id) do nothing returning id`,
      [
        a.id,
        op.id,
        device,
        seq,
        kind,
        lesson,
        ver,
        op.kind === 'test' ? op.attempt : 0,
        JSON.stringify(rest),
        state,
        JSON.stringify(res),
      ],
    );
    if (!mine) return { first: false, out: (await stored(c, a.id, op.id))! };
    if (!points || !scoring) return { first: true, out: { ...res, id: op.id, state } };
    const p = await offlinePoints(c, a, op.lesson, points, scoring, now);
    const full = {
      ...res,
      ...(p.why ? { why: p.why } : {}),
      added: p.added,
      ...(p.points === undefined ? {} : { points: p.points }),
    };
    await c.query('update offline_ops set result = $3 where user_id = $1 and id = $2', [
      a.id,
      op.id,
      JSON.stringify(full),
    ]);
    return { first: true, out: { ...full, id: op.id, state } };
  });
  // «Xatolarim daftari»: onlayn testdagi kabi. Yozilmasa ham mashq qabul qilingan
  if (done.first && notes.length) await noteArenaAnswers(a, notes, now).catch(() => false);
  return done.out;
}
export async function syncOps(a: Actor, p: SyncInput, now = Date.now()): Promise<SyncReply> {
  if (p.user !== a.id)
    throw new ApiError(409, 'Telefondagi ish boshqa hisobga tegishli.', 'OTHER_ACCOUNT');
  const [{ n }] = await query<{ n: string }>(
    `select count(*) n from offline_ops where user_id = $1 and at > now() - interval '1 day'`,
    [a.id],
  );
  check(Number(n) < DAY_OPS, 429, 'Bugun juda ko‘p amal yuborildi. Ertaga qayta urinib ko‘ring.');
  const open = await openLessons(a);
  const results: OpResult[] = [];
  for (const op of [...p.ops].sort((x, y) => x.seq - y.seq))
    results.push(await apply(a, op, p.device, open, now));
  return { results, places: await placesOf(a) };
}
export async function forgetOfflineUser(c: Db, uid: string) {
  await c.query('delete from offline_ops where user_id = $1', [uid]);
}
