import 'server-only';
import { z } from 'zod';
import type { Task } from '../../admin/tasks';
import {
  BAN_DAYS,
  itemChanges,
  itemGaps,
  itemHints,
  REASONS,
  SEEN,
  type AppealCase,
  type AppealRow,
  type DeskCase,
  type DeskItem,
  type MarketData,
  type MarketDesk,
  type Place,
  type Reason,
  type ReportCase,
  type ReportRow,
  type ReportsDesk,
  type SellerFacts,
} from '../../market';
import { fold } from '../../search-match';
import type { Actor } from '../../types';
import { isChief } from '../admin/duties';
import { ApiError, check } from '../auth';
import { clean } from '../clean-text';
import { notifyTexts } from '../cms/notify';
import { decide, newKey, rowsOf, type Db } from '../commerce/core';
import { notice, pushLater } from '../commerce/notices';
import { query, transaction } from '../unistay/db';
import {
  BANNED,
  DAY,
  DECISION,
  decisionOf,
  findOf,
  full,
  isModerator,
  ITEM,
  marketOn,
  nameOf,
  notFound,
  REPORT,
  requireModerator,
  requireOther,
  SELLER,
  V,
  type DecisionRow,
  type ItemRow,
} from './common';
import { approveRules, approveTerms, requireRules, rulesDesk, rulesState } from './rules';

/* 👮 Moderator bo'limi: tekshiruv, shikoyat, cheklash va e'tiroz.
   - Har qaror bitta tranzaksiyada: yozuv qulflanadi, versiya solishtiriladi, qaror tarixga va egasiga xabarga yoziladi.
   - Moderator o'z e'loni, o'ziga oid shikoyat va o'z qaroriga qilingan e'tirozni hal qilmaydi.
   - Suhbatni faqat shikoyat orqali, shikoyat yuborilgan paytgacha bo'lgan oxirgi xabarlarini o'qiydi; ochilgani tarixga
     yoziladi. */
const STALE = 'Yozuv boshqa oynada o‘zgardi. Yangisi yuklandi.';
const stale = () => new ApiError(409, STALE, 'STALE');

/* ---------- 📋 ro'yxat va bitta e'lon ---------- */
type DeskRow = ItemRow & { owner: string | null; reports: string; again: boolean };
const DESK = `select i.*, u.display_name as owner,
    (select count(*) from market_reports r where r.item_id = i.id and r.chat_id is null and r.state = 'open') as reports,
    exists (select 1 from market_decisions d where d.item_id = i.id) as again
  from market_items i join users u on u.id = i.owner_id`;
/** Yuborilmagan qoralama moderatorga ham ko'rinmaydi: faqat tekshiruvdagi yoki saytdagi nusxa. */
const shown = (r: ItemRow): MarketData => full(r.stage === 'review' || !r.pub ? r.data : r.pub);
const deskRow = (r: DeskRow): DeskItem => {
  const g = shown(r);
  return {
    id: r.id,
    title: g.title,
    pic: g.pics[0] || '',
    form: g.form,
    cat: g.cat,
    stage: r.stage,
    place: r.place,
    seller: nameOf(r.owner),
    at: (r.stage === 'review' && r.sent_at ? r.sent_at : r.checked_at || r.updated_at).getTime(),
    reports: Number(r.reports),
    again: r.again,
  };
};
export const DESK_LISTS = ['review', 'live', 'removed'] as const;
export async function marketDesk(
  a: Actor,
  list: (typeof DESK_LISTS)[number],
  q: string,
): Promise<MarketDesk> {
  await requireModerator(a);
  const where =
    list === 'review'
      ? `i.stage = 'review' and $1::text[] is not null`
      : `i.place = '${list}' and i.find like all ($1::text[])`;
  const words = fold(q.slice(0, 80))
    .split(' ')
    .filter(Boolean)
    .slice(0, 8)
    .map((w) => '% ' + w + '%');
  const [rows, rules, chief] = await Promise.all([
    query<DeskRow>(
      `${DESK} where ${where} order by ${list === 'review' ? 'i.sent_at' : 'i.updated_at desc'} limit 200`,
      [words],
    ),
    rulesState(),
    isChief(a),
  ]);
  return { list: rows.map(deskRow), rules, chief };
}
async function factsOf(uid: string): Promise<SellerFacts> {
  const [[u], bans] = await Promise.all([
    query<{ name: string | null; at: Date; live: string; sold: string; removed: string }>(
      `select u.display_name as name, u.created_at as at,
              (select count(*) from market_items i where i.owner_id = u.id and i.place = 'live') as live,
              (select count(*) from market_items i where i.owner_id = u.id and i.sold_at is not null) as sold,
              (select count(*) from market_decisions d where d.user_id = u.id and d.kind = 'remove') as removed
         from users u where u.id = $1`,
      [uid],
    ),
    query<DecisionRow>(
      `select * from market_decisions where kind = 'ban' and active and user_id = $1
          and (until_at is null or until_at > now())`,
      [uid],
    ),
  ]);
  return {
    name: nameOf(u?.name ?? null),
    since: u?.at ? u.at.getTime() : 0,
    live: Number(u?.live || 0),
    sold: Number(u?.sold || 0),
    removed: Number(u?.removed || 0),
    ban: bans[0] ? decisionOf(bans[0]) : null,
  };
}
const itemRow = async (id: string) =>
  (await query<DeskRow>(`${DESK} where i.id = $1`, [id]))[0] as DeskRow | undefined;
export async function deskCase(a: Actor, id: string): Promise<DeskCase> {
  const { admin } = await requireModerator(a);
  if (!ITEM.safeParse(id).success) throw notFound();
  const r = await itemRow(id);
  // hali yuborilmagan qoralama — egasining ishi
  if (!r || (r.stage !== 'review' && r.place === 'none' && !r.again)) throw notFound();
  const [seller, decisions, log, [report], rules] = await Promise.all([
    factsOf(r.owner_id),
    query<DecisionRow>(
      'select * from market_decisions where item_id = $1 order by made_at desc limit 20',
      [id],
    ),
    query<{ action: string; name: string | null; at: Date; reason: string }>(
      `select d.action, u.display_name as name, d.at, d.reason from decision_log d
         left join users u on u.id = d.actor_id where d.target = $1 and d.action <> 'market.reported'
        order by d.id desc limit 40`,
      ['m:' + id],
    ),
    query<{ id: string }>(
      `select id from market_reports where item_id = $1 and chat_id is null and state = 'open' order by at limit 1`,
      [id],
    ),
    rulesState(),
  ]);
  const data = shown(r),
    pub = r.pub ? full(r.pub) : null;
  return {
    row: deskRow(r),
    data,
    pub,
    changed: pub && r.stage === 'review' ? itemChanges(pub, data) : [],
    hints: itemHints(data),
    seller,
    decisions: decisions.map(decisionOf),
    report: report?.id || null,
    own: r.owner_id === a.id,
    admin,
    open: rules.ok,
    log: log.map((x) => ({
      action: x.action,
      by: nameOf(x.name),
      at: x.at.getTime(),
      reason: x.reason,
    })),
    v: r.v,
  };
}

/* ---------- 🚩 shikoyat va e'tirozlar ---------- */
type ReportDb = {
  id: string;
  item_id: string;
  chat_id: string | null;
  by_id: string;
  about_id: string;
  reason: ReportRow['reason'];
  body: string;
  upto: string;
  at: Date;
  state: ReportRow['state'];
  answer: string;
  v: number;
  pub: MarketData | null;
  place: Place;
  owner_id: string;
  n: string;
};
const REPORTS = `select r.*, i.pub, i.place, i.owner_id,
    (select count(*) from market_reports s where s.state = 'open' and s.item_id = r.item_id
       and s.chat_id is not distinct from r.chat_id) as n
  from market_reports r join market_items i on i.id = r.item_id`;
const reportRow = (r: ReportDb): ReportRow => ({
  id: r.id,
  reason: r.reason,
  item: { id: r.item_id, title: full(r.pub).title, place: r.place },
  chat: !!r.chat_id,
  at: r.at.getTime(),
  n: Number(r.n),
  state: r.state,
});
/** Bitta narsaga bir nechta shikoyat — bitta ish (eng birinchisi). */
const openReports = () =>
  query<ReportDb>(
    `${REPORTS} where r.state = 'open' and not exists (select 1 from market_reports e where e.state = 'open'
        and e.item_id = r.item_id and e.chat_id is not distinct from r.chat_id and (e.at, e.id) < (r.at, r.id))
      order by r.at limit 200`,
  );
type AppealDb = DecisionRow & { who: string | null; title: string | null; by_name: string | null };
const APPEALS = `select d.*, u.display_name as who, b.display_name as by_name,
    coalesce(i.pub->>'title', i.data->>'title') as title
  from market_decisions d join users u on u.id = d.user_id left join users b on b.id = d.by_id
  left join market_items i on i.id = d.item_id`;
const appealRow = (d: AppealDb): AppealRow => ({
  decision: decisionOf(d),
  who: nameOf(d.who),
  item: d.item_id,
  title: d.title || '',
});
const openAppeals = () =>
  query<AppealDb>(
    `${APPEALS} where d.appeal_state = 'open' and d.active order by d.appeal_at limit 200`,
  );
export async function reportsDesk(a: Actor): Promise<ReportsDesk> {
  await requireModerator(a);
  const [reports, appeals, done] = await Promise.all([
    openReports(),
    openAppeals(),
    query<ReportDb>(`${REPORTS} where r.state <> 'open' order by r.decided_at desc limit 50`),
  ]);
  return {
    reports: reports.map(reportRow),
    appeals: appeals.map(appealRow),
    done: done.map(reportRow),
  };
}
export async function reportCase(a: Actor, id: string): Promise<ReportCase> {
  const { admin } = await requireModerator(a);
  if (!REPORT.safeParse(id).success) throw notFound('Shikoyat topilmadi.');
  const [r] = await query<ReportDb>(`${REPORTS} where r.id = $1`, [id]);
  if (!r) throw notFound('Shikoyat topilmadi.');
  const own = [r.by_id, r.about_id, r.owner_id].includes(a.id);
  const [about, texts] = await Promise.all([
    factsOf(r.about_id),
    query<{
      reason: ReportRow['reason'];
      body: string;
      at: Date;
      name: string | null;
      upto: string;
    }>(
      `select r.reason, r.body, r.at, r.upto, u.display_name as name from market_reports r join users u on u.id = r.by_id
        where r.item_id = $1 and r.chat_id is not distinct from $2
          and case when $3 then r.state = 'open' else r.id = $4 end order by r.at limit 50`,
      [r.item_id, r.chat_id, r.state === 'open', r.id],
    ),
  ]);
  let messages: ReportCase['messages'] = null;
  // o'ziga oid shikoyatda moderator suhbatdoshi yozganini «moderator» sifatida o'qimaydi
  if (r.chat_id && r.state === 'open' && (!own || admin)) {
    const upto = Math.max(...texts.map((t) => Number(t.upto)), Number(r.upto));
    messages = (
      await query<{ by_id: string; body: string; at: Date }>(
        `select * from (select id, by_id, body, at from market_messages where chat_id = $1 and id <= $2
            order by id desc limit 50) m order by id`,
        [r.chat_id, upto],
      )
    ).map((m) => ({
      by: m.by_id === r.owner_id ? ('seller' as const) : ('buyer' as const),
      text: m.body,
      at: m.at.getTime(),
    }));
    // suhbat ochilgani tarixda qoladi (har moderatorga bir marta)
    await transaction(async (c) => {
      const [seen] = await rowsOf(
        c,
        `select 1 from decision_log where actor_id = $1 and action = 'market.chat_read' and target = $2 limit 1`,
        [a.id, 'mr:' + r.id],
      );
      if (!seen) await decide(c, { by: a.id, action: 'market.chat_read', target: 'mr:' + r.id });
    });
  }
  return {
    row: reportRow(r),
    data: full(r.pub),
    about: { ...about, side: r.about_id === r.owner_id ? 'seller' : 'buyer' },
    texts: texts.map((t) => ({
      reason: t.reason,
      text: t.body,
      at: t.at.getTime(),
      by: nameOf(t.name),
    })),
    messages,
    answer: r.answer,
    own,
    admin,
    v: r.v,
  };
}
export async function appealCase(a: Actor, id: string): Promise<AppealCase> {
  const { admin } = await requireModerator(a);
  const gone = () => notFound('E’tiroz topilmadi.');
  if (!DECISION.safeParse(id).success) throw gone();
  const [d] = await query<AppealDb>(`${APPEALS} where d.id = $1 and d.appeal_state <> ''`, [id]);
  if (!d) throw gone();
  const [who, item] = await Promise.all([
    factsOf(d.user_id),
    d.item_id ? itemRow(d.item_id) : undefined,
  ]);
  return {
    row: appealRow(d),
    item: item ? deskRow(item) : null,
    // olib tashlangan e'londa — saytda turgan nusxa, qaytarilganda — yuborilgan nusxa
    data: item ? full(d.kind === 'remove' ? item.pub : item.data) : null,
    who,
    by: nameOf(d.by_name),
    own: d.user_id === a.id || d.by_id === a.id,
    admin,
    v: d.v,
  };
}

/* ---------- ⚖️ qarorlar ---------- */
const note = clean(500);
const self = z.boolean().optional();
const days = z.union(BAN_DAYS.map((d) => z.literal(d)));
export const deskInput = z.discriminatedUnion('op', [
  z.object({ op: z.literal('rules'), hash: z.string().max(64) }).strict(),
  z.object({ op: z.literal('terms'), hash: z.string().max(64) }).strict(),
  z
    .object({
      op: z.literal('approve'),
      id: ITEM,
      v: V,
      seen: z
        .array(z.enum(SEEN))
        .refine((s) => SEEN.every((k) => s.includes(k)), 'Tekshiruv ro‘yxatini to‘liq belgilang.'),
      self,
    })
    .strict(),
  z
    .object({ op: z.literal('reject'), id: ITEM, v: V, reason: z.enum(REASONS), note, self })
    .strict(),
  z
    .object({ op: z.literal('remove'), id: ITEM, v: V, reason: z.enum(REASONS), note, self })
    .strict(),
  /** shikoyat bo'yicha: e'lonni olish va/yoki odamni cheklash; ikkalasi ham bo'lmasa — qoidabuzarlik yo'q */
  z
    .object({
      op: z.literal('judge'),
      id: REPORT,
      v: V,
      remove: z.boolean(),
      ban: days.nullable(),
      reason: z.enum(REASONS),
      note,
      self,
    })
    .strict(),
  z
    .object({
      op: z.literal('answer'),
      id: DECISION,
      v: V,
      grant: z.boolean(),
      note: note.pipe(z.string().min(5, 'Qaror sababini yozing.')),
      self,
    })
    .strict(),
  /** cheklovni muddatidan oldin bekor qilish */
  z.object({ op: z.literal('lift'), id: DECISION, v: V, self }).strict(),
]);
type DeskInput = z.infer<typeof deskInput>;
type Texts = Awaited<ReturnType<typeof notifyTexts>>;

const lockItem = async (c: Db, id: string, v?: number) => {
  const [r] = await rowsOf<ItemRow>(c, 'select * from market_items where id = $1 for update', [id]);
  if (!r) throw notFound();
  if (v !== undefined && v !== r.v) throw stale();
  return r;
};
const setItem = (c: Db, id: string, sql: string, values: unknown[] = []) =>
  c.query(`update market_items set ${sql}, updated_at = now(), v = v + 1 where id = $1`, [
    id,
    ...values,
  ]);
async function addDecision(
  c: Db,
  d: {
    kind: DecisionRow['kind'];
    user: string;
    item?: string;
    was?: string;
    reason: Reason;
    note: string;
    by: string;
    until?: Date | null;
  },
) {
  const id = newKey('md_');
  await c.query(
    `update market_decisions set active = false, v = v + 1 where active
        and ${d.kind === 'ban' ? `kind = 'ban' and user_id = $1` : 'item_id = $1'}`,
    [d.kind === 'ban' ? d.user : d.item],
  );
  await c.query(
    `insert into market_decisions (id, kind, user_id, item_id, was, reason, note, by_id, until_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [id, d.kind, d.user, d.item || null, d.was || '', d.reason, d.note, d.by, d.until || null],
  );
  return id;
}
/** E'lon saytdan olinadi: suhbatlari yopiladi, sotuvchi tuzatib qayta yuborishi yoki e'tiroz bildirishi mumkin. */
async function takeDown(
  c: Db,
  T: Texts,
  r: ItemRow,
  d: { reason: Reason; note: string; by: string },
) {
  const { id, place: was } = r;
  check(was === 'live' || was === 'sold' || was === 'archive', 409, 'Bu e’lon saytda emas.');
  await setItem(
    c,
    id,
    `place = 'removed', stage = case when stage = 'review' then 'draft' else stage end`,
  );
  const key = await addDecision(c, { kind: 'remove', user: r.owner_id, item: id, was, ...d });
  await notice(c, {
    key: 'market:' + key,
    to: r.owner_id,
    title: T('market-removed.title'),
    body: T('market-removed.text', { name: full(r.pub).title }),
    url: '/#bozor/elonlarim/' + id,
  });
}
const requireNote = (reason: Reason, text: string) =>
  check(reason !== 'other' || text.length >= 5, 400, 'Sababini yozing.');

export async function marketDo(a: Actor, x: DeskInput) {
  const { admin } = await requireModerator(a);
  if (x.op === 'rules') {
    await approveRules(a, x.hash);
    return rulesDesk(a);
  }
  if (x.op === 'terms') {
    await approveTerms(a, x.hash);
    return rulesDesk(a);
  }
  const T = await notifyTexts();
  if (x.op === 'approve') {
    await requireRules();
    await transaction(async (c) => {
      const r = await lockItem(c, x.id, x.v);
      check(r.stage === 'review', 409, 'Bu e’lon tekshiruvda emas.');
      requireOther(r.owner_id === a.id, admin, x.self);
      check(!r.sold_at, 409, 'Sotilgan e’lon qayta nashr qilinmaydi.');
      const data = full(r.data);
      check(!itemGaps(data).length, 409, 'E’lon to‘liq emas — uni sababi bilan qaytaring.');
      const [u] = await rowsOf<{ ok: boolean; seller: boolean }>(
        c,
        `select u.status = 'active' and not ${BANNED('u.id')} as ok, ${SELLER()} as seller from users u where u.id = $1`,
        [r.owner_id],
      );
      check(
        u?.seller,
        409,
        'Hozircha mahsulotni faqat administrator qo‘yadi — bu e’lon chiqmaydi.',
      );
      check(u?.ok, 409, 'Sotuvchi hozir cheklangan — e’lonni nashr qilib bo‘lmaydi.');
      // tahrirlangan e'lon ro'yxat boshiga chiqib ketmaydi
      await setItem(
        c,
        x.id,
        `pub = data, find = $2, stage = 'done', place = 'live', rev = rev + 1, checked_by = $3, checked_at = now(),
         self_checked = $4, pub_at = case when place = 'live' then pub_at else now() end`,
        [findOf(data), a.id, r.owner_id === a.id],
      );
      await c.query(
        'update market_decisions set active = false, v = v + 1 where item_id = $1 and active',
        [x.id],
      );
      const log = await decide(c, {
        by: a.id,
        action: 'market.approved',
        target: 'm:' + x.id,
        data: { rev: r.rev + 1, ...(r.owner_id === a.id ? { self: true } : {}) },
      });
      await notice(c, {
        key: 'market:ok:' + log,
        to: r.owner_id,
        title: T('market-approved.title'),
        body: T('market-approved.text', { name: data.title }),
        url: '/#bozor/' + x.id,
      });
    });
    pushLater();
    return deskCase(a, x.id);
  }
  if (x.op === 'reject' || x.op === 'remove') {
    requireNote(x.reason, x.note);
    await transaction(async (c) => {
      const r = await lockItem(c, x.id, x.v);
      requireOther(r.owner_id === a.id, admin, x.self);
      if (x.op === 'remove') await takeDown(c, T, r, { reason: x.reason, note: x.note, by: a.id });
      else {
        check(r.stage === 'review', 409, 'Bu e’lon tekshiruvda emas.');
        await setItem(c, x.id, `stage = 'draft'`);
        const key = await addDecision(c, {
          kind: 'reject',
          user: r.owner_id,
          item: x.id,
          reason: x.reason,
          note: x.note,
          by: a.id,
        });
        await notice(c, {
          key: 'market:' + key,
          to: r.owner_id,
          title: T('market-rejected.title'),
          body: T('market-rejected.text', { name: full(r.data).title }),
          url: '/#bozor/elonlarim/' + x.id,
        });
      }
      await decide(c, {
        by: a.id,
        action: x.op === 'remove' ? 'market.removed' : 'market.rejected',
        target: 'm:' + x.id,
        reason: x.note,
        data: { reason: x.reason },
      });
    });
    pushLater();
    return deskCase(a, x.id);
  }
  if (x.op === 'judge') {
    await judge(a, admin, x, T);
    pushLater();
    return reportCase(a, x.id);
  }
  await transaction(async (c) => {
    const [d] = await rowsOf<DecisionRow>(
      c,
      'select * from market_decisions where id = $1 for update',
      [x.id],
    );
    if (!d) throw notFound('Qaror topilmadi.');
    if (d.v !== x.v) throw stale();
    check(d.active, 409, 'Bu qaror endi amalda emas.');
    requireOther(d.user_id === a.id || (x.op === 'answer' && d.by_id === a.id), admin, x.self);
    if (x.op === 'lift') {
      check(d.kind === 'ban', 409, 'Faqat cheklov bekor qilinadi.');
      await undo(c, d);
    } else {
      check(d.appeal_state === 'open', 409, 'Bu e’tiroz ko‘rib chiqilgan.');
      await c.query(
        `update market_decisions set appeal_state = $2, answer = $3, answered_by = $4, answered_at = now(), v = v + 1
          where id = $1`,
        [x.id, x.grant ? 'granted' : 'denied', x.note, a.id],
      );
      if (x.grant) await undo(c, d);
      await notice(c, {
        key: 'market:appeal:' + x.id,
        to: d.user_id,
        title: T('market-appeal.title'),
        body: T(x.grant ? 'market-appeal.granted' : 'market-appeal.denied'),
        url: d.item_id ? '/#bozor/elonlarim/' + d.item_id : '/#bozor/xabarlar',
      });
    }
    await decide(c, {
      by: a.id,
      action:
        x.op === 'lift'
          ? 'market.lifted'
          : x.grant
            ? 'market.appeal_granted'
            : 'market.appeal_denied',
      target: d.item_id ? 'm:' + d.item_id : 'md:' + d.id,
      ...(x.op === 'answer' ? { reason: x.note } : {}),
      ...(a.id === d.by_id || a.id === d.user_id ? { data: { self: true } } : {}),
    });
  });
  pushLater();
  return x.op === 'lift' ? { ok: true as const } : appealCase(a, x.id);
}
/** Qaror bekor: saytdan olingan e'lon oldingi holatiga, rad etilgani — tekshiruvga qaytadi, cheklov tugaydi. */
async function undo(c: Db, d: DecisionRow) {
  await c.query('update market_decisions set active = false where id = $1', [d.id]);
  if (!d.item_id) return;
  const r = await lockItem(c, d.item_id);
  if (d.kind === 'remove' && r.place === 'removed') await setItem(c, r.id, 'place = $2', [d.was]);
  // sotuvchi shu orada matnni chala qoldirgan bo'lsa — qoralamada qoladi
  if (d.kind === 'reject' && r.stage === 'draft' && !itemGaps(full(r.data)).length)
    await setItem(c, r.id, `stage = 'review', sent_at = now()`);
}
async function judge(a: Actor, admin: boolean, x: Extract<DeskInput, { op: 'judge' }>, T: Texts) {
  const acted = x.remove || x.ban !== null;
  if (acted) requireNote(x.reason, x.note);
  await transaction(async (c) => {
    const [r] = await rowsOf<ReportDb>(c, 'select * from market_reports where id = $1 for update', [
      x.id,
    ]);
    if (!r) throw notFound('Shikoyat topilmadi.');
    if (r.v !== x.v) throw stale();
    check(r.state === 'open', 409, 'Bu shikoyat ko‘rib chiqilgan.');
    const item = await lockItem(c, r.item_id);
    requireOther([r.by_id, r.about_id, item.owner_id].includes(a.id), admin, x.self);
    if (x.remove) {
      check(r.about_id === item.owner_id, 409, 'Shikoyat xaridor haqida — e’lon olinmaydi.');
      await takeDown(c, T, item, { reason: x.reason, note: x.note, by: a.id });
    }
    if (x.ban !== null) {
      const [u] = await rowsOf<{ role: string }>(c, 'select role from users where id = $1', [
        r.about_id,
      ]);
      check(u && u.role !== 'admin', 409, 'Administratorni cheklab bo‘lmaydi.');
      const key = await addDecision(c, {
        kind: 'ban',
        user: r.about_id,
        reason: x.reason,
        note: x.note,
        by: a.id,
        until: x.ban ? new Date(Date.now() + x.ban * DAY) : null,
      });
      await notice(c, {
        key: 'market:' + key,
        to: r.about_id,
        title: T('market-ban.title'),
        body: T('market-ban.text'),
        url: '/#bozor/xabarlar',
      });
    }
    // shu narsaga kelgan hamma ochiq shikoyat bitta qaror bilan yopiladi
    const closed = await rowsOf<{ id: string; by_id: string }>(
      c,
      `update market_reports set state = $3, answer = $4, decided_by = $5, decided_at = now(), v = v + 1
        where state = 'open' and item_id = $1 and chat_id is not distinct from $2 returning id, by_id`,
      [r.item_id, r.chat_id, acted ? 'acted' : 'kept', x.note, a.id],
    );
    for (const one of closed)
      await notice(c, {
        key: 'market:report:' + one.id,
        to: one.by_id,
        title: T('market-report.title'),
        body: T(acted ? 'market-report.acted' : 'market-report.kept'),
        url: '/#bozor',
      });
    await decide(c, {
      by: a.id,
      action: acted ? 'market.report_acted' : 'market.report_kept',
      target: 'm:' + r.item_id,
      reason: x.note,
      data: {
        reason: x.reason,
        removed: x.remove,
        ban: x.ban,
        reports: closed.length,
        ...(x.self ? { self: true } : {}),
      },
    });
  });
}

/* ---------- 📋 «Bugungi ishlar»: e'lonlar va shikoyatlar — alohida bo'limlar ---------- */
export async function marketWork(a: Actor): Promise<Omit<Task, 'v'>[]> {
  if (!marketOn() || !(await isModerator(a))) return [];
  const admin = a.role === 'admin';
  const [rows, rules] = await Promise.all([
    query<DeskRow>(`${DESK} where i.stage = 'review' order by i.sent_at limit 200`),
    admin ? rulesState() : null,
  ]);
  const chief = rules && !rules.ok && (await isChief(a));
  return [
    ...(chief
      ? [
          {
            key: 'mk:rules',
            section: 'market' as const,
            title: rules.changed
              ? 'Marketplace qoidalari o‘zgardi — qayta tasdiqlang'
              : 'Marketplace qoidalarini o‘qib, tasdiqlang',
            detail: 'Tasdiqlanmaguncha e’lon nashr qilinmaydi',
            at: rules.at || Date.now(),
            href: '#ishlar/bozor/qoidalar',
            assignable: false,
            status: 'Bosh administrator qarori kerak',
            next: 'approve' as const,
          },
        ]
      : []),
    ...rows
      .filter((r) => admin || r.owner_id !== a.id)
      .map((r) => {
        const x = deskRow(r);
        return {
          key: 'm:' + r.id,
          section: 'market' as const,
          title: `E’lon: ${x.title || 'nomsiz'}`.slice(0, 160),
          detail: x.seller,
          at: x.at,
          href: '#ishlar/bozor/' + r.id,
          assignable: true,
          tag: 'review' as const,
          status:
            r.place === 'live' ? 'O‘zgartirilgan nusxani tekshirish kerak' : 'Tekshirish kerak',
          next: 'check' as const,
        };
      }),
  ];
}
export async function marketReportWork(a: Actor): Promise<Omit<Task, 'v'>[]> {
  if (!marketOn() || !(await isModerator(a))) return [];
  const admin = a.role === 'admin';
  const [reports, appeals] = await Promise.all([openReports(), openAppeals()]);
  return [
    ...reports
      .filter((r) => admin || ![r.by_id, r.about_id, r.owner_id].includes(a.id))
      .map((r) => {
        const x = reportRow(r);
        return {
          key: 'mr:' + r.id,
          section: 'market-reports' as const,
          title: `Shikoyat: ${x.item.title}`.slice(0, 160),
          detail: x.chat ? 'Suhbat haqida' : 'E’lon haqida',
          at: x.at,
          href: '#ishlar/bozor-shikoyat/' + r.id,
          assignable: true,
          tag: 'unanswered' as const,
          status: x.n > 1 ? `${x.n} ta shikoyat` : 'Ko‘rib chiqish kerak',
          next: 'check' as const,
          ...(x.n > 2 ? { urgent: 'Bir nechta odam shikoyat qilgan' } : {}),
        };
      }),
    ...appeals
      .filter((d) => admin || (d.user_id !== a.id && d.by_id !== a.id))
      .map((d) => ({
        key: 'md:' + d.id,
        section: 'market-reports' as const,
        title: `E’tiroz: ${d.title || 'Marketplace’dagi cheklov'}`.slice(0, 160),
        detail: nameOf(d.who),
        at: d.appeal_at!.getTime(),
        href: '#ishlar/bozor-shikoyat/' + d.id,
        assignable: true,
        tag: 'unanswered' as const,
        status: 'Qarorga e’tiroz — qayta ko‘rish kerak',
        next: 'check' as const,
      })),
  ];
}
