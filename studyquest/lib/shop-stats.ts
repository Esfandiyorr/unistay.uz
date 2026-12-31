import { PAY_STATES, type PaySums, type PayState } from './commerce/pay-state';
import type { UsageRow } from './usage';

/* 🛒 Xarid bosqichlari (administrator): tashrif → mahsulotni ko'rish → ro'yxatdan o'tish → xaridni boshlash → to'lov →
   tasdiqlash → natija → takroriy xarid. Birinchi ikkitasi — tashriflar (kunlik sonlar, odam yozilmaydi), keyingilari —
   bazadagi haqiqiy hisob va xaridlar. Ikki xil birlik bir-biriga bo'linmaydi: foiz faqat bir xil birlikda chiqadi. */

/** Bitta xarid (kurs yoki xizmat buyurtmasi) qaysi bosqichlarga yetgan. */
export type Deal = {
  /** foydalanuvchi «To'lov qildim» deb xabar bergan — bu hali pul emas */
  claimed: boolean;
  /** bankda tasdiqlangan pulga qarab holati (lib/commerce/pay-state.ts) */
  pay: PayState;
  /** qachondir to'liq to'langan (keyin qaytarilgan bo'lsa ham) */
  full: boolean;
  result: boolean;
  /** bekor qilingan yoki pul to'liq qaytarilgan */
  off: boolean;
  /** tiyinda: xarid yozuvi yo'q (narxi kelishilmagan yoki eski) buyurtmada — yo'q */
  sums?: PaySums;
};
export type ShopMoney = Pick<PaySums, 'gross' | 'returned' | 'net' | 'surplus'>;
export type ShopFunnel = {
  /** tashriflar: null — bu davrda hali sanalmagan */
  visits: { all: number; view: number; guest: number; join: number; buy: number } | null;
  /** davrda ochilgan yangi hisoblar */
  joined: number;
  /** davrda boshlangan xaridlar va ularning taqdiri (har keyingisi oldingisining ichida):
      claimed — xabar yuborilgan, confirmed — bankda kamida bir qismi tasdiqlangan, full — to'liq to'langan */
  deals: { started: number; claimed: number; confirmed: number; full: number; result: number };
  /** o'sha xaridlar hozirgi to'lov holati bo'yicha — yig'indisi started ga teng */
  states: Record<PayState, number>;
  /** o'sha xaridlar puli; null — ko'ruvchida moliyaviy vakolat yo'q */
  money: ShopMoney | null;
  /** shu davrda boshlanib, to'lanmasdan bekor qilinganlari */
  dropped: number;
  /** tasdiqlangan xaridi bor odamlar va ulardan bir martadan ko'p olganlari (hamma vaqt bo'yicha) */
  people: { bought: number; again: number };
};
export function shopFunnel(
  rows: UsageRow[],
  joined: number,
  deals: Deal[],
  people: ShopFunnel['people'],
  withMoney = false,
): ShopFunnel {
  const n = (step: string) =>
    rows
      .filter((r) => r.path === 'shop' && r.step === step && r.kind === 'step')
      .reduce((s, r) => s + Number(r.n), 0);
  // mahsulot ko'rilgan bo'lsa, tashrif ham bo'lgan: tashrif yozuvi yetib kelmagan yoki kecha sanalgan bo'lishi mumkin
  const all = Math.max(n('visit'), n('view'), n('join'), n('buy'));
  const cut = (v: number, max: number) => Math.min(v, max);
  const view = n('view');
  const guest = cut(n('guest'), view);
  // har bosqich oldingisining ichida sanaladi: puli tasdiqlangan xarid haqida xabar ham berilgan hisoblanadi
  const money = (d: Deal) => d.pay !== 'unpaid' && d.pay !== 'cancelled';
  const full = deals.filter((d) => money(d) && d.full);
  const states = Object.fromEntries(PAY_STATES.map((s) => [s, 0])) as Record<PayState, number>;
  const sum: ShopMoney = { gross: 0, returned: 0, net: 0, surplus: 0 };
  for (const d of deals) {
    states[d.pay]++;
    if (d.sums) for (const k of Object.keys(sum) as (keyof ShopMoney)[]) sum[k] += d.sums[k];
  }
  return {
    visits: all ? { all, view, guest, join: n('join'), buy: n('buy') } : null,
    joined,
    deals: {
      started: deals.length,
      claimed: deals.filter((d) => d.claimed || money(d)).length,
      confirmed: deals.filter(money).length,
      full: full.length,
      result: full.filter((d) => d.result).length,
    },
    states,
    money: withMoney ? sum : null,
    dropped: deals.filter((d) => d.off && !d.claimed && !money(d)).length,
    people,
  };
}

/** Sotuvga tayyor bo'lmagan mahsulot: stop — hozir umuman sotib bo'lmaydi, warn — sotiladi, lekin shartlari to'liq emas. */
export type NotReady = {
  kind: 'course' | 'service' | 'shop';
  id: string;
  title: string;
  stop: string[];
  warn: string[];
  href: string;
};
export const readyOrder = (a: NotReady, b: NotReady) =>
  Number(b.kind === 'shop') - Number(a.kind === 'shop') ||
  Number(!!b.stop.length) - Number(!!a.stop.length) ||
  a.title.localeCompare(b.title);
