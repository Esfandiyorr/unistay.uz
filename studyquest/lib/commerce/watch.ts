import type { PayWatchRow } from './types';

/* 👀 Xaridlar holati o'zgarganini topish (sof qoida — sinovlari tests/pay-watch.test.ts). */
export type PayEvent = { kind: 'paid' | 'question' | 'rejected' | 'refunded'; row: PayWatchRow };

/** Oldingi va yangi ro'yxat farqi: odamga aytiladigan voqealar va sahifani yangilash kerakmi. */
export function payChanges(
  before: PayWatchRow[],
  now: PayWatchRow[],
): { events: PayEvent[]; refresh: boolean } {
  const old = new Map(before.map((r) => [r.id, r]));
  const events: PayEvent[] = [];
  let refresh = false;
  for (const row of now) {
    const was = old.get(row.id);
    // boshqa oynada ochilib, darhol tasdiqlangan xarid ham o'tkazib yuborilmaydi
    if (row.state !== (was?.state || 'open') || row.access !== (was?.access || false)) {
      refresh = true;
      if (row.state === 'paid' && was?.state !== 'paid') events.push({ kind: 'paid', row });
      if (row.state === 'refunded' && was?.state !== 'refunded')
        events.push({ kind: 'refunded', row });
    } else if (
      row.state === 'open' &&
      row.claim !== was?.claim &&
      (row.claim === 'question' || row.claim === 'rejected')
    ) {
      refresh = true;
      events.push({ kind: row.claim, row });
    }
  }
  return { events, refresh };
}
/** Keyingi so'rovgacha: dastlabki 10 daqiqa tez, keyin sekinroq. Kutilayotgan narsa bo'lmasa — so'ralmaydi. */
export const watchPause = (live: number, since: number, now = Date.now()) =>
  !live ? 0 : now - since < 600_000 ? 15_000 : 45_000;
/** Xarid qilingan narsaning sahifasi. */
export const goodsHash = (r: Pick<PayWatchRow, 'kind' | 'product'>) =>
  r.kind === 'course'
    ? '#course/' + r.product
    : '#services/mine/' + (r.product.split('/')[1] || '');
