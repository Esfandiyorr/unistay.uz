'use client';
import { Copy } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { useL } from './parts';
import { groupReport, REPORT_MIN } from '@/lib/courses/group-report';
import type { CourseJournal } from '@/lib/courses/draft';

/* 📄 [72]: jurnaldan rahbarga beriladigan umumiy hisobot — ismsiz. Sayt uni hech kimga o'zi yubormaydi. */
export function GroupReportBox({ journal, group }: { journal: CourseJournal; group: string }) {
  const { toast } = useApp();
  const L = useL();
  const r = groupReport(journal, group);
  const few = L(
    '{n} kishidan kam, raqam ko‘rsatilmaydi',
    'fewer than {n} people, not shown',
    'меньше {n} человек, не показываем',
    'editor.report-few.text',
    { n: REPORT_MIN },
  );
  const lines = r
    ? [
        L(
          'O‘qiyotganlar: {n}. Boshlagan: {s}. Hamma darsni tugatgan: {f}.',
          'Learners: {n}. Started: {s}. Finished every lesson: {f}.',
          'Учащихся: {n}. Начали: {s}. Прошли все уроки: {f}.',
          'editor.report-people.text',
          { n: r.people, s: r.started, f: r.finished },
        ),
        ...r.tests.map((t) =>
          L(
            '«{t}» testi: o‘rtacha {a}, topshirgan {n} kishi.',
            'Quiz “{t}”: average {a}, taken by {n}.',
            'Тест «{t}»: в среднем {a}, сдали {n}.',
            'editor.report-test.text',
            { t: t.title, a: t.avg === null ? few : t.avg + '%', n: t.taken },
          ),
        ),
        ...(r.growth
          ? [
              L(
                'Birinchi va oxirgi testni topshirgan {n} kishida o‘rtacha natija: {a}% → {b}%.',
                'Average for the {n} people who took the first and last quiz: {a}% → {b}%.',
                'Среднее у {n} человек, сдавших первый и последний тест: {a}% → {b}%.',
                'editor.report-growth.text',
                { n: r.growth.people, a: r.growth.first, b: r.growth.last },
              ),
            ]
          : []),
      ]
    : [];
  return (
    <details className="cx-todo">
      <summary>
        {L(
          'Rahbar uchun umumiy hisobot (ismsiz)',
          'Summary for the manager (no names)',
          'Общий отчёт для руководителя (без имён)',
          'editor.group-report.title',
        )}
      </summary>
      {r ? (
        <>
          <ul>
            {lines.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              navigator.clipboard
                .writeText([journal.course.title + ' · ' + group, ...lines].join('\n'))
                .then(
                  () => toast(L('Nusxa olindi', 'Copied', 'Скопировано', 'editor.copied.message')),
                  () =>
                    toast(
                      L(
                        'Nusxa olinmadi. Matnni belgilab oling.',
                        'Could not copy. Select the text instead.',
                        'Не удалось скопировать. Выделите текст.',
                        'editor.not-copied.message',
                      ),
                    ),
                )
            }
          >
            <Copy size={16} aria-hidden="true" />
            {L('Nusxa olish', 'Copy', 'Копировать', 'editor.copy-report.button')}
          </Button>
        </>
      ) : (
        <p className="cx-hint">
          {group
            ? L(
                'Guruhda {n} kishidan kam. Kimning natijasi ekani bilinib qolmasligi uchun hisobot tuzilmaydi.',
                'Fewer than {n} people in the group. No summary, so that nobody can be recognised.',
                'В группе меньше {n} человек. Отчёт не строится, чтобы никого нельзя было узнать.',
                'editor.report-small.text',
                { n: REPORT_MIN },
              )
            : L(
                'Avval guruhni tanlang.',
                'Choose a group first.',
                'Сначала выберите группу.',
                'editor.report-pick.text',
              )}
        </p>
      )}
    </details>
  );
}
