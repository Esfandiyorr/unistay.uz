import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { siteUpdate } from '@/lib/server/site-content';
import { GET as servicesGet } from '@/app/api/services/route';
import {
  APP_URL,
  OWNER_URL,
  account,
  call,
  services,
  start,
  stop,
  type Person,
} from './commerce-app';

/* [44]–[48], [69] — buyurtma oqimi haqiqiy API orqali, sun'iy hisoblar bilan. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const run = APP_URL && OWNER_URL ? describe : describe.skip;
const soon = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

run('xizmat buyurtmasi: hajm, sana, reja, rozilik (PostgreSQL)', () => {
  let admin: Person, exec: Person, buyer: Person, other: Person;
  beforeAll(async () => {
    await start('+finance,+order-care,+services,+admin,+admin-tasks,+staff-duties');
    admin = await account('Admin Sinov', 'admin');
    exec = await account('Ijrochi Sinov', 'executor');
    buyer = await account('Buyurtmachi Sinov');
    other = await account('Begona Sinov');
    await siteUpdate({
      'serviceInfo/shown': true,
      'serviceInfo/open': true,
      'serviceInfo/trial': false,
    });
  });
  afterAll(stop);
  const view = async (p: Person) => (await call(servicesGet, p, '/api/services')).json;
  const mine = async (id: string, p = buyer) =>
    (await view(p)).orders.find((o: any) => o.id === id);
  const ask = (extra: object = {}, p = buyer) =>
    services(p, 'me', {
      op: 'order',
      kind: 'taqdimot',
      title: 'Sinov taqdimoti',
      text: 'O‘ttiz slaydli taqdimotni tahrirlash kerak.',
      ...extra,
    });

  it('[44][45] taklifdagi hajm, soat va reja tasdiqdan keyin kelishuvda qoladi; ijrochiga narx ketmaydi', async () => {
    const r = await ask({ vol: { qty: 30, unit: 'slayd' } });
    expect(r.status, r.text).toBe(200);
    const id = r.json.id as string,
      uk = buyer.id;
    const first = await mine(id);
    expect(first.vol).toEqual({ qty: 30, unit: 'slayd' });
    expect(first.ready).toBeUndefined();
    expect(first.time).toBeUndefined();
    const total = (x: object) =>
      services(admin, 'admin', { op: 'total', uk, id, total: 150_000, was: null, ...x });
    // soat kunsiz va butun ishdan katta namuna qabul qilinmaydi
    expect((await total({ time: '18:00' })).status).toBe(400);
    expect((await total({ ready: soon(9), plan: { first: 30 } })).status).toBe(400);
    const plan = {
      first: 2,
      steps: ['Reja', '2 slayd', 'Qolgan slaydlar'],
      accept: 'Matn tasdiqlangan',
    };
    const o = await total({ ready: soon(9), time: '18:00', fixes: 2, plan });
    expect(o.status, o.text).toBe(200);
    expect((await mine(id)).offer).toMatchObject({
      total: 150_000,
      ready: soon(9),
      time: '18:00',
      fixes: 2,
      vol: { qty: 30, unit: 'slayd' },
      plan,
    });
    const offer = (await mine(id)).offer;
    const yes = await services(buyer, 'me', { op: 'agree', id, total: 150_000, at: offer.at });
    expect(yes.status, yes.text).toBe(200);
    const done = await mine(id);
    expect(done).toMatchObject({ ready: soon(9), time: '18:00', plan });
    expect(done.deal).toMatchObject({ vol: { qty: 30, unit: 'slayd' }, time: '18:00', plan });
    const a = await services(admin, 'admin', { op: 'assign', uk, id, to: exec.id, was: '' });
    expect(a.status, a.text).toBe(200);
    const acc = await services(admin, 'admin', { op: 'stage', uk, id, to: 'accepted', was: 'new' });
    expect(acc.status, acc.text).toBe(200);
    const work = await services(exec, 'work', { op: 'start', uk, id });
    expect(work.status, work.text).toBe(200);
    const w = work.json.work.orders.find((x: any) => x.id === id);
    expect(w).toMatchObject({ vol: { qty: 30, unit: 'slayd' }, time: '18:00', plan });
    expect(JSON.stringify(w)).not.toMatch(/150_?000/);
    // muddat kelishilgan holda ko'chsa, eski soat yangi kunga yopishib qolmaydi
    const m = await services(admin, 'admin', {
      op: 'move',
      uk,
      id,
      to: soon(12),
      why: 'Sinov sababi',
    });
    expect(m.status, m.text).toBe(200);
    const mv = (await mine(id)).move;
    const ok = await services(buyer, 'me', { op: 'moveAnswer', id, ok: true, to: mv.to });
    expect(ok.status, ok.text).toBe(200);
    expect(await mine(id)).toMatchObject({ ready: soon(12) });
    expect((await mine(id)).time).toBeUndefined();
  });

  it('[46] eski buyurtma nomi va xizmat identifikatori saqlanadi', async () => {
    const r = await services(buyer, 'me', {
      op: 'order',
      kind: 'kurs-ishi',
      dir: 'edit',
      title: 'Sinov ishi',
      text: 'Matn uslubini tuzatish kerak, ishni o‘zim yozganman.',
    });
    expect(r.status, r.text).toBe(200);
    const o = await mine(r.json.id);
    expect(o.kind).toBe('kurs-ishi');
    expect(o.terms).toMatchObject({ dir: 'edit', need: 'must' });
    expect(o.terms.name[0]).toBe('Kurs ishini tahrirlash');
  });

  it('[69] hujjat faqat rozilik bilan qabul qilinadi, begona odam ko‘rmaydi', async () => {
    const doc = {
      kind: 'hujjat',
      doc: 'cv',
      title: 'CV tahriri',
      text: 'Matn uslubini tekshiring.',
    };
    expect((await ask(doc)).status).toBe(400);
    const r = await ask({ ...doc, consent: true });
    expect(r.status, r.text).toBe(200);
    const o = await mine(r.json.id);
    expect(o).toMatchObject({ doc: 'cv' });
    expect(o.consentAt).toBeGreaterThan(0);
    expect(o.files).toEqual([]);
    expect(await mine(r.json.id, other)).toBeUndefined();
  });

  it('[48] yangi buyurtma eskisidan mustaqil: narx, muddat, fayl va yozishma yo‘q', async () => {
    const old = await ask({ vol: { qty: 12, unit: 'slayd' } });
    const id = old.json.id as string;
    await services(admin, 'admin', {
      op: 'total',
      uk: buyer.id,
      id,
      total: 90_000,
      was: null,
      ready: soon(5),
    });
    const again = await ask({ vol: { qty: 12, unit: 'slayd' }, title: 'Yangi mavzu' });
    expect(again.status, again.text).toBe(200);
    const o = await mine(again.json.id);
    expect(again.json.id).not.toBe(id);
    expect(o).toMatchObject({ stage: 'new', vol: { qty: 12, unit: 'slayd' }, files: [] });
    for (const k of ['total', 'ready', 'time', 'offer', 'deal', 'plan'])
      expect(o[k]).toBeUndefined();
    // administratordan o'chirilgan xizmatga yangi buyurtma ochilmaydi
    expect((await ask({ kind: 'yoq-xizmat' })).status).toBeGreaterThanOrEqual(400);
  });

  it('[47] «oldin — keyin» qoralamasi ommaga chiqmaydi, mijoz ishi ruxsatsiz yoqilmaydi', async () => {
    const base = {
      op: 'service',
      id: 'taqdimot',
      v: 0,
      name: 'Taqdimot',
      text: 'Slaydlar tartibga solinadi',
      result: 'PPTX fayl',
      price: { mode: 'agree' },
      days: '3 kun',
      exec: '',
      dirs: ['consult', 'edit'],
    };
    const pub = async () => (await view(other)).catalog.find((k: any) => k.id === 'taqdimot').demo;
    expect(await pub()).toBeUndefined();
    const demo = { on: true, from: 'client', vol: '1 slayd', did: 'Matn qisqardi' };
    const no = await services(admin, 'admin', { ...base, demo: { ...demo, sure: false } });
    expect(no.status, no.text).toBe(400);
    expect(no.text).toContain('muallif ruxsati');
    expect(await pub()).toBeUndefined();
    const yes = await services(admin, 'admin', {
      ...base,
      demo: { ...demo, from: 'own', sure: false },
    });
    expect(yes.status, yes.text).toBe(200);
    const shown = await pub();
    expect(shown).toMatchObject({ on: true, from: 'own' });
    expect(shown.okBy).toBeUndefined();
    // oddiy foydalanuvchi sozlamani o'zgartira olmaydi
    expect((await services(other, 'admin', { ...base, demo })).status).toBeGreaterThanOrEqual(401);
  });
});
