import { describe, expect, it } from 'vitest';
import { everPaid, paySums, payState, type PayFacts } from '../lib/commerce/pay-state';
import { nextStep, type ServiceOrder } from '../lib/services';

/* 🧾 [84] to'lov holati bitta qoidadan chiqadi: xabar pul emas, qisman to'lov to'liq to'lov emas. */
const p = (received: number, returned = 0, state: PayFacts['state'] = 'open'): PayFacts => ({
  amount: 100_000_00,
  received: received * 100,
  returned: returned * 100,
  state,
});
describe('xarid to‘lov holati', () => {
  it('hamma holat: summa, tasdiqlangan va qaytarilgan puldan', () => {
    expect(payState(p(0))).toBe('unpaid');
    expect(payState(p(0, 0, 'cancelled'))).toBe('cancelled');
    expect(payState(p(40_000))).toBe('partial');
    expect(payState(p(100_000, 0, 'paid'))).toBe('paid');
    expect(payState(p(120_000, 0, 'paid'))).toBe('paid');
    expect(payState(p(100_000, 20_000, 'paid'))).toBe('partly_refunded');
    expect(payState(p(100_000, 100_000, 'refunded'))).toBe('refunded');
    expect(payState(p(40_000, 40_000, 'refunded'))).toBe('refunded');
  });
  it('faqat ortiqchasi qaytarilgan xarid to‘liq to‘langanicha qoladi', () => {
    expect(payState(p(120_000, 20_000, 'paid'))).toBe('paid');
    expect(paySums(p(120_000, 0, 'paid'))).toMatchObject({ surplus: 20_000_00, rest: 0 });
    expect(paySums(p(120_000, 20_000, 'paid')).surplus).toBe(0);
  });
  it('qoldiq: qaytarilgan qisman to‘lov yana to‘lanadi, to‘langan xariddan qaytgan pul esa qarz emas', () => {
    expect(paySums(p(40_000)).rest).toBe(60_000_00);
    expect(paySums(p(40_000, 10_000)).rest).toBe(70_000_00);
    expect(paySums(p(100_000, 20_000, 'paid')).rest).toBe(0);
    expect(paySums(p(100_000, 100_000, 'refunded')).rest).toBe(0);
  });
  it('to‘liq to‘langani tarixda qoladi', () => {
    expect(everPaid(p(100_000, 100_000, 'refunded'))).toBe(true);
    expect(everPaid(p(40_000, 40_000, 'refunded'))).toBe(false);
  });
  it('qisman qaytarilgan buyurtmada odamdan qayta to‘lash so‘ralmaydi', () => {
    const order = {
      kind: 'taqdimot',
      status: 'review',
      stage: 'review',
      total: 100_000,
      agreedAt: 1,
      bill: { id: 'p', no: 'US-1', at: 1, ...p(100_000, 20_000, 'paid') },
    } as unknown as ServiceOrder;
    expect(nextStep(order)?.text[0]).toBe('Natijani qabul qiling yoki tuzatish so‘rang');
    expect(
      nextStep({ ...order, bill: { ...order.bill!, ...p(40_000) } } as ServiceOrder)?.text[0],
    ).toContain('to‘lang');
  });
});
