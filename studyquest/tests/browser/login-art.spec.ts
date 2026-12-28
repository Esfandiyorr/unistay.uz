import path from 'node:path';
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { expect, test, type Page } from '@playwright/test';

/* 🔑 Kirish oynasi: shakl keng ekranda bo'sh joyning o'rtasida va katta; rasmni administrator tanlaydi, yuklaydi va
   navbat bilan almashtiradi. Hammasi sinov (demo) ma'lumotida. */
const dir = path.join(__dirname, '..', 'artifacts', 'login-art');
mkdirSync(dir, { recursive: true });
const base = 'http://127.0.0.1:3200';
const art = (page: Page, data: object) =>
  page.request.post('/api/site/login-art', { data, headers: { Origin: base } });
/** Kirmagan odam ko'radigan oyna (qurilma xotirasi bo'sh). */
async function guest(page: Page) {
  await page.goto('about:blank');
  await page.goto('/#login', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.la-room')).toBeVisible();
  await expect(page.locator('.la-room[data-scene]')).toHaveCount(1);
}

test('administrator kirish rasmini almashtiradi, yuklaydi, navbatga qo‘yadi; kirmagan odam yangisini ko‘radi', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ baseURL: base, viewport: { width: 1280, height: 860 } });
  const a = await ctx.newPage();
  await a.request.post('/api/auth/demo', { data: { id: 'demo-admin' } });
  const out = await browser.newContext({ baseURL: base, viewport: { width: 1910, height: 911 } });
  const g = await out.newPage();
  const errors: string[] = [];
  for (const p of [a, g]) p.on('pageerror', (e) => errors.push(e.message));
  try {
    // odatdagi rasm; shakl bo'sh joyning o'rtasida va avvalgidan (298–416 px) katta
    await guest(g);
    await expect(g.locator('.la-room')).toHaveAttribute('data-scene', 'xona');
    const box = async () => (await g.locator('.la-asl .la-column').boundingBox())!;
    const b = await box();
    expect(b.width).toBeGreaterThan(480);
    expect(Math.abs(b.x + b.width / 2 - 1910 * 0.17)).toBeLessThan(12);
    expect(b.x + b.width).toBeLessThan(1910 * 0.335); // rasmdagi narsalarga tegmaydi
    expect(b.height).toBeLessThan(911);
    for (const [w, h] of [
      [1910, 911],
      [2560, 1300],
      [1366, 650],
      [390, 844],
    ]) {
      await g.setViewportSize({ width: w, height: h });
      expect(
        await g.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        String(w),
      ).toBe(true);
    }
    await g.setViewportSize({ width: 1910, height: 911 });

    // Sayt boshqaruvi → Kirish oynasi rasmi
    await a.goto('/#admin/site', { waitUntil: 'domcontentloaded' });
    await a.locator('.bo-card-btn').filter({ hasText: 'Kirish oynasi rasmi' }).click();
    const box2 = a.locator('.lar-admin');
    const card = (id: string) => box2.locator(`li[data-id="${id}"]`);
    await expect(card('xona')).toContainText('Hozir ko‘rinmoqda');
    await card('tog-tongi').getByRole('button', { name: 'Shu rasm tursin' }).click();
    await expect(card('tog-tongi')).toContainText('Hozir ko‘rinmoqda');
    await expect(card('xona')).not.toContainText('Hozir ko‘rinmoqda');
    await g.evaluate(() => localStorage.removeItem('sq-login-art'));
    await guest(g);
    await expect(g.locator('.la-room')).toHaveAttribute('data-scene', 'tog-tongi');

    // o'z rasmi: o'ng tomonda, telefon va kompyuterda ko'rib, saqlanadi — tanlanmaguncha saytga chiqmaydi
    await box2.getByRole('button', { name: /Yangi rasm yuklash/ }).click();
    const dlg = a.locator('dialog.ill-dialog[open]');
    await dlg.locator('input[type=file]').setInputFiles({
      name: 'sinov.png',
      mimeType: 'image/png',
      buffer: await sharp({
        create: { width: 1400, height: 900, channels: 3, background: '#2f6f8f' },
      })
        .png()
        .toBuffer(),
    });
    await dlg.getByLabel('Nomi').fill('Sinov rasmi');
    await dlg.getByRole('radio', { name: /O‘ng tomonda/ }).check();
    await expect(dlg.locator('.lar-frame')).toHaveCount(2);
    await dlg.getByRole('button', { name: 'Saqlash' }).click();
    await expect(dlg).toHaveCount(0);
    const mine = box2.locator('li').filter({ hasText: 'Sinov rasmi' });
    await expect(mine).toContainText('O‘ng tomonda');
    await expect(card('tog-tongi')).toContainText('Hozir ko‘rinmoqda');
    await mine.getByRole('button', { name: 'Shu rasm tursin' }).click();
    await expect(mine).toContainText('Hozir ko‘rinmoqda');
    // qurilmada eski rasm eslab qolingan bo'lsa ham yangisi keladi
    await guest(g);
    await expect(g.locator('.la-asl')).toHaveAttribute('data-layout', 'side');
    await expect
      .poll(() => g.locator('.la-room').evaluate((x) => (x as HTMLImageElement).naturalWidth))
      .toBeGreaterThan(0);
    const s = await box(),
      r = (await g.locator('.la-room').boundingBox())!;
    expect(s.x + s.width).toBeLessThan(r.x); // yozuv rasm ustiga chiqmaydi
    await g.screenshot({ path: path.join(dir, 'yuklangan.png') });

    // navbat bilan: keyingi sana ko'rinadi, rasmni navbatdan chiqarish mumkin
    await box2.getByRole('button', { name: 'Har hafta' }).click();
    await expect(box2.locator('.lar-next')).toContainText('Navbatda 4 ta rasm');
    await card('xona').getByLabel('Navbatda').click();
    await expect(box2.locator('.lar-next')).toContainText('Navbatda 3 ta rasm');
    for (const width of [1280, 390]) {
      await a.setViewportSize({ width, height: 860 });
      expect(
        await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        'admin ' + width,
      ).toBe(true);
      await box2.screenshot({ path: path.join(dir, `admin-${width}.png`) });
    }
    await mine.getByRole('button', { name: 'O‘chirish: Sinov rasmi' }).click();
    await dlg.getByRole('button', { name: 'O‘chirish', exact: true }).click();
    await expect(mine).toHaveCount(0);

    // server: administrator bo'lmagan odam ro'yxatni ham, o'zgartirishni ham ololmaydi
    expect((await g.request.get('/api/site/login-art?royxat=1')).status()).toBe(401);
    expect((await art(g, { op: 'show', id: 'xona' })).status()).toBe(401);
    await g.request.post('/api/auth/demo', { data: { id: 'demo-student' } });
    expect((await g.request.get('/api/site/login-art?royxat=1')).status()).toBe(403);
    expect((await art(g, { op: 'show', id: 'xona' })).status()).toBe(403);
    expect(errors).toEqual([]);
  } finally {
    await art(a, { op: 'rotate', id: 'xona', on: true });
    await art(a, { op: 'show', id: 'xona' });
    await ctx.close();
    await out.close();
  }
});
