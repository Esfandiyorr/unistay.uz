import 'server-only';
import { z } from 'zod';
import {
  AREAS,
  CATS,
  fitItem,
  FORMS,
  itemChanges,
  itemGaps,
  MARKET,
  marketData,
  needsCheck,
  type CabinetMarket,
  type ItemCard,
  type ItemPage,
  type MarketData,
  type MarketList,
  type MyCase,
  type MyItem,
  type MyMarket,
} from '../../market';
import { fold } from '../../search-match';
import type { Actor } from '../../types';
import { ApiError, check } from '../auth';
import { clean } from '../clean-text';
import { notifyTexts } from '../cms/notify';
import { decide, newKey, rowsOf, type Db } from '../commerce/core';
import { notice, pushLater } from '../commerce/notices';
import { query, transaction } from '../unistay/db';
import { hit, requireNotLimited } from '../unistay/sessions';
import {
  banOf,
  BLOCKED,
  DECISION,
  decisionOf,
  findOf,
  full,
  ITEM,
  LIVE,
  sellerOf,
  notFound,
  requireFree,
  requireSeller,
  sells,
  V,
  type DecisionRow,
  type ItemRow,
} from './common';
import { dropUnusedPics, requirePics } from './pics';
import { requireRules, rulesState } from './rules';

/* 📦 E'lonlar: hammaga ko'rinadigan ro'yxat va sotuvchining o'z e'lonlari.
   Yo'l: qoralama → tekshiruv → nashr → sotildi yoki arxiv. Nashr qilingan e'lonning muhim mazmuni o'zgarsa, sayt eski
   tasdiqlangan nusxani ko'rsatib turadi, yangisi tekshiruvdan qayta o'tadi. Sotilgan e'lon qayta faol bo'lmaydi. */

/* ---------- 👀 ro'yxat ---------- */
export const listInput = z.object({
  q: z.string().max(80).catch(''),
  form: z.enum(FORMS).or(z.literal('')).catch(''),
  cat: z.enum(CATS).or(z.literal('')).catch(''),
  area: z.enum(AREAS).or(z.literal('')).catch(''),
  sort: z.enum(['new', 'cheap']).catch('new'),
  from: z.coerce.number().int().min(0).max(5000).catch(0),
});
type Named = ItemRow & { owner: string | null; owner_role: string | null };
const cardOf = (r: Named, me: string): ItemCard => {
  const { form, cat, title, cond, price, area, pics } = full(r.pub);
  return {
    id: r.id,
    form,
    cat,
    title,
    cond,
    price,
    area,
    pic: pics[0] || '',
    at: r.pub_at!.getTime(),
    seller: sellerOf(r.owner, r.owner_role),
    ...(r.owner_id === me ? { mine: true as const } : {}),
  };
};
/** Faqat saytda ochiq e'lonlar. Men bloklagan yoki meni bloklagan sotuvchinikilari chiqmaydi. */
export async function marketList(a: Actor, x: z.infer<typeof listInput>): Promise<MarketList> {
  const words = fold(x.q)
    .split(' ')
    .filter(Boolean)
    .slice(0, 8)
    .map((w) => '% ' + w.replace(/[\\%_]/g, '\\$&') + '%');
  const where = `${LIVE()} and not ${BLOCKED('i.owner_id', '$1')}
    and ($2 = '' or i.pub->>'form' = $2) and ($3 = '' or i.pub->>'cat' = $3)
    and ($4 = '' or i.pub->>'area' = $4) and i.find like all ($5::text[])`;
  const values = [a.id, x.form, x.cat, x.area, words];
  const [rows, [count], rules] = await Promise.all([
    query<Named>(
      `select i.*, u.display_name as owner, u.role as owner_role from market_items i join users u on u.id = i.owner_id
        where ${where}
        order by ${x.sort === 'cheap' ? `(i.pub->>'price')::numeric nulls last, ` : ''}i.pub_at desc, i.id
        limit ${MARKET.page} offset $6`,
      [...values, x.from],
    ),
    query<{ n: string }>(
      `select count(*) as n from market_items i join users u on u.id = i.owner_id where ${where}`,
      values,
    ),
    rulesState(),
  ]);
  const total = Number(count.n);
  return {
    list: rows.map((r) => cardOf(r, a.id)),
    more: x.from + rows.length < total,
    total,
    open: rules.ok,
  };
}
/** Bitta e'lon. Saytdan ketgani — faqat egasiga va u bo'yicha yozishgan xaridorga (sotilgani ko'rinib turadi). */
export async function marketItem(a: Actor, id: string): Promise<ItemPage> {
  if (!ITEM.safeParse(id).success) throw notFound();
  const [r] = await query<
    Named & { live: boolean; shut: boolean; chat: string | null; blocked: boolean }
  >(
    `select i.*, u.display_name as owner, u.role as owner_role, (${LIVE()}) as live, ${BLOCKED('i.owner_id', '$2')} as shut,
            exists (select 1 from market_blocks k where k.user_id = $2 and k.other_id = i.owner_id) as blocked,
            (select h.id from market_chats h where h.item_id = i.id and h.buyer_id = $2) as chat
       from market_items i join users u on u.id = i.owner_id where i.id = $1`,
    [id, a.id],
  );
  if (!r?.pub || r.place === 'none' || r.place === 'removed') throw notFound();
  const mine = r.owner_id === a.id;
  if (!mine && !r.chat && (!r.live || r.shut)) throw notFound();
  return {
    id: r.id,
    // sotuvchi cheklangan bo'lsa e'lon faol ko'rinmaydi
    place: r.place === 'live' && !r.live ? 'archive' : r.place,
    data: full(r.pub),
    at: r.pub_at!.getTime(),
    seller: sellerOf(r.owner, r.owner_role),
    mine,
    ...(r.chat ? { chat: r.chat } : {}),
    ...(r.blocked ? { blocked: true as const } : {}),
  };
}

/* ---------- 🗂 mening e'lonlarim ---------- */
type MineRow = ItemRow & { chats: string; fresh: string };
const MINE = `select i.*,
    (select count(*) from market_chats h where h.item_id = i.id) as chats,
    (select count(*) from market_messages m join market_chats h on h.id = m.chat_id
      where h.item_id = i.id and m.by_id <> i.owner_id and m.id > h.seller_seen) as fresh
  from market_items i`;
const mineOf = (r: MineRow, d: DecisionRow | undefined): MyItem => {
  const g = full(r.stage === 'done' ? r.pub : r.data);
  return {
    id: r.id,
    stage: r.stage,
    place: r.place,
    title: g.title,
    pic: g.pics[0] || '',
    price: g.price,
    form: g.form,
    upd: r.updated_at.getTime(),
    chats: Number(r.chats),
    fresh: Number(r.fresh),
    decision: d ? decisionOf(d) : null,
  };
};
const activeDecisions = async (uid: string) =>
  new Map(
    (
      await query<DecisionRow>(
        `select * from market_decisions where user_id = $1 and active and item_id is not null`,
        [uid],
      )
    ).map((d) => [d.item_id!, d]),
  );
export async function myMarket(a: Actor): Promise<MyMarket> {
  const [rows, decisions, ban, rules] = await Promise.all([
    query<MineRow>(`${MINE} where i.owner_id = $1 order by i.updated_at desc limit 200`, [a.id]),
    activeDecisions(a.id),
    banOf(a.id),
    rulesState(),
  ]);
  return {
    list: rows.map((r) => mineOf(r, decisions.get(r.id))),
    ban: ban && decisionOf(ban),
    open: rules.ok,
  };
}
export async function myCase(a: Actor, id: string): Promise<MyCase> {
  if (!ITEM.safeParse(id).success) throw notFound();
  const [[r], decisions, ban, rules] = await Promise.all([
    query<MineRow>(`${MINE} where i.id = $1 and i.owner_id = $2`, [id, a.id]),
    activeDecisions(a.id),
    banOf(a.id),
    rulesState(),
  ]);
  if (!r) throw notFound();
  const data = full(r.data),
    pub = r.pub ? full(r.pub) : null;
  return {
    item: mineOf(r, decisions.get(r.id)),
    data,
    pub,
    changed: pub ? itemChanges(pub, data) : [],
    open: rules.ok,
    ban: ban && decisionOf(ban),
    v: r.v,
  };
}

/* ---------- ✍️ egasining amallari ---------- */
export const mineInput = z.discriminatedUnion('op', [
  z
    .object({
      op: z.literal('write'),
      id: ITEM.nullable(),
      v: V,
      data: marketData.extend({
        title: clean(MARKET.title),
        about: clean(MARKET.about),
        format: clean(MARKET.format),
      }),
    })
    .strict(),
  z.object({ op: z.literal('submit'), id: ITEM, v: V, agree: z.literal(true) }).strict(),
  z.object({ op: z.literal('withdraw'), id: ITEM, v: V }).strict(),
  z.object({ op: z.literal('sold'), id: ITEM, v: V }).strict(),
  z.object({ op: z.literal('archive'), id: ITEM, v: V }).strict(),
  z.object({ op: z.literal('drop'), id: ITEM, v: V }).strict(),
  z.object({ op: z.literal('copy'), id: ITEM }).strict(),
  z
    .object({
      op: z.literal('appeal'),
      id: DECISION,
      text: clean(1000).pipe(z.string().min(10, 'Nega rozi emasligingizni yozing.')),
    })
    .strict(),
]);
const GAPS = 'E’lon to‘liq emas: belgilangan joylarni to‘ldiring.';
/** Bir odamning e'lonlari navbat bilan: chegarani ikki so'rov birga oshirib yubormasin. */
const lockOwner = (c: Db, uid: string) =>
  c.query('select pg_advisory_xact_lock(hashtext($1))', ['market:' + uid]);
async function requireDraftRoom(c: Db, uid: string) {
  const [n] = await rowsOf<{ n: string }>(
    c,
    `select count(*) as n from market_items where owner_id = $1 and place = 'none' and stage = 'draft'`,
    [uid],
  );
  check(
    Number(n.n) < MARKET.drafts,
    409,
    `Ko‘pi bilan ${MARKET.drafts} ta qoralama saqlanadi. Keraksizini o‘chiring.`,
  );
}
const insertDraft = async (c: Db, uid: string, data: MarketData) => {
  const id = newKey('m_');
  await c.query('insert into market_items (id, owner_id, data) values ($1, $2, $3)', [
    id,
    uid,
    JSON.stringify(data),
  ]);
  return id;
};

export async function marketMine(a: Actor, x: z.infer<typeof mineInput>) {
  if (x.op === 'appeal') return appeal(a, x);
  // eski e'lonni yig'ib qo'yish yoki o'chirish har doim mumkin, yangisini berish — faqat sota oladigan odamga
  if (x.op === 'write' || x.op === 'submit' || x.op === 'copy') requireSeller(a);
  if (x.op === 'write') {
    const data = fitItem(x.data);
    await requirePics(a, data.pics, data.form === 'digital');
    if (x.id === null) {
      const id = await transaction(async (c) => {
        await lockOwner(c, a.id);
        await requireDraftRoom(c, a.id);
        return insertDraft(c, a.id, data);
      });
      return myCase(a, id);
    }
  }
  if (x.op === 'copy') {
    const id = await transaction(async (c) => {
      await lockOwner(c, a.id);
      const [r] = await rowsOf<ItemRow>(
        c,
        'select * from market_items where id = $1 and owner_id = $2',
        [x.id, a.id],
      );
      if (!r) throw notFound();
      check(
        r.place === 'sold' || r.place === 'archive',
        409,
        'Nusxa faqat sotilgan yoki arxivdagi e’londan olinadi.',
      );
      await requireDraftRoom(c, a.id);
      return insertDraft(c, a.id, full(r.pub));
    });
    return myCase(a, id);
  }
  const id = x.id!;
  let rules = '';
  if (x.op === 'submit') {
    requireNotLimited(['marketSend', a.id]);
    rules = await requireRules();
  }
  const T = x.op === 'sold' ? await notifyTexts() : null;
  const gone = await transaction(async (c) => {
    await lockOwner(c, a.id);
    const [r] = await rowsOf<ItemRow>(
      c,
      'select * from market_items where id = $1 and owner_id = $2 for update',
      [id, a.id],
    );
    if (!r) throw notFound();
    if (x.v !== r.v)
      throw new ApiError(409, 'E’lon boshqa oynada o‘zgardi. Yangisi yuklandi.', 'STALE');
    const data = full(r.data);
    const log = (action: string, more: Record<string, string | number | boolean> = {}) =>
      decide(c, { by: a.id, action: 'market.' + action, target: 'm:' + id, data: more });
    const set = (sql: string, values: unknown[] = []) =>
      c.query(`update market_items set ${sql}, updated_at = now(), v = v + 1 where id = $1`, [
        id,
        ...values,
      ]);
    switch (x.op) {
      case 'write': {
        const next = fitItem(x.data);
        check(!r.sold_at, 409, 'Bu e’lon sotilgan. Yangi mahsulotga yangi e’lon oching.');
        check(
          r.stage !== 'review',
          409,
          'E’lon tekshiruvda. Avval uni qaytarib oling, keyin o‘zgartiring.',
        );
        const pub = r.pub ? full(r.pub) : null;
        const changed = pub ? itemChanges(pub, next) : [];
        if (r.place === 'live' && !needsCheck(changed)) {
          // faqat narx, hudud yoki topshirish usuli: saytda darhol yangilanadi
          check(!itemGaps(next).length, 400, GAPS);
          await requireFree(a.id, c);
          await set(
            `data = $2, pub = $2, find = $3, stage = 'done'${changed.length ? ', rev = rev + 1' : ''}`,
            [JSON.stringify(next), findOf(next)],
          );
          if (changed.length) await log('updated', { fields: changed.join(',') });
          return false;
        }
        await set(`data = $2, stage = 'draft'`, [JSON.stringify(next)]);
        return false;
      }
      case 'submit': {
        check(!r.sold_at, 409, 'Bu e’lon sotilgan. Yangi mahsulotga yangi e’lon oching.');
        // arxivdagi o'zgarmagan e'lon ham qayta tekshiriladi
        check(
          r.stage === 'draft' || (r.stage === 'done' && r.place === 'archive'),
          409,
          r.stage === 'review' ? 'E’lon allaqachon tekshiruvda.' : 'O‘zgarish yo‘q.',
        );
        check(!itemGaps(data).length, 400, GAPS);
        await requireFree(a.id, c);
        check(
          r.place !== 'removed' || needsCheck(itemChanges(full(r.pub), data)),
          409,
          'Avval aytilgan kamchilikni tuzating yoki e’tiroz bildiring.',
        );
        if (r.place !== 'live') {
          const [n] = await rowsOf<{ n: string }>(
            c,
            `select count(*) as n from market_items
              where owner_id = $1 and id <> $2 and (place = 'live' or stage = 'review')`,
            [a.id, id],
          );
          check(
            Number(n.n) < MARKET.active,
            409,
            `Bir vaqtda ko‘pi bilan ${MARKET.active} ta e’lon bo‘ladi. Eskisini arxivga oling.`,
          );
        }
        await set(`stage = 'review', sent_at = now(), rules = $2`, [rules]);
        await log('submitted');
        return false;
      }
      case 'withdraw': {
        check(r.stage === 'review', 409, 'E’lon tekshiruvda emas.');
        await set(`stage = 'draft'`);
        await log('withdrawn');
        return false;
      }
      case 'sold': {
        check(r.place === 'live', 409, 'Faqat saytdagi e’lon sotildi deb belgilanadi.');
        await set(`place = 'sold', sold_at = now(), stage = 'done', data = pub`);
        await log('sold');
        // tekshiruvda turgan yangi nusxa bekor bo'ldi: qaytarish qarori ham yopiladi
        await c.query('update market_decisions set active = false where item_id = $1 and active', [
          id,
        ]);
        const buyers = await rowsOf<{ buyer_id: string }>(
          c,
          `select h.buyer_id from market_chats h join users u on u.id = h.buyer_id
            where h.item_id = $1 and u.status = 'active' limit 200`,
          [id],
        );
        for (const b of buyers)
          await notice(c, {
            key: `market:sold:${id}:${b.buyer_id}`,
            to: b.buyer_id,
            title: T!('market-sold.title'),
            body: T!('market-sold.text', { name: full(r.pub).title }),
            url: '/#bozor/' + id,
          });
        return false;
      }
      case 'archive': {
        check(r.place === 'live', 409, 'Bu e’lon saytda emas.');
        await set(
          `place = 'archive', stage = case when stage = 'review' then 'draft' else stage end`,
        );
        await log('archived');
        return false;
      }
      case 'drop': {
        check(r.place === 'none', 409, 'Faqat hali chiqmagan qoralama o‘chiriladi.');
        await c.query('delete from market_items where id = $1', [id]);
        await log('dropped');
        return true;
      }
    }
  });
  if (x.op === 'submit') hit('marketSend', a.id);
  if (x.op === 'sold') pushLater();
  if (gone || x.op === 'write') await dropUnusedPics(a.id, undefined, gone ? 0 : 3600_000);
  return gone ? { gone: true as const } : myCase(a, id);
}
/** Bitta qarorga bitta e'tiroz. Uni qaror chiqargan moderatordan boshqa odam ko'rib chiqadi. */
async function appeal(a: Actor, x: { id: string; text: string }) {
  await transaction(async (c) => {
    const [d] = await rowsOf<DecisionRow>(
      c,
      'select * from market_decisions where id = $1 and user_id = $2 for update',
      [x.id, a.id],
    );
    if (!d) throw notFound('Qaror topilmadi.');
    check(d.active, 409, 'Bu qaror endi amalda emas.');
    check(!d.appeal_state, 409, 'Bu qarorga e’tiroz yuborilgan.');
    await c.query(
      `update market_decisions set appeal = $2, appeal_at = now(), appeal_state = 'open', v = v + 1 where id = $1`,
      [x.id, x.text],
    );
    await decide(c, { by: a.id, action: 'market.appealed', target: 'md:' + x.id });
  });
  return myMarket(a);
}

/* ---------- 🗂 kabinet, bosh sahifa va qidiruv ---------- */
export async function marketSummary(a: Actor): Promise<CabinetMarket> {
  const [[n], fix, replies] = await Promise.all([
    query<{ live: string; review: string }>(
      `select count(*) filter (where place = 'live') as live, count(*) filter (where stage = 'review') as review
         from market_items where owner_id = $1`,
      [a.id],
    ),
    query<{ id: string; data: MarketData; made_at: Date }>(
      `select i.id, i.data, d.made_at from market_decisions d join market_items i on i.id = d.item_id
        where d.user_id = $1 and d.active and d.appeal_state = '' and i.stage <> 'review'
          and d.made_at > now() - interval '14 days'
        order by d.made_at desc limit 50`,
      [a.id],
    ),
    freshChats(a),
  ]);
  // e'lon bera olmaydigan odamga faqat yozishmasi ko'rinadi
  const own = sells(a);
  return {
    live: own ? Number(n.live) : 0,
    review: own ? Number(n.review) : 0,
    ...(own && fix.length
      ? {
          fix: {
            id: fix[0].id,
            title: full(fix[0].data).title,
            at: fix[0].made_at.getTime(),
            n: fix.length,
          },
        }
      : {}),
    ...(replies.length
      ? {
          reply: {
            id: replies[0].id,
            title: replies[0].title || '',
            at: replies[0].at.getTime(),
            n: replies.length,
          },
        }
      : {}),
    items: new Set(replies.map((r) => r.item_id)).size,
  };
}
/** Menga kelgan, hali o'qilmagan xabari bor suhbatlar (bloklanganlari hisoblanmaydi). */
const freshChats = (a: Actor) =>
  query<{ id: string; item_id: string; title: string | null; at: Date }>(
    `select h.id, h.item_id, i.pub->>'title' as title, max(m.at) as at
       from market_chats h join market_items i on i.id = h.item_id
       join market_messages m on m.chat_id = h.id and m.by_id <> $1
        and m.id > case when h.seller_id = $1 then h.seller_seen else h.buyer_seen end
      where (h.seller_id = $1 or h.buyer_id = $1) and not ${BLOCKED('h.seller_id', 'h.buyer_id')}
      group by h.id, h.item_id, i.pub->>'title' order by max(m.at) desc limit 200`,
    [a.id],
  );
/** Qidiruv: faqat saytda ochiq e'lonlar — ro'yxatdagi shartning o'zi. */
export const marketDocs = async (a: Actor) =>
  (
    await query<{ id: string; pub: MarketData; owner: string | null; owner_role: string | null }>(
      `select i.id, i.pub, u.display_name as owner, u.role as owner_role from market_items i join users u on u.id = i.owner_id
        where ${LIVE()} and not ${BLOCKED('i.owner_id', '$1')} order by i.pub_at desc limit 500`,
      [a.id],
    )
  ).map((r) => ({ id: r.id, g: full(r.pub), seller: sellerOf(r.owner, r.owner_role) }));

/** Hisob o'chirilganda: e'lonlari, suhbatlari, bloklari va shikoyatlari. Rasmlari — accounts.ts da. */
export async function forgetMarketUser(c: Db, uid: string) {
  await c.query('delete from market_chats where seller_id = $1 or buyer_id = $1', [uid]);
  await c.query('delete from market_blocks where user_id = $1 or other_id = $1', [uid]);
  await c.query('delete from market_reports where by_id = $1 or about_id = $1', [uid]);
  await c.query('delete from market_decisions where user_id = $1', [uid]);
  await c.query('delete from market_items where owner_id = $1', [uid]);
}
