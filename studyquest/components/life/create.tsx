'use client';
import { useMemo, useState, type FormEvent } from 'react';
import { BriefcaseBusiness, Flag, Globe2, Languages, Store } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { navigate } from '../nav';
import { Oops } from '../passport/common';
import { dayText } from '@/lib/points';
import { DayPick, MinutesPick, RemindPick, useWords, type LifeStore } from './common';
import { addDays, GOALS, LIFE, newPlan, schedule, weeksOf, type Goal } from '@/lib/life-plan';

/* 🎯 23: yangi reja — maqsad, muddat, haftalik vaqt va kunlar. O'qish joyi, kurs yoki guruh so'ralmaydi. Birinchi
   haftalar shu zahoti ko'rinadi: hisob brauzerda, tashqi xizmatsiz. */
const ICON = {
  kasb: BriefcaseBusiness,
  biznes: Store,
  grant: Globe2,
  til: Languages,
  own: Flag,
} satisfies Record<Goal, unknown>;
export function Create({ life }: { life: LifeStore }) {
  const { lang, toast } = useApp();
  const words = useWords();
  const { L, W, time, name } = words;
  const today = life.view!.today;
  // takror bosilganda ikkinchi reja ochilmaydi: belgi shu forma uchun bitta
  const [rid] = useState(() => crypto.randomUUID().replace(/-/g, ''));
  const [goal, setGoal] = useState<Goal | null>(null);
  const [title, setTitle] = useState('');
  const [start, setStart] = useState(today);
  const [weeks, setWeeks] = useState(13);
  const [custom, setCustom] = useState('');
  const [minutes, setMinutes] = useState(120);
  const [days, setDays] = useState([1, 3, 6]);
  const [remind, setRemind] = useState(false);
  const end = custom || addDays(start || today, weeks * 7 - 1);
  const spans: [number, string][] = [
    [1, L('1 hafta', '1 week', '1 неделя', 'plan.span-week.button')],
    [4, L('1 oy', '1 month', '1 месяц', 'plan.span-month.button')],
    [13, L('3 oy', '3 months', '3 месяца', 'plan.span-3-months.button')],
    [26, L('6 oy', '6 months', '6 месяцев', 'plan.span-6-months.button')],
    [52, L('1 yil', '1 year', '1 год', 'plan.span-year.button')],
    [104, L('2 yil', '2 years', '2 года', 'plan.span-2-years.button')],
    [156, L('3 yil', '3 years', '3 года', 'plan.span-3-years.button')],
    [208, L('4 yil', '4 years', '4 года', 'plan.span-4-years.button')],
  ];
  const good =
    !!goal &&
    !!start &&
    start >= today &&
    end >= start &&
    weeksOf({ start, end }) <= LIFE.weeks &&
    days.length > 0 &&
    (goal !== 'own' || title.trim().length > 1);
  const setup = goal && {
    goal,
    title: title.trim(),
    start,
    end,
    minutes,
    days,
  };
  const shown = useMemo(
    () => (good && setup ? schedule(newPlan(setup), today).weeks.slice(0, 3) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [good, goal, start, end, minutes, days.join(), today],
  );
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!good || life.busy) return;
    const v = await life.act({ op: 'create', rid, ...setup, remind });
    if (!v) return;
    toast(L('Reja tayyor', 'The plan is ready', 'План готов', 'plan.ready.message'));
    navigate('reja/lp_' + rid);
  };
  return (
    <form className="lf-new" onSubmit={(e) => void save(e)}>
      <div className="panel">
        <fieldset className="lf-goals">
          <legend>
            {L(
              'Nimaga erishmoqchisiz?',
              'What do you want to achieve?',
              'Чего вы хотите достичь?',
              'plan.goal.label',
            )}
          </legend>
          <div>
            {GOALS.map((g) => {
              const Icon = ICON[g];
              return (
                <label key={g}>
                  <input
                    type="radio"
                    name="goal"
                    checked={goal === g}
                    onChange={() => setGoal(g)}
                  />
                  <Icon size={21} aria-hidden="true" />
                  <span>{W.goal[g]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        {goal && (
          <>
            <label className="ad-field">
              {goal === 'own'
                ? L('Maqsadingiz', 'Your goal', 'Ваша цель', 'plan.own-goal.label')
                : L(
                    'Reja nomi (ixtiyoriy)',
                    'Plan name (optional)',
                    'Название плана (необязательно)',
                    'plan.name-optional.label',
                  )}
              <input
                value={title}
                maxLength={LIFE.title}
                placeholder={goal === 'own' ? '' : W.goal[goal]}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <fieldset className="lf-spans">
              <legend>
                {L('Qancha muddatga?', 'For how long?', 'На какой срок?', 'plan.span.label')}
              </legend>
              <div>
                {spans.map(([n, t]) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={!custom && weeks === n}
                    onClick={() => {
                      setCustom('');
                      setWeeks(n);
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="ad-grid">
              <label className="ad-field">
                {L('Boshlanish', 'Start', 'Начало', 'plan.start.label')}
                <input
                  type="date"
                  required
                  value={start}
                  min={today}
                  max={addDays(today, 366)}
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label className="ad-field">
                {L('Yakun', 'End', 'Окончание', 'plan.end.label')}
                <input
                  type="date"
                  required
                  value={end}
                  min={start || today}
                  max={addDays(start || today, LIFE.weeks * 7 - 1)}
                  onChange={(e) => setCustom(e.target.value)}
                />
              </label>
            </div>
            <MinutesPick value={minutes} onChange={setMinutes} words={words} />
            <DayPick days={days} onChange={setDays} words={words} />
            <RemindPick on={remind} onChange={setRemind} words={words} />
            <Oops text={life.oops} />
            <div className="ad-actions">
              <Button disabled={!good || life.busy}>
                {L('Rejani boshlash', 'Start the plan', 'Начать план', 'plan.start-plan.button')}
              </Button>
            </div>
          </>
        )}
      </div>
      <aside className="panel lf-preview" aria-live="polite">
        <h2>
          {L(
            'Boshlanishi shunday bo‘ladi',
            'How it will start',
            'Как это начнётся',
            'plan.preview.title',
          )}
        </h2>
        {shown.length ? (
          <ol>
            {shown.map((k) => (
              <li key={k.w}>
                <h3>
                  {L('{n}-hafta', 'Week {n}', '{n}-я неделя', 'plan.week-number.text', {
                    n: k.w + 1,
                  })}
                  <small>
                    {dayText(k.from, lang)} · {time(k.minutes)}
                  </small>
                </h3>
                <ul>
                  {k.slots.map((x) => (
                    <li key={x.ref}>
                      <span>{name(x)}</span>
                      <small>{time(x.minutes)}</small>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted">
            {L(
              'Maqsadni tanlang: haftalik vazifalar shu yerda chiqadi. Keyin hammasini o‘zgartira olasiz.',
              'Choose a goal and the weekly tasks will appear here. You can change everything later.',
              'Выберите цель, и здесь появятся задачи на неделю. Потом всё можно изменить.',
              'plan.preview.empty',
            )}
          </p>
        )}
      </aside>
    </form>
  );
}
