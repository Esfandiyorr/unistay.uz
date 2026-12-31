import 'server-only';
import { z } from 'zod';
import {
  COMPLAINTS,
  MARKET,
  type Blocked,
  type ChatList,
  type ChatPage,
  type ChatRow,
  type MarketData,
  type Place,
} from '../../market';
import type { Actor } from '../../types';
import { check } from '../auth';
import { clean } from '../clean-text';
import { notifyTexts } from '../cms/notify';
import { decide, newKey, rowsOf, type Db } from '../commerce/core';
import { notice, pushLater } from '../commerce/notices';
import { query, transaction } from '../unistay/db';
import { hit, requireNotLimited } from '../unistay/sessions';
import {
  banOf,
  BLOCK,
  BLOCKED,
  CHAT,
  decisionOf,
  full,
  ITEM,
  LIVE,
  nameOf,
  notFound,
  requireFree,
  sellerOf,
  type ItemRow,
} from './common';
import { dealForChat } from './deals';

/* 💬 Yozishma. Har e'lon va har xaridor uchun alohida suhbat (bazada takrorlanmaydi): ikki xaridorning yozishmasi
   aralashmaydi. Suhbatni faqat sotuvchi va shu xaridor o'qiydi; begona odamga — 404. Moderator suhbatni faqat shikoyat
   bo'lsa va shikoyatgacha bo'lgan qismini ko'radi (reports.ts). Xabar matni jurnal va bildirishnomaga yozilmaydi.
   Rasm va fayl yuborilmaydi: shaxsiy hujjat tasodifan ketib qolmasin. */
type Row = {
  id: string;
  item_id: string;
  seller_id: string;
  buyer_id: string;
  seller_seen: string;
  buyer_seen: string;
  pub: MarketData | null;
  place: Place;
  who: string | null;
  who_role: string | null;
  active: boolean;
  last_body: string | null;
  last_by: string | null;
  last_at: Date | null;
  fresh: string;
};
const CHATS = `select h.id, h.item_id, h.seller_id, h.buyer_id, h.seller_seen, h.buyer_seen, i.pub, i.place,
    o.display_name as who, o.role as who_role, o.status = 'active' as active, l.body as last_body, l.by_id as last_by, l.at as last_at,
    (select count(*) from market_messages m where m.chat_id = h.id and m.by_id <> $1
       and m.id > case when h.seller_id = $1 then h.seller_seen else h.buyer_seen end) as fresh
  from market_chats h join market_items i on i.id = h.item_id
  join users o on o.id = case when h.seller_id = $1 then h.buyer_id else h.seller_id end
  left join lateral (select body, by_id, at from market_messages m where m.chat_id = h.id
    order by m.id desc limit 1) l on true
  where (h.seller_id = $1 or h.buyer_id = $1)`;
const rowOf = (r: Row, me: string): ChatRow => {
  const g = full(r.pub);
  return {
    id: r.id,
    item: { id: r.item_id, title: g.title, pic: g.pics[0] || '', place: r.place },
    as: r.seller_id === me ? 'seller' : 'buyer',
    who: r.seller_id === me ? nameOf(r.who) : sellerOf(r.who, r.who_role),
    last:
      r.last_body !== null && r.last_at
        ? { text: r.last_body.slice(0, 120), at: r.last_at.getTime(), mine: r.last_by === me }
        : null,
    fresh: Number(r.fresh),
  };
};
const blockedList = async (a: Actor): Promise<Blocked[]> =>
  (
    await query<{ id: string; name: string | null; role: string | null; at: Date }>(
      `select k.id, u.display_name as name, u.role, k.at from market_blocks k join users u on u.id = k.other_id
        where k.user_id = $1 order by k.at desc limit 200`,
      [a.id],
    )
  ).map((b) => ({ id: b.id, who: sellerOf(b.name, b.role), at: b.at.getTime() }));
export async function myChats(a: Actor): Promise<ChatList> {
  const [rows, blocked, ban] = await Promise.all([
    query<Row>(`${CHATS} order by h.last_at desc limit 200`, [a.id]),
    blockedList(a),
    banOf(a.id),
  ]);
  return { list: rows.map((r) => rowOf(r, a.id)), blocked, ban: ban && decisionOf(ban) };
}
export async function myChat(a: Actor, id: string): Promise<ChatPage> {
  if (!CHAT.safeParse(id).success) throw notFound('Suhbat topilmadi.');
  const [r] = await query<Row>(`${CHATS} and h.id = $2`, [a.id, id]);
  if (!r) throw notFound('Suhbat topilmadi.');
  const seller = r.seller_id === a.id;
  const other = seller ? r.buyer_id : r.seller_id;
  const [messages, blocks, ban, deal] = await Promise.all([
    query<{ id: string; by_id: string; body: string; at: Date }>(
      `select * from (select id, by_id, body, at from market_messages where chat_id = $1 order by id desc limit 300) m
        order by id`,
      [id],
    ),
    query<{ user_id: string }>(
      `select user_id from market_blocks where (user_id = $1 and other_id = $2) or (user_id = $2 and other_id = $1)`,
      [a.id, other],
    ),
    banOf(a.id),
    dealForChat(id),
  ]);
  return {
    chat: rowOf(r, a.id),
    messages: messages.map((m) => ({
      id: Number(m.id),
      mine: m.by_id === a.id,
      text: m.body,
      at: m.at.getTime(),
    })),
    shut: blocks.some((b) => b.user_id === a.id)
      ? 'mine'
      : blocks.length || !r.active
        ? 'theirs'
        : r.place === 'removed'
          ? 'removed'
          : ban
            ? 'ban'
            : '',
    seen: Number(seller ? r.buyer_seen : r.seller_seen),
    ...(deal ? { deal } : {}),
  };
}

export const chatInput = z.discriminatedUnion('op', [
  // birinchi xabar e'londan, keyingilari suhbatdan yuboriladi
  z
    .object({
      op: z.literal('say'),
      item: ITEM.optional(),
      chat: CHAT.optional(),
      text: clean(MARKET.message).pipe(z.string().min(1, 'Xabar yozing.')),
    })
    .strict()
    .refine((x) => !x.item !== !x.chat, 'Suhbat topilmadi.'),
  z.object({ op: z.literal('seen'), chat: CHAT, upto: z.number().int().min(0) }).strict(),
  z.object({ op: z.literal('block'), item: ITEM.optional(), chat: CHAT.optional() }).strict(),
  z.object({ op: z.literal('unblock'), id: BLOCK }).strict(),
  z
    .object({
      op: z.literal('report'),
      item: ITEM.optional(),
      chat: CHAT.optional(),
      reason: z.enum(COMPLAINTS),
      text: clean(MARKET.message),
    })
    .strict()
    .refine((x) => !x.item !== !x.chat, 'E’lon topilmadi.')
    .refine((x) => x.reason !== 'other' || x.text.length >= 5, 'Nima bo‘lganini yozing.'),
]);
type ChatInput = z.infer<typeof chatInput>;
type Locked = {
  id: string;
  item_id: string;
  seller_id: string;
  buyer_id: string;
  seller_seen: string;
  buyer_seen: string;
};
const chatOf = async (c: Db, a: Actor, id: string) => {
  const [h] = await rowsOf<Locked>(
    c,
    'select * from market_chats where id = $1 and (seller_id = $2 or buyer_id = $2) for update',
    [id, a.id],
  );
  if (!h) throw notFound('Suhbat topilmadi.');
  return h;
};
/** Hozir men ko'ra oladigan e'lon (yoki u bo'yicha suhbatim bor). */
async function seenItem(c: Db, a: Actor, id: string) {
  const [r] = await rowsOf<ItemRow & { live: boolean; chat: string | null }>(
    c,
    `select i.*, (${LIVE()} and not ${BLOCKED('i.owner_id', '$2')}) as live,
            (select h.id from market_chats h where h.item_id = i.id and h.buyer_id = $2) as chat
       from market_items i join users u on u.id = i.owner_id where i.id = $1 and i.pub is not null`,
    [id, a.id],
  );
  if (!r || (r.owner_id !== a.id && !r.live && !r.chat)) throw notFound();
  return r;
}
const SHUT = 'Bu suhbatda endi yozib bo‘lmaydi.';

export async function marketChat(
  a: Actor,
  x: ChatInput,
): Promise<ChatPage | ChatList | { ok: true }> {
  if (x.op === 'say') return say(a, x);
  if (x.op === 'report') return report(a, x);
  if (x.op === 'unblock') {
    await query('delete from market_blocks where id = $1 and user_id = $2', [x.id, a.id]);
    return myChats(a);
  }
  if (x.op === 'seen') {
    await transaction(async (c) => {
      const h = await chatOf(c, a, x.chat);
      const [top] = await rowsOf<{ id: string | null }>(
        c,
        'select max(id) as id from market_messages where chat_id = $1',
        [h.id],
      );
      const col = h.seller_id === a.id ? 'seller_seen' : 'buyer_seen';
      await c.query(`update market_chats set ${col} = greatest(${col}, $2) where id = $1`, [
        h.id,
        Math.min(x.upto, Number(top?.id || 0)),
      ]);
    });
    return { ok: true };
  }
  await transaction(async (c) => {
    let other = '';
    if (x.chat) {
      const h = await chatOf(c, a, x.chat);
      other = h.seller_id === a.id ? h.buyer_id : h.seller_id;
    } else {
      check(x.item, 400, 'E’lon topilmadi.');
      other = (await seenItem(c, a, x.item!)).owner_id;
    }
    check(other !== a.id, 409, 'O‘zingizni bloklab bo‘lmaydi.');
    await c.query(
      `insert into market_blocks (id, user_id, other_id) values ($1, $2, $3) on conflict do nothing`,
      [newKey('mb_'), a.id, other],
    );
  });
  return x.chat ? myChat(a, x.chat) : { ok: true };
}

async function say(a: Actor, x: Extract<ChatInput, { op: 'say' }>) {
  requireNotLimited(['marketMessage', a.id]);
  const T = await notifyTexts();
  let opened = false;
  const id = await transaction(async (c) => {
    opened = false;
    await requireFree(a.id, c);
    let h: Locked;
    if (x.chat) h = await chatOf(c, a, x.chat);
    else {
      const r = await seenItem(c, a, x.item!);
      check(r.owner_id !== a.id, 409, 'Bu o‘zingizning e’loningiz.');
      if (!r.chat) {
        check(r.live, 409, 'Bu e’lon endi faol emas.');
        requireNotLimited(['marketChat', a.id]);
        // ikki oynadan birga yuborilsa ham bitta suhbat ochiladi
        await c.query(
          `insert into market_chats (id, item_id, seller_id, buyer_id) values ($1, $2, $3, $4)
           on conflict (item_id, buyer_id) do nothing`,
          [newKey('mc_'), r.id, r.owner_id, a.id],
        );
        opened = true;
      }
      [h] = await rowsOf<Locked>(
        c,
        'select * from market_chats where item_id = $1 and buyer_id = $2 for update',
        [r.id, a.id],
      );
    }
    const seller = h.seller_id === a.id;
    const other = seller ? h.buyer_id : h.seller_id;
    const [now] = await rowsOf<{ shut: boolean; title: string; place: Place }>(
      c,
      `select (${BLOCKED('$2', '$3')} or o.status <> 'active') as shut, i.pub->>'title' as title, i.place
         from market_items i join users o on o.id = $3 where i.id = $1`,
      [h.item_id, a.id, other],
    );
    check(now && !now.shut, 409, SHUT);
    check(now.place !== 'removed', 409, 'E’lon olib tashlangan — suhbat yopiq.');
    // javob yozgan odam oldingi xabarlarni o'qigan; suhbatdosh oldingi xabarni hali o'qimagan bo'lsa — yangi signal yo'q
    const [state] = await rowsOf<{ last: string | null; waiting: boolean }>(
      c,
      `select max(id) as last, coalesce(bool_or(by_id = $2 and id > $3), false) as waiting
         from market_messages where chat_id = $1`,
      [h.id, a.id, Number(seller ? h.buyer_seen : h.seller_seen)],
    );
    const [m] = await rowsOf<{ id: string }>(
      c,
      'insert into market_messages (chat_id, by_id, body) values ($1, $2, $3) returning id',
      [h.id, a.id, x.text],
    );
    await c.query(
      `update market_chats set last_at = now(), ${seller ? 'seller_seen' : 'buyer_seen'} = $2 where id = $1`,
      [h.id, m.id],
    );
    if (!state.waiting)
      await notice(c, {
        key: `market:msg:${h.id}:${m.id}`,
        to: other,
        title: T('market-message.title'),
        body: T('market-message.text', { name: now.title }),
        url: '/#bozor/xabarlar/' + h.id,
      });
    return h.id;
  });
  hit('marketMessage', a.id);
  if (opened) hit('marketChat', a.id);
  pushLater();
  return myChat(a, id);
}

/** 🚩 Shikoyat: e'longa — uni ko'ra oladigan odam, suhbatga — uning ishtirokchisi. Bitta narsaga bitta ochiq shikoyat. */
async function report(a: Actor, x: Extract<ChatInput, { op: 'report' }>): Promise<{ ok: true }> {
  requireNotLimited(['marketReport', a.id]);
  await transaction(async (c) => {
    let item = x.item || '',
      about = '',
      upto = 0;
    if (x.chat) {
      const h = await chatOf(c, a, x.chat);
      item = h.item_id;
      about = h.seller_id === a.id ? h.buyer_id : h.seller_id;
      const [top] = await rowsOf<{ id: string | null }>(
        c,
        'select max(id) as id from market_messages where chat_id = $1',
        [h.id],
      );
      upto = Number(top?.id || 0);
    } else about = (await seenItem(c, a, item)).owner_id;
    check(about !== a.id, 409, 'O‘z e’loningizga shikoyat qilib bo‘lmaydi.');
    const [made] = await rowsOf<{ id: string }>(
      c,
      `insert into market_reports (id, item_id, chat_id, by_id, about_id, reason, body, upto)
       values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict do nothing returning id`,
      [newKey('mr_'), item, x.chat || null, a.id, about, x.reason, x.text, upto],
    );
    check(made, 409, 'Shikoyatingiz qabul qilingan va hali ko‘rib chiqilmoqda.');
    await decide(c, {
      by: a.id,
      action: 'market.reported',
      target: 'm:' + item,
      data: { report: made.id, reason: x.reason },
    });
  });
  hit('marketReport', a.id);
  return { ok: true };
}

/* ---------- 🧹 eski suhbatlar ---------- */
const EVERY = 3600_000;
let swept = 0;
/** Oxirgi xabaridan 180 kun o'tgan suhbat o'chadi (ochiq shikoyati bo'lsa — qoladi). */
export async function sweepMarket(force = false, now = Date.now()) {
  if (!force && now - swept < EVERY) return 0;
  swept = now;
  return (
    await query(
      `delete from market_chats h where h.last_at < to_timestamp($1 / 1000.0) - make_interval(days => $2::int)
         and not exists (select 1 from market_reports r where r.chat_id = h.id and r.state = 'open') returning h.id`,
      [now, MARKET.chatDays],
    )
  ).length;
}
