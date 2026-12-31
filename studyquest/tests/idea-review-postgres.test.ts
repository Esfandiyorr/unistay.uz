import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { query } from '@/lib/server/unistay/db';
import { siteUpdate } from '@/lib/server/site-content';
import { setLearnConfig } from '@/lib/server/learn-config';
import { IDEA_SERVICE } from '@/lib/services';
import { GET as servicesGet } from '@/app/api/services/route';
import { GET as pointsGet, POST as pointsPost } from '@/app/api/lesson-points/route';
import { GET as platformGet, POST as platformPost } from '@/app/api/platform/route';
import { GET as askGet, POST as askPost } from '@/app/api/lesson-questions/route';
import {
  APP_URL,
  OWNER_URL,
  account,
  call,
  services,
  start,
  stop,
  type Person,
} from './commerce-app';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

/* [74] Ixtiyoriy pullik fikr-mulohaza: moduli yopiq yoki narxi yo'q bo'lsa hech qayerda yo'q; taklifni tanlagan va
   o'tkazib yuborgan odamning bali, bahosi, bepul yordami va keyingi darsi bir xil. */
const MODULES = '+services,+admin,+lesson-questions';
const seq = (n: number, k: string) =>
  Object.fromEntries(Array.from({ length: n }, (_, i) => [k + i, 1]));

describe.skipIf(!APP_URL || !OWNER_URL)(
  'biznes g‘oyasi bo‘yicha fikr-mulohaza (PostgreSQL)',
  () => {
    let admin: Person, teacher: Person, skip: Person, take: Person;
    beforeAll(async () => {
      await start(MODULES);
      admin = await account('Admin Sinov', 'admin');
      teacher = await account('Ustoz Sinov', 'teacher');
      skip = await account('Otkazgan Sinov', 'student', { group: 'G-1' });
      take = await account('Tanlagan Sinov', 'student', { group: 'G-1' });
      await query(`insert into group_staff (group_id, user_id) values ('G-1', $1)`, [teacher.id]);
      await siteUpdate({
        'serviceInfo/shown': true,
        'serviceInfo/open': true,
        'serviceInfo/trial': false,
      });
      await setLearnConfig({ id: admin.id, role: 'admin' } as never, { part: 'ask', mode: 'all' });
    });
    afterAll(stop);
    const catalog = async (p: Person | null) =>
      (await call(servicesGet, p, '/api/services')).json.catalog.map((k: any) => k.id);
    const order = (p: Person) =>
      services(p, 'me', {
        op: 'order',
        kind: IDEA_SERVICE,
        title: 'Sinov g‘oyasi',
        text: 'Talabalar uchun arzon nonushta yetkazish g‘oyasi.',
      });
    const price = (v: number) =>
      services(admin, 'admin', {
        op: 'service',
        id: IDEA_SERVICE,
        v,
        name: 'Biznes g‘oyasi bo‘yicha fikr',
        text: 'Sinov tavsifi, faqat sinov bazasida.',
        result: 'Yozma fikr',
        price: { mode: 'fixed', amount: 40_000 },
        days: '',
        exec: '',
        dirs: [],
      });

    it('moduli yopiq bo‘lsa narx saqlansa ham ko‘rinmaydi; ochiq bo‘lsa ham narxsiz sotilmaydi', async () => {
      expect(await catalog(take)).not.toContain(IDEA_SERVICE);
      expect(await catalog(null)).not.toContain(IDEA_SERVICE);
      expect((await order(take)).status).toBe(400);
      process.env.UNISTAY_MODULES = MODULES + ',+idea-review';
      expect(await catalog(take)).not.toContain(IDEA_SERVICE);
      expect((await order(take)).status).toBe(400);
      const set = await price(0);
      expect(set.status, set.text).toBe(200);
      expect(await catalog(take)).toContain(IDEA_SERVICE);
      process.env.UNISTAY_MODULES = MODULES;
      expect(await catalog(take)).not.toContain(IDEA_SERVICE);
      expect((await order(take)).status).toBe(400);
      process.env.UNISTAY_MODULES = MODULES + ',+idea-review';
    });

    it('tanlagan va o‘tkazib yuborgan odam: ball, baho, bepul yordam va keyingi dars bir xil', async () => {
      const mode = (topic: string) =>
        call(platformPost, teacher, '/api/platform', {
          action: 'topicMode',
          input: { topic, mode: 'open' },
        });
      expect((await mode('m9')).status).toBe(200);
      expect((await mode('m10')).status).toBe(200);
      const open = (p: Person, l: string) =>
        call(pointsGet, p, `/api/lesson-points?lesson=${l}&open=1`);
      const save = (p: Person, l: string, data: unknown) =>
        call(pointsPost, p, '/api/lesson-points', { lesson: l, data });
      const side = async (p: Person, paid: boolean) => {
        expect((await open(p, 'm9')).status).toBe(200);
        if (paid) {
          const r = await order(p);
          expect(r.status, r.text).toBe(200);
        }
        const points = await save(p, 'm9', { sl: seq(12, 'slide'), ac: seq(6, 'test'), qa: 1 });
        const ask = await call(askPost, p, '/api/lesson-questions', {
          op: 'ask',
          lesson: 'm9',
          slide: 2,
          text: 'Taqdimotni nechta slaydda tugatgan ma’qul?',
          rid: 'gate' + (paid ? 'take01' : 'skip01'),
        });
        const next = await open(p, 'm10');
        const state = (await call(platformGet, p, '/api/platform')).json;
        return {
          points: points.json,
          askStatus: ask.status,
          route: ask.json.item?.route,
          askState: ask.json.item?.status,
          nextStatus: next.status,
          nextAccess: next.json.access,
          total: state.user.academicPoints,
          history: Object.fromEntries(
            Object.entries(state.user.readingHistory).map(([k, v]: [string, any]) => [
              k,
              [v.seenSlides, v.correctAnswers, v.score, v.status],
            ]),
          ),
          closed: state.user.closed,
        };
      };
      const [a, b] = [await side(skip, false), await side(take, true)];
      expect(b).toEqual(a);
      expect(a.points.points).toBeGreaterThan(0);
      expect(a).toMatchObject({ askStatus: 200, route: 'group', nextStatus: 200 });
      // ustozga ikkala savol bir xil keladi: kim to'lagani ko'rinmaydi
      const inbox = await call(askGet, teacher, '/api/lesson-questions');
      expect(inbox.json.items).toHaveLength(2);
      expect(inbox.text).not.toContain(IDEA_SERVICE);
      // o'tkazib yuborgan odamda buyurtma yo'q
      expect((await call(servicesGet, skip, '/api/services')).json.orders).toEqual([]);
      expect((await call(servicesGet, take, '/api/services')).json.orders).toHaveLength(1);
    });
  },
);
