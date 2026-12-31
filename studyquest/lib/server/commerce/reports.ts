import 'server-only';
import { z } from 'zod';
import type { Actor } from '../../types';
import { toTiyin, SUM_MAX } from '../../commerce/money';
import { tashDay } from '../../commerce/time';
import {
  EXPENSE_CATS,
  METHODS,
  type ExpenseCat,
  type FinanceReport,
  type LedgerKind,
  type LedgerRow,
  type Method,
  type SaleKind,
  type ReportProduct,
} from '../../commerce/types';
import { ApiError, check } from '../auth';
import { serviceNames } from '../services';
import { courseCatalog } from '../course-access';
import { query, transaction } from '../unistay/db';
import { bookFee, opRef, requireFreshOp } from './book';
import { decide, lockPurchase, requireFinance, rowsOf } from './core';
import { incomeFacts, incomeFields } from './review';

/* 📊 15/16.1-5: moliyaviy hisobot. Manba bitta — faqat tasdiqlangan pul yozuvlari (ledger). Karta, jadval, grafik va
   operatsiyalar ro'yxati bitta filtr bilan bitta so'rov shartidan olinadi, shuning uchun jamlari doim teng.
   Kutilayotgan va rad etilgan to'lov, qo'lda berilgan bepul ruxsat va turfirma puli bu yerda yo'q. */
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const reportInput = z
  .object({
    from: z.string().regex(DAY),
    to: z.string().regex(DAY),
    kind: z.enum(['course', 'service', 'market']).optional(),
    /** kurs id si yoki xizmat turi */
    item: z.string().max(80).optional(),
    /** o'qituvchi yoki ijrochi */
    payee: z.string().max(140).optional(),
    method: z.enum(METHODS).optional(),
    page: z.coerce.number().int().min(0).max(1000).optional(),
  })
  .strict();
export type ReportQuery = z.infer<typeof reportInput>;
const PAGE = 100;

/** Filtr sharti: hamma ko'rinishda shu bitta. */
function where(q: ReportQuery) {
  const values: unknown[] = [q.from, q.to];
  const parts = ['l.day between $1 and $2'];
  const add = (sql: string, v: unknown) => {
    values.push(v);
    parts.push(sql.replace('?', '$' + values.length));
  };
  // mahsulotga bog'langan xarajat ham o'sha mahsulot filtriga tushadi
  if (q.kind) add('coalesce(p.kind, l.item_kind) = ?', q.kind);
  if (q.item) add('coalesce(p.item, l.item) = ?', q.item);
  // ijrochi o'zgargan yozuvlar ham o'z egasiga tushadi: avval qatorning o'zidagi, bo'lmasa xaridniki
  if (q.payee) add('coalesce(l.payee_id, p.payee_id) = ?', q.payee);
  if (q.method) add('l.method = ?', q.method);
  return { sql: parts.join(' and '), values };
}
type Sum = {
  day: string;
  kind: LedgerKind;
  payee_kind: 'teacher' | 'executor' | null;
  pkind: SaleKind | null;
  cat: ExpenseCat | null;
  amount: string;
  cost: string;
  payee: string;
  platform: string;
  surplus: string;
};

const zero = () => ({
  income: 0,
  courses: 0,
  services: 0,
  market: 0,
  goods: 0,
  ads: 0,
  tax: 0,
  other: 0,
  profit: 0,
  refunds: 0,
  fees: 0,
  teachers: 0,
  executors: 0,
  platform: 0,
  surplus: 0,
  expenses: 0,
});
const IN = { course: 'courses', service: 'services', market: 'market' } as const;
/** Bitta qatorni jamga qo'shish. platform — provayder haqi ayrilgandan keyingi UniStay qoldig'i. */
function put(t: ReturnType<typeof zero>, r: Sum) {
  const n = Number(r.amount);
  if (r.kind === 'expense') {
    t.expenses -= n;
    t[r.cat || 'other'] -= n;
    // soliq foydadan keyin turadi: «soliqdan oldingi foyda»ga kirmaydi
    if (r.cat !== 'tax') t.profit += n;
    return;
  }
  if (r.kind === 'income') {
    t.income += n;
    if (r.pkind) t[IN[r.pkind]] += n;
  }
  if (r.kind === 'refund') t.refunds -= n;
  if (r.kind === 'fee' || r.kind === 'fee_back') t.fees -= n;
  if (r.payee_kind === 'teacher') t.teachers += Number(r.payee);
  if (r.payee_kind === 'executor') t.executors += Number(r.payee);
  t.platform += Number(r.platform);
  // Marketplace: tannarx sotuvda ayriladi, savdo bekor bo'lsa qaytadi
  t.goods += Number(r.cost);
  t.profit += Number(r.platform) - Number(r.cost);
  t.surplus += Number(r.surplus);
}

type OpRow = {
  id: string;
  kind: LedgerKind;
  method: Method | 'system' | 'cash';
  op_ref: string | null;
  op_at: Date;
  day: string;
  no: string | null;
  title: string | null;
  pkind: SaleKind | null;
  payee: string | null;
  payee_kind: 'teacher' | 'executor' | null;
  amount: string;
  payee_share: string;
  platform_share: string;
  surplus: string;
  note: string;
  cat: ExpenseCat | null;
  item: string | null;
  cost: string;
  by_name: string | null;
};
export const opView = (r: OpRow): LedgerRow => ({
  id: Number(r.id),
  kind: r.kind,
  method: r.method,
  at: r.op_at.getTime(),
  day: r.day,
  no: r.no || '',
  title: r.title || '',
  ...(r.pkind ? { productKind: r.pkind } : {}),
  payee: r.payee || '',
  ...(r.payee_kind ? { payeeKind: r.payee_kind } : {}),
  amount: Number(r.amount),
  payeeShare: Number(r.payee_share),
  platformShare: Number(r.platform_share),
  surplus: Number(r.surplus),
  op: r.op_ref || '',
  note: r.note,
  ...(r.cat ? { cat: r.cat } : {}),
  ...(r.item ? { item: r.item } : {}),
  ...(Number(r.cost) ? { cost: Number(r.cost) } : {}),
  by: r.by_name || '',
});
const OPS = `select l.id, l.kind, l.method, l.op_ref, l.op_at, l.day::text as day, p.no, coalesce(p.title, m.title) title,
    coalesce(p.kind, l.item_kind) pkind, l.cat, l.item, l.cost, t.display_name payee, l.payee_kind, l.amount, l.payee_share, l.platform_share, l.surplus, l.note,
    b.display_name by_name
  from ledger l left join purchases p on p.id = l.purchase_id left join market_deals m on m.id = l.deal_id left join users t on t.id = l.payee_id
  left join decision_log d on d.id = l.decision_id left join users b on b.id = d.actor_id`;

const SUMS = `select l.day::text as day, l.kind, l.payee_kind, coalesce(p.kind, l.item_kind) pkind, l.cat, sum(l.amount) amount,
    sum(l.cost) cost,
    sum(l.payee_share) payee, sum(l.platform_share) platform, sum(l.surplus) surplus
  from ledger l left join purchases p on p.id = l.purchase_id`;
type ProductRow = {
  kind: SaleKind;
  item: string;
  title: string | null;
  sales: string;
  income: string;
  refunds: string;
  payee: string;
  platform: string;
  costs: string;
};
/** Bitta mahsulot — bitta qator: sotuv va unga bog'langan xarajat o'sha shart bilan yig'iladi, ikki marta sanalmaydi. */
const PRODUCTS = `select coalesce(p.kind, l.item_kind) kind, coalesce(p.item, l.item) item,
    (array_agg(coalesce(p.title, m.title) order by l.op_at desc) filter (where coalesce(p.title, m.title) is not null))[1] title,
    count(distinct coalesce(l.purchase_id, l.deal_id)) filter (where l.kind = 'income') sales,
    coalesce(sum(l.amount) filter (where l.kind = 'income'), 0) income,
    coalesce(-sum(l.amount) filter (where l.kind = 'refund'), 0) refunds,
    coalesce(sum(l.payee_share) filter (where l.kind <> 'expense'), 0) payee,
    coalesce(sum(l.platform_share) filter (where l.kind <> 'expense'), 0) platform,
    coalesce(-sum(l.amount) filter (where l.kind = 'expense' and l.cat is distinct from 'tax'), 0) + sum(l.cost) costs
  from ledger l left join purchases p on p.id = l.purchase_id left join market_deals m on m.id = l.deal_id`;
const productView = (r: ProductRow, names: Map<string, string>): ReportProduct => {
  const platform = Number(r.platform),
    costs = Number(r.costs);
  return {
    kind: r.kind,
    item: r.item,
    // xizmatda xarid nomi — mijoz yozgan mavzu, shuning uchun xizmat turining nomi olinadi
    title: names.get(r.kind + ':' + r.item) || (r.kind === 'service' ? '' : r.title) || r.item,
    sales: Number(r.sales),
    income: Number(r.income),
    refunds: Number(r.refunds),
    payee: Number(r.payee),
    platform,
    costs,
    profit: platform - costs,
  };
};

export async function financeReport(a: Actor, q: ReportQuery): Promise<FinanceReport> {
  await requireFinance(a);
  check(q.from <= q.to, 400, 'Davr boshi oxiridan keyin turibdi.');
  const { sql, values } = where(q);
  const today = tashDay(Date.now());
  const page = q.page || 0;
  const [sums, ops, count, now, sellers, sold, flagged, open, rows, services, catalog] =
    await Promise.all([
      query<Sum>(`${SUMS} where ${sql} group by 1, 2, 3, 4, 5 order by 1`, values),
      query<OpRow>(
        `${OPS} where ${sql} order by l.op_at desc, l.id desc limit ${PAGE} offset ${page * PAGE}`,
        values,
      ),
      query<{ n: string }>(
        `select count(*) n from ledger l left join purchases p on p.id = l.purchase_id where ${sql}`,
        values,
      ),
      // «Bugun» kartasi tanlangan davrga bog'liq emas, lekin mahsulot filtriga bo'ysunadi
      query<Sum>(
        `${SUMS} where ${where({ ...q, from: today, to: today }).sql} group by 1, 2, 3, 4, 5`,
        where({ ...q, from: today, to: today }).values,
      ),
      query<{ id: string; name: string; kind: 'teacher' | 'executor' }>(
        `select distinct p.payee_id id, u.display_name name, p.payee_kind kind
         from purchases p join users u on u.id = p.payee_id where p.received > 0 order by 2 limit 300`,
      ),
      query<{ id: string; title: string }>(
        `select distinct on (item) item id, title from purchases where kind = 'course' and received > 0
        order by item, created_at desc limit 300`,
      ),
      query<{ n: string }>(
        `select count(*) n from purchases where received > 0 and payee_id is not null and rule_id is null`,
      ),
      query<{ n: string; sum: string | null }>(
        `select count(*) n, sum(amount) sum from pay_claims where state in ('checking', 'question')`,
      ),
      query<ProductRow>(
        `${PRODUCTS} where ${sql} and coalesce(p.item, l.item) <> '' group by 1, 2 limit 1000`,
        values,
      ),
      serviceNames(),
      courseCatalog(true),
    ]);
  // sotilgan (hozir katalogda bo'lmasa ham) va hozirgi kurslar: hisobot filtri va xarajatni bog'lash uchun
  const courses = [
    ...catalog.map((c) => ({ id: String(c.id), title: String(c.title) })),
    ...sold.filter((x) => !catalog.some((c) => c.id === x.id)),
  ];
  const names = new Map([
    ...courses.map((c) => ['course:' + c.id, c.title] as const),
    ...services.map((s) => ['service:' + s.id, s.title] as const),
  ]);
  const total = zero(),
    day = zero();
  const days = new Map<string, ReturnType<typeof zero>>();
  for (const r of sums) {
    put(total, r);
    const d = days.get(r.day) || zero();
    put(d, r);
    days.set(r.day, d);
  }
  for (const r of now) put(day, r);
  return {
    from: q.from,
    to: q.to,
    total,
    today: { day: today, income: day.income, refunds: day.refunds },
    days: [...days].map(([d, t]) => ({ day: d, ...t })),
    products: rows
      .map((r) => productView(r, names))
      .sort((x, y) => y.profit - x.profit || y.income - x.income),
    ops: ops.map(opView),
    count: Number(count[0].n),
    page,
    pages: Math.max(1, Math.ceil(Number(count[0].n) / PAGE)),
    // hisobda yo'q, faqat eslatma: tekshirilmagan to'lov daromad emas
    waiting: { n: Number(open[0].n), sum: Number(open[0].sum || 0) },
    unknownShare: Number(flagged[0].n),
    pick: {
      payees: sellers,
      courses,
      services,
    },
  };
}

/* ---------- ✍️ provayder haqi va boshqa xarajatlar (faqat bankda ko'ringan haqiqiy raqam) ---------- */
export const feeInput = z
  .object({
    op: z.literal('fee'),
    kind: z.enum(['fee', 'fee_back']),
    no: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase()),
    method: z.enum(METHODS),
    ...incomeFields,
  })
  .strict();
export const expenseInput = z
  .object({
    op: z.literal('expense'),
    note: z.string().trim().min(3, 'Xarajat nimaga ekanini yozing.').max(200),
    cat: z.enum(EXPENSE_CATS),
    /** qaysi mahsulot uchun («course:<id>» yoki «service:<id>»); bo'sh — umumiy xarajat */
    product: z.union([z.literal(''), z.string().regex(/^(course|service):[A-Za-z0-9_-]{1,80}$/)]),
    ...incomeFields,
  })
  .strict();
export async function recordFee(a: Actor, v: z.infer<typeof feeInput>) {
  await requireFinance(a);
  const f = incomeFacts(v);
  await transaction(async (c) => {
    const [ref] = await rowsOf<{ id: string }>(c, 'select id from purchases where no = $1', [v.no]);
    if (!ref) throw new ApiError(404, 'Bunday buyurtma raqami yo‘q.');
    const p = await lockPurchase(c, ref.id);
    check(p.received > 0, 409, 'Bu buyurtma bo‘yicha tushum yo‘q.');
    if (v.kind === 'fee_back') {
      const [s] = await rowsOf<{ n: string }>(
        c,
        `select coalesce(-sum(amount), 0) n from ledger where purchase_id = $1 and kind in ('fee', 'fee_back')`,
        [p.id],
      );
      check(f.amount <= Number(s.n), 409, 'Qaytgan haq yozilgan haqdan oshib ketdi.');
    }
    const decision = await decide(c, {
      by: a.id,
      action: v.kind === 'fee' ? 'provider.fee' : 'provider.fee_back',
      target: 'p:' + p.id,
      data: { amount: f.amount },
    });
    await bookFee(c, p, v.kind, {
      method: v.method,
      op: f.op,
      at: f.at,
      amount: f.amount,
      decision,
    });
  });
}
export async function recordExpense(a: Actor, v: z.infer<typeof expenseInput>) {
  await requireFinance(a);
  const f = incomeFacts(v);
  check(f.amount <= toTiyin(SUM_MAX), 400, 'Summa juda katta.');
  const [itemKind, item] = v.product ? v.product.split(':') : [null, null];
  if (item) {
    const list = itemKind === 'course' ? await courseCatalog(true) : await serviceNames();
    check(
      list.some((x) => x.id === item),
      404,
      'Bunday mahsulot topilmadi.',
    );
  }
  await transaction(async (c) => {
    await requireFreshOp(c, 'expense', 'bank', opRef(v.opRef));
    const decision = await decide(c, {
      by: a.id,
      action: 'expense.recorded',
      reason: v.note,
      data: { amount: f.amount, cat: v.cat },
    });
    await c.query(
      `insert into ledger (kind, method, op_ref, op_at, amount, platform_share, decision_id, note, cat, item_kind, item)
       values ('expense', 'bank', $1, $2, $3, $3, $4, $5, $6, $7, $8)`,
      [f.op, f.at, -f.amount, decision, v.note, v.cat, itemKind, item],
    );
  });
}

const CAT_NAME: Record<ExpenseCat, string> = { ads: 'Reklama', tax: 'Soliq', other: 'Boshqa' };
/** CSV: tanlangan davr va filtrdagi hamma operatsiya (Excel ochadigan ko'rinishda). */
export async function reportCsv(a: Actor, q: ReportQuery): Promise<string> {
  await requireFinance(a);
  const { sql, values } = where(q);
  const rows = (
    await query<OpRow>(`${OPS} where ${sql} order by l.op_at, l.id limit 20000`, values)
  ).map(opView);
  const cell = (v: string | number) => {
    const t = String(v);
    // Excel formulasi bo'lib ochilmasin
    const safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(t) ? "'" + t : t;
    return /[";\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
  };
  const head = [
    'Kun',
    'Turi',
    'Usul',
    'Buyurtma',
    'Mahsulot',
    'Summa',
    'Sotuvchi',
    'Sotuvchi ulushi',
    'UniStay',
    'Ortiqcha',
    'Operatsiya',
    'Xarajat turi',
    'Tannarx',
  ];
  const line = (l: (string | number)[]) => l.map(cell).join(';');
  return (
    '\uFEFF' +
    [
      line(head),
      ...rows.map((r) =>
        line([
          r.day,
          r.kind,
          r.method,
          r.no,
          r.title || r.note,
          r.amount / 100,
          r.payee,
          r.payeeShare / 100,
          r.platformShare / 100,
          r.surplus / 100,
          r.op,
          r.cat ? CAT_NAME[r.cat] : '',
          r.cost ? r.cost / 100 : '',
        ]),
      ),
    ].join('\r\n')
  );
}
