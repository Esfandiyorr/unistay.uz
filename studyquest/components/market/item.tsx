'use client';
import { useState } from 'react';
import { Ban, Flag, MessageCircle, PencilLine, ShieldCheck } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { Confirm } from '../admin/kit';
import { Lost, useGrantData, Wait } from '../grants/common';
import {
  Back,
  MARKET_API,
  Pic,
  priceOf,
  ReportSheet,
  useAct,
  useNames,
  useSellers,
} from './common';
import { Compose } from './chats';
import type { ChatPage, ItemPage, MarketData } from '@/lib/market';

/* 🛍 20: bitta e'lon — rasmlar, tavsif, sotuvchi (sayt yoki qisqa ism) va unga yozish. Telefon va manzil ko'rsatilmaydi. */
export function ItemView({ id }: { id: string }) {
  const { L } = useNames();
  const { data, error, load } = useGrantData<ItemPage>(
    MARKET_API + '?id=' + encodeURIComponent(id),
  );
  const back = (
    <Back href="#bozor">
      {L('Hamma mahsulotlar', 'All products', 'Все товары', 'market.all-products.link')}
    </Back>
  );
  return (
    <div className="gr mk">
      {back}
      {data ? (
        <Body x={data} reload={load} />
      ) : error ? (
        <Lost
          text={
            error.status === 404
              ? L(
                  'Bu e’lon topilmadi yoki endi faol emas',
                  'This listing was not found or is no longer active',
                  'Объявление не найдено или уже неактивно',
                  'market.not-found.text',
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
function Body({ x, reload }: { x: ItemPage; reload: () => Promise<void> }) {
  const { lang, toast } = useApp();
  const { L } = useNames();
  const { all } = useSellers();
  const [report, setReport] = useState(false);
  const [block, setBlock] = useState(false);
  const act = useAct();
  const d = x.data;
  return (
    <article className="mk-item">
      <Gallery d={d} />
      <div className="mk-main">
        <h1>{d.title}</h1>
        <p className="mk-price is-big">{priceOf(d.price, lang)}</p>
        {x.place !== 'live' && (
          <p className="mk-off" role="status">
            {x.place === 'sold'
              ? L('Sotilgan', 'Sold', 'Продано', 'market.sold-now.text')
              : L(
                  'E’lon hozir faol emas',
                  'The listing is not active now',
                  'Объявление сейчас неактивно',
                  'market.not-active.text',
                )}
          </p>
        )}
        <Facts d={d} />
        {x.mine ? (
          <div className="gr-acts">
            <Button asChild>
              <a href={'#bozor/elonlarim/' + x.id}>
                <PencilLine size={17} aria-hidden="true" />
                {L(
                  'E’lonni boshqarish',
                  'Manage the listing',
                  'Управлять объявлением',
                  'market.manage.button',
                )}
              </a>
            </Button>
          </div>
        ) : (
          <section
            className="panel mk-ask"
            aria-label={L('Sotuvchi', 'Seller', 'Продавец', 'market.seller.aria')}
          >
            <h2>
              {L(
                'Sotuvchi: {name}',
                'Seller: {name}',
                'Продавец: {name}',
                'market.seller-name.title',
                {
                  name: x.seller,
                },
              )}
            </h2>
            {x.chat ? (
              <Button asChild>
                <a href={'#bozor/xabarlar/' + x.chat}>
                  <MessageCircle size={17} aria-hidden="true" />
                  {L(
                    'Suhbatni ochish',
                    'Open the chat',
                    'Открыть переписку',
                    'market.open-chat.button',
                  )}
                </a>
              </Button>
            ) : x.blocked ? (
              <p className="muted">
                {L(
                  'Siz bu odamni bloklagansiz. «Xabarlar» bo‘limida blokdan chiqarasiz.',
                  'You blocked this person. You can unblock them in “Messages”.',
                  'Вы заблокировали этого человека. Разблокировать можно в «Сообщениях».',
                  'market.you-blocked.text',
                )}
              </p>
            ) : (
              <>
                <p>
                  {L(
                    'Sotib olish uchun shu yerdan yozing. Narx va topshirishni kelishib olasiz.',
                    'To buy it, write here. You agree on the price and delivery together.',
                    'Чтобы купить, напишите здесь. О цене и передаче вы договоритесь.',
                    'market.to-buy.text',
                  )}
                </p>
                <Compose
                  to={{ item: x.id }}
                  start={L(
                    'Salom! Bu hali sotuvdami?',
                    'Hello! Is this still available?',
                    'Здравствуйте! Это ещё продаётся?',
                    'market.still-available.placeholder',
                  )}
                  done={(c: ChatPage) => {
                    location.hash = 'bozor/xabarlar/' + c.chat.id;
                  }}
                />
              </>
            )}
            <p className="gr-note">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>
                {all
                  ? L(
                      'UniStay to‘lov olmaydi va yetkazib berishga kafolat bermaydi. Buyumni ko‘rmasdan pul o‘tkazmang.',
                      'UniStay does not take payments or guarantee delivery. Do not send money before you see the item.',
                      'UniStay не принимает оплату и не гарантирует доставку. Не переводите деньги, не увидев вещь.',
                      'market.no-payments.text',
                    )
                  : L(
                      'Mahsulotni olayotganda tekshirib oling, u qaytarib olinmaydi. Marketplace’da onlayn to‘lov yo‘q. Karta PIN-kodi, CVV yoki SMS-kodni hech kimga aytmang.',
                      'Check the product when you receive it, it cannot be returned. There is no online payment in the marketplace. Never share your card PIN, CVV or SMS code.',
                      'Проверьте товар при получении, он не подлежит возврату. Онлайн-оплаты в маркетплейсе нет. Никому не сообщайте PIN-код, CVV и код из SMS.',
                      'market.shop-payments.text',
                    )}{' '}
                <a href="#bozor/qoidalar">
                  {L(
                    'Qoidalar va savdo shartlari',
                    'Rules and sale terms',
                    'Правила и условия продажи',
                    'market.rules-more.link',
                  )}
                </a>
              </span>
            </p>
            <div className="mk-small">
              <button type="button" onClick={() => setReport(true)}>
                <Flag size={15} aria-hidden="true" />
                {L('Shikoyat qilish', 'Report', 'Пожаловаться', 'market.report.button')}
              </button>
              {!x.blocked && (
                <button type="button" onClick={() => setBlock(true)}>
                  <Ban size={15} aria-hidden="true" />
                  {L(
                    'Sotuvchini bloklash',
                    'Block the seller',
                    'Заблокировать продавца',
                    'market.block-seller.button',
                  )}
                </button>
              )}
            </div>
          </section>
        )}
      </div>
      {report && <ReportSheet to={{ item: x.id }} onClose={() => setReport(false)} />}
      {block && (
        <Confirm
          title={L(
            'Sotuvchini bloklaysizmi?',
            'Block the seller?',
            'Заблокировать продавца?',
            'market.block-seller.title',
          )}
          text={L(
            'Uning e’lonlari sizga ko‘rinmaydi va bir-biringizga yoza olmaysiz. Istalgan payt bekor qilasiz.',
            'You will not see their listings and cannot message each other. You can undo this at any time.',
            'Вы не увидите его объявлений и не сможете писать друг другу. Отменить можно в любой момент.',
            'market.block-means.text',
          )}
          yes={L('Bloklash', 'Block', 'Заблокировать', 'market.block.button')}
          no={L('Bekor qilish', 'Cancel', 'Отмена', 'market.cancel.button')}
          danger
          busy={act.busy}
          onYes={async () => {
            const r = await act.run(
              { op: 'block', item: x.id },
              L('Bloklandi', 'Blocked', 'Заблокирован', 'market.blocked.toast'),
            );
            if (r instanceof Error) toast(r.message);
            setBlock(false);
            if (x.chat) await reload();
            else location.hash = 'bozor';
          }}
          onClose={() => setBlock(false)}
        />
      )}
    </article>
  );
}
export function Gallery({ d }: { d: MarketData }) {
  const { L } = useNames();
  const [n, setN] = useState(0);
  const now = Math.min(n, Math.max(0, d.pics.length - 1));
  return (
    <div className="mk-gallery">
      <Pic key={d.pics[now] || 'none'} id={d.pics[now] || ''} alt={d.title} big />
      {d.pics.length > 1 && (
        <div className="mk-thumbs">
          {d.pics.map((p, i) => (
            <button
              key={p}
              type="button"
              className={i === now ? 'on' : ''}
              aria-pressed={i === now}
              aria-label={L('{n}-rasm', 'Picture {n}', 'Фото {n}', 'market.picture-n.aria', {
                n: i + 1,
              })}
              onClick={() => setN(i)}
            >
              <Pic id={p} alt="" />
            </button>
          ))}
        </div>
      )}
      {d.form === 'digital' && (
        <p className="gr-note">
          {L(
            'Bu namuna: ustiga belgi qo‘yilgan. Faylning o‘zi saytda saqlanmaydi.',
            'This is a sample with a watermark. The file itself is not stored on the site.',
            'Это образец с водяным знаком. Сам файл на сайте не хранится.',
            'market.sample-only.text',
          )}
        </p>
      )}
    </div>
  );
}
export function Facts({ d }: { d: MarketData }) {
  const { L, N } = useNames();
  const rows: [string, string][] = [
    [
      L('Turi', 'Category', 'Категория', 'market.fact-category.label'),
      N.form[d.form] + ' · ' + N.cat[d.cat],
    ],
    [L('Holati', 'Condition', 'Состояние', 'market.fact-condition.label'), N.cond[d.cond]],
    ...(d.form === 'digital'
      ? ([[L('Fayl', 'File', 'Файл', 'market.fact-file.label'), d.format]] as [string, string][])
      : []),
    ...(d.area && d.area !== 'online'
      ? ([[L('Hudud', 'Region', 'Регион', 'market.fact-region.label'), N.area[d.area]]] as [
          string,
          string,
        ][])
      : []),
    [
      L('Topshirish', 'Handover', 'Передача', 'market.fact-handover.label'),
      d.ship.map((s) => N.ship[s]).join(', '),
    ],
    [
      L('Kimniki', 'Whose it is', 'Чьё это', 'market.fact-origin.label'),
      d.origin ? N.origin[d.origin] : '',
    ],
    [
      L('Foydalanish huquqi', 'Usage rights', 'Права использования', 'market.fact-rights.label'),
      N.rights[d.rights],
    ],
  ];
  return (
    <>
      <p className="gr-about">{d.about}</p>
      <dl className="mk-facts">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
    </>
  );
}
