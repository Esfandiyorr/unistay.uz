import { describe, expect, it } from 'vitest';
import { goodsHash, payChanges, watchPause } from '../lib/commerce/watch';
import type { PayWatchRow } from '../lib/commerce/types';

const row = (v: Partial<PayWatchRow> = {}): PayWatchRow => ({
  id: 'p_1',
  no: 'US-00000001',
  kind: 'course',
  product: 'kurs1',
  title: 'Sinov kursi',
  state: 'open',
  access: false,
  ...v,
});
describe('👀 to‘lov holati kuzatuvi', () => {
  it('tasdiqlansa — bir marta «to‘landi» va sahifa yangilanadi', () => {
    const before = [row({ claim: 'checking' })];
    const now = [row({ state: 'paid', access: true, claim: 'approved' })];
    expect(payChanges(before, now)).toMatchObject({ events: [{ kind: 'paid' }], refresh: true });
    expect(payChanges(now, now)).toEqual({ events: [], refresh: false });
  });
  it('savol, rad va qaytarish aytiladi; oddiy o‘zgarish sahifani qayta yuklamaydi', () => {
    const checking = [row({ claim: 'checking' })];
    expect(payChanges(checking, [row({ claim: 'question' })]).events[0].kind).toBe('question');
    expect(payChanges(checking, [row({ claim: 'rejected' })]).events[0].kind).toBe('rejected');
    const paid = [row({ state: 'paid', access: true })];
    expect(payChanges(paid, [row({ state: 'refunded' })])).toMatchObject({
      events: [{ kind: 'refunded' }],
      refresh: true,
    });
    // qisman qaytarishda kirish yopilsa ham sahifa yangilanadi
    expect(payChanges(paid, [row({ state: 'paid', access: false })]).refresh).toBe(true);
    expect(payChanges([row()], checking)).toEqual({ events: [], refresh: false });
    expect(payChanges([], [row()])).toEqual({ events: [], refresh: false });
  });
  it('kutilayotgan to‘lov bo‘lmasa server so‘ralmaydi', () => {
    expect(watchPause(0, 0, 1e6)).toBe(0);
    expect(watchPause(1, 1e6, 1e6 + 1000)).toBe(15_000);
    expect(watchPause(2, 0, 1e6)).toBe(45_000);
  });
  it('mahsulot sahifasi', () => {
    expect(goodsHash(row())).toBe('#course/kurs1');
    expect(goodsHash(row({ kind: 'service', product: 'u_1/o_2' }))).toBe('#services/mine/o_2');
  });
});
