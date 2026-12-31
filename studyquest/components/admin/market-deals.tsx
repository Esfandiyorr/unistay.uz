'use client';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '../ui/button';
import {
  BankFacts,
  Fault,
  factsBody,
  newFacts,
  sumInput,
  sumStart,
  sumValue,
  useDo,
  type Facts,
} from './finance/common';
import { LoadFail, Sheet, timeText, useAdminData } from './kit';
import { money } from '@/lib/commerce/money';
import type { DealState, DealView, DeskCase, MarketDeals } from '@/lib/market';

/* 🤝 [16] Marketplace savdosi: «Kelishildi» → «Topshirildi» yoki «Bekor qilindi». Bo'limni faqat moliyaviy vakolati
   bor administrator ko'radi; huquq serverda tekshiriladi (lib/server/market/deals.ts). */
const API = '/api/market';
const NAME: Record<DealState, string> = {
  agreed: 'Kelishildi',
  handed: 'Topshirildi',
  cancelled: 'Bekor qilindi',
};
const TONE: Record<DealState, string> = { agreed: 'wait', handed: 'paid', cancelled: 'rejected' };
const Badge = ({ s }: { s: DealState }) => <em className={'px-badge is-' + TONE[s]}>{NAME[s]}</em>;
const profitOf = (d: DealView) => (d.cost === null ? null : d.price - d.cost);

/* ---------- 📋 hamma savdolar ---------- */
export function DealsPage() {
  const [state, setState] = useState<DealState | ''>('agreed');
  const { data, error, busy, load } = useAdminData<MarketDeals>(API + '?view=deals&state=' + state);
  return (
    <div className="gd">
      <a className="cb-back" href="#ishlar/bozor">
        <ArrowLeft size={16} aria-hidden="true" /> Hamma e’lonlar
      </a>
      <small>
        Kelishuv hali tushum emas. Tushum mahsulot topshirilib, pul tekshirilganda bir marta
        yoziladi va «Moliya → Hisobot»da ko‘rinadi.
      </small>
      <div className="fn-seg" role="group" aria-label="Savdo holati">
        {(['agreed', 'handed', 'cancelled', ''] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={state === k ? 'on' : ''}
            aria-pressed={state === k}
            onClick={() => setState(k)}
          >
            {k ? NAME[k] : 'Hammasi'}
          </button>
        ))}
      </div>
      {!data ? (
        error ? (
          <LoadFail detail={error.message} retry={load} busy={!!busy} />
        ) : (
          <p className="muted">Yuklanmoqda…</p>
        )
      ) : data.list.length ? (
        <ul className="fn-rows">
          {data.list.map((d) => (
            <li key={d.id}>
              <a href={d.item ? '#ishlar/bozor/' + d.item : '#ishlar/bozor/savdolar'}>
                <span className="fn-row-main">
                  <b>{d.title}</b>
                  <span>{d.buyer || 'Xaridor ko‘rsatilmagan'}</span>
                  <small>{timeText(d.handed || d.at)}</small>
                </span>
                <span className="fn-row-side">
                  <b>{money(d.price)}</b>
                  <Badge s={d.state} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="fn-empty">Bu holatda savdo yo‘q.</p>
      )}
    </div>
  );
}

/* ---------- 🧾 bitta e'lonning savdosi ---------- */
type Mode = '' | 'open' | 'edit' | 'hand' | 'cancel';
export function DealBox({ c, onDone }: { c: DeskCase; onDone: () => Promise<void> }) {
  const { data, error, busy, load } = useAdminData<MarketDeals>(
    API + '?view=deals&id=' + encodeURIComponent(c.row.id),
  );
  const [mode, setMode] = useState<Mode>('');
  const act = useDo(async () => {
    setMode('');
    await Promise.all([load(), onDone()]);
  });
  const live = data?.list.find((d) => d.state !== 'cancelled');
  if (!data) return error ? <LoadFail detail={error.message} retry={load} busy={!!busy} /> : null;
  if (!data.list.length && c.row.place !== 'live') return null;
  const close = () => setMode('');
  return (
    <section className="fn-split mk-deal" aria-labelledby="mk-deal-h" data-testid="market-deal">
      <h3 id="mk-deal-h">Savdo</h3>
      {!live && c.row.place === 'live' && (
        <>
          <p className="pw-note">
            Xaridor bilan kelishgach, savdoni oching. Kelishuv tushum yaratmaydi.
          </p>
          <div className="ad-actions">
            <Button onClick={() => setMode('open')}>Savdoni ochish</Button>
          </div>
        </>
      )}
      {data.list.map((d) => (
        <article key={d.id} className="mk-deal-one">
          <p className="fn-row-main">
            <Badge s={d.state} />
            <b>{money(d.price)}</b>
            <small>{d.buyer || 'Xaridor ko‘rsatilmagan'}</small>
          </p>
          <dl className="gd-mini">
            <div>
              <dt>Tannarx (xaridorga ko‘rinmaydi)</dt>
              <dd>{d.cost === null ? 'Yozilmagan' : money(d.cost)}</dd>
            </div>
            {profitOf(d) !== null && d.state !== 'cancelled' && (
              <div>
                <dt>Farqi</dt>
                <dd>{money(profitOf(d)!)}</dd>
              </div>
            )}
            <div>
              <dt>Hisobga yozilgani</dt>
              <dd>
                {d.money.length
                  ? d.money
                      .map(
                        (m) =>
                          `${m.kind === 'income' ? 'Tushum' : 'Qaytarish'} № ${m.no} (${m.method === 'cash' ? 'naqd' : m.op})`,
                      )
                      .join(', ')
                  : 'Hali yo‘q'}
              </dd>
            </div>
          </dl>
          <details className="svc-details">
            <summary>Tarix · {d.log.length}</summary>
            <ul className="fn-rows is-plain">
              {d.log.map((l, i) => (
                <li key={i}>
                  <span className="fn-row-main">
                    <b>{NAME[l.state]}</b>
                    <small>
                      {timeText(l.at)}
                      {l.by && ' · ' + l.by} · narx {money(l.price)} · tannarx{' '}
                      {l.cost === null ? 'yozilmagan' : money(l.cost)}
                    </small>
                    {l.note && <small>{l.note}</small>}
                  </span>
                </li>
              ))}
            </ul>
          </details>
          {d === live && (
            <div className="ad-actions">
              {d.state === 'agreed' && (
                <>
                  <Button onClick={() => setMode('hand')} disabled={d.cost === null}>
                    Topshirildi
                  </Button>
                  <Button variant="outline" onClick={() => setMode('edit')}>
                    {d.cost === null ? 'Tannarxni yozish' : 'Narxni o‘zgartirish'}
                  </Button>
                </>
              )}
              <Button variant="outline" onClick={() => setMode('cancel')}>
                Bekor qilish
              </Button>
            </div>
          )}
        </article>
      ))}
      {(mode === 'open' || (mode === 'edit' && live)) && (
        <PriceSheet
          c={c}
          deal={mode === 'edit' ? live : undefined}
          buyers={data.buyers}
          act={act}
          onClose={close}
        />
      )}
      {mode === 'hand' && live && <MoneySheet d={live} act={act} onClose={close} />}
      {mode === 'cancel' && live && <MoneySheet d={live} cancel act={act} onClose={close} />}
    </section>
  );
}
type Act = ReturnType<typeof useDo>;
function PriceSheet({
  c,
  deal,
  buyers,
  act,
  onClose,
}: {
  c: DeskCase;
  deal?: DealView;
  buyers: MarketDeals['buyers'];
  act: Act;
  onClose: () => void;
}) {
  const [chat, setChat] = useState('');
  const [price, setPrice] = useState(
    deal ? sumStart(deal.price) : c.pub?.price ? sumInput(String(c.pub.price)) : '',
  );
  const [cost, setCost] = useState(deal && deal.cost !== null ? sumStart(deal.cost) : '');
  const [note, setNote] = useState('');
  const body = {
    price: sumValue(price),
    cost: cost.trim() ? sumValue(cost) : null,
    note: note.trim(),
  };
  return (
    <Sheet title={deal ? 'Savdo narxi' : 'Savdo kelishildi'} onClose={onClose}>
      <form
        className="ad-form"
        onSubmit={(e) => {
          e.preventDefault();
          void act.run(
            deal
              ? { op: 'dealEdit', id: deal.id, v: deal.v, ...body }
              : { op: 'dealOpen', item: c.row.id, v: c.v, chat: chat || null, ...body },
            deal ? 'Saqlandi' : 'Savdo ochildi',
            API,
          );
        }}
      >
        {!deal && (
          <label className="ad-field">
            Xaridor
            <select value={chat} onChange={(e) => setChat(e.target.value)}>
              <option value="">Saytda yozishmagan</option>
              {buyers.map((b) => (
                <option key={b.chat} value={b.chat}>
                  {b.name}
                </option>
              ))}
            </select>
            <small>Tanlangan xaridor suhbatda faqat holat va narxni ko‘radi.</small>
          </label>
        )}
        <label className="ad-field">
          Sotuv narxi (so‘m)
          <input
            required
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(sumInput(e.target.value))}
          />
        </label>
        <label className="ad-field">
          Tannarx (so‘m)
          <input
            inputMode="decimal"
            value={cost}
            onChange={(e) => setCost(sumInput(e.target.value))}
          />
          <small>
            Sizga qanchaga tushgani. Xaridorga ko‘rinmaydi. Topshirishdan oldin yozish shart.
          </small>
        </label>
        <label className="ad-field">
          Izoh (ixtiyoriy, ichki)
          <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </label>
        <Fault text={act.error} />
        <div className="ad-actions">
          <Button disabled={act.busy || sumValue(price) <= 0}>Saqlash</Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Yopish
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
/** «Topshirildi» — tushum, topshirilgandan keyingi «Bekor qilish» — qaytarish yozuvi. */
function MoneySheet({
  d,
  cancel,
  act,
  onClose,
}: {
  d: DealView;
  cancel?: boolean;
  act: Act;
  onClose: () => void;
}) {
  const [method, setMethod] = useState<'bank' | 'cash'>('cash');
  const [f, setF] = useState<Facts>(() => newFacts(d.price));
  const [reason, setReason] = useState('');
  const pays = !cancel || d.state === 'handed';
  const { amount, ...rest } = factsBody(f);
  const ready =
    (!pays ||
      (f.checked && !!f.date && !!f.time && (method === 'cash' || f.opRef.trim().length > 2))) &&
    (!cancel || reason.trim().length > 2);
  return (
    <Sheet title={cancel ? 'Savdoni bekor qilish' : 'Topshirildi'} onClose={onClose}>
      <form
        className="ad-form"
        onSubmit={(e) => {
          e.preventDefault();
          const at = { id: d.id, v: d.v };
          void act.run(
            cancel
              ? {
                  op: 'dealCancel',
                  ...at,
                  reason: reason.trim(),
                  back: pays ? { ...rest, method } : null,
                }
              : { op: 'dealHand', ...at, amount, ...rest, method },
            cancel ? 'Savdo bekor qilindi' : 'Tushum yozildi',
            API,
          );
        }}
      >
        <p className="pw-note">
          {!cancel
            ? 'Mahsulot topshirildi va pul olindi. Hisobga bitta tushum yoziladi, e’lon «Sotilgan» bo‘ladi.'
            : pays
              ? `Asl tushum tarixda qoladi, yoniga ${money(d.price)} qaytarish yoziladi. E’lon arxivga o‘tadi.`
              : 'Tushum yozilmagan, shuning uchun hisob o‘zgarmaydi. E’lon saytda qoladi.'}
        </p>
        {cancel && (
          <label className="ad-field">
            Sababi
            <input
              required
              value={reason}
              maxLength={300}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        )}
        {pays && (
          <>
            <label className="ad-field">
              {cancel ? 'Pul qanday qaytarildi' : 'Pul qanday olindi'}
              <select value={method} onChange={(e) => setMethod(e.target.value as 'bank' | 'cash')}>
                <option value="cash">Naqd, qo‘lma-qo‘l</option>
                <option value="bank">Bank o‘tkazmasi</option>
              </select>
            </label>
            <BankFacts
              value={f}
              onChange={setF}
              cash={method === 'cash'}
              amountText={cancel ? 'Qaytarilgan summa (so‘m)' : 'Olingan summa (so‘m)'}
              checkText={cancel ? 'Pul qaytarilganini tekshirdim' : 'Pul olinganini tekshirdim'}
            />
          </>
        )}
        <Fault text={act.error} />
        <div className="ad-actions">
          <Button disabled={act.busy || !ready}>
            {cancel ? 'Savdoni bekor qilish' : 'Tasdiqlash'}
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Yopish
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
