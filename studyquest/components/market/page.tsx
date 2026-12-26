'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  MessageCircle,
  PackageOpen,
  Plus,
  ScrollText,
  Search,
  SlidersHorizontal,
  Store,
} from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { Lost, useGrantData, Wait } from '../grants/common';
import { MARKET_API, Pic, priceOf, useNames, useSellers } from './common';
import { ItemView } from './item';
import { MyItems, MyItemPage, NewItem } from './mine';
import { ChatPageView, Chats } from './chats';
import { RulesView } from './rules';
import {
  AREAS,
  CATS,
  CATS_OF,
  FORMS,
  type Form,
  type ItemCard,
  type MarketList,
} from '@/lib/market';

/* 🛍 20: foydalanuvchilar bozori — #bozor (ro'yxat), #bozor/<id>, #bozor/yangi, #bozor/elonlarim[/<id>],
   #bozor/xabarlar[/<id>], #bozor/qoidalar. Faqat kirgan odamga (shell.tsx); ruxsat har so'rovda serverda. */
export function MarketPage({ sub }: { sub: string }) {
  const [part, id = ''] = sub.split('/');
  if (part.startsWith('m_')) return <ItemView key={part} id={part} />;
  if (part === 'yangi') return <NewItem />;
  if (part === 'elonlarim' && id) return <MyItemPage key={id} id={id} />;
  if (part === 'xabarlar' && id) return <ChatPageView key={id} id={id} />;
  return (
    <div className="gr mk">
      <Head sub={part} />
      {part === 'elonlarim' ? (
        <MyItems />
      ) : part === 'xabarlar' ? (
        <Chats />
      ) : part === 'qoidalar' ? (
        <RulesView />
      ) : (
        <Catalog />
      )}
    </div>
  );
}
function Head({ sub }: { sub: string }) {
  const { L } = useNames();
  const sells = useSellers();
  const tab = (id: string, icon: ReactNode, name: string) => (
    <a
      href={'#bozor' + (id && '/' + id)}
      className={sub === id ? 'on' : ''}
      aria-current={sub === id ? 'page' : undefined}
    >
      {icon}
      {name}
    </a>
  );
  return (
    <header className="page-heading gr-head">
      <div className="mk-title">
        <div>
          <h1>
            {L(
              'Foydalanuvchilar bozori',
              'User marketplace',
              'Маркет пользователей',
              'market.marketplace.title',
            )}
          </h1>
          <p>
            {sells.all
              ? L(
                  'O‘zingiz yasagan yoki sizga kerak bo‘lmagan narsani e’lon qiling. Sayt ichida yozishasiz, telefon raqamingiz ko‘rinmaydi.',
                  'List something you made or no longer need. You chat inside the site and your phone number stays hidden.',
                  'Разместите то, что сделали сами или что вам больше не нужно. Переписка идёт на сайте, ваш номер не виден.',
                  'market.list-what-made.text',
                )
              : L(
                  'Mahsulotlarni UniStay qo‘yadi. Sotuvchiga sayt ichida yozasiz, telefon raqamingiz ko‘rinmaydi.',
                  'Products are added by UniStay. You write to the seller inside the site and your phone number stays hidden.',
                  'Товары размещает UniStay. Продавцу вы пишете на сайте, ваш номер не виден.',
                  'market.unistay-adds.text',
                )}
          </p>
        </div>
        {sells.me && (
          <Button asChild>
            <a href="#bozor/yangi">
              <Plus size={17} aria-hidden="true" />
              {L('E’lon berish', 'Add a listing', 'Разместить', 'market.add-listing.button')}
            </a>
          </Button>
        )}
      </div>
      <nav
        className="gr-tabs"
        aria-label={L(
          'Bozor bo‘limi',
          'Marketplace section',
          'Раздел маркета',
          'market.section.aria',
        )}
      >
        {tab(
          '',
          <Store size={17} aria-hidden="true" />,
          L('Mahsulotlar', 'Products', 'Товары', 'market.products.link'),
        )}
        {sells.me &&
          tab(
            'elonlarim',
            <PackageOpen size={17} aria-hidden="true" />,
            L('E’lonlarim', 'My listings', 'Мои объявления', 'market.my-listings.link'),
          )}
        {tab(
          'xabarlar',
          <MessageCircle size={17} aria-hidden="true" />,
          L('Xabarlar', 'Messages', 'Сообщения', 'market.messages.link'),
        )}
        {tab(
          'qoidalar',
          <ScrollText size={17} aria-hidden="true" />,
          L('Qoidalar', 'Rules', 'Правила', 'market.rules.link'),
        )}
      </nav>
    </header>
  );
}

/* ---------- 🔎 ro'yxat ---------- */
type Filters = { q: string; form: Form | ''; cat: string; area: string; sort: 'new' | 'cheap' };
const NONE: Filters = { q: '', form: '', cat: '', area: '', sort: 'new' };
// mahsulotni ochib, orqaga qaytganda filtr joyida tursin (sahifa yangilanguncha)
let kept = NONE;
const urlOf = (f: Filters, from = 0) =>
  MARKET_API +
  '?' +
  new URLSearchParams(
    Object.entries({ ...f, from: from ? String(from) : '' }).filter(([, v]) => v),
  ).toString();

function Catalog() {
  const { request } = useApp();
  const { L, N } = useNames();
  const sells = useSellers();
  const [f, setF] = useState(kept);
  const [q, setQ] = useState(kept.q);
  const [open, setOpen] = useState(!!(kept.cat || kept.area));
  const { data, error, load, set: put } = useGrantData<MarketList>(urlOf(f));
  const [busy, setBusy] = useState(false);
  const { toast } = useApp();
  const set = (x: Partial<Filters>) => {
    kept = { ...f, ...x };
    setF(kept);
  };
  // yozib bo'lguncha kutiladi
  const typed = useRef(set);
  useEffect(() => {
    typed.current = set;
  });
  useEffect(() => {
    if (q === kept.q) return;
    const t = setTimeout(() => typed.current({ q }), 300);
    return () => clearTimeout(t);
  }, [q]);
  const more = [f.cat, f.area].filter(Boolean).length;
  const any = more > 0 || !!f.form || !!f.q;
  if (!data) return error ? <Lost retry={() => void load()} /> : <Wait />;
  if (!data.total && !any)
    return (
      <section className="panel gr-empty">
        <Store size={30} aria-hidden="true" />
        <h2>
          {L(
            'Hozircha mahsulot yo‘q',
            'No products yet',
            'Пока нет товаров',
            'market.no-products.title',
          )}
        </h2>
        <p>
          {sells.me
            ? L(
                'Har bir e’lonni moderator ko‘rib chiqadi, keyin u shu yerda chiqadi.',
                'A moderator checks every listing before it appears here.',
                'Каждое объявление проверяет модератор, после этого оно появится здесь.',
                'market.moderator-checks.text',
              )
            : L(
                'Yangi mahsulotlar shu yerda chiqadi.',
                'New products will appear here.',
                'Новые товары появятся здесь.',
                'market.new-products-here.text',
              )}
        </p>
        {sells.me && (
          <Button asChild>
            <a href="#bozor/yangi">
              {L(
                'Birinchi e’lonni berish',
                'Add the first listing',
                'Разместить первое объявление',
                'market.first-listing.button',
              )}
            </a>
          </Button>
        )}
      </section>
    );
  const next = async () => {
    setBusy(true);
    try {
      const r = await request(urlOf(f, data.list.length));
      if (!r.ok) throw new Error();
      const v = (await r.json()) as MarketList;
      // orada yangi e'lon chiqqan bo'lsa takrorlanmasin
      const have = new Set(data.list.map((x) => x.id));
      put({ ...v, list: [...data.list, ...v.list.filter((x) => !have.has(x.id))] });
    } catch {
      toast(
        L(
          'Yuklanmadi. Qayta urinib ko‘ring.',
          'Could not load. Try again.',
          'Не удалось загрузить. Попробуйте ещё раз.',
          'market.more-failed.toast',
        ),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <section
        className="gr-filter"
        aria-label={L('Filtr', 'Filters', 'Фильтр', 'market.filters.aria')}
      >
        <div className="gr-find">
          <label className="gr-search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={q}
              maxLength={80}
              aria-label={L(
                'Mahsulot qidirish',
                'Search products',
                'Поиск товаров',
                'market.search-products.aria',
              )}
              placeholder={L(
                'Nima qidiryapsiz?',
                'What are you looking for?',
                'Что вы ищете?',
                'market.looking-for.placeholder',
              )}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <Button
            type="button"
            variant="outline"
            className="gr-more"
            aria-expanded={open}
            aria-controls="mk-fields"
            onClick={() => setOpen(!open)}
          >
            <SlidersHorizontal size={17} aria-hidden="true" />
            {L('Filtr', 'Filters', 'Фильтр', 'market.filters.button')}
            {more > 0 && <b className="gr-count">{more}</b>}
          </Button>
        </div>
        <div
          className="fn-seg"
          role="group"
          aria-label={L('Mahsulot ko‘rinishi', 'Product form', 'Вид товара', 'market.form.aria')}
        >
          {(['', ...FORMS] as const).map((k) => (
            <button
              key={k || 'all'}
              type="button"
              className={f.form === k ? 'on' : ''}
              aria-pressed={f.form === k}
              onClick={() =>
                set({
                  form: k,
                  // bu ko'rinishda yo'q tur tanlanib qolmasin
                  cat: k && f.cat && !(CATS_OF[k] as string[]).includes(f.cat) ? '' : f.cat,
                })
              }
            >
              {k ? N.form[k] : L('Hammasi', 'All', 'Все', 'market.all.button')}
            </button>
          ))}
        </div>
        {open && (
          <div className="gr-fields" id="mk-fields">
            <label className="ad-field">
              {L('Turi', 'Category', 'Категория', 'market.category.label')}
              <select value={f.cat} onChange={(e) => set({ cat: e.target.value })}>
                <option value="">{L('Hammasi', 'All', 'Все', 'market.all.option')}</option>
                {(f.form ? CATS_OF[f.form] : CATS).map((c) => (
                  <option key={c} value={c}>
                    {N.cat[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className="ad-field">
              {L('Hudud', 'Region', 'Регион', 'market.region.label')}
              <select value={f.area} onChange={(e) => set({ area: e.target.value })}>
                <option value="">{L('Hammasi', 'All', 'Все', 'market.all-regions.option')}</option>
                {AREAS.map((c) => (
                  <option key={c} value={c}>
                    {N.area[c]}
                  </option>
                ))}
              </select>
            </label>
            <label className="ad-field">
              {L('Tartibi', 'Sort by', 'Порядок', 'market.sort.label')}
              <select
                value={f.sort}
                onChange={(e) => set({ sort: e.target.value === 'cheap' ? 'cheap' : 'new' })}
              >
                <option value="new">
                  {L('Avval yangilari', 'Newest first', 'Сначала новые', 'market.newest.option')}
                </option>
                <option value="cheap">
                  {L(
                    'Avval arzonlari',
                    'Cheapest first',
                    'Сначала дешёвые',
                    'market.cheapest.option',
                  )}
                </option>
              </select>
            </label>
          </div>
        )}
        <p className="gr-found" role="status">
          {L('{n} ta mahsulot', 'Products: {n}', 'Товаров: {n}', 'market.products-count.text', {
            n: data.total,
          })}
          {any && (
            <button
              type="button"
              onClick={() => {
                setQ('');
                set(NONE);
              }}
            >
              {L(
                'Filtrni tozalash',
                'Clear filters',
                'Сбросить фильтр',
                'market.clear-filters.button',
              )}
            </button>
          )}
        </p>
      </section>
      {error && <Lost retry={() => void load()} />}
      {data.list.length ? (
        <ul className="mk-list">
          {data.list.map((x) => (
            <Card key={x.id} x={x} />
          ))}
        </ul>
      ) : (
        <p className="fn-empty">
          {L(
            'Bu filtr bo‘yicha mahsulot topilmadi.',
            'Nothing matches these filters.',
            'По этому фильтру ничего не найдено.',
            'market.nothing-matches.empty',
          )}
        </p>
      )}
      {data.more && (
        <Button variant="outline" className="gr-next" disabled={busy} onClick={() => void next()}>
          {L('Yana ko‘rsatish', 'Show more', 'Показать ещё', 'market.show-more.button')}
        </Button>
      )}
    </>
  );
}
function Card({ x }: { x: ItemCard }) {
  const { lang } = useApp();
  const { L, N } = useNames();
  return (
    <li>
      <a className="mk-card" href={'#bozor/' + x.id}>
        <Pic id={x.pic} alt="" />
        <span className="mk-card-in">
          <b>{x.title}</b>
          <span className="mk-price">{priceOf(x.price, lang)}</span>
          <small>
            {[N.cat[x.cat], x.area && N.area[x.area]].filter(Boolean).join(' · ')}
            {x.mine && (
              <em className="px-badge">{L('Sizniki', 'Yours', 'Ваше', 'market.yours.text')}</em>
            )}
          </small>
        </span>
      </a>
    </li>
  );
}
