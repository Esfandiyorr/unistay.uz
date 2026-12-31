'use client';
import {
  ArrowRight,
  Award,
  BookOpen,
  Clock,
  CreditCard,
  Gift,
  Languages,
  MonitorPlay,
  Target,
  UserRound,
} from 'lucide-react';
import catalog from '@/lib/catalog.generated.json';
import { useEnter } from '../entry';
import { useApp } from '../provider';
import { ProgressBar, navigate } from '../nav';
import { Button } from '../ui/button';
import { CourseChip, sortedLessons } from '../course-bits';
import { usePriceShown } from '../course-gate';
import { CourseCover, CourseFacts, useL } from './parts';
import { MAIN_COURSE_ID, courseShut } from '@/lib/course-access';
import { money, toTiyin } from '@/lib/commerce/money';
import { priceAmount } from '@/lib/services';
import { MATERIALS, langTags } from '@/lib/material-langs';
import { courseTotals, num } from '@/lib/points';
import type { Course, Data, Lang } from '@/lib/types';

/* 🪪 Kurs kartasi va sahifasining savdo qismi: odam sotib olishdan oldin bilishi kerak bo'lgan hamma narsa. Har qator
   faqat haqiqiy ma'lumot bo'lsa chiqadi (administrator yozgan yoki darslardan hisoblangan) — bo'sh va'da yo'q. */

/** «450 000» → «450 000 so‘m»; raqam bo'lmagan narx matni o'zgarmaydi. */
export const priceText = (price: string, lang: Lang | string) => {
  const sum = priceAmount(price);
  return sum ? money(toTiyin(sum), lang as Lang) : price;
};

type Standing = 'open' | 'join' | 'buy' | 'checking' | 'owing';
/** Kurs shu odam uchun hozir qaysi holatda (kirishni baribir server tekshiradi). */
export function courseStanding(d: Data, c: Course): Standing {
  const shut = c.id === MAIN_COURSE_ID && !c.paid ? '' : courseShut(d, c);
  if (shut !== 'paid') return shut === 'join' ? 'join' : 'open';
  const row = d.pay?.list.find((r) => r.kind === 'course' && r.product === c.id);
  if (row?.state !== 'open') return 'buy';
  return row.claim === 'checking' ? 'checking' : 'owing';
}
/** Kursdagi o'qilgan darslar soni. */
export const lessonsDone = (d: Data, c: Course) =>
  sortedLessons(d, c.id).filter((l) =>
    c.made
      ? d.progress?.some((p) => p.lessonId === l.id && p.completed)
      : d.user?.readingHistory?.[l.id]?.status === 'read' ||
        d.progress?.some((p) => p.lessonId === l.id && p.completed),
  ).length;

export function useCourseFacts(course: Course) {
  const { data } = useApp();
  const L = useL();
  const d = data!,
    lessons = sortedLessons(d, course.id).filter((l) => !l.draft),
    info = course.info || {},
    main = course.id === MAIN_COURSE_ID,
    minutes = lessons.reduce((n, l) => n + (l.minutes || 0), 0);
  const exam = d.exam;
  const materialName = {
    text: L('Matn', 'Text', 'Текст', 'courses.material-text.label'),
    video: L('Video', 'Video', 'Видео', 'courses.material-video.label'),
    test: L('Test', 'Quiz', 'Тест', 'courses.material-test.label'),
  };
  return {
    lessons,
    // qisqa namuna (33) bo'lsa — avval o'sha: tezroq va kurs mazmunini ko'rsatadi
    trial: course.short ? { id: course.short } : lessons.find((l) => l.trial),
    teacher:
      info.teacher ||
      (main ? String((catalog as { teacherName?: string }).teacherName || '') : course.author) ||
      '',
    length: [
      L('{n} ta dars', '{n} lessons', 'Уроков: {n}', 'courses.lessons-count.text', {
        n: lessons.length,
      }),
      info.duration ||
        (minutes ? L('{n} daqiqa', '{n} min', '{n} мин', 'courses.min.text', { n: minutes }) : ''),
    ]
      .filter(Boolean)
      .join(' · '),
    format:
      info.format ||
      L(
        'Onlayn, o‘zingizga qulay vaqtda',
        'Online, at your own pace',
        'Онлайн, в удобное время',
        'courses.online-own-pace.text',
      ),
    result: info.result || '',
    langs: MATERIALS.flatMap((k) => {
      const list = course.langs?.[k];
      return list
        ? [
            materialName[k] +
              ': ' +
              (langTags(list) ||
                L(
                  'tili ko‘rsatilmagan',
                  'language not stated',
                  'язык не указан',
                  'courses.language-not-stated.text',
                )),
          ]
        : [];
    }).join(' · '),
    // sertifikat faqat amalda beriladigan bo'lsa va'da qilinadi
    certificate:
      info.certificate ||
      (main && exam
        ? exam.ready
          ? L(
              'Bor: yakuniy testda {pass}% va undan ko‘p to‘plaganga',
              'Yes: for {pass}% or more in the final test',
              'Есть: за {pass}% и больше в итоговом тесте',
              'courses.certificate-for-pass.text',
              { pass: exam.pass },
            )
          : L(
              'Yakuniy test savollari tayyorlanmoqda — hozircha berilmaydi',
              'Final test questions are being prepared — not issued yet',
              'Вопросы итогового теста готовятся — пока не выдаётся',
              'courses.certificate-not-yet.text',
            )
        : ''),
  };
}

/** Qisqa ro'yxat: o'qituvchi, darslar, tarz, natija, sertifikat. */
export function CourseDetails({ course, brief }: { course: Course; brief?: boolean }) {
  const L = useL();
  const f = useCourseFacts(course);
  const rows = [
    // o'qituvchi kursida ism CourseFacts qatorida turibdi
    [
      UserRound,
      L('O‘qituvchi', 'Teacher', 'Преподаватель', 'courses.teacher.label'),
      course.made && !course.info?.teacher ? '' : f.teacher,
    ],
    [Clock, L('Darslar', 'Lessons', 'Уроки', 'courses.lessons.label'), f.length],
    [MonitorPlay, L('O‘qish tarzi', 'Format', 'Формат', 'courses.format.label'), f.format],
    // interfeys tili o'zgarsa ham shu qator o'zgarmaydi: bu materialning haqiqiy tili
    [Languages, L('Tillar', 'Languages', 'Языки', 'courses.languages.label'), f.langs],
    [Target, L('Natija', 'Outcome', 'Результат', 'courses.outcome.label'), f.result],
    [
      Award,
      L('Sertifikat', 'Certificate', 'Сертификат', 'courses.certificate.label'),
      f.certificate,
    ],
  ] as const;
  return (
    <ul className={'cc-facts' + (brief ? ' is-brief' : '')}>
      {rows.map(([Icon, name, value]) =>
        value ? (
          <li key={name}>
            <Icon size={16} aria-hidden="true" />
            <span>
              <small>{name}: </small>
              {value}
            </span>
          </li>
        ) : null,
      )}
    </ul>
  );
}

/** Narx: pullik kursda — so'm, bepulida — «Bepul». Sotib olinganda narx o'rniga «Sizga ochiq» (CourseChip). */
export function CoursePriceTag({ course }: { course: Course }) {
  const { data, lang } = useApp();
  const L = useL();
  const shown = usePriceShown();
  if (!course.paid)
    return data?.mode === 'standalone' ? (
      <b className="cc-price is-free">{L('Bepul', 'Free', 'Бесплатно', 'courses.free.text')}</b>
    ) : null;
  if (!shown || (data?.user && data.paid?.[course.id]?.ok)) return null;
  const price = course.price || data?.paid?.[course.id]?.price || '';
  return price ? <b className="cc-price">{priceText(price, lang)}</b> : null;
}

/** Holatga mos bitta asosiy tugma matni. */
export function useCourseAction(course: Course) {
  const { data } = useApp();
  const L = useL();
  const d = data!,
    state = courseStanding(d, course),
    done = d.user ? lessonsDone(d, course) : 0;
  if (state === 'buy')
    return { state, label: L('Sotib olish', 'Buy', 'Купить', 'courses.buy.button') };
  if (state === 'checking')
    return {
      state,
      label: L(
        'To‘lov tekshirilmoqda',
        'Payment is being checked',
        'Платёж проверяется',
        'courses.payment-checking.button',
      ),
    };
  if (state === 'owing')
    return {
      state,
      label: L(
        'To‘lovni davom ettirish',
        'Continue payment',
        'Продолжить оплату',
        'courses.continue-payment.button',
      ),
    };
  return {
    state,
    label:
      d.user && (done || d.progress?.some((p) => p.courseId === course.id))
        ? L('Davom ettirish', 'Continue', 'Продолжить', 'courses.continue-2.button')
        : L('Boshlash', 'Start', 'Начать', 'courses.start.button'),
  };
}

export function CourseCard({ course: c }: { course: Course }) {
  const { data } = useApp();
  const L = useL();
  const d = data!,
    u = d.user,
    topics = sortedLessons(d, c.id),
    scoped = courseTotals(d, c.id),
    academic = !!u?.readingHistory && u.learnerType !== 'independent' && !c.extra,
    done = u ? lessonsDone(d, c) : 0,
    f = useCourseFacts(c),
    action = useCourseAction(c),
    open = () => navigate('course/' + c.id);
  return (
    <article className="course-card" data-course={c.id}>
      <CourseCover course={c} />
      <div className="course-card-body">
        <span className="cc-top">
          <span className="course-level">
            {c.closed || c.paid ? <CourseChip course={c} /> : c.made ? '' : c.category}
          </span>
          <CoursePriceTag course={c} />
        </span>
        <h3>
          {/* butun karta bosiladi; ichidagi boshqa tugmalar o'z ishini qiladi */}
          <button type="button" className="cc-open" onClick={open}>
            {c.title}
          </button>
        </h3>
        {c.made && <CourseFacts course={c} />}
        <p className="course-desc">{c.description}</p>
        <CourseDetails course={c} brief />
        {u && (done > 0 || academic) && (
          <>
            <p className="cc-progress">
              <span>
                {academic
                  ? L('Ball', 'Points', 'Баллы', 'courses.points.label')
                  : L('O‘qilgan', 'Read', 'Прочитано', 'courses.read.label')}
              </span>
              <span>
                {academic ? `${num(scoped.points)} / ${scoped.max}` : `${done} / ${topics.length}`}
              </span>
            </p>
            <ProgressBar
              value={
                academic
                  ? (scoped.points / Math.max(1, scoped.max)) * 100
                  : (done / Math.max(1, topics.length)) * 100
              }
            />
          </>
        )}
        <span className="cc-actions">
          <Button size="sm" onClick={open}>
            {action.state === 'buy' || action.state === 'owing' ? (
              <CreditCard size={16} aria-hidden="true" />
            ) : (
              <BookOpen size={16} aria-hidden="true" />
            )}
            {action.label}
          </Button>
          {f.trial && (action.state === 'buy' || !u) && (
            <Button size="sm" variant="outline" onClick={() => navigate('sinov/' + f.trial!.id)}>
              <Gift size={16} aria-hidden="true" />
              {L('Bepul dars', 'Free lesson', 'Бесплатный урок', 'courses.free-lesson.button')}
            </Button>
          )}
        </span>
      </div>
    </article>
  );
}

/** Kurs sahifasining birinchi ekrani: narx va asosiy tugma. Sotib olish oynasi pastdagi to'lov kartasida — tugma
    o'sha yerga olib tushadi (bitta to'lov oynasi, takroriy tizim yo'q). */
export function CourseBuyLine({ course }: { course: Course }) {
  const L = useL();
  const { state, label } = useCourseAction(course);
  const f = useCourseFacts(course);
  const { data } = useApp();
  const enter = useEnter();
  const locked = state === 'buy' || state === 'owing' || state === 'checking';
  if (!locked && !(f.trial && !data?.user)) return null;
  return (
    <div className="cc-buy">
      <CoursePriceTag course={course} />
      {locked && (
        <Button
          onClick={() => {
            // mehmon: oraliq qadamsiz ro'yxatdan o'tish, keyin aynan shu kursga qaytadi
            if (!data?.user) return enter('signup', 'course/' + course.id);
            document
              .querySelector('.course-gate')
              ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }}
        >
          {label}
          <ArrowRight size={17} aria-hidden="true" />
        </Button>
      )}
      {f.trial && (
        <Button variant="outline" onClick={() => navigate('sinov/' + f.trial!.id)}>
          <Gift size={17} aria-hidden="true" />
          {L(
            'Bepul darsni ko‘rish',
            'Watch the free lesson',
            'Посмотреть бесплатный урок',
            'courses.watch-free-lesson.button',
          )}
        </Button>
      )}
    </div>
  );
}
