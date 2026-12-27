import 'server-only';
import type { Actor } from '../../types';
import { lessonAccessStates } from '../legacy-access';
import { closedFor } from '../student-limits';
import { topicAccessTree } from './lesson-points';

/** Mavzu shu odamga hozir ball uchun ochiqmi. 🎚 «Bo'limlar»da test va ball yopilgan bo'lsa — o'qish rejimi.
    Onlayn dars va internetsiz mashq uchun bitta qoida. */
export async function scoringFor(a: Actor, lesson: string) {
  const [access, closed] = await Promise.all([topicAccessTree(), closedFor(a)]);
  return (now: number) =>
    !closed.includes('tests') &&
    lessonAccessStates(access, { id: a.id, group: a.classId || '', independent: false }, now)[
      lesson
    ]?.state === 'score';
}
