import 'server-only';
import type { Actor } from '../types';
import { personalResult, type PersonalResult, type ResultRun } from '../personal-result';
import catalog from '../catalog.generated.json';
import { finalRuns } from './exam';
import { practiceRuns } from './mistakes';
import { query } from './unistay/db';

/* 📈 35: shaxsiy natija manbalari — kurs testlari urinishlari, «Xatolarim daftari» mashqlari, yakuniy sinovlar va
   taqdimotdagi mavzu testlari. Faqat so'ragan odamning o'z yozuvlari. Bu yerda hech narsa yozilmaydi. */
export async function myResult(a: Actor): Promise<PersonalResult> {
  const [tests, lessons, practice, finals] = await Promise.all([
    query<{ quiz_id: string; at: Date; right: number | null; total: number }>(
      `select quiz_id, submitted_at as at, (data->>'correct')::int as right,
              coalesce(jsonb_array_length(data->'questionIds'), 0) as total
         from attempts where user_id = $1 and submitted_at is not null
        order by submitted_at desc limit 200`,
      [a.id],
    ),
    query<{ lesson_id: string; tries: string | null; right: string }>(
      `select lesson_id, data->>'qa' as tries,
              (select count(*) from jsonb_object_keys(coalesce(data->'ac', '{}'::jsonb)) k where k <> 'xwAll') as right
         from lesson_points where user_id = $1`,
      [a.id],
    ),
    practiceRuns(a),
    finalRuns(a),
  ]);
  const runs: ResultRun[] = [
    ...tests.flatMap((t) =>
      t.right === null
        ? []
        : [{ series: 'q:' + t.quiz_id, at: t.at.getTime(), right: t.right, total: t.total }],
    ),
    ...practice.map((r) => ({ ...r, series: 'xatolar' })),
    ...finals.map((r) => ({ ...r, series: 'yakuniy' })),
  ];
  const size = (id: string) =>
    Number((catalog.topics as { id: string; quiz?: number }[]).find((t) => t.id === id)?.quiz) ||
    15;
  return personalResult(
    runs,
    lessons
      .map((l) => ({ right: Number(l.right), total: size(l.lesson_id), tries: Number(l.tries) }))
      .filter((l) => l.right > 0 || l.tries > 0),
  );
}
