import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { query } from '@/lib/server/unistay/db';
import { repository } from '@/lib/server/repository';
import { siteUpdate } from '@/lib/server/site-content';
import { extraCourses } from '@/lib/seed';
import { tashDay } from '@/lib/commerce/time';
import { GET as earnGet, POST as earnPost } from '@/app/api/earnings/route';
import {
  APP_URL,
  OWNER_URL,
  account,
  approveBody,
  call,
  claimBody,
  desk,
  finance,
  financeView,
  nowFields,
  pay,
  requisites,
  services,
  setCourse,
  start,
  stop,
  sure,
  type Person,
} from './commerce-app';

/* 📊 16.1-5: topshiriqdagi namunaviy oy (qabul sinovining 6-holati). Raqamlar faqat shu sinovda ishlatiladi:
   tushum 28 500 000, bugun 1 250 000, o'qituvchilar 12 000 000, ijrochilar 6 000 000, to'lov haqi 500 000,
   UniStay 10 000 000. Har bir so'm haqiqiy API orqali: buyurtma → xabar → tasdiq. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const run = APP_URL && OWNER_URL ? describe : describe.skip;
const OWN = extraCourses.find((c) => c.paid)!.id,
  TAUGHT = 'sinov-ustoz-kursi';
const DAY = 86400_000;
/** million so'm, tiyinda */
const M = (n: number) => Math.round(n * 1_000_000_00);

run('16.1-5: namunaviy oy hisoboti (PostgreSQL)', () => {
  let admin: Person, teacher: Person, exec: Person;
  let n = 0;
  const from = tashDay(Date.now() - 25 * DAY),
    to = tashDay(Date.now());
  const report = async (more = '') =>
    (await financeView(admin, `view=report&from=${from}&to=${to}${more}`)).json;
  const share = async (kind: string, percent: number) => {
    const r = await finance(admin, {
      op: 'share',
      scope: 'platform',
      kind,
      ref: '',
      percent,
      by: 'shared',
      from: '',
      reason: 'sinov kelishuvi',
      ...sure(admin),
    });
    expect(r.status, r.text).toBe(200);
  };
  /** `ago` kun oldin bankka tushgan to'lov */
  const sale = async (p: Person, kind: string, product: string, ago: number) => {
    const s = await pay(p, { op: 'open', kind, product });
    expect(s.status, s.text).toBe(200);
    const { id, no, rest } = s.json.purchase;
    const when = nowFields(Date.now() - ago * DAY - 60_000);
    const sent = await pay(p, claimBody(id, rest / 100, p.name, when));
    expect(sent.status, sent.text).toBe(200);
    const c = (await desk(admin)).claims.find((x: any) => x.purchase === id);
    const ok = await finance(admin, approveBody(c, rest / 100, 'OY-' + ++n, when));
    expect(ok.status, ok.text).toBe(200);
    return { id, no };
  };
  const order = async (p: Person) => {
    const o = await services(p, 'me', {
      op: 'order',
      kind: 'taqdimot',
      title: 'Sinov ishi',
      text: 'O‘n slayd, mavzu: savdo tarixi',
    });
    expect(o.status, o.text).toBe(200);
    const uk = p.id,
      id = o.json.id as string;
    await services(admin, 'admin', { op: 'stage', uk, id, to: 'accepted', was: 'new' });
    await services(admin, 'admin', { op: 'assign', uk, id, to: exec.id, was: '' });
    return uk + '/' + id;
  };
  const same = (r: any) => {
    const t = r.total;
    // karta = kunlar (grafik) = operatsiyalar ro'yxati = taqsimot jadvali
    for (const k of Object.keys(t))
      expect(
        r.days.reduce((s: number, d: any) => s + d[k], 0),
        k,
      ).toBe(t[k]);
    const by = (kinds: string[]) =>
      r.ops
        .filter((o: any) => kinds.includes(o.kind))
        .reduce((s: number, o: any) => s + o.amount, 0);
    expect(by(['income'])).toBe(t.income);
    expect(Math.abs(by(['refund']))).toBe(t.refunds);
    expect(Math.abs(by(['fee', 'fee_back']))).toBe(t.fees);
    expect(t.teachers + t.executors + t.fees + t.platform + t.surplus).toBe(t.income - t.refunds);
  };

  beforeAll(async () => {
    await start(
      '+finance,+services,+earnings,+order-care,+admin,+admin-tasks,+staff-duties,+courses',
    );
    admin = await account('Admin Sinov', 'admin');
    teacher = await account('Ustoz Sinov', 'teacher');
    exec = await account('Ijrochi Sinov', 'executor');
    expect((await requisites(admin)).status).toBe(200);
    await (
      await repository()
    ).transaction(async (tx) =>
      tx.set('courses', TAUGHT, {
        id: TAUGHT,
        title: 'Ustoz kursi',
        description: '',
        published: true,
        ownerId: teacher.id,
      }),
    );
    await share('course', 80);
    await share('service', 80);
    await siteUpdate({
      'serviceInfo/shown': true,
      'serviceInfo/open': true,
      'serviceInfo/trial': false,
      'serviceCatalog/taqdimot': { price: { mode: 'fixed', amount: 2_500_000 }, at: 1 },
    });
  });
  afterAll(stop);
  beforeEach(async () => {
    (await import('@/lib/server/unistay/sessions')).resetLoginLimits();
  });

  it('28 500 000 tushum → 12 / 6 / 0,5 / 10 million; bugungi pul oy ichida', async () => {
    await setCourse(TAUGHT, '5 000 000 so‘m');
    const taught: { id: string; no: string }[] = [];
    for (const ago of [20, 12, 12])
      taught.push(await sale(await account('Xaridor ' + ++n), 'course', TAUGHT, ago));
    for (const ago of [15, 9, 3]) {
      const p = await account('Mijoz ' + ++n);
      await sale(p, 'service', await order(p), ago);
    }
    await setCourse(OWN, '4 750 000 so‘m');
    const big = await sale(await account('Xaridor ' + ++n), 'course', OWN, 6);
    await setCourse(OWN, '1 250 000 so‘m');
    const p = await account('Bugungi Xaridor');
    // bugun Toshkent bo'yicha hozirgina boshlangan bo'lsa ham kun to'g'ri qolsin
    const s = (await pay(p, { op: 'open', kind: 'course', product: OWN })).json.purchase;
    const now = { date: to, time: nowFields(Date.now()).time };
    await pay(p, claimBody(s.id, 1_250_000, p.name, now));
    const c = (await desk(admin)).claims.find((x: any) => x.purchase === s.id);
    expect((await finance(admin, approveBody(c, 1_250_000, 'OY-BUGUN', now))).status).toBe(200);
    for (const [no, amount, ago] of [
      [taught[0].no, 300_000, 19],
      [big.no, 200_000, 5],
    ] as const) {
      const r = await finance(admin, {
        op: 'fee',
        kind: 'fee',
        no,
        method: 'bank',
        amount,
        opRef: 'HAQ-' + ago,
        ...nowFields(Date.now() - ago * DAY),
        checked: true,
      });
      expect(r.status, r.text).toBe(200);
    }
    // hisobga kirmaydigan narsalar: kutilayotgan, rad etilgan to'lov
    const wait = await account('Kutayotgan Sinov');
    const w = (await pay(wait, { op: 'open', kind: 'course', product: OWN })).json.purchase;
    await pay(wait, claimBody(w.id, 1_250_000));

    const r = await report();
    expect(r.total).toEqual({
      income: M(28.5),
      courses: M(21),
      services: M(7.5),
      market: 0,
      goods: 0,
      ads: 0,
      tax: 0,
      other: 0,
      profit: M(10),
      refunds: 0,
      fees: M(0.5),
      teachers: M(12),
      executors: M(6),
      platform: M(10),
      surplus: 0,
      expenses: 0,
    });
    expect(r.today).toEqual({ day: to, income: M(1.25), refunds: 0 });
    expect(r.waiting).toEqual({ n: 1, sum: M(1.25) });
    same(r);
    // bir kunda ikki sotuv — grafikda bitta kun
    expect(r.days.find((d: any) => d.day === tashDay(Date.now() - 12 * DAY - 60_000)).income).toBe(
      M(10),
    );
  });

  it('filtrlar: kurs, xizmat, o‘qituvchi, ijrochi va usul bir xil hisobni bo‘ladi', async () => {
    for (const [q, income, side] of [
      ['&kind=course&item=' + TAUGHT, 15, { teachers: M(12), platform: M(2.7) }],
      ['&kind=course&item=' + OWN, 6, { teachers: 0, platform: M(5.8) }],
      ['&kind=service', 7.5, { executors: M(6), platform: M(1.5) }],
      ['&kind=service&item=taqdimot', 7.5, { executors: M(6) }],
      ['&payee=' + teacher.id, 15, { teachers: M(12), executors: 0 }],
      ['&payee=' + exec.id, 7.5, { executors: M(6), teachers: 0 }],
      ['&method=bank', 28.5, { platform: M(10) }],
      ['&method=click', 0, { platform: 0 }],
    ] as const) {
      const r = await report(q);
      expect(r.total, q).toMatchObject({ income: M(income), ...side });
      same(r);
    }
  });

  it('qaytarish, ustozga to‘lab berish va soliq: har biri o‘z qatorida, ikki marta ayrilmaydi', async () => {
    const [sold] = await query<{ id: string }>(
      `select id from purchases where item = $1 order by id limit 1`,
      [TAUGHT],
    );
    // qisman qaytarish: 1 000 000 → ustozdan 800 000, UniStay'dan 200 000
    expect(
      (
        await finance(admin, {
          op: 'refund',
          purchase: sold.id,
          amount: 1_000_000,
          reason: 'sinov',
          keep: true,
        })
      ).status,
    ).toBe(200);
    // tasdiqlangan, lekin hali yuborilmagan qaytarish hisobotga kirmaydi
    expect((await report()).total.refunds).toBe(0);
    const [f] = await query<{ id: string }>(`select id from refunds`);
    const done = await finance(admin, {
      op: 'refundDone',
      id: f.id,
      method: 'bank',
      amount: 1_000_000,
      opRef: 'QAYT-1',
      ...nowFields(Date.now()),
      date: to,
      checked: true,
    });
    expect(done.status, done.text).toBe(200);
    // soliq — alohida xarajat, platforma ulushidan yashirincha ayrilmaydi
    expect(
      (
        await finance(admin, {
          op: 'expense',
          note: 'Soliq (sinov)',
          cat: 'tax',
          product: '',
          amount: 700_000,
          opRef: 'SOLIQ-1',
          ...nowFields(Date.now()),
          date: to,
          checked: true,
        })
      ).status,
    ).toBe(200);
    // ustozga to'lab berilgan pul: ulush allaqachon ajratilgan — hisobot o'zgarmaydi
    const before = (await report()).total;
    const d = await desk(admin);
    const set = await finance(admin, {
      op: 'settings',
      v: d.v,
      data: { ...d.data, holdDays: 1, payoutMin: 10_000 },
      ...sure(admin),
    });
    expect(set.status, set.text).toBe(200);
    const acc = await call(earnPost, teacher, '/api/earnings', {
      op: 'account',
      holder: 'SINOV USTOZ',
      bank: 'Sinov bank',
      account: '2020 8000 1234 5678 9012',
      ...sure(teacher),
    });
    expect(acc.status, acc.text).toBe(200);
    // kutish muddati tasdiqlangan paytdan sanaladi — sotuvlar «eskirgan» bo'lsin
    await query(`update purchases set paid_at = paid_at - interval '5 days' where item = $1`, [
      TAUGHT,
    ]);
    const ask = await call(earnPost, teacher, '/api/earnings', { op: 'ask', sum: 3_000_000 });
    expect(ask.status, ask.text).toBe(200);
    const [w] = (await call(earnGet, admin, '/api/earnings?view=desk')).json.payouts;
    const paid = await call(earnPost, admin, '/api/earnings', {
      op: 'paid',
      id: w.id,
      v: w.v,
      amount: 3_000_000,
      opRef: 'CHIQIM-1',
      ...nowFields(Date.now()),
      checked: true,
    });
    expect(paid.status, paid.text).toBe(200);
    expect((await report()).total).toEqual(before);
    const r = await report();
    expect(r.total).toEqual({
      income: M(28.5),
      courses: M(21),
      services: M(7.5),
      market: 0,
      goods: 0,
      ads: 0,
      tax: M(0.7),
      other: 0,
      // soliq «soliqdan oldingi foyda»ga kirmaydi
      profit: M(9.8),
      refunds: M(1),
      fees: M(0.5),
      teachers: M(11.2),
      executors: M(6),
      platform: M(9.8),
      surplus: 0,
      expenses: M(0.7),
    });
    expect(r.today).toMatchObject({ income: M(1.25), refunds: M(1) });
    same(r);
  });

  it('mahsulot foydasi: reklama faqat o‘z kursidan, umumiy xarajat esa faqat jamidan ayriladi', async () => {
    const spend = (cat: string, product: string, amount: number, opRef: string) =>
      finance(admin, {
        op: 'expense',
        note: 'Sinov xarajati',
        cat,
        product,
        amount,
        opRef,
        ...nowFields(Date.now()),
        date: to,
        checked: true,
      });
    expect((await spend('ads', 'course:' + OWN, 800_000, 'REK-1')).status).toBe(200);
    expect((await spend('other', '', 1_000_000, 'SERVER-1')).status).toBe(200);
    // xuddi shu operatsiya ikkinchi marta yozilmaydi; yo'q mahsulot va turi yo'q xarajat o'tmaydi
    expect((await spend('ads', 'course:' + OWN, 800_000, 'REK-1')).status).toBe(409);
    expect((await spend('ads', 'course:yoq-kurs', 1_000, 'REK-2')).status).toBe(404);
    expect((await spend('', '', 1_000, 'REK-3')).status).toBe(400);
    const r = await report();
    expect(r.total).toMatchObject({
      platform: M(9.8),
      ads: M(0.8),
      other: M(1),
      tax: M(0.7),
      expenses: M(2.5),
      profit: M(8),
    });
    same(r);
    const by = Object.fromEntries(r.products.map((p: any) => [p.kind + ':' + p.item, p]));
    expect(by['course:' + OWN]).toMatchObject({
      sales: 2,
      income: M(6),
      payee: 0,
      platform: M(5.8),
      costs: M(0.8),
      profit: M(5),
    });
    expect(by['course:' + TAUGHT]).toMatchObject({
      title: 'Ustoz kursi',
      sales: 3,
      income: M(15),
      refunds: M(1),
      payee: M(11.2),
      platform: M(2.5),
      profit: M(2.5),
    });
    // xizmat nomi — katalogdagi nom, mijoz yozgan mavzu emas
    expect(by['service:taqdimot']).toMatchObject({ sales: 3, income: M(7.5), profit: M(1.5) });
    expect(by['service:taqdimot'].title).not.toContain('Sinov ishi');
    // foydasi kattasi birinchi; mahsulotlar yig'indisi jamiga teng (umumiy xarajat va soliqdan tashqari)
    expect(r.products.map((p: any) => p.profit)).toEqual([M(5), M(2.5), M(1.5)]);
    const sum = (k: string) => r.products.reduce((n: number, p: any) => n + p[k], 0);
    expect(sum('income')).toBe(r.total.income);
    expect(sum('platform')).toBe(r.total.platform);
    expect(sum('profit') - r.total.other).toBe(r.total.profit);
    // mahsulot filtrida o'z reklamasi ko'rinadi, umumiysi — yo'q
    expect((await report('&kind=course&item=' + OWN)).total).toMatchObject({
      ads: M(0.8),
      other: 0,
      tax: 0,
      profit: M(5),
    });
    const csv = (await financeView(admin, `view=csv&from=${from}&to=${to}`)).text;
    expect(csv).toContain('Xarajat turi');
    expect(csv).toContain('Reklama');
  });

  it('bitta xizmatning ulushi: o‘sha xizmatda ustun, boshqasida umumiy qoida; berilgan buyurtma o‘zgarmaydi', async () => {
    const rule = (scope: string, kind: string, ref: string, percent: number) =>
      finance(admin, {
        op: 'share',
        scope,
        kind,
        ref,
        percent,
        by: 'shared',
        from: '',
        reason: 'sinov kelishuvi',
        ...sure(admin),
      });
    const old = await account('Eski Mijoz');
    const oldId = await order(old);
    await pay(old, { op: 'open', kind: 'service', product: oldId });
    expect((await rule('service', 'course', 'taqdimot', 50)).status).toBe(400);
    expect((await rule('service', 'service', 'yoq-xizmat', 50)).status).toBe(404);
    expect((await rule('person', 'service', exec.id, 70)).status).toBe(200);
    expect((await rule('service', 'service', 'taqdimot', 60)).status).toBe(200);
    const list = (await financeView(admin, 'view=shares')).json;
    expect(list.rules.find((x: any) => x.scope === 'service').refTitle).toBeTruthy();
    expect(list.services.some((x: any) => x.id === 'taqdimot')).toBe(true);
    const { findRule } = await import('@/lib/server/commerce/shares');
    const bps = async (item: string) =>
      (await findRule({ kind: 'service', item, person: exec.id }))!.bps;
    expect(await bps('taqdimot')).toBe(6000);
    expect(await bps('dizayn')).toBe(7000);
    const fresh = await account('Yangi Mijoz');
    const newId = await order(fresh);
    await pay(fresh, { op: 'open', kind: 'service', product: newId });
    const rows = await query<{ product: string; payee_bps: number }>(
      `select product, payee_bps from purchases where product = any($1)`,
      [[oldId, newId]],
    );
    expect(Object.fromEntries(rows.map((x) => [x.product, x.payee_bps]))).toEqual({
      [oldId]: 8000,
      [newId]: 6000,
    });
  });
});
