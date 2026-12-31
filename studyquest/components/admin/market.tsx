'use client';
import { useState, type FormEvent } from 'react';
import { ArrowLeft, Handshake, ScrollText } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { Pic, priceOf, useSellers } from '../market/common';
import { RulesList } from '../market/rules';
import { actionText, Fault, nameActions, useDo } from './finance/common';
import { DealBox, DealsPage } from './market-deals';
import { Confirm, LoadFail, Sheet, timeText, useAdminData } from './kit';
import { marketNames, reasonNames } from '@/lib/market-text';
import type { Say } from '@/lib/passport-text';
import type { Lang } from '@/lib/types';
import {
  BAN_DAYS,
  REASONS,
  SEEN as CHECKS,
  type AppealCase,
  type Complaint,
  type Decision,
  type DeskCase,
  type DeskItem,
  type MarketData,
  type MarketDesk as DeskData,
  type Place,
  type Reason,
  type ReportCase,
  type ReportRow,
  type ReportsDesk,
  type RulesDesk,
  type SellerFacts,
  type Seen,
} from '@/lib/market';

/* 👮 20: moderator bo'limi — «Bozor e'lonlari» (#ishlar/bozor) va «Shikoyat va e'tirozlar» (#ishlar/bozor-shikoyat).
   Kim nimani hal qila olishi serverda tekshiriladi (lib/server/market/desk.ts). Matnlar o'zbekcha: bo'lim xodimlarga. */
nameActions({
  'market.submitted': 'Tekshiruvga yuborildi',
  'market.withdrawn': 'Egasi qaytarib oldi',
  'market.updated': 'Narx yoki hudud yangilandi',
  'market.approved': 'Saytga chiqarildi',
  'market.rejected': 'Tuzatishga qaytarildi',
  'market.removed': 'Saytdan olindi',
  'market.sold': 'Sotildi',
  'market.archived': 'Arxivga olindi',
  'market.terms': 'Savdo shartlari tasdiqlandi',
  'market.deal_agreed': 'Savdo kelishildi',
  'market.deal_edited': 'Savdo narxi yoki tannarxi o‘zgardi',
  'market.deal_handed': 'Topshirildi, tushum yozildi',
  'market.deal_cancelled': 'Savdo bekor qilindi',
  'market.appealed': 'E’tiroz bildirildi',
  'market.appeal_granted': 'E’tiroz qabul qilindi',
  'market.appeal_denied': 'E’tiroz rad etildi',
  'market.banned': 'Foydalanuvchi cheklandi',
  'market.lifted': 'Cheklov bekor qilindi',
  'market.chat_read': 'Suhbat o‘qildi',
  'market.report_acted': 'Shikoyat bo‘yicha chora ko‘rildi',
  'market.report_kept': 'Shikoyat: qoidabuzarlik topilmadi',
  'market.rules': 'Qoidalar tasdiqlandi',
});
const API = '/api/market';
const uz: Say = (v, _en, _ru, _key, vars) =>
  v.replace(/\{(\w+)\}/g, (_, k: string) => String(vars?.[k] ?? ''));
const N = marketNames(uz);
const WHY = reasonNames(uz);
const PLACE: Record<Place, [string, string]> = {
  none: ['', ''],
  live: ['Saytda', 'live'],
  sold: ['Sotilgan', 'open'],
  archive: ['Arxivda', ''],
  removed: ['Saytdan olingan', 'rejected'],
};
const SEEN: Record<Seen, string> = {
  allowed: 'Sotish mumkin bo‘lgan narsa, taqiq ro‘yxatida yo‘q',
  private: 'Matn va rasmda telefon, manzil, hujjat yoki odam yuzi yo‘q',
  rights: 'Rasm va asar o‘ziniki yoki sotishga ruxsati bor',
  graded: 'Tayyor kurs ishi, test yoki imtihon javobi emas',
  clear: 'Nomi, tavsifi va rasmi bir narsa haqida, aldamchi va’da yo‘q',
};
const KIND: Record<Decision['kind'], string> = {
  reject: 'Tuzatishga qaytarilgan',
  remove: 'Saytdan olingan',
  ban: 'Cheklangan',
};
const Badges = ({ r }: { r: Pick<DeskItem, 'stage' | 'place'> }) => (
  <span className="gd-badges">
    {r.stage === 'review' && <em className="px-badge is-wait">Tekshiruvda</em>}
    {PLACE[r.place][0] && (
      <em className={'px-badge is-' + PLACE[r.place][1]}>{PLACE[r.place][0]}</em>
    )}
  </span>
);
const Wait = () => <p className="muted">Yuklanmoqda…</p>;
const Back = ({ to, children }: { to: string; children: string }) => (
  <a className="cb-back" href={to}>
    <ArrowLeft size={16} aria-hidden="true" /> {children}
  </a>
);

/* ---------- 📋 e'lonlar ---------- */
export function MarketDesk({ initial = '' }: { initial?: string }) {
  if (initial === 'savdolar') return <DealsPage />;
  if (initial === 'qoidalar') return <RulesPage />;
  return initial ? <CasePage id={initial} /> : <Desk />;
}
const LISTS = [
  ['review', 'Tekshiruvda'],
  ['live', 'Saytda'],
  ['removed', 'Olingan'],
] as const;
function Desk() {
  const { all } = useSellers();
  const { data: me } = useApp();
  const [list, setList] = useState<(typeof LISTS)[number][0]>('review');
  const [q, setQ] = useState('');
  const [find, setFind] = useState('');
  const { data, error, busy, load } = useAdminData<DeskData>(
    API + '?view=desk&list=' + list + (find ? '&q=' + encodeURIComponent(find) : ''),
  );
  return (
    <div className="gd">
      <div className="gd-top">
        <small>
          {all
            ? 'E’lon saytga faqat moderator tasdiqlagach chiqadi. Pul, komissiya va yetkazib berish bu bo‘limda yo‘q.'
            : 'Mahsulotni faqat administrator qo‘yadi va sayt sotadi. Har bir e’lon saytga chiqishidan oldin shu yerda tekshiriladi.'}
        </small>
        {me?.finance && (
          <Button asChild variant="outline">
            <a href="#ishlar/bozor/savdolar">
              <Handshake size={17} aria-hidden="true" /> Savdolar
            </a>
          </Button>
        )}
        <Button asChild variant="outline">
          <a href="#ishlar/bozor/qoidalar">
            <ScrollText size={17} aria-hidden="true" /> Marketplace qoidalari
          </a>
        </Button>
      </div>
      {data && !data.rules.ok && (
        <p className="fn-warn" role="status">
          {data.rules.changed
            ? 'Qoidalar matni o‘zgargan. Bosh administrator yangi matnni tasdiqlamaguncha e’lon nashr qilinmaydi.'
            : 'Marketplace qoidalari hali tasdiqlanmagan. Bosh administrator tasdiqlamaguncha e’lon nashr qilinmaydi.'}{' '}
          <a href="#ishlar/bozor/qoidalar">Qoidalarni ochish</a>
        </p>
      )}
      <div className="fn-seg" role="group" aria-label="Holati">
        {LISTS.map(([k, name]) => (
          <button
            key={k}
            type="button"
            className={list === k ? 'on' : ''}
            aria-pressed={list === k}
            onClick={() => setList(k)}
          >
            {name}
          </button>
        ))}
      </div>
      {list !== 'review' && (
        <form
          className="ad-search"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            setFind(q.trim());
          }}
        >
          <input
            type="search"
            value={q}
            maxLength={80}
            aria-label="E’lon nomi"
            placeholder="E’lon nomi"
            onChange={(e) => {
              setQ(e.target.value);
              if (!e.target.value) setFind('');
            }}
          />
          <Button variant="outline">Qidirish</Button>
        </form>
      )}
      {!data ? (
        error ? (
          <LoadFail detail={error.message} retry={load} busy={!!busy} />
        ) : (
          <Wait />
        )
      ) : data.list.length ? (
        <ul className="fn-rows">
          {data.list.map((r) => (
            <li key={r.id}>
              <a href={'#ishlar/bozor/' + r.id}>
                <Pic id={r.pic} alt="" />
                <span className="fn-row-main">
                  <b>{r.title}</b>
                  <span>{[N.form[r.form], N.cat[r.cat], r.seller].join(' · ')}</span>
                  <small>
                    {timeText(r.at)}
                    {r.again && ' · oldin qaror chiqqan'}
                  </small>
                  {r.reports > 0 && (
                    <small className="fn-diff">Ochiq shikoyat: {r.reports} ta</small>
                  )}
                </span>
                <span className="fn-row-side">
                  <Badges r={r} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="fn-empty">
          {list === 'review' ? 'Tekshiruv kutayotgan e’lon yo‘q.' : 'Bu yerda e’lon yo‘q.'}
        </p>
      )}
    </div>
  );
}

/* ---------- 🗂 bitta e'lon ---------- */
function CasePage({ id }: { id: string }) {
  const { data, error, busy, load } = useAdminData<DeskCase>(
    API + '?view=case&id=' + encodeURIComponent(id),
  );
  if (!data)
    return error ? (
      <LoadFail
        text={error.status === 404 ? 'Bu e’lon topilmadi yoki egasi qaytarib olgan' : undefined}
        detail={error.status === 404 ? undefined : error.message}
        retry={load}
        busy={!!busy}
      />
    ) : (
      <Wait />
    );
  return <Case key={data.v} c={data} reload={load} />;
}
type Mode = '' | 'approve' | 'reject' | 'remove' | 'lift';
function Case({ c, reload }: { c: DeskCase; reload: () => Promise<void> }) {
  const { data: me } = useApp();
  const [mode, setMode] = useState<Mode>('');
  const act = useDo(async () => {
    setMode('');
    await reload();
  });
  const { row: r } = c;
  const mine = c.own && !c.admin;
  const base = { id: r.id, v: c.v };
  const old = c.pub && r.stage === 'review' ? c.pub : null;
  return (
    <article className="fn-claim panel" data-testid="market-case">
      <Back to="#ishlar/bozor">Hamma e’lonlar</Back>
      <header>
        <span>
          <small>{[N.form[r.form], N.cat[r.cat]].join(' · ')}</small>
          <h2>{r.title}</h2>
        </span>
        <Badges r={r} />
      </header>
      {c.report && (
        <p className="fn-warn">
          Bu e’longa shikoyat bor.{' '}
          <a href={'#ishlar/bozor-shikoyat/' + c.report}>Shikoyatni ochish</a>
        </p>
      )}
      {!c.open && r.stage === 'review' && (
        <p className="fn-warn">
          Qoidalar tasdiqlanmagan: hozircha faqat tuzatishga qaytarish mumkin.
        </p>
      )}
      {old && <p className="ta-term">Saytda eski nusxa turibdi. Farqi ajratib ko‘rsatilgan.</p>}
      {c.hints.length > 0 && (
        <p className="fn-warn">
          Diqqat bilan o‘qing: {c.hints.map((h) => `«${h.word}» (${WHY[h.rule]})`).join(', ')}. Bu
          faqat so‘zga qarab ishora, qarorni siz chiqarasiz.
        </p>
      )}
      <Pics pics={c.data.pics} title={r.title} old={old?.pics} />
      <Data g={c.data} old={old} />
      <Seller s={c.seller} />
      {c.seller.ban && (
        <Button size="sm" variant="outline" className="mk-lift" onClick={() => setMode('lift')}>
          Cheklovni bekor qilish
        </Button>
      )}
      <Decisions list={c.decisions} />
      <Fault text={act.error} />
      {mine ? (
        <p className="muted">Bu e’lon sizniki. Uni boshqa moderator ko‘radi.</p>
      ) : (
        <div className="ad-actions">
          {r.stage === 'review' && (
            <>
              {c.open && !c.seller.ban && (
                <Button onClick={() => setMode('approve')}>Tasdiqlash</Button>
              )}
              <Button variant="outline" onClick={() => setMode('reject')}>
                Tuzatishga qaytarish
              </Button>
            </>
          )}
          {(r.place === 'live' || r.place === 'sold') && (
            <Button variant="outline" onClick={() => setMode('remove')}>
              Saytdan olish
            </Button>
          )}
        </div>
      )}
      {me?.finance && r.place !== 'none' && <DealBox c={c} onDone={reload} />}
      <Log rows={c.log} />
      {mode === 'approve' && (
        <ApproveSheet
          own={c.own}
          busy={act.busy}
          error={act.error}
          onClose={() => setMode('')}
          onYes={(seen, self) =>
            void act.run({ op: 'approve', ...base, seen, self }, 'Saytga chiqdi', API)
          }
        />
      )}
      {(mode === 'reject' || mode === 'remove') && (
        <ReasonSheet
          title={mode === 'reject' ? 'Tuzatishga qaytarish' : 'Saytdan olish'}
          text={
            mode === 'reject'
              ? 'Sababi va izohni sotuvchi ko‘radi, tuzatib qayta yuboradi yoki e’tiroz bildiradi.'
              : 'E’lon ro‘yxat va qidiruvdan darhol ketadi, suhbatlar yopiladi. Sababini sotuvchi ko‘radi.'
          }
          yes={mode === 'reject' ? 'Qaytarish' : 'Saytdan olish'}
          danger={mode === 'remove'}
          own={c.own}
          busy={act.busy}
          error={act.error}
          onClose={() => setMode('')}
          onYes={(reason, note, self) =>
            void act.run(
              { op: mode, ...base, reason, note, self },
              mode === 'reject' ? 'Qaytarildi' : 'Saytdan olindi',
              API,
            )
          }
        />
      )}
      {mode === 'lift' && c.seller.ban && (
        <LiftSheet ban={c.seller.ban} own={c.own} act={act} onClose={() => setMode('')} />
      )}
    </article>
  );
}
const Pics = ({ pics, title, old }: { pics: string[]; title: string; old?: string[] }) => (
  <div className="mk-desk-pics">
    {pics.map((p, i) => (
      <a
        key={p}
        href={API + '/pic/' + p}
        target="_blank"
        rel="noreferrer"
        aria-label={`${title}: ${i + 1}-rasm`}
        className={old && !old.includes(p) ? 'is-new' : ''}
      >
        <Pic id={p} alt="" />
      </a>
    ))}
  </div>
);
function Data({ g, old }: { g: MarketData; old?: MarketData | null }) {
  const rows = (x: MarketData): [string, string][] => [
    ['Nomi', x.title],
    ['Tavsif', x.about],
    ['Narxi', priceOf(x.price, 'uz')],
    ['Turi', N.form[x.form] + ', ' + N.cat[x.cat]],
    ['Holati', N.cond[x.cond]],
    ['Fayl', x.format],
    ['Hudud', x.area ? N.area[x.area] : ''],
    ['Topshirish', x.ship.map((s) => N.ship[s]).join(', ')],
    ['Kimniki', x.origin ? N.origin[x.origin] : ''],
    ['Foydalanish huquqi', N.rights[x.rights]],
  ];
  const was = old ? rows(old) : [];
  return (
    <dl className="gd-mini">
      {rows(g).map(([k, v], i) => {
        const before = old ? was[i][1] : v;
        return v || before ? (
          <div key={k} className={before !== v ? 'is-new' : ''}>
            <dt>{k}</dt>
            <dd>
              {before !== v && before && <del>{before}</del>}
              {v || '—'}
            </dd>
          </div>
        ) : null;
      })}
    </dl>
  );
}
const Seller = ({ s, name = 'Sotuvchi' }: { s: SellerFacts; name?: string }) => (
  <p className="muted">
    {name}: <b>{s.name}</b>
    {s.since > 0 && <> · ro‘yxatdan o‘tgan: {timeText(s.since)}</>} · saytda: {s.live} · sotgan:{' '}
    {s.sold} · olib tashlangan: {s.removed}
    {s.ban && (
      <span className="fn-diff">
        {' '}
        · cheklangan ({s.ban.until ? timeText(s.ban.until) + ' gacha' : 'muddatsiz'})
      </span>
    )}
  </p>
);
const DecisionText = ({ d }: { d: Decision }) => (
  <>
    <b>
      {KIND[d.kind]}: {WHY[d.reason]}
    </b>
    <small>
      {timeText(d.at)}
      {d.kind === 'ban' && ' · ' + (d.until ? timeText(d.until) + ' gacha' : 'muddatsiz')}
    </small>
    {d.note && <span>{d.note}</span>}
    {d.appeal && (
      <span>
        E’tiroz (
        {d.appeal.state === 'open'
          ? 'ochiq'
          : d.appeal.state === 'granted'
            ? 'qabul qilingan'
            : 'rad etilgan'}
        ): {d.appeal.text}
        {d.appeal.answer && ' — Javob: ' + d.appeal.answer}
      </span>
    )}
  </>
);
const Decisions = ({ list }: { list: Decision[] }) =>
  list.length ? (
    <details className="fn-ops">
      <summary>Oldingi qarorlar: {list.length} ta</summary>
      <ul className="fn-log">
        {list.map((d) => (
          <li key={d.id}>
            <DecisionText d={d} />
          </li>
        ))}
      </ul>
    </details>
  ) : null;
const Log = ({ rows }: { rows: DeskCase['log'] }) =>
  rows.length ? (
    <details className="fn-ops">
      <summary>E’lon tarixi</summary>
      <ul className="fn-log">
        {rows.map((x, i) => (
          <li key={i}>
            <b>{actionText(x.action)}</b>
            <small>
              {x.by} · {timeText(x.at)}
            </small>
            {x.reason && <span>{x.reason}</span>}
          </li>
        ))}
      </ul>
    </details>
  ) : null;

/* ---------- ✅ oynalar ---------- */
const Self = ({ on, set, text }: { on: boolean; set: (v: boolean) => void; text: string }) => (
  <label className="fn-check">
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
    <span>
      {text}
      <small>Ikkinchi odam ko‘rgani ishonchliroq. Bu belgi tarixda qoladi.</small>
    </span>
  </label>
);
const SELF = 'Bu o‘zimga oid, lekin boshqa moderator yo‘q';
function ApproveSheet({
  own,
  busy,
  error,
  onClose,
  onYes,
}: {
  own: boolean;
  busy: boolean;
  error: string;
  onClose: () => void;
  onYes: (seen: Seen[], self: boolean) => void;
}) {
  const [seen, setSeen] = useState<Seen[]>([]);
  const [self, setSelf] = useState(false);
  return (
    <Sheet title="E’lonni tasdiqlash" onClose={onClose}>
      <form
        className="fn-form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onYes(seen, self);
        }}
      >
        <p className="ad-text">
          Matnni o‘qib, har bir rasmni katta holda ko‘ring. Biri to‘g‘ri kelmasa, tuzatishga
          qaytaring.
        </p>
        <div className="gd-seen">
          {CHECKS.map((k) => (
            <label key={k} className="fn-check">
              <input
                type="checkbox"
                checked={seen.includes(k)}
                onChange={(e) =>
                  setSeen(e.target.checked ? [...seen, k] : seen.filter((x) => x !== k))
                }
              />
              <span>{SEEN[k]}</span>
            </label>
          ))}
          {own && <Self on={self} set={setSelf} text="E’lon o‘zimniki va o‘zim tasdiqlayapman" />}
        </div>
        <Fault text={error} />
        <div className="ad-actions">
          <Button disabled={busy || seen.length < CHECKS.length || (own && !self)}>
            Saytga chiqarish
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
const ReasonPick = ({
  value,
  set,
  list = REASONS,
}: {
  value: Reason | '';
  set: (r: Reason) => void;
  list?: readonly Reason[];
}) => (
  <label className="ad-field">
    Sababi
    <select required value={value} onChange={(e) => set(e.target.value as Reason)}>
      <option value="" disabled>
        Tanlang
      </option>
      {list.map((r) => (
        <option key={r} value={r}>
          {WHY[r]}
        </option>
      ))}
    </select>
  </label>
);
/** «Sifat» va «Boshqa» sababda nimani tuzatish kerakligi yoziladi. */
const noteNeeded = (r: Reason | '') => r === 'other' || r === 'quality';
function ReasonSheet({
  title,
  text,
  yes,
  danger,
  own,
  busy,
  error,
  onClose,
  onYes,
}: {
  title: string;
  text: string;
  yes: string;
  danger?: boolean;
  own: boolean;
  busy: boolean;
  error: string;
  onClose: () => void;
  onYes: (reason: Reason, note: string, self: boolean) => void;
}) {
  const [reason, setReason] = useState<Reason | ''>('');
  const [note, setNote] = useState('');
  const [self, setSelf] = useState(false);
  const short = noteNeeded(reason) && note.trim().length < 5;
  return (
    <Sheet title={title} onClose={onClose}>
      <form
        className="fn-form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (reason) onYes(reason, note.trim(), self);
        }}
      >
        <p className="ad-text">{text}</p>
        <ReasonPick value={reason} set={setReason} />
        <label className="ad-field">
          {noteNeeded(reason) ? 'Izoh' : 'Izoh (ixtiyoriy)'}
          <textarea
            maxLength={500}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {own && <Self on={self} set={setSelf} text={SELF} />}
        <Fault text={error} />
        <div className="ad-actions">
          <Button
            variant={danger ? 'danger' : 'default'}
            disabled={busy || !reason || short || (own && !self)}
          >
            {yes}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
type Act = ReturnType<typeof useDo>;
function LiftSheet({
  ban,
  own,
  act,
  onClose,
}: {
  ban: Decision;
  own: boolean;
  act: Act;
  onClose: () => void;
}) {
  const [self, setSelf] = useState(false);
  return (
    <Confirm
      title="Cheklov bekor qilinsinmi?"
      text="Foydalanuvchi yana e’lon bera oladi va yoza oladi, saytdagi e’lonlari qayta ko‘rinadi. Unga xabar boradi."
      yes="Bekor qilish"
      no="Yopish"
      busy={act.busy || (own && !self)}
      onClose={onClose}
      onYes={() =>
        void act.run({ op: 'lift', id: ban.id, v: ban.v, self }, 'Cheklov bekor qilindi', API)
      }
    >
      {own && <Self on={self} set={setSelf} text={SELF} />}
      <Fault text={act.error} />
    </Confirm>
  );
}

/* ---------- 📜 qoidalar tasdig'i ---------- */
const LANG: [Lang, string][] = [
  ['uz', 'O‘zbekcha'],
  ['en', 'Inglizcha'],
  ['ru', 'Ruscha'],
];
function RulesPage() {
  const { data, error, busy, load } = useAdminData<RulesDesk>(API + '?view=rules');
  const { all } = useSellers();
  const [lang, setLang] = useState<Lang>('uz');
  const [ask, setAsk] = useState(false);
  const [askTerms, setAskTerms] = useState(false);
  const act = useDo(async () => {
    setAsk(false);
    setAskTerms(false);
    await load();
  });
  if (!data)
    return error ? <LoadFail detail={error.message} retry={load} busy={!!busy} /> : <Wait />;
  return (
    <div className="gd">
      <Back to="#ishlar/bozor">Hamma e’lonlar</Back>
      <p className={data.ok ? 'ta-term' : 'fn-warn'} role="status">
        {data.ok
          ? `Qoidalar tasdiqlangan: ${timeText(data.at!)}. Matn o‘zgarsa, tasdiq bekor bo‘ladi va qayta so‘raladi.`
          : data.changed
            ? 'Tasdiqlangandan keyin matn o‘zgargan. Yangisi tasdiqlanmaguncha e’lon nashr qilinmaydi. Saytda turganlari qoladi.'
            : 'Bu — loyiha. Bosh administrator tasdiqlamaguncha birorta e’lon nashr qilinmaydi.'}
      </p>
      <p className="muted">
        Matnni «Dizayn va kontent» → «Marketplace» → «Marketplace qoidalari»da o‘zgartirasiz.
        Tasdiqlashdan oldin uchala tilini o‘qing.
      </p>
      <div className="fn-seg" role="group" aria-label="Til">
        {LANG.map(([k, name]) => (
          <button
            key={k}
            type="button"
            className={lang === k ? 'on' : ''}
            aria-pressed={lang === k}
            onClick={() => setLang(k)}
          >
            {name}
          </button>
        ))}
      </div>
      <div lang={lang}>
        <RulesList list={data.texts[lang]} />
      </div>
      <Fault text={act.error} />
      {!data.ok && (
        <div className="ad-actions">
          <Button disabled={!data.chief || act.busy} onClick={() => setAsk(true)}>
            Qoidalarni tasdiqlash
          </Button>
          {!data.chief && <small className="muted">Faqat bosh administrator tasdiqlaydi.</small>}
        </div>
      )}
      {!all && (
        <section className="fn-split" aria-labelledby="mk-terms-desk">
          <h3 id="mk-terms-desk">Savdo shartlari: yetkazib berish, nuqson, murojaat, qaytarish</h3>
          <p className={data.terms.ok ? 'ta-term' : 'fn-warn'} role="status">
            {data.terms.ok
              ? `Shartlar tasdiqlangan: ${timeText(data.terms.at!)}. Xaridor shu matnni ko‘radi.`
              : data.terms.changed
                ? 'Matn o‘zgargan. Yangisi tasdiqlanmaguncha xaridor avvalgi tasdiqlangan nusxani ko‘radi.'
                : 'Bu — qoralama, xaridorga ko‘rinmaydi. Avval o‘qing, yuristga ko‘rsating, keyin tasdiqlang.'}
          </p>
          {data.terms.blanks && (
            <p className="muted">
              Kvadrat qavsdagi joylar to‘ldirilmagan. «Dizayn va kontent» → «Marketplace» → «Savdo
              shartlari»da uchala tilda yozing. Unga qadar tasdiqlab bo‘lmaydi.
            </p>
          )}
          <div lang={lang}>
            <RulesList list={data.terms.texts[lang]} />
          </div>
          {!data.terms.ok && (
            <div className="ad-actions">
              <Button
                disabled={!data.chief || data.terms.blanks || act.busy}
                onClick={() => setAskTerms(true)}
              >
                Shartlarni tasdiqlash
              </Button>
              {!data.chief && (
                <small className="muted">Faqat bosh administrator tasdiqlaydi.</small>
              )}
            </div>
          )}
        </section>
      )}
      {askTerms && (
        <Confirm
          title="Savdo shartlari tasdiqlansinmi?"
          text="Shundan keyin xaridor shu matnni «Qoidalar» sahifasida, xariddan oldin ko‘radi."
          yes="Tasdiqlash"
          busy={act.busy}
          onClose={() => setAskTerms(false)}
          onYes={() =>
            void act.run({ op: 'terms', hash: data.terms.hash }, 'Shartlar tasdiqlandi', API)
          }
        />
      )}
      {ask && (
        <Confirm
          title="Qoidalar tasdiqlansinmi?"
          text={
            all
              ? 'Shundan keyin foydalanuvchilar e’lonni tekshiruvga yuboradi, moderator tasdiqlagani saytga chiqadi.'
              : 'Shundan keyin administrator qo‘ygan mahsulotlarni saytga chiqarish mumkin bo‘ladi.'
          }
          yes="Tasdiqlash"
          busy={act.busy}
          onClose={() => setAsk(false)}
          onYes={() => void act.run({ op: 'rules', hash: data.hash }, 'Qoidalar tasdiqlandi', API)}
        />
      )}
    </div>
  );
}

/* ---------- 🚩 shikoyat va e'tirozlar ---------- */
export function MarketReports({ initial = '' }: { initial?: string }) {
  if (initial.startsWith('mr_')) return <ReportPage id={initial} />;
  if (initial.startsWith('md_')) return <AppealPage id={initial} />;
  return <Reports />;
}
const TABS = [
  ['reports', 'Shikoyatlar'],
  ['appeals', 'E’tirozlar'],
  ['done', 'Hal qilingan'],
] as const;
const RESULT: Record<ReportRow['state'], [string, string]> = {
  open: ['Ochiq', 'wait'],
  kept: ['Qoidabuzarlik yo‘q', ''],
  acted: ['Chora ko‘rildi', 'live'],
};
function Reports() {
  const { data, error, busy, load } = useAdminData<ReportsDesk>(API + '?view=reports');
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('reports');
  if (!data)
    return error ? <LoadFail detail={error.message} retry={load} busy={!!busy} /> : <Wait />;
  const reports = tab === 'done' ? data.done : data.reports;
  return (
    <div className="gd">
      <div className="fn-seg" role="group" aria-label="Turi">
        {TABS.map(([k, name]) => (
          <button
            key={k}
            type="button"
            className={tab === k ? 'on' : ''}
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
          >
            {name} {k !== 'done' && data[k].length > 0 && <>&nbsp;({data[k].length})</>}
          </button>
        ))}
      </div>
      {tab === 'appeals' ? (
        data.appeals.length ? (
          <ul className="fn-rows">
            {data.appeals.map((x) => (
              <li key={x.decision.id}>
                <a href={'#ishlar/bozor-shikoyat/' + x.decision.id}>
                  <span className="fn-row-main">
                    <b>{x.title || x.who}</b>
                    <span>
                      {KIND[x.decision.kind]}: {WHY[x.decision.reason]}
                    </span>
                    <small>
                      {x.who} · {timeText(x.decision.appeal?.at || x.decision.at)}
                    </small>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="fn-empty">Javob kutayotgan e’tiroz yo‘q.</p>
        )
      ) : reports.length ? (
        <ul className="fn-rows">
          {reports.map((r) => (
            <li key={r.id}>
              <a href={'#ishlar/bozor-shikoyat/' + r.id}>
                <span className="fn-row-main">
                  <b>{WHY[r.reason]}</b>
                  <span>
                    {r.chat ? 'Suhbat' : 'E’lon'}: {r.item.title}
                  </span>
                  <small>
                    {timeText(r.at)}
                    {r.n > 1 && ` · ${r.n} kishi shikoyat qilgan`}
                  </small>
                </span>
                {r.state !== 'open' && (
                  <span className="fn-row-side">
                    <em className={'px-badge is-' + RESULT[r.state][1]}>{RESULT[r.state][0]}</em>
                  </span>
                )}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="fn-empty">
          {tab === 'done' ? 'Hal qilingan shikoyat yo‘q.' : 'Ochiq shikoyat yo‘q.'}
        </p>
      )}
    </div>
  );
}
const AllReports = () => <Back to="#ishlar/bozor-shikoyat">Shikoyat va e’tirozlar</Back>;
function ReportPage({ id }: { id: string }) {
  const { data, error, busy, load } = useAdminData<ReportCase>(
    API + '?view=report&id=' + encodeURIComponent(id),
  );
  if (!data)
    return error ? (
      <LoadFail
        text={error.status === 404 ? 'Bu shikoyat topilmadi' : undefined}
        detail={error.status === 404 ? undefined : error.message}
        retry={load}
        busy={!!busy}
      />
    ) : (
      <Wait />
    );
  return <Report key={data.v + data.row.state} c={data} reload={load} />;
}
const SIDE = { seller: 'Sotuvchi', buyer: 'Xaridor' } as const;
function Report({ c, reload }: { c: ReportCase; reload: () => Promise<void> }) {
  const [judge, setJudge] = useState(false);
  const act = useDo(async () => {
    setJudge(false);
    await reload();
  });
  const { row: r } = c;
  const name = SIDE[c.about.side];
  return (
    <article className="fn-claim panel" data-testid="market-report">
      <AllReports />
      <header>
        <span>
          <small>{r.chat ? 'Suhbat haqida' : 'E’lon haqida'}</small>
          <h2>{WHY[r.reason]}</h2>
        </span>
        <em className={'px-badge is-' + RESULT[r.state][1]}>{RESULT[r.state][0]}</em>
      </header>
      <ul className="fn-log">
        {c.texts.map((t, i) => (
          <li key={i}>
            <b>{WHY[t.reason]}</b>
            <small>
              {t.by} · {timeText(t.at)}
            </small>
            {t.text && <span>{t.text}</span>}
          </li>
        ))}
      </ul>
      <h3>
        <a href={'#ishlar/bozor/' + r.item.id}>{r.item.title}</a>
      </h3>
      {!r.chat && (
        <>
          <Pics pics={c.data.pics} title={r.item.title} />
          <Data g={c.data} />
        </>
      )}
      <Seller s={c.about} name={name} />
      {c.messages && (
        <details className="fn-ops" open>
          <summary>Shikoyatgacha bo‘lgan xabarlar: {c.messages.length} ta</summary>
          <p className="muted">
            Bu suhbatni ochganingiz tarixga yozildi. Boshqa joyga ko‘chirmang.
          </p>
          <ul className="fn-log">
            {c.messages.map((m, i) => (
              <li key={i}>
                <b>{SIDE[m.by]}</b>
                <small>{timeText(m.at)}</small>
                <span className="mk-said">{m.text}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {c.answer && <p className="ta-term">Qaror izohi: {c.answer}</p>}
      <Fault text={act.error} />
      {r.state === 'open' &&
        (c.own && !c.admin ? (
          <p className="muted">Bu shikoyat o‘zingizga oid. Uni boshqa moderator ko‘radi.</p>
        ) : (
          <div className="ad-actions">
            <Button onClick={() => setJudge(true)}>Qaror chiqarish</Button>
          </div>
        ))}
      {judge && (
        <JudgeSheet
          c={c}
          who={name.toLowerCase()}
          busy={act.busy}
          error={act.error}
          onClose={() => setJudge(false)}
          onYes={(x) => void act.run({ op: 'judge', id: r.id, v: c.v, ...x }, 'Qaror yozildi', API)}
        />
      )}
    </article>
  );
}
const asReason = (c: Complaint): Reason =>
  (REASONS as readonly string[]).includes(c) ? (c as Reason) : 'other';
function JudgeSheet({
  c,
  who,
  busy,
  error,
  onClose,
  onYes,
}: {
  c: ReportCase;
  who: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onYes: (x: {
    remove: boolean;
    ban: (typeof BAN_DAYS)[number] | null;
    reason: Reason;
    note: string;
    self: boolean;
  }) => void;
}) {
  const [remove, setRemove] = useState(false);
  const [ban, setBan] = useState<(typeof BAN_DAYS)[number] | null>(null);
  const [reason, setReason] = useState<Reason>(asReason(c.row.reason));
  const [note, setNote] = useState('');
  const [self, setSelf] = useState(false);
  const live = c.row.item.place === 'live' || c.row.item.place === 'sold';
  const acts = remove || ban !== null;
  const short = acts && noteNeeded(reason) && note.trim().length < 5;
  return (
    <Sheet title="Qaror" onClose={onClose}>
      <form
        className="fn-form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onYes({ remove, ban, reason, note: note.trim(), self });
        }}
      >
        <p className="ad-text">
          Hech narsa belgilanmasa, «Qoidabuzarlik topilmadi» deb yopiladi. Shikoyat qilganlarga
          natija aytiladi, kim shikoyat qilgani aytilmaydi.
        </p>
        {live && (
          <label className="fn-check">
            <input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} />
            <span>E’lonni saytdan olish</span>
          </label>
        )}
        <label className="ad-field">
          Marketplace’da cheklash ({who})
          <select
            value={ban === null ? '' : String(ban)}
            onChange={(e) =>
              setBan(
                e.target.value === ''
                  ? null
                  : (Number(e.target.value) as (typeof BAN_DAYS)[number]),
              )
            }
          >
            <option value="">Cheklanmasin</option>
            {BAN_DAYS.map((d) => (
              <option key={d} value={d}>
                {d ? d + ' kun' : 'Muddatsiz'}
              </option>
            ))}
          </select>
          <small>
            Cheklangan odam e’lon bera olmaydi va yoza olmaydi. Boshqa bo‘limlar ochiq qoladi.
          </small>
        </label>
        {acts && <ReasonPick value={reason} set={setReason} />}
        <label className="ad-field">
          {acts && noteNeeded(reason) ? 'Izoh' : 'Izoh (ixtiyoriy)'}
          <textarea
            maxLength={500}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {c.own && <Self on={self} set={setSelf} text={SELF} />}
        <Fault text={error} />
        <div className="ad-actions">
          <Button
            variant={acts ? 'danger' : 'default'}
            disabled={busy || short || (c.own && !self)}
          >
            {acts ? 'Chorani qo‘llash' : 'Qoidabuzarlik topilmadi'}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
function AppealPage({ id }: { id: string }) {
  const { data, error, busy, load } = useAdminData<AppealCase>(
    API + '?view=appeal&id=' + encodeURIComponent(id),
  );
  if (!data)
    return error ? (
      <LoadFail
        text={error.status === 404 ? 'Bu e’tiroz topilmadi' : undefined}
        detail={error.status === 404 ? undefined : error.message}
        retry={load}
        busy={!!busy}
      />
    ) : (
      <Wait />
    );
  return <AppealView key={data.v} c={data} reload={load} />;
}
function AppealView({ c, reload }: { c: AppealCase; reload: () => Promise<void> }) {
  const [mode, setMode] = useState<'' | 'yes' | 'no'>('');
  const act = useDo(async () => {
    setMode('');
    await reload();
  });
  const d = c.row.decision;
  return (
    <article className="fn-claim panel" data-testid="market-appeal">
      <AllReports />
      <header>
        <span>
          <small>E’tiroz</small>
          <h2>{c.row.title || c.row.who}</h2>
        </span>
      </header>
      <ul className="fn-log">
        <li>
          <DecisionText d={d} />
          <small>Qarorni chiqargan: {c.by}</small>
        </li>
      </ul>
      {c.data && (
        <>
          <Pics pics={c.data.pics} title={c.row.title} />
          <Data g={c.data} />
        </>
      )}
      <Seller s={c.who} name="Foydalanuvchi" />
      <Fault text={act.error} />
      {d.appeal?.state === 'open' &&
        (c.own && !c.admin ? (
          <p className="muted">
            Bu qaror yoki e’tiroz o‘zingizga oid. Uni boshqa moderator ko‘radi.
          </p>
        ) : (
          <div className="ad-actions">
            <Button onClick={() => setMode('yes')}>E’tirozni qabul qilish</Button>
            <Button variant="outline" onClick={() => setMode('no')}>
              Qarorni qoldirish
            </Button>
          </div>
        ))}
      {mode && (
        <AnswerSheet
          grant={mode === 'yes'}
          kind={d.kind}
          own={c.own}
          busy={act.busy}
          error={act.error}
          onClose={() => setMode('')}
          onYes={(note, self) =>
            void act.run(
              { op: 'answer', id: d.id, v: c.v, grant: mode === 'yes', note, self },
              'Javob yuborildi',
              API,
            )
          }
        />
      )}
    </article>
  );
}
const GRANT: Record<Decision['kind'], string> = {
  reject: 'E’lon tekshiruv navbatiga qaytadi.',
  remove: 'E’lon oldingi holatiga qaytadi.',
  ban: 'Cheklov bekor bo‘ladi.',
};
function AnswerSheet({
  grant,
  kind,
  own,
  busy,
  error,
  onClose,
  onYes,
}: {
  grant: boolean;
  kind: Decision['kind'];
  own: boolean;
  busy: boolean;
  error: string;
  onClose: () => void;
  onYes: (note: string, self: boolean) => void;
}) {
  const [note, setNote] = useState('');
  const [self, setSelf] = useState(false);
  return (
    <Sheet title={grant ? 'E’tirozni qabul qilish' : 'Qarorni qoldirish'} onClose={onClose}>
      <form
        className="fn-form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onYes(note.trim(), self);
        }}
      >
        <p className="ad-text">
          {grant ? GRANT[kind] : 'Qaror o‘z kuchida qoladi.'} Javobingizni foydalanuvchi ko‘radi.
        </p>
        <label className="ad-field">
          Javob
          <textarea
            required
            minLength={5}
            maxLength={500}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {own && <Self on={self} set={setSelf} text={SELF} />}
        <Fault text={error} />
        <div className="ad-actions">
          <Button disabled={busy || note.trim().length < 5 || (own && !self)}>Yuborish</Button>
        </div>
      </form>
    </Sheet>
  );
}
