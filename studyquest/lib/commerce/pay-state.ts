import type { PurchaseState } from './types';

/* 🧾 [84] Xaridning to'lov holati — hamma joyda (hisobot, buyurtma, xaridlar, navbat) bitta qoida. «Pul tushdi» degani
   «to'liq to'landi» degani emas: holat xarid summasi, bankda tasdiqlangan va qaytarilgan pulning o'zidan chiqadi.
   Foydalanuvchining «To'lov qildim» xabari bu yerda umuman yo'q — u pul emas. Summalar — tiyinda. */
export const PAY_STATES = [
  'unpaid',
  'partial',
  'paid',
  'partly_refunded',
  'refunded',
  'cancelled',
] as const;
export type PayState = (typeof PAY_STATES)[number];
export type PayFacts = {
  amount: number;
  /** bankda tasdiqlangan jami pul: qaytarish uni kamaytirmaydi */
  received: number;
  returned: number;
  state: PurchaseState;
};
export function payState(p: PayFacts): PayState {
  if (!p.received) return p.state === 'cancelled' ? 'cancelled' : 'unpaid';
  if (p.returned >= p.received) return 'refunded';
  // ortiqcha tushgan pulgina qaytarilgan bo'lsa, xarid to'liq to'langanicha qoladi
  if (p.state === 'paid') return p.received - p.returned < p.amount ? 'partly_refunded' : 'paid';
  return 'partial';
}
/** Xarid qachondir to'liq to'langanmi (keyin qaytarilgan bo'lsa ham): tarix o'zgarmaydi. */
export const everPaid = (p: PayFacts) => p.state === 'paid' || p.received >= p.amount;
export type PaySums = {
  /** tasdiqlangan jami */
  gross: number;
  returned: number;
  /** sof: gross − returned */
  net: number;
  /** yana to'lanishi kerak (to'langan yoki yopilgan xaridda — 0) */
  rest: number;
  /** sof tushum ichidagi xarid narxidan ortiqchasi */
  surplus: number;
};
export function paySums(p: PayFacts): PaySums {
  const net = p.received - p.returned;
  return {
    gross: p.received,
    returned: p.returned,
    net,
    rest: p.state === 'open' ? Math.max(0, p.amount - net) : 0,
    surplus: Math.max(0, net - p.amount),
  };
}
