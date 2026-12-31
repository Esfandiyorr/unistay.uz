import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { siteUpdate } from '@/lib/server/site-content';
import { extraCourses } from '@/lib/seed';
import type { NotReady } from '@/lib/shop-stats';
import { GET as usageGet } from '@/app/api/admin/usage/route';
import {
  APP_URL,
  OWNER_URL,
  account,
  call,
  finance,
  requisites,
  services,
  setCourse,
  start,
  stop,
  sure,
  type Person,
} from './commerce-app';

/* 🛒 «Sotuvga tayyor emas» ro'yxati va xarid bosqichlari: faqat administratorga, sababi aniq, tuzatilgach yo'qoladi. */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const run = APP_URL && OWNER_URL ? describe : describe.skip;
const OWN = extraCourses.find((c) => c.paid)!.id;

run('sotuvga tayyorlik (PostgreSQL)', () => {
  let admin: Person, buyer: Person, exec: Person;
  const ready = async () =>
    (await call(usageGet, admin, '/api/admin/usage?view=ready')).json.list as NotReady[];
  const row = async (id: string) => (await ready()).find((x) => x.id === id);
  beforeAll(async () => {
    await start('+finance,+services,+admin,+usage-stats,+courses,+staff-duties');
    admin = await account('Admin Sinov', 'admin');
    buyer = await account('Xaridor Sinov');
    exec = await account('Ijrochi Sinov', 'executor');
  });
  afterAll(stop);

  it('foydalanuvchi va mehmon ko‘ra olmaydi', async () => {
    expect((await call(usageGet, buyer, '/api/admin/usage?view=ready')).status).toBe(403);
    expect((await call(usageGet, null, '/api/admin/usage?view=ready')).status).toBe(401);
  });

  it('rekvizit, narx va yopiq bo‘lim — sabab bilan; tuzatilgach ro‘yxatdan chiqadi', async () => {
    expect((await row('pay'))?.stop.join()).toContain('rekvizit');
    expect((await row(OWN))?.stop.join()).toContain('narxi belgilanmagan');
    expect((await row('services'))?.stop).toHaveLength(1);
    // to'xtatadigan sabab ogohlantirishdan oldin turadi
    const list = await ready();
    expect(list[0].kind).toBe('shop');

    expect((await requisites(admin)).status).toBe(200);
    await setCourse(OWN, '500 000 so‘m');
    await siteUpdate({ 'serviceInfo/shown': true, 'serviceInfo/open': true });
    expect(await row('pay')).toBeUndefined();
    expect(await row('services')).toBeUndefined();
    expect((await row(OWN))?.stop || []).toEqual([]);
    // tekin kurs ro'yxatga kirmaydi
    expect(await row('tad-asoslari')).toBeUndefined();
  });

  it('ijrochisi bor, ulushi yo‘q xizmat — sotib bo‘lmaydi; ulush qo‘yilgach sabab yo‘qoladi', async () => {
    await siteUpdate({ 'serviceCatalog/taqdimot/exec': exec.id });
    expect((await row('taqdimot'))?.stop).toEqual(['ijrochi ulushi belgilanmagan']);
    const r = await finance(admin, {
      op: 'share',
      scope: 'platform',
      kind: 'service',
      ref: '',
      percent: 60,
      by: 'shared',
      from: '',
      reason: 'sinov kelishuvi',
      ...sure(admin),
    });
    expect(r.status, r.text).toBe(200);
    expect((await row('taqdimot'))?.stop || []).toEqual([]);
    // shartlari yozilmagani esa ogohlantirish bo'lib qoladi
    expect((await row('taqdimot'))?.warn).toContain('taklif muddati');
  });

  it('narxi kelishilmagan buyurtma ham «xaridni boshlagan» bo‘lib sanaladi, to‘langan emas', async () => {
    await siteUpdate({ 'serviceInfo/trial': false });
    const o = await services(buyer, 'me', {
      op: 'order',
      kind: 'taqdimot',
      title: 'Sinov ishi',
      text: 'O‘n slayd, mavzu: savdo tarixi',
    });
    expect(o.status, o.text).toBe(200);
    const { json } = await call(usageGet, admin, '/api/admin/usage?days=30');
    expect(json.shop.deals).toEqual({
      started: 1,
      claimed: 0,
      confirmed: 0,
      full: 0,
      result: 0,
    });
    expect(json.shop.visits).toBeNull();
    expect(json.shop.people).toEqual({ bought: 0, again: 0 });
  });
});
