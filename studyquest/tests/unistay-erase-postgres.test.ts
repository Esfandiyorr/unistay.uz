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
import { siteGet, siteUpdate } from '@/lib/server/site-content';
import { migrate } from '../scripts/unistay-migrate.mjs';
import { GET as supportGet, POST as supportPost } from '@/app/api/support/route';
import { GET as accountsGet, POST as accountsPost } from '@/app/api/accounts/route';
import { POST as askPost } from '@/app/api/lesson-questions/route';
import { GET as accountGet } from '@/app/api/account/route';
import { POST as learnPost } from '@/app/api/learn/route';
import { joinCourseRow } from './joined';

/* 🔒🗑 «Hisoblar»dagi «Yopish», «Ochish» va «O'chirish» (mustaqil rejim, PostgreSQL): faqat administrator; yopilgan hisob
   kira olmaydi, lekin ma'lumoti turadi; o'chirilganining ismi va logini bazaning hech bir jadvalida qolmaydi, boshqalarga
   tegilmaydi. BAZA TOZALANADI — faqat sinov bazasi. */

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

describe.skipIf(!APP_URL || !OWNER_URL)('hisobni yopish va o‘chirish (PostgreSQL)', () => {
  let admin: string, adminId: string, helper: string, helperId: string;
  const act = (token: string, body: unknown) => call(accountsPost, token, '/api/accounts', body);
  const status = (userId: string, s: 'active' | 'blocked') => ({
    action: 'status',
    userId,
    status: s,
    reason: 'Sinov uchun',
  });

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
    [admin, adminId] = [await enter(boss.login), boss.id];
    await secondStep(admin, boss.id);
    const h = await account('Yordamchi Moderator', 'moderator');
    [helper, helperId] = [await enter(h.login), h.id];
    await secondStep(helper, h.id);
  });
  afterAll(async () => {
    (globalThis as { studyquestRepository?: unknown }).studyquestRepository = undefined;
    await closePool();
    for (const k of ENV)
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
  });

  it('yopilgan hisob hamma joydan chiqadi va kira olmaydi; ochilsa hammasi joyida', async () => {
    const u = await account('Zubayda Yopilova', 'student');
    await joinCourseRow(u.id);
    const [phone, laptop] = [await enter(u.login), await enter(u.login)];
    // boshqa odam, yordamchi va o'zi yopa olmaydi
    for (const t of [phone, helper])
      expect((await act(t, status(u.id, 'blocked'))).status).toBe(403);
    expect((await act(admin, { ...status(u.id, 'blocked'), reason: 'yo' })).status).toBe(400);
    expect((await act(admin, status(adminId, 'blocked'))).status).toBe(400);
    expect((await call(accountGet, phone, '/api/account')).status).toBe(200);

    expect((await act(admin, status(u.id, 'blocked'))).status).toBe(200);
    for (const t of [phone, laptop])
      expect((await call(accountGet, t, '/api/account')).status).toBe(401);
    await expect(enter(u.login)).rejects.toMatchObject({ status: 403 });
    const list = (await call(accountsGet, admin, '/api/accounts')).json.students;
    expect(list.find((s: { id: string }) => s.id === u.id)).toMatchObject({
      status: 'blocked',
      name: 'Zubayda Yopilova',
    });

    expect((await act(admin, status(u.id, 'active'))).status).toBe(200);
    const again = await enter(u.login);
    expect((await call(accountGet, again, '/api/account')).status).toBe(200);
    const [m] = await query<{ n: string }>(
      'select count(*) as n from course_members where user_id = $1',
      [u.id],
    );
    expect(Number(m.n)).toBe(1);
  });

  it('o‘chirish: login mos kelmasa hech narsa bo‘lmaydi; o‘chgach ism va login hech bir jadvalda qolmaydi', async () => {
    const u = await account('Qobiljon Ochirilsinov', 'student');
    const other = await account('Qobiljon Qolsinov', 'student');
    await joinCourseRow(u.id);
    const token = await enter(u.login);
    await call(learnPost, admin, '/api/learn', { part: 'ask', mode: 'all' });
    await call(supportPost, token, '/api/support', {
      action: 'send',
      input: { text: 'Savolim bor' },
    });
    const asked = await call(askPost, token, '/api/lesson-questions', {
      op: 'ask',
      lesson: 'm1',
      slide: 2,
      text: 'Bu slaydni tushuntirib bering',
      rid: 'sinovochir01',
    });
    expect([asked.status, asked.text.slice(0, 120)]).toEqual([200, expect.any(String)]);
    // 🤖 robotchaga yozgan shikoyati ham o'zi bilan ketadi
    const told = await call(askPost, token, '/api/lesson-questions', {
      op: 'report',
      kind: 'complaint',
      text: 'Robotchaga yozilgan shikoyat',
      rid: 'sinovrobot01',
    });
    expect([told.status, told.text.slice(0, 120)]).toEqual([200, expect.any(String)]);
    await act(token, { action: 'deletion', requestId: 1, approve: true });
    await query('insert into deletion_requests (user_id) values ($1)', [u.id]);

    // eslatmalar: biri faqat unga, biri ikkalasiga; puli to'langan, tugamagan buyurtma
    const person = (id: string, name: string) => ({ id, name });
    const note = { t: 'Eslatma', at: Date.now() };
    await siteUpdate({
      'reminders/items/aaaaaaaaaaa1': { ...note, users: [person(u.id, 'Qobiljon Ochirilsinov')] },
      'reminders/items/aaaaaaaaaaa2': {
        ...note,
        users: [person(u.id, 'Qobiljon Ochirilsinov'), person(other.id, 'Qobiljon Qolsinov')],
      },
      [`serviceOrders/${u.id}/sinov1`]: {
        name: 'Qobiljon Ochirilsinov',
        status: 'work',
        bill: { received: 500000, returned: 0 },
      },
    });

    const erase = (t: string, userId: string, confirm: string) =>
      act(t, { action: 'erase', userId, confirm });
    for (const t of [token, helper]) expect((await erase(t, u.id, u.login)).status).toBe(403);
    expect((await erase(admin, u.id, other.login)).status).toBe(400);
    expect((await erase(admin, u.id, '')).status).toBe(400);
    expect((await erase(admin, 'u_yoq', u.login)).status).toBe(404);
    // xodim va o'zini bu yerdan o'chirib bo'lmaydi
    expect((await erase(admin, helperId, 'sinov.yordamchi.moderator')).status).toBe(409);
    expect((await erase(admin, adminId, 'sinov.bosh.administrator')).status).toBe(400);
    expect((await call(accountGet, token, '/api/account')).status).toBe(200);

    // puli to'langan ish tugamaguncha o'chmaydi: na ismi, na savoli yo'qoladi
    const paid = await erase(admin, u.id, u.login);
    expect([paid.status, paid.json.error]).toEqual([
      409,
      expect.stringContaining('buyurtmasi bor'),
    ]);
    expect(await siteGet('support/' + u.id)).toBeTruthy();
    await siteUpdate({ [`serviceOrders/${u.id}/sinov1/status`]: 'done' });
    expect((await erase(admin, u.id, ' ' + u.login.toUpperCase() + ' ')).status).toBe(200);
    expect(await siteGet('reminders/items')).toMatchObject({
      aaaaaaaaaaa2: { users: [{ id: other.id }] },
    });
    expect(await siteGet('reminders/items/aaaaaaaaaaa1')).toBeNull();
    expect((await call(accountGet, token, '/api/account')).status).toBe(401);
    await expect(enter(u.login)).rejects.toMatchObject({ status: 401 });
    const list = (await call(accountsGet, admin, '/api/accounts')).json.students;
    expect(list.map((s: { id: string }) => s.id)).not.toContain(u.id);
    expect(list.map((s: { id: string }) => s.id)).toContain(other.id);
    const [d] = await query<{ status: string }>(
      'select status from deletion_requests where user_id = $1',
      [u.id],
    );
    expect(d.status).toBe('done');
    // ikkinchi marta bosilsa — topilmadi
    expect((await erase(admin, u.id, u.login)).status).toBe(404);

    // butun baza bo'yicha: ism yoki login qolgan jadvallar
    const c = new pg.Client({ connectionString: OWNER_URL });
    await c.connect();
    const left: string[] = [];
    try {
      const t = await c.query(`select tablename from pg_tables where schemaname = 'public'`);
      for (const r of t.rows) {
        const { rows } = await c.query(
          `select left(x::text, 300) as x from "${r.tablename}" x where x::text ilike any($1) limit 3`,
          [['%Ochirilsinov%', '%' + u.login + '%', '%Robotchaga yozilgan%']],
        );
        for (const y of rows) left.push(r.tablename + ': ' + y.x);
      }
    } finally {
      await c.end();
    }
    expect(left).toEqual([]);
    // shu login bilan yangidan hisob ochsa bo'ladi
    const fresh = await account('Qobiljon Ochirilsinov', 'student');
    expect(fresh.login).toBe(u.login);
  });

  it('kim yopgani va o‘chirgani jurnalda turadi, ismi yozilmaydi', async () => {
    const log = await query<{ action: string }>(
      `select action from audit_log where actor_id = $1 and action like 'account%'`,
      [adminId],
    );
    expect(log.map((x) => x.action)).toEqual(
      expect.arrayContaining([
        'accounts.account:close',
        'accounts.account:open',
        'accounts.account:erase',
        'account.deleted',
      ]),
    );
  });
});
