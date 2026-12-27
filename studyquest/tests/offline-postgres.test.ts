import crypto from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { anonymize } from '@/lib/server/unistay/accounts';
import { query } from '@/lib/server/unistay/db';
import { bankOf, qid } from '@/lib/server/mistakes';
import { siteUpdate } from '@/lib/server/site-content';
import { syncOps } from '@/lib/server/offline';
import { GET, POST } from '@/app/api/offline/route';
import { GET as pointsGet } from '@/app/api/lesson-points/route';
import type { Manifest, OfflineHome, OpResult } from '@/lib/offline';
import {
  APP_URL,
  OWNER_URL,
  account,
  call,
  freshRules,
  start,
  stop,
  type Person,
} from './commerce-app';

/* 📥 24: internetsiz dars — haqiqiy PostgreSQL va API, sun'iy hisoblar. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const run = APP_URL && OWNER_URL ? describe : describe.skip;
const API = '/api/offline';
const MAIN = 'tad-asoslari';
const get = (p: Person | null, q = '') => call(GET, p, API + q);
const post = (p: Person | null, body: unknown) => call(POST, p, API, body);
const pack = async (p: Person, lesson: string) => {
  const r = await get(p, '?lesson=' + lesson);
  expect(r.status, r.text).toBe(200);
  return r.json as Manifest;
};
const id = () => crypto.randomBytes(16).toString('hex').slice(0, 24);
const DEVICE = 'qurilma001';
let seq = 0;
const sync = async (p: Person, ops: object[], device = DEVICE) => {
  const r = await post(p, { op: 'sync', user: p.id, device, ops });
  expect(r.status, r.text).toBe(200);
  return r.json as { results: OpResult[]; places: OfflineHome['places'] };
};
const now = Date.now();
/** Mavzuning umumiy holati («Mavzular holati»). */
const mode = (lesson: string, m: 'lock' | 'read' | 'open', at = Date.now()) =>
  siteUpdate({ ['topicAccess/' + lesson]: { m, mt: at } });
/** Haqiqiy bankdan: birinchi `right` ta savolga to'g'ri, qolganiga noto'g'ri javob. */
async function answers(lesson: string, right: number) {
  const q = (await bankOf(lesson))!.q.filter((x) => Array.isArray(x.a));
  return Object.fromEntries(
    q.map((x, i) => [qid(lesson, x), i < right ? x.c! : (x.c! + 1) % x.a!.length]),
  );
}
const testOp = async (m: Manifest, right: number, over = {}) => ({
  kind: 'test',
  id: id(),
  seq: ++seq,
  lesson: m.id,
  ver: m.ver,
  qv: m.qv,
  attempt: 1,
  picks: await answers(m.id, right),
  ...over,
});
const points = async (p: Person, lesson: string) => {
  const [r] = await query<{ points: string; data: { qa?: number; tm?: unknown; ac?: object } }>(
    'select points, data from lesson_points where user_id = $1 and lesson_id = $2',
    [p.id, lesson],
  );
  return r ? { points: Number(r.points), ...r.data } : null;
};

run('24: internetsiz dars (PostgreSQL)', () => {
  let anvar: Person, malika: Person, begona: Person, admin: Person, ustoz: Person;
  beforeAll(async () => {
    await start('+offline,+lesson-resume,+my-cabinet,+smart-search,+teacher-courses');
    anvar = await account('Anvar Sinovov', 'student', { group: 'AB-101' });
    malika = await account('Malika Sinovova', 'student', { group: 'AB-101' });
    begona = await account('Begona Sinovov');
    admin = await account('Admin Sinovov', 'admin');
    ustoz = await account('Ustoz Sinovov', 'teacher');
    for (const m of ['m1', 'm2', 'm3', 'm6']) await mode(m, 'open');
  });
  afterAll(stop);

  it('ruxsat berilmaguncha hech kim saqlay olmaydi; ruxsatni faqat egasi yoki administrator beradi', async () => {
    expect((await get(null)).status).toBe(401);
    expect(((await get(anvar)).json as OfflineHome).lessons).toEqual([]);
    expect((await get(anvar, '?lesson=m1')).status).toBe(403);
    for (const p of [anvar, ustoz])
      expect((await post(p, { op: 'permit', course: MAIN, allow: true })).status).toBe(404);
    // pullik kurs: administrator ham ocholmaydi
    expect((await post(admin, { op: 'permit', course: 'restoran', allow: true })).status).toBe(409);
    const r = await post(admin, { op: 'permit', course: MAIN, allow: true });
    expect(r.status, r.text).toBe(200);
    expect((r.json as OfflineHome).manage!.find((c) => c.id === MAIN)!.allowed).toBe(true);
    const mine = (await get(anvar)).json as OfflineHome;
    expect(mine.lessons.map((l) => l.id)).toEqual(expect.arrayContaining(['m1', 'm2', 'm3']));
    expect(mine.manage).toBeUndefined();
    // kursga yozilmagan odam
    expect(((await get(begona)).json as OfflineHome).lessons).toEqual([]);
    expect((await get(begona, '?lesson=m1')).status).toBe(403);
  });

  it('nusxada to‘g‘ri javob, shaxsiy ma’lumot va imtihon yo‘q; bo‘laklar keshlanmaydi va xeshi to‘g‘ri', async () => {
    const m = await pack(anvar, 'm1');
    expect(m).toMatchObject({ id: 'm1', course: MAIN, topic: 1, n: 1, slides: 18, questions: 15 });
    expect(m.items.map((x) => x.part)).toEqual(expect.arrayContaining(['text', 'pics', 'quiz']));
    let all = '';
    for (const it of m.items) {
      const r = await get(anvar, `?lesson=m1&ver=${m.ver}&item=${it.id}`);
      expect(r.status).toBe(200);
      expect(r.body.length).toBe(it.bytes);
      expect(crypto.createHash('sha256').update(r.body).digest('hex')).toBe(it.hash);
      if (it.part !== 'pics') all += r.text;
    }
    const quiz = JSON.parse((await get(anvar, `?lesson=m1&ver=${m.ver}&item=q`)).text) as Record<
      string,
      unknown
    >[];
    expect(quiz).toHaveLength(15);
    for (const q of quiz) expect(Object.keys(q).sort()).toEqual(['a', 'id', 'q']);
    // izoh to'g'ri javobni aytadi — u ham chiqmaydi
    for (const q of (await bankOf('m1'))!.q.slice(0, 5)) expect(all).not.toContain(q.e);
    expect(all).not.toContain(anvar.name);
    expect(all).toContain('Tadbirkorlik');
    const raw = await GET(
      new (await import('next/server')).NextRequest('https://example.test/api/offline', {
        headers: { cookie: 'x=1' },
      }),
    );
    expect(raw.headers.get('cache-control')).toContain('no-store');
    expect((await get(anvar, '?lesson=e1')).status).toBe(403);
    expect((await get(anvar, `?lesson=m1&ver=${m.ver}&item=../x`)).status).toBe(404);
    expect((await get(begona, `?lesson=m1&ver=${m.ver}&item=t0`)).status).toBe(403);
  });

  it('bir xil javob uch marta (bir vaqtda ham) borsa — bitta natija; ball serverniki', async () => {
    const m = await pack(anvar, 'm1');
    const op = await testOp(m, 9);
    const all = await Promise.all([sync(anvar, [op]), sync(anvar, [op]), sync(anvar, [op])]);
    const [first] = all[0].results;
    expect(first).toMatchObject({ id: op.id, state: 'accepted', right: 9, total: 15 });
    expect(first.added).toBeCloseTo(30, 1); // 50 · 9/15
    for (const r of all) expect(r.results[0]).toEqual(first);
    // tasdiq yo'lda yo'qolgan: boshqa javob bilan qayta yuborilsa ham birinchi natija
    const later = await sync(anvar, [{ ...op, picks: await answers('m1', 15) }]);
    expect(later.results[0]).toEqual(first);
    expect(await points(anvar, 'm1')).toMatchObject({ points: 30, qa: 1 });
    expect(
      (await query('select id from offline_ops where user_id = $1 and id = $2', [anvar.id, op.id]))
        .length,
    ).toBe(1);
    // to'g'ri variantning o'zi javobda yo'q — faqat to'g'ri/noto'g'ri belgisi
    expect(Object.values(first.marks!)).toEqual(expect.arrayContaining([true, false]));
    // onlayn dars ham shu yozuvni ko'radi
    const st = (await call(pointsGet, anvar, '/api/lesson-points?lesson=m1')).json;
    expect(st.record.prog.m1.qa).toBe(1);
  });

  it('ikki urinish: uchinchisi saqlanadi, ball bermaydi; telefon yuborgan ball va vaqt qabul qilinmaydi', async () => {
    const m = await pack(anvar, 'm1');
    const second = await sync(anvar, [await testOp(m, 12, { attempt: 2 })]);
    expect(second.results[0]).toMatchObject({ state: 'accepted', points: 40 });
    const third = await sync(anvar, [await testOp(m, 15, { attempt: 1 })]);
    expect(third.results[0]).toMatchObject({ why: 'attempts', right: 15, added: 0, points: 40 });
    expect(await points(anvar, 'm1')).toMatchObject({ points: 40, qa: 2 });
    for (const extra of [{ points: 100 }, { tm: { telefon: 3600 } }, { at: 1 }, { right: 15 }]) {
      const r = await post(anvar, {
        op: 'sync',
        user: anvar.id,
        device: DEVICE,
        ops: [{ ...(await testOp(m, 1)), ...extra }],
      });
      expect(r.status).toBe(400);
    }
    expect((await points(anvar, 'm1'))!.tm).toBeUndefined();
  });

  it('hafta chegarasi: yakshanba 23:59 dan keyin kelgan mashq saqlanadi, ball yozilmaydi', async () => {
    const m = await pack(malika, 'm2');
    const op = await testOp(m, 15);
    const actor = { id: malika.id, uid: malika.id, role: 'student', name: 'x', classId: 'AB-101' };
    const body = { op: 'sync' as const, user: malika.id, device: DEVICE, ops: [op] as never };
    const after = await syncOps(actor as never, body, now + 8 * 86_400_000);
    expect(after.results[0]).toMatchObject({ state: 'accepted', why: 'late', right: 15, added: 0 });
    expect(await points(malika, 'm2')).toBeNull();
    // o'sha amal ertasiga «ochiq» paytda qayta yuborilsa ham ball bermaydi
    expect((await sync(malika, [op])).results[0]).toMatchObject({ why: 'late', added: 0 });
    // hafta ichida kelgani — beradi
    expect((await sync(malika, [await testOp(m, 15)])).results[0]).toMatchObject({ added: 50 });
  });

  it('eski versiya: savol o‘zgarsa javob saqlanadi, «Tekshirish kerak»; eski bo‘lak berilmaydi', async () => {
    const m = await pack(malika, 'm3');
    const q = structuredClone((await bankOf('m3'))!.q);
    q[0] = { ...q[0], q: 'Yangilangan sinov savoli?' };
    await siteUpdate({ 'quiz/m3': { q, v: 'yangi1', at: 1 } });
    const r = await sync(malika, [await testOp(m, 15)]);
    expect(r.results[0]).toMatchObject({ state: 'review', why: 'version' });
    expect(r.results[0].right).toBeUndefined();
    expect(await points(malika, 'm3')).toBeNull();
    expect((await get(malika, `?lesson=m3&ver=${m.ver}&item=q`)).status).toBe(409);
    const next = await pack(malika, 'm3');
    expect(next).toMatchObject({ n: 2 });
    expect(next.ver).not.toBe(m.ver);
    const home = (await get(malika, '?have=m3')).json as OfflineHome;
    expect(home.packs.m3).toEqual({ ok: true, ver: next.ver, n: 2 });
    const [kept] = await query<{ data: { picks: object } }>(
      `select data from offline_ops where user_id = $1 and state = 'review'`,
      [malika.id],
    );
    expect(Object.keys(kept.data.picks)).toHaveLength(15);
  });

  it('ko‘rilgan slaydlar qo‘shiladi, vaqt bali yo‘q; boshqa versiyadagisi sanalmaydi', async () => {
    const m = await pack(malika, 'm1');
    const op = (slides: number[], ver = m.ver) => ({
      kind: 'seen',
      id: id(),
      seq: ++seq,
      lesson: 'm1',
      ver,
      slides,
    });
    expect((await sync(malika, [op([0, 1, 2, 500])])).results[0]).toMatchObject({ added: 5 });
    expect((await sync(malika, [op([1, 2, 3])])).results[0].points).toBeCloseTo(6.7, 1);
    expect((await sync(malika, [op([9], 'a'.repeat(16))])).results[0].why).toBe('version');
    expect((await points(malika, 'm1'))!.tm).toBeUndefined();
  });

  it('ikki qurilma: eski joy yangisini bosmaydi, boshqa hisob navbati qabul qilinmaydi', async () => {
    await siteUpdate({ 'learnConfig/resume': { mode: 'all', groups: [] } });
    const m = await pack(malika, 'm1');
    const place = (slide: number, base: number) => ({
      kind: 'place',
      id: id(),
      seq: ++seq,
      lesson: 'm1',
      ver: m.ver,
      slide,
      base,
    });
    const one = await sync(malika, [place(4, 0)]);
    expect(one.places[MAIN]).toMatchObject({ lesson: 'm1', slide: 4 });
    // ikkinchi telefon avvalgi holatni biladi (base = 0): yangi joy qoladi
    const two = await sync(malika, [place(1, 0)], 'qurilma002');
    expect(two.results[0]).toMatchObject({ state: 'accepted', why: 'newer' });
    expect(two.places[MAIN].slide).toBe(4);
    // yangi holatni bilgan telefon oldinga suradi
    const three = await sync(malika, [place(7, two.places[MAIN].at)], 'qurilma002');
    expect(three.places[MAIN].slide).toBe(7);
    const r = await post(anvar, { op: 'sync', user: malika.id, device: DEVICE, ops: [] });
    expect(r.status).toBe(409);
    expect(r.json.code).toBe('OTHER_ACCOUNT');
  });

  it('dars yopilsa: nusxa bekor, javob saqlanadi, natija ochilmaydi, ball yo‘q', async () => {
    const m = await pack(malika, 'm6');
    expect(m.questions).toBe(14);
    await mode('m6', 'lock', Date.now() + 1);
    const home = (await get(malika, '?have=m6,m1')).json as OfflineHome;
    expect(home.packs.m6).toEqual({ ok: false, why: 'closed' });
    expect(home.packs.m1.ok).toBe(true);
    const r = await sync(malika, [await testOp(m, 14)]);
    expect(r.results[0]).toEqual({ id: expect.any(String), state: 'review', why: 'closed' });
    expect(await points(malika, 'm6')).toBeNull();
  });

  it('kurs pullik bo‘lsa yoki ruxsat olinsa — darhol onlayn qoladi', async () => {
    await siteUpdate({ ['courseShop/' + MAIN]: { price: '100 000', how: '', paid: true } });
    freshRules();
    expect(((await get(anvar)).json as OfflineHome).lessons).toEqual([]);
    await siteUpdate({ ['courseShop/' + MAIN]: null });
    freshRules();
    expect(((await get(anvar)).json as OfflineHome).lessons.length).toBeGreaterThan(0);
    await post(admin, { op: 'permit', course: MAIN, allow: false });
    expect((await get(anvar, '?lesson=m1')).status).toBe(403);
  });

  it('hisob o‘chirilsa yozuvlar ham o‘chadi; modul yopilsa — API yopiq', async () => {
    await anonymize(malika.id);
    expect(await query('select id from offline_ops where user_id = $1', [malika.id])).toEqual([]);
    const old = process.env.UNISTAY_MODULES;
    process.env.UNISTAY_MODULES = '+my-cabinet';
    try {
      for (const r of [
        await get(anvar),
        await get(anvar, '?lesson=m1'),
        await post(anvar, { op: 'sync', user: anvar.id, device: DEVICE, ops: [] }),
      ]) {
        expect(r.status).toBe(404);
        expect(r.json.code).toBe('MODULE_DISABLED');
      }
    } finally {
      process.env.UNISTAY_MODULES = old;
    }
  });
});
