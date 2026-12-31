import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GET as trialGet } from '@/app/api/trial-lesson/route';
import { GET as platformGet, POST as platformPost } from '@/app/api/platform/route';
import { POST as examPost } from '@/app/api/exam/route';
import { isLessonAccessCookie, validLessonAccess } from '@/lib/server/course-assets';
import { SAMPLES_MAX } from '@/lib/course-access';
import { NextRequest, type NextResponse } from 'next/server';
import { APP_URL, BASE, OWNER_URL, account, call, start, stop, type Person } from './commerce-app';

/* 🎁 Tayyor taqdimotli bepul namuna darslari, 🪪 kurs kartasi ma'lumoti va 🎯 imtihonning haqiqiy soni.
   Haqiqiy PostgreSQL va haqiqiy API, sun'iy hisoblar. */
const MAIN = 'tad-asoslari';
const state = async (p: Person | null) => (await call(platformGet, p, '/api/platform')).json;
const act = (p: Person | null, action: string, input: unknown) =>
  call(platformPost, p, '/api/platform', { action, input });
const trial = (p: Person | null, id: string) => call(trialGet, p, '/api/trial-lesson?id=' + id);
const shop = (over: object) => ({ op: 'shop', course: MAIN, price: '', how: '', ...over });

describe.skipIf(!APP_URL || !OWNER_URL)('bepul namuna darslari va kurs kartasi', () => {
  let admin: Person, odam: Person;
  beforeAll(async () => {
    await start('+admin,+admin-tasks,+finance,+trial-lessons,+exam');
    admin = await account('Admin', 'admin');
    odam = await account('Odam');
  }, 60_000);
  afterAll(stop);

  it('standart holatda hech bir dars ochiq emas; faqat administrator tanlaydi', async () => {
    const s = await state(null);
    expect(s.lessons.some((l: { trial?: boolean }) => l.trial)).toBe(false);
    expect((await trial(null, 'm1')).status).toBe(404);
    for (const p of [null, odam])
      expect((await act(p, 'courseAccessAdmin', shop({ samples: ['m1'] }))).status).toBeGreaterThan(
        400,
      );
    expect((await trial(null, 'm1')).status).toBe(404);
  });

  it('tanlangan dars mehmonga ochiladi va fayl ruxsati faqat shu darsniki', async () => {
    const saved = await act(admin, 'courseAccessAdmin', shop({ samples: ['m2', 'yoq-dars'] }));
    expect(saved.status).toBe(200);
    expect(saved.json.samples).toEqual(['m2']);
    expect(saved.json.ready.length).toBeGreaterThan(5);

    const s = await state(null);
    expect(
      s.lessons.filter((l: { trial?: boolean }) => l.trial).map((l: { id: string }) => l.id),
    ).toEqual(['m2']);
    const r = await trialGet(new NextRequest(BASE + '/api/trial-lesson?id=m2'));
    expect(r.status).toBe(200);
    expect(((await r.json()) as { legacyFile?: string }).legacyFile).toMatch(/\.html$/);
    const cookies = (r as NextResponse).cookies
      .getAll()
      .filter((c) => isLessonAccessCookie(c.name));
    expect(cookies).toHaveLength(1);
    expect(validLessonAccess('m2', cookies[0].value)).toBe(true);
    expect(validLessonAccess('m1', cookies[0].value)).toBe(false);

    // qolgan darslar va to'liq dars API'si yopiqligicha
    expect((await trial(null, 'm1')).status).toBe(404);
    expect((await act(null, 'getLesson', { lessonId: 'm2' })).status).toBe(401);
  });

  it('chegara: ' + SAMPLES_MAX + ' tadan ortiq namuna qabul qilinmaydi', async () => {
    const many = Array.from({ length: SAMPLES_MAX + 1 }, (_, i) => 'm' + (i + 1));
    expect((await act(admin, 'courseAccessAdmin', shop({ samples: many }))).status).toBe(400);
  });

  it('modul yopilsa — namuna ham yopiladi', async () => {
    const was = process.env.UNISTAY_MODULES;
    process.env.UNISTAY_MODULES = was + ',-trial-lessons';
    try {
      expect((await trial(null, 'm2')).status).toBe(404);
      expect((await state(null)).lessons.some((l: { trial?: boolean }) => l.trial)).toBe(false);
    } finally {
      process.env.UNISTAY_MODULES = was;
    }
    expect((await trial(null, 'm2')).status).toBe(200);
  });

  it('33: restoran kursining qisqa namunasi mehmonga ochiladi, qolgan darslari yopiq', async () => {
    const rest = (over: object) =>
      act(admin, 'courseAccessAdmin', { ...shop(over), course: 'restoran' });
    expect((await trial(null, 'namuna-shikoyat')).status).toBe(404);
    const saved = await rest({ samples: ['namuna-shikoyat'] });
    expect(saved.status, saved.text).toBe(200);
    expect(saved.json.ready.find((x: { short?: true }) => x.short)?.id).toBe('namuna-shikoyat');
    const r = await trialGet(new NextRequest(BASE + '/api/trial-lesson?id=namuna-shikoyat'));
    expect(r.status).toBe(200);
    expect(
      (r as NextResponse).cookies.getAll().filter((c) => isLessonAccessCookie(c.name)),
    ).toEqual([]);
    expect(await r.json()).toMatchObject({ short: true, courseId: 'restoran', slideCount: 4 });
    const course = (await state(null)).courses.find((c: { id: string }) => c.id === 'restoran');
    expect(course.short).toBe('namuna-shikoyat');
    expect((await trial(null, 'r1')).status).toBe(404);
    expect((await act(null, 'getLesson', { lessonId: 'r1' })).status).toBe(401);
    // boshqa kursga tegishli emas
    expect(
      (await act(admin, 'courseAccessAdmin', shop({ samples: ['m2', 'namuna-shikoyat'] }))).json
        .samples,
    ).toEqual(['m2']);
    expect((await rest({ samples: [] })).status).toBe(200);
    expect((await trial(null, 'namuna-shikoyat')).status).toBe(404);
  });

  it('27: kartada material tillari; administrator belgilagani ustun', async () => {
    const langs = async (id: string) =>
      (await state(null)).courses.find((c: { id: string }) => c.id === id).langs;
    expect((await langs('restoran')).text).toEqual(['uz']);
    expect((await langs(MAIN)).text).toEqual(['uz', 'en']);
    const save = (v: object) =>
      act(admin, 'courseAccessAdmin', { ...shop({ langs: v }), course: 'restoran' });
    expect((await save({ text: ['uz', 'ru'] })).status).toBe(200);
    expect((await langs('restoran')).text).toEqual(['uz', 'ru']);
    expect((await save({ text: ['de'] })).status).toBe(400);
    expect((await save({})).status).toBe(200);
    expect((await langs('restoran')).text).toEqual(['uz']);
  });

  it('karta ma’lumoti: bo‘sh maydon chiqmaydi, begona maydon rad etiladi, narx faqat pullikda', async () => {
    const info = { teacher: '', duration: '4 hafta', result: 'Biznes reja tuzasiz' };
    expect((await act(admin, 'courseAccessAdmin', shop({ info }))).status).toBe(200);
    const of = async () =>
      (await state(null)).courses.find((c: { id: string }) => c.id === MAIN) as {
        info?: object;
        price?: string;
        paid?: boolean;
      };
    expect((await of()).info).toEqual({ duration: '4 hafta', result: 'Biznes reja tuzasiz' });
    expect((await of()).price).toBeUndefined();
    expect((await act(admin, 'courseAccessAdmin', shop({ info: { script: 'x' } }))).status).toBe(
      400,
    );
    // namuna tanlovi boshqa sozlama saqlanganda yo'qolmaydi
    const paid = await act(admin, 'courseAccessAdmin', shop({ paid: true, price: '100 000' }));
    expect(paid.json.samples).toEqual(['m2']);
    expect(await of()).toMatchObject({ paid: true, price: '100 000' });
    // pullik kursda ham namuna ochiq, qolgani yopiq
    expect((await trial(odam, 'm2')).json.price).toBe('100 000');
    expect((await trial(odam, 'm3')).status).toBe(404);
    expect((await act(odam, 'getLesson', { lessonId: 'm3' })).status).toBeGreaterThanOrEqual(400);
  });

  it('imtihon soni bazadagi savollardan: yuklanguncha 0, yuklangach darhol yangi son', async () => {
    expect((await state(null)).exam).toMatchObject({ total: 0, ready: false });
    const text = Array.from(
      { length: 3 },
      (_, i) => `${i + 1}. Sinov savoli ${i + 1}?\nA) yo‘q\n*B) ha ${i + 1}\nC) bilmayman`,
    ).join('\n\n');
    const added = await call(examPost, admin, '/api/exam', {
      scope: 'admin',
      input: { op: 'import', topic: 'm1', text, replace: true },
    });
    expect(added.status, added.text).toBe(200);
    expect((await state(null)).exam).toMatchObject({ total: 3, topics: 1, ready: false });
  });
});
