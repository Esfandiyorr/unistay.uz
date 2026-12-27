/* 🛍 20: e'lonni kim beradi. Egasining qarori (2026-12-26): hozircha faqat administrator. «market-sellers» moduli
   yoqilsa — har bir kirgan odam. Bu yerda faqat ko'rinish hal qilinadi, ruxsat — serverda (lib/server/market/common.ts). */
export const SELLERS = 'market-sellers';
/** Administrator qo'ygan mahsulotni sayt sotadi: xaridorga xodimning shaxsiy ismi emas, sayt nomi ko'rinadi. */
export const SHOP = 'UniStay';
export const everyoneSells = (modules: string[] | undefined) => !!modules?.includes(SELLERS);
export const canSell = (role: string | undefined, modules: string[] | undefined) =>
  role === 'admin' || everyoneSells(modules);
