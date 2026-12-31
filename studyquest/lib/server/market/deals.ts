import 'server-only';
import { z } from 'zod';
import { SUM_MAX, toTiyin } from '../../commerce/money';
import type { DealBuyer, DealState, DealView, MarketDeals } from '../../market';
import type { Actor } from '../../types';
import { ApiError, check } from '../auth';
import { clean } from '../clean-text';
import { notifyTexts } from '../cms/notify';
import { requireFreshOp } from '../commerce/book';
import { decide, newKey, requireFinance, rowsOf, type Db } from '../commerce/core';
import { notice, pushLater } from '../commerce/notices';
import { financeOn } from '../commerce/on';
import { incomeFacts } from '../commerce/review';
import { ModuleDisabled } from '../unistay/mode';
import { query, transaction } from '../unistay/db';
import { CHAT, full, ITEM, nameOf, notFound, V, type ItemRow } from './common';

/* 🤝 [16] Savdoni yakunlash: «Kelishildi» → «Topshirildi» yoki «Bekor qilindi».
   - Faqat moliyaviy vakolati bor administrator (2FA bilan). Moderator ham, xaridor ham bu bo'limni ko'rmaydi.
   - Kelishuv tushum emas. Pul yozuvi topshirilganda, umumiy hisob daftariga bir marta yoziladi (bazada: bitta savdo —
     bitta tushum). Topshirilgandan keyin bekor qilinsa, asl yozuv qoladi va yoniga qaytarish yozuvi qo'shiladi.
   - Tannarx faqat shu bo'lim va moliya hisobotida. Xaridorga faqat holat va narx chiqadi (dealForChat). */
const DEAL = z.string().regex(/^ms_[A-Za-z0-9_-]{12,40}$/, 'Savdo topilmadi.');
const sum = z.number().positive('Narxni yozing.').max(SUM_MAX, 'Summa juda katta.');
const cost = z.number().min(0).max(SUM_MAX, 'Summa juda katta.');
/** Pul qanday keldi (yoki qaytdi): bank ko'chirmasidagi operatsiya yoki qo'lma-qo'l naqd. */
const paid = {
  method: z.enum(['bank', 'cash']),
  opRef: z.string().trim().max(60),
  date: z.string(),
  time: z.string(),
  checked: z.literal(true, 'Avval pulni tekshirganingizni belgilang.'),
};
export const dealInput = z.discriminatedUnion('op', [
  z
    .object({
      op: z.literal('dealOpen'),
      item: ITEM,
      v: V,
      chat: CHAT.nullable(),
      price: sum,
      cost: cost.nullable(),
      note: clean(300),
    })
    .strict(),
  z
    .object({
      op: z.literal('dealEdit'),
      id: DEAL,
      v: V,
      price: sum,
      cost: cost.nullable(),
      note: clean(300),
    })
    .strict(),
  z.object({ op: z.literal('dealHand'), id: DEAL, v: V, amount: sum, ...paid }).strict(),
  z
    .object({
      op: z.literal('dealCancel'),
      id: DEAL,
      v: V,
      reason: clean(300).pipe(z.string().min(3, 'Sababini yozing.')),
      /** topshirilgan savdoda — xaridorga qaytarilgan pul */
      back: z.object(paid).strict().nullable(),
    })
    .strict(),
]);
type DealInput = z.infer<typeof dealInput>;
type DealRow = {
  id: string;
  item_id: string | null;
  chat_id: string | null;
  buyer_id: string | null;
  title: string;
  price: string;
  cost: string | null;
  state: DealState;
  handed_at: Date | null;
  created_at: Date;
  updated_at: Date;
  v: number;
};
/** Moliya yopiq bo'lsa tushum yoziladigan joy yo'q — savdo ham yakunlanmaydi. */
async function requireDealer(a: Actor) {
  if (!financeOn()) throw new ModuleDisabled('finance');
  await requireFinance(a);
}
const tiyin = (v: number | null) => (v === null ? null : toTiyin(v));

export const DEAL_STATES = ['agreed', 'handed', 'cancelled'] as const;
/** Bitta e'lonning savdolari (item) yoki hamma savdolar (holat bo'yicha). */
export async function marketDeals(
  a: Actor,
  item: string,
  state: DealState | '',
): Promise<MarketDeals> {
  await requireDealer(a);
  const rows = await query<DealRow & { buyer: string | null; place: string | null }>(
    `select d.*, u.display_name buyer from market_deals d left join users u on u.id = d.buyer_id
      where ($1 = '' or d.item_id = $1) and ($2 = '' or d.state = $2) order by d.updated_at desc limit 200`,
    [item, state],
  );
  const ids = rows.map((r) => r.id);
  const [logs, money, buyers] = await Promise.all([
    query<{
      deal_id: string;
      state: DealState;
      price: string;
      cost: string | null;
      note: string;
      at: Date;
      name: string | null;
    }>(
      `select l.*, u.display_name name from market_deal_log l left join users u on u.id = l.by_id
        where l.deal_id = any($1) order by l.id`,
      [ids],
    ),
    query<{
      deal_id: string;
      kind: 'income' | 'refund';
      method: string;
      op_ref: string;
      id: string;
    }>(`select id, deal_id, kind, method, op_ref from ledger where deal_id = any($1) order by id`, [
      ids,
    ]),
    item
      ? query<{ id: string; name: string | null }>(
          `select h.id, u.display_name name from market_chats h join users u on u.id = h.buyer_id
            where h.item_id = $1 order by h.last_at desc limit 100`,
          [item],
        )
      : Promise.resolve([]),
  ]);
  return {
    list: rows.map((r): DealView => ({
      id: r.id,
      item: r.item_id,
      title: r.title,
      buyer: r.buyer_id ? nameOf(r.buyer) : '',
      price: Number(r.price),
      cost: r.cost === null ? null : Number(r.cost),
      state: r.state,
      at: r.created_at.getTime(),
      ...(r.handed_at ? { handed: r.handed_at.getTime() } : {}),
      log: logs
        .filter((l) => l.deal_id === r.id)
        .map((l) => ({
          state: l.state,
          price: Number(l.price),
          cost: l.cost === null ? null : Number(l.cost),
          note: l.note,
          at: l.at.getTime(),
          by: nameOf(l.name),
        })),
      money: money
        .filter((m) => m.deal_id === r.id)
        .map((m) => ({ no: Number(m.id), kind: m.kind, method: m.method, op: m.op_ref })),
      v: r.v,
    })),
    buyers: buyers.map((b): DealBuyer => ({ chat: b.id, name: nameOf(b.name) })),
  };
}
/** Xaridorning suhbatiga: holat va narx. Tannarx, sabab va pul yozuvi bu yerga hech qachon qo'shilmaydi. */
export async function dealForChat(
  chat: string,
): Promise<{ state: DealState; price: number } | null> {
  const [d] = await query<{ state: DealState; price: string }>(
    `select state, price from market_deals where chat_id = $1 order by created_at desc limit 1`,
    [chat],
  );
  return d ? { state: d.state, price: Number(d.price) } : null;
}
/** E'londa yakunlanmagan savdo bor: egasi uni «Sotildi» deb chetlab o'tmaydi. */
export async function requireNoDeal(c: Db, item: string) {
  const [d] = await rowsOf(
    c,
    `select 1 from market_deals where item_id = $1 and state = 'agreed' limit 1`,
    [item],
  );
  check(!d, 409, 'Bu e’londa kelishilgan savdo bor. Uni «Savdo» bo‘limida yakunlang.');
}
/** E'lon sotildi: saytdan ketadi, suhbatdoshlarga xabar boradi (egasining tugmasi ham, savdo ham shu yerdan). */
export async function markSold(
  c: Db,
  T: Awaited<ReturnType<typeof notifyTexts>>,
  r: ItemRow,
  skip = '',
) {
  await c.query(
    `update market_items set place = case when place = 'removed' then place else 'sold' end, sold_at = now(),
        stage = 'done', data = pub, updated_at = now(), v = v + 1 where id = $1`,
    [r.id],
  );
  // tekshiruvda turgan yangi nusxa bekor bo'ldi: qaytarish qarori ham yopiladi
  if (r.place !== 'removed')
    await c.query('update market_decisions set active = false where item_id = $1 and active', [
      r.id,
    ]);
  const buyers = await rowsOf<{ buyer_id: string }>(
    c,
    `select h.buyer_id from market_chats h join users u on u.id = h.buyer_id
      where h.item_id = $1 and u.status = 'active' and h.buyer_id <> $2 limit 200`,
    [r.id, skip],
  );
  for (const b of buyers)
    await notice(c, {
      key: `market:sold:${r.id}:${b.buyer_id}`,
      to: b.buyer_id,
      title: T('market-sold.title'),
      body: T('market-sold.text', { name: full(r.pub).title }),
      url: '/#bozor/' + r.id,
    });
}

const lockDeal = async (c: Db, id: string, v: number) => {
  const [d] = await rowsOf<DealRow>(c, 'select * from market_deals where id = $1 for update', [id]);
  if (!d) throw notFound('Savdo topilmadi.');
  if (d.v !== v)
    throw new ApiError(409, 'Savdo boshqa oynada o‘zgardi. Yangisi yuklandi.', 'STALE');
  return d;
};
const logDeal = (c: Db, a: Actor, d: DealRow, note = '') =>
  c.query(
    `insert into market_deal_log (deal_id, state, price, cost, note, by_id) values ($1,$2,$3,$4,$5,$6)`,
    [d.id, d.state, d.price, d.cost, note, a.id],
  );
/** Pul faktlari. Naqdda operatsiya raqami — savdoning o'zi: bir savdoga ikkinchi naqd yozuv tusha olmaydi. */
function facts(d: DealRow, x: Omit<z.infer<z.ZodObject<typeof paid>>, 'checked'>, amount: number) {
  return incomeFacts({ ...x, amount, opRef: x.method === 'cash' ? d.id : x.opRef });
}
async function book(
  c: Db,
  d: DealRow,
  kind: 'income' | 'refund',
  method: 'bank' | 'cash',
  f: ReturnType<typeof incomeFacts>,
  decision: number,
) {
  await requireFreshOp(c, kind, method, f.op);
  const sign = kind === 'income' ? 1 : -1;
  await c.query(
    `insert into ledger (kind, method, op_ref, op_at, amount, platform_share, cost, decision_id, deal_id, item_kind, item, note)
     values ($1,$2,$3,$4,$5,$5,$6,$7,$8,'market',$9,$10)`,
    [
      kind,
      method,
      f.op,
      f.at,
      sign * Number(d.price),
      sign * Number(d.cost || 0),
      decision,
      d.id,
      d.item_id || d.id,
      d.title.slice(0, 200),
    ],
  );
}
const tell = async (c: Db, d: DealRow, step: DealState) => {
  if (!d.buyer_id || !d.chat_id) return;
  const T = await notifyTexts();
  await notice(c, {
    key: `market:deal:${d.id}:${step}`,
    to: d.buyer_id,
    title: T('market-deal.title'),
    body: T(`market-deal.${step}`, { name: d.title }),
    url: '/#bozor/xabarlar/' + d.chat_id,
  });
};

export async function marketDeal(a: Actor, x: DealInput): Promise<MarketDeals> {
  await requireDealer(a);
  const T = await notifyTexts();
  const item = await transaction(async (c) => {
    if (x.op === 'dealOpen') {
      const [r] = await rowsOf<ItemRow & { role: string }>(
        c,
        `select i.*, u.role from market_items i join users u on u.id = i.owner_id where i.id = $1 for update of i`,
        [x.item],
      );
      if (!r) throw notFound();
      const [busy] = await rowsOf(
        c,
        `select 1 from market_deals where item_id = $1 and state <> 'cancelled'`,
        [x.item],
      );
      check(!busy, 409, 'Bu e’lonning savdosi allaqachon ochilgan.');
      if (r.v !== x.v)
        throw new ApiError(409, 'E’lon boshqa oynada o‘zgardi. Yangisi yuklandi.', 'STALE');
      // boshqa odamning mahsuloti sotilsa, bu UniStay tushumi emas
      check(r.role === 'admin', 409, 'Savdo faqat UniStay mahsulotida yoziladi.');
      check(r.place === 'live' && !r.sold_at, 409, 'Savdo faqat saytdagi e’londa ochiladi.');
      let buyer: string | null = null;
      if (x.chat) {
        const [h] = await rowsOf<{ buyer_id: string }>(
          c,
          'select buyer_id from market_chats where id = $1 and item_id = $2',
          [x.chat, x.item],
        );
        if (!h) throw notFound('Suhbat topilmadi.');
        buyer = h.buyer_id;
      }
      const [d] = await rowsOf<DealRow>(
        c,
        `insert into market_deals (id, item_id, chat_id, buyer_id, title, price, cost)
         values ($1,$2,$3,$4,$5,$6,$7) returning *`,
        [
          newKey('ms_'),
          x.item,
          x.chat,
          buyer,
          full(r.pub).title || 'Mahsulot',
          tiyin(x.price),
          tiyin(x.cost),
        ],
      );
      await logDeal(c, a, d, x.note);
      await decide(c, { by: a.id, action: 'market.deal_agreed', target: 'm:' + x.item });
      await tell(c, d, 'agreed');
      return x.item;
    }
    const d = await lockDeal(c, x.id, x.v);
    const target = d.item_id ? 'm:' + d.item_id : 'ms:' + d.id;
    const save = async (sql: string, values: unknown[] = []) =>
      (
        await rowsOf<DealRow>(
          c,
          `update market_deals set ${sql}, updated_at = now(), v = v + 1 where id = $1 returning *`,
          [d.id, ...values],
        )
      )[0];
    if (x.op === 'dealEdit') {
      check(d.state === 'agreed', 409, 'Yakunlangan savdoning narxi o‘zgarmaydi.');
      const next = await save('price = $2, cost = $3', [tiyin(x.price), tiyin(x.cost)]);
      await logDeal(c, a, next, x.note);
      await decide(c, { by: a.id, action: 'market.deal_edited', target });
      return d.item_id || '';
    }
    const [r] = d.item_id
      ? await rowsOf<ItemRow>(c, 'select * from market_items where id = $1 for update', [d.item_id])
      : [];
    if (x.op === 'dealHand') {
      check(d.state === 'agreed', 409, 'Bu savdo allaqachon yakunlangan.');
      check(d.cost !== null, 400, 'Avval tannarxni yozing: usiz foyda noto‘g‘ri chiqadi.');
      check(
        toTiyin(x.amount) === Number(d.price),
        400,
        'Tushgan pul sotuv narxiga teng emas. Narx o‘zgargan bo‘lsa, avval savdoni tahrirlang.',
      );
      const f = facts(d, x, x.amount);
      const decision = await decide(c, { by: a.id, action: 'market.deal_handed', target });
      await book(c, d, 'income', x.method, f, decision);
      const next = await save(`state = 'handed', handed_at = now()`);
      await logDeal(c, a, next);
      if (r && !r.sold_at) await markSold(c, T, r, d.buyer_id || '');
      await tell(c, next, 'handed');
      return d.item_id || '';
    }
    check(d.state !== 'cancelled', 409, 'Bu savdo allaqachon bekor qilingan.');
    check(
      d.state === 'agreed' || x.back,
      400,
      'Topshirilgan savdoni bekor qilish uchun qaytarilgan pulni yozing.',
    );
    const decision = await decide(c, {
      by: a.id,
      action: 'market.deal_cancelled',
      target,
      reason: x.reason,
    });
    if (d.state === 'handed') {
      const f = facts(d, x.back!, Number(d.price) / 100);
      await book(c, d, 'refund', x.back!.method, f, decision);
      // mahsulot qaytdi: e'lon arxivda turadi, yana sotish uchun tekshiruvdan qayta o'tadi
      if (r?.sold_at)
        await c.query(
          `update market_items set sold_at = null, updated_at = now(), v = v + 1,
              place = case when place = 'sold' then 'archive' else place end where id = $1`,
          [r.id],
        );
    }
    const next = await save(`state = 'cancelled'`);
    await logDeal(c, a, next, x.reason);
    await tell(c, next, 'cancelled');
    return d.item_id || '';
  });
  pushLater();
  return marketDeals(a, item, '');
}
