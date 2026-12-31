'use client';
import { ChevronRight, LogIn, UserPlus } from 'lucide-react';
import { useApp } from './provider';
import { navigate } from './nav';
import { useEnter } from './entry';
import { Button } from './ui/button';
import { TopicArt, CourseArt } from './topic-art';
import { BrandMark } from './cms/brand';
import { HomeTop } from './cms/home';
import { SiteVisual } from './site-content';
import { visualPath } from '@/lib/site-visuals';
import { tr } from '@/lib/points';
import { sortedLessons, useOpenLesson } from './course-bits';
import type { Vars } from '@/lib/cms/runtime';

/* ============================== MEHMON SAHIFASI ==============================
   Birinchi ekran: saytning beshta yo'nalishi. Har yo'nalish faqat o'sha bo'lim ochiq bo'lsa chiqadi; sonlar — bazadagi
   haqiqiy darslar va savollardan, tayyor bo'lmagan narsa va'da qilinmaydi. */
type Way = { id: string; icon: string; name: string; text: string; go: string | (() => void) };

export function GuestHome() {
  const { data, lang, standalone } = useApp(),
    d = data!,
    lessons = sortedLessons(d);
  const L = (uz: string, en: string, ru: string, key?: string, vars?: Vars) =>
    tr(lang, uz, en, ru, key, vars);
  const enter = useEnter(),
    openLesson = useOpenLesson();
  const on = (code: string) => !d.enabledModules || d.enabledModules.includes(code);
  const ready = d.lessons.filter((l) => !l.draft),
    // 33: qisqa namuna ham — kartadagi tugma bilan bir xil
    trials = [
      ...d.courses.flatMap((c) => (c.short ? [{ id: c.short }] : [])),
      ...ready.filter((l) => l.trial),
    ],
    freeCourse = d.courses.find((c) => !c.paid && !c.closed);
  const ways: (Way | false)[] = [
    !!d.courses.length && {
      id: 'guest-5',
      icon: '📚',
      name: L(
        'Kurslarni o‘rganish',
        'Explore courses',
        'Изучить курсы',
        'guest.explore-courses.button',
      ),
      text: L(
        '{n} ta kurs, {m} ta dars',
        '{n} courses, {m} lessons',
        'Курсов: {n}, уроков: {m}',
        'guest.courses-lessons-count.text',
        { n: d.courses.length, m: ready.length },
      ),
      go: 'courses',
    },
    !!d.servicesShown && {
      id: 'guest-6',
      icon: '💼',
      name: L(
        'Professional xizmatlar',
        'Professional services',
        'Услуги специалистов',
        'guest.professional-services.button',
      ),
      text: L(
        'Taqdimot, dizayn, tarjima, maslahat',
        'Slides, design, translation, advice',
        'Презентации, дизайн, перевод, консультации',
        'guest.services-examples.text',
      ),
      go: 'services',
    },
    (!!trials.length || !!freeCourse) && {
      id: 'guest-7',
      icon: '🎁',
      name: L('Bepul imkoniyatlar', 'Free to use', 'Бесплатно', 'guest.free-to-use.button'),
      text: trials.length
        ? L(
            '{n} ta darsni hoziroq oching',
            'Open {n} lessons right now',
            'Откройте прямо сейчас, уроков: {n}',
            'guest.open-free-lessons.text',
            { n: trials.length },
          )
        : L(
            'Bepul kurs: ro‘yxatdan o‘tib boshlang',
            'A free course: sign up and start',
            'Бесплатный курс: зарегистрируйтесь и начните',
            'guest.free-course-sign-up.text',
          ),
      go: trials.length ? 'sinov/' + trials[0].id : 'course/' + freeCourse?.id,
    },
    standalone && {
      id: 'guest-8',
      icon: '🤝',
      name: L(
        'Korxonalar uchun ta’lim',
        'Training for companies',
        'Обучение для компаний',
        'guest.training-for-companies.button',
      ),
      text: L(
        'Hamkorlik shartlari va aloqa',
        'Partnership terms and contacts',
        'Условия сотрудничества и контакты',
        'guest.partnership-contacts.text',
      ),
      go: () => location.assign('/partners?lang=' + lang),
    },
    standalone &&
      on('teacher-apply') && {
        id: 'guest-9',
        icon: '👨‍🏫',
        name: L(
          'O‘qituvchi sifatida daromad',
          'Earn as a teacher',
          'Доход преподавателя',
          'guest.earn-as-teacher.button',
        ),
        text: L(
          'Ariza yuboring va kursingizni joylang',
          'Apply and publish your course',
          'Подайте заявку и разместите курс',
          'guest.apply-publish-course.text',
        ),
        go: () => enter('signup', 'ariza'),
      },
  ];
  const features: [string, string, string, string][] = [
    [
      'guest-1',
      '📑',
      L(
        '{n} ta interaktiv dars',
        '{n} interactive lessons',
        'Интерактивных уроков: {n}',
        'guest.interactive-lessons.text',
        { n: ready.length },
      ),
      L(
        'Telefon, planshet va kompyuterda qulay o‘qiladi',
        'Comfortable on phone, tablet and computer',
        'Удобно на телефоне, планшете и компьютере',
        'guest.comfortable-on-phone-tablet.text',
      ),
    ],
    [
      'guest-2',
      '🧪',
      L(
        'Testlar va amaliy topshiriqlar',
        'Tests and practical tasks',
        'Тесты и практика',
        'guest.tests-practical-tasks.text',
      ),
      d.exam?.total
        ? L(
            'Mavzu testlari va {n} ta mashq savoli',
            'Topic tests and {n} practice questions',
            'Тесты по темам, вопросов для практики: {n}',
            'guest.tests-practice-count.text',
            { n: d.exam.total },
          )
        : L(
            'Har mavzudan keyin bilimingizni tekshirasiz',
            'Check yourself after each topic',
            'Проверка знаний после каждой темы',
            'guest.check-after-topic.text',
          ),
    ],
    [
      'guest-3',
      '🏆',
      L(
        'Ball va natijalar',
        'Points and results',
        'Баллы и результаты',
        'guest.points-results.text',
      ),
      L(
        'Har mavzu 100 ball: slayd, vaqt va test',
        'Each topic is 100 points: slides, time and test',
        'Каждая тема — 100 баллов: слайды, время и тест',
        'guest.each-topic-100-points.text',
      ),
    ],
  ];
  if (on('arena') && !d.closed?.includes('arena'))
    features.push([
      'guest-4',
      '🎮',
      L('Arena', 'Arena', 'Арена', 'guest.arena.text'),
      L(
        'Jonli test, jamoaviy poyga va «Logoni top»',
        'Live quiz, team race and “Guess the logo”',
        'Живой тест, командная гонка и «Угадай логотип»',
        'guest.live-quiz-team-race.text',
      ),
    ]);
  return (
    <div className="guest-home">
      <HomeTop />
      <section className="guest-hero">
        <div className="guest-hero-text">
          <span className="guest-badge">
            <BrandMark width={26} height={26} />
            {L(
              'Unistay · o‘quv va xizmatlar platformasi',
              'Unistay · learning and services platform',
              'Unistay · платформа для учёбы и услуг',
              'guest.unistay-student-platform.text',
            )}
          </span>
          <h1>
            Unistay
            <span>
              {L(
                'o‘qish va ish uchun shaxsiy yordamchingiz',
                'your personal assistant for study and work',
                'ваш личный помощник в учёбе и работе',
                'guest.personal-assistant.title',
              )}
            </span>
          </h1>
          <p>
            {L(
              'Kurslarda o‘qing, tayyor xizmatga buyurtma bering, natijalaringizni bitta hisobda kuzating.',
              'Take courses, order services and follow your results in one account.',
              'Учитесь на курсах, заказывайте услуги и следите за результатами в одном аккаунте.',
              'guest.what-you-can-do.text',
            )}
          </p>
          <div className="guest-actions">
            <Button size="lg" onClick={() => enter('signup')}>
              <UserPlus size={18} />
              {L('Ro‘yxatdan o‘tish', 'Register', 'Регистрация', 'guest.register.button')}
            </Button>
            <Button size="lg" variant="outline" onClick={() => enter('login')}>
              <LogIn size={18} />
              {L('Kirish', 'Log in', 'Войти', 'guest.log-in.button')}
            </Button>
          </div>
        </div>
        <CourseArt
          slot="visual.guest.hero"
          title={L(
            'O‘qish, xizmatlar va natijalar — bitta joyda',
            'Learning, services and results in one place',
            'Учёба, услуги и результаты — в одном месте',
            'guest.all-in-one-place.title',
          )}
        />
      </section>
      <nav
        className="guest-ways"
        aria-label={L('Yo‘nalishlar', 'Directions', 'Направления', 'guest.directions.aria')}
      >
        {ways
          .filter((w): w is Way => !!w)
          .map((w) => (
            <button
              key={w.id}
              type="button"
              className="guest-way panel"
              onClick={() => (typeof w.go === 'string' ? navigate(w.go) : w.go())}
            >
              <SiteVisual imageKey={visualPath('home', w.id)} icon={w.icon} />
              <span>
                <b>{w.name}</b>
                <small>{w.text}</small>
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          ))}
      </nav>
      <section className="guest-features">
        {features.map(([id, e, h, p]) => (
          <div className="guest-feature panel" key={id}>
            <SiteVisual imageKey={visualPath('home', id)} icon={e} />
            <b>{h}</b>
            <p>{p}</p>
          </div>
        ))}
      </section>
      <section className="guest-steps panel">
        <h2>
          🚀 {L('Qanday boshlanadi?', 'How to start', 'Как начать?', 'guest.how-start.title')}
        </h2>
        <ol>
          <li>
            {trials.length
              ? L(
                  'Bepul namuna darsini oching — ro‘yxatdan o‘tish shart emas.',
                  'Open a free sample lesson — no registration needed.',
                  'Откройте бесплатный пробный урок — регистрация не нужна.',
                  'guest.open-sample-lesson.text',
                )
              : L(
                  'Kurslar va xizmatlarni ko‘rib chiqing — buning uchun hisob kerak emas.',
                  'Browse courses and services — no account needed for that.',
                  'Посмотрите курсы и услуги — для этого аккаунт не нужен.',
                  'guest.browse-without-account.text',
                )}
          </li>
          <li>
            {L(
              'Darslarni o‘qish, test ishlash va buyurtma berish uchun ro‘yxatdan o‘ting — bu bepul.',
              'Sign up to read lessons, take tests and place orders — it is free.',
              'Чтобы читать уроки, проходить тесты и делать заказы, зарегистрируйтесь — это бесплатно.',
              'guest.sign-up-to-read.text',
            )}
          </li>
          <li>
            {data?.mode === 'standalone'
              ? L(
                  'Ro‘yxatdan o‘tib, saytdan darhol foydalanasiz; kursda guruhingizni tanlaysiz yoki guruhsiz o‘qiysiz.',
                  'Sign up and use the site right away; in the course choose your group or study without one.',
                  'После регистрации сайт доступен сразу; в курсе выберите группу или учитесь без неё.',
                  'guest.sign-up-use-site.text',
                )
              : L(
                  'Guruhga qo‘shilishni o‘qituvchi tasdiqlaydi; guruhsiz ham o‘qish mumkin.',
                  'The teacher approves joining a group; you can also study without one.',
                  'Вступление в группу подтверждает преподаватель; учиться можно и без группы.',
                  'guest.teacher-approves-student-accounts.text',
                )}
          </li>
        </ol>
      </section>
      <section>
        <div className="section-heading">
          <h2>
            📚 {L('Fan mavzulari', 'Course topics', 'Темы курса', 'guest.course-topics.title')}
          </h2>
          <button onClick={() => navigate('courses')}>
            {L('Hammasi', 'All', 'Все', 'guest.all.button')}
            <ChevronRight size={15} />
          </button>
        </div>
        <div className="guest-topics">
          {lessons.slice(0, 6).map((l) => (
            // aynan tanlangan mavzu: namuna bo'lsa — darhol, aks holda ro'yxatdan o'tgach shu darsning o'zi ochiladi
            <button key={l.id} className="guest-topic panel" onClick={() => void openLesson(l)}>
              <TopicArt id={l.id} course={l.courseId} compact />
              <span>
                <small>
                  {l.order + 1}-{L('mavzu', 'topic', 'тема', 'guest.topic.text')}
                  {l.trial && (
                    <em className="guest-free">
                      {L('Bepul', 'Free', 'Бесплатно', 'guest.free.text')}
                    </em>
                  )}
                </small>
                <b>{l.title}</b>
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
