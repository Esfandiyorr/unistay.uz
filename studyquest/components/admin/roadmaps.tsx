'use client';
import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ClipboardPaste,
  Paperclip,
  Plus,
  Search,
  Send,
  Trash2,
} from 'lucide-react';
import { useApp } from '../provider';
import { navigate } from '../nav';
import { Button } from '../ui/button';
import { useWords } from '../life/common';
import { RoadView } from '../life/roadmaps';
import { PortfolioView } from '../passport/view';
import { Fault } from './finance/common';
import { Confirm, isStale, LoadFail, Sheet, timeText, useAdminData, useSend } from './kit';
import { GOALS, LIFE, TEMPLATES, WEEK_MINUTES, type Goal } from '@/lib/life-plan';
import {
  readRoad,
  ROAD,
  roadGaps,
  roadSteps,
  type Road,
  type RoadDesk,
  type RoadOne,
  type RoadPerson,
  type RoadRow,
  type RoadStage,
  type RoadStep,
} from '@/lib/roadmap';

/* 🗺 «Yo'l xaritalari» (#ishlar/xarita) — administrator yoki «roadmap» vakolati bor xodim. So'rovni o'qiydi, bosqich va
   vazifalarni yozadi, yuboradi. CV faqat odam o'zi biriktirgan bo'lsa ko'rinadi (lib/server/roadmaps.ts). */
const API = '/api/roadmaps/desk';
const HOME = 'ishlar/xarita';
const STATE: Record<RoadRow['state'], string> = {
  open: 'Tuzilmoqda',
  sent: 'Yuborildi, javob kutilmoqda',
  taken: 'Qabul qilindi',
  declined: 'Odam rad etdi',
  refused: 'So‘rov rad etilgan',
  closed: 'Bekor qilingan',
};
export function RoadmapsDesk({ id }: { id: string }) {
  return id ? <One id={id} /> : <List />;
}

function List() {
  const { data, error, load, busy } = useAdminData<RoadDesk>(API);
  const [find, setFind] = useState(false);
  if (!data)
    return error ? (
      <LoadFail detail={error.message} retry={load} busy={!!busy} />
    ) : (
      <p className="muted" role="status">
        Yuklanmoqda…
      </p>
    );
  const part = (title: string, list: RoadRow[], empty?: string) =>
    list.length || empty ? (
      <section className="panel">
        <h2>{title}</h2>
        {list.length ? (
          <ul className="rm-list">
            {list.map((r) => (
              <li key={r.id}>
                <a href={`#${HOME}/${r.id}`}>
                  <b>{r.name}</b>
                  <span>{r.title || (r.asked ? 'Yangi so‘rov' : 'Nomsiz qoralama')}</span>
                  <small>
                    {STATE[r.state]} · {timeText(r.at)}
                    {r.hasCv && (
                      <>
                        {' · '}
                        <Paperclip size={13} aria-hidden="true" /> CV bor
                      </>
                    )}
                  </small>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">{empty}</p>
        )}
      </section>
    ) : null;
  const { list } = data;
  return (
    <div className="rm">
      <div className="ad-actions">
        <Button onClick={() => setFind(true)}>
          <Plus size={16} aria-hidden="true" /> Odam tanlab tuzish
        </Button>
      </div>
      {part(
        'Javob kutayotgan so‘rovlar',
        list.filter((r) => r.asked && r.state === 'open'),
        'Hozir so‘rov yo‘q.',
      )}
      {part(
        'Qoralamalar',
        list.filter((r) => !r.asked && r.state === 'open'),
      )}
      {part(
        'Yuborilgan',
        list.filter((r) => r.state === 'sent'),
      )}
      {part(
        'Yakunlangan',
        list.filter((r) => r.state !== 'open' && r.state !== 'sent'),
      )}
      {find && <Find onClose={() => setFind(false)} />}
    </div>
  );
}

function Find({ onClose }: { onClose: () => void }) {
  const send = useSend();
  const [q, setQ] = useState('');
  const [people, setPeople] = useState<RoadPerson[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await f();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const search = (e: FormEvent) => {
    e.preventDefault();
    void run(async () =>
      setPeople(
        (await send<{ people: RoadPerson[] }>(`${API}?q=${encodeURIComponent(q.trim())}`)).people,
      ),
    );
  };
  return (
    <Sheet title="Kimga tuziladi?" onClose={onClose}>
      <form className="rm-find" onSubmit={search}>
        <label className="ad-field">
          Ism yoki kirish nomi
          <input
            type="search"
            required
            minLength={2}
            maxLength={80}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <Button disabled={busy || q.trim().length < 2}>
          <Search size={16} aria-hidden="true" /> Qidirish
        </Button>
      </form>
      <Fault text={error} />
      {people && !people.length && <p className="muted">Bunday foydalanuvchi topilmadi.</p>}
      {!!people?.length && (
        <ul className="rm-list">
          {people.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const r = await send<{ id: string }>(API, { op: 'start', uid: p.id });
                    navigate(`${HOME}/${r.id}`);
                  })
                }
              >
                <b>{p.name}</b>
                <small>{p.login}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="muted">Odamning CV’si faqat u so‘roviga o‘zi biriktirsa ko‘rinadi.</p>
    </Sheet>
  );
}

const EMPTY: RoadStep = { title: '', ok: '', minutes: 60 };
const WEEKS = [2, 4, 8, 13, 26, 39, 52, 78, 104, 156, 208];
const SIZES = [15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 420, 600];
const withOwn = (list: readonly number[], v: number) =>
  [...new Set([...list, v])].sort((a, b) => a - b);

function One({ id }: { id: string }) {
  const { data, error, load, busy } = useAdminData<RoadOne>(`${API}?id=${encodeURIComponent(id)}`);
  return (
    <div className="rm">
      <a className="cb-back" href={'#' + HOME}>
        <ArrowLeft size={16} aria-hidden="true" /> Hamma yo‘l xaritalari
      </a>
      {data ? (
        <Work key={data.id + data.v} one={data} reload={load} />
      ) : error ? (
        <LoadFail
          text={error.status === 404 ? 'Topilmadi' : undefined}
          detail={error.message}
          retry={load}
          busy={!!busy}
        />
      ) : (
        <p className="muted" role="status">
          Yuklanmoqda…
        </p>
      )}
    </div>
  );
}

function Work({ one, reload }: { one: RoadOne; reload: () => Promise<void> }) {
  const { toast } = useApp();
  const send = useSend();
  const { W, time } = useWords();
  const first: Road = one.road || {
    goal: one.ask?.goal || 'own',
    title: '',
    note: '',
    weeks: 13,
    minutes: one.ask?.minutes || 120,
    stages: [{ title: '', steps: [{ ...EMPTY }] }],
  };
  const [road, setRoad] = useState(first);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ask, setAsk] = useState<null | 'send' | 'refuse' | 'drop' | 'paste' | 'template'>(null);
  const [reason, setReason] = useState('');
  const [text, setText] = useState('');
  const live = one.state === 'open';
  const put = (x: Partial<Road>) => {
    setRoad((r) => ({ ...r, ...x }));
    setDirty(true);
  };
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, [dirty]);
  const run = async (body: object, ok: string, leave = false) => {
    setBusy(true);
    setError('');
    try {
      await send(API, { id: one.id, v: one.v, ...body });
      setDirty(false);
      toast(ok);
      if (leave) navigate(HOME);
      else await reload();
    } catch (e) {
      setAsk(null);
      setError(
        (e as Error).message +
          (isStale(e) ? ' Yozganlaringizni nusxalab oling va sahifani yangilang.' : ''),
      );
    } finally {
      setBusy(false);
    }
  };
  const template = (goal: Goal): RoadStage[] =>
    TEMPLATES[goal].map((s, k) => ({
      title: W.stage[`${goal}-${k + 1}`],
      steps: [
        ...s.steps.map((x, i): RoadStep => {
          const [title, ok] = W.step[`${goal}-${k + 1}-${i + 1}`];
          return { title, ok, minutes: x.minutes };
        }),
        {
          title: W.step[`${goal}-${k + 1}-w`][0],
          ok: W.step[`${goal}-${k + 1}-w`][1],
          minutes: s.weekly.max,
          weekly: true,
        },
      ],
    }));
  const filled = roadSteps(road).some((x) => x.title.trim());
  const replace = (stages: RoadStage[]) => {
    put({ stages });
    setAsk(null);
    setText('');
  };
  const pasted = readRoad(text);
  const gap = roadGaps(road);
  return (
    <>
      <section className="panel rm-ask">
        <header>
          <h2>{one.name}</h2>
          <small>
            {[one.login, STATE[one.state], timeText(one.at)].filter(Boolean).join(' · ')}
          </small>
        </header>
        {one.ask ? (
          <>
            <p className="lf-meta">
              <span>{W.goal[one.ask.goal]}</span>
              <span>Haftasiga {time(one.ask.minutes)}</span>
            </p>
            <p className="rm-text">{one.ask.wish}</p>
            {one.cv ? (
              <details className="rm-cv" open>
                <summary>Biriktirilgan CV nusxasi (aloqa ma’lumotisiz)</summary>
                <PortfolioView p={one.cv} />
              </details>
            ) : (
              <p className="muted">CV biriktirilmagan.</p>
            )}
          </>
        ) : (
          live && <p className="muted">So‘rovsiz tuzilmoqda. Yuborilguncha odam buni ko‘rmaydi.</p>
        )}
        {one.reason && (
          <p className="rm-text">
            <b>Sababi:</b> {one.reason}
          </p>
        )}
        {one.answers && live && (
          <a
            className="lf-link"
            href={`#ishlar/men-haqimda/odamlar/${encodeURIComponent(one.uid)}`}
          >
            «Men haqimda» javoblarini ko‘rish
          </a>
        )}
      </section>
      <Fault text={error} />
      {!live ? (
        one.road && (
          <section className="panel">
            <h2>{one.road.title}</h2>
            {one.road.note && <p className="rm-text">{one.road.note}</p>}
            <RoadView road={one.road} />
            {one.state === 'sent' && (
              <div className="ad-actions">
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => void run({ op: 'recall' }, 'Qaytarib olindi, tahrirlash mumkin')}
                >
                  Qaytarib olib tuzatish
                </Button>
              </div>
            )}
          </section>
        )
      ) : (
        <>
          <section className="panel rm-form">
            <h2>Yo‘l xaritasi</h2>
            <label className="ad-field">
              Nomi
              <input
                value={road.title}
                maxLength={LIFE.title}
                placeholder="Masalan: 6 oyda SMM mutaxassisi"
                onChange={(e) => put({ title: e.target.value })}
              />
            </label>
            <div className="ad-grid">
              <label className="ad-field">
                Maqsad turi
                <select value={road.goal} onChange={(e) => put({ goal: e.target.value as Goal })}>
                  {GOALS.map((g) => (
                    <option key={g} value={g}>
                      {W.goal[g]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ad-field">
                Muddati
                <select value={road.weeks} onChange={(e) => put({ weeks: Number(e.target.value) })}>
                  {withOwn(WEEKS, road.weeks).map((n) => (
                    <option key={n} value={n}>
                      {n} hafta
                    </option>
                  ))}
                </select>
              </label>
              <label className="ad-field">
                Haftalik vaqt
                <select
                  value={road.minutes}
                  onChange={(e) => put({ minutes: Number(e.target.value) })}
                >
                  {withOwn(WEEK_MINUTES, road.minutes).map((n) => (
                    <option key={n} value={n}>
                      {time(n)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="ad-field">
              Odamga izoh (ixtiyoriy)
              <textarea
                rows={3}
                value={road.note}
                maxLength={ROAD.note}
                onChange={(e) => put({ note: e.target.value })}
              />
            </label>
            <div className="ad-actions">
              <Button
                variant="outline"
                onClick={() => (filled ? setAsk('template') : replace(template(road.goal)))}
              >
                Shablondan boshlash
              </Button>
              <Button variant="outline" onClick={() => setAsk('paste')}>
                <ClipboardPaste size={16} aria-hidden="true" /> Matndan qo‘yish
              </Button>
            </div>
          </section>
          <Stages stages={road.stages} onChange={(stages) => put({ stages })} time={time} />
          <section className="panel">
            {gap && <p className="muted">Yuborishdan oldin: {gap}</p>}
            <div className="ad-actions">
              <Button disabled={busy || !!gap} onClick={() => setAsk('send')}>
                <Send size={16} aria-hidden="true" /> Yuborish
              </Button>
              <Button
                variant="outline"
                disabled={busy || !dirty}
                onClick={() => void run({ op: 'save', road }, 'Qoralama saqlandi')}
              >
                Qoralamani saqlash
              </Button>
              {one.asked ? (
                <Button variant="ghost" disabled={busy} onClick={() => setAsk('refuse')}>
                  So‘rovni rad etish
                </Button>
              ) : (
                <Button variant="ghost" disabled={busy} onClick={() => setAsk('drop')}>
                  <Trash2 size={16} aria-hidden="true" /> Qoralamani o‘chirish
                </Button>
              )}
              {dirty && <small className="muted">Saqlanmagan o‘zgarish bor</small>}
            </div>
          </section>
        </>
      )}
      {ask === 'send' && (
        <Confirm
          title="Yuborilsinmi?"
          text={`${one.name} «${road.title}» yo‘l xaritasini oladi. Qabul qilsa, u shaxsiy rejasiga qo‘shiladi va bajarilishi xodimlarga ko‘rinmaydi.`}
          yes="Yuborish"
          busy={busy}
          onYes={() => void run({ op: 'send', road }, 'Yo‘l xaritasi yuborildi', true)}
          onClose={() => setAsk(null)}
        />
      )}
      {ask === 'refuse' && (
        <Confirm
          title="So‘rov rad etilsinmi?"
          text="Odam sababni o‘qiydi. So‘rov matni va CV nusxasi o‘chiriladi."
          yes="Rad etish"
          danger
          busy={busy || reason.trim().length < 3}
          onYes={() => void run({ op: 'refuse', reason: reason.trim() }, 'So‘rov rad etildi', true)}
          onClose={() => setAsk(null)}
        >
          <label className="ad-field">
            Sababi
            <textarea
              rows={3}
              maxLength={ROAD.reason}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </Confirm>
      )}
      {ask === 'drop' && (
        <Confirm
          title="Qoralama o‘chirilsinmi?"
          text="Uni qaytarib bo‘lmaydi. Odamga hech narsa yuborilmagan."
          yes="O‘chirish"
          danger
          busy={busy}
          onYes={() => void run({ op: 'drop' }, 'Qoralama o‘chirildi', true)}
          onClose={() => setAsk(null)}
        />
      )}
      {ask === 'template' && (
        <Confirm
          title="Shablon qo‘yilsinmi?"
          text="Yozilgan bosqich va vazifalar shablon bilan almashadi."
          yes="Almashtirish"
          onYes={() => replace(template(road.goal))}
          onClose={() => setAsk(null)}
        />
      )}
      {ask === 'paste' && (
        <Sheet title="Matndan qo‘yish" wide onClose={() => setAsk(null)}>
          <p className="ad-text">
            Har vazifa alohida qatorda, bosqich nomi # bilan boshlanadi. Vaqti daqiqada. Yozilgan
            bosqichlar shu matn bilan almashadi.
          </p>
          <pre className="rm-sample">
            {
              '# Asosiy ko‘nikmalar\nKurs tanlash | 30 | Bitta kurs tanlandi\nhar hafta: Dars va mashq | 180 | Bitta dars tugadi'
            }
          </pre>
          <label className="ad-field">
            Yo‘l xaritasi matni
            <textarea
              rows={10}
              maxLength={ROAD.paste}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          {pasted.length > 0 && (
            <p className="muted" role="status">
              O‘qildi: {pasted.length} bosqich, {pasted.reduce((n, s) => n + s.steps.length, 0)}{' '}
              vazifa.
              {pasted.length > ROAD.stages && ` Bosqich ${ROAD.stages} tadan oshmasin.`}
            </p>
          )}
          <div className="ad-actions">
            <Button
              disabled={!pasted.length || pasted.length > ROAD.stages}
              onClick={() => replace(pasted)}
            >
              Qo‘yish
            </Button>
          </div>
        </Sheet>
      )}
    </>
  );
}

function Stages({
  stages,
  onChange,
  time,
}: {
  stages: RoadStage[];
  onChange: (v: RoadStage[]) => void;
  time: (n: number) => string;
}) {
  const total = stages.reduce((n, s) => n + s.steps.length, 0);
  const set = (k: number, x: Partial<RoadStage>) =>
    onChange(stages.map((s, i) => (i === k ? { ...s, ...x } : s)));
  const step = (k: number, i: number, x: Partial<RoadStep>) =>
    set(k, { steps: stages[k].steps.map((s, j) => (j === i ? { ...s, ...x } : s)) });
  const swap = <T,>(list: T[], i: number, j: number) => {
    const out = [...list];
    [out[i], out[j]] = [out[j], out[i]];
    return out;
  };
  const icon = (label: string, off: boolean, Icon: typeof ArrowUp, f: () => void) => (
    <button type="button" className="ad-icon" aria-label={label} disabled={off} onClick={f}>
      <Icon size={17} aria-hidden="true" />
    </button>
  );
  return (
    <>
      {stages.map((s, k) => (
        <fieldset key={k} className="panel rm-stage">
          <legend className="sr-only">{k + 1}-bosqich</legend>
          <header>
            <label className="ad-field">
              {k + 1}-bosqich nomi
              <input
                value={s.title}
                maxLength={ROAD.stage}
                onChange={(e) => set(k, { title: e.target.value })}
              />
            </label>
            {icon(`${k + 1}-bosqichni yuqoriga`, k === 0, ArrowUp, () =>
              onChange(swap(stages, k, k - 1)),
            )}
            {icon(`${k + 1}-bosqichni pastga`, k === stages.length - 1, ArrowDown, () =>
              onChange(swap(stages, k, k + 1)),
            )}
            {icon(`${k + 1}-bosqichni o‘chirish`, stages.length === 1, Trash2, () => {
              if (
                !s.steps.some((x) => x.title.trim()) ||
                confirm(`${k + 1}-bosqich vazifalari bilan o‘chirilsinmi?`)
              )
                onChange(stages.filter((_, i) => i !== k));
            })}
          </header>
          <ol>
            {s.steps.map((x, i) => (
              <li key={i}>
                <label className="ad-field">
                  {i + 1}-vazifa
                  <input
                    value={x.title}
                    maxLength={LIFE.step}
                    onChange={(e) => step(k, i, { title: e.target.value })}
                  />
                </label>
                <label className="ad-field">
                  Qachon bajarilgan bo‘ladi?
                  <input
                    value={x.ok}
                    maxLength={LIFE.ok}
                    onChange={(e) => step(k, i, { ok: e.target.value })}
                  />
                </label>
                <label className="ad-field">
                  Vaqti
                  <select
                    value={x.minutes}
                    onChange={(e) => step(k, i, { minutes: Number(e.target.value) })}
                  >
                    {withOwn(SIZES, x.minutes).map((n) => (
                      <option key={n} value={n}>
                        {time(n)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="dk-check">
                  <input
                    type="checkbox"
                    checked={!!x.weekly}
                    disabled={!x.weekly && s.steps.some((y) => y.weekly)}
                    onChange={(e) => step(k, i, { weekly: e.target.checked || undefined })}
                  />
                  Har hafta
                </label>
                <span className="rm-tools">
                  {icon(`${i + 1}-vazifani yuqoriga`, i === 0, ArrowUp, () =>
                    set(k, { steps: swap(s.steps, i, i - 1) }),
                  )}
                  {icon(`${i + 1}-vazifani pastga`, i === s.steps.length - 1, ArrowDown, () =>
                    set(k, { steps: swap(s.steps, i, i + 1) }),
                  )}
                  {icon(`${i + 1}-vazifani o‘chirish`, false, Trash2, () =>
                    set(k, { steps: s.steps.filter((_, j) => j !== i) }),
                  )}
                </span>
              </li>
            ))}
          </ol>
          <Button
            variant="outline"
            disabled={total >= ROAD.steps}
            onClick={() => set(k, { steps: [...s.steps, { ...EMPTY }] })}
          >
            <Plus size={16} aria-hidden="true" /> Vazifa qo‘shish
          </Button>
        </fieldset>
      ))}
      {stages.length < ROAD.stages && (
        <Button
          variant="outline"
          disabled={total >= ROAD.steps}
          onClick={() => onChange([...stages, { title: '', steps: [{ ...EMPTY }] }])}
        >
          <Plus size={16} aria-hidden="true" /> Bosqich qo‘shish
        </Button>
      )}
    </>
  );
}
