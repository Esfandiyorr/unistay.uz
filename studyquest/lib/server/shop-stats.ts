import 'server-only';
import type { Actor } from '../types';
import { everPaid, paySums, payState } from '../commerce/pay-state';
import type { PurchaseState } from '../commerce/types';
import { priceAmount, serviceLacks } from '../services';
import { readyOrder, shopFunnel, type Deal, type NotReady, type ShopFunnel } from '../shop-stats';
import { USAGE_DAYS, type UsageRow } from '../usage';
import { check } from './auth';
import { courseCatalog, courseRule } from './course-access';
import { financeOn } from './commerce/on';
import { financeRight, financeSettings } from './commerce/core';
import { courseTeacher } from './commerce/products';
import { openMethods } from './commerce/requisites';
import { findRule } from './commerce/shares';
import { serviceDeals, servicesAdmin } from './services';
import { query } from './unistay/db';

/* 🛒 Xarid bosqichlari va sotuvga tayyorlik (faqat administrator). Raqamlar bazadagi haqiqiy yozuvlardan; sinov uchun
   ochilgan xodim xaridlari kirmaydi. */
const TODAY = "(now() at time zone 'Asia/Tashkent')::date";
type PurchaseRow = {
  kind: 'course' | 'service';
  product: string;
  state: PurchaseState;
  amount: string;
  received: string;
  returned: string;
  claimed: boolean;
  learnt: boolean;
};

export async function shopView(a: Actor, days: number): Promise<ShopFunnel> {
  check(a.role === 'admin', 403, 'Bu amal uchun ruxsat yetarli emas');
  check((USAGE_DAYS as readonly number[]).includes(days), 400, 'Noto‘g‘ri davr');
  const since = `(${TODAY} - ($1::int - 1))::timestamp at time zone 'Asia/Tashkent'`;
  const [usage, [joined], bought, orders, [people], right] = await Promise.all([
    query<UsageRow>(
      `select path, step, kind, sum(n)::int as n from usage_counts
        where path = 'shop' and day > ${TODAY} - $1::int group by path, step, kind`,
      [days],
    ),
    query<{ n: number }>(
      `select count(*)::int as n from users where role = 'student' and created_at >= ${since}`,
      [days],
    ),
    query<PurchaseRow>(
      `select p.kind, p.product, p.state, p.amount, p.received, p.returned,
              exists (select 1 from pay_claims c where c.purchase_id = p.id) as claimed,
              p.kind = 'course' and exists (
                select 1 from progress g where g.user_id = p.user_id and g.completed
                   and g.course_id = p.product and g.updated_at >= p.created_at) as learnt
         from purchases p join users u on u.id = p.user_id and u.role = 'student'
        where p.created_at >= ${since}`,
      [days],
    ),
    serviceDeals(),
    query<{ bought: number; again: number }>(
      `select count(*)::int as bought, count(*) filter (where n > 1)::int as again
         from (select p.user_id, count(*) n from purchases p
                 join users u on u.id = p.user_id and u.role = 'student'
                where p.received > p.returned group by 1) x`,
    ),
    // summalar — faqat moliyaviy vakolati bor administratorga; boshqasi sonlarni ko'radi
    financeOn() ? financeRight(a) : false,
  ]);
  const byProduct = new Map(orders.map((o) => [o.product, o]));
  const seen = new Set<string>();
  const deals: Deal[] = bought.map((p) => {
    seen.add(p.product);
    const facts = {
      state: p.state,
      amount: Number(p.amount),
      received: Number(p.received),
      returned: Number(p.returned),
    };
    const o = p.kind === 'service' ? byProduct.get(p.product) : undefined;
    return {
      claimed: p.claimed,
      pay: payState(facts),
      full: everPaid(facts),
      result: p.kind === 'service' ? !!o?.result : p.learnt,
      off: p.state === 'cancelled' || p.state === 'refunded',
      sums: paySums(facts),
    };
  });
  // narxi hali kelishilmagan buyurtmada xarid yozuvi yo'q — lekin odam xaridni boshlagan
  const from = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
  const start = Date.parse(from + 'T00:00:00+05:00') - (days - 1) * 86400_000;
  for (const o of orders)
    if (o.at >= start && !seen.has(o.product))
      deals.push({
        claimed: o.claimed,
        pay: o.paid ? 'paid' : o.off ? 'cancelled' : 'unpaid',
        full: o.paid,
        result: o.result,
        off: o.off,
      });
  return shopFunnel(usage, joined?.n || 0, deals, people || { bought: 0, again: 0 }, right);
}

/** Sotuvga tayyor bo'lmagan mahsulotlar va aniq sababi. Tekin kurs va o'chirilgan xizmat ro'yxatga kirmaydi. */
export async function notReady(a: Actor): Promise<NotReady[]> {
  check(a.role === 'admin', 403, 'Bu amal uchun ruxsat yetarli emas');
  const out: NotReady[] = [];
  const pay = financeOn();
  const [courses, view, methods] = await Promise.all([
    courseCatalog(true),
    servicesAdmin(a),
    pay ? financeSettings().then(openMethods) : null,
  ]);
  if (!pay)
    out.push({
      kind: 'shop',
      id: 'pay',
      title: 'To‘lov',
      stop: ['«Moliya» bo‘limi serverda yoqilmagan'],
      warn: [],
      href: '#admin/moliya',
    });
  else if (!methods!.length)
    out.push({
      kind: 'shop',
      id: 'pay',
      title: 'To‘lov',
      stop: ['qabul qiluvchi rekvizitlari kiritilmagan yoki to‘lov usuli o‘chiq'],
      warn: [],
      href: '#admin/moliya/settings',
    });
  if (!view.shown || !view.open)
    out.push({
      kind: 'shop',
      id: 'services',
      title: 'Xizmatlar bo‘limi',
      stop: [view.shown ? 'buyurtma qabul qilinmayapti' : 'bo‘lim foydalanuvchilarga yopiq'],
      warn: [],
      href: '#admin/services',
    });
  for (const c of courses) {
    const rule = await courseRule(c.id);
    if (!rule.paid) continue;
    const teacher = pay ? await courseTeacher(c.id) : null;
    const info = rule.info || {};
    const stop = [
      ...(!priceAmount(rule.price) ? ['narxi belgilanmagan'] : []),
      ...(c.closed ? ['nashr qilinmagan yoki yopiq'] : []),
      ...(teacher && !(await findRule({ kind: 'course', item: c.id, person: teacher }))
        ? ['o‘qituvchi ulushi belgilanmagan']
        : []),
    ];
    const warn = [
      ...(!info.duration ? ['davomiyligi'] : []),
      ...(!info.result ? ['natijasi'] : []),
      ...(!info.certificate ? ['sertifikat sharti'] : []),
    ];
    if (stop.length || warn.length)
      out.push({
        kind: 'course',
        id: c.id,
        title: String(c.title),
        stop,
        warn,
        href: '#admin/courseAccess',
      });
  }
  for (const k of view.catalog) {
    if (k.state) continue;
    const stop =
      pay && k.exec && !(await findRule({ kind: 'service', item: k.id, person: k.exec.id }))
        ? ['ijrochi ulushi belgilanmagan']
        : [];
    const warn = serviceLacks(k, view.replyDays);
    if (stop.length || warn.length)
      out.push({
        kind: 'service',
        id: k.id,
        title: k.name[0],
        stop,
        warn,
        href: '#admin/services',
      });
  }
  return out.sort(readyOrder);
}
