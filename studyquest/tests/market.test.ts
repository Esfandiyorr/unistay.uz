import { canSell, SELLERS } from '@/lib/market-seller';
import { describe, expect, it } from 'vitest';
import {
  BAN_DAYS,
  CATS,
  CATS_OF,
  EMPTY_ITEM,
  fitItem,
  FORMS,
  itemChanges,
  itemGaps,
  itemHints,
  MARKET,
  marketData,
  needsCheck,
  privateIn,
  REASONS,
  RULES,
  type MarketData,
} from '../lib/market';
import { marketNames, marketRules, reasonNames } from '../lib/market-text';
import type { Say } from '../lib/passport-text';
import { enabledModules, MODULES } from '../lib/unistay/modules';

/* 🛍 20: bozorning sof qoidalari — nima ommaga chiqmaydi, nima qayta tekshiriladi, qoidalar uch tilda bormi. */
const item = (x: Partial<MarketData> = {}): MarketData =>
  fitItem({
    ...EMPTY_ITEM,
    title: 'Qo‘lda tikilgan so‘zana',
    about: 'Paxta matoga ipak ip bilan tikilgan, o‘lchami 90×120 sm.',
    pics: ['aaaaaaaaaaaaaaaaaaaa'],
    price: 350_000,
    area: 'samarqand',
    ship: ['meet'],
    origin: 'made',
    ...x,
  });

describe('ommaga chiqmaydigan ma’lumot', () => {
  it.each([
    ['+998 90 123 45 67', 'phone'],
    ['Tel: 90 123-45-67', 'phone'],
    ['998901234567', 'phone'],
    ['901234567 ga yozing', 'phone'],
    ['8600 1234 5678 9012', 'card'],
    ['8600123456789012', 'card'],
    ['menga sotuvchi@example.com ga yozing', 'email'],
    ['https://example.com/rasm', 'link'],
    ['telegram: @sotuvchi_bola', 'link'],
    ['t.me/sotuvchi', 'link'],
    ['Navoiy ko‘chasi 12', 'address'],
    ['улица Навои 12, кв. 5', 'address'],
    ['12-uy, 3-xonadon', 'address'],
  ])('%s → %s', (text, kind) => {
    expect(privateIn(text)).toContain(kind);
  });
  it.each([
    'O‘lchami 90×120 sm, narxi 350 000 so‘m',
    '24 slayd, 2026-yil uchun shablon',
    'Kitob 1998-yilda chop etilgan, 412 bet',
    'Uy to‘qimasi, 100% paxta. Yangi.',
    'Sotuv 12 000 000 so‘mdan 15 000 000 so‘mgacha',
    'Размер 42, сезон 2025/2026',
  ])('oddiy matn: %s', (text) => {
    expect(privateIn(text)).toEqual([]);
  });
});

describe('e’lon matni', () => {
  it('to‘liq e’londa kamchilik yo‘q, bo‘shida hammasi aytiladi', () => {
    expect(itemGaps(item())).toEqual([]);
    expect(itemGaps(fitItem(EMPTY_ITEM))).toEqual(
      expect.arrayContaining(['title', 'about', 'pics', 'area', 'ship', 'origin']),
    );
    expect(itemGaps(item({ about: 'Yaxshi buyum, telefon +998 90 123 45 67' }))).toEqual([
      'private',
    ]);
  });
  it('raqamli mahsulot: viloyat va uchrashuv so‘ralmaydi, fayl turi so‘raladi', () => {
    const d = item({ form: 'digital', cat: 'template', origin: 'made', ship: ['meet', 'post'] });
    expect([d.area, d.ship]).toEqual(['online', ['online']]);
    expect(itemGaps(d)).toEqual(['format']);
    expect(itemGaps({ ...d, format: 'PPTX, 24 slayd' })).toEqual([]);
  });
  it('mos kelmagan tanlov ko‘rinishga moslanadi', () => {
    for (const form of FORMS)
      for (const cat of CATS) expect(CATS_OF[form]).toContain(item({ form, cat }).cat);
  });
  it('narx, hudud va topshirish darhol; nomi, tavsifi, rasmi, huquqi — qayta tekshiruv bilan', () => {
    const a = item();
    const quick = item({ price: null, area: 'termiz' as never, ship: ['post'] });
    expect(needsCheck(itemChanges(a, { ...quick, area: 'buxoro' }))).toBe(false);
    for (const x of [
      { title: 'Boshqa nom' },
      { about: a.about + ' Yangi.' },
      { pics: ['bbbbbbbbbbbbbbbbbbbb'] },
      { cond: 'used' as const },
      { origin: 'owned' as const },
      { cat: 'creative' as const },
    ])
      expect(needsCheck(itemChanges(a, { ...a, ...x }))).toBe(true);
  });
  it('server qabul qiladigan shakl: ortiqcha maydon, kasr narx va oltinchi rasm o‘tmaydi', () => {
    const ok = (x: object) => marketData.safeParse({ ...item(), ...x }).success;
    expect(ok({})).toBe(true);
    expect(ok({ price: null })).toBe(true);
    expect(ok({ phone: '901234567' })).toBe(false);
    expect(ok({ price: 1000.5 })).toBe(false);
    expect(ok({ price: MARKET.priceMin - 1 })).toBe(false);
    expect(ok({ pics: Array.from({ length: 6 }, (_, i) => 'a'.repeat(19) + i) })).toBe(false);
    expect(ok({ pics: ['../../etc/passwd'] })).toBe(false);
  });
  it('moderatorga ishora: taqiqlangan so‘z ko‘rsatiladi, oddiy matnda yo‘q', () => {
    expect(itemHints(item())).toEqual([]);
    expect(itemHints(item({ title: 'Tayyor kurs ishi' })).map((h) => h.rule)).toContain('graded');
    expect(itemHints(item({ about: 'Продаю ответы к экзамену' })).map((h) => h.rule)).toContain(
      'graded',
    );
  });
});

describe('qoidalar va nomlar', () => {
  const all = (['uz', 'en', 'ru'] as const).map(
    (_, n): Say =>
      (...x) =>
        x[n] as string,
  );
  it('taqiqlar uch tilda, har sababning nomi bor', () => {
    for (const L of all) {
      for (const everyone of [false, true]) {
        const rules = marketRules(L, everyone);
        for (const r of RULES)
          expect(rules.some((x) => x.id === r && x.points.length > 0)).toBe(true);
        expect(rules.at(-1)?.id).toBe('money');
      }
      for (const r of REASONS) expect(reasonNames(L)[r]).toBeTruthy();
      for (const c of CATS) expect(marketNames(L).cat[c]).toBeTruthy();
    }
    // uchala tilda bandlar soni bir xil
    for (const everyone of [false, true])
      expect(
        new Set(
          all.map((L) => JSON.stringify(marketRules(L, everyone).map((r) => r.points.length))),
        ),
      ).toHaveProperty('size', 1);
  });
  it('hozirgi tartib: qoidalar faqat sayt sotishini aytadi, bir-biriga sotish haqida gap yo‘q', () => {
    const text = (everyone: boolean) => all.map((L) => JSON.stringify(marketRules(L, everyone)));
    const [uz, en, ru] = text(false);
    expect(marketRules(all[0], false)[0].id).toBe('who');
    expect(uz).toContain('hamma mahsulotni UniStay sotadi. E’lonni faqat administrator qo‘yadi');
    expect(uz).toContain('bir-biriga narsa sota olmaydi');
    expect(en).toContain('users cannot add listings or sell to each other');
    expect(ru).toContain('Пользователи пока не могут размещать объявления');
    // egasining qarori: mahsulot olishda ko'riladi va qaytarilmaydi
    expect(uz).toContain('qaytarib olinmaydi');
    expect(en).toContain('cannot be returned');
    expect(ru).toContain('возврату не подлежит');
    for (const x of ['ikki tomon', 'sotuvchi cheklanadi', 'komissiya olmaydi', 'kafolat bermaydi'])
      expect(uz).not.toContain(x);
    // savdo hammaga ochilsa, boshqa matn chiqadi (va tasdiq qayta so'raladi)
    expect(text(true)[0]).not.toContain('faqat administrator qo‘yadi');
  });
  it('cheklash muddatlari: 7, 30, 90 kun va muddatsiz', () => {
    expect([...BAN_DAYS]).toEqual([7, 30, 90, 0]);
  });
});

describe('modul', () => {
  it('standart holatda yopiq, hammaga bir xil ochiladi va kurs, guruh yoki Premium so‘ramaydi', () => {
    const m = MODULES.find((x) => x.code === 'marketplace')!;
    expect(m.standalone).toBe('off');
    expect(m.title).toBe('Marketplace');
    const on = (x: string) => enabledModules(x).some((y) => y.code === 'marketplace');
    expect(on('')).toBe(false);
    expect(on('+marketplace')).toBe(true);
  });
  it('e’lonni hozircha faqat administrator beradi: foydalanuvchilar savdosi alohida va yopiq', () => {
    const on = (x: string) => enabledModules(x).map((y) => y.code as string);
    expect(MODULES.find((x) => x.code === SELLERS)!.standalone).toBe('off');
    expect(on('+marketplace')).not.toContain(SELLERS);
    const user = (role: string | undefined, list: string) => canSell(role, on(list));
    for (const role of ['independent', 'student', 'teacher', 'mentor', 'moderator', undefined]) {
      expect(user(role, '+marketplace')).toBe(false);
      expect(user(role, '+marketplace,+' + SELLERS)).toBe(true);
    }
    expect(user('admin', '+marketplace')).toBe(true);
  });
});
