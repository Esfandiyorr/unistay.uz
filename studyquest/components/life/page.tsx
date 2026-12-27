'use client';
import { useEffect, useState } from 'react';
import { ArchiveRestore, ArrowLeft, Lock, Route, Trash2 } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { navigate } from '../nav';
import { Lost, Oops, Wait } from '../passport/common';
import { responseError } from '@/lib/outcome';
import { useLife, useWords, type LifeStore } from './common';
import { Create } from './create';
import { Plan } from './plan';
import { Roadmaps, useRoadmaps } from './roadmaps';
import type { LifePlan, LifeShort } from '@/lib/life-plan';

/* 🎯 23: «Rejam» — #reja (ochiq reja yoki yangi reja formasi), #reja/<belgi>, #reja/yangi, #reja/arxiv,
   #reja/arxiv/<belgi>. Hammasi faqat egasiga. */
export function LifePage({ sub }: { sub: string }) {
  const life = useLife();
  const { data } = useApp();
  const roadsOn = !!data?.enabledModules?.includes('roadmaps');
  const roads = useRoadmaps(roadsOn);
  const { L, W } = useWords();
  const { view } = life;
  const [at, id] = sub.split('/');
  const plans = view?.plans || [];
  const shown =
    at === 'arxiv' || at === 'yangi' || at === 'xarita'
      ? undefined
      : plans.find((p) => p.id === at) || plans[0];
  const { setOops } = life;
  useEffect(() => setOops(''), [sub, setOops]);
  const tab = (href: string, name: string, on: boolean) => (
    <a
      key={href}
      href={'#' + href}
      className={on ? 'on' : ''}
      aria-current={on ? 'page' : undefined}
    >
      {name}
    </a>
  );
  return (
    <div className="pp lf">
      <header className="page-heading pp-head">
        <div>
          <h1>{L('Rejam', 'My plan', 'Мой план', 'plan.page.title')}</h1>
          <p>
            {L(
              'Maqsadni haftalik kichik qadamlarga bo‘ling. Kurs yoki guruh shart emas.',
              'Break your goal into small weekly steps. No course or group is needed.',
              'Разбейте цель на небольшие шаги по неделям. Курс и группа не нужны.',
              'plan.page.text',
            )}
          </p>
        </div>
        {view && (roadsOn || plans.length > 0 || view.archive.length > 0) && (
          <nav
            className="pp-tabs"
            aria-label={L('Rejalarim', 'My plans', 'Мои планы', 'plan.plans.aria')}
          >
            {plans.map((p) => tab('reja/' + p.id, p.title || W.goal[p.goal], shown?.id === p.id))}
            {tab(
              'reja/yangi',
              L('Yangi reja', 'New plan', 'Новый план', 'plan.new-plan.label'),
              at === 'yangi' || (!shown && at !== 'arxiv' && at !== 'xarita'),
            )}
            {roadsOn &&
              tab(
                'reja/xarita',
                L('Yo‘l xaritasi', 'Roadmap', 'Дорожная карта', 'plan.roadmap.label'),
                at === 'xarita',
              )}
            {view.archive.length > 0 &&
              tab(
                'reja/arxiv',
                L('Arxiv', 'Archive', 'Архив', 'plan.archive.label'),
                at === 'arxiv',
              )}
          </nav>
        )}
      </header>
      {roadsOn && at !== 'xarita' && !!roads.mine?.inbox.length && (
        <a className="rm-new" href="#reja/xarita">
          <Route size={20} aria-hidden="true" />
          <span>
            <b>
              {L(
                'Sizga yo‘l xaritasi yuborildi',
                'You have a new roadmap',
                'Вам отправили дорожную карту',
                'plan.roadmap-new.title',
              )}
            </b>
            {roads.mine.inbox[0].road.title}
          </span>
        </a>
      )}
      {!view ? (
        life.error ? (
          <Lost retry={() => void life.load()} />
        ) : (
          <Wait />
        )
      ) : at === 'xarita' && roadsOn ? (
        <Roadmaps roads={roads} life={life} />
      ) : at === 'arxiv' ? (
        id ? (
          <Old key={id} id={id} life={life} />
        ) : (
          <OldList list={view.archive} life={life} />
        )
      ) : shown ? (
        <Plan key={shown.id} plan={shown} today={view.today} links={view.links} life={life} />
      ) : (
        <Create key={plans.length} life={life} />
      )}
      {at !== 'xarita' && (
        <p className="pp-note">
          <Lock size={16} aria-hidden="true" />
          {L(
            'Rejangiz va bajarganlaringizni faqat siz ko‘rasiz. Ular ball yoki bahoga ta’sir qilmaydi.',
            'Only you can see your plan and what you have done. It does not affect points or grades.',
            'План и выполненные задачи видите только вы. На баллы и оценки они не влияют.',
            'plan.private.text',
          )}
        </p>
      )}
    </div>
  );
}

function OldList({ list, life }: { list: LifeShort[]; life: LifeStore }) {
  const { L, W } = useWords();
  if (!list.length)
    return (
      <p className="panel muted">
        {L('Arxiv bo‘sh.', 'The archive is empty.', 'Архив пуст.', 'plan.archive.empty')}
      </p>
    );
  const act = async (p: LifeShort, op: 'restore' | 'remove') => {
    const v = await life.act({ op, id: p.id, v: p.v });
    if (v && op === 'restore') navigate('reja/' + p.id);
  };
  return (
    <section className="panel">
      <Oops text={life.oops} />
      <ul className="lf-old">
        {list.map((p) => (
          <li key={p.id}>
            <a href={'#reja/arxiv/' + p.id}>
              <b>{p.title || W.goal[p.goal]}</b>
              <small>
                {L(
                  'Bajarilgan qadamlar: {done} / {total}',
                  'Steps done: {done} / {total}',
                  'Шагов выполнено: {done} / {total}',
                  'plan.steps-done.text',
                  { done: p.done, total: p.total },
                )}
              </small>
            </a>
            <span>
              <Button variant="outline" disabled={life.busy} onClick={() => void act(p, 'restore')}>
                <ArchiveRestore size={16} aria-hidden="true" />
                {L('Qaytarish', 'Restore', 'Вернуть', 'plan.restore.button')}
              </Button>
              <Button
                variant="ghost"
                disabled={life.busy}
                onClick={() => {
                  if (
                    confirm(
                      L(
                        'Reja va uning tarixi butunlay o‘chirilsinmi?',
                        'Delete this plan and its history for good?',
                        'Удалить план и его историю навсегда?',
                        'plan.remove.message',
                      ),
                    )
                  )
                    void act(p, 'remove');
                }}
              >
                <Trash2 size={16} aria-hidden="true" />
                {L('O‘chirish', 'Delete', 'Удалить', 'plan.remove.button')}
              </Button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
function Old({ id, life }: { id: string; life: LifeStore }) {
  const { request } = useApp();
  const { L } = useWords();
  const [plan, setPlan] = useState<LifePlan | null>(null);
  const [bad, setBad] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let on = true;
    setBad(false);
    request('/api/life?plan=' + encodeURIComponent(id))
      .then(async (r) => {
        if (!r.ok) throw await responseError(r);
        const p = (await r.json()) as LifePlan;
        if (on) setPlan(p);
      })
      .catch(() => on && setBad(true));
    return () => {
      on = false;
    };
  }, [id, request, turn]);
  return (
    <>
      <a className="lf-link" href="#reja/arxiv">
        <ArrowLeft size={16} aria-hidden="true" />
        {L('Arxivga qaytish', 'Back to the archive', 'Назад в архив', 'plan.back-archive.label')}
      </a>
      {plan ? (
        <Plan plan={plan} today={life.view!.today} links={{}} life={life} />
      ) : bad ? (
        <Lost retry={() => setTurn(turn + 1)} />
      ) : (
        <Wait />
      )}
    </>
  );
}
