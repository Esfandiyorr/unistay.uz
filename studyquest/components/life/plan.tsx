'use client';
import { useState } from 'react';
import {
  Archive,
  ArrowRight,
  Bell,
  Check,
  CircleCheck,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Settings2,
  StepForward,
  Trash2,
  Undo2,
} from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { useCabinet } from '../cabinet-feed';
import { useLearnFeed } from '../learn-feed';
import { studiedCourses } from '@/lib/home-facts';
import { lessonHref } from '@/lib/lesson-questions';
import { Oops } from '../passport/common';
import { dayText } from '@/lib/points';
import { useWords, type LifeStore } from './common';
import { Settings, StepForm } from './forms';
import {
  addDays,
  between,
  schedule,
  stepOf,
  thisWeek,
  weekday,
  weeksOf,
  type LifeLinks,
  type LifePlan,
  type Slot,
  type Week,
} from '@/lib/life-plan';

/* 🎯 23: bitta reja — shu hafta, keyingi haftalar, butun yo'l va bajarilganlar tarixi. Kechikkan vazifa jazo emas:
   jadval bugundan qayta hisoblanadi. Arxivdagi reja faqat o'qiladi. */
export function Plan({
  plan,
  today,
  links,
  life,
}: {
  plan: LifePlan;
  today: string;
  links: LifeLinks;
  life: LifeStore;
}) {
  const { lang, toast } = useApp();
  const cabinet = useCabinet();
  const words = useWords();
  const { L, W, time, day, name } = words;
  const [open, setOpen] = useState<null | 'set' | 'add' | Slot>(null);
  const { data } = useApp();
  const { feed } = useLearnFeed();
  const places = feed?.resume?.by;
  const going =
    data &&
    studiedCourses({ d: data, places }).find(
      (c) => c.fact.kind !== 'read' || c.fact.read < c.fact.total,
    );
  const spot = going && places?.[going.id];
  const course = going && {
    title: going.fact.title,
    href: '#' + (spot ? lessonHref(spot.lesson, spot.slide) : 'course/' + going.id),
  };
  const s = schedule(plan, today);
  const total = weeksOf(plan);
  const now = thisWeek(s);
  const next = s.weeks.filter((k) => k.w > s.cur);
  const past = s.weeks
    .flatMap((k) => k.slots.filter((x) => x.done).map((x) => ({ ...x, w: k.w })))
    .sort((a, b) => b.done! - a.done!);
  const read = plan.state === 'archived';
  const live = plan.state === 'active';
  const act = async (body: object, text?: string) => {
    const v = await life.act({ id: plan.id, v: plan.v, ...body });
    if (v && text) toast(text);
    if (v) void cabinet.reload();
    return v;
  };
  const range = (k: Week) => dayText(k.from, lang) + ' – ' + dayText(k.to, lang);
  const when = (x: Slot) =>
    !x.date
      ? ''
      : x.date === today
        ? L('Bugun', 'Today', 'Сегодня', 'plan.today.text')
        : day[weekday(x.date) - 1] + ', ' + dayText(x.date, lang);
  const link = (x: Slot) => {
    const key = stepOf(x.tpl)?.link;
    const href = key && links[key];
    if (!href) return null;
    // o'qilayotgan kursi bor odam ro'yxatga emas, to'xtagan darsiga boradi
    if (key === 'courses' && course)
      return (
        <a className="lf-link" href={course.href}>
          {L(
            'Davom etish: {course}',
            'Continue: {course}',
            'Продолжить: {course}',
            'plan.continue-course.label',
            { course: course.title },
          )}{' '}
          <ArrowRight size={15} aria-hidden="true" />
        </a>
      );
    const label = {
      courses: L(
        'Kurslarni ko‘rish',
        'See the courses',
        'Посмотреть курсы',
        'plan.link-courses.label',
      ),
      library: L(
        'Kutubxonani ochish',
        'Open the library',
        'Открыть библиотеку',
        'plan.link-library.label',
      ),
      grants: L(
        'Grantlarni ko‘rish',
        'See the grants',
        'Посмотреть гранты',
        'plan.link-grants.label',
      ),
      cv: L('CV tayyorlash', 'Make a CV', 'Создать CV', 'plan.link-cv.label'),
    }[key];
    return (
      <a className="lf-link" href={href}>
        {label} <ArrowRight size={15} aria-hidden="true" />
      </a>
    );
  };
  const task = (x: Slot, current: boolean) => (
    <li key={x.ref + (x.done || '')} className="lf-task" data-done={x.done ? '' : undefined}>
      <button
        type="button"
        className="lf-mark"
        disabled={read || life.busy || (!x.done && !!x.weekly && !current)}
        aria-pressed={!!x.done}
        aria-label={
          x.done
            ? L(
                'Bajarilganini bekor qilish: {name}',
                'Mark as not done: {name}',
                'Снять отметку: {name}',
                'plan.undo-task.aria',
                { name: name(x) },
              )
            : L(
                'Bajarildi: {name}',
                'Mark as done: {name}',
                'Выполнено: {name}',
                'plan.mark-done.aria',
                { name: name(x) },
              )
        }
        onClick={() => void act({ op: x.done ? 'undo' : 'done', ref: x.ref })}
      >
        {x.done && <Check size={18} aria-hidden="true" />}
      </button>
      <div>
        <b>{name(x)}</b>
        <span className="lf-meta">
          <span>{time(x.minutes)}</span>
          {when(x) && <span>{when(x)}</span>}
          {x.weekly && (
            <span>
              <Repeat size={14} aria-hidden="true" />
              {x.tpl === 'review'
                ? L('Oyda bir marta', 'Once a month', 'Раз в месяц', 'plan.monthly.text')
                : L('Har hafta', 'Every week', 'Каждую неделю', 'plan.weekly.text')}
            </span>
          )}
          {x.part && (
            <span>{L('{n}-qism', 'Part {n}', 'Часть {n}', 'plan.part.text', { n: x.part })}</span>
          )}
        </span>
        {current && !x.done && (
          <>
            {words.ok(x) && (
              <p>
                <CircleCheck size={16} aria-hidden="true" />
                <span>
                  <em>
                    {L('Tayyor bo‘lishi:', 'Done when:', 'Готово, когда:', 'plan.done-when.text')}
                  </em>{' '}
                  {words.ok(x)}
                </span>
              </p>
            )}
            {words.need(x) && (
              <p className="lf-need">
                {L(
                  'Kerak bo‘ladi: {what}',
                  'You will need: {what}',
                  'Понадобится: {what}',
                  'plan.need.text',
                  { what: words.need(x) },
                )}
              </p>
            )}
            {link(x)}
            {!read && (
              <div className="pp-item-acts">
                <button
                  type="button"
                  disabled={life.busy}
                  onClick={() => void act({ op: 'later', ref: x.ref })}
                >
                  <StepForward size={15} aria-hidden="true" />
                  {x.weekly
                    ? L(
                        'Bu hafta o‘tkazib yuborish',
                        'Skip this week',
                        'Пропустить неделю',
                        'plan.skip.button',
                      )
                    : L(
                        'Keyingi haftaga',
                        'To next week',
                        'На следующую неделю',
                        'plan.later.button',
                      )}
                </button>
                {x.tpl !== 'review' && (
                  <button type="button" onClick={() => setOpen(x)}>
                    <Pencil size={15} aria-hidden="true" />
                    {L('Tahrirlash', 'Edit', 'Изменить', 'plan.edit.button')}
                  </button>
                )}
                {x.tpl !== 'review' && (
                  <button
                    type="button"
                    className="is-drop"
                    disabled={life.busy}
                    onClick={() => {
                      if (
                        confirm(
                          x.weekly
                            ? L(
                                'Bu mashg‘ulot shu bosqichda boshqa qo‘yilmasinmi?',
                                'Stop this activity for the rest of the stage?',
                                'Больше не ставить это занятие на текущем этапе?',
                                'plan.drop-weekly.message',
                              )
                            : L(
                                'Vazifa rejadan olib tashlansinmi?',
                                'Remove this task from the plan?',
                                'Убрать задачу из плана?',
                                'plan.drop.message',
                              ),
                        )
                      )
                        void act({ op: 'drop', ref: x.ref });
                    }}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    {L('Olib tashlash', 'Remove', 'Убрать', 'plan.drop.button')}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </li>
  );
  const percent = s.total ? Math.round((s.done / s.total) * 100) : 0;
  const finish = addDays(plan.start, (total + s.over) * 7 - 1);
  const allDone = s.total > 0 && s.done === s.total;
  return (
    <div className="lf-plan">
      <section className="panel lf-top">
        <div>
          <h2>{plan.title || W.goal[plan.goal]}</h2>
          <p className="lf-meta">
            <span>
              {dayText(plan.start, lang)} {plan.start.slice(0, 4)} – {dayText(plan.end, lang)}{' '}
              {plan.end.slice(0, 4)}
            </span>
            <span>
              {L('Haftasiga {time}', '{time} per week', '{time} в неделю', 'plan.per-week.text', {
                time: time(plan.minutes),
              })}
            </span>
            {plan.remind && live && (
              <span>
                <Bell size={14} aria-hidden="true" />
                {L(
                  'Eslatma yoqilgan',
                  'Reminders on',
                  'Напоминания включены',
                  'plan.remind-on.text',
                )}
              </span>
            )}
          </p>
        </div>
        <div className="lf-bar">
          <span>
            {L(
              'Bajarilgan qadamlar: {done} / {total}',
              'Steps done: {done} / {total}',
              'Шагов выполнено: {done} / {total}',
              'plan.steps-done.text',
              { done: s.done, total: s.total },
            )}
          </span>
          <progress
            max={100}
            value={percent}
            aria-label={L(
              'Reja bajarilishi',
              'Plan progress',
              'Выполнение плана',
              'plan.progress.aria',
            )}
          />
        </div>
        {!read && (
          <div className="ad-actions">
            <Button variant="outline" onClick={() => setOpen('set')}>
              <Settings2 size={16} aria-hidden="true" />
              {L('Vaqt va muddat', 'Time and dates', 'Время и сроки', 'plan.settings.button')}
            </Button>
            {live ? (
              <Button
                variant="outline"
                disabled={life.busy}
                onClick={() => void act({ op: 'pause' })}
              >
                <Pause size={16} aria-hidden="true" />
                {L('Tanaffus', 'Take a break', 'Перерыв', 'plan.pause.button')}
              </Button>
            ) : (
              <Button disabled={life.busy} onClick={() => void act({ op: 'resume' })}>
                <Play size={16} aria-hidden="true" />
                {L('Davom ettirish', 'Continue', 'Продолжить', 'plan.resume.button')}
              </Button>
            )}
            <Button
              variant="ghost"
              disabled={life.busy}
              onClick={() =>
                void act(
                  { op: 'archive' },
                  L(
                    'Reja arxivga olindi',
                    'The plan is archived',
                    'План в архиве',
                    'plan.archived.message',
                  ),
                )
              }
            >
              <Archive size={16} aria-hidden="true" />
              {L('Arxivlash', 'Archive', 'В архив', 'plan.archive.button')}
            </Button>
          </div>
        )}
        {open === null && <Oops text={life.oops} />}
      </section>
      {plan.state === 'paused' && (
        <p className="pp-closed">
          <Pause size={18} aria-hidden="true" />
          <span>
            <b>{L('Tanaffus', 'On a break', 'Перерыв', 'plan.paused.title')}</b>
            {L(
              'Eslatma kelmaydi va reja «Bugun»da chiqmaydi. Davom ettirganingizda vazifalar o‘sha haftadan boshlanadi.',
              'No reminders, and the plan is not shown in “Today”. When you continue, tasks start from that week.',
              'Напоминания не приходят, план не показан в «Сегодня». Когда продолжите, задачи начнутся с той недели.',
              'plan.paused.text',
            )}
          </span>
        </p>
      )}
      {!read && !allDone && s.over > 0 && (
        <div className="pp-warn">
          {L(
            'Qadamlar belgilangan muddatga sig‘maydi: {n} hafta ko‘proq kerak. Haftalik vaqtni ko‘paytiring yoki muddatni suring.',
            'The steps do not fit before the end date: {n} more weeks are needed. Add weekly time or move the date.',
            'Шаги не помещаются в срок: нужно ещё недель — {n}. Увеличьте время в неделю или перенесите срок.',
            'plan.over.text',
            { n: s.over },
          )}{' '}
          <button
            type="button"
            className="lf-link"
            disabled={life.busy}
            onClick={() =>
              void act({
                op: 'set',
                title: plan.title,
                end: finish,
                minutes: plan.minutes,
                days: plan.days,
                remind: plan.remind,
              })
            }
          >
            {L(
              'Muddatni {date} ga surish',
              'Move the end to {date}',
              'Перенести срок на {date}',
              'plan.move-end.button',
              { date: dayText(finish, lang) },
            )}
          </button>
        </div>
      )}
      {allDone && (
        <p className="pp-closed">
          <CircleCheck size={18} aria-hidden="true" />
          <span>
            <b>
              {L(
                'Hamma qadam bajarildi',
                'All steps are done',
                'Все шаги выполнены',
                'plan.all-done.title',
              )}
            </b>
            {!read &&
              L(
                'Vazifa qo‘shishingiz, muddatni uzaytirishingiz yoki rejani arxivlashingiz mumkin.',
                'You can add a task, extend the plan or archive it.',
                'Можно добавить задачу, продлить план или убрать его в архив.',
                'plan.all-done.text',
              )}
          </span>
        </p>
      )}
      <div className="lf-cols">
        <div className="lf-main">
          {!read && (
            <section className="panel" data-testid="plan-week">
              <header className="lf-head">
                <h2>
                  {s.soon
                    ? L(
                        'Boshlanishiga {n} kun',
                        'Starts in {n} days',
                        'До начала дней: {n}',
                        'plan.starts-in.title',
                        { n: between(today, plan.start) },
                      )
                    : L('Shu hafta', 'This week', 'Эта неделя', 'plan.this-week.title')}
                </h2>
                {now && (
                  <span>
                    {range(now)} · {time(now.minutes)}
                  </span>
                )}
              </header>
              {now ? (
                <ul className="lf-tasks">{now.slots.map((x) => task(x, true))}</ul>
              ) : (
                <p className="muted">
                  {L(
                    'Shu haftaga vazifa yo‘q.',
                    'No tasks this week.',
                    'На этой неделе задач нет.',
                    'plan.no-tasks.empty',
                  )}
                </p>
              )}
              <Button variant="outline" className="lf-add" onClick={() => setOpen('add')}>
                <Plus size={16} aria-hidden="true" />
                {L('Vazifa qo‘shish', 'Add a task', 'Добавить задачу', 'plan.add-task.title')}
              </Button>
            </section>
          )}
          <section className="panel">
            <h2>{L('Butun yo‘l', 'The whole path', 'Весь путь', 'plan.path.title')}</h2>
            <ol className="lf-stages">
              {plan.weekly.map((r) => {
                const steps = plan.steps.filter((x) => !x.rep && x.stage === r.stage);
                const ready = (x: (typeof steps)[number]) =>
                  (x.done || []).reduce((a, p) => a + p.m, 0) >= x.minutes;
                const done = steps.filter(ready).length;
                const spot = (id: string) =>
                  s.weeks.find((k) => k.slots.some((x) => x.ref === id && !x.done));
                return (
                  <li key={r.stage}>
                    <details
                      open={
                        steps.some((x) => !ready(x)) &&
                        plan.weekly
                          .slice(0, r.stage)
                          .every((q) =>
                            plan.steps.every((x) => x.rep || x.stage !== q.stage || ready(x)),
                          )
                      }
                    >
                      <summary>
                        <span>
                          <small>
                            {L('{n}-bosqich', 'Stage {n}', 'Этап {n}', 'plan.stage.text', {
                              n: r.stage + 1,
                            })}
                          </small>
                          <b>{plan.road?.[r.stage] || W.stage[plan.goal + '-' + (r.stage + 1)]}</b>
                        </span>
                        <em>
                          {done} / {steps.length}
                        </em>
                      </summary>
                      <ul>
                        {steps.map((x) => {
                          const k = spot(x.id);
                          return (
                            <li key={x.id} data-done={ready(x) ? '' : undefined}>
                              <span>
                                {ready(x) && <Check size={15} aria-hidden="true" />}
                                {name(x)}
                              </span>
                              <small>
                                {ready(x)
                                  ? L('Bajarildi', 'Done', 'Выполнено', 'plan.done.text')
                                  : k
                                    ? L(
                                        '{date} haftasi',
                                        'Week of {date}',
                                        'Неделя с {date}',
                                        'plan.week-of.text',
                                        { date: dayText(k.from, lang) },
                                      )
                                    : time(x.minutes)}
                              </small>
                            </li>
                          );
                        })}
                        {r.max > 0 && total > 2 && (
                          <li>
                            <span>
                              <Repeat size={15} aria-hidden="true" />
                              {name(r)}
                            </span>
                            <small>
                              {L('Har hafta', 'Every week', 'Каждую неделю', 'plan.weekly.text')}
                            </small>
                          </li>
                        )}
                      </ul>
                    </details>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
        <aside className="lf-main">
          {!read && next.length > 0 && (
            <section className="panel lf-next">
              <h2>
                {L('Keyingi haftalar', 'Coming weeks', 'Следующие недели', 'plan.next-weeks.title')}
              </h2>
              {next.slice(0, 3).map((k) => (
                <div key={k.w}>
                  <h3>
                    {range(k)}
                    <small>{time(k.minutes)}</small>
                  </h3>
                  <ul className="lf-tasks">{k.slots.map((x) => task(x, false))}</ul>
                </div>
              ))}
            </section>
          )}
          {past.length > 0 && (
            <section className="panel">
              <details className="lf-past" open={read}>
                <summary>
                  {L(
                    'Bajarilganlar: {n}',
                    'Completed: {n}',
                    'Выполнено: {n}',
                    'plan.history.title',
                    { n: past.length },
                  )}
                </summary>
                <ul>
                  {past.slice(0, 100).map((x, i) => (
                    <li key={x.ref + i}>
                      <span>
                        {name(x)}
                        <small>
                          {dayText(new Date(x.done! + 18000000).toISOString().slice(0, 10), lang)} ·{' '}
                          {time(x.minutes)}
                        </small>
                      </span>
                      {!read && (
                        <button
                          type="button"
                          disabled={life.busy}
                          aria-label={L(
                            'Bajarilganini bekor qilish: {name}',
                            'Mark as not done: {name}',
                            'Снять отметку: {name}',
                            'plan.undo-task.aria',
                            { name: name(x) },
                          )}
                          onClick={() => void act({ op: 'undo', ref: x.ref })}
                        >
                          <Undo2 size={16} aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            </section>
          )}
        </aside>
      </div>
      {open === 'set' && (
        <Settings plan={plan} today={today} life={life} onClose={() => setOpen(null)} />
      )}
      {open !== null && open !== 'set' && (
        <StepForm
          plan={plan}
          slot={open === 'add' ? undefined : open}
          life={life}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
