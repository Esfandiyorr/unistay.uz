import type { DeskWork, TeacherDesk } from '../teacher-desk';
import { moduleOff } from './admin/gate';
import { check } from './auth';
import type { Actor } from '../types';
import { askFeed } from './lesson-questions';
import { earningsOn, earningsView } from './commerce/earnings';
import { mfaReady, reachableLearners, staffGroups } from './unistay/access';
import { groupRequests } from './unistay/course-groups';
import { madeOn } from './unistay/course-made';
import { standalone } from './unistay/mode';
import { myWorks } from './unistay/teacher-courses';

/* 👩‍🏫 [53]: hamma son o'z manbasidan va o'z ruxsati bilan olinadi — yangi vakolat berilmaydi. Biri ishlamasa,
   qolganlari chiqadi. */
export async function teacherDesk(a: Actor): Promise<TeacherDesk> {
  check(standalone() && a.role === 'teacher', 403, 'Bu bo‘lim o‘qituvchi uchun.');
  if (!mfaReady(a)) return { mfa: true };
  const out: TeacherDesk = {};
  const add = async <K extends 'groups' | 'asks' | 'joins' | 'works' | 'sales'>(
    key: K,
    on: boolean,
    load: () => Promise<TeacherDesk[K]>,
  ) => {
    if (!on) return;
    try {
      const v = await load();
      if (v !== undefined) out[key] = v;
    } catch {
      console.error('Teacher desk source failed:', key);
      out[key] = null as TeacherDesk[K];
    }
  };
  await Promise.all([
    add('groups', !moduleOff('accounts'), async () => {
      const ids = await staffGroups(a.id);
      if (!ids.length) return [];
      const people = await reachableLearners(a, '');
      return ids.map((id) => ({ id, n: people.filter((p) => p.group_id === id).length }));
    }),
    add('asks', !moduleOff('lesson-questions'), async () => {
      const f = await askFeed(a);
      return f ? f.waiting || 0 : undefined;
    }),
    add('joins', !moduleOff('accounts'), async () => (await groupRequests(a)).length),
    add('works', madeOn(), async () => {
      const all = (await myWorks(a)).filter((w) => !w.archived);
      const pick = (f: (w: (typeof all)[number]) => boolean): DeskWork[] =>
        all.filter(f).map((w) => ({
          id: w.id,
          title: w.title,
          state: w.state,
          at: w.updatedAt,
          ...(w.note && w.state === 'returned' ? { note: w.note.slice(0, 200) } : {}),
        }));
      return {
        drafts: pick((w) => w.state === 'draft' && (!w.live || !!w.changed)),
        review: pick((w) => w.state === 'review'),
        answers: pick((w) => w.state === 'returned' || w.state === 'approved'),
        live: all.filter((w) => w.live).length,
      };
    }),
    add('sales', earningsOn(), async () => {
      const v = await earningsView(a);
      const c = v.courses || [];
      return {
        sold: c.reduce((n, x) => n + x.sales, 0),
        share: c.reduce((n, x) => n + x.share, 0),
        free: v.sums.free,
      };
    }),
  ]);
  return out;
}
