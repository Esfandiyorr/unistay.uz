#!/usr/bin/env node
/* 📈 25: yuklama sinovi — FAQAT ajratilgan sinov muhiti uchun (jonli saytga yuborilmaydi).
   Himoya: sayt manzili va baza manzili shu kompyuterniki (127.0.0.1 / localhost) bo'lmasa — ishlamaydi; baza nomida
   «test» yoki «dev» bo'lishi shart. Hamma hisob sun'iy (yuk_…), seanslari bazaga to'g'ridan-to'g'ri yoziladi.

   Bir odam: bosh sahifa → dars holati → slaydlar (ball) → kabinet → reyting, amallar orasida 1–4 soniya o'ylaydi.
   Arena: har xonada o'qituvchi va 40 kishi, holat har 1,5 soniyada so'raladi, har savolga javob beriladi.
   Oxirida server «qabul qildim» degan har slayd va har Arena javobi bazada borligi tekshiriladi (yo'qolgan ball).

     DATABASE_URL=… node scripts/unistay-load.mjs --url http://127.0.0.1:3203 --db <egasi-url> --pid <server pid>
          [--stages 30,60,120,240] [--seconds 20] [--rooms 1,3] [--registered 0] [--out natija.json]

   To'xtatish mezoni (oldindan belgilangan; buzilsa keyingi bosqichga o'tilmaydi):
     xato ulushi > 1 %, p95 > 1500 ms, server xotirasi > 1500 MB yoki bitta bo'lsa ham yo'qolgan ball. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { performance } from 'node:perf_hooks';
import pg from 'pg';

const LIMIT = { errors: 0.01, p95: 1500, memoryMb: 1500, lost: 0 };
const arg = (name, fallback = '') => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] || '' : fallback;
};
const base = new URL(arg('url', 'http://127.0.0.1:3203'));
const db = new URL(arg('db', process.env.UNISTAY_MIGRATE_DATABASE_URL || ''));
const near = (host) => ['127.0.0.1', 'localhost', '[::1]'].includes(host);
if (!near(base.hostname) || !near(db.hostname) || !/test|dev/i.test(db.pathname)) {
  console.error(
    'Rad etildi: yuklama faqat shu kompyuterdagi sinov sayti va sinov bazasiga beriladi.',
  );
  process.exit(2);
}
const list = (name, fallback) => arg(name, fallback).split(',').filter(Boolean).map(Number);
const stages = list('stages', '30,60,120,240'),
  rooms = list('rooms', '1,3'),
  seconds = Number(arg('seconds', '20')),
  registered = Number(arg('registered', '0')),
  pid = Number(arg('pid', '0')),
  SEATS = 40,
  SLIDES = 18;

const pool = new pg.Pool({ connectionString: db.href, max: 3, application_name: 'yuklama' });
const q = async (text, values) => (await pool.query(text, values)).rows;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const quantile = (values, p) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  return Math.round(s[Math.min(s.length - 1, Math.ceil(s.length * p) - 1)]);
};

/* ---------- sun'iy hisoblar ---------- */
const PER_GROUP = 30;
async function people(count, role = 'student') {
  const kind = role === 'student' ? 'o' : 'x';
  const ids = Array.from({ length: count }, (_, i) => `yuk_${kind}${i + 1}`);
  const groups = ids.map((_, i) => 'YUK-' + (1 + Math.floor(i / PER_GROUP)));
  const tokens = ids.map(() => crypto.randomBytes(32).toString('base64url'));
  if (role === 'student') {
    await q(
      `insert into groups (id, title, data)
       select g, g, jsonb_build_object('id', g, 'title', g) from unnest($1::text[]) g
       on conflict do nothing`,
      [[...new Set(groups)]],
    );
  }
  await q(
    `insert into users (id, login, display_name, role, group_id, learner_type)
     select id, id, 'Yuklama ' || id, $3, case when $3 = 'student' then g end,
            case when $3 = 'student' then 'university' end
       from unnest($1::text[], $2::text[]) as x(id, g) on conflict do nothing`,
    [ids, groups, role],
  );
  if (role === 'student')
    await q(
      `insert into course_members (user_id, course_id) select unnest($1::text[]), 'tad-asoslari' on conflict do nothing`,
      [ids],
    );
  await q(
    `insert into sessions (id, user_id, expires_at, device, mfa_pending, mfa_at)
     select id, u, now() + interval '2 hours', 'Yuklama', false, case when $3 then now() end
       from unnest($1::text[], $2::text[]) as x(id, u)`,
    [
      tokens.map((t) => crypto.createHash('sha256').update(t).digest('hex')),
      ids,
      role !== 'student',
    ],
  );
  return ids.map((id, i) => ({ id, cookie: 'us-session=' + tokens[i], slides: new Set() }));
}
/** Ro'yxatdan o'tgan, lekin hozir saytda bo'lmagan odamlar (faol odamlardan alohida o'lchanadi). */
async function fillRegistered(count) {
  await q(
    `insert into groups (id, title, data)
     select 'JIM-' || g, 'JIM-' || g, '{}' from generate_series(0, $1::int / 30) g on conflict do nothing`,
    [count],
  );
  await q(
    `insert into users (id, login, display_name, role, group_id, learner_type)
     select 'jim_' || i, 'jim_' || i, 'Jim ' || i, 'student', 'JIM-' || (i / 30), 'university'
       from generate_series(1, $1::int) i on conflict do nothing`,
    [count],
  );
  await q(
    `insert into lesson_points (user_id, lesson_id, points, data)
     select 'jim_' || i, 'm1', (i % 300) / 10.0, '{}' from generate_series(1, $1::int) i
     on conflict do nothing`,
    [count],
  );
  await q('analyze');
}

/* ---------- so'rov va o'lchov ---------- */
let box = null;
async function send(who, name, path, body) {
  const t = performance.now();
  let status = 0,
    json = {},
    size = 0;
  try {
    const r = await fetch(new URL(path, base), {
      method: body ? 'POST' : 'GET',
      headers: {
        cookie: who.cookie,
        ...(body ? { 'content-type': 'application/json', origin: base.origin } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    const text = await r.text();
    size = text.length;
    status = r.status;
    json = JSON.parse(text);
  } catch {
    status ||= 599;
  }
  if (box) {
    const row = (box.by[name] ||= { ms: [], errors: 0, codes: {}, bytes: 0 });
    row.ms.push(performance.now() - t);
    row.bytes = Math.max(row.bytes, size);
    if (status >= 400) {
      row.errors++;
      row.codes[status] = (row.codes[status] || 0) + 1;
    }
  }
  return { ok: status < 400, status, json };
}
const TICKS = 100;
const cpuOf = () => {
  if (!pid) return null;
  const f = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1].split(' ');
  return (Number(f[11]) + Number(f[12])) / TICKS;
};
const memoryOf = () =>
  pid
    ? Number(/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid}/status`, 'utf8'))?.[1] || 0) / 1024
    : null;

async function measure(title, active, work) {
  box = { by: {}, gaps: [], joins: 0 };
  let peakMemory = 0,
    peakDb = 0,
    on = true;
  const watch = (async () => {
    while (on) {
      peakMemory = Math.max(peakMemory, memoryOf() || 0);
      const [{ n }] = await q(
        `select count(*)::int as n from pg_stat_activity
          where datname = current_database() and application_name <> 'yuklama'`,
      );
      peakDb = Math.max(peakDb, n);
      await sleep(500);
    }
  })();
  const c0 = cpuOf(),
    t0 = performance.now();
  await work();
  const took = (performance.now() - t0) / 1000,
    cpu = c0 === null ? null : Math.round(((cpuOf() - c0) / took) * 100);
  on = false;
  await watch;
  const rows = Object.values(box.by),
    ms = rows.flatMap((r) => r.ms),
    errors = rows.reduce((s, r) => s + r.errors, 0);
  const result = {
    title,
    active,
    seconds: Math.round(took),
    requests: ms.length,
    perSecond: Math.round(ms.length / took),
    p50: quantile(ms, 0.5),
    p95: quantile(ms, 0.95),
    p99: quantile(ms, 0.99),
    errors,
    errorShare: ms.length ? errors / ms.length : 0,
    cpuPercentOfOneCore: cpu,
    memoryMb: Math.round(peakMemory),
    dbConnections: peakDb,
    realtimeP95: quantile(box.gaps, 0.95),
    by: Object.fromEntries(
      Object.entries(box.by).map(([k, r]) => [
        k,
        {
          n: r.ms.length,
          p95: quantile(r.ms, 0.95),
          errors: r.errors,
          codes: r.codes,
          kb: Math.round(r.bytes / 1024),
        },
      ]),
    ),
  };
  box = null;
  return result;
}

/* ---------- oddiy foydalanuvchi ---------- */
async function browse(who, until) {
  const think = () => sleep(1000 + Math.random() * 3000);
  await sleep(Math.random() * 3000); // hamma bir soniyada bosmaydi
  await send(who, 'bosh sahifa', '/api/platform');
  await send(who, 'dars holati', '/api/lesson-points?lesson=m1&open=1');
  let n = 0;
  while (Date.now() < until) {
    await think();
    const next = who.slides.size;
    if (next < SLIDES) {
      const sl = Object.fromEntries(Array.from({ length: next + 1 }, (_, i) => ['slide' + i, 1]));
      const r = await send(who, 'slayd bali', '/api/lesson-points', { lesson: 'm1', data: { sl } });
      if (r.ok && r.json.saved) who.slides.add(next);
    }
    n++;
    if (n % 3 === 1) await send(who, 'davom etish', '/api/learn');
    if (n % 4 === 2) await send(who, 'reyting', '/api/platform?view=academic');
    if (n % 5 === 3) await send(who, 'kabinet', '/api/cabinet');
  }
}
async function lostSlides(list) {
  const rows = await q(
    `select user_id, data->'sl' as sl from lesson_points where lesson_id = 'm1' and user_id = any($1)`,
    [list.map((x) => x.id)],
  );
  const by = new Map(rows.map((r) => [r.user_id, r.sl || {}]));
  return list.reduce(
    (s, x) => s + [...x.slides].filter((i) => !by.get(x.id)?.['slide' + i]).length,
    0,
  );
}

/* ---------- Arena ---------- */
async function arena(teacher, seats) {
  const act = (who, name, body) => send(who, name, '/api/arena', body);
  const made = await act(teacher, 'arena: ochish', {
    op: 'create',
    mode: 'classic',
    source: 'topics',
    topics: ['m1', 'm3'],
    count: 3,
    perQ: 10,
  });
  if (!made.ok)
    throw new Error('Arena xonasi ochilmadi: ' + made.status + ' ' + JSON.stringify(made.json));
  const { room, code } = made.json;
  const accepted = [];
  let opened = 0, // o'qituvchi savolni ochgan payt
    done = false;
  await Promise.all(seats.map((s) => act(s, 'arena: qo‘shilish', { op: 'join', code })));
  const players = seats.map(async (s) => {
    let seen = -1,
      v = '';
    await sleep(Math.random() * 1500);
    while (!done) {
      const r = await send(s, 'arena: holat', `/api/arena?room=${room}&v=${encodeURIComponent(v)}`);
      if (r.ok && !r.json.same) {
        v = String(r.json.v ?? '');
        if (r.json.status === 'question' && r.json.qi !== seen) {
          seen = r.json.qi;
          box?.gaps.push(performance.now() - opened);
          await sleep(Math.random() * 2500);
          const a = await act(s, 'arena: javob', {
            op: 'answer',
            room,
            qi: seen,
            choice: Math.floor(Math.random() * 4),
          });
          if (a.ok) accepted.push(s.id + ':' + seen);
        }
      }
      await sleep(1500);
    }
  });
  await sleep(500);
  for (const [i, op] of ['start', 'next', 'next'].entries()) {
    await act(teacher, 'arena: boshqarish', { op, room });
    opened = performance.now();
    await sleep(6500);
    await act(teacher, 'arena: boshqarish', { op: 'close', room });
    if (i < 2) await sleep(800);
  }
  await act(teacher, 'arena: boshqarish', { op: 'finish', room });
  done = true;
  await Promise.all(players);
  const saved = new Set(
    (await q('select user_id, qi from arena_answers where room_id = $1', [room])).map(
      (r) => r.user_id + ':' + r.qi,
    ),
  );
  const [sum] = await q(
    `select (select count(*)::int from arena_points where room_id = $1) as people,
            (select coalesce(sum(points), 0)::int from arena_points where room_id = $1) as given,
            (select coalesce(sum(points), 0)::int from arena_answers where room_id = $1) as earned`,
    [room],
  );
  return {
    joined: seats.length,
    answers: accepted.length,
    lost: accepted.filter((k) => !saved.has(k)).length + Math.abs(sum.given - sum.earned),
    scored: sum.people,
  };
}

/* ---------- ish tartibi ---------- */
const broken = (r) =>
  [
    r.errorShare > LIMIT.errors && `xato ${(r.errorShare * 100).toFixed(1)} %`,
    r.p95 > LIMIT.p95 && `p95 ${r.p95} ms`,
    r.memoryMb > LIMIT.memoryMb && `xotira ${r.memoryMb} MB`,
    r.lost > LIMIT.lost && `yo‘qolgan ball ${r.lost}`,
  ].filter(Boolean);
const line = (r) =>
  `${r.title.padEnd(30)} ${String(r.requests).padStart(6)} so‘rov ${String(r.perSecond).padStart(4)}/s  p50 ${r.p50}  p95 ${r.p95}  p99 ${r.p99} ms  xato ${r.errors}  CPU ${r.cpuPercentOfOneCore}%  ${r.memoryMb} MB  baza ${r.dbConnections}  yo‘qolgan ${r.lost}` +
  (r.realtimeP95 === null ? '' : `  savol yetib borishi p95 ${r.realtimeP95} ms`);

const results = [];
let stopped = '';
try {
  const top = Math.max(...stages, ...rooms.map((n) => n * SEATS), 1);
  const all = await people(top);
  const [chief] = await people(1, 'admin');
  const need = Math.max(1, ...rooms);
  // o'qituvchi hisoblari (Arena boshlovchilari)
  await q(`delete from sessions where user_id like 'yuk_x%' and user_id <> $1`, [chief.id]);
  const teachers = [];
  for (let i = 0; i < need; i++) {
    const id = 'yuk_u' + (i + 1),
      token = crypto.randomBytes(32).toString('base64url');
    await q(
      `insert into users (id, login, display_name, role) values ($1, $1, 'Yuklama ustoz', 'teacher') on conflict do nothing`,
      [id],
    );
    await q(
      `insert into sessions (id, user_id, expires_at, device, mfa_pending, mfa_at)
       values ($1, $2, now() + interval '2 hours', 'Yuklama', false, now())`,
      [crypto.createHash('sha256').update(token).digest('hex'), id],
    );
    teachers.push({ id, cookie: 'us-session=' + token });
  }
  const open = await send(chief, '', '/api/platform', {
    action: 'topicMode',
    input: { topic: 'm1', mode: 'open' },
  });
  if (!open.ok)
    throw new Error('Mavzu ochilmadi: ' + open.status + ' ' + JSON.stringify(open.json));
  const lit = await send(chief, '', '/api/learn', { part: 'arena', mode: 'all' });
  if (!lit.ok) throw new Error('Arena ochilmadi: ' + lit.status + ' ' + JSON.stringify(lit.json));
  if (registered) await fillRegistered(registered);
  await q(`delete from lesson_points where user_id like 'yuk\\_%'`);
  // birinchi so'rovlar sovuq ishga tushishni o'lchamasin
  for (const p of [
    '/api/platform',
    '/api/learn',
    '/api/cabinet',
    '/api/platform?view=academic',
    '/api/lesson-points?lesson=m1',
    '/api/arena',
  ])
    await send(all[0], '', p);

  const add = async (r, lost) => {
    r.lost = lost;
    results.push(r);
    console.log(line(r));
    const why = broken(r);
    if (why.length) stopped = `${r.title}: ${why.join(', ')}`;
  };
  for (const n of stages) {
    if (stopped) break;
    const now = all.slice(0, n);
    const r = await measure(`${n} faol odam`, n, () => {
      const until = Date.now() + seconds * 1000;
      return Promise.all(now.map((w) => browse(w, until)));
    });
    await add(r, await lostSlides(now));
  }
  for (const n of rooms) {
    if (stopped) break;
    let out = [];
    const r = await measure(`Arena: ${n} xona × ${SEATS}`, n * SEATS, async () => {
      out = await Promise.all(
        teachers.slice(0, n).map((t, i) => arena(t, all.slice(i * SEATS, (i + 1) * SEATS))),
      );
    });
    r.rooms = out;
    await add(
      r,
      out.reduce((s, x) => s + x.lost, 0),
    );
  }
} finally {
  await pool.end();
}
if (stopped) console.log('TO‘XTADI — ' + stopped);
const out = arg('out');
if (out)
  fs.writeFileSync(out, JSON.stringify({ registered, limit: LIMIT, stopped, results }, null, 1));
process.exitCode = stopped ? 1 : 0;
