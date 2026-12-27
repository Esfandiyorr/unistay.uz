'use client';
import { useState, type FormEvent } from 'react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { Sheet } from '../admin/kit';
import { Oops } from '../passport/common';
import { dayText } from '@/lib/points';
import { DayPick, MinutesPick, RemindPick, useWords, type LifeStore } from './common';
import {
  addDays,
  LIFE,
  retune,
  schedule,
  weeksOf,
  type LifePlan,
  type Slot,
  type Week,
} from '@/lib/life-plan';

/* ✏️ 23: vazifani yozish oynasi va reja sozlamasi. Sozlama o'zgarganda hozirgi va yangi jadval yonma-yon ko'rinadi;
   foydalanuvchi tasdiqlamaguncha reja almashmaydi. */
export function StepForm({
  plan,
  slot,
  life,
  onClose,
}: {
  plan: LifePlan;
  /** yo'q — yangi vazifa */
  slot?: Slot;
  life: LifeStore;
  onClose: () => void;
}) {
  const { L, name, ok, time } = useWords();
  const source = plan.steps.find((x) => x.id === slot?.ref);
  const first = slot?.weekly
    ? plan.weekly[slot.stage]?.max || slot.minutes
    : source?.minutes || slot?.minutes || 30;
  const [title, setTitle] = useState(slot ? name(slot) : '');
  const [rule, setRule] = useState(slot ? ok(slot) : '');
  const [minutes, setMinutes] = useState(first);
  const [now, setNow] = useState(true);
  const sizes = [...new Set([15, 20, 30, 40, 45, 60, 90, 120, 180, 240, 300, 600, first])].sort(
    (a, b) => a - b,
  );
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const text = { title: title.trim(), ok: rule.trim(), minutes };
    const v = await life.act({
      id: plan.id,
      v: plan.v,
      ...(slot ? { op: 'edit', ref: slot.ref } : { op: 'add', now }),
      ...text,
    });
    if (v) onClose();
  };
  return (
    <Sheet
      title={
        slot
          ? L('Vazifani tahrirlash', 'Edit the task', 'Изменить задачу', 'plan.edit-task.title')
          : L('Vazifa qo‘shish', 'Add a task', 'Добавить задачу', 'plan.add-task.title')
      }
      closeLabel={L('Yopish', 'Close', 'Закрыть', 'plan.close.aria')}
      onClose={onClose}
    >
      <form className="pp-form" onSubmit={(e) => void save(e)}>
        <label className="ad-field">
          {L('Vazifa', 'Task', 'Задача', 'plan.task.label')}
          <input
            value={title}
            required
            minLength={2}
            maxLength={LIFE.step}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="ad-field">
          {L(
            'Qachon bajarilgan bo‘ladi?',
            'When is it done?',
            'Когда задача выполнена?',
            'plan.done-rule.label',
          )}
          <textarea
            rows={2}
            value={rule}
            maxLength={LIFE.ok}
            onChange={(e) => setRule(e.target.value)}
          />
        </label>
        <label className="ad-field">
          {slot?.weekly
            ? L(
                'Haftasiga ko‘pi bilan',
                'At most per week',
                'Не больше в неделю',
                'plan.at-most.label',
              )
            : L(
                'Qancha vaqt oladi?',
                'How long will it take?',
                'Сколько времени займёт?',
                'plan.task-time.label',
              )}
          <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
            {sizes.map((m) => (
              <option key={m} value={m}>
                {time(m)}
              </option>
            ))}
          </select>
        </label>
        {!slot && (
          <label className="ad-field">
            {L(
              'Qayerga qo‘yilsin?',
              'Where to put it?',
              'Куда поставить?',
              'plan.task-place.label',
            )}
            <select value={now ? 'now' : 'end'} onChange={(e) => setNow(e.target.value === 'now')}>
              <option value="now">
                {L(
                  'Eng yaqin joyga',
                  'As the next task',
                  'Ближайшей задачей',
                  'plan.place-next.label',
                )}
              </option>
              <option value="end">
                {L(
                  'Shu bosqich oxiriga',
                  'At the end of this stage',
                  'В конец этого этапа',
                  'plan.place-end.label',
                )}
              </option>
            </select>
          </label>
        )}
        {slot?.weekly && (
          <p className="muted">
            {L(
              'O‘zgarish shu bosqichning keyingi haftalariga ham ta’sir qiladi.',
              'The change also applies to the following weeks of this stage.',
              'Изменение действует и на следующие недели этого этапа.',
              'plan.weekly-edit.text',
            )}
          </p>
        )}
        <Oops text={life.oops} />
        <div className="ad-actions">
          <Button disabled={life.busy || title.trim().length < 2}>
            {L('Saqlash', 'Save', 'Сохранить', 'plan.save.button')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

const plain = (k: Week) => k.slots.map((x) => x.ref + x.minutes).join();
export function Settings({
  plan,
  today,
  life,
  onClose,
}: {
  plan: LifePlan;
  today: string;
  life: LifeStore;
  onClose: () => void;
}) {
  const { lang, toast } = useApp();
  const words = useWords();
  const { L, W, time, name } = words;
  const [title, setTitle] = useState(plan.title);
  const [end, setEnd] = useState(plan.end);
  const [minutes, setMinutes] = useState(plan.minutes);
  const [days, setDays] = useState(plan.days);
  const [remind, setRemind] = useState(plan.remind);
  const valid = end >= plan.start && weeksOf({ start: plan.start, end }) <= LIFE.weeks;
  const old = schedule(plan, today);
  const next = valid ? schedule(retune(plan, { title, end, minutes, days }), today) : old;
  const soon = (s: typeof old) => s.weeks.filter((k) => k.w >= s.cur);
  const changed =
    soon(old).map(plain).join('|') !== soon(next).map(plain).join('|') || end !== plan.end;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const v = await life.act({
      op: 'set',
      id: plan.id,
      v: plan.v,
      title: title.trim(),
      end,
      minutes,
      days,
      remind,
    });
    if (!v) return;
    toast(L('Saqlandi', 'Saved', 'Сохранено', 'plan.saved.message'));
    onClose();
  };
  const side = (label: string, s: typeof old) => (
    <section>
      <h3>{label}</h3>
      <ol>
        {soon(s)
          .slice(0, 4)
          .map((k) => (
            <li key={k.w}>
              <b>
                {dayText(k.from, lang)} · {time(k.minutes)}
              </b>
              {k.slots.map((x) => (
                <span key={x.ref + (x.done || '')} data-done={x.done ? '' : undefined}>
                  {name(x)} · {time(x.minutes)}
                </span>
              ))}
            </li>
          ))}
      </ol>
      <p>
        {L(
          'Qadamlar {n} haftaga taqsimlandi',
          'Steps spread over {n} weeks',
          'Шаги займут недель: {n}',
          'plan.over-weeks.text',
          {
            n: soon(s).filter((k) => k.slots.some((x) => !x.weekly && !x.done)).length,
          },
        )}
      </p>
    </section>
  );
  return (
    <Sheet
      title={L('Reja sozlamasi', 'Plan settings', 'Настройки плана', 'plan.settings.title')}
      closeLabel={L('Yopish', 'Close', 'Закрыть', 'plan.close.aria')}
      wide
      onClose={onClose}
    >
      <form className="pp-form" onSubmit={(e) => void save(e)}>
        <label className="ad-field">
          {L('Reja nomi', 'Plan name', 'Название плана', 'plan.name.label')}
          <input
            value={title}
            required={plan.goal === 'own'}
            maxLength={LIFE.title}
            placeholder={plan.goal === 'own' ? '' : W.goal[plan.goal]}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <div className="ad-grid">
          <MinutesPick value={minutes} onChange={setMinutes} words={words} />
          <label className="ad-field">
            {L('Yakun', 'End', 'Окончание', 'plan.end.label')}
            <input
              type="date"
              required
              value={end}
              min={plan.end < today ? plan.end : today}
              max={addDays(plan.start, LIFE.weeks * 7 - 1)}
              onChange={(e) => e.target.value && setEnd(e.target.value)}
            />
          </label>
        </div>
        <DayPick days={days} onChange={setDays} words={words} />
        <RemindPick on={remind} onChange={setRemind} words={words} />
        {changed && (
          <div className="lf-compare" data-testid="plan-compare">
            {side(L('Hozirgi reja', 'Current plan', 'Текущий план', 'plan.current.title'), old)}
            {side(L('Yangi reja', 'New plan', 'Новый план', 'plan.new.title'), next)}
          </div>
        )}
        {changed && (
          <p className="muted">
            {L(
              'Bajarilgan vazifalar o‘zgarmaydi. Tasdiqlamasangiz, hozirgi reja qoladi.',
              'Completed tasks do not change. Unless you confirm, the current plan stays.',
              'Выполненные задачи не изменятся. Без подтверждения останется текущий план.',
              'plan.compare.text',
            )}
          </p>
        )}
        <Oops text={life.oops} />
        <div className="ad-actions">
          <Button
            disabled={
              life.busy ||
              !days.length ||
              !valid ||
              (title.trim().length < 2 && (plan.goal === 'own' || !!title.trim()))
            }
          >
            {changed
              ? L(
                  'Yangi rejani tasdiqlash',
                  'Confirm the new plan',
                  'Подтвердить новый план',
                  'plan.confirm-new.button',
                )
              : L('Saqlash', 'Save', 'Сохранить', 'plan.save.button')}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            {L('Bekor qilish', 'Cancel', 'Отмена', 'plan.cancel.button')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
