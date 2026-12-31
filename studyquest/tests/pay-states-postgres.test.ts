import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { query } from '@/lib/server/unistay/db';
import { extraCourses } from '@/lib/seed';
import { GET as usageGet } from '@/app/api/admin/usage/route';
import { GET as tasksGet } from '@/app/api/admin/tasks/route';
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
  setCourse,
  start,
  stop,
  sure,
  today,
  type Person,
} from './commerce-app';

/* 🧾 [84] Majburiy hisob sinovi: 100 000 so'mlik bitta xarid — 40 000 + 60 000 tushum, 20 000 + 80 000 qaytarish.
   Haqiqiy PostgreSQL va haqiqiy API; har qadamda buyurtma, xarid bosqichlari, moliya hisoboti va hisob daftari teng. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const run = APP_URL && OWNER_URL ? describe : describe.skip;
const COURSE = extraCourses.find((c) => c.paid)!.id;
const T = 100;

run('to‘lov holatlari hisobotda (PostgreSQL)', () => {
  let admin: Person, plain: Person, buyer: Person, id: string;
  const shop = async (who = admin) =>
    (await call(usageGet, who, '/api/admin/usage?days=30')).json.shop;
  const mine = async () =>
    (await call((await import('@/app/api/pay/route')).GET, buyer, '/api/pay?my=1')).json
      .purchases[0];
  const claim = async (amount: number) => {
    const r = await pay(buyer, claimBody(id, amount));
    expect(r.status, r.text).toBe(200);
    return (await desk(admin)).claims.find((c: { purchase: string }) => c.purchase === id);
  };
  const refund = async (amount: number, op: string) => {
    const r = await finance(admin, {
      op: 'refund',
      purchase: id,
      amount,
      reason: 'sinov qaytarishi',
      keep: false,
    });
    expect(r.status, r.text).toBe(200);
    const row = (await desk(admin)).refunds.find(
      (x: { amount: number }) => x.amount === amount * T,
    );
    return {
      op: 'refundDone',
      id: row.id,
      method: 'bank',
      amount,
      opRef: op,
      ...nowFields(),
      checked: true,
    };
  };
  /** [57] «To'liq to'langan, kurs ochilmagan» navbatidagi shu xarid */
  const stuck = async () => {
    const { json } = await call(tasksGet, admin, '/api/admin/tasks');
    expect(json.failed).not.toContain('payments');
    return json.tasks.filter((t: { stuck?: boolean }) => t.stuck);
  };
  const access = (on: boolean) => query('update purchases set access = $2 where id = $1', [id, on]);
  /** Uch manba bir xil aytsin: xarid bosqichlari, moliya hisoboti va o'zgarmas hisob daftari. */
  async function same(state: string, gross: number, returned: number) {
    const s = await shop();
    expect(s.deals.started).toBe(1);
    expect(s.states).toMatchObject({ [state]: 1 });
    expect(Object.values(s.states as Record<string, number>).reduce((x, y) => x + y)).toBe(1);
    expect(s.money).toEqual({
      gross: gross * T,
      returned: returned * T,
      net: (gross - returned) * T,
      surplus: 0,
    });
    const r = (await financeView(admin, `view=report&from=${today()}&to=${today()}`)).json;
    expect(r.total.income).toBe(gross * T);
    expect(r.total.refunds).toBe(returned * T);
    const [l] = await query<{ gross: string; back: string }>(
      `select coalesce(sum(amount) filter (where kind = 'income'), 0) gross,
              coalesce(-sum(amount) filter (where kind = 'refund'), 0) back from ledger where purchase_id = $1`,
      [id],
    );
    expect([Number(l.gross), Number(l.back)]).toEqual([gross * T, returned * T]);
    return s;
  }
  beforeAll(async () => {
    await start('+finance,+services,+admin,+admin-tasks,+usage-stats,+courses,+staff-duties');
    admin = await account('Admin Sinov', 'admin');
    plain = await account('Vakolatsiz Admin', 'admin');
    buyer = await account('Xaridor Sinov');
    expect((await requisites(admin)).status).toBe(200);
    await setCourse(COURSE, '100 000 so‘m');
    const share = await finance(admin, {
      op: 'share',
      scope: 'platform',
      kind: 'course',
      ref: '',
      percent: 0,
      by: 'shared',
      from: '',
      reason: 'sinov kelishuvi',
      ...sure(admin),
    });
    expect(share.status, share.text).toBe(200);
    const o = await pay(buyer, { op: 'open', kind: 'course', product: COURSE });
    expect(o.status, o.text).toBe(200);
    id = o.json.purchase.id;
  });
  afterAll(stop);

  it('«To‘lov qildim» xabari pul emas: xarid to‘lanmagan, tushum nol', async () => {
    const c = await claim(40_000);
    const s = await same('unpaid', 0, 0);
    expect(s.deals).toEqual({ started: 1, claimed: 1, confirmed: 0, full: 0, result: 0 });
    expect(await mine()).toMatchObject({ received: 0, rest: 100_000 * T, state: 'open' });
    // vakolati yo'q administrator sonlarni ko'radi, summalarni emas
    const other = await shop(plain);
    expect(other.states.unpaid).toBe(1);
    expect(other.money).toBeNull();
    expect((await finance(admin, approveBody(c, 40_000, 'BANK-40'))).status).toBe(200);
  });
  it('40 000 tushdi — qisman to‘langan, qoldiq 60 000, kurs yopiq', async () => {
    const s = await same('partial', 40_000, 0);
    expect(s.deals).toMatchObject({ confirmed: 1, full: 0 });
    expect(await mine()).toMatchObject({ rest: 60_000 * T, state: 'open', access: false });
    // qisman to'langan xarid «kurs ochilmagan» filtriga kirmaydi
    expect(await stuck()).toEqual([]);
  });
  it('takror yuborilgan operatsiya jamini o‘zgartirmaydi', async () => {
    const c = await claim(60_000);
    const again = await finance(admin, approveBody(c, 60_000, 'BANK-40'));
    expect(again.status).toBe(409);
    await same('partial', 40_000, 0);
    const ok = approveBody(c, 60_000, 'BANK-60');
    // ikki marta bosildi: bittasi yoziladi
    const two = await Promise.all([finance(admin, ok), finance(admin, ok)]);
    expect(two.map((r) => r.status).filter((x) => x === 200).length).toBeGreaterThanOrEqual(1);
    await same('paid', 100_000, 0);
  });
  it('60 000 tasdiqlangach — bitta to‘liq to‘langan xarid, kurs ochiq', async () => {
    const s = await same('paid', 100_000, 0);
    expect(s.deals).toMatchObject({ started: 1, confirmed: 1, full: 1 });
    expect(await mine()).toMatchObject({ rest: 0, state: 'paid', access: true });
    expect(await stuck()).toEqual([]);
    // kirish huquqi yo'qolib qolsa — navbatda aynan shu xarid, qancha kutgani bilan
    await access(false);
    const [t] = await stuck();
    expect(t).toMatchObject({ section: 'payments', key: 'z:' + id });
    expect(t.wait).toBeGreaterThan(0);
    await access(true);
    expect(await stuck()).toEqual([]);
  });
  it('20 000 qaytarildi — qisman qaytarilgan, sof 80 000; takror bosish yozilmaydi', async () => {
    const done = await refund(20_000, 'QAYT-20');
    // tasdiqlangan, lekin hali o'tkazilmagan qaytarish hisobga kirmaydi
    await same('paid', 100_000, 0);
    expect((await finance(admin, done)).status).toBe(200);
    expect((await finance(admin, done)).status).toBe(409);
    const s = await same('partly_refunded', 100_000, 20_000);
    expect(s.money.net).toBe(80_000 * T);
    expect(s.deals).toMatchObject({ full: 1 });
    expect(await mine()).toMatchObject({ rest: 0, returned: 20_000 * T, access: true });
  });
  it('qolgan 80 000 ham qaytarildi — to‘liq qaytarilgan, sof 0; oldingi tasdiqlar joyida', async () => {
    expect((await finance(admin, await refund(80_000, 'QAYT-80'))).status).toBe(200);
    const s = await same('refunded', 100_000, 100_000);
    expect(s.money.net).toBe(0);
    // xarid tasdiqlangan va to'liq to'langani tarixda qoladi
    expect(s.deals).toMatchObject({ started: 1, confirmed: 1, full: 1 });
    const kinds = await query<{ kind: string; amount: string }>(
      'select kind, amount from ledger where purchase_id = $1 order by id',
      [id],
    );
    expect(kinds.map((k) => [k.kind, Number(k.amount) / T])).toEqual([
      ['income', 40_000],
      ['income', 60_000],
      ['refund', -20_000],
      ['refund', -80_000],
    ]);
    const claims = await query<{ state: string }>(
      'select state from pay_claims where purchase_id = $1',
      [id],
    );
    expect(claims.map((c) => c.state)).toEqual(['approved', 'approved']);
    // to'liq qaytarilgan (kursi yopilgan) xarid navbatga tushmaydi
    expect(await mine()).toMatchObject({ access: false });
    expect(await stuck()).toEqual([]);
  });
});
