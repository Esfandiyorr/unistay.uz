import crypto from 'node:crypto';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { closePool, query } from '@/lib/server/unistay/db';
import { hashPassword } from '@/lib/server/unistay/password';
import {
  SESSION_COOKIE,
  login,
  markSessionMfa,
  resetLoginLimits,
  sessionActor,
} from '@/lib/server/unistay/sessions';
import { beginSetup, enableMfa } from '@/lib/server/unistay/mfa';
import { base32Decode, totp } from '@/lib/server/unistay/totp';
import { setCourseGroup } from '@/lib/server/unistay/course-groups';
import { MAIN_COURSE_ID } from '@/lib/course-access';
import { migrate } from '../scripts/unistay-migrate.mjs';
import { GET as platformGet, POST as platformPost } from '@/app/api/platform/route';
import { GET as supportGet, POST as supportPost } from '@/app/api/support/route';
import { GET as announceGet, POST as announcePost } from '@/app/api/announcements/route';
import { GET as examGet, POST as examPost } from '@/app/api/exam/route';
import { GET as staffGet, POST as staffPost } from '@/app/api/admin/staff/route';
import { GET as systemGet } from '@/app/api/admin/system/route';
import { GET as tasksGet } from '@/app/api/admin/tasks/route';
import { GET as accountsGet, POST as accountsPost } from '@/app/api/accounts/route';
import { POST as groupPost } from '@/app/api/course-group/route';
import { GET as cmsGet, POST as cmsPost } from '@/app/api/cms/route';
import { GET as servicesGet } from '@/app/api/services/route';
import { GET as backupsGet } from '@/app/api/backups/route';
import { POST as eduPost } from '@/app/api/site/edu/route';
import type { Actor } from '@/lib/types';
import { joinCourseRow } from './joined';

/* 🤝 «Administrator yordamchisi» (mustaqil rejim, PostgreSQL): oddiy hisob bitta sahifada xodimga aylanadi, kundalik
   ishlarni qiladi, orqaga qaytmaydigan amallar esa unga har bir so'rovda yopiq. BAZA TOZALANADI — faqat sinov bazasi. */

vi.mock('next/server', async (load) => ({
  ...(await load<typeof import('next/server')>()),
  after: () => {},
}));

const APP_URL = process.env.UNISTAY_TEST_DATABASE_URL;
const OWNER_URL = process.env.UNISTAY_TEST_MIGRATE_URL;
const ENV = [
  'UNISTAY_BACKEND',
  'DATABASE_URL',
  'PLATFORM_ACCESS_SECRET',
  'STUDYQUEST_DEMO',
  'UNISTAY_MODULES',
];
const saved: Record<string, string | undefined> = {};
const PASSWORD = 'sinov-parol-' + crypto.randomBytes(4).toString('hex');
const BASE = 'https://example.test';
type Handler = (r: NextRequest) => Promise<Response>;

async function call(h: Handler, token: string, url: string, body?: unknown) {
  const form = body instanceof FormData;
  const r = await h(
    new NextRequest(BASE + url, {
      method: body ? 'POST' : 'GET',
      headers: {
        cookie: SESSION_COOKIE + '=' + token,
        ...(body && !form ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: form ? (body as FormData) : JSON.stringify(body) } : {}),
    }),
  );
  const text = await r.text();
  return { status: r.status, text, json: JSON.parse(text || 'null') };
}
async function account(name: string, role: string) {
  const id = 'u_' + crypto.randomBytes(9).toString('base64url');
  const loginName = 'sinov.' + name.toLowerCase().replace(/[^a-z]+/g, '.');
  await query(
    `insert into users (id, login, display_name, role, learner_type, password_hash, data)
     values ($1, $2, $3, $4, 'independent', $5, $6)`,
    [
      id,
      loginName,
      name,
      role,
      await hashPassword(PASSWORD),
      JSON.stringify({ id, name, role, classId: '', createdAt: 1 }),
    ],
  );
  return { id, login: loginName };
}
const enter = async (loginName: string) =>
  (await login(loginName, PASSWORD, '198.51.100.7')).token as string;
const actorOf = (token: string) =>
  sessionActor(new NextRequest(BASE, { headers: { cookie: SESSION_COOKIE + '=' + token } }));
async function secondStep(token: string, id: string) {
  await enableMfa(id, totp(base32Decode((await beginSetup(id, 'Sinov')).secret)));
  await markSessionMfa((await actorOf(token)).sessionId);
}

describe.skipIf(!APP_URL || !OWNER_URL)('administrator yordamchisi (PostgreSQL)', () => {
  let admin: string, ali: string, aliId: string, helper: string, helperId: string;
  const post = (token: string, action: string, input: unknown) =>
    call(platformPost, token, '/api/platform', { action, input });
  const announce = (token: string, input: unknown) => {
    const f = new FormData();
    f.set('input', JSON.stringify(input));
    return call(announcePost, token, '/api/announcements', f);
  };
  const exam = (token: string, input: unknown) =>
    call(examPost, token, '/api/exam', { scope: 'admin', input });

  beforeAll(async () => {
    for (const k of ENV) saved[k] = process.env[k];
    process.env.UNISTAY_BACKEND = 'postgres';
    process.env.DATABASE_URL = APP_URL;
    process.env.PLATFORM_ACCESS_SECRET = 'sinov-kaliti-' + crypto.randomBytes(16).toString('hex');
    delete process.env.STUDYQUEST_DEMO;
    process.env.UNISTAY_MODULES =
      '+admin,+admin-tasks,+staff-duties,+announcements,+system-status,+news,+support,+services,+library,+lesson-questions,+content,+cms,+exam,+backups';
    (globalThis as { studyquestRepository?: unknown }).studyquestRepository = undefined;
    await closePool();
    const c = new pg.Client({ connectionString: OWNER_URL });
    await c.connect();
    try {
      const t = await c.query(`select tablename from pg_tables where schemaname = 'public'`);
      for (const r of t.rows) await c.query(`drop table if exists "${r.tablename}" cascade`);
      await migrate(c);
    } finally {
      await c.end();
    }
    resetLoginLimits();
    const boss = await account('Bosh Administrator', 'admin');
    admin = await enter(boss.login);
    await secondStep(admin, boss.id);
    const a = await account('Ali Valiyev', 'student');
    aliId = a.id;
    await joinCourseRow(aliId);
    ali = await enter(a.login);
    helperId = (await account('Sardor O‘ktamov', 'student')).id;
    await account('Sardor Boshqa', 'student');
    helper = await enter('sinov.sardor.o.ktamov');
  });
  afterAll(async () => {
    (globalThis as { studyquestRepository?: unknown }).studyquestRepository = undefined;
    await closePool();
    for (const k of ENV)
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
  });

  it('bosh administrator oddiy hisobni topib yordamchi qiladi; ikki bosqichli kirishgacha hammasi yopiq', async () => {
    const find = (token: string, q: string) =>
      call(staffGet, token, '/api/admin/staff?q=' + encodeURIComponent(q));
    // apostrof qanday yozilsa ham topiladi, bir xil ismlar login bilan ajraladi
    const r = await find(admin, "sardor o'ktamov");
    expect(r.json.found.map((x: { name: string }) => x.name)).toEqual(['Sardor O‘ktamov']);
    expect(r.json.found[0].note).toContain('sinov.sardor.o.ktamov');
    expect((await find(admin, 'sardor')).json.found).toHaveLength(2);
    expect((await find(ali, 'sardor')).status).toBe(403);

    const give = (token: string, duties: string[]) =>
      call(staffPost, token, '/api/admin/staff', { op: 'duties', uid: helperId, duties, v: 0 });
    expect((await give(ali, ['assistant'])).status).toBe(403);
    expect((await give(helper, ['assistant'])).status).toBe(403);
    const made = await give(admin, ['assistant']);
    expect(made.status).toBe(200);
    expect(made.json.people.find((p: { id: string }) => p.id === helperId)).toMatchObject({
      role: 'moderator',
      duties: ['assistant'],
      release: true,
    });
    // rol o'zgardi, lekin kod ilovasi ulanmagan: hech bir xodim bo'limi ochilmaydi
    for (const [h, url] of [
      [announceGet, '/api/announcements?view=admin'],
      [supportGet, '/api/support?view=inbox'],
      [examGet, '/api/exam?admin=1'],
      [accountsGet, '/api/accounts?view=groupRequests'],
      [tasksGet, '/api/admin/tasks'],
      [cmsGet, '/api/cms'],
    ] as [Handler, string][])
      expect([url, (await call(h, helper, url)).status]).toEqual([url, 403]);
    await secondStep(helper, helperId);
    const me = await actorOf(helper);
    expect(me).toMatchObject({ role: 'moderator' });
  });

  it('kundalik ishlar ochiq: e’lon, eslatma, test, video, reklama, o‘yin katalogi, savollar, qoralama', async () => {
    const add = await announce(helper, {
      op: 'add',
      h: 'Yangi hafta boshlandi',
      t: 'Uchinchi mavzu ochildi.',
      aud: { kind: 'all' },
      publish: true,
    });
    expect([add.status, add.text.slice(0, 200)]).toEqual([200, expect.any(String)]);
    expect(add.json).toMatchObject({ helper: true, pushDefault: false });
    expect((await call(announceGet, admin, '/api/announcements?view=admin')).json).toMatchObject({
      helper: false,
      items: [{ h: 'Yangi hafta boshlandi', state: 'live' }],
    });
    const reminder = await post(helper, 'reminders', { op: 'add', t: 'Ertaga savol-javob' });
    expect(reminder.status).toBe(200);
    expect((await call(platformGet, helper, '/api/platform?view=reminderTargets')).status).toBe(
      200,
    );
    expect((await call(platformGet, helper, '/api/platform?view=topicQuizzes')).status).toBe(200);
    expect((await call(platformGet, helper, '/api/platform?view=videos')).status).toBe(200);
    const promo = await post(helper, 'promo', { op: 'add', kind: 'course', h: 'Yangi kurs' });
    expect(promo.status).toBe(200);
    const edu = await call(eduPost, helper, '/api/site/edu', {
      op: 'item',
      t: 'Hisob o‘yini',
      url: 'https://example.com/oyin',
      cat: 'sites',
    });
    expect([edu.status, edu.text.slice(0, 160)]).toEqual([200, expect.any(String)]);
    const bank = (await call(examGet, helper, '/api/exam?admin=1')).json;
    expect(bank).toMatchObject({ helper: true, buyers: [], certList: [] });
    const q = await exam(helper, {
      op: 'import',
      topic: bank.topics[0].id,
      text: '1. Sinov savoli nima?\n*A) Birinchi\nB) Ikkinchi\nC) Uchinchi',
      replace: false,
      exam: false,
    });
    expect([q.status, q.json?.added ?? q.text]).toEqual([200, 1]);
    const cms = await call(cmsGet, helper, '/api/cms');
    expect(cms.status).toBe(200);
    const draft = await call(cmsPost, helper, '/api/cms', {
      op: 'draft',
      items: [
        {
          kind: 'text',
          key: 'home.announcements.title',
          lang: 'uz',
          design: '*',
          value: 'Yangi e’lonlar',
          expect: 0,
        },
      ],
    });
    expect([draft.status, draft.text.slice(0, 160)]).toEqual([200, expect.any(String)]);
  });

  it('foydalanuvchi xabari va guruh so‘rovi yordamchiga keladi, u javob beradi va tasdiqlaydi', async () => {
    const say = (token: string, action: string, input: unknown) =>
      call(supportPost, token, '/api/support', { action, input });
    expect((await say(ali, 'send', { text: 'Salom, yordam kerak' })).status).toBe(200);
    const reply = await say(helper, 'reply', { uid: aliId, text: 'Ertaga yordam beramiz' });
    expect([reply.status, reply.text.slice(0, 160)]).toEqual([200, expect.any(String)]);
    expect((await say(ali, 'send', { text: 'Rahmat, kutaman' })).status).toBe(200);
    expect((await call(supportGet, helper, '/api/support?view=inbox')).text).toContain(
      'Rahmat, kutaman',
    );
    await setCourseGroup((await actorOf(admin)) as Actor, 'UMUMIY-1', true);
    const asked = await call(groupPost, ali, '/api/course-group', {
      course: MAIN_COURSE_ID,
      group: 'UMUMIY-1',
    });
    expect([asked.status, asked.text.slice(0, 160)]).toEqual([200, expect.any(String)]);
    const tasks = await call(tasksGet, helper, '/api/admin/tasks');
    const kinds = tasks.json.tasks.map((t: { section: string }) => t.section);
    expect(kinds).toEqual(expect.arrayContaining(['groups', 'messages']));
    expect(kinds).not.toContain('payments');
    const list = (await call(accountsGet, helper, '/api/accounts?view=groupRequests')).json
      .requests;
    expect(list).toMatchObject([{ id: aliId, group: 'UMUMIY-1' }]);
    const decide = {
      action: 'groupRequest',
      userId: aliId,
      group: 'UMUMIY-1',
      approve: true,
    };
    expect((await call(accountsPost, ali, '/api/accounts', decide)).status).toBe(403);
    expect((await call(accountsPost, helper, '/api/accounts', decide)).status).toBe(200);
    const [u] = await query<{ group_id: string }>('select group_id from users where id = $1', [
      aliId,
    ]);
    expect(u.group_id).toBe('UMUMIY-1');
  });

  it('orqaga qaytmaydigan amallar yopiq: narx, kurs ochish, rol, hisob, o‘chirish, bildirishnoma, nashr, zaxira', async () => {
    const items = (await call(announceGet, admin, '/api/announcements?view=admin')).json.items;
    const denied: [string, Promise<{ status: number }>][] = [
      ['e’lonni o‘chirish', announce(helper, { op: 'remove', id: items[0].id, v: items[0].v })],
      [
        'bildirishnoma',
        announce(helper, {
          op: 'add',
          h: 'Sinov',
          t: 'Sinov matni',
          aud: { kind: 'all' },
          publish: true,
          push: true,
        }),
      ],
      [
        'savollarni tozalash',
        exam(helper, {
          op: 'clear',
          topic: (await call(examGet, admin, '/api/exam?admin=1')).json.topics[0].id,
        }),
      ],
      ['o‘yinni o‘chirish', call(eduPost, helper, '/api/site/edu', { op: 'itemDel', id: 'i-1' })],
      [
        'kurs narxi',
        post(helper, 'courseAccessAdmin', {
          op: 'shop',
          course: MAIN_COURSE_ID,
          paid: true,
          price: 1,
        }),
      ],
      ['push', post(helper, 'pushAdmin', { op: 'send', title: 'Salom', body: 'Salom' })],
      ['sayt sozlamasi', post(helper, 'siteSettings', { maintenance: true })],
      ['ball sozlamasi', post(helper, 'settings', {})],
      ['tizim', call(systemGet, helper, '/api/admin/system')],
      ['zaxira', call(backupsGet, helper, '/api/backups')],
      ['xizmat buyurtmalari', call(servicesGet, helper, '/api/services?admin=1')],
      ['xodimlar', call(staffGet, helper, '/api/admin/staff')],
      [
        'vakolat berish',
        call(staffPost, helper, '/api/admin/staff', {
          op: 'duties',
          uid: helperId,
          duties: ['assistant', 'executor'],
          v: 1,
        }),
      ],
      ['foydalanuvchilar ro‘yxati', call(accountsGet, helper, '/api/accounts')],
      [
        'rol',
        call(accountsPost, helper, '/api/accounts', {
          action: 'role',
          userId: helperId,
          role: 'admin',
          reason: 'sinov uchun',
        }),
      ],
      [
        'bloklash',
        call(accountsPost, helper, '/api/accounts', {
          action: 'status',
          userId: aliId,
          status: 'blocked',
          reason: 'sinov uchun',
        }),
      ],
      [
        'dizayn nashri',
        call(cmsPost, helper, '/api/cms', {
          op: 'publish',
          ids: [{ id: 'sinov', v: 1, base: 0 }],
        }),
      ],
      ['sinov rejimi', call(cmsPost, helper, '/api/cms', { op: 'mode', mode: 'all' })],
    ];
    const got = await Promise.all(denied.map(async ([k, p]) => [k, (await p).status]));
    expect(got).toEqual(denied.map(([k]) => [k, 403]));
    const [me] = await query<{ role: string }>('select role from users where id = $1', [helperId]);
    expect(me.role).toBe('moderator');
  });

  it('ishlari jurnalda ko‘rinadi; xodimlikdan olinsa darhol yopiladi va oddiy hisob bo‘lib qoladi', async () => {
    const log = await query<{ action: string }>(
      'select action from audit_log where actor_id = $1',
      [helperId],
    );
    expect(log.map((x) => x.action)).toEqual(
      expect.arrayContaining(['news.announce:publish', 'exam.questions:add']),
    );
    const out = await call(staffPost, admin, '/api/admin/staff', { op: 'release', uid: helperId });
    expect(out.status).toBe(200);
    expect(out.json.people.some((p: { id: string }) => p.id === helperId)).toBe(false);
    expect((await call(announceGet, helper, '/api/announcements?view=admin')).status).toBe(403);
    const [me] = await query<{ role: string }>('select role from users where id = $1', [helperId]);
    expect(me.role).toBe('student');
    // qayta xodim qilinsa eski vakolat o'zi qaytmaydi
    const [row] = await query<{ n: string }>(
      `select count(*) as n from audit_log where action = 'roles.release'`,
    );
    expect(Number(row.n)).toBe(1);
  });
});
