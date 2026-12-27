'use client';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Archive,
  CircleCheck,
  Copy,
  ImagePlus,
  MessageCircle,
  PackageOpen,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { Confirm } from '../admin/kit';
import { Lost, useGrantData, Wait } from '../grants/common';
import { shrink } from '../site-content';
import {
  Back,
  DecisionBox,
  Fault,
  MARKET_API,
  Pic,
  priceOf,
  StateBadge,
  useAct,
  useNames,
  useSellers,
} from './common';
import { responseError } from '@/lib/outcome';
import {
  AREAS,
  CATS_OF,
  CONDS_OF,
  EMPTY_ITEM,
  fitItem,
  FORMS,
  itemChanges,
  itemGaps,
  MARKET,
  needsCheck,
  ORIGINS_OF,
  privateIn,
  RIGHTS_OF,
  SHIPS_OF,
  type MarketData,
  type MyCase,
  type MyMarket,
} from '@/lib/market';

/* 🗂 20: sotuvchining e'lonlari — ro'yxat, qoralama va tahrir, tekshiruvga yuborish, sotildi, arxiv, e'tiroz. */
export function MyItems() {
  const { lang } = useApp();
  const { L, R } = useNames();
  const sells = useSellers();
  const { data, error, load } = useGrantData<MyMarket>(MARKET_API + '?view=mine');
  if (!data) return error ? <Lost retry={() => void load()} /> : <Wait />;
  return (
    <>
      {data.ban && <DecisionBox d={data.ban} onDone={() => void load()} />}
      {data.list.length ? (
        <ul className="mk-rows">
          {data.list.map((x) => (
            <li key={x.id}>
              <a href={'#bozor/elonlarim/' + x.id}>
                <Pic id={x.pic} alt="" />
                <span className="mk-row-main">
                  <b>
                    {x.title ||
                      L(
                        'Nomsiz qoralama',
                        'Untitled draft',
                        'Черновик без названия',
                        'market.untitled.text',
                      )}
                  </b>
                  <span>{priceOf(x.price, lang)}</span>
                  {x.decision && <small className="fn-diff">{R[x.decision.reason]}</small>}
                </span>
                <span className="mk-row-side">
                  <StateBadge
                    stage={x.stage}
                    place={x.place}
                    back={x.decision?.kind === 'reject'}
                  />
                  {x.chats > 0 && (
                    <small className={x.fresh ? 'is-new' : ''}>
                      <MessageCircle size={14} aria-hidden="true" />{' '}
                      {x.fresh
                        ? L('{n} ta yangi', '{n} new', 'новых: {n}', 'market.fresh-messages.text', {
                            n: x.fresh,
                          })
                        : x.chats}
                    </small>
                  )}
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : !sells.me ? (
        <AdminOnly />
      ) : (
        <section className="panel gr-empty">
          <PackageOpen size={30} aria-hidden="true" />
          <h2>
            {L(
              'Hali e’loningiz yo‘q',
              'You have no listings yet',
              'У вас пока нет объявлений',
              'market.no-listings.title',
            )}
          </h2>
          <p>
            {L(
              'Rasm qo‘ying, bir-ikki gap yozing va tekshiruvga yuboring.',
              'Add a picture, write a sentence or two and send it for review.',
              'Добавьте фото, напишите пару предложений и отправьте на проверку.',
              'market.add-picture-write.text',
            )}
          </p>
        </section>
      )}
    </>
  );
}

const BackMine = () => {
  const { L } = useNames();
  return (
    <Back href="#bozor/elonlarim">
      {L('E’lonlarim', 'My listings', 'Мои объявления', 'market.my-listings-back.link')}
    </Back>
  );
};
// yozib turgan yangi e'lon boshqa sahifaga o'tib qaytganda yo'qolmasin (brauzer yangilanguncha, shu hisob uchun)
let kept: { uid: string; data: MarketData } | null = null;
/** Qoidalar tasdiqlanmagan: qoralama saqlanadi, tekshiruvga yuborish esa keyin ochiladi. */
function NotOpen() {
  const { L } = useNames();
  return (
    <p className="gr-note">
      {L(
        'Marketplace hali ochilmagan: qoidalar tasdiqlangach, e’lonni tekshiruvga yuborasiz.',
        'The marketplace is not open yet. You can send the listing once its rules are approved.',
        'Маркетплейс ещё не открыт. Отправить объявление можно будет после утверждения правил.',
        'market.not-open-yet.text',
      )}
    </p>
  );
}
/** Hozircha e'lonni faqat administrator beradi (modul «market-sellers» yopiq). */
function AdminOnly() {
  const { L } = useNames();
  return (
    <section className="panel gr-empty">
      <PackageOpen size={30} aria-hidden="true" />
      <h2>
        {L(
          'Hozircha mahsulotni faqat UniStay sotadi',
          'For now, only UniStay sells products',
          'Пока товары продаёт только UniStay',
          'market.admin-only.title',
        )}
      </h2>
      <p>
        {L(
          'Siz mahsulotlarni ko‘rasiz va sotib olish uchun sayt ichida yozasiz.',
          'You can browse the products and write inside the site to buy.',
          'Вы можете смотреть товары и писать на сайте, чтобы купить.',
          'market.admin-only.text',
        )}
      </p>
      <Button asChild variant="outline">
        <a href="#bozor">
          {L('Mahsulotlarni ko‘rish', 'See the products', 'Смотреть товары', 'market.see.button')}
        </a>
      </Button>
    </section>
  );
}
export function NewItem() {
  const sells = useSellers();
  return sells.me ? (
    <NewForm />
  ) : (
    <div className="gr mk">
      <AdminOnly />
    </div>
  );
}
function NewForm() {
  const { data } = useApp();
  const { L } = useNames();
  const { data: my, error, load } = useGrantData<MyMarket>(MARKET_API + '?view=mine');
  const uid = data?.user?.id || '';
  return (
    <div className="gr mk">
      <BackMine />
      <h1 className="mk-h1">
        {L('Yangi e’lon', 'New listing', 'Новое объявление', 'market.new-listing.title')}
      </h1>
      {my?.ban && <DecisionBox d={my.ban} onDone={() => void load()} />}
      {my || error ? (
        <Form
          id={null}
          v={0}
          data={kept?.uid === uid ? kept.data : EMPTY_ITEM}
          pub={null}
          closed={!!my && (!!my.ban || !my.open)}
          onType={(d) => {
            kept = { uid, data: d };
          }}
          onSaved={(c) => {
            kept = null;
            location.hash = 'bozor/elonlarim/' + c.item.id;
          }}
        />
      ) : (
        <Wait />
      )}
      {my && !my.open && <NotOpen />}
    </div>
  );
}
export function MyItemPage({ id }: { id: string }) {
  const { L } = useNames();
  const { data, error, load, set } = useGrantData<MyCase>(
    MARKET_API + '?view=edit&id=' + encodeURIComponent(id),
  );
  return (
    <div className="gr mk">
      <BackMine />
      {data ? (
        <Mine c={data} set={set} reload={load} />
      ) : error ? (
        <Lost
          text={
            error.status === 404
              ? L(
                  'E’lon topilmadi',
                  'Listing not found',
                  'Объявление не найдено',
                  'market.listing-not-found.text',
                )
              : undefined
          }
          retry={() => void load()}
        />
      ) : (
        <Wait />
      )}
    </div>
  );
}
type Ask = '' | 'sold' | 'archive' | 'drop';
function Mine({
  c,
  set,
  reload,
}: {
  c: MyCase;
  set: (c: MyCase) => void;
  reload: () => Promise<void>;
}) {
  const { data: app } = useApp();
  const { L } = useNames();
  const sells = useSellers();
  const [ask, setAsk] = useState<Ask>('');
  // administrator o'z e'lonini «Bugungi ishlar»da o'zi tekshirib chiqaradi
  const review = app?.user?.role === 'admin' && !!app.enabledModules?.includes('admin-tasks');
  const act = useAct();
  const { item } = c;
  const { place, stage } = item;
  const run = async (op: string, ok?: string) => {
    const r = await act.run<MyCase | { gone: true }>({ op, id: item.id, v: c.v }, ok);
    setAsk('');
    if (r instanceof Error) {
      if (r.code === 'STALE') await reload();
      return;
    }
    if ('gone' in r) location.hash = 'bozor/elonlarim';
    else set(r);
  };
  const asks: Record<Exclude<Ask, ''>, { title: string; text: string; yes: string; ok: string }> = {
    sold: {
      title: L(
        'Sotildi deb belgilaysizmi?',
        'Mark it as sold?',
        'Отметить как проданное?',
        'market.mark-sold.title',
      ),
      text: L(
        'E’lon ro‘yxat va qidiruvdan olinadi, u qayta faol bo‘lmaydi. Yozishgan xaridorlarga xabar boradi.',
        'The listing leaves the list and search and cannot be active again. Buyers who wrote to you will be told.',
        'Объявление уйдёт из списка и поиска и больше не станет активным. Написавшим покупателям придёт уведомление.',
        'market.mark-sold.text',
      ),
      yes: L('Sotildi', 'Sold', 'Продано', 'market.mark-sold.button'),
      ok: L(
        'Sotildi deb belgilandi',
        'Marked as sold',
        'Отмечено как проданное',
        'market.marked-sold.toast',
      ),
    },
    archive: {
      title: L(
        'Arxivga olasizmi?',
        'Move it to the archive?',
        'Перенести в архив?',
        'market.to-archive.title',
      ),
      text: L(
        'E’lon saytdan ketadi. Qaytarmoqchi bo‘lsangiz, u yana tekshiruvdan o‘tadi.',
        'The listing leaves the site. To bring it back it has to be reviewed again.',
        'Объявление уйдёт с сайта. Чтобы вернуть его, понадобится новая проверка.',
        'market.to-archive.text',
      ),
      yes: L('Arxivga olish', 'Archive', 'В архив', 'market.to-archive.button'),
      ok: L('Arxivga olindi', 'Archived', 'Перенесено в архив', 'market.archived.toast'),
    },
    drop: {
      title: L(
        'Qoralama o‘chirilsinmi?',
        'Delete the draft?',
        'Удалить черновик?',
        'market.delete-draft.title',
      ),
      text: L(
        'Matni va rasmlari butunlay o‘chadi.',
        'Its text and pictures are deleted for good.',
        'Текст и фото удалятся навсегда.',
        'market.delete-draft.text',
      ),
      yes: L('O‘chirish', 'Delete', 'Удалить', 'market.delete-draft.button'),
      ok: L('O‘chirildi', 'Deleted', 'Удалено', 'market.deleted.toast'),
    },
  };
  return (
    <>
      <div className="mk-state">
        <h1 className="mk-h1">
          {item.title ||
            L('Nomsiz qoralama', 'Untitled draft', 'Черновик без названия', 'market.untitled.text')}
        </h1>
        <StateBadge stage={stage} place={place} back={item.decision?.kind === 'reject'} />
        <div className="gr-acts">
          {(place === 'live' || place === 'sold') && (
            <a className="gr-link" href={'#bozor/' + item.id}>
              {L(
                'Saytdagi ko‘rinishi',
                'See it on the site',
                'Посмотреть на сайте',
                'market.see-on-site.link',
              )}
            </a>
          )}
          {item.chats > 0 && (
            <a className="gr-link" href="#bozor/xabarlar">
              {L('Yozishmalar: {n}', 'Chats: {n}', 'Переписок: {n}', 'market.chats-count.link', {
                n: item.chats,
              })}
            </a>
          )}
          {place === 'live' && (
            <>
              <Button size="sm" disabled={act.busy} onClick={() => setAsk('sold')}>
                <CircleCheck size={16} aria-hidden="true" />
                {L('Sotildi', 'Sold', 'Продано', 'market.sold.button')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={act.busy}
                onClick={() => setAsk('archive')}
              >
                <Archive size={16} aria-hidden="true" />
                {L('Arxivga', 'Archive', 'В архив', 'market.archive.button')}
              </Button>
            </>
          )}
          {sells.me && (place === 'sold' || place === 'archive') && (
            <Button
              size="sm"
              variant="outline"
              disabled={act.busy}
              onClick={() => void run('copy')}
            >
              <Copy size={16} aria-hidden="true" />
              {L(
                'Shunday yangi e’lon',
                'New listing like this',
                'Новое такое же',
                'market.copy.button',
              )}
            </Button>
          )}
          {place === 'none' && stage === 'draft' && (
            <Button size="sm" variant="outline" disabled={act.busy} onClick={() => setAsk('drop')}>
              <Trash2 size={16} aria-hidden="true" />
              {L('O‘chirish', 'Delete', 'Удалить', 'market.delete.button')}
            </Button>
          )}
        </div>
      </div>
      <Fault text={act.error} />
      {c.ban && <DecisionBox d={c.ban} onDone={() => void reload()} />}
      {item.decision && stage !== 'review' && (
        <DecisionBox key={item.decision.id} d={item.decision} onDone={() => void reload()} />
      )}
      {!sells.me ? (
        <AdminOnly />
      ) : place === 'sold' ? (
        <p className="gr-note">
          {L(
            'Sotilgan e’lon o‘zgarmaydi. Yana sotmoqchi bo‘lsangiz, shunday yangi e’lon oching.',
            'A sold listing cannot be changed. To sell another one, make a new listing like this.',
            'Проданное объявление нельзя изменить. Чтобы продать ещё, создайте новое такое же.',
            'market.sold-is-final.text',
          )}
        </p>
      ) : stage === 'review' ? (
        <section className="panel mk-wait">
          <p>
            {place === 'live'
              ? L(
                  'Yangi matn tekshiruvda. Saytda hozircha oldingi nusxa turibdi.',
                  'The new version is in review. The site still shows the previous one.',
                  'Новая версия на проверке. На сайте пока прежняя.',
                  'market.new-in-review.text',
                )
              : review
                ? L(
                    'E’lon hali saytda ko‘rinmaydi. O‘zingiz tekshirib, saytga chiqarasiz.',
                    'The listing is not on the site yet. You can review and publish it yourself.',
                    'Объявления ещё нет на сайте. Вы можете проверить и опубликовать его сами.',
                    'market.review-yourself.text',
                  )
                : L(
                    'Moderator e’loningizni ko‘rib chiqmoqda. Natijasini xabar qilamiz.',
                    'A moderator is reviewing your listing. We will tell you the result.',
                    'Модератор проверяет ваше объявление. Мы сообщим о результате.',
                    'market.in-review.text',
                  )}
          </p>
          {review && (
            <Button asChild>
              <a href={'#ishlar/bozor/' + item.id}>
                {L(
                  'Tekshirib, saytga chiqarish',
                  'Review and publish',
                  'Проверить и опубликовать',
                  'market.review-publish.button',
                )}
              </a>
            </Button>
          )}
          <Button variant="outline" disabled={act.busy} onClick={() => void run('withdraw')}>
            {L(
              'Qaytarib olib, tahrirlash',
              'Take it back to edit',
              'Забрать и изменить',
              'market.withdraw.button',
            )}
          </Button>
        </section>
      ) : (
        <Form
          key={c.v}
          id={item.id}
          v={c.v}
          data={c.data}
          pub={place === 'live' ? c.pub : null}
          archived={place === 'archive'}
          closed={!!c.ban || !c.open}
          onSaved={set}
          onStale={reload}
        />
      )}
      {sells.me && !c.open && stage === 'draft' && <NotOpen />}
      {ask && (
        <Confirm
          title={asks[ask].title}
          text={asks[ask].text}
          yes={asks[ask].yes}
          no={L('Bekor qilish', 'Cancel', 'Отмена', 'market.cancel.button')}
          danger={ask === 'drop'}
          busy={act.busy}
          onYes={() => void run(ask, asks[ask].ok)}
          onClose={() => setAsk('')}
        />
      )}
    </>
  );
}

/* ---------- ✍️ e'lon matni ---------- */
function Form({
  id,
  v,
  data,
  pub,
  archived,
  closed,
  onType,
  onSaved,
  onStale,
}: {
  id: string | null;
  v: number;
  data: MarketData;
  /** saytdagi nusxa: undan farqi nimaga qayta tekshiruv kerakligini ko'rsatadi */
  pub: MarketData | null;
  archived?: boolean;
  closed?: boolean;
  onType?: (d: MarketData) => void;
  onSaved: (c: MyCase) => void;
  onStale?: () => Promise<void>;
}) {
  const { L, N, G, P } = useNames();
  const [d, setD] = useState(data);
  const [agree, setAgree] = useState(false);
  const [tried, setTried] = useState(false);
  const [loading, setLoading] = useState(false);
  const act = useAct();
  const top = useRef<HTMLParagraphElement>(null);
  const set = (x: Partial<MarketData>) => {
    const next = fitItem({ ...d, ...x });
    setD(next);
    onType?.(next);
  };
  const dirty = useMemo(() => itemChanges(data, d).length > 0, [data, d]);
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', stop);
    return () => window.removeEventListener('beforeunload', stop);
  }, [dirty]);
  const clean = { ...d, title: d.title.trim(), about: d.about.trim(), format: d.format.trim() };
  const gaps = itemGaps(clean);
  const found = [...new Set([d.title, d.about, d.format].flatMap(privateIn))];
  // saytdagi e'londa faqat narx, hudud yoki topshirish o'zgarsa — tekshiruvsiz yangilanadi
  const simple = !!pub && !needsCheck(itemChanges(pub, clean));
  const bad = (g: (typeof gaps)[number]) => tried && gaps.includes(g);
  const save = async (send: boolean) => {
    if (send || simple) {
      setTried(true);
      if (gaps.length) {
        top.current?.scrollIntoView({ block: 'center' });
        return;
      }
    }
    let c: MyCase | null = null;
    if (dirty || id === null) {
      const r = await act.run<MyCase>(
        { op: 'write', id, v, data: clean },
        send
          ? undefined
          : simple
            ? L(
                'Saytda yangilandi',
                'Updated on the site',
                'Обновлено на сайте',
                'market.updated.toast',
              )
            : L(
                'Qoralama saqlandi',
                'Draft saved',
                'Черновик сохранён',
                'market.draft-saved.toast',
              ),
      );
      if (r instanceof Error) {
        if ((r as { code?: string }).code === 'STALE') await onStale?.();
        return;
      }
      c = r;
    }
    if (send) {
      const r = await act.run<MyCase>(
        { op: 'submit', id: c?.item.id || id, v: c ? c.v : v, agree: true },
        L(
          'Tekshiruvga yuborildi',
          'Sent for review',
          'Отправлено на проверку',
          'market.sent-for-review.toast',
        ),
      );
      // saqlangani yo'qolmaydi: yuborilmagan bo'lsa ham yangi versiya ochiladi
      if (!(r instanceof Error)) c = r;
    }
    if (c) onSaved(c);
  };
  const choice = <K extends 'cat' | 'cond' | 'origin' | 'rights'>(
    key: K,
    label: string,
    list: readonly MarketData[K][],
    names: Record<string, string>,
    hint?: string,
  ) => (
    <label className="ad-field">
      {label}
      <select
        value={d[key]}
        aria-invalid={key === 'origin' && bad('origin') ? true : undefined}
        onChange={(e) => set({ [key]: e.target.value } as Partial<MarketData>)}
      >
        {key === 'origin' && (
          <option value="" disabled>
            {L('Tanlang', 'Choose', 'Выберите', 'market.choose.option')}
          </option>
        )}
        {list.map((x) => (
          <option key={x} value={x}>
            {names[x]}
          </option>
        ))}
      </select>
      {hint && <small>{hint}</small>}
    </label>
  );
  return (
    <form
      className="mk-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save(false);
      }}
    >
      <Part title={L('Mahsulot', 'Product', 'Товар', 'market.product.title')}>
        <div
          className="fn-seg"
          role="group"
          aria-label={L('Mahsulot ko‘rinishi', 'Product form', 'Вид товара', 'market.form.aria')}
        >
          {FORMS.map((f) => (
            <button
              key={f}
              type="button"
              className={d.form === f ? 'on' : ''}
              aria-pressed={d.form === f}
              onClick={() =>
                // raqamli mahsulot rasmi belgili bo'ladi, shuning uchun rasmlar qayta yuklanadi
                f !== d.form && set({ form: f, pics: [], rights: RIGHTS_OF[f][0] })
              }
            >
              {N.form[f]}
            </button>
          ))}
        </div>
        <div className="ad-grid">
          {choice(
            'cat',
            L('Turi', 'Category', 'Категория', 'market.category.label'),
            CATS_OF[d.form],
            N.cat,
          )}
          {choice(
            'cond',
            L('Holati', 'Condition', 'Состояние', 'market.condition.label'),
            CONDS_OF[d.form],
            N.cond,
          )}
        </div>
        <label className="ad-field">
          {L('Nomi', 'Name', 'Название', 'market.name.label')}
          <input
            value={d.title}
            maxLength={MARKET.title}
            aria-invalid={bad('title') || undefined}
            placeholder={L(
              'Masalan: qo‘lda tikilgan so‘zana',
              'For example: hand-embroidered suzani',
              'Например: сюзане ручной вышивки',
              'market.name-example.placeholder',
            )}
            onChange={(e) => set({ title: e.target.value })}
          />
        </label>
        <label className="ad-field">
          {L('Qisqa tavsif', 'Short description', 'Краткое описание', 'market.description.label')}
          <textarea
            value={d.about}
            maxLength={MARKET.about}
            aria-invalid={bad('about') || undefined}
            onChange={(e) => set({ about: e.target.value })}
          />
          <small>
            {L(
              'O‘lchami, materiali, kamchiligi. Telefon, havola va manzil yozmang: xaridor sizga shu yerda yozadi.',
              'Size, material, any defects. Do not add a phone, link or address: buyers write to you here.',
              'Размер, материал, недостатки. Не указывайте телефон, ссылки и адрес: покупатель напишет вам здесь.',
              'market.description.hint',
            )}
          </small>
        </label>
        {found.length > 0 && (
          <p className="form-error" role="alert">
            {L(
              'Matnda bor: {what}. Olib tashlang.',
              'The text contains {what}. Please remove it.',
              'В тексте есть: {what}. Уберите это.',
              'market.text-contains.error',
              {
                what: found.map((k) => P[k]).join(', '),
              },
            )}
          </p>
        )}
        {d.form === 'digital' && (
          <label className="ad-field">
            {L(
              'Fayl turi va hajmi',
              'File type and size',
              'Тип и объём файла',
              'market.file-type.label',
            )}
            <input
              value={d.format}
              maxLength={MARKET.format}
              aria-invalid={bad('format') || undefined}
              placeholder={L(
                'PPTX, 24 slayd',
                'PPTX, 24 slides',
                'PPTX, 24 слайда',
                'market.file-type.placeholder',
              )}
              onChange={(e) => set({ format: e.target.value })}
            />
          </label>
        )}
      </Part>
      <Part title={L('Rasmlar', 'Pictures', 'Фото', 'market.pictures.title')}>
        <Pics d={d} bad={bad('pics')} set={(pics) => set({ pics })} onBusy={setLoading} />
      </Part>
      <Part
        title={L(
          'Narx va topshirish',
          'Price and handover',
          'Цена и передача',
          'market.price-handover.title',
        )}
      >
        <Price value={d.price} set={(price) => set({ price })} />
        {d.form === 'thing' && (
          <>
            <label className="ad-field">
              {L('Hudud', 'Region', 'Регион', 'market.region.label')}
              <select
                value={d.area}
                aria-invalid={bad('area') || undefined}
                onChange={(e) => set({ area: e.target.value as MarketData['area'] })}
              >
                <option value="" disabled>
                  {L('Tanlang', 'Choose', 'Выберите', 'market.choose.option')}
                </option>
                {AREAS.filter((x) => x !== 'online').map((x) => (
                  <option key={x} value={x}>
                    {N.area[x]}
                  </option>
                ))}
              </select>
              <small>
                {L(
                  'Faqat viloyat ko‘rinadi. Uchrashuv joyini yozishmada kelishasiz.',
                  'Only the region is shown. You agree on a meeting place in the chat.',
                  'Виден только регион. О месте встречи договоритесь в переписке.',
                  'market.region.hint',
                )}
              </small>
            </label>
            <fieldset className="mk-radios" aria-invalid={bad('ship') || undefined}>
              <legend>
                {L(
                  'Qanday topshirasiz?',
                  'How do you hand it over?',
                  'Как передадите?',
                  'market.how-hand-over.label',
                )}
              </legend>
              {SHIPS_OF.thing.map((s) => (
                <label key={s} className="fn-check">
                  <input
                    type="checkbox"
                    checked={d.ship.includes(s)}
                    onChange={(e) =>
                      set({
                        ship: e.target.checked ? [...d.ship, s] : d.ship.filter((x) => x !== s),
                      })
                    }
                  />
                  <span>{N.ship[s]}</span>
                </label>
              ))}
            </fieldset>
          </>
        )}
      </Part>
      <Part title={L('Huquqlar', 'Rights', 'Права', 'market.rights.title')}>
        <div className="ad-grid">
          {choice(
            'origin',
            L('Bu kimniki?', 'Whose is it?', 'Чьё это?', 'market.origin.label'),
            ORIGINS_OF[d.form],
            N.origin,
          )}
          {choice(
            'rights',
            L(
              'Xaridor nima oladi?',
              'What does the buyer get?',
              'Что получит покупатель?',
              'market.rights.label',
            ),
            RIGHTS_OF[d.form],
            N.rights,
          )}
        </div>
      </Part>
      {tried && gaps.length > 0 && (
        <p className="form-error" role="alert" ref={top}>
          {gaps
            .map((g) => G[g])
            .filter(Boolean)
            .join('. ')}
          .
        </p>
      )}
      <Fault text={act.error} />
      {simple ? (
        <div className="ad-actions">
          <Button disabled={act.busy || loading || !dirty}>
            {L(
              'Saytda yangilash',
              'Update on the site',
              'Обновить на сайте',
              'market.update.button',
            )}
          </Button>
          <small className="muted">
            {L(
              'Narx, hudud va topshirish darhol yangilanadi. Boshqa o‘zgarishlarni moderator ko‘radi.',
              'Price, region and handover update at once. Other changes go to a moderator.',
              'Цена, регион и передача обновятся сразу. Остальное увидит модератор.',
              'market.update-at-once.hint',
            )}
          </small>
        </div>
      ) : (
        <>
          {!closed && (
            <label className="fn-check">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>
                {L(
                  'Marketplace qoidalariga rioya qilaman, bu mahsulotni sotishga haqliman.',
                  'I follow the marketplace rules and have the right to sell this product.',
                  'Я соблюдаю правила маркетплейса и имею право продавать этот товар.',
                  'market.agree-rules.label',
                )}{' '}
                <a href="#bozor/qoidalar" target="_blank" rel="noreferrer">
                  {L('Qoidalar', 'Rules', 'Правила', 'market.agree-rules.link')}
                </a>
              </span>
            </label>
          )}
          <div className="ad-actions">
            {!closed && (
              <Button
                type="button"
                disabled={act.busy || loading || !agree || (!dirty && !!pub)}
                onClick={() => void save(true)}
              >
                {L(
                  'Tekshiruvga yuborish',
                  'Send for review',
                  'Отправить на проверку',
                  'market.send-for-review.button',
                )}
              </Button>
            )}
            {!archived && (
              <Button variant="outline" disabled={act.busy || loading || (!dirty && id !== null)}>
                {L(
                  'Qoralama saqlash',
                  'Save draft',
                  'Сохранить черновик',
                  'market.save-draft.button',
                )}
              </Button>
            )}
          </div>
        </>
      )}
    </form>
  );
}
const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="panel mk-part" aria-label={title}>
    <h2>{title}</h2>
    {children}
  </section>
);
function Price({ value, set }: { value: number | null; set: (v: number | null) => void }) {
  const { L } = useNames();
  const [text, setText] = useState(value === null ? '' : String(value));
  // «Kelishiladi» belgisi olinganda narx maydoni bo'sh ochiladi
  const [open, setOpen] = useState(value !== null);
  const n = Number(text);
  const wrong = open && (!text || n < MARKET.priceMin || n > MARKET.priceMax);
  return (
    <div className="mk-pricing">
      <label className="ad-field">
        {L('Narxi, so‘m', 'Price, UZS', 'Цена, сум', 'market.price.label')}
        <input
          inputMode="numeric"
          disabled={!open}
          maxLength={13}
          value={text.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}
          onChange={(e) => {
            const raw = e.target.value.replace(/\D/g, '').slice(0, 10);
            setText(raw);
            const v = Number(raw);
            set(raw && v >= MARKET.priceMin && v <= MARKET.priceMax ? v : null);
          }}
        />
        {wrong && (
          <small>
            {L(
              'Kamida 500 so‘m. Bo‘sh qolsa, «Kelishiladi» deb chiqadi.',
              'At least 500 UZS. If empty, it shows as “Negotiable”.',
              'Не меньше 500 сум. Если пусто, будет «Договорная».',
              'market.price.hint',
            )}
          </small>
        )}
      </label>
      <label className="fn-check">
        <input
          type="checkbox"
          checked={!open}
          onChange={(e) => {
            setOpen(!e.target.checked);
            if (e.target.checked) {
              setText('');
              set(null);
            }
          }}
        />
        <span>{L('Kelishiladi', 'Negotiable', 'Договорная', 'market.negotiable.label')}</span>
      </label>
    </div>
  );
}
/** Rasmlar: har biri serverda qayta yoziladi (joylashuv ma'lumoti qolmaydi), raqamli mahsulotda belgi bosiladi. */
function Pics({
  d,
  bad,
  set,
  onBusy,
}: {
  d: MarketData;
  bad: boolean;
  set: (pics: string[]) => void;
  onBusy: (on: boolean) => void;
}) {
  const { request } = useApp();
  const { L } = useNames();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const digital = d.form === 'digital';
  const room = MARKET.pics - d.pics.length;
  const add = async (files: File[]) => {
    if (!files.length || busy) return;
    setBusy(true);
    onBusy(true);
    setError('');
    let pics = d.pics;
    try {
      for (const f of files) {
        if (pics.length >= MARKET.pics) break;
        const body = f.type === 'application/pdf' ? f : await shrink(f, 1600);
        const r = await request(MARKET_API + '/pic' + (digital ? '?sample=1' : ''), {
          method: 'POST',
          headers: { 'Content-Type': body.type || 'application/octet-stream' },
          body,
        });
        if (!r.ok) throw await responseError(r);
        pics = [...pics, ...((await r.json()) as { pics: string[] }).pics].slice(0, MARKET.pics);
        set(pics);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      onBusy(false);
    }
  };
  return (
    <>
      <ul className="mk-pics">
        {d.pics.map((p, i) => (
          <li key={p}>
            <Pic
              id={p}
              alt={L('{n}-rasm', 'Picture {n}', 'Фото {n}', 'market.picture-n.aria', { n: i + 1 })}
            />
            {i > 0 ? (
              <button
                type="button"
                className="mk-first"
                onClick={() => set([p, ...d.pics.filter((x) => x !== p)])}
              >
                {L('Asosiy qilish', 'Make main', 'Сделать главным', 'market.make-main.button')}
              </button>
            ) : (
              <span className="mk-first">
                {L('Asosiy', 'Main', 'Главное', 'market.main-picture.text')}
              </span>
            )}
            <button
              type="button"
              className="mk-x"
              aria-label={L(
                '{n}-rasmni olib tashlash',
                'Remove picture {n}',
                'Убрать фото {n}',
                'market.remove-picture.aria',
                { n: i + 1 },
              )}
              onClick={() => set(d.pics.filter((x) => x !== p))}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
        {room > 0 && (
          <li>
            <label className={'mk-add' + (bad ? ' is-bad' : '')} aria-busy={busy}>
              <ImagePlus size={24} aria-hidden="true" />
              {busy
                ? L('Yuklanmoqda…', 'Uploading…', 'Загрузка…', 'market.uploading.text')
                : L('Rasm qo‘shish', 'Add a picture', 'Добавить фото', 'market.add-picture.button')}
              <input
                type="file"
                multiple
                disabled={busy}
                accept={'image/jpeg,image/png,image/webp' + (digital ? ',application/pdf' : '')}
                onChange={(e) => {
                  const files = [...(e.target.files || [])];
                  e.target.value = '';
                  void add(files);
                }}
              />
            </label>
          </li>
        )}
      </ul>
      <Fault text={error} />
      <p className="gr-note">
        {digital
          ? L(
              'Rasm yoki PDF yuklang, {n} tagacha sahifa. Ustiga «Namuna» belgisi qo‘yiladi, asl fayl saqlanmaydi. Mahsulotning o‘zini bu yerga yuklamang.',
              'Upload a picture or PDF, up to {n} pages. We add a “Sample” mark and do not keep the original. Do not upload the product itself here.',
              'Загрузите фото или PDF, до {n} страниц. Мы поставим знак «Образец», исходный файл не сохраняем. Сам товар сюда не загружайте.',
              'market.sample-pictures.hint',
              { n: MARKET.pics },
            )
          : L(
              '{n} tagacha o‘z rasmingiz. Suratga olingan joy ma’lumoti rasmdan o‘chiriladi. Hujjat, manzil va odam yuzi ko‘rinmasin.',
              'Up to {n} pictures of your own. The place where a photo was taken is removed from it. No documents, addresses or faces, please.',
              'До {n} собственных фото. Данные о месте съёмки удаляются. На фото не должно быть документов, адресов и лиц.',
              'market.own-pictures.hint',
              { n: MARKET.pics },
            )}
      </p>
    </>
  );
}
