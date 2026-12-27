import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import sharp from 'sharp';
import { query } from '@/lib/server/unistay/db';
import { anonymize } from '@/lib/server/unistay/accounts';
import { sweepMarket } from '@/lib/server/market';
import { homeMine } from '@/lib/server/home-facts';
import { resetLoginLimits, SESSION_COOKIE, sessionActor } from '@/lib/server/unistay/sessions';
import { SEEN, type MarketData } from '@/lib/market';
import { GET as marketGet, POST as marketPost } from '@/app/api/market/route';
import { POST as picPost } from '@/app/api/market/pic/route';
import { GET as picGet } from '@/app/api/market/pic/[key]/route';
import { GET as tasksGet } from '@/app/api/admin/tasks/route';
import { GET as noticesGet } from '@/app/api/notices/route';
import { GET as cabinetGet } from '@/app/api/cabinet/route';
import { POST as searchPost } from '@/app/api/search/route';
import { GET as staffGet } from '@/app/api/admin/staff/route';
import { draft as cmsDraft, publishAll, text as cmsText } from './cms-scenarios';
import {
  account,
  APP_URL,
  BASE,
  call,
  OWNER_URL,
  picture,
  start,
  stop,
  type Person,
} from './commerce-app';

/* 🛍 20: foydalanuvchilar bozori — haqiqiy PostgreSQL va API, sun'iy hisoblar va o'ylab topilgan mahsulotlar. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const run = APP_URL && OWNER_URL ? describe : describe.skip;
const MODULES =
  '+marketplace,+market-sellers,+admin-tasks,+staff-duties,+my-cabinet,+smart-search,+cms';

const get = (p: Person | null, q = '') => call(marketGet, p, '/api/market' + q);
const act = (p: Person | null, body: unknown) => call(marketPost, p, '/api/market', body);
const good = async (p: Person, body: unknown) => {
  const r = await act(p, body);
  expect(r.status, r.text).toBe(200);
  return r.json;
};
const upload = async (p: Person | null, bytes: Buffer, sample = false) => {
  const r = await picPost(
    new NextRequest(BASE + '/api/market/pic' + (sample ? '?sample=1' : ''), {
      method: 'POST',
      headers: {
        ...(p ? { cookie: SESSION_COOKIE + '=' + p.token } : {}),
        'content-length': String(bytes.length),
      },
      body: new Uint8Array(bytes),
    }),
  );
  return { status: r.status, json: await r.json() };
};
const pic = async (p: Person | null, key: string) => {
  const r = await picGet(
    new NextRequest(BASE + '/api/market/pic/' + key, {
      headers: p ? { cookie: SESSION_COOKIE + '=' + p.token } : {},
    }),
    { params: Promise.resolve({ key }) },
  );
  return {
    status: r.status,
    cache: r.headers.get('cache-control'),
    body: Buffer.from(await r.arrayBuffer()),
  };
};
const notices = async (p: Person) =>
  (await call(noticesGet, p, '/api/notices')).json.list as {
    title: string;
    body: string;
    url: string;
  }[];
const tasks = async (p: Person, section: string) =>
  (
    ((await call(tasksGet, p, '/api/admin/tasks')).json.tasks || []) as {
      key: string;
      section: string;
    }[]
  )
    .filter((t) => t.section === section)
    .map((t) => t.key);
const ids = async (p: Person, q = '') =>
  ((await get(p, q)).json.list as { id: string }[]).map((x) => x.id);
const find = async (p: Person | null, q: string) =>
  (
    (
      await call(searchPost, p, '/api/search', {
        q,
        ui: 'uz',
      })
    ).json?.hits || []
  ).filter((h: { kind: string }) => h.kind === 'item') as { title: string }[];

run('20: foydalanuvchilar bozori (PostgreSQL)', () => {
  let chief: Person,
    admin: Person,
    mod: Person,
    mod2: Person,
    zuhra: Person, // sotuvchi
    anvar: Person, // xaridorlar
    malika: Person,
    begona: Person;
  const item = (over: Partial<MarketData> = {}): MarketData => ({
    form: 'thing',
    cat: 'craft',
    title: 'Qo‘lda tikilgan so‘zana',
    about: 'Paxta matoga ipak ip bilan tikilgan, devorga osish uchun.',
    pics: [],
    cond: 'new',
    price: 250_000,
    area: 'surxondaryo',
    ship: ['meet'],
    origin: 'made',
    rights: 'thing',
    format: '',
    ...over,
  });
  const draft = async (p: Person, over: Partial<MarketData> = {}) => {
    const pics = over.pics || (await upload(p, await picture(400, 300))).json.pics;
    return (await good(p, { op: 'write', id: null, v: 0, data: item({ ...over, pics }) })).item
      .id as string;
  };
  const mine = async (p: Person, id: string) => (await get(p, '?view=edit&id=' + id)).json;
  const step = async (p: Person, op: string, id: string, extra = {}) =>
    act(p, { op, id, v: (await mine(p, id)).v, ...extra });
  const go = async (p: Person, op: string, id: string, extra = {}) => {
    const r = await step(p, op, id, extra);
    expect(r.status, r.text).toBe(200);
    return r.json;
  };
  const edit = async (p: Person, id: string, over: Partial<MarketData>) => {
    const c = await mine(p, id);
    return act(p, { op: 'write', id, v: c.v, data: { ...c.data, ...over } });
  };
  const seen = async (p: Person, id: string) => (await get(p, '?view=case&id=' + id)).json;
  const judge = async (p: Person, op: string, id: string, extra = {}) =>
    act(p, { op, id, v: (await seen(chief, id)).v, ...extra });
  const approve = async (id: string, p = mod) => {
    const r = await judge(p, 'approve', id, { seen: SEEN });
    expect(r.status, r.text).toBe(200);
  };
  const live = async (p: Person, over: Partial<MarketData> = {}) => {
    const id = await draft(p, over);
    await go(p, 'submit', id, { agree: true });
    await approve(id);
    return id;
  };
  const say = async (p: Person, to: { item: string } | { chat: string }, text: string) =>
    act(p, { op: 'say', ...to, text });

  beforeAll(async () => {
    await start(MODULES);
    chief = await account('Sinov Administrator', 'admin');
    admin = await account('Ikkinchi Administrator', 'admin');
    mod = await account('Sinov Moderator', 'moderator');
    mod2 = await account('Boshqa Moderator', 'moderator');
    // kursga yozilmagan, guruhsiz, Premiumsiz oddiy hisoblar
    zuhra = await account('Zuhra Sinovova');
    anvar = await account('Anvar Sinovov');
    malika = await account('Malika Sinovova');
    begona = await account('Begona Sinovov');
  });
  afterAll(stop);

  it('modul o‘chiq bo‘lsa API, rasm, kabinet va qidiruv ochilmaydi; mehmonga — kirish kerak', async () => {
    process.env.UNISTAY_MODULES = MODULES.replace('+marketplace,', '');
    try {
      for (const p of [null, zuhra, chief]) {
        expect((await get(p)).status).toBe(404);
        expect((await get(p, '?view=desk')).status).toBe(404);
        expect((await act(p, { op: 'say', item: 'm_aaaaaaaaaaaaaaaa', text: 'x' })).status).toBe(
          404,
        );
        expect((await upload(p, await picture())).status).toBe(404);
        expect((await pic(p, 'aaaaaaaaaaaaaaaaaaaa')).status).toBe(404);
      }
      expect((await call(cabinetGet, zuhra, '/api/cabinet')).json.market).toBeUndefined();
      expect(await tasks(chief, 'market')).toEqual([]);
    } finally {
      process.env.UNISTAY_MODULES = MODULES;
    }
    expect((await get(null)).status).toBe(401);
    expect((await upload(null, await picture())).status).toBe(401);
    expect((await get(zuhra)).json).toMatchObject({ list: [], total: 0, open: false });
  });

  it('qoidalarni faqat bosh administrator tasdiqlaydi; tasdiqsiz hech narsa yuborilmaydi', async () => {
    const id = await draft(zuhra);
    const early = await step(zuhra, 'submit', id, { agree: true });
    expect(early.status).toBe(409);
    expect(early.json.code).toBe('RULES');
    expect(await tasks(chief, 'market')).toEqual(['mk:rules']);
    expect(await tasks(admin, 'market')).toEqual([]);
    const { hash } = (await get(chief, '?view=desk')).json.rules;
    for (const p of [zuhra, mod, admin])
      expect((await act(p, { op: 'rules', hash })).status).toBe(403);
    expect((await act(chief, { op: 'rules', hash: 'boshqa' })).status).toBe(409);
    expect(await good(chief, { op: 'rules', hash })).toMatchObject({ ok: true, chief: true });
    expect(await tasks(chief, 'market')).toEqual([]);
    // rozilik belgisisiz yuborilmaydi
    expect((await step(zuhra, 'submit', id)).status).toBe(400);
    await go(zuhra, 'submit', id, { agree: true });
    // matn keyin o'zgarsa — tasdiq bekor: yangi e'lon ham yuborilmaydi, tekshiruvdagisi ham chiqmaydi
    const a = await sessionActor(
      new NextRequest(BASE, { headers: { cookie: SESSION_COOKIE + '=' + chief.token } }),
    );
    await cmsDraft(
      a,
      cmsText('market.rule-fraud-codes.text', '*', 'ru'),
      'Новый текст',
      0,
      Date.now(),
    );
    await publishAll(a, Date.now());
    expect((await get(chief, '?view=desk')).json.rules).toMatchObject({ ok: false, changed: true });
    const next = await draft(zuhra);
    expect((await step(zuhra, 'submit', next, { agree: true })).json.code).toBe('RULES');
    const blocked = await judge(mod, 'approve', id, { seen: SEEN });
    expect([blocked.status, blocked.json.code]).toEqual([409, 'RULES']);
    expect(await tasks(chief, 'market')).toContain('mk:rules');
    await good(chief, { op: 'rules', hash: (await get(chief, '?view=desk')).json.rules.hash });
    await go(zuhra, 'withdraw', id);
    await go(zuhra, 'drop', id);
    await go(zuhra, 'drop', next);
  });

  it('e’lon joylagan odamga xodim vakolati berilmaydi', async () => {
    for (const q of ['?view=desk', '?view=reports', '?view=case&id=m_aaaaaaaaaaaaaaaa'])
      expect((await get(zuhra, q)).status).toBe(403);
    expect((await call(staffGet, zuhra, '/api/admin/staff')).status).toBe(403);
    expect((await call(tasksGet, zuhra, '/api/admin/tasks')).status).toBe(403);
    const [u] = await query<{ role: string }>('select role from users where id = $1', [zuhra.id]);
    expect(u.role).toBe('student');
  });

  it('tekshirilmagan e’lon hech qayerda chiqmaydi; tasdiqlangach — hammaga', async () => {
    const id = await draft(zuhra, { title: 'Kulolchilik lagani' });
    const hidden = async () => {
      expect(await ids(anvar)).not.toContain(id);
      expect((await get(anvar, '?id=' + id)).status).toBe(404);
      expect(await find(anvar, 'kulolchilik lagani')).toEqual([]);
      expect((await say(anvar, { item: id }, 'Salom')).status).toBe(404);
      const [key] = (await mine(zuhra, id)).data.pics;
      expect((await pic(anvar, key)).status).toBe(404);
      expect((await pic(zuhra, key)).status).toBe(200);
    };
    await hidden();
    // qoralama moderatorga ham ko'rinmaydi
    expect((await get(mod, '?view=case&id=' + id)).status).toBe(404);
    await go(zuhra, 'submit', id, { agree: true });
    await hidden();
    expect(await tasks(mod, 'market')).toContain('m:' + id);
    // chala tekshiruv ro'yxati bilan tasdiqlab bo'lmaydi
    expect((await judge(mod, 'approve', id, { seen: SEEN.slice(1) })).status).toBe(400);
    for (const p of [zuhra, anvar])
      expect((await judge(p, 'approve', id, { seen: SEEN })).status).toBe(403);
    await approve(id);
    expect(await tasks(mod, 'market')).not.toContain('m:' + id);
    expect(await ids(anvar)).toContain(id);
    expect((await find(anvar, 'kulolchilik lagani')).map((h) => h.title)).toEqual([
      'Kulolchilik lagani',
    ]);
    expect(await find(null, 'kulolchilik lagani')).toEqual([]);
    const page = (await get(anvar, '?id=' + id)).json;
    expect(page).toMatchObject({ place: 'live', seller: 'Zuhra S.', mine: false });
    expect(JSON.stringify(page)).not.toContain(zuhra.id);
    expect(JSON.stringify(page)).not.toContain('Sinovova');
    const shown = await pic(anvar, page.data.pics[0]);
    expect(shown.status).toBe(200);
    expect(shown.cache).toContain('private');
    expect((await pic(null, page.data.pics[0])).status).toBe(401);
    expect((await notices(zuhra)).map((n) => n.url)).toContain('/#bozor/' + id);
  });

  it('qidiruv va filtr: lotin yozuvi kirillda ham topiladi, narx va tur bo‘yicha', async () => {
    const id = await live(malika, {
      form: 'thing',
      cat: 'book',
      title: 'Statistika darsligi',
      about: 'Toza holatda, belgilari yo‘q, bitta semestr ishlatilgan.',
      cond: 'good',
      origin: 'owned',
      area: 'toshkent',
      price: 40_000,
    });
    const q = async (s: string) => ids(anvar, '?' + new URLSearchParams(s));
    expect(await q('q=статистика')).toEqual([id]);
    expect(await q('q=darslik kitob')).toEqual([]);
    expect(await q('q=darsligi kitob')).toEqual([id]);
    expect(await q('cat=book&area=toshkent')).toEqual([id]);
    expect(await q('cat=book&area=xorazm')).toEqual([]);
    expect((await q('sort=cheap'))[0]).toBe(id);
    // noto'g'ri filtr — hammasi (xato emas), foiz belgisi so'rovga aralashmaydi
    expect((await q('cat=%%')).length).toBeGreaterThan(1);
  });

  it('rad etilgan e’lon sababi egasiga ko‘rinadi va qayta yuboriladi', async () => {
    const id = await draft(zuhra, { title: 'Kurs ishi shabloni' });
    await go(zuhra, 'submit', id, { agree: true });
    expect((await seen(mod, id)).hints).toMatchObject([{ rule: 'graded', word: 'Kurs ishi' }]);
    // tekshiruvda turganda o'zgartirib bo'lmaydi — faqat qaytarib olib
    expect((await edit(zuhra, id, { title: 'Boshqa nom' })).status).toBe(409);
    expect((await judge(mod, 'reject', id, { reason: 'other', note: '' })).status).toBe(400);
    const r = await judge(mod, 'reject', id, {
      reason: 'graded',
      note: 'Bo‘sh shablon ekanini yozing.',
    });
    expect(r.status, r.text).toBe(200);
    const c = await mine(zuhra, id);
    expect(c.item).toMatchObject({
      stage: 'draft',
      place: 'none',
      decision: { kind: 'reject', reason: 'graded', note: 'Bo‘sh shablon ekanini yozing.' },
    });
    expect((await call(cabinetGet, zuhra, '/api/cabinet')).json.market.v.fix).toMatchObject({ id });
    // boshqa odamga sababi ham, o'zi ham ko'rinmaydi
    expect((await get(anvar, '?view=edit&id=' + id)).status).toBe(404);
    expect((await edit(zuhra, id, { title: 'Hisobot uchun bo‘sh shablon' })).status).toBe(200);
    await go(zuhra, 'submit', id, { agree: true });
    await approve(id);
    expect((await mine(zuhra, id)).item).toMatchObject({ place: 'live', decision: null });
  });

  it('nashrdan keyin muhim mazmun o‘zgarsa — eski nusxa turadi, yangisi qayta tekshiriladi', async () => {
    const id = await live(zuhra, { title: 'Yog‘och quti' });
    // narx — darhol
    expect((await edit(zuhra, id, { price: 90_000 })).status).toBe(200);
    expect((await get(anvar, '?id=' + id)).json.data.price).toBe(90_000);
    expect((await mine(zuhra, id)).item.stage).toBe('done');
    // nom va rasm — tekshiruvdan keyin
    const old = (await get(anvar, '?id=' + id)).json.data.pics[0];
    const [fresh] = (await upload(zuhra, await picture(500, 500))).json.pics;
    expect((await edit(zuhra, id, { title: 'Kumush quti', pics: [fresh] })).status).toBe(200);
    expect((await get(anvar, '?id=' + id)).json.data).toMatchObject({
      title: 'Yog‘och quti',
      pics: [old],
    });
    expect((await pic(anvar, fresh)).status).toBe(404);
    expect(await find(anvar, 'kumush quti')).toEqual([]);
    await go(zuhra, 'submit', id, { agree: true });
    expect((await get(anvar, '?id=' + id)).json.data.title).toBe('Yog‘och quti');
    expect((await seen(mod, id)).changed).toEqual(['title', 'pics']);
    await approve(id);
    expect((await get(anvar, '?id=' + id)).json.data.title).toBe('Kumush quti');
    expect((await pic(anvar, old)).status).toBe(404);
  });

  it('sotilgan mahsulot hech qanday yo‘l bilan qayta faol bo‘lmaydi', async () => {
    const id = await live(zuhra, { title: 'Yagona nusxa savat' });
    const chat = (await good(anvar, { op: 'say', item: id, text: 'Bormi?' })).chat.id;
    // begona sotildi deb belgilay olmaydi
    expect((await act(anvar, { op: 'sold', id, v: 1 })).status).toBe(404);
    await go(zuhra, 'sold', id);
    expect(await ids(malika)).not.toContain(id);
    expect((await get(malika, '?id=' + id)).status).toBe(404);
    expect(await find(malika, 'yagona nusxa savat')).toEqual([]);
    // yozishgan xaridor sotilganini ko'radi
    expect((await get(anvar, '?id=' + id)).json.place).toBe('sold');
    expect((await notices(anvar)).map((n) => n.title)).toContain('Mahsulot sotildi');
    expect((await say(malika, { item: id }, 'Menga ham')).status).toBe(404);
    // kelishuvni yakunlash uchun ochiq suhbat davom etadi
    expect((await say(zuhra, { chat }, 'Sizga sotdim, rahmat')).status).toBe(200);
    for (const [op, extra] of [
      ['submit', { agree: true }],
      ['archive', {}],
      ['sold', {}],
      ['drop', {}],
    ] as const)
      expect((await step(zuhra, op, id, extra)).status, op).toBe(409);
    expect((await edit(zuhra, id, { price: 1000 })).status).toBe(409);
    expect((await judge(mod, 'approve', id, { seen: SEEN })).status).toBe(409);
    // bazaning o'zi ham ruxsat bermaydi
    await expect(
      query(`update market_items set place = 'live' where id = $1`, [id]),
    ).rejects.toMatchObject({ code: '23514' });
    // yana sotmoqchi bo'lsa — yangi qoralama, u ham tekshiruvdan o'tadi
    const copy = (await good(zuhra, { op: 'copy', id })).item;
    expect(copy).toMatchObject({ stage: 'draft', place: 'none' });
    expect(copy.id).not.toBe(id);
    expect(await ids(malika)).not.toContain(copy.id);
  });

  it('arxivdan qaytarish ham tekshiruvdan o‘tadi', async () => {
    const id = await live(zuhra, { title: 'Gilam namunasi' });
    await go(zuhra, 'archive', id);
    expect(await ids(anvar)).not.toContain(id);
    await go(zuhra, 'submit', id, { agree: true });
    expect(await ids(anvar)).not.toContain(id);
    await approve(id);
    expect(await ids(anvar)).toContain(id);
  });

  it('ikki xaridorning yozishmasi aralashmaydi, begona odam o‘qiy olmaydi', async () => {
    const id = await live(zuhra, { title: 'Sopol ko‘za' });
    const a = (await good(anvar, { op: 'say', item: id, text: 'Anvar: narxini tushirasizmi?' }))
      .chat;
    const b = (await good(malika, { op: 'say', item: id, text: 'Malika: qayerda ko‘raman?' })).chat;
    expect(a.id).not.toBe(b.id);
    // ikkinchi xabar yangi suhbat ochmaydi
    expect((await good(anvar, { op: 'say', item: id, text: 'Yana Anvar' })).chat.id).toBe(a.id);
    const read = async (p: Person, chat: string) => get(p, '?view=chat&id=' + chat);
    expect((await read(anvar, a.id)).text).not.toContain('Malika:');
    expect((await read(malika, b.id)).text).not.toContain('Anvar');
    expect((await read(zuhra, a.id)).json.messages).toHaveLength(2);
    expect((await read(zuhra, a.id)).text).not.toContain('Malika:');
    for (const p of [malika, begona, mod, admin, chief]) {
      expect((await read(p, a.id)).status).toBe(404);
      expect((await say(p, { chat: a.id }, 'Aralashaman')).status).toBe(404);
      expect((await act(p, { op: 'seen', chat: a.id, upto: 99 })).status).toBe(404);
      expect((await act(p, { op: 'block', chat: a.id })).status).toBe(404);
      expect((await act(p, { op: 'report', chat: a.id, reason: 'rude', text: '' })).status).toBe(
        404,
      );
    }
    expect((await get(null, '?view=chat&id=' + a.id)).status).toBe(401);
    expect((await get(malika, '?view=chats')).text).not.toContain('Anvar');
    // sotuvchi xaridorning ismini qisqa ko'radi; id, login va telefon yo'q
    const list = (await get(zuhra, '?view=chats')).json.list.filter(
      (c: { item: { id: string } }) => c.item.id === id,
    );
    expect(list.map((c: { who: string }) => c.who).sort()).toEqual(['Anvar S.', 'Malika S.']);
    expect(JSON.stringify(list)).not.toContain(anvar.id);
    // javob kelgan e'lonlar: bitta e'londa ikki suhbat — 1 ta
    const s = (await call(cabinetGet, zuhra, '/api/cabinet')).json.market.v;
    expect(s.reply.n).toBeGreaterThanOrEqual(2);
    const before = (await homeMine({ id: zuhra.id, role: 'student' } as never)).market!;
    const last = (await read(zuhra, a.id)).json.messages.at(-1).id;
    await good(zuhra, { op: 'seen', chat: a.id, upto: last });
    await good(zuhra, { op: 'seen', chat: b.id, upto: 1e9 });
    const after = (await homeMine({ id: zuhra.id, role: 'student' } as never)).market;
    expect(after || 0).toBe(before - 1);
    // bildirishnomada xabar matni yo'q
    expect(JSON.stringify(await notices(zuhra))).not.toContain('tushirasizmi');
    // o'z e'loniga yozib bo'lmaydi
    expect((await say(zuhra, { item: id }, 'O‘zimga')).status).toBe(409);
  });

  it('bir vaqtda yuborilgan ikki birinchi xabar bitta suhbatga tushadi', async () => {
    const id = await live(zuhra, { title: 'Chinni piyola' });
    const [x, y] = await Promise.all([
      say(begona, { item: id }, 'Birinchi'),
      say(begona, { item: id }, 'Ikkinchi'),
    ]);
    expect([x.status, y.status]).toEqual([200, 200]);
    expect(x.json.chat.id).toBe(y.json.chat.id);
    expect((await get(begona, '?view=chat&id=' + x.json.chat.id)).json.messages).toHaveLength(2);
  });

  it('blok: ikkalasi yozolmaydi, e’loni ko‘rinmaydi, bekor qilsa — qaytadi', async () => {
    const id = await live(malika, { title: 'Eski radio', cat: 'tech', origin: 'owned' });
    const chat = (await good(begona, { op: 'say', item: id, text: 'Ishlaydimi?' })).chat.id;
    await good(malika, { op: 'block', chat });
    expect((await say(begona, { chat }, 'Javob bering')).status).toBe(409);
    expect((await say(malika, { chat }, 'Yozaman')).status).toBe(409);
    expect((await get(begona, '?view=chat&id=' + chat)).json.shut).toBe('theirs');
    expect(await ids(begona)).not.toContain(id);
    expect(await find(begona, 'eski radio')).toEqual([]);
    expect(await ids(anvar)).toContain(id);
    const { blocked } = (await get(malika, '?view=chats')).json;
    expect(blocked).toMatchObject([{ who: 'Begona S.' }]);
    // birovning blokini boshqa odam ocholmaydi
    await act(begona, { op: 'unblock', id: blocked[0].id });
    expect((await say(begona, { chat }, 'Endi-chi')).status).toBe(409);
    await good(malika, { op: 'unblock', id: blocked[0].id });
    expect((await say(begona, { chat }, 'Endi-chi')).status).toBe(200);
  });

  it('telefon, manzil, havola va karta e’longa yozilmaydi; rasmda joylashuv qolmaydi', async () => {
    for (const about of [
      'Tel qiling: +998 90 000 00 00, tez kelishamiz',
      'Telegram orqali yozing @sinov_sotuvchi, javob beraman',
      'Manzil: Sinov ko‘chasi 12-uy, istagan payt keling',
      'Oldindan 8600 0000 0000 0000 kartaga o‘tkazing iltimos',
    ]) {
      const id = await draft(anvar, { about });
      const r = await step(anvar, 'submit', id, { agree: true });
      expect(r.status, about).toBe(400);
      await go(anvar, 'drop', id);
    }
    const photo = await sharp({
      create: { width: 640, height: 480, channels: 3, background: '#c08040' },
    })
      .withExif({
        IFD0: { Make: 'SinovKamera', ImageDescription: 'uy manzilim' },
        IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '37/1 13/1 0/1' },
      })
      .jpeg()
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeTruthy();
    const [key] = (await upload(anvar, photo)).json.pics;
    const saved = (await pic(anvar, key)).body;
    const meta = await sharp(saved).metadata();
    expect([meta.exif, meta.xmp, meta.iptc]).toEqual([undefined, undefined, undefined]);
    expect(saved.includes('SinovKamera')).toBe(false);
    expect(saved.includes('manzilim')).toBe(false);
    // rasm bo'lmagan fayl va SVG — rad
    expect((await upload(anvar, Buffer.from('<svg onload="x"/>'))).status).toBeGreaterThanOrEqual(
      400,
    );
    expect((await upload(anvar, Buffer.from('%PDF-1.7 x'))).status).toBe(400);
    // birovning rasmini o'z e'loniga qo'yib bo'lmaydi
    const r = await act(malika, { op: 'write', id: null, v: 0, data: item({ pics: [key] }) });
    expect(r.status).toBe(400);
  });

  it('raqamli mahsulot: faqat belgili namuna; asl fayl saqlanmaydi', async () => {
    const original = await sharp({
      create: { width: 2400, height: 1800, channels: 3, background: '#3355aa' },
    })
      .png()
      .toBuffer();
    const data = {
      form: 'digital',
      cat: 'template',
      title: 'Taqdimot shabloni',
      about: 'Startap taqdimoti uchun 12 slaydli shablon.',
      cond: 'ready',
      rights: 'business',
      format: 'PPTX, 12 slayd',
    } as const;
    // oddiy rasm raqamli mahsulotga qo'yilmaydi: unda belgi yo'q
    const plain = (await upload(malika, original)).json.pics;
    expect(
      (await act(malika, { op: 'write', id: null, v: 0, data: item({ ...data, pics: plain }) }))
        .status,
    ).toBe(400);
    const { pics } = (await upload(malika, original, true)).json;
    const id = await live(malika, { ...data, pics });
    const page = (await get(anvar, '?id=' + id)).json.data;
    expect(page).toMatchObject({ area: 'online', ship: ['online'], format: 'PPTX, 12 slayd' });
    const shown = await pic(anvar, page.pics[0]);
    const m = await sharp(shown.body).metadata();
    expect(Math.max(m.width!, m.height!)).toBeLessThanOrEqual(960);
    // belgi bosilgan: bir xil rangli asl rasmda endi boshqa ranglar ham bor
    const stats = await sharp(shown.body).stats();
    expect(stats.channels.some((c) => c.stdev > 1)).toBe(true);
    const files = await query<{ size: string; purpose: string }>(
      `select size, purpose from files where owner_id = $1 and purpose = 'market-sample' and deleted_at is null`,
      [malika.id],
    );
    expect(files).toHaveLength(1);
    const [raw] = await query<{ n: string }>(`select count(*) as n from files where size = $1`, [
      original.length,
    ]);
    expect(raw.n).toBe('0');
  });

  it('shikoyat: alohida ish, moderator faqat shikoyatgacha bo‘lgan yozishmani o‘qiydi', async () => {
    const id = await live(malika, { title: 'Soat', cat: 'clothes', origin: 'owned' });
    const chat = (await good(begona, { op: 'say', item: id, text: 'Oldindan pul yuboring' })).chat
      .id;
    expect((await act(malika, { op: 'report', item: id, reason: 'fraud', text: '' })).status).toBe(
      409,
    );
    await good(malika, { op: 'report', chat, reason: 'fraud', text: 'Pul so‘rayapti' });
    expect((await act(malika, { op: 'report', chat, reason: 'rude', text: '' })).status).toBe(409);
    await good(begona, { op: 'say', chat, text: 'Shikoyatdan keyingi gap' });
    await good(anvar, { op: 'report', item: id, reason: 'sold', text: '' });
    await good(zuhra, { op: 'report', item: id, reason: 'fraud', text: 'Rasm internetdan' });
    const { reports } = (await get(mod, '?view=reports')).json;
    // bir e'longa ikki shikoyat — bitta ish; suhbatniki alohida
    const about = reports.filter((r: { item: { id: string } }) => r.item.id === id);
    expect(about.map((r: { chat: boolean; n: number }) => [r.chat, r.n]).sort()).toEqual([
      [false, 2],
      [true, 1],
    ]);
    const keys = await tasks(mod, 'market-reports');
    expect(keys).toEqual(about.map((r: { id: string }) => 'mr:' + r.id));
    expect(await tasks(mod, 'market')).not.toContain('mr:' + about[0].id);
    const one = about.find((r: { chat: boolean }) => r.chat);
    for (const p of [malika, begona, anvar])
      expect((await get(p, '?view=report&id=' + one.id)).status).toBe(403);
    const c = (await get(mod, '?view=report&id=' + one.id)).json;
    expect(c.messages.map((m: { text: string }) => m.text)).toEqual(['Oldindan pul yuboring']);
    expect(c.about).toMatchObject({ side: 'buyer', name: 'Begona S.' });
    await get(mod, '?view=report&id=' + one.id);
    const [log] = await query<{ n: string }>(
      `select count(*) as n from decision_log where action = 'market.chat_read' and target = $1`,
      ['mr:' + one.id],
    );
    expect(log.n).toBe('1');
    // xaridor haqidagi shikoyatda e'lon olinmaydi; odam 7 kunga cheklanadi
    const verdict = {
      op: 'judge',
      id: one.id,
      v: c.v,
      reason: 'fraud',
      note: 'Oldindan pul so‘ragan',
    };
    expect((await act(mod, { ...verdict, remove: true, ban: null })).status).toBe(409);
    await good(mod, { ...verdict, remove: false, ban: 7 });
    expect((await act(mod, { ...verdict, remove: false, ban: 7 })).status).toBe(409);
    expect((await say(begona, { chat }, 'Yana')).status).toBe(403);
    expect((await get(begona, '?view=mine')).json.ban).toMatchObject({
      kind: 'ban',
      reason: 'fraud',
    });
    expect((await notices(malika)).some((n) => n.body === 'Rahmat, chora ko‘rildi.')).toBe(true);
    // shikoyat qilganning ismi cheklangan odamga aytilmaydi
    expect((await get(begona, '?view=mine')).text).not.toContain('Malika');
  });

  it('e’tiroz: bitta qarorga bitta, uni boshqa moderator hal qiladi', async () => {
    const id = await live(malika, { title: 'Futbolka', cat: 'clothes', origin: 'owned' });
    await good(anvar, { op: 'report', item: id, reason: 'rights', text: '' });
    const r = (await get(mod, '?view=reports')).json.reports.find(
      (x: { item: { id: string } }) => x.item.id === id,
    );
    await good(mod, {
      op: 'judge',
      id: r.id,
      v: 0,
      remove: true,
      ban: null,
      reason: 'rights',
      note: 'Begona belgi',
    });
    expect((await get(anvar, '?id=' + id)).status).toBe(404);
    expect(await ids(anvar)).not.toContain(id);
    const c = await mine(malika, id);
    expect(c.item).toMatchObject({ place: 'removed', decision: { kind: 'remove' } });
    // o'zgartirmasdan qayta yuborib bo'lmaydi
    await edit(malika, id, { price: 5000 });
    expect((await step(malika, 'submit', id, { agree: true })).status).toBe(409);
    const d = c.item.decision.id;
    expect((await act(anvar, { op: 'appeal', id: d, text: 'Men uchun ham' })).status).toBe(404);
    await good(malika, { op: 'appeal', id: d, text: 'Bu mening o‘z rasmim, belgisi yo‘q.' });
    expect(
      (await act(malika, { op: 'appeal', id: d, text: 'Yana bir marta yozaman' })).status,
    ).toBe(409);
    expect(await tasks(mod2, 'market-reports')).toContain('md:' + d);
    expect(await tasks(mod, 'market-reports')).not.toContain('md:' + d);
    const answer = { op: 'answer', id: d, v: 1, grant: true, note: 'Rasm haqiqatan o‘ziniki' };
    expect((await act(mod, answer)).status).toBe(403);
    expect((await act(mod, { ...answer, self: true })).status).toBe(403);
    expect((await act(malika, answer)).status).toBe(403);
    await good(mod2, answer);
    expect(await ids(anvar)).toContain(id);
    expect((await mine(malika, id)).item).toMatchObject({ place: 'live', decision: null });
    expect((await get(mod, '?view=appeal&id=' + d)).json.row.decision.appeal.state).toBe('granted');
  });

  it('moderator o‘z e’lonini o‘zi tasdiqlamaydi; administrator — faqat alohida belgi bilan', async () => {
    const own = await draft(mod, { title: 'Moderator kitobi', cat: 'book', origin: 'owned' });
    await go(mod, 'submit', own, { agree: true });
    expect(await tasks(mod, 'market')).not.toContain('m:' + own);
    expect((await judge(mod, 'approve', own, { seen: SEEN })).status).toBe(403);
    expect((await judge(mod, 'approve', own, { seen: SEEN, self: true })).status).toBe(403);
    await approve(own, mod2);
    const adm = await draft(admin, { title: 'Admin kitobi', cat: 'book', origin: 'owned' });
    await go(admin, 'submit', adm, { agree: true });
    expect((await judge(admin, 'approve', adm, { seen: SEEN })).status).toBe(403);
    expect((await judge(admin, 'approve', adm, { seen: SEEN, self: true })).status).toBe(200);
    const [row] = await query<{ self_checked: boolean }>(
      'select self_checked from market_items where id = $1',
      [adm],
    );
    expect(row.self_checked).toBe(true);
    // ikki bosqichli kirishsiz moderator — yopiq
    const weak = await account('Kodsiz Moderator', 'moderator', { mfa: false });
    const r = await get(weak, '?view=desk');
    expect([r.status, r.json.code]).toEqual([403, 'MFA_REQUIRED']);
  });

  it('cheklangan sotuvchining e’lonlari yashirinadi va muddati tugagach qaytadi', async () => {
    const seller = await account('Vaqtincha Sotuvchi');
    const id = await live(seller, { title: 'Vaqtinchalik buyum' });
    await good(anvar, { op: 'report', item: id, reason: 'illegal', text: '' });
    const r = (await get(mod, '?view=reports')).json.reports.find(
      (x: { item: { id: string } }) => x.item.id === id,
    );
    await good(mod, {
      op: 'judge',
      id: r.id,
      v: 0,
      remove: false,
      ban: 30,
      reason: 'illegal',
      note: '',
    });
    expect(await ids(anvar)).not.toContain(id);
    expect((await step(seller, 'archive', id)).status).toBe(200);
    expect((await step(seller, 'submit', id, { agree: true })).status).toBe(403);
    await query(
      `update market_decisions set until_at = now() - interval '1 minute' where user_id = $1`,
      [seller.id],
    );
    await go(seller, 'submit', id, { agree: true });
    await approve(id);
    expect(await ids(anvar)).toContain(id);
    // yangi cheklov: moderator muddatidan oldin bekor qiladi, eski versiya bilan esa yo'q
    await good(anvar, { op: 'report', item: id, reason: 'fraud', text: '' });
    const again = (await get(mod, '?view=reports')).json.reports.find(
      (x: { item: { id: string } }) => x.item.id === id,
    );
    await good(mod, {
      op: 'judge',
      id: again.id,
      v: 0,
      remove: false,
      ban: 0,
      reason: 'fraud',
      note: '',
    });
    expect(await ids(anvar)).not.toContain(id);
    const { ban } = (await get(mod, '?view=case&id=' + id)).json.seller;
    expect(ban).toMatchObject({ kind: 'ban', until: null });
    expect((await act(mod, { op: 'lift', id: ban.id, v: ban.v + 1 })).status).toBe(409);
    expect((await act(seller, { op: 'lift', id: ban.id, v: ban.v })).status).toBe(403);
    await good(mod, { op: 'lift', id: ban.id, v: ban.v });
    expect((await get(mod, '?view=case&id=' + id)).json.seller.ban).toBeNull();
    expect(await ids(anvar)).toContain(id);
  });

  it('foydalanuvchilar savdosi yopiq (hozirgi tartib): mahsulotni faqat administrator qo‘yadi va sotadi', async () => {
    const yangi = await account('Yangi Sinovov');
    const old = await live(yangi, { title: 'Eski chiroq', cat: 'home', origin: 'owned' });
    const [oldPic] = (await mine(yangi, old)).data.pics;
    const wait = await draft(yangi, { title: 'Kutayotgan stol', cat: 'home', origin: 'owned' });
    await go(yangi, 'submit', wait, { agree: true });
    const chat = (await say(anvar, { item: old }, 'Chiroq ishlaydimi?')).json.chat.id;
    const accept = async () =>
      good(chief, { op: 'rules', hash: (await get(chief, '?view=desk')).json.rules.hash });
    process.env.UNISTAY_MODULES = MODULES.replace('+market-sellers,', '');
    try {
      // qoidalar ham almashadi: «faqat sayt sotadi» matni alohida tasdiqlanmaguncha yangi e'lon yuborilmaydi
      const rules = (await get(chief, '?view=rules')).json;
      expect(rules).toMatchObject({ ok: false, changed: true });
      expect(JSON.stringify(rules.texts.uz)).toContain('hamma mahsulotni UniStay sotadi');
      const first = await draft(admin, { title: 'Katta atlas daftari', cat: 'book' });
      expect((await step(admin, 'submit', first, { agree: true })).status).toBe(409);
      expect(await accept()).toMatchObject({ ok: true });
      // e'lon yozish, yuborish, nusxalash va rasm yuklash — administratordan boshqa hech kimga
      const teacher = await account('Sinov Ustoz', 'teacher');
      for (const p of [yangi, mod, teacher]) {
        const made = await act(p, { op: 'write', id: null, v: 0, data: item() });
        expect([made.status, made.json.error]).toEqual([
          403,
          'Hozircha mahsulotni faqat administrator qo‘yadi.',
        ]);
        expect((await upload(p, await picture(400, 300))).status).toBe(403);
      }
      expect((await edit(yangi, old, { price: 1000 })).status).toBe(403);
      expect((await act(yangi, { op: 'copy', id: old })).status).toBe(403);
      expect((await act(null, { op: 'copy', id: old })).status).toBe(401);
      const weak = await account('Kodsiz Administrator', 'admin', { mfa: false });
      const early = await act(weak, { op: 'write', id: null, v: 0, data: item() });
      expect([early.status, early.json.code]).toEqual([403, 'MFA_REQUIRED']);

      // oldin chiqqan foydalanuvchi e'loni saytda ko'rinmaydi, tekshiruvdagisi ham chiqmaydi
      expect(await ids(malika)).not.toContain(old);
      expect((await get(malika, '?id=' + old)).status).toBe(404);
      expect((await pic(malika, oldPic)).status).toBe(404);
      expect((await say(malika, { item: old }, 'Salom')).status).toBe(404);
      expect(await find(malika, 'eski chiroq')).toEqual([]);
      expect((await judge(mod, 'approve', wait, { seen: SEEN })).status).toBe(409);
      expect((await call(cabinetGet, yangi, '/api/cabinet')).json.market.v).toMatchObject({
        live: 0,
        review: 0,
        reply: { id: chat },
      });
      // boshlangan suhbat esa o'qiladi va javob beriladi
      expect((await say(yangi, { chat }, 'Ha, ishlaydi')).status).toBe(200);

      // administrator qo'yadi, o'zi tekshirib chiqaradi; foydalanuvchi ko'radi va yozadi
      const own = first;
      await go(admin, 'submit', own, { agree: true });
      expect(await ids(malika)).not.toContain(own);
      const ok = await judge(admin, 'approve', own, { seen: SEEN, self: true });
      expect(ok.status, ok.text).toBe(200);
      expect(await ids(malika)).toContain(own);
      expect((await find(malika, 'atlas daftari')).length).toBe(1);
      // bo'limning o'zini yangi nomi bilan ham, eski «bozor» so'zi bilan ham topadi
      for (const q of ['marketplace', 'bozor', 'do‘kon']) {
        const { hits } = (await call(searchPost, malika, '/api/search', { q, ui: 'uz' })).json;
        expect(
          hits.some(
            (h: { href: string; title: string }) =>
              h.href === '#bozor' && h.title === 'Marketplace',
          ),
          q,
        ).toBe(true);
      }
      // xaridorga sotuvchi — sayt: xodimning ismi hech qayerda chiqmaydi, moderator esa kim qo'yganini ko'radi
      const page = (await get(malika, '?id=' + own)).json;
      expect(page.seller).toBe('UniStay');
      const talk = (await say(malika, { item: own }, 'Narxi oxirgimi?')).json;
      expect(talk.chat).toMatchObject({ as: 'buyer', who: 'UniStay' });
      const shown = JSON.stringify([
        page,
        talk,
        (await get(malika)).json,
        (await get(malika, '?view=chats')).json.list.filter(
          (x: { item: { id: string } }) => x.item.id === own,
        ),
      ]);
      expect(shown).not.toContain('Ikkinchi');
      expect((await seen(chief, own)).seller.name).toBe('Ikkinchi A.');
      const asked = talk.chat.id;
      const back = await say(admin, { chat: asked }, 'Ha');
      expect(back.status).toBe(200);
      expect(back.json.chat).toMatchObject({ as: 'seller', who: 'Malika S.' });
      await go(admin, 'sold', own);
      expect(await ids(malika)).not.toContain(own);
    } finally {
      process.env.UNISTAY_MODULES = MODULES;
    }
    // keyin yoqilsa, hech narsa yo'qolmagan; qoidalar yana almashgani uchun tasdiq qayta so'raladi
    expect(await ids(malika)).toContain(old);
    expect((await judge(mod, 'approve', wait, { seen: SEEN })).status).toBe(409);
    await accept();
    await approve(wait);
    for (const id of [old, wait]) await go(yangi, 'archive', id);
  });

  it('cheklangan odam sababini «Xabarlar»da o‘qiydi, uning kutayotgan e’loni tasdiqlanmaydi', async () => {
    const qator = await account('Qator Sinovov');
    const id = await live(qator, { title: 'Yog‘och quti', cat: 'home', origin: 'owned' });
    const next = await draft(qator, { title: 'Ikkinchi quti', cat: 'home', origin: 'owned' });
    await go(qator, 'submit', next, { agree: true });
    await good(anvar, { op: 'report', item: id, reason: 'fraud', text: '' });
    const r = (await get(mod, '?view=reports')).json.reports.find(
      (x: { item: { id: string } }) => x.item.id === id,
    );
    await good(mod, {
      op: 'judge',
      id: r.id,
      v: 0,
      remove: false,
      ban: 7,
      reason: 'fraud',
      note: 'Yolg‘on rasm',
    });
    expect((await get(qator, '?view=chats')).json.ban).toMatchObject({
      kind: 'ban',
      note: 'Yolg‘on rasm',
    });
    expect((await notices(qator)).find((x) => x.title.includes('cheklandingiz'))?.url).toBe(
      '/#bozor/xabarlar',
    );
    expect((await get(anvar, '?view=chats')).json.ban).toBeNull();
    const no = await judge(mod, 'approve', next, { seen: SEEN });
    expect([no.status, no.text.includes('cheklangan')]).toEqual([409, true]);
  });

  it('chegaralar: eski versiya, begona e’lon va ortiqcha maydon', async () => {
    const id = await draft(zuhra, { title: 'Versiya sinovi' });
    const c = await mine(zuhra, id);
    expect((await edit(zuhra, id, { price: 7000 })).status).toBe(200);
    const old = await act(zuhra, { op: 'write', id, v: c.v, data: c.data });
    expect([old.status, old.json.code]).toEqual([409, 'STALE']);
    expect(
      (await act(anvar, { op: 'write', id, v: 1, data: { ...c.data, pics: [] } })).status,
    ).toBe(404);
    expect((await act(anvar, { op: 'drop', id, v: 1 })).status).toBe(404);
    expect(
      (await act(zuhra, { op: 'write', id, v: 1, data: { ...c.data, phone: '+998900000000' } }))
        .status,
    ).toBe(400);
    for (const price of [0, 100, -5, 1.5, 2e9])
      expect((await edit(zuhra, id, { price })).status, String(price)).toBe(400);
    expect((await edit(zuhra, id, { price: null })).status).toBe(200);
  });

  it('180 kun jim suhbat o‘chadi, ochiq shikoyatlisi qoladi; hisob o‘chirilsa — hammasi', async () => {
    resetLoginLimits();
    const seller = await account('Ketuvchi Sotuvchi');
    const id = await live(seller, { title: 'Ketadigan buyum' });
    const quiet = (await good(anvar, { op: 'say', item: id, text: 'Eski gap' })).chat.id;
    const kept = (await good(malika, { op: 'say', item: id, text: 'Shikoyatli gap' })).chat.id;
    await good(seller, { op: 'report', chat: kept, reason: 'rude', text: '' });
    await query(
      `update market_chats set last_at = now() - interval '181 days' where item_id = $1`,
      [id],
    );
    expect(await sweepMarket(true)).toBe(1);
    expect((await get(anvar, '?view=chat&id=' + quiet)).status).toBe(404);
    expect((await get(malika, '?view=chat&id=' + kept)).status).toBe(200);
    await anonymize(seller.id);
    for (const t of [
      'market_items where owner_id',
      'market_chats where seller_id',
      'market_reports where by_id',
    ])
      expect(await query(`select 1 from ${t} = $1`, [seller.id]), t).toEqual([]);
    expect(
      await query(`select 1 from files where owner_id = $1 and deleted_at is null`, [seller.id]),
    ).toEqual([]);
    expect((await get(malika, '?view=chat&id=' + kept)).status).toBe(404);
  });

  it('jurnalda yozishma matni, telefon va izohlar yo‘q', async () => {
    const rows = await query<{ data: unknown; reason: string; action: string }>(
      `select action, reason, data from decision_log where action like 'market.%'`,
    );
    const text = JSON.stringify(rows);
    for (const s of ['Oldindan pul yuboring', 'narxini tushirasizmi', 'Pul so‘rayapti', '998'])
      expect(text).not.toContain(s);
    expect(new Set(rows.map((r) => r.action)).size).toBeGreaterThan(8);
  });
});
