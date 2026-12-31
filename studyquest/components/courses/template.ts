'use client';
import { useApp } from '../provider';
import { useL } from './parts';
import type { Lang } from '@/lib/types';
import { newId, type WorkDraft, type WorkLesson } from '@/lib/courses/draft';

/* 🧩 [55]: uch darsli andoza — ochiq namuna, amaliy mashq va yakuniy test. Matn interfeys tilida tuziladi va har so'zi
   «Dizayn va kontent»dan tahrirlanadi. To'ldiriladigan joylar «[✍ …]» bilan belgilanadi: ular turganida kurs ko'rikka
   ketmaydi (lib/courses/draft.ts draftProblems). Foiz, narx va muddat yozilmaydi. */
type T = ReturnType<typeof useL>;
export function useCourseTemplate() {
  const { lang } = useApp();
  const L = useL();
  return (title: string) => courseTemplate(L, lang, title);
}
export function courseTemplate(L: T, lang: Lang, title: string): WorkDraft {
  const page = (name: string, body: string) => ({ id: newId(), title: name, body });
  const lesson = (x: Omit<WorkLesson, 'id' | 'files'>): WorkLesson => ({
    id: newId(),
    files: [],
    ...x,
  });
  const why = L(
    '[✍ to‘g‘ri javob nega to‘g‘ri]',
    '[✍ why the correct answer is right]',
    '[✍ почему ответ верный]',
    'editor.template-why.text',
  );
  const right = L(
    '[✍ to‘g‘ri javob]',
    '[✍ correct answer]',
    '[✍ верный ответ]',
    'editor.template-right.text',
  );
  const wrong = L(
    '[✍ noto‘g‘ri javob]',
    '[✍ wrong answer]',
    '[✍ неверный ответ]',
    'editor.template-wrong.text',
  );
  const ask = (prompt: string) => ({
    id: newId(),
    type: 'choice' as const,
    prompt,
    options: [right, wrong],
    answer: right,
    explanation: why,
  });
  return {
    title,
    about: L(
      'Kurs kimlar uchun: [✍ kim uchun]. Kurs oxirida o‘quvchi [✍ nima qila oladi].',
      'Who the course is for: [✍ who]. By the end the learner can [✍ do what].',
      'Для кого курс: [✍ для кого]. В конце ученик сможет [✍ что сделать].',
      'editor.template-about.text',
    ),
    lang,
    level: 'start',
    lessons: [
      lesson({
        title: L(
          'Birinchi natija (ochiq namuna)',
          'First result (open sample)',
          'Первый результат (открытый урок)',
          'editor.template-first.title',
        ),
        about: L(
          'Xariddan oldin hamma ochib ko‘radigan qisqa dars.',
          'A short lesson anyone can open before buying.',
          'Короткий урок, который можно открыть до покупки.',
          'editor.template-first.text',
        ),
        minutes: 5,
        trial: true,
        pages: [
          page(
            L('Muammo', 'The problem', 'Проблема', 'editor.template-problem.title'),
            L(
              'Hayotdan bitta vaziyat: [✍ vaziyat]. Ko‘pchilik shu yerda qanday xato qiladi: [✍ xato].',
              'One real situation: [✍ situation]. The usual mistake here: [✍ mistake].',
              'Одна жизненная ситуация: [✍ ситуация]. Типичная ошибка: [✍ ошибка].',
              'editor.template-problem.text',
            ),
          ),
          page(
            L('Yechim', 'The solution', 'Решение', 'editor.template-solution.title'),
            L(
              '1. [✍ birinchi qadam]\n2. [✍ ikkinchi qadam]\n3. [✍ uchinchi qadam]',
              '1. [✍ first step]\n2. [✍ second step]\n3. [✍ third step]',
              '1. [✍ первый шаг]\n2. [✍ второй шаг]\n3. [✍ третий шаг]',
              'editor.template-solution.text',
            ),
          ),
        ],
      }),
      lesson({
        title: L(
          'Amaliy mashq',
          'Practice task',
          'Практическое задание',
          'editor.template-practice.title',
        ),
        about: L(
          'O‘quvchi o‘zi bajaradigan ish.',
          'Work the learner does alone.',
          'Работа, которую ученик делает сам.',
          'editor.template-practice.text',
        ),
        minutes: 15,
        pages: [
          page(
            L('Topshiriq', 'The task', 'Задание', 'editor.template-task.title'),
            L(
              'Nima qilinadi: [✍ topshiriq]. Tayyor ish qanday ko‘rinadi: [✍ natija].',
              'What to do: [✍ task]. What the finished work looks like: [✍ result].',
              'Что сделать: [✍ задание]. Как выглядит готовая работа: [✍ результат].',
              'editor.template-task.text',
            ),
          ),
          page(
            L(
              'Baholash mezoni',
              'How it is assessed',
              'Критерии оценки',
              'editor.template-criteria.title',
            ),
            L(
              '- To‘g‘riligi: [✍ nima tekshiriladi]\n- To‘liqligi: [✍ nima bo‘lishi shart]\n- Tushunarliligi: [✍ qanday yoziladi]',
              '- Correctness: [✍ what is checked]\n- Completeness: [✍ what must be there]\n- Clarity: [✍ how it is written]',
              '- Правильность: [✍ что проверяется]\n- Полнота: [✍ что обязательно]\n- Ясность: [✍ как написано]',
              'editor.template-criteria.text',
            ),
          ),
        ],
      }),
      lesson({
        title: L(
          'Xulosa va tekshiruv',
          'Summary and check',
          'Итог и проверка',
          'editor.template-check.title',
        ),
        about: L(
          'O‘rganilganini qisqa test bilan tekshirish.',
          'A short quiz on what was learned.',
          'Короткий тест по пройденному.',
          'editor.template-check.text',
        ),
        minutes: 10,
        pages: [
          page(
            L('Asosiy fikrlar', 'Main points', 'Главное', 'editor.template-main.title'),
            L(
              '- [✍ birinchi fikr]\n- [✍ ikkinchi fikr]\nKeyingi qadam: [✍ o‘quvchi endi nima qiladi]',
              '- [✍ first point]\n- [✍ second point]\nNext step: [✍ what the learner does now]',
              '- [✍ первая мысль]\n- [✍ вторая мысль]\nСледующий шаг: [✍ что делать дальше]',
              'editor.template-main.text',
            ),
          ),
        ],
        quiz: {
          passing: 60,
          attempts: 3,
          minutes: 10,
          questions: [
            ask(
              L(
                '[✍ birinchi savol]',
                '[✍ first question]',
                '[✍ первый вопрос]',
                'editor.template-question-1.text',
              ),
            ),
            ask(
              L(
                '[✍ ikkinchi savol]',
                '[✍ second question]',
                '[✍ второй вопрос]',
                'editor.template-question-2.text',
              ),
            ),
          ],
        },
      }),
    ],
  };
}
