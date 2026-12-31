'use client';
import { useState } from 'react';
import { FileUp, ListChecks } from 'lucide-react';
import { useApp } from './provider';
import { useSiteContent } from './site-content';
import { dayText, tr } from '@/lib/points';
import { UNITS, type Plan, type Vol } from '@/lib/service-tariff';
import { DEMO_BASE, DEMO_KEYS, type Demo, type FileNeed } from '@/lib/service-work';
import type { Lang } from '@/lib/types';
import type { Vars } from '@/lib/cms/runtime';

/* 📐 Tasdiqdan oldin aniq ko'rinadigan narsalar: hajm va birligi, tayyor bo'ladigan sana, soat va vaqt mintaqasi,
   ish rejasi (avval ko'rsatiladigan namuna, bosqichlar, qabul mezoni) va fayl talabi. Kelishilmagan narsa
   to'ldirilmaydi — «kelishilmagan» deb yoziladi. Buyurtmachi, administrator va ijrochida bir xil. */
const useL = () => {
  const { lang } = useApp();
  return {
    lang,
    L: (uz: string, en: string, ru: string, key?: string, vars?: Vars) =>
      tr(lang, uz, en, ru, key, vars),
  };
};
export const volText = (v: Vol, lang: Lang) => v.qty + ' ' + tr(lang, ...UNITS[v.unit]);

/** «12-yanvar, 2027» + soat yoki «aniq soat kelishilmagan» + vaqt mintaqasi. */
export function ReadyAt({ ready, time }: { ready: string; time?: string }) {
  const { lang, L } = useL();
  return (
    <span className="sf-ready">
      <b>
        {dayText(ready, lang)}, {ready.slice(0, 4)}
        {time ? ' · ' + time : ''}
      </b>
      <small>
        {time
          ? L(
              'Toshkent vaqti (UTC+5)',
              'Tashkent time (UTC+5)',
              'Ташкентское время (UTC+5)',
              'services.tashkent-time.text',
            )
          : L(
              'Aniq soat kelishilmagan. Kun Toshkent vaqti (UTC+5) bo‘yicha.',
              'No exact hour is agreed. The day is by Tashkent time (UTC+5).',
              'Точный час не согласован. День — по ташкентскому времени (UTC+5).',
              'services.no-hour-agreed.text',
            )}
      </small>
    </span>
  );
}

/** Ish hajmi: yozilmagan bo'lsa taxmin qilinmaydi. */
export function VolFact({ vol }: { vol?: Vol }) {
  const { lang, L } = useL();
  return vol ? (
    <b>{volText(vol, lang)}</b>
  ) : (
    <span className="muted">
      {L('Kelishilmagan', 'Not agreed', 'Не согласован', 'services.volume-not-agreed.text')}
    </span>
  );
}

/** 🪜 Ish rejasi. Reja kelishilmagan bo'lsa hech narsa ko'rinmaydi: har ishga shart emas. */
export function PlanFacts({ plan: p, vol }: { plan?: Plan; vol?: Vol }) {
  const { lang, L } = useL();
  if (!p || !(p.first || p.steps?.length || p.accept)) return null;
  return (
    <section className="sf-plan">
      <b>
        <ListChecks size={16} aria-hidden="true" />{' '}
        {L('Ish qanday boradi', 'How the work goes', 'Как пойдёт работа', 'services.plan.title')}
      </b>
      <dl>
        {!!p.first && vol && (
          <div>
            <dt>
              {L('Avval namuna', 'Sample first', 'Сначала образец', 'services.plan-first.label')}
            </dt>
            <dd>
              {L(
                '{part} ko‘rsatiladi (jami {all}). Ma’qul bo‘lsa, qolgani davom etadi.',
                '{part} shown first (of {all}). If you like it, the rest follows.',
                'Сначала покажем {part} (из {all}). Если подходит — продолжим остальное.',
                'services.plan-first.text',
                { part: volText({ ...vol, qty: p.first }, lang), all: volText(vol, lang) },
              )}
            </dd>
          </div>
        )}
        {!!p.steps?.length && (
          <div>
            <dt>{L('Bosqichlar', 'Steps', 'Этапы', 'services.plan-steps.label')}</dt>
            <dd>
              <ol>
                {p.steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </dd>
          </div>
        )}
        {p.accept && (
          <div>
            <dt>
              {L('Qabul mezoni', 'Accepted when', 'Критерий приёмки', 'services.plan-accept.label')}
            </dt>
            <dd>{p.accept}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}

/** 📎 Fayl talabi: buyurtma shaklida va kartada oldindan aytiladi. */
export function FileRule({ need, late }: { need: FileNeed; late?: boolean }) {
  const { L } = useL();
  return (
    <p
      className={'sf-file' + (need === 'must' ? ' is-must' : '')}
      role={late ? 'status' : undefined}
    >
      <FileUp size={18} aria-hidden="true" />
      <span>
        {late
          ? L(
              'Asl nusxa hali biriktirilmagan. Ish fayl kelgach boshlanadi — uni «Buyurtma tafsilotlari»dan qo‘shing.',
              'The original is not attached yet. Work starts once it arrives — add it under “Order details”.',
              'Оригинал ещё не приложен. Работа начнётся после получения файла — добавьте его в «Деталях заказа».',
              'services.original-missing.text',
            )
          : need === 'must'
            ? L(
                'Asl nusxa kerak: tarjima yoki tahrir qilinadigan faylni biriktiring.',
                'The original is needed: attach the file to be translated or edited.',
                'Нужен оригинал: приложите файл для перевода или редактуры.',
                'services.original-needed.text',
              )
            : L(
                'Fayl ixtiyoriy. Savolingizni yozsangiz ham bo‘ladi.',
                'A file is optional. You can simply write your question.',
                'Файл необязателен. Можно просто написать вопрос.',
                'services.file-optional.text',
              )}
      </span>
    </p>
  );
}

/** 🖼 «Oldin — keyin»: ish hajmi va nima yaxshilangani. O'zimiz yasagan misol «Namuna» deb belgilanadi. */
export function BeforeAfter({ id, demo }: { id: string; demo: Demo }) {
  const { lang, L } = useL();
  const { images } = useSiteContent();
  const [side, setSide] = useState<'before' | 'after'>('after');
  const keys = DEMO_KEYS(id);
  // tayyor rasm faqat o'z misolimiz uchun: mijoz ishi deb boshqa rasm ko'rsatilmaydi
  const art = demo.from === 'own' ? DEMO_BASE[id]?.art : undefined;
  const src = {
    before: images[keys.before] || art?.before,
    after: images[keys.after] || art?.after,
  };
  if (!src.before || !src.after) return null;
  const name = {
    before: L('Oldin', 'Before', 'До', 'services.before.button'),
    after: L('Keyin', 'After', 'После', 'services.after.button'),
  };
  return (
    <section className="sf-demo" data-side={side}>
      <header>
        <b>
          {L(
            'Tahrirdan oldin va keyin',
            'Before and after editing',
            'До и после редактуры',
            'services.before-after.title',
          )}
        </b>
        {demo.from === 'own' && (
          <span className="sf-tag">
            {L('Namuna', 'Example', 'Пример', 'services.own-example.label')}
          </span>
        )}
      </header>
      {/* telefonda bittasi ko'rinadi (tugma bilan almashadi), kengroq ekranda — yonma-yon */}
      <div
        className="sf-sides"
        role="group"
        aria-label={L('Ko‘rinish', 'View', 'Вид', 'services.before-after.aria')}
      >
        {(['before', 'after'] as const).map((s) => (
          <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)}>
            {name[s]}
          </button>
        ))}
      </div>
      <div className="sf-pair">
        {(['before', 'after'] as const).map((s) => (
          <figure key={s} data-is={s}>
            <img src={src[s]} alt={name[s]} loading="lazy" decoding="async" />
            <figcaption>{name[s]}</figcaption>
          </figure>
        ))}
      </div>
      <dl>
        <div>
          <dt>{L('Ish hajmi', 'Volume', 'Объём', 'services.work-volume.label')}</dt>
          <dd>{tr(lang, ...demo.vol)}</dd>
        </div>
        <div>
          <dt>
            {L('Nima yaxshilandi', 'What improved', 'Что улучшено', 'services.what-improved.label')}
          </dt>
          <dd>{tr(lang, ...demo.did)}</dd>
        </div>
      </dl>
    </section>
  );
}
