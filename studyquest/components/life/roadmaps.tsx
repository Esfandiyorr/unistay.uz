'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ChevronDown, Clock, Lock, Repeat, Route } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { Sheet } from '../admin/kit';
import { useCabinet } from '../cabinet-feed';
import { navigate } from '../nav';
import { Lost, Oops, Wait } from '../passport/common';
import { PortfolioView } from '../passport/view';
import { DayPick, MinutesPick, RemindPick, useWords, type LifeStore } from './common';
import { dayText } from '@/lib/points';
import { addDays, GOALS, schedule, type Goal } from '@/lib/life-plan';
import { ROAD, roadPlan, type Road, type RoadMine } from '@/lib/roadmap';
import { responseError, type RequestError } from '@/lib/outcome';

/* 🗺 «Rejam» → «Yo'l xaritasi» (#reja/xarita): talabni yozish, xohlasa CV biriktirish, kelgan xaritani ko'rib chiqish.
   Qabul qilingan xarita oddiy shaxsiy rejaga aylanadi: uning bajarilishini xodim ko'rmaydi. */
const API = '/api/roadmaps';
export function useRoadmaps(on: boolean) {
  const { request } = useApp();
  const [mine, setMine] = useState<RoadMine | null>(null);
  const [lost, setLost] = useState(false);
  const [busy, setBusy] = useState(false);
  const [oops, setOops] = useState('');
  const load = useCallback(async () => {
    try {
      const r = await request(API);
      if (!r.ok) throw await responseError(r);
      setMine((await r.json()) as RoadMine);
      setLost(false);
    } catch {
      setLost(true);
    }
  }, [request]);
  useEffect(() => {
    if (on) void load();
  }, [on, load]);
  const act = async (body: object) => {
    setBusy(true);
    setOops('');
    try {
      const r = await request(API, { method: 'POST', body: JSON.stringify(body) });
      if (!r.ok) throw await responseError(r);
      const next = (await r.json()) as RoadMine & { plan?: string };
      setMine(next);
      return next;
    } catch (e) {
      setOops((e as Error).message);
      if ((e as RequestError).code === 'STALE') await load();
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { mine, lost, load, act, busy, oops, setOops };
}
type Store = ReturnType<typeof useRoadmaps>;

export function Roadmaps({ roads, life }: { roads: Store; life: LifeStore }) {
  const { L } = useWords();
  const { mine } = roads;
  if (!mine) return roads.lost ? <Lost retry={() => void roads.load()} /> : <Wait />;
  return (
    <div className="rm">
      {mine.inbox.map((x) => (
        <Offer key={x.id} item={x} roads={roads} life={life} />
      ))}
      {mine.refused && !mine.ask && (
        <section className="panel" role="status">
          <h2>
            {L(
              'So‘rovingizga javob',
              'Reply to your request',
              'Ответ на ваш запрос',
              'plan.roadmap-refused.title',
            )}
          </h2>
          <p className="rm-text">{mine.refused.reason}</p>
        </section>
      )}
      {mine.ask ? <Waiting ask={mine.ask} roads={roads} /> : <Ask roads={roads} />}
    </div>
  );
}

function Ask({ roads }: { roads: Store }) {
  const { toast } = useApp();
  const words = useWords();
  const { L, W } = words;
  const [goal, setGoal] = useState<Goal>('kasb');
  const [wish, setWish] = useState('');
  const [minutes, setMinutes] = useState(120);
  const [cv, setCv] = useState('');
  const cvs = roads.mine!.cvs;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const v = await roads.act({ op: 'ask', goal, wish: wish.trim(), minutes, cv: cv || null });
    if (v)
      toast(
        L(
          'So‘rov yuborildi',
          'The request is sent',
          'Запрос отправлен',
          'plan.roadmap-sent.message',
        ),
      );
  };
  return (
    <form className="panel pp-form" onSubmit={(e) => void save(e)}>
      <h2>
        {L(
          'Yo‘l xaritasi so‘rash',
          'Ask for a roadmap',
          'Запросить дорожную карту',
          'plan.roadmap-ask.title',
        )}
      </h2>
      <p className="muted">
        {L(
          'Maqsadingizni yozing. UniStay xodimi siz uchun bosqichma-bosqich yo‘l xaritasi tuzib yuboradi.',
          'Describe your goal. A UniStay staff member will prepare a step-by-step roadmap for you.',
          'Опишите цель. Сотрудник UniStay составит для вас пошаговую дорожную карту.',
          'plan.roadmap-ask.text',
        )}
      </p>
      <label className="ad-field">
        {L('Maqsad turi', 'Kind of goal', 'Тип цели', 'plan.roadmap-goal.label')}
        <select value={goal} onChange={(e) => setGoal(e.target.value as Goal)}>
          {GOALS.map((g) => (
            <option key={g} value={g}>
              {W.goal[g]}
            </option>
          ))}
        </select>
      </label>
      <label className="ad-field">
        {L(
          'Nimaga erishmoqchisiz va hozir qayerdasiz?',
          'What do you want to achieve, and where are you now?',
          'Чего вы хотите достичь и что уже есть сейчас?',
          'plan.roadmap-wish.label',
        )}
        <textarea
          rows={5}
          required
          minLength={10}
          maxLength={ROAD.wish}
          value={wish}
          onChange={(e) => setWish(e.target.value)}
        />
      </label>
      <MinutesPick value={minutes} onChange={setMinutes} words={words} />
      {cvs.length > 0 && (
        <label className="ad-field">
          {L(
            'CV biriktirish (ixtiyoriy)',
            'Attach a CV (optional)',
            'Приложить CV (необязательно)',
            'plan.roadmap-cv.label',
          )}
          <select value={cv} onChange={(e) => setCv(e.target.value)}>
            <option value="">
              {L('Biriktirilmasin', 'Do not attach', 'Не прикладывать', 'plan.roadmap-no-cv.label')}
            </option>
            {cvs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <p className="pp-note">
        <Lock size={16} aria-hidden="true" />
        {L(
          'So‘rovni va biriktirilgan CV nusxasini administrator hamda yo‘l xaritasi tuzuvchi xodimlar o‘qiydi. CV’dagi telefon, pochta va manzil yuborilmaydi. Ish tugagach so‘rov va nusxa o‘chiriladi.',
          'The administrator and the staff who prepare roadmaps read the request and the attached CV copy. Phone, email and address from the CV are not sent. The request and the copy are deleted when the work is finished.',
          'Запрос и копию CV читают администратор и сотрудники, составляющие дорожные карты. Телефон, почта и адрес из CV не передаются. После завершения запрос и копия удаляются.',
          'plan.roadmap-privacy.text',
        )}
      </p>
      <Oops text={roads.oops} />
      <div className="ad-actions">
        <Button disabled={roads.busy || wish.trim().length < 10}>
          {L('So‘rov yuborish', 'Send the request', 'Отправить запрос', 'plan.roadmap-send.button')}
        </Button>
      </div>
    </form>
  );
}

function Waiting({ ask, roads }: { ask: NonNullable<RoadMine['ask']>; roads: Store }) {
  const { lang } = useApp();
  const { L, W, time } = useWords();
  return (
    <section className="panel" data-testid="road-waiting">
      <h2>
        <Clock size={20} aria-hidden="true" />{' '}
        {L(
          'Yo‘l xaritangiz tayyorlanmoqda',
          'Your roadmap is being prepared',
          'Ваша дорожная карта готовится',
          'plan.roadmap-wait.title',
        )}
      </h2>
      <p className="lf-meta">
        <span>{W.goal[ask.goal]}</span>
        <span>
          {L('Haftasiga {time}', '{time} per week', '{time} в неделю', 'plan.per-week.text', {
            time: time(ask.minutes),
          })}
        </span>
        <span>{dayText(new Date(ask.at + 18000000).toISOString().slice(0, 10), lang)}</span>
      </p>
      <p className="rm-text">{ask.wish}</p>
      {ask.cv && (
        <details className="rm-cv">
          <summary>
            {L(
              'Yuborilgan CV nusxasi',
              'The CV copy you sent',
              'Отправленная копия CV',
              'plan.roadmap-cv-copy.label',
            )}
            <ChevronDown size={16} aria-hidden="true" />
          </summary>
          <PortfolioView p={ask.cv} />
        </details>
      )}
      <Oops text={roads.oops} />
      <div className="ad-actions">
        <Button
          variant="outline"
          disabled={roads.busy}
          onClick={() => {
            if (
              confirm(
                L(
                  'So‘rov bekor qilinsinmi? Matn va CV nusxasi o‘chiriladi.',
                  'Withdraw the request? The text and the CV copy will be deleted.',
                  'Отозвать запрос? Текст и копия CV будут удалены.',
                  'plan.roadmap-withdraw.message',
                ),
              )
            )
              void roads.act({ op: 'withdraw', id: ask.id, v: ask.v });
          }}
        >
          {L(
            'So‘rovni bekor qilish',
            'Withdraw the request',
            'Отозвать запрос',
            'plan.roadmap-withdraw.button',
          )}
        </Button>
      </div>
    </section>
  );
}

/** Xarita matni: bosqichlar va vazifalar (odam ham, xodim ham shu ko'rinishni ko'radi). */
export function RoadView({ road }: { road: Road }) {
  const { L, time } = useWords();
  return (
    <ol className="rm-stages">
      {road.stages.map((s, k) => (
        <li key={k}>
          <h3>
            <small>
              {L('{n}-bosqich', 'Stage {n}', 'Этап {n}', 'plan.stage.text', { n: k + 1 })}
            </small>
            {s.title}
          </h3>
          <ul>
            {s.steps.map((x, i) => (
              <li key={i}>
                <b>{x.title}</b>
                <small>
                  {x.weekly && <Repeat size={14} aria-hidden="true" />}
                  {x.weekly &&
                    L('Har hafta', 'Every week', 'Каждую неделю', 'plan.weekly.text') + ' · '}
                  {time(x.minutes)}
                </small>
                {x.ok && (
                  <span>
                    {L('Tayyor bo‘lishi:', 'Done when:', 'Готово, когда:', 'plan.done-when.text')}{' '}
                    {x.ok}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function Offer({
  item,
  roads,
  life,
}: {
  item: RoadMine['inbox'][number];
  roads: Store;
  life: LifeStore;
}) {
  const { L, W, time } = useWords();
  const [open, setOpen] = useState<null | 'take' | 'no'>(null);
  const { road } = item;
  const show = (v: 'take' | 'no') => {
    roads.setOops('');
    setOpen(v);
  };
  return (
    <section className="panel rm-offer" data-testid="road-offer">
      <header>
        <Route size={26} aria-hidden="true" />
        <div>
          <h2>{road.title}</h2>
          <p className="lf-meta">
            <span>{W.goal[road.goal]}</span>
            <span>
              {L('{n} hafta', '{n} weeks', 'Недель: {n}', 'plan.roadmap-weeks.text', {
                n: road.weeks,
              })}
            </span>
            <span>
              {L('Haftasiga {time}', '{time} per week', '{time} в неделю', 'plan.per-week.text', {
                time: time(road.minutes),
              })}
            </span>
          </p>
        </div>
      </header>
      {road.note && <p className="rm-text">{road.note}</p>}
      <RoadView road={road} />
      <div className="ad-actions">
        <Button onClick={() => show('take')}>
          {L(
            'Rejamga qo‘shish',
            'Add to my plan',
            'Добавить в мой план',
            'plan.roadmap-take.button',
          )}
        </Button>
        <Button variant="outline" onClick={() => show('no')}>
          {L('Rad etish', 'Decline', 'Отклонить', 'plan.roadmap-decline.button')}
        </Button>
      </div>
      {open === 'take' && (
        <Take item={item} roads={roads} life={life} onClose={() => setOpen(null)} />
      )}
      {open === 'no' && <Decline item={item} roads={roads} onClose={() => setOpen(null)} />}
    </section>
  );
}

function Take({
  item,
  roads,
  life,
  onClose,
}: {
  item: RoadMine['inbox'][number];
  roads: Store;
  life: LifeStore;
  onClose: () => void;
}) {
  const { toast } = useApp();
  const cabinet = useCabinet();
  const words = useWords();
  const { L } = words;
  const today = life.view!.today;
  const [start, setStart] = useState(today);
  const [minutes, setMinutes] = useState(item.road.minutes);
  const [days, setDays] = useState([1, 3, 6]);
  const [remind, setRemind] = useState(false);
  const good = !!start && start >= today && days.length > 0;
  const over = good ? schedule(roadPlan(item.road, { start, minutes, days }), today).over : 0;
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const v = await roads.act({ op: 'take', id: item.id, v: item.v, start, minutes, days, remind });
    if (!v?.plan) return;
    await life.load();
    void cabinet.reload();
    toast(L('Reja tayyor', 'The plan is ready', 'План готов', 'plan.ready.message'));
    navigate('reja/' + v.plan);
  };
  return (
    <Sheet
      title={L(
        'Rejamga qo‘shish',
        'Add to my plan',
        'Добавить в мой план',
        'plan.roadmap-take.button',
      )}
      closeLabel={L('Yopish', 'Close', 'Закрыть', 'plan.close.aria')}
      onClose={onClose}
    >
      <form className="pp-form" onSubmit={(e) => void save(e)}>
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
        <MinutesPick value={minutes} onChange={setMinutes} words={words} />
        <DayPick days={days} onChange={setDays} words={words} />
        <RemindPick on={remind} onChange={setRemind} words={words} />
        {over > 0 && (
          <p className="pp-warn">
            {L(
              'Bu vaqt bilan reja {n} hafta uzoqroq davom etadi.',
              'With this much time the plan takes {n} weeks longer.',
              'С таким временем план продлится дольше, недель: {n}.',
              'plan.roadmap-over.text',
              { n: over },
            )}
          </p>
        )}
        <p className="pp-note">
          <Lock size={16} aria-hidden="true" />
          {L(
            'Qabul qilgach reja faqat sizniki: uni o‘zgartirasiz, bajarilishini xodim ko‘rmaydi.',
            'Once added, the plan is yours alone: you can change it, and staff cannot see your progress.',
            'После добавления план только ваш: его можно менять, а сотрудники не видят выполнение.',
            'plan.roadmap-own.text',
          )}
        </p>
        <Oops text={roads.oops} />
        <div className="ad-actions">
          <Button disabled={!good || roads.busy}>
            {L('Rejani boshlash', 'Start the plan', 'Начать план', 'plan.start-plan.button')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

function Decline({
  item,
  roads,
  onClose,
}: {
  item: RoadMine['inbox'][number];
  roads: Store;
  onClose: () => void;
}) {
  const { L } = useWords();
  const [reason, setReason] = useState('');
  return (
    <Sheet
      title={L('Rad etish', 'Decline', 'Отклонить', 'plan.roadmap-decline.button')}
      closeLabel={L('Yopish', 'Close', 'Закрыть', 'plan.close.aria')}
      onClose={onClose}
    >
      <form
        className="pp-form"
        onSubmit={(e) => {
          e.preventDefault();
          void roads
            .act({ op: 'decline', id: item.id, v: item.v, reason: reason.trim() })
            .then((v) => v && onClose());
        }}
      >
        <label className="ad-field">
          {L(
            'Nimasi mos kelmadi? (ixtiyoriy)',
            'What did not fit? (optional)',
            'Что не подошло? (необязательно)',
            'plan.roadmap-reason.label',
          )}
          <textarea
            rows={3}
            maxLength={ROAD.reason}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <Oops text={roads.oops} />
        <div className="ad-actions">
          <Button variant="danger" disabled={roads.busy}>
            {L('Rad etish', 'Decline', 'Отклонить', 'plan.roadmap-decline.button')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
