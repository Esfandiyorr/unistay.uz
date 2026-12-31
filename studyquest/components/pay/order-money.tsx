'use client';
import { useApp } from '../provider';
import { tr } from '@/lib/points';
import { money, toTiyin } from '@/lib/commerce/money';
import { payState, paySums, type PayState } from '@/lib/commerce/pay-state';
import { nextStep, type ServiceOrder } from '@/lib/services';
import type { Lang } from '@/lib/types';
import type { Vars } from '@/lib/cms/runtime';

/* 🧾 [62] Buyurtma puli bir joyda: kelishilgan narx, bankda tasdiqlangan to'lov, qaytarilgani, qoldiq va keyingi amal.
   Hisob — serverdagi xarid yozuvidan, umumiy qoida bilan (lib/commerce/pay-state.ts). Xaridga o'tish — «Xaridlarim»,
   orqaga — shu buyurtmaning o'zi. */
export function payStateName(s: PayState, lang: Lang) {
  const L = (uz: string, en: string, ru: string, key: string) => tr(lang, uz, en, ru, key);
  return {
    unpaid: L('To‘lanmagan', 'Unpaid', 'Не оплачено', 'pay.state-unpaid.text'),
    partial: L('Qisman to‘langan', 'Paid in part', 'Оплачено частично', 'pay.state-partial.text'),
    paid: L('To‘liq to‘langan', 'Fully paid', 'Оплачено полностью', 'pay.state-paid.text'),
    partly_refunded: L(
      'Qisman qaytarilgan',
      'Partly refunded',
      'Частично возвращено',
      'pay.state-partly-refunded.text',
    ),
    refunded: L(
      'To‘liq qaytarilgan',
      'Fully refunded',
      'Возвращено полностью',
      'pay.state-refunded.text',
    ),
    cancelled: L('Bekor qilingan', 'Cancelled', 'Отменено', 'pay.state-cancelled.text'),
  }[s];
}

export function OrderMoney({ order: o, link }: { order: ServiceOrder; link?: boolean }) {
  const { lang } = useApp();
  const L = (uz: string, en: string, ru: string, key?: string, vars?: Vars) =>
    tr(lang, uz, en, ru, key, vars);
  const b = o.bill;
  // eski (umumiy hisobgacha) buyurtmada xarid yozuvi yo'q: administrator belgilagan summa ko'rinadi
  const old = !b && o.payOk ? toTiyin(o.budget || 0) : 0;
  const total = b ? b.amount : o.total && o.agreedAt ? toTiyin(o.total) : 0;
  const sums = b
    ? paySums(b)
    : { gross: old, returned: 0, net: old, rest: Math.max(0, total - old), surplus: 0 };
  // administrator to'lovsiz ochib bergan ish: qarz yo'q
  const rest = o.dl && !sums.net && !b ? 0 : sums.rest;
  const state = b ? payState(b) : null;
  const next = nextStep(o);
  return (
    <>
      <div>
        <dt>
          {L('Kelishilgan narx', 'Agreed price', 'Согласованная цена', 'pay.order-agreed.label')}
        </dt>
        <dd>
          {total
            ? money(total, lang)
            : L(
                'Hali kelishilmagan',
                'Not agreed yet',
                'Ещё не согласована',
                'pay.order-not-agreed.text',
              )}
        </dd>
      </div>
      {!!total && (
        <>
          <div data-money="gross">
            <dt>
              {L(
                'Tasdiqlangan to‘lov',
                'Confirmed payment',
                'Подтверждённая оплата',
                'pay.order-confirmed.label',
              )}
            </dt>
            <dd>
              {money(sums.gross, lang)}
              {state && <small>{payStateName(state, lang)}</small>}
            </dd>
          </div>
          {sums.returned > 0 && (
            <div data-money="returned">
              <dt>{L('Qaytarilgan', 'Refunded', 'Возвращено', 'pay.order-returned.label')}</dt>
              <dd>{money(sums.returned, lang)}</dd>
            </div>
          )}
          <div data-money="rest" className={rest && !o.dl ? 'is-rest' : ''}>
            <dt>{L('Qoldiq', 'Left to pay', 'Осталось оплатить', 'pay.order-rest.label')}</dt>
            <dd>{money(rest, lang)}</dd>
          </div>
        </>
      )}
      {link && (
        <div className="om-next" data-money="next">
          <dt>{L('Keyingi amal', 'Next step', 'Следующий шаг', 'pay.order-next.label')}</dt>
          <dd>
            {next
              ? tr(lang, ...next.text)
              : state === 'refunded'
                ? L(
                    'Pul to‘liq qaytarilgan. Yana amal kerak emas.',
                    'The money is fully refunded. Nothing else to do.',
                    'Деньги возвращены полностью. Больше ничего не нужно.',
                    'pay.order-next-refunded.text',
                  )
                : L(
                    'Yana amal kerak emas.',
                    'Nothing else to do.',
                    'Больше ничего не нужно.',
                    'pay.order-next-none.text',
                  )}
            {b ? (
              <a href={'#xaridlar/' + b.id}>
                {L(
                  'Xaridni ochish: {no}',
                  'Open the purchase: {no}',
                  'Открыть покупку: {no}',
                  'pay.order-open-purchase.label',
                  { no: b.no },
                )}
              </a>
            ) : (
              <small>
                {total
                  ? L(
                      'Xarid «To‘lash» bosilganda ochiladi va «Xaridlarim»da ko‘rinadi.',
                      'The purchase opens when you press “Pay” and appears in “My purchases”.',
                      'Покупка создаётся по кнопке «Оплатить» и появится в «Моих покупках».',
                      'pay.order-no-purchase-ready.text',
                    )
                  : L(
                      'Xarid hali yaratilmagan: avval narx kelishiladi.',
                      'There is no purchase yet: the price is agreed first.',
                      'Покупка ещё не создана: сначала согласуется цена.',
                      'pay.order-no-purchase.text',
                    )}
              </small>
            )}
          </dd>
        </div>
      )}
    </>
  );
}
