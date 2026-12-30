'use client';
import { useMemo, useState } from 'react';
import { money } from '@/lib/commerce/money';
import type { FinanceReport } from '@/lib/commerce/types';

/* 📈 16.1-5: kunlik, haftalik (dushanbadan) yoki oylik tushum; tanlanmasa 62 kungacha — kunlik, undan uzun — oylik. Bitta qator — bitta rang, bitta o'q; aniq qiymat ustun
   ustida va «Jadval» ko'rinishida. Ustunlar yig'indisi kartadagi tushum bilan bir xil manbadan. */
type Bar = {
  id: string;
  name: string;
  full: string;
  income: number;
  refunds: number;
  platform: number;
  profit: number;
};
export type Step = 'day' | 'week' | 'month';
const STEP_NAME: Record<Step, [string, string, string]> = {
  day: ['Kunlik', 'Kun', 'kun'],
  week: ['Haftalik', 'Hafta', 'hafta'],
  month: ['Oylik', 'Oy', 'oy'],
};
type Day = { day: string; income: number; refunds: number; platform: number; profit: number };
const MONTHS = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
];
const next = (d: string) =>
  new Date(Date.parse(d + 'T00:00:00Z') + 86400_000).toISOString().slice(0, 10);
/** Shu kun turgan haftaning dushanbasi. */
const monday = (d: string) => {
  const t = Date.parse(d + 'T00:00:00Z');
  return new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * 86400_000).toISOString().slice(0, 10);
};
const dayName = (d: string) => {
  const [y, m, n] = d.split('-').map(Number);
  return `${n}-${MONTHS[m - 1]} ${y}`;
};
export function barsOf(
  r: Pick<FinanceReport, 'from' | 'to' | 'today'> & { days: Day[] },
  step?: Step,
): Bar[] {
  const by = new Map(r.days.map((d) => [d.day, d]));
  // kelajakdagi kunlar bo'sh ustun bo'lib chiqmaydi
  const last = r.to > r.today.day ? r.today.day : r.to;
  const days: string[] = [];
  for (let d = r.from; d <= last && days.length < 800; d = next(d)) days.push(d);
  for (const d of by.keys()) if (d > last) days.push(d);
  const by3 = step || (days.length > 62 ? 'month' : 'day');
  const out = new Map<string, Bar>();
  for (const d of days) {
    const id = by3 === 'month' ? d.slice(0, 7) : by3 === 'week' ? monday(d) : d;
    const [y, m] = d.split('-').map(Number);
    const b = out.get(id) || {
      id,
      name: by3 === 'month' ? MONTHS[m - 1].slice(0, 3) : String(Number(id.slice(8))),
      full:
        by3 === 'month'
          ? `${MONTHS[m - 1]} ${y}`
          : by3 === 'week'
            ? `${dayName(id)}dan boshlangan hafta`
            : dayName(d),
      income: 0,
      refunds: 0,
      platform: 0,
      profit: 0,
    };
    const one = by.get(d);
    b.income += one?.income || 0;
    b.refunds += one?.refunds || 0;
    b.platform += one?.platform || 0;
    b.profit += one?.profit || 0;
    out.set(id, b);
  }
  return [...out.values()];
}
/** O'q uchun yaxlit chegara: 1, 2, 2.5, 5 × 10ⁿ so'm. */
export function niceTop(tiyin: number) {
  const v = Math.max(tiyin / 100, 1);
  const p = 10 ** Math.floor(Math.log10(v));
  return ([1, 2, 2.5, 5, 10].find((k) => k * p >= v) || 10) * p * 100;
}
const short = (tiyin: number) => {
  const v = tiyin / 100;
  const cut = (n: number) => String(Math.round(n * 10) / 10).replace('.', ',');
  return v >= 1e9
    ? cut(v / 1e9) + ' mlrd'
    : v >= 1e6
      ? cut(v / 1e6) + ' mln'
      : v >= 1000
        ? cut(v / 1000) + ' ming'
        : cut(v);
};
export function IncomeChart({ report: r }: { report: FinanceReport }) {
  const [step, setStep] = useState<Step | ''>('');
  const bars = useMemo(() => barsOf(r, step || undefined), [r, step]);
  const [table, setTable] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const top = niceTop(Math.max(...bars.map((b) => b.income), 0));
  const shown: Step = step || (bars[0]?.id.length === 7 ? 'month' : 'day');
  const every = Math.ceil(bars.length / 10);
  const title = STEP_NAME[shown][0] + ' tushum';
  const on = at === null ? null : bars[at];
  return (
    <section className="fn-chart panel" aria-label={title}>
      <header>
        <h3>{title}</h3>
        <span className="fn-seg" role="group" aria-label="Hisobot qadami">
          {(Object.keys(STEP_NAME) as Step[]).map((k) => (
            <button
              key={k}
              type="button"
              className={shown === k ? 'on' : ''}
              aria-pressed={shown === k}
              onClick={() => {
                setStep(k);
                setAt(null);
              }}
            >
              {STEP_NAME[k][0]}
            </button>
          ))}
        </span>
        <button type="button" className="sm-link" onClick={() => setTable(!table)}>
          {table ? 'Grafik' : 'Jadval'}
        </button>
      </header>
      {table ? (
        <div className="fn-scroll">
          <table className="fn-table">
            <thead>
              <tr>
                <th>{STEP_NAME[shown][1]}</th>
                <th>Tushum</th>
                <th>Qaytarildi</th>
                <th>UniStay ulushi</th>
                <th>Soliqdan oldingi foyda</th>
              </tr>
            </thead>
            <tbody>
              {bars
                .filter((b) => b.income || b.refunds || b.platform || b.profit)
                .map((b) => (
                  <tr key={b.id}>
                    <td>{b.full}</td>
                    <td>{money(b.income)}</td>
                    <td>{b.refunds ? money(b.refunds) : '—'}</td>
                    <td>{money(b.platform)}</td>
                    <td className={b.profit < 0 ? 'fn-minus' : ''}>{money(b.profit)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="fn-plot">
          <div className="fn-axis" aria-hidden="true">
            {[1, 0.5, 0].map((k) => (
              <span key={k}>{short(top * k)}</span>
            ))}
          </div>
          <div
            className="fn-bars"
            role="img"
            aria-label={`${title}: jami ${money(r.total.income)}. Aniq raqamlar «Jadval» ko‘rinishida.`}
            onPointerLeave={() => setAt(null)}
          >
            {bars.map((b, i) => (
              <span
                key={b.id}
                className={'fn-bar' + (i === at ? ' is-on' : '')}
                onPointerEnter={() => setAt(i)}
                onPointerDown={() => setAt(i)}
              >
                <i style={{ height: (b.income / top) * 100 + '%' }} />
                {i % every === 0 && <small>{b.name}</small>}
              </span>
            ))}
            {on && (
              <div
                className="fn-tip"
                style={{
                  left: `clamp(70px, ${((at! + 0.5) / bars.length) * 100}%, calc(100% - 70px))`,
                }}
              >
                <b>{money(on.income)}</b>
                <small>{on.full}</small>
                {!!on.refunds && <small>qaytarildi: {money(on.refunds)}</small>}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
