'use client';
import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useApp } from '../../provider';
import { Button } from '../../ui/button';
import { LoadFail, Pager, Sheet, timeText, useAdminData } from '../kit';
import { BankFacts, Fault, factsBody, factsReady, newFacts, useDo } from './common';
import { IncomeChart } from './chart';
import { money } from '@/lib/commerce/money';
import { tashDay } from '@/lib/commerce/time';
import { responseError } from '@/lib/outcome';
import {
  METHODS,
  METHOD_TITLE,
  type ExpenseCat,
  type FinanceReport,
  type LedgerKind,
  type SaleKind,
} from '@/lib/commerce/types';

/* 📊 15/16.1-5: hisobot. Karta, grafik, taqsimot jadvali va operatsiyalar — bitta so'rovning bitta javobi. */
const KIND: Record<LedgerKind, string> = {
  income: 'Tushum',
  refund: 'Qaytarish',
  adjust: 'Ulush tuzatildi',
  fee: 'Provayder haqi',
  fee_back: 'Provayder haqi qaytdi',
  expense: 'Xarajat',
};
export const CAT: Record<ExpenseCat, string> = {
  ads: 'Reklama',
  tax: 'Soliq',
  other: 'Boshqa xarajat',
};
const week = (day: string) => {
  const t = Date.parse(day + 'T00:00:00Z');
  const from = t - ((new Date(t).getUTCDay() + 6) % 7) * 86400_000;
  const text = (n: number) => new Date(n).toISOString().slice(0, 10);
  return { from: text(from), to: text(from + 6 * 86400_000) };
};
const month = (day: string, back = 0) => {
  const d = new Date(day.slice(0, 7) + '-01T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() - back);
  const from = d.toISOString().slice(0, 10);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return { from, to: new Date(d.getTime() - 86400_000).toISOString().slice(0, 10) };
};
type Filter = {
  from: string;
  to: string;
  kind: string;
  item: string;
  payee: string;
  method: string;
};
export function ReportPanel() {
  const { request, toast } = useApp();
  const today = tashDay(Date.now());
  const [f, setF] = useState<Filter>(() => ({
    ...month(today),
    kind: '',
    item: '',
    payee: '',
    method: '',
  }));
  const [page, setPage] = useState(0);
  const query = useMemo(() => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
    return q;
  }, [f]);
  const good = f.from && f.to && f.from <= f.to;
  const {
    data: r,
    error,
    busy,
    load,
  } = useAdminData<FinanceReport>(
    `/api/finance?view=report&${query}${page ? '&page=' + page : ''}`,
  );
  const [write, setWrite] = useState<'' | 'fee' | 'expense'>('');
  const set = (v: Partial<Filter>) => {
    setPage(0);
    setF((x) => ({ ...x, ...v }));
  };
  const presets: [string, { from: string; to: string }][] = [
    ['Bugun', { from: today, to: today }],
    ['Shu hafta', week(today)],
    ['Shu oy', month(today)],
    ['O‘tgan oy', month(today, 1)],
    ['Shu yil', { from: today.slice(0, 4) + '-01-01', to: today.slice(0, 4) + '-12-31' }],
  ];
  const save = async () => {
    try {
      const res = await request('/api/finance?view=csv&' + query);
      if (!res.ok) throw await responseError(res);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `moliya-${f.from}-${f.to}.csv`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      toast((e as Error).message);
    }
  };
  const t = r?.total;
  const net = t ? t.income - t.refunds : 0;
  const share = (v: number) => (net > 0 ? Math.round((v / net) * 1000) / 10 + '%' : '—');
  const rows: [string, number][] = t
    ? [
        ['O‘qituvchilar ulushi', t.teachers],
        ['Ijrochilar ulushi', t.executors],
        ['To‘lov xizmati haqi', t.fees],
        ['UniStay platforma ulushi', t.platform],
        ...(t.surplus
          ? ([['Ortiqcha tushum (qaror kutmoqda)', t.surplus]] as [string, number][])
          : []),
      ]
    : [];
  return (
    <div className="fn-report">
      <div className="fn-seg" role="group" aria-label="Davr">
        {presets.map(([name, v]) => (
          <button
            key={name}
            type="button"
            className={f.from === v.from && f.to === v.to ? 'on' : ''}
            aria-pressed={f.from === v.from && f.to === v.to}
            onClick={() => set(v)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="ad-filters">
        <label>
          <span className="sr-only">Boshlanish sanasi</span>
          <input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} />
        </label>
        <label>
          <span className="sr-only">Tugash sanasi</span>
          <input type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} />
        </label>
        <label>
          <span className="sr-only">Mahsulot</span>
          <select
            value={f.kind + ':' + f.item}
            onChange={(e) => {
              const [kind, item] = e.target.value.split(':');
              set({ kind, item });
            }}
          >
            <option value=":">Hamma mahsulot</option>
            <option value="course:">Hamma kurslar</option>
            {r?.pick.courses.map((c) => (
              <option key={c.id} value={'course:' + c.id}>
                Kurs: {c.title}
              </option>
            ))}
            <option value="service:">Hamma xizmatlar</option>
            {r?.pick.services.map((s) => (
              <option key={s.id} value={'service:' + s.id}>
                Xizmat: {s.title}
              </option>
            ))}
            <option value="market:">Marketplace savdolari</option>
          </select>
        </label>
        <label>
          <span className="sr-only">O‘qituvchi yoki ijrochi</span>
          <select value={f.payee} onChange={(e) => set({ payee: e.target.value })}>
            <option value="">Hamma o‘qituvchi va ijrochi</option>
            {r?.pick.payees.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.kind === 'teacher' ? 'o‘qituvchi' : 'ijrochi'})
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">To‘lov usuli</span>
          <select value={f.method} onChange={(e) => set({ method: e.target.value })}>
            <option value="">Hamma usul</option>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {METHOD_TITLE[m]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!good && <Fault text="Davr boshi oxiridan keyin turibdi." />}
      {good && error && <LoadFail detail={error.message} retry={load} busy={!!busy} />}
      {good && !r && !error && <p className="muted">Yuklanmoqda…</p>}
      {good && r && t && !error && (
        <>
          <div className="fn-cards">
            <div className="fn-card is-main">
              <small>Davr tushumi</small>
              <b>{money(t.income)}</b>
              <span>
                {t.refunds
                  ? `Qaytarildi: ${money(t.refunds)}. Qolgani: ${money(net)}`
                  : 'Faqat tasdiqlangan to‘lovlar'}
              </span>
            </div>
            <div className="fn-card">
              <small>Bugungi tushum</small>
              <b>{money(r.today.income)}</b>
              <span>
                {r.today.refunds
                  ? `Bugun qaytarildi: ${money(r.today.refunds)}`
                  : f.from <= r.today.day && r.today.day <= f.to
                    ? 'Davr tushumining ichida'
                    : 'Tanlangan davrga kirmaydi'}
              </span>
            </div>
            <div className="fn-card">
              <small>UniStay platforma ulushi</small>
              <b>{money(t.platform)}</b>
              <span>Sof foyda emas: reklama, boshqa xarajat va soliq hali ayrilmagan</span>
            </div>
            <div className={'fn-card' + (t.profit < 0 ? ' is-minus' : '')}>
              <small>Soliqdan oldingi foyda</small>
              <b>{money(t.profit)}</b>
              <span>Platforma ulushi − tannarx − reklama − boshqa xarajatlar</span>
            </div>
          </div>
          <IncomeChart report={r} />
          <section className="panel fn-split" aria-labelledby="fn-split-h">
            <h3 id="fn-split-h">Tushum qanday bo‘lindi</h3>
            <table className="fn-table">
              <thead>
                <tr>
                  <th>Kimga</th>
                  <th>Summa</th>
                  <th>Ulush</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, v]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{money(v)}</td>
                    <td>{share(v)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Jami</td>
                  <td>{money(net)}</td>
                  <td>{net > 0 ? '100%' : '—'}</td>
                </tr>
              </tfoot>
            </table>
            <p className="pw-note">
              O‘qituvchi va ijrochiga to‘lab berilgan pul bu yerda ikkinchi marta xarajat bo‘lib
              yozilmaydi — ulush allaqachon ajratilgan.
            </p>
            {!!r.waiting.n && (
              <p className="pw-note">
                Hisobga kirmagan: {r.waiting.n} ta so‘rov ({money(r.waiting.sum)}) hali
                tekshirilmoqda.
              </p>
            )}
            {!!r.unknownShare && (
              <p className="fn-warn">
                {r.unknownShare} ta eski sotuvda ulush kelishuvi topilmadi. Ularni «Ulushlar»da
                ko‘rib chiqing — tizim o‘zi taxmin qilmaydi.
              </p>
            )}
          </section>
          <section className="panel fn-split" aria-labelledby="fn-profit-h">
            <h3 id="fn-profit-h">Tushumdan foydagacha</h3>
            <table className="fn-table fn-steps">
              <tbody>
                <tr>
                  <td>Kurslardan tushum</td>
                  <td>{money(t.courses)}</td>
                </tr>
                <tr>
                  <td>Xizmatlardan tushum</td>
                  <td>{money(t.services)}</td>
                </tr>
                {(!!t.market || !!t.goods) && (
                  <tr>
                    <td>Marketplace savdosidan tushum</td>
                    <td>{money(t.market)}</td>
                  </tr>
                )}
                <tr className="is-sum">
                  <td>Umumiy tasdiqlangan tushum</td>
                  <td>{money(t.income)}</td>
                </tr>
                {(
                  [
                    ['Qaytarilgan mablag‘lar', t.refunds],
                    ['O‘qituvchilar ulushi', t.teachers],
                    ['Ijrochilar ulushi', t.executors],
                    ['To‘lov tizimi komissiyasi', t.fees],
                    ...(t.surplus ? [['Ortiqcha tushum (qaror kutmoqda)', t.surplus]] : []),
                  ] as [string, number][]
                ).map(([name, v]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{v ? '−' + money(v) : money(0)}</td>
                  </tr>
                ))}
                <tr className="is-sum">
                  <td>UniStay platforma ulushi</td>
                  <td>{money(t.platform)}</td>
                </tr>
                {(!!t.market || !!t.goods) && (
                  <tr>
                    <td>Marketplace mahsulotlari tannarxi</td>
                    <td>{t.goods > 0 ? '−' + money(t.goods) : money(-t.goods)}</td>
                  </tr>
                )}
                <tr>
                  <td>Reklama xarajatlari</td>
                  <td>{t.ads ? '−' + money(t.ads) : money(0)}</td>
                </tr>
                <tr>
                  <td>Boshqa xarajatlar</td>
                  <td>{t.other ? '−' + money(t.other) : money(0)}</td>
                </tr>
                <tr className="is-sum">
                  <td>Soliqdan oldingi foyda</td>
                  <td className={t.profit < 0 ? 'fn-minus' : ''}>{money(t.profit)}</td>
                </tr>
                <tr>
                  <td>Yozilgan soliq</td>
                  <td>{t.tax ? '−' + money(t.tax) : money(0)}</td>
                </tr>
                <tr>
                  <td>Soliqdan keyin qoladi</td>
                  <td className={t.profit < t.tax ? 'fn-minus' : ''}>{money(t.profit - t.tax)}</td>
                </tr>
              </tbody>
            </table>
            <p className="pw-note">
              Foyda faqat shu bo‘limga yozilgan xarajatlar bo‘yicha hisoblanadi. Yozilmagan xarajat
              bu yerda ko‘rinmaydi.
              {!!(f.kind || f.payee || f.method) &&
                ' Filtr tanlangan: umumiy (mahsulotga bog‘lanmagan) xarajatlar kirmagan.'}
            </p>
          </section>
          <Products r={r} />
          <section className="panel fn-ops" aria-labelledby="fn-ops-h">
            <header>
              <h3 id="fn-ops-h">Operatsiyalar</h3>
              <span className="ad-actions">
                <Button size="sm" variant="outline" onClick={() => void save()}>
                  <Download size={15} aria-hidden="true" /> CSV
                </Button>
                <Button size="sm" variant="outline" onClick={() => setWrite('fee')}>
                  Provayder haqi
                </Button>
                <Button size="sm" variant="outline" onClick={() => setWrite('expense')}>
                  Xarajat yozish
                </Button>
              </span>
            </header>
            {!r.ops.length && <p className="muted">Bu davrda tasdiqlangan operatsiya yo‘q.</p>}
            <ul className="fn-rows is-plain">
              {r.ops.map((o) => (
                <li key={o.id}>
                  <span className="fn-row-main">
                    <b>{o.title || o.note || KIND[o.kind]}</b>
                    <small>
                      {o.kind === 'expense' && o.cat ? CAT[o.cat] : KIND[o.kind]} · {timeText(o.at)}
                      {o.method === 'cash'
                        ? ' · Naqd'
                        : o.method !== 'system' && ' · ' + METHOD_TITLE[o.method]}
                      {o.no && ' · ' + o.no}
                    </small>
                    <small>
                      Yozuv № {o.id}
                      {o.by && ' · mas’ul: ' + o.by}
                      {o.payee && ` · ${o.payee}: ${money(o.payeeShare)}`}
                    </small>
                  </span>
                  <span className="fn-row-side">
                    <b className={o.amount < 0 ? 'fn-minus' : ''}>{money(o.amount)}</b>
                  </span>
                </li>
              ))}
            </ul>
            <Pager
              page={r.page + 1}
              pages={r.pages}
              total={r.count}
              onPage={(p) => setPage(p - 1)}
            />
          </section>
        </>
      )}
      {write && (
        <WriteSheet kind={write} pick={r?.pick} onClose={() => setWrite('')} onDone={load} />
      )}
    </div>
  );
}
/** 🏆 Mahsulotlar: qaysi kurs va xizmat haqiqatan foyda keltiryapti. Bitta jadval, foydasi kattasi tepada. */
function Products({ r }: { r: FinanceReport }) {
  const [kind, setKind] = useState<'' | SaleKind>('');
  const [all, setAll] = useState(false);
  const list = r.products.filter((p) => !kind || p.kind === kind);
  const shown = all ? list : list.slice(0, 10);
  return (
    <section className="panel fn-split" aria-labelledby="fn-top-h">
      <header>
        <h3 id="fn-top-h">Eng daromadli mahsulotlar</h3>
        <span className="fn-seg" role="group" aria-label="Mahsulot turi">
          {(
            [
              ['', 'Hammasi'],
              ['course', 'Kurslar'],
              ['service', 'Xizmatlar'],
              ['market', 'Marketplace'],
            ] as const
          ).map(([k, name]) => (
            <button
              key={k}
              type="button"
              className={kind === k ? 'on' : ''}
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
            >
              {name}
            </button>
          ))}
        </span>
      </header>
      {!list.length ? (
        <p className="muted">Bu davrda mahsulot bo‘yicha tasdiqlangan yozuv yo‘q.</p>
      ) : (
        <div className="fn-scroll">
          <table className="fn-table">
            <thead>
              <tr>
                <th>Mahsulot</th>
                <th>Sotuv</th>
                <th>Tushum</th>
                <th>Qaytarildi</th>
                <th>Sotuvchiga</th>
                <th>UniStay ulushi</th>
                <th>O‘z xarajati</th>
                <th>Foyda</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.kind + p.item}>
                  <td>
                    {p.title}
                    <small>
                      {{ course: 'kurs', service: 'xizmat', market: 'Marketplace' }[p.kind]}
                    </small>
                  </td>
                  <td>{p.sales}</td>
                  <td>{money(p.income)}</td>
                  <td>{p.refunds ? money(p.refunds) : '—'}</td>
                  <td>{p.payee ? money(p.payee) : '—'}</td>
                  <td>{money(p.platform)}</td>
                  <td>{p.costs ? money(p.costs) : '—'}</td>
                  <td className={p.profit < 0 ? 'fn-minus' : ''}>{money(p.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.length > 10 && (
        <button type="button" className="sm-link" onClick={() => setAll(!all)}>
          {all ? 'Faqat birinchi 10 tasi' : `Hammasi (${list.length} ta)`}
        </button>
      )}
      <p className="pw-note">
        Soliqdan oldin. Umumiy xarajatlar mahsulotlarga bo‘linmaydi — faqat shu mahsulotga bog‘lab
        yozilgani ayriladi.
      </p>
    </section>
  );
}
function WriteSheet({
  kind,
  pick,
  onClose,
  onDone,
}: {
  kind: 'fee' | 'expense';
  pick?: FinanceReport['pick'];
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const [facts, setFacts] = useState(() => newFacts());
  const [no, setNo] = useState('');
  const [note, setNote] = useState('');
  const [cat, setCat] = useState<ExpenseCat | ''>('');
  const [product, setProduct] = useState('');
  const [method, setMethod] = useState('click');
  const [back, setBack] = useState(false);
  const { run, busy, error } = useDo(onDone);
  return (
    <Sheet title={kind === 'fee' ? 'Provayder haqi' : 'Xarajat yozish'} onClose={onClose}>
      <form
        className="fn-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await run(
            kind === 'fee'
              ? { op: 'fee', kind: back ? 'fee_back' : 'fee', no, method, ...factsBody(facts) }
              : { op: 'expense', note: note.trim(), cat, product, ...factsBody(facts) },
            'Yozildi',
          );
          if (ok) onClose();
        }}
      >
        {kind === 'fee' ? (
          <>
            <p className="ad-text">
              Bank yoki provayder hisobotidagi haqiqiy raqamni yozing. Bu haq UniStay ulushidan
              ayriladi.
            </p>
            <div className="ad-grid">
              <label className="ad-field">
                Buyurtma raqami
                <input
                  required
                  value={no}
                  placeholder="US-XXXXXXXX"
                  onChange={(e) => setNo(e.target.value.toUpperCase())}
                />
              </label>
              <label className="ad-field">
                Usul
                <select value={method} onChange={(e) => setMethod(e.target.value)}>
                  {METHODS.map((m) => (
                    <option key={m} value={m}>
                      {METHOD_TITLE[m]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="fn-check">
              <input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} />
              Provayder haqni qaytardi (pul qaytarilganda)
            </label>
          </>
        ) : (
          <>
            <div className="ad-grid">
              <label className="ad-field">
                Xarajat turi
                <select
                  required
                  value={cat}
                  onChange={(e) => setCat(e.target.value as ExpenseCat | '')}
                >
                  <option value="">Tanlang</option>
                  {Object.entries(CAT).map(([k, name]) => (
                    <option key={k} value={k}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ad-field">
                Qaysi mahsulot uchun
                <select value={product} onChange={(e) => setProduct(e.target.value)}>
                  <option value="">Umumiy (butun platforma)</option>
                  {pick?.courses.map((c) => (
                    <option key={c.id} value={'course:' + c.id}>
                      Kurs: {c.title}
                    </option>
                  ))}
                  {pick?.services.map((s) => (
                    <option key={s.id} value={'service:' + s.id}>
                      Xizmat: {s.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="ad-field">
              Nimaga sarflandi (masalan: server, Instagram reklamasi)
              <input
                required
                minLength={3}
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </>
        )}
        <BankFacts
          value={facts}
          onChange={setFacts}
          amountText="Haqiqiy summa (so‘m)"
          checkText="Bank yoki provayder hisobotidan tekshirdim"
        />
        <Fault text={error} />
        <div className="ad-actions">
          <Button type="submit" disabled={busy || !factsReady(facts)}>
            Yozib qo‘yish
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
