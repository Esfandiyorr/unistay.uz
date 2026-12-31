import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { query } from '@/lib/server/unistay/db';
import { SESSION_COOKIE, sessionActor } from '@/lib/server/unistay/sessions';
import { SEEN, type DealView } from '@/lib/market';
import { draft as cmsDraft, publishAll, text as cmsText } from './cms-scenarios';
import { GET as marketGet, POST as marketPost } from '@/app/api/market/route';
import { POST as picPost } from '@/app/api/market/pic/route';
import {
  account,
  APP_URL,
  BASE,
  call,
  finance,
  financeView,
  nowFields,
  OWNER_URL,
  picture,
  start,
  stop,
  today,
  type Person,
} from './commerce-app';

/* 🤝 [16] Marketplace savdosi: kelishildi → topshirildi → bekor qilindi. Haqiqiy PostgreSQL va API. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const run = APP_URL && OWNER_URL ? describe : describe.skip;
const T = 100;
run('Marketplace savdosi va moliya (PostgreSQL)', () => {
  let chief: Person, plain: Person, buyer: Person, other: Person;
  const get = (p: Person | null, q: string) => call(marketGet, p, '/api/market' + q);
  const act = (p: Person | null, body: unknown) => call(marketPost, p, '/api/market', body);
  const good = async (p: Person, body: unknown) => {
    const r = await act(p, body);
    expect(r.status, r.text).toBe(200);
    return r.json;
  };
  /** Administrator mahsuloti: qoralama → tekshiruv → sayt */
  async function product(title: string) {
    const bytes = await picture(400, 300);
    const up = await picPost(
      new NextRequest(BASE + '/api/market/pic', {
        method: 'POST',
        headers: {
          cookie: SESSION_COOKIE + '=' + chief.token,
          'content-length': String(bytes.length),
        },
        body: new Uint8Array(bytes),
      }),
    );
    const { pics } = await up.json();
    const data = {
      form: 'thing',
      cat: 'craft',
      title,
      about: 'Paxta matoga ipak ip bilan tikilgan sinov mahsuloti.',
      pics,
      cond: 'new',
      price: 250_000,
      area: 'surxondaryo',
      ship: ['meet'],
      origin: 'owned',
      rights: 'thing',
      format: '',
    };
    const c = await good(chief, { op: 'write', id: null, v: 0, data });
    const id = c.item.id as string;
    const s = await good(chief, { op: 'submit', id, v: c.v, agree: true });
    await good(chief, { op: 'approve', id, v: s.v, seen: [...SEEN], self: true });
    return id;
  }
  const version = async (id: string) => (await get(chief, '?view=case&id=' + id)).json.v as number;
  const deals = async (id: string): Promise<DealView[]> =>
    (await get(chief, '?view=deals&id=' + id)).json.list;
  const report = async () =>
    (await financeView(chief, `view=report&from=${today()}&to=${today()}`)).json;
  const cash = () => ({ method: 'cash', opRef: '', ...nowFields(), checked: true });
  const open = async (item: string, over = {}) => ({
    op: 'dealOpen',
    item,
    v: await version(item),
    chat: null,
    price: 200_000,
    cost: 120_000,
    note: '',
    ...over,
  });

  beforeAll(async () => {
    await start('+marketplace,+finance,+staff-duties,+admin-tasks,+cms');
    chief = await account('Bosh Admin', 'admin');
    plain = await account('Vakolatsiz Admin', 'admin');
    buyer = await account('Xaridor Sinov');
    other = await account('Boshqa Odam');
    const { hash } = (await get(chief, '?view=rules')).json;
    await good(chief, { op: 'rules', hash });
  });
  afterAll(stop);

  it('savdoni faqat moliyaviy vakolatli administrator ko‘radi va ochadi', async () => {
    const item = await product('Ruxsat sinovi');
    const body = await open(item);
    for (const p of [buyer, plain]) {
      expect((await get(p, '?view=deals&id=' + item)).status).toBe(403);
      expect((await act(p, body)).status).toBe(403);
    }
    expect((await get(null, '?view=deals')).status).toBe(401);
    expect(await deals(item)).toEqual([]);
  });

  it('kelishildi → topshirildi: bitta tushum, tannarx xaridorga chiqmaydi, takror bosish yozilmaydi', async () => {
    const item = await product('So‘zana');
    await good(buyer, { op: 'say', item, text: 'Olaman' });
    const [{ chat }] = (await get(chief, '?view=deals&id=' + item)).json.buyers;
    const before = await report();
    const body = await open(item, { chat, cost: null });
    // ikki marta bosildi — bitta savdo
    const two = await Promise.all([act(chief, body), act(chief, body)]);
    expect(two.map((r) => r.status).sort()).toEqual([200, 409]);
    let [d] = await deals(item);
    expect(d).toMatchObject({ state: 'agreed', price: 200_000 * T, cost: null, money: [] });
    // kelishuv tushum emas
    expect((await report()).total.income).toBe(before.total.income);
    // e'londagi «Sotildi» tugmasi savdoni chetlab o'tmaydi
    expect((await act(chief, { op: 'sold', id: item, v: await version(item) })).status).toBe(409);
    // tannarxsiz yakunlanmaydi
    const hand = { op: 'dealHand', id: d.id, v: d.v, amount: 200_000, ...cash() };
    expect((await act(chief, hand)).status).toBe(400);
    await good(chief, {
      op: 'dealEdit',
      id: d.id,
      v: d.v,
      price: 210_000,
      cost: 120_000,
      note: 'narx kelishildi',
    });
    [d] = await deals(item);
    expect((await act(chief, hand)).status).toBe(409); // eski nusxa
    // tushgan pul narxga teng bo'lmasa yozilmaydi
    expect((await act(chief, { ...hand, v: d.v })).status).toBe(400);
    const right = { ...hand, v: d.v, amount: 210_000 };
    const clicks = await Promise.all([act(chief, right), act(chief, right), act(chief, right)]);
    expect(clicks.filter((r) => r.status === 200)).toHaveLength(1);
    [d] = await deals(item);
    expect(d.state).toBe('handed');
    expect(d.money).toHaveLength(1);
    const now = await report();
    expect(now.total.income - before.total.income).toBe(210_000 * T);
    expect(now.total.market - before.total.market).toBe(210_000 * T);
    expect(now.total.goods - before.total.goods).toBe(120_000 * T);
    expect(now.total.profit - before.total.profit).toBe(90_000 * T);
    expect(now.products.find((p: { item: string }) => p.item === item)).toMatchObject({
      kind: 'market',
      title: 'So‘zana',
      sales: 1,
      income: 210_000 * T,
      costs: 120_000 * T,
      profit: 90_000 * T,
    });
    // xaridor: holat va narx bor, tannarx yo'q
    const page = await get(buyer, '?view=chat&id=' + chat);
    expect(page.json.deal).toEqual({ state: 'handed', price: 210_000 * T });
    const list = await get(buyer, '?view=chats');
    const card = await get(buyer, '?id=' + item);
    for (const r of [page, list, card]) {
      expect(r.text).not.toContain('cost');
      expect(r.text).not.toContain('12000000');
      expect(r.text).not.toContain('120000');
    }
    expect((await get(other, '?view=chat&id=' + chat)).status).toBe(404);
    expect(card.json.place).toBe('sold');
  });

  it('topshirilgan savdo bekor qilinsa: asl tushum qoladi, sof natija nol, qaytarish bir marta', async () => {
    const item = await product('Sopol idish');
    const before = await report();
    await good(chief, await open(item));
    let [d] = await deals(item);
    await good(chief, {
      op: 'dealHand',
      id: d.id,
      v: d.v,
      amount: 200_000,
      ...cash(),
      method: 'bank',
      opRef: 'SAVDO-1',
    });
    [d] = await deals(item);
    const off = { op: 'dealCancel', id: d.id, v: d.v, reason: 'xaridor voz kechdi' };
    // topshirilgan savdo qaytarilgan pulsiz bekor bo'lmaydi
    expect((await act(chief, { ...off, back: null })).status).toBe(400);
    const back = { ...cash(), method: 'bank', opRef: 'SAVDO-Q1' };
    const two = await Promise.all([act(chief, { ...off, back }), act(chief, { ...off, back })]);
    expect(two.map((r) => r.status).sort()).toEqual([200, 409]);
    const rows = await query<{ kind: string; amount: string; cost: string }>(
      'select kind, amount, cost from ledger where deal_id = $1 order by id',
      [d.id],
    );
    expect(rows.map((r) => [r.kind, Number(r.amount) / T, Number(r.cost) / T])).toEqual([
      ['income', 200_000, 120_000],
      ['refund', -200_000, -120_000],
    ]);
    const now = await report();
    expect(now.total.income - before.total.income).toBe(200_000 * T);
    expect(now.total.refunds - before.total.refunds).toBe(200_000 * T);
    expect(now.total.profit).toBe(before.total.profit);
    [d] = await deals(item);
    expect(d.log.map((l) => l.state)).toEqual(['agreed', 'handed', 'cancelled']);
    // mahsulot arxivga qaytdi, sotilgan emas
    expect((await get(chief, '?view=case&id=' + item)).json.row.place).toBe('archive');
  });

  it('kelishilgan savdo bekor bo‘lsa pul yozilmaydi va qayta ochish mumkin; bitta bank raqami ikki savdoga tushmaydi', async () => {
    const item = await product('Yog‘och qoshiq');
    const before = await report();
    await good(chief, await open(item));
    let [d] = await deals(item);
    await good(chief, {
      op: 'dealCancel',
      id: d.id,
      v: d.v,
      reason: 'kelishmadik',
      back: null,
    });
    expect((await report()).total.income).toBe(before.total.income);
    await good(chief, await open(item));
    [d] = await deals(item);
    const used = await act(chief, {
      op: 'dealHand',
      id: d.id,
      v: d.v,
      amount: 200_000,
      ...cash(),
      method: 'bank',
      opRef: 'savdo-1',
    });
    expect(used.status).toBe(409);
    expect((await deals(item))[0].state).toBe('agreed');
    expect((await report()).total.income).toBe(before.total.income);
  });

  it('[15] tovar shartlari: qoralama ko‘rinmaydi, [joy] to‘ldirilmasa tasdiqlanmaydi, xaridor faqat tasdiqlangan nusxani ko‘radi', async () => {
    const desk = async () => (await get(chief, '?view=rules')).json;
    expect((await get(buyer, '?view=terms')).json).toEqual({ terms: null });
    expect((await get(null, '?view=terms')).status).toBe(401);
    let { terms } = await desk();
    expect(terms).toMatchObject({ ok: false, blanks: true });
    expect((await act(chief, { op: 'terms', hash: terms.hash })).status).toBe(400);
    const a = await sessionActor(
      new NextRequest(BASE, { headers: { cookie: SESSION_COOKIE + '=' + chief.token } }),
    );
    const fill = async (n: number) => {
      const at = Date.now();
      for (const k of ['ship-cost', 'defect-later', 'claim-time'])
        for (const l of ['uz', 'en', 'ru'] as const)
          await cmsDraft(
            a,
            cmsText(`market.terms-${k}.text`, '*', l),
            `Sinov ${k} ${n}`,
            n - 1,
            at,
          );
      await publishAll(a, at);
    };
    await fill(1);
    ({ terms } = await desk());
    expect(terms.blanks).toBe(false);
    for (const p of [buyer, plain])
      expect((await act(p, { op: 'terms', hash: terms.hash })).status).toBe(403);
    expect((await act(chief, { op: 'terms', hash: 'eski' })).status).toBe(409);
    await good(chief, { op: 'terms', hash: terms.hash });
    const shown = await get(buyer, '?view=terms');
    expect(shown.text).toContain('Sinov claim-time 1');
    // savdo qoidalari tasdig'iga ta'sir qilmaydi
    expect((await desk()).ok).toBe(true);
    // keyingi tahrir — yana qoralama: xaridor eski tasdiqlangan nusxani ko'radi
    await cmsDraft(
      a,
      cmsText('market.terms-return-none.text', '*', 'uz'),
      'YANGI MATN',
      0,
      Date.now(),
    );
    await publishAll(a, Date.now());
    expect((await desk()).terms).toMatchObject({ ok: false, changed: true });
    expect((await get(buyer, '?view=terms')).text).not.toContain('YANGI MATN');
  });

  it('hisobot filtri: Marketplace alohida; CSV’da tannarx bor', async () => {
    const q = `from=${today()}&to=${today()}&kind=market`;
    const r = (await financeView(chief, 'view=report&' + q)).json;
    expect(r.total.courses + r.total.services).toBe(0);
    expect(r.total.income).toBe(r.total.market);
    expect(r.ops.every((o: { productKind: string }) => o.productKind === 'market')).toBe(true);
    const csv = await financeView(chief, 'view=csv&' + q);
    expect(csv.text).toContain('Tannarx');
    expect((await financeView(plain, 'view=report&' + q)).status).toBe(403);
    expect((await finance(plain, { op: 'fee' })).status).toBeGreaterThanOrEqual(400);
  });
});
