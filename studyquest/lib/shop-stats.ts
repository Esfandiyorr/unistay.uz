import type { UsageRow } from './usage';

/* 🛒 Xarid bosqichlari (administrator): tashrif → mahsulotni ko'rish → ro'yxatdan o'tish → xaridni boshlash → to'lov →
   tasdiqlash → natija → takroriy xarid. Birinchi ikkitasi — tashriflar (kunlik sonlar, odam yozilmaydi), keyingilari —
   bazadagi haqiqiy hisob va xaridlar. Ikki xil birlik bir-biriga bo'linmaydi: foiz faqat bir xil birlikda chiqadi. */

/** Bitta xarid (kurs yoki xizmat buyurtmasi) qaysi bosqichlarga yetgan. */
export type Deal = {
  paid: boolean;
  confirmed: boolean;
  result: boolean;
  /** bekor qilingan yoki pul to'liq qaytarilgan */
  off: boolean;
};
export type ShopFunnel = {
  /** tashriflar: null — bu davrda hali sanalmagan */
  visits: { all: number; view: number; guest: number; join: number; buy: number } | null;
  /** davrda ochilgan yangi hisoblar */
  joined: number;
  /** davrda boshlangan xaridlar va ularning taqdiri (har keyingisi oldingisining ichida) */
  deals: { started: number; paid: number; confirmed: number; result: number };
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
): ShopFunnel {
  const n = (step: string) =>
    rows
      .filter((r) => r.path === 'shop' && r.step === step && r.kind === 'step')
      .reduce((s, r) => s + Number(r.n), 0);
  const all = n('visit');
  const cut = (v: number, max: number) => Math.min(v, max);
  const view = cut(n('view'), all);
  const guest = cut(n('guest'), view);
  // har bosqich oldingisining ichida sanaladi: tasdiqlangan xarid to'langan ham hisoblanadi
  const confirmed = deals.filter((d) => d.confirmed);
  return {
    visits: all ? { all, view, guest, join: cut(n('join'), all), buy: cut(n('buy'), all) } : null,
    joined,
    deals: {
      started: deals.length,
      paid: deals.filter((d) => d.paid || d.confirmed).length,
      confirmed: confirmed.length,
      result: confirmed.filter((d) => d.result).length,
    },
    dropped: deals.filter((d) => d.off && !d.paid && !d.confirmed).length,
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
