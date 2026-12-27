import 'server-only';
import { z } from 'zod';
import { shortName } from '../../arena/core';
import { marketNames } from '../../market-text';
import {
  EMPTY_ITEM,
  type Decision,
  type MarketData,
  type Place,
  type Reason,
  type Stage,
} from '../../market';
import { SELLERS, SHOP } from '../../market-seller';
import { foldText } from '../../search-match';
import type { Actor } from '../../types';
import { hasDuty, requireDuty } from '../admin/duties';
import { ApiError, check } from '../auth';
import { rowsOf, type Db } from '../commerce/core';
import { commerceOn } from '../commerce/on';
import { mfaReady, mfaRequiredMessage } from '../unistay/access';
import { query } from '../unistay/db';

/* 🛍 20 (modul «marketplace»): foydalanuvchilar bozorining umumiy qismi.
   - Sotuvchi va xaridor — oddiy foydalanuvchi: kurs, guruh, universitet yoki Premium so'ralmaydi, e'lon hech qanday
     xodim vakolatini bermaydi. Moderator — mavjud «moderator» vakolati yoki administrator, ikki bosqichli kirish bilan.
   - Begona yozuv va yo'q yozuv — bir xil 404. Boshqa odamga ism qisqa («Madina E.») ko'rinadi, ichki id chiqmaydi. */
export const marketOn = () => commerceOn('marketplace');
/** E'lonni har kim beradimi. Modul yopiq bo'lsa (hozirgi tartib) — faqat administrator. */
export const sellersOpen = () => commerceOn(SELLERS);
export const sells = (a: Actor) => sellersOpen() || a.role === 'admin';
/** E'lon yozish, yuborish, nusxalash va rasm yuklash oldidan. Administrator — ikki bosqichli kirish bilan. */
export function requireSeller(a: Actor) {
  if (sellersOpen()) return;
  check(a.role === 'admin', 403, 'Hozircha mahsulotni faqat administrator qo‘yadi.');
  if (!mfaReady(a)) throw new ApiError(403, mfaRequiredMessage, 'MFA_REQUIRED');
}
export const DAY = 86400_000;
export const notFound = (text = 'E’lon topilmadi.') => new ApiError(404, text);
const key = (prefix: string) =>
  z.string().regex(new RegExp(`^${prefix}_[A-Za-z0-9_-]{12,40}$`), 'Topilmadi.');
export const ITEM = key('m');
export const CHAT = key('mc');
export const REPORT = key('mr');
export const DECISION = key('md');
export const BLOCK = key('mb');
export const V = z.number().int().min(0);

export type ItemRow = {
  id: string;
  owner_id: string;
  data: MarketData;
  stage: Stage;
  sent_at: Date | null;
  rules: string;
  place: Place;
  pub: MarketData | null;
  find: string;
  rev: number;
  pub_at: Date | null;
  checked_by: string | null;
  checked_at: Date | null;
  self_checked: boolean;
  sold_at: Date | null;
  created_at: Date;
  updated_at: Date;
  v: number;
};
export type DecisionRow = {
  id: string;
  kind: 'reject' | 'remove' | 'ban';
  user_id: string;
  item_id: string | null;
  was: '' | 'live' | 'sold' | 'archive';
  reason: Reason;
  note: string;
  by_id: string | null;
  made_at: Date;
  until_at: Date | null;
  active: boolean;
  appeal: string;
  appeal_at: Date | null;
  appeal_state: '' | 'open' | 'granted' | 'denied';
  answer: string;
  answered_at: Date | null;
  v: number;
};
export const full = (d: Partial<MarketData> | null | undefined): MarketData => ({
  ...EMPTY_ITEM,
  ...d,
});
const NAMES = marketNames((uz, en, ru) => [uz, en, ru].join(' '));
/** Qidiruv matni: nomi, tavsifi va tayyor nomlar uch tilda, bitta yozuvda (lotin va kirill bir xil topiladi). */
export const findOf = (d: MarketData) =>
  foldText(
    [
      d.title,
      d.about,
      d.format,
      NAMES.form[d.form],
      NAMES.cat[d.cat],
      d.area ? NAMES.area[d.area] : '',
    ].join(' '),
  );
export const ms = (d: Date | null) => (d ? d.getTime() : null);
export const nameOf = (name: string | null) => shortName(name || '');
/** Xaridorga ko'rinadigan sotuvchi. Kim qo'ygani moderator bo'limida va jurnalda o'z ismi bilan qoladi. */
export const sellerOf = (name: string | null, role: string | null) =>
  role === 'admin' ? SHOP : nameOf(name);
export const decisionOf = (d: DecisionRow): Decision => ({
  id: d.id,
  kind: d.kind,
  reason: d.reason,
  note: d.note,
  at: d.made_at.getTime(),
  until: ms(d.until_at),
  appeal:
    d.appeal_state && d.appeal_at
      ? { text: d.appeal, at: d.appeal_at.getTime(), state: d.appeal_state, answer: d.answer }
      : null,
  v: d.v,
});

/** Bozorda hozir cheklangan odam (SQL sharti). */
export const BANNED = (user: string) =>
  `exists (select 1 from market_decisions b where b.kind = 'ban' and b.active and b.user_id = ${user}
     and (b.until_at is null or b.until_at > now()))`;
/** Ikki odamdan biri ikkinchisini bloklagan. */
export const BLOCKED = (a: string, b: string) =>
  `exists (select 1 from market_blocks k where (k.user_id = ${a} and k.other_id = ${b})
     or (k.user_id = ${b} and k.other_id = ${a}))`;
/** Shu odam hozir sota oladimi (SQL sharti, u — egasi). */
export const SELLER = () => (sellersOpen() ? 'true' : `u.role = 'admin'`);
/** Hammaga ko'rinadigan e'lon: tasdiqlangan, faol, sotuvchisi ishlayotgan, sota oladigan va cheklanmagan
    (i — e'lon, u — egasi). */
export const LIVE = () =>
  `i.place = 'live' and u.status = 'active' and ${SELLER()} and not ${BANNED('i.owner_id')}`;

const run = <T>(c: Db | null, sql: string, values: unknown[]) =>
  c ? rowsOf<T>(c, sql, values) : (query(sql, values) as Promise<T[]>);
export async function banOf(uid: string, c: Db | null = null): Promise<DecisionRow | null> {
  const [r] = await run<DecisionRow>(
    c,
    `select * from market_decisions where kind = 'ban' and active and user_id = $1
        and (until_at is null or until_at > now())`,
    [uid],
  );
  return r || null;
}
export async function requireFree(uid: string, c: Db | null = null) {
  check(
    !(await banOf(uid, c)),
    403,
    'Siz Marketplace’da vaqtincha cheklangansiz. Sababi va e’tiroz yo‘li — «Xabarlar» bo‘limida.',
  );
}

/* ---------- 👮 moderator ---------- */
export const isModerator = async (a: Actor) =>
  mfaReady(a) && (a.role === 'admin' || (await hasDuty(a, 'moderator')));
export async function requireModerator(a: Actor) {
  await requireDuty(a, 'moderator');
  return { admin: a.role === 'admin' };
}
/** O'ziga tegishli ishni boshqa moderator hal qiladi; administrator — faqat alohida belgi bilan (jurnalda qoladi). */
export function requireOther(own: boolean, admin: boolean, self: boolean | undefined) {
  if (!own || (admin && self)) return;
  throw new ApiError(
    403,
    admin
      ? 'Bu ish o‘zingizga tegishli. O‘zingiz hal qilayotganingizni alohida belgilang.'
      : 'Bu ish o‘zingizga tegishli — uni boshqa moderator hal qiladi.',
    'SELF',
  );
}
