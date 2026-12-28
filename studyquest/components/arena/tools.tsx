'use client';
import { useMemo } from 'react';
import { ArrowRight, Wrench } from 'lucide-react';
import { useApp } from '../provider';
import { useEduCatalog } from '../edu/hub';
import { SiteVisual } from '../site-content';
import { tri } from './api';
import { CLOSED_CATS, closedItem } from '@/lib/arena/closed';
import { EDU_IMAGE, isExternal, mergeCatalog, T3 } from '@/lib/edu/catalog';

/* 🧰 Arena bosh sahifasidagi katta bo'lim: «Dars vositalari». Kartalar — katalogdagi ochiq bo'limlar (metodlar,
   jonli auditoriya, o'qish uchun xizmatlar…), pastda — ko'p so'raladigan vositalarga to'g'ridan yo'l. Ro'yxat va
   rasmlar administratorning katalogidan (/api/site/edu); bo'sh bo'lim ko'rinmaydi. */
const QUICK = 8;

export function ArenaTools() {
  const { lang } = useApp();
  const L = tri(lang);
  const { data } = useEduCatalog();
  const { cats, quick, total } = useMemo(() => {
    const all = mergeCatalog(data);
    const items = all.items.filter((x) => !closedItem(x));
    return {
      cats: all.cats
        .filter((c) => !CLOSED_CATS.includes(c.id))
        .map((c) => ({ ...c, n: items.filter((x) => x.cats.includes(c.id)).length }))
        .filter((c) => c.n > 0),
      quick: items
        .filter((x) => x.tags.includes('popular') && !isExternal(x.to) && x.to.startsWith('arena/'))
        .slice(0, QUICK),
      total: items.length,
    };
  }, [data]);
  return (
    <section className="ar-tools" aria-labelledby="ar-tools-h">
      <div className="ar-tools-head">
        <span className="ar-tools-ic" aria-hidden="true">
          <Wrench size={26} />
        </span>
        <div>
          <h2 id="ar-tools-h">
            {L('Dars vositalari', 'Class tools', 'Инструменты урока', 'arena.class-tools.title')}
          </h2>
          <p>
            {L(
              'Dars o‘tish va o‘qish uchun {n} ta vosita va sayt: metodlar, so‘rovnoma, taymer, titul varaq, test tuzish.',
              '{n} tools and sites for teaching and studying: methods, polls, a timer, title pages, a test maker.',
              'Инструменты и сайты для уроков и учёбы ({n}): методы, опросы, таймер, титульный лист, генератор тестов.',
              'arena.class-tools-lead.text',
              { n: total },
            )}
          </p>
        </div>
        <a className="ar-me-cta" href="#arena/vositalar">
          {L('Hammasini ochish', 'Open all', 'Открыть все', 'arena.open-all-tools.button')}{' '}
          <ArrowRight size={17} aria-hidden="true" />
        </a>
      </div>
      <ul className="ar-tool-cats">
        {cats.map((c) => (
          <li key={c.id}>
            <a className={'ar-tool-cat tone-' + c.tone} href={'#arena/c/' + c.id}>
              <SiteVisual
                className="ar-tool-art"
                imageKey={EDU_IMAGE('cat-' + c.id)}
                icon={c.icon}
              />
              <span>
                <b>{T3(lang, c.title)}</b>
                <small>{T3(lang, c.desc)}</small>
              </span>
              <em>{L('{n} ta', '{n} items', '{n} шт.', 'arena.tools-count.label', { n: c.n })}</em>
            </a>
          </li>
        ))}
      </ul>
      {quick.length > 0 && (
        <nav
          className="ar-tool-quick"
          aria-label={L('Tez ochish', 'Quick open', 'Быстрый доступ', 'arena.quick-open.aria')}
        >
          {quick.map((x) => (
            <a key={x.id} href={'#' + x.to}>
              {T3(lang, x.title)}
            </a>
          ))}
        </nav>
      )}
    </section>
  );
}
