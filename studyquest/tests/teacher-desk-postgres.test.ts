import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { query } from '@/lib/server/unistay/db';
import { courseTemplate } from '@/components/courses/template';
import { groupReport } from '@/lib/courses/group-report';
import type { WorkDraft } from '@/lib/courses/draft';
import { GET as cabinetGet } from '@/app/api/cabinet/route';
import { GET as worksGet, POST as worksPost } from '@/app/api/teacher-courses/route';
import { GET as accountsGet, POST as accountsPost } from '@/app/api/accounts/route';
import { GET as applyGet } from '@/app/api/teacher-apply/route';
import { POST as groupPost } from '@/app/api/course-group/route';
import { POST as platformPost } from '@/app/api/platform/route';
import {
  APP_URL,
  OWNER_URL,
  account,
  buy,
  call,
  finance,
  requisites,
  setCourse,
  start,
  stop,
  sure,
  type Person,
} from './commerce-app';

vi.mock('@/components/provider', () => ({ useApp: () => ({ lang: 'uz' }) }));
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

/* [53] ustozning birinchi ekrani, [54] shartlar, [55] andozadan kurs, [72] restoran guruhi — haqiqiy API va
   PostgreSQL, sun'iy hisoblar. 12 kishilik guruh faqat jarayonni tekshiradi: bu haqiqiy pilot natijasi emas. */
const works = (p: Person, body: unknown) => call(worksPost, p, '/api/teacher-courses', body);
const worksView = (p: Person, q = '') => call(worksGet, p, '/api/teacher-courses' + q);
const act = (p: Person, action: string, input: unknown) =>
  call(platformPost, p, '/api/platform', { action, input });
const teacherView = (p: Person | null) => call(cabinetGet, p, '/api/cabinet?teacher=1');
const template = (title: string) => courseTemplate((uz) => uz, 'uz', title);
let n = 0;
/** O'qituvchi belgili joylarni to'ldirdi va to'g'ri javobni tanladi. */
const fill = (d: WorkDraft): WorkDraft => {
  const out: WorkDraft = JSON.parse(
    JSON.stringify(d).replace(/\[✍[^\]]*\]/g, () => 'sinov matni ' + ++n),
  );
  for (const l of out.lessons) for (const q of l.quiz?.questions || []) q.answer = q.options![0];
  return out;
};

describe.skipIf(!APP_URL || !OWNER_URL)(
  'ustoz ekrani, andoza va restoran guruhi (PostgreSQL)',
  () => {
    let admin: Person, ustoz: Person, begona: Person, buyer: Person;
    let course = '';
    beforeAll(async () => {
      await start(
        '+admin,+admin-tasks,+files,+finance,+teaching,+teacher-courses,+trial-lessons,+earnings,+my-cabinet,+accounts,+lesson-questions,+teacher-apply',
      );
      admin = await account('Admin Sinov', 'admin');
      ustoz = await account('Ustoz Sinov', 'teacher');
      begona = await account('Begona Ustoz', 'teacher');
      buyer = await account('Maxfiy Xaridor');
      for (const g of ['REST-1', 'BOSHQA'])
        await query(
          `insert into groups (id, title, data) values ($1, $1, jsonb_build_object('selectable', true))`,
          [g],
        );
      await query(
        `insert into group_staff (group_id, user_id) values ('REST-1', $1), ('BOSHQA', $2)`,
        [ustoz.id, begona.id],
      );
      expect((await requisites(admin)).status).toBe(200);
    });
    afterAll(stop);

    it('[53] faqat o‘qituvchiga; ikki bosqichli himoyasiz hech narsa ochilmaydi', async () => {
      expect((await teacherView(null)).status).toBe(401);
      expect((await teacherView(buyer)).status).toBe(403);
      expect((await teacherView(admin)).status).toBe(403);
      const weak = await account('Himoyasiz Ustoz', 'teacher', { mfa: false });
      expect((await teacherView(weak)).json).toEqual({ mfa: true });
    });

    it('[54] arizadan oldin faqat tasdiqlangan shart ko‘rinadi', async () => {
      const v = (await call(applyGet, buyer, '/api/teacher-apply')).json;
      expect(v.terms).toEqual({ hold: null, min: null });
    });

    it('[55] andoza qoralama bo‘lib yaratiladi; belgili joylar turganda ko‘rikka ketmaydi', async () => {
      expect(
        (await works(buyer, { op: 'create', title: 'Kurs', draft: template('Kurs') })).status,
      ).toBe(403);
      const made = await works(ustoz, {
        op: 'create',
        title: 'Restoran sinovi',
        draft: template('boshqa nom'),
      });
      expect(made.status, made.text).toBe(200);
      course = made.json.id;
      const v = (await worksView(ustoz, '?id=' + course)).json;
      expect(v).toMatchObject({ state: 'draft', draft: { title: 'Restoran sinovi' } });
      expect(v.live).toBeFalsy();
      expect(v.draft.lessons).toHaveLength(3);
      const early = await works(ustoz, { op: 'submit', id: course, rev: v.rev });
      expect(early.status).toBe(400);
      // bo'sh kurs avvalgidek
      const blank = await works(begona, { op: 'create', title: 'Bo‘sh kurs' });
      expect((await worksView(begona, '?id=' + blank.json.id)).json.draft.lessons).toEqual([]);
      // andozaga birovning faylini yashirib bo'lmaydi
      const sneaky = template('x kurs');
      sneaky.lessons[0].files = [{ id: 'f_begona1', name: 'a.pdf', size: 1 } as any];
      expect((await works(ustoz, { op: 'create', title: 'Fayl', draft: sneaky })).status).toBe(400);
    });

    it('[53] qoralama, ko‘rik javobi va guruh — faqat o‘ziniki', async () => {
      let v = (await teacherView(ustoz)).json;
      expect(v.groups).toEqual([{ id: 'REST-1', n: 0 }]);
      expect(v.works.drafts.map((w: any) => w.title)).toEqual(['Restoran sinovi']);
      expect(v.sales).toEqual({ sold: 0, share: 0, free: 0 });
      expect((await teacherView(begona)).text).not.toContain('Restoran sinovi');

      const now = (await worksView(ustoz, '?id=' + course)).json;
      const draft = fill(now.draft);
      // boshlang'ich va yakuniy baho: birinchi va oxirgi darsda bir xil test
      draft.lessons[0].quiz = JSON.parse(JSON.stringify(draft.lessons[2].quiz));
      const saved = await works(ustoz, { op: 'save', id: course, rev: now.rev, draft });
      expect(saved.status, saved.text).toBe(200);
      const sent = await works(ustoz, { op: 'submit', id: course, rev: saved.json.rev });
      expect(sent.status, sent.text).toBe(200);
      v = (await teacherView(ustoz)).json;
      expect(v.works).toMatchObject({ drafts: [], answers: [], review: [{ id: course }] });
      // administrator izoh bilan qaytaradi — javob birinchi ekranda
      let version = sent.json.versions[0].version;
      await works(admin, {
        op: 'decide',
        id: course,
        version,
        approve: false,
        note: 'Misol qo‘shing',
      });
      v = (await teacherView(ustoz)).json;
      expect(v.works.answers).toMatchObject([
        { id: course, state: 'returned', note: 'Misol qo‘shing' },
      ]);
      const back = (await worksView(ustoz, '?id=' + course)).json;
      const again = await works(ustoz, { op: 'submit', id: course, rev: back.rev });
      expect(again.status, again.text).toBe(200);
      version = again.json.versions[0].version;
      // o'zi tasdiqlay yoki nashr qila olmaydi
      expect((await works(ustoz, { op: 'publish', id: course, version })).status).toBe(403);
      expect(
        (await works(admin, { op: 'decide', id: course, version, approve: true, note: '' })).status,
      ).toBe(200);
      const live = await works(admin, { op: 'publish', id: course, version });
      expect(live.status, live.text).toBe(200);
      expect((await teacherView(ustoz)).json.works.live).toBe(1);
    });

    it('[72] 12 kishilik guruh: so‘rov, tasdiq, boshlang‘ich va yakuniy test, ismsiz hisobot', async () => {
      const staff: Person[] = [];
      for (let i = 0; i < 12; i++)
        staff.push(await account('Xodim ' + String.fromCharCode(65 + i)));
      await Promise.all(
        staff.map(async (p) => {
          const r = await call(groupPost, p, '/api/course-group', { course, group: 'REST-1' });
          expect(r.status, r.text).toBe(200);
        }),
      );
      expect((await teacherView(ustoz)).json).toMatchObject({ joins: 12 });
      expect((await teacherView(begona)).json).toMatchObject({ joins: 0 });
      expect(
        (await call(accountsGet, begona, '/api/accounts?view=groupRequests')).json.requests,
      ).toEqual([]);
      for (const p of staff) {
        const r = await call(accountsPost, ustoz, '/api/accounts', {
          action: 'groupRequest',
          userId: p.id,
          group: 'REST-1',
          approve: true,
        });
        expect(r.status, r.text).toBe(200);
      }
      const lessons = (await worksView(ustoz, '?journal=' + course)).json.lessons;
      const quizOf = async (p: Person, lessonId: string, right: number) => {
        const t = await act(p, 'beginQuiz', { quizId: lessonId + '-q' });
        expect(t.status, t.text).toBe(200);
        const attempt = t.json.attempt || t.json;
        const qs: any[] = t.json.questions || attempt.questions;
        const key = (await worksView(admin, '?id=' + course)).json.draft.lessons[2].quiz.questions;
        const answers = Object.fromEntries(
          qs.map((q, i) => {
            const real = key.find((x: any) => x.prompt === q.prompt);
            return [
              q.id,
              i < right ? real.answer : real.options.find((o: string) => o !== real.answer),
            ];
          }),
        );
        const r = await act(p, 'submitQuiz', { attemptId: attempt.id, answers });
        expect(r.status, r.text).toBe(200);
      };
      // boshlang'ich: 1 ta to'g'ri (50%), yakuniy: 2 ta (100%); ikki kishi yakuniygacha bormadi
      for (const [i, p] of staff.entries()) {
        expect((await act(p, 'enroll', { courseId: course })).status).toBe(200);
        await quizOf(p, lessons[0].id, 1);
        if (i < 10) await quizOf(p, lessons[2].id, 2);
      }
      const journal = (await worksView(ustoz, '?journal=' + course)).json;
      expect(journal.rows).toHaveLength(12);
      expect((await worksView(begona, '?journal=' + course)).json.rows).toEqual([]);
      const report = groupReport(journal, 'REST-1')!;
      expect(report).toMatchObject({
        people: 12,
        started: 12,
        tests: [
          { taken: 12, avg: 50 },
          { taken: 10, avg: 100 },
        ],
        growth: { people: 10, first: 50, last: 100 },
      });
      expect(JSON.stringify(report)).not.toMatch(/Xodim|u_/);
      expect((await teacherView(ustoz)).json.groups).toEqual([{ id: 'REST-1', n: 12 }]);
    });

    it('[53] o‘z sotuvi sonlarda; xaridorning ismi va to‘lovi ko‘rinmaydi', async () => {
      const rule = await finance(admin, {
        op: 'share',
        scope: 'platform',
        kind: 'course',
        ref: '',
        percent: 50,
        by: 'shared',
        from: '',
        reason: 'Shartli sinov',
        ...sure(admin),
      });
      expect(rule.status, rule.text).toBe(200);
      await setCourse(course, '100 000 so‘m');
      await buy(buyer, admin, 'course', course);
      const r = await teacherView(ustoz);
      expect(r.json.sales).toEqual({ sold: 1, share: 5_000_000, free: 0 });
      expect(r.text).not.toMatch(/Maxfiy|Xaridor|8600/);
      const other = (await teacherView(begona)).json;
      expect(other.sales).toEqual({ sold: 0, share: 0, free: 0 });
    });
  },
);
