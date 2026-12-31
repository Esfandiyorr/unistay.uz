import type { CourseJournal } from './draft';

/* 📄 [72]: rahbar uchun shaxssiz umumiy hisobot. Ism, login va har kimning alohida natijasi kirmaydi; guruhda
   5 kishidan kam odam yoki test topshirgan bo'lsa, raqam o'rniga null — kim ekanini taxmin qilib bo'lmasin. */
export const REPORT_MIN = 5;
export type GroupReport = {
  group: string;
  people: number;
  lessons: number;
  started: number;
  finished: number;
  tests: { title: string; taken: number; avg: number | null }[];
  /** birinchi va oxirgi testning ikkalasini ham topshirganlar bo'yicha */
  growth: { people: number; first: number; last: number } | null;
};
const mean = (list: number[]) => Math.round(list.reduce((n, x) => n + x, 0) / list.length);

export function groupReport(
  j: Pick<CourseJournal, 'lessons' | 'rows'>,
  group: string,
): GroupReport | null {
  const rows = j.rows.filter((r) => r.group === group);
  if (!group || rows.length < REPORT_MIN) return null;
  const quizzes = j.lessons.filter((l) => l.quiz);
  const tests = quizzes.map((l) => {
    const got = rows.flatMap((r) => (r.scores[l.id] === undefined ? [] : [r.scores[l.id]]));
    return {
      title: l.title,
      taken: got.length,
      avg: got.length >= REPORT_MIN ? mean(got) : null,
    };
  });
  const a = quizzes[0]?.id,
    b = quizzes.at(-1)?.id;
  const both =
    a && b && a !== b
      ? rows.filter((r) => r.scores[a] !== undefined && r.scores[b] !== undefined)
      : [];
  return {
    group,
    people: rows.length,
    lessons: j.lessons.length,
    started: rows.filter((r) => r.read > 0 || Object.keys(r.scores).length > 0).length,
    finished: rows.filter((r) => j.lessons.length > 0 && r.read >= j.lessons.length).length,
    tests,
    growth:
      both.length >= REPORT_MIN
        ? {
            people: both.length,
            first: mean(both.map((r) => r.scores[a!])),
            last: mean(both.map((r) => r.scores[b!])),
          }
        : null,
  };
}
