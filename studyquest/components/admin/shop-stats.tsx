'use client';
import { ShoppingBag, TriangleAlert } from 'lucide-react';
import { useApp } from '../provider';
import { tr } from '@/lib/points';
import { money } from '@/lib/commerce/money';
import { PAY_STATES, type PayState } from '@/lib/commerce/pay-state';
import type { NotReady, ShopFunnel } from '@/lib/shop-stats';
import type { Vars } from '@/lib/cms/runtime';
import { LoadFail, useAdminData } from './kit';

/* 🛒 Administrator: xarid bosqichlari va sotuvga tayyor bo'lmagan mahsulotlar. Ikki xil birlik (tashrif va xarid)
   bir-biriga bo'linmaydi — foiz faqat bir xil birlikdagi oldingi bosqichga nisbatan. */
const useL = () => {
  const { lang } = useApp();
  return (uz: string, en: string, ru: string, vars?: Vars) => tr(lang, uz, en, ru, undefined, vars);
};
const num = (n: number) => n.toLocaleString('ru-RU').replace(/\u00a0/g, ' ');

export function ShopSteps({ shop: s }: { shop: ShopFunnel }) {
  const L = useL();
  const v = s.visits,
    d = s.deals;
  type Step = {
    id: string;
    name: string;
    n: number | null;
    of?: number;
    left?: string;
    note?: string;
  };
  const visits = L('tashrif', 'visits', 'визитов'),
    deals = L('xarid', 'purchases', 'покупок');
  const left = (n: number, uz: string, en: string, ru: string) =>
    n > 0 ? L(uz, en, ru, { n: num(n) }) : '';
  const steps: (Step & { unit: string })[] = [
    {
      id: 'visit',
      name: L('Tashrif', 'Visit', 'Визит'),
      n: v && v.all,
      unit: visits,
      left: v
        ? left(
            v.all - v.view,
            '{n} tashrifda mahsulot ochilmagan',
            '{n} visits opened no product',
            'Визитов без просмотра товара: {n}',
          )
        : '',
    },
    {
      id: 'view',
      name: L('Mahsulotni ko‘rish', 'Viewed a product', 'Просмотр товара'),
      n: v && v.view,
      of: v?.all,
      unit: visits,
      left: v
        ? left(
            v.view - v.buy,
            '{n} tashrifda ko‘rib, xarid boshlanmagan',
            '{n} visits viewed but started no purchase',
            'Визитов с просмотром, но без покупки: {n}',
          )
        : '',
    },
    {
      id: 'join',
      name: L('Ro‘yxatdan o‘tish', 'Signed up', 'Регистрация'),
      n: s.joined,
      unit: L('yangi hisob', 'new accounts', 'новых аккаунтов'),
      note: v
        ? L(
            'Mehmon bo‘lib mahsulot ko‘rgan {g} tashrif bor; {j} tashrifda ro‘yxatdan o‘tishgan.',
            '{g} visits viewed a product as a guest; {j} visits included a sign-up.',
            'Визитов, где товар смотрел гость: {g}; визитов с регистрацией: {j}.',
            { g: num(v.guest), j: num(v.join) },
          )
        : '',
    },
    {
      id: 'start',
      name: L('Xaridni boshlash', 'Started a purchase', 'Начало покупки'),
      n: d.started,
      unit: deals,
      left: left(
        d.started - d.claimed,
        '{n} tasida to‘lov xabari yo‘q',
        '{n} without a payment message',
        'Без сообщения об оплате: {n}',
      ),
      note: s.dropped
        ? L(
            '{n} tasi to‘lanmasdan bekor qilingan.',
            '{n} were cancelled before payment.',
            'Отменено до оплаты: {n}.',
            { n: num(s.dropped) },
          )
        : '',
    },
    {
      id: 'pay',
      name: L('To‘lov haqida xabar', 'Payment message sent', 'Сообщение об оплате'),
      n: d.claimed,
      of: d.started,
      unit: deals,
      left: left(
        d.claimed - d.confirmed,
        '{n} tasida pul bankda tasdiqlanmagan',
        '{n} not confirmed at the bank',
        'Не подтверждено банком: {n}',
      ),
      note: L(
        'Bu — foydalanuvchining «To‘lov qildim» xabari, hali tushum emas.',
        'This is the buyer’s “I have paid” message, not income yet.',
        'Это сообщение покупателя «Я оплатил», ещё не поступление.',
      ),
    },
    {
      id: 'confirm',
      name: L('Bankda tasdiqlangan pul', 'Money confirmed', 'Деньги подтверждены'),
      n: d.confirmed,
      of: d.started,
      unit: deals,
      left: left(
        d.confirmed - d.full,
        '{n} tasi qisman to‘langan',
        '{n} paid in part',
        'Оплачено частично: {n}',
      ),
    },
    {
      id: 'full',
      name: L('To‘liq to‘langan', 'Fully paid', 'Оплачено полностью'),
      n: d.full,
      of: d.started,
      unit: deals,
      left: left(
        d.full - d.result,
        '{n} tasi hali natija olmagan',
        '{n} have no result yet',
        'Ещё без результата: {n}',
      ),
    },
    {
      id: 'result',
      name: L('Natija olish', 'Got the result', 'Получен результат'),
      n: d.result,
      of: d.started,
      unit: deals,
      note: L(
        'Xizmatda — ish topshirilgan, kursda — xariddan keyin kamida bitta dars tugatilgan.',
        'For services: the work is delivered. For courses: at least one lesson finished after the purchase.',
        'Для услуг — работа сдана, для курсов — после покупки пройден хотя бы один урок.',
      ),
    },
    {
      id: 'again',
      name: L('Takroriy xarid', 'Bought again', 'Повторная покупка'),
      n: s.people.again,
      of: s.people.bought,
      unit: L('kishi', 'people', 'чел.'),
      note: L(
        'Hamma vaqt bo‘yicha: jami {n} xaridordan.',
        'All time: out of {n} buyers.',
        'За всё время: из {n} покупателей.',
        { n: num(s.people.bought) },
      ),
    },
  ];
  // eng ko'p yo'qotilgan joy: xarid ichida; xarid bo'lmasa — tashriflarda
  const lost: [string, number][] = d.started
    ? [
        ['start', d.started - d.claimed],
        ['pay', d.claimed - d.confirmed],
        ['confirm', d.confirmed - d.full],
        ['full', d.full - d.result],
      ]
    : v
      ? [
          ['visit', v.all - v.view],
          ['view', v.view - v.buy],
        ]
      : [];
  const worst = lost.reduce((a, b) => (b[1] > a[1] ? b : a), ['', 0] as [string, number])[0];
  return (
    <section className="us-path us-shop" aria-labelledby="us-shop" data-path="shop">
      <h2 id="us-shop">
        <ShoppingBag size={20} aria-hidden="true" />{' '}
        {L('Xarid bosqichlari', 'Purchase steps', 'Этапы покупки')}
      </h2>
      <ol className="us-steps">
        {steps.map((x) => {
          const share = x.of ? Math.round(((x.n || 0) / x.of) * 100) : null;
          return (
            <li key={x.id} data-step={x.id}>
              <span className="us-step">
                <b>{x.name}</b>
                <em>
                  {x.n === null
                    ? L('hali sanalmagan', 'not counted yet', 'ещё не считалось')
                    : `${num(x.n)} ${x.unit}`}
                  {share !== null && ` · ${share}%`}
                </em>
              </span>
              {share !== null && (
                <span className="us-bar" aria-hidden="true">
                  <i style={{ width: share + '%' }} />
                </span>
              )}
              {x.left && <small className={x.id === worst ? 'is-worst' : ''}>{x.left}</small>}
              {x.note && <small>{x.note}</small>}
            </li>
          );
        })}
      </ol>
      <PayStates shop={s} />
      <p className="us-note">
        {L(
          'Birinchi ikki bosqich — tashriflar (mehmonlar ham), qolgani — bazadagi haqiqiy hisob va xaridlar. Xodimlarning sinov xaridlari kirmaydi.',
          'The first two steps are visits (guests included); the rest are real accounts and purchases. Staff test purchases are left out.',
          'Первые два этапа — визиты (включая гостей), остальные — реальные аккаунты и покупки. Тестовые покупки сотрудников не учитываются.',
        )}
      </p>
    </section>
  );
}

const STATE_NAME: Record<PayState, [string, string, string]> = {
  unpaid: ['To‘lanmagan', 'Unpaid', 'Не оплачено'],
  partial: ['Qisman to‘langan', 'Paid in part', 'Оплачено частично'],
  paid: ['To‘liq to‘langan', 'Fully paid', 'Оплачено полностью'],
  partly_refunded: ['Qisman qaytarilgan', 'Partly refunded', 'Частично возвращено'],
  refunded: ['To‘liq qaytarilgan', 'Fully refunded', 'Возвращено полностью'],
  cancelled: ['Bekor qilingan', 'Cancelled', 'Отменено'],
};
/** Shu davrda boshlangan xaridlar hozirgi to'lov holati va (vakolati bor administratorga) puli bo'yicha. */
function PayStates({ shop: s }: { shop: ShopFunnel }) {
  const L = useL();
  const { lang } = useApp();
  const m = s.money;
  return (
    <div className="us-pays" data-testid="pay-states">
      <h3>
        {L(
          'Xaridlar to‘lov holati bo‘yicha: {n}',
          'Purchases by payment state: {n}',
          'Покупки по состоянию оплаты: {n}',
          { n: num(s.deals.started) },
        )}
      </h3>
      <ul>
        {PAY_STATES.map((k) => (
          <li key={k} data-state={k}>
            <span>{L(...STATE_NAME[k])}</span>
            <b>{num(s.states[k])}</b>
          </li>
        ))}
      </ul>
      {m && (
        <dl data-testid="pay-sums">
          {(
            [
              ['gross', L('Tasdiqlangan jami pul', 'Confirmed total', 'Подтверждено всего')],
              ['returned', L('Qaytarilgan summa', 'Refunded', 'Возвращено')],
              ['net', L('Sof tushum', 'Net income', 'Чистое поступление')],
              [
                'surplus',
                L('Shundan ortiqcha tushum', 'Of which overpaid', 'Из них излишне оплачено'),
              ],
            ] as const
          ).map(([k, name]) => (
            <div key={k} data-sum={k}>
              <dt>{name}</dt>
              <dd>{money(m[k], lang)}</dd>
            </div>
          ))}
        </dl>
      )}
      <small>
        {m
          ? L(
              'Sof tushum = tasdiqlangan pul − qaytarilgan summa. Kunlar bo‘yicha hisob «Moliya → Hisobot»da.',
              'Net income = confirmed money − refunds. The daily report is in Finance → Report.',
              'Чистое поступление = подтверждено − возвращено. По дням — «Финансы → Отчёт».',
            )
          : L(
              'Summalarni faqat moliyaviy vakolati bor administrator ko‘radi.',
              'Only an administrator with finance rights sees the amounts.',
              'Суммы видит только администратор с финансовым доступом.',
            )}
      </small>
    </div>
  );
}

/** «Bugun» stolida: nima sotilmayapti va nega. Hammasi tayyor bo'lsa — hech narsa ko'rinmaydi. */
export function NotReadyList() {
  const { data, error, busy, load } = useAdminData<{ list: NotReady[] }>(
    '/api/admin/usage?view=ready',
  );
  if (error)
    return (error as { code?: string }).code === 'MODULE_DISABLED' ? null : (
      <LoadFail detail={error.message} retry={() => void load()} busy={!!busy} />
    );
  if (!data?.list.length) return null;
  const stop = data.list.filter((x) => x.stop.length);
  return (
    <details className="dk-ready panel" data-testid="not-ready">
      <summary>
        <TriangleAlert size={18} aria-hidden="true" />
        <span>
          <b>Sotuvga tayyor emas: {data.list.length}</b>
          <small>
            {stop.length
              ? `${stop.length} tasini hozir sotib bo‘lmaydi, qolganida shartlar to‘liq yozilmagan`
              : 'Sotib olish mumkin, lekin shartlari to‘liq yozilmagan'}
          </small>
        </span>
      </summary>
      <ul>
        {data.list.map((x) => (
          <li key={x.kind + x.id}>
            <span>
              <b>{x.title}</b>
              <small>
                {x.kind === 'course' ? 'kurs' : x.kind === 'service' ? 'xizmat' : 'umumiy'}
              </small>
              {!!x.stop.length && <em className="is-stop">Sotib bo‘lmaydi: {x.stop.join(', ')}</em>}
              {!!x.warn.length && <em>Yozilmagan: {x.warn.join(', ')}</em>}
            </span>
            <a href={x.href}>Tuzatish</a>
          </li>
        ))}
      </ul>
    </details>
  );
}
