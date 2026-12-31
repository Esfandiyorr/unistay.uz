import { extraCourses } from './seed';

/* 🎁 33: qisqa ochiq namunalar — kursning o'z darsi emas, uning mazmunini tanishtiradigan ~2 daqiqalik dars. Matni
   components/courses/short-lesson.tsx da (uch tilda, «Dizayn va kontent»dan tahrirlanadi). Saytda faqat administrator
   «Kurslar va narxlar → kurs → Bepul namuna darslari»da belgilasa chiqadi; darslar soni va raqamlariga ta'sir qilmaydi,
   kursning pullik fayllariga ruxsat bermaydi. */
export type ShortLesson = { id: string; courseId: string; title: string; minutes: number };
export const SHORT_LESSONS: ShortLesson[] = [
  {
    id: 'namuna-shikoyat',
    courseId: 'restoran',
    title: 'Mehmon shikoyatiga javob berish',
    minutes: 2,
  },
];
/** Sahifalar soni (components/courses/short-lesson.tsx). */
export const SHORT_PAGES = 4;
export const shortLesson = (id: string) => SHORT_LESSONS.find((x) => x.id === id);
export const shortLessonsOf = (course: string) =>
  SHORT_LESSONS.filter((x) => x.courseId === course && extraCourses.some((c) => c.id === course));
