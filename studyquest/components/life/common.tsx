'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useApp } from '../provider';
import { useL } from '../courses/parts';
import { lifeWords } from '@/lib/life-text';
import { stepOf, WEEK_MINUTES, type LifeView, type Slot } from '@/lib/life-plan';
import { responseError, type RequestError } from '@/lib/outcome';

/* 🎯 23: shaxsiy reja sahifasining umumiy qismlari — matn, ma'lumot olish va amal yuborish. */
const API = '/api/life';
export function useWords() {
  const L = useL();
  return useMemo(() => {
    const W = lifeWords(L);
    /** Daqiqa → «1 soat 20 daqiqa» */
    const time = (m: number) => {
      const h = Math.floor(m / 60);
      return !h
        ? L('{n} daqiqa', '{n} min', '{n} мин', 'plan.minutes.text', { n: m })
        : m % 60
          ? L('{h} soat {n} daqiqa', '{h} h {n} min', '{h} ч {n} мин', 'plan.hours-minutes.text', {
              h,
              n: m % 60,
            })
          : L('{h} soat', '{h} h', '{h} ч', 'plan.hours.text', { h });
    };
    const day = [
      L('Du', 'Mon', 'Пн', 'plan.day-mon.text'),
      L('Se', 'Tue', 'Вт', 'plan.day-tue.text'),
      L('Ch', 'Wed', 'Ср', 'plan.day-wed.text'),
      L('Pa', 'Thu', 'Чт', 'plan.day-thu.text'),
      L('Ju', 'Fri', 'Пт', 'plan.day-fri.text'),
      L('Sh', 'Sat', 'Сб', 'plan.day-sat.text'),
      L('Ya', 'Sun', 'Вс', 'plan.day-sun.text'),
    ];
    const name = (x: Pick<Slot, 'tpl' | 'title'>) => x.title || W.step[x.tpl || '']?.[0] || '';
    const ok = (x: Pick<Slot, 'tpl' | 'title' | 'ok'>) =>
      x.ok ?? (x.title ? '' : W.step[x.tpl || '']?.[1] || '');
    const need = (x: Pick<Slot, 'tpl'>) => {
      const s = stepOf(x.tpl);
      return s ? W.need[s.need] : '';
    };
    return { L, W, time, day, name, ok, need };
  }, [L]);
}
export type Words = ReturnType<typeof useWords>;

export type LifeStore = {
  view: LifeView | null;
  error: RequestError | null;
  load: () => Promise<void>;
  /** amal: muvaffaqiyatli bo'lsa yangi ko'rinish qaytadi */
  act: (body: object) => Promise<LifeView | null>;
  busy: boolean;
  oops: string;
  setOops: (v: string) => void;
};
export function useLife(): LifeStore {
  const { request } = useApp();
  const [view, setView] = useState<LifeView | null>(null);
  const [error, setError] = useState<RequestError | null>(null);
  const [busy, setBusy] = useState(false);
  const [oops, setOops] = useState('');
  const load = useCallback(async () => {
    try {
      const r = await request(API);
      if (!r.ok) throw await responseError(r);
      setView((await r.json()) as LifeView);
      setError(null);
    } catch (e) {
      setError(e as RequestError);
    }
  }, [request]);
  useEffect(() => void load(), [load]);
  const act = useCallback(
    async (body: object) => {
      setBusy(true);
      setOops('');
      try {
        const r = await request(API, { method: 'POST', body: JSON.stringify(body) });
        if (!r.ok) throw await responseError(r);
        const next = (await r.json()) as LifeView;
        setView(next);
        return next;
      } catch (e) {
        setOops((e as Error).message);
        // boshqa oynada o'zgargan: yangi holat ko'rsatiladi
        if ((e as RequestError).code === 'STALE') await load();
        return null;
      } finally {
        setBusy(false);
      }
    },
    [request, load],
  );
  return { view, error, load, act, busy, oops, setOops };
}

export function DayPick({
  days,
  onChange,
  words: { L, day },
}: {
  days: number[];
  onChange: (v: number[]) => void;
  words: Words;
}) {
  return (
    <fieldset className="lf-days">
      <legend>{L('Qulay kunlar', 'Days that suit you', 'Удобные дни', 'plan.days.label')}</legend>
      <div>
        {day.map((t, i) => (
          <label key={i}>
            <input
              type="checkbox"
              checked={days.includes(i + 1)}
              onChange={(e) =>
                onChange(
                  e.target.checked ? [...days, i + 1].sort() : days.filter((d) => d !== i + 1),
                )
              }
            />
            <span>{t}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
export function MinutesPick({
  value,
  onChange,
  words: { L, time },
}: {
  value: number;
  onChange: (v: number) => void;
  words: Words;
}) {
  const list = [...new Set<number>([...WEEK_MINUTES, value])].sort((a, b) => a - b);
  return (
    <label className="ad-field">
      {L(
        'Haftada bo‘sh vaqt',
        'Free time per week',
        'Свободное время в неделю',
        'plan.week-time.label',
      )}
      <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {list.map((m) => (
          <option key={m} value={m}>
            {time(m)}
          </option>
        ))}
      </select>
    </label>
  );
}
export function RemindPick({
  on,
  onChange,
  words: { L },
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  words: Words;
}) {
  return (
    <label className="lf-check">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <b>{L('Eslatib turilsin', 'Send reminders', 'Напоминать', 'plan.remind.label')}</b>
        <small>
          {L(
            'Qadam bor kuni ertalab bitta xabar. Dars muddati tugaydigan kuni kelmaydi.',
            'One message in the morning on days with a step. None on days when a lesson deadline ends.',
            'Одно сообщение утром в день, когда есть шаг. В день окончания срока урока не приходит.',
            'plan.remind.text',
          )}
        </small>
      </span>
    </label>
  );
}
