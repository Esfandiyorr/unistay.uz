import { test, expect, type Browser, type Page } from '@playwright/test';
import { cms, cmsReset } from './studio-helper';

/* 🤖 Pastki o'ng burchakdagi robotcha: mehmon yozadi, kirgach matni joyida turadi; internet uzilsa ham bir marta
   yuboriladi; xabar «Bugungi ishlar»ga tushadi, javob egasiga robotchada ko'rinadi; test va xodim bo'limlarida
   robotcha yo'q; administrator o'chirsa hammadan yo'qoladi; har dizaynda o'z qahramoni va ranglari;
   xohlagan odam o'zidan yashiradi va menyudan qaytaradi. */
const RUN = Date.now().toString(36).slice(-5);
const as = (page: Page, id: string) => page.request.post('/api/auth/demo', { data: { id } });
const setRobot = (page: Page, on: boolean) =>
  page.request.post('/api/platform', {
    data: { action: 'siteContacts', input: { op: 'robot', on } },
  });
async function person(browser: Browser, id: string, width = 1280, height = 844) {
  const c = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width, height },
  });
  const page = await c.newPage();
  if (id) await as(page, id);
  return page;
}
const fits = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const go = (page: Page, hash: string) => page.goto('/#' + hash, { waitUntil: 'domcontentloaded' });

test('a guest writes an idea, signs in with the text kept, sends it once and gets an answer back', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const [page, admin] = await Promise.all([
    person(browser, '', 360, 740),
    person(browser, 'demo-admin'),
  ]);
  await setRobot(admin, true);
  const robot = page.locator('.robot-fab');
  const panel = page.getByRole('dialog', { name: 'Taklif va shikoyatlar' });
  await go(page, 'services');
  await expect(robot).toBeVisible();
  // 📱 pastki menyuni ham, ekran chetini ham to'smaydi
  const fab = (await robot.boundingBox())!,
    menu = (await page.locator('.bottom-nav').boundingBox())!;
  expect(fab.y + fab.height).toBeLessThanOrEqual(menu.y);
  expect(fab.x + fab.width).toBeLessThanOrEqual(360);
  await robot.click();
  await expect(panel).toContainText('Xabaringizni sayt xodimlari o‘qiydi');
  const send = panel.getByRole('button', { name: 'Yuborish' });
  await expect(send).toBeDisabled();
  await panel.getByRole('button', { name: 'Kamchilik' }).click();
  const words = 'Buyurtma tugmasi sekin ' + RUN;
  await panel.getByLabel('Xabaringiz').fill(words);
  const box = (await panel.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(await fits(page)).toBe(true);
  let posts = 0;
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/api/lesson-questions')) posts++;
  });
  await send.click();
  // mehmon: xabar hali ketmagan, avval kirish so'raladi
  await expect(panel).toContainText('Yozganingiz saqlanib turadi');
  expect(posts).toBe(0);
  await as(page, 'demo-student');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(panel.getByLabel('Xabaringiz')).toHaveValue(words);
  await expect(panel.getByRole('button', { name: 'Kamchilik' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // o'zidan o'zi yuborilmaydi; internet uzilsa matn qoladi
  expect(posts).toBe(0);
  await page.context().setOffline(true);
  await send.click();
  await expect(panel.getByRole('alert')).toContainText('Matn saqlanib turibdi');
  await page.context().setOffline(false);
  await send.click();
  await expect(panel).toContainText('Rahmat, xabaringiz yetkazildi');
  await expect(panel.locator('.robot-say.is-me')).toHaveText(words);
  const items = (await (await page.request.get('/api/lesson-questions')).json()).items as {
    ref: string;
    last: string;
    kind?: string;
    about?: string;
  }[];
  const mine = items.filter((i) => i.last.includes(RUN));
  expect(mine).toHaveLength(1);
  expect(mine[0]).toMatchObject({ kind: 'bug', about: 'services' });

  // 🗂 administrator: «Bugungi ishlar»da ko'radi, sahifasini biladi va javob yozadi
  await go(admin, 'ishlar');
  await expect(admin.locator(`a[href="#savollar/${mine[0].ref}"]`).first()).toBeVisible();
  await go(admin, 'savollar/' + mine[0].ref);
  await expect(admin.getByRole('heading', { name: 'Kamchilik' })).toBeVisible();
  await expect(admin.getByRole('link', { name: 'Qaysi sahifadan yozilgan' })).toHaveAttribute(
    'href',
    '#services',
  );
  await admin.getByLabel('Javobingiz').fill('Tuzatdik, rahmat ' + RUN);
  await admin.getByRole('button', { name: 'Javob berish' }).click();
  await expect(admin.locator('.ask-msgs .is-staff')).toContainText(RUN);

  // javob egasiga robotchada ko'rinadi
  await go(page, 'home');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(robot.locator('em')).toHaveText(/\d/);
  await robot.click();
  await panel.getByRole('link', { name: /Sizga javob keldi/ }).click();
  await expect(panel).toHaveCount(0);
  await go(page, 'savollar/' + mine[0].ref);
  await expect(page.locator('.ask-msgs')).toContainText('Tuzatdik, rahmat ' + RUN);
  // yozishmaning o'zida robotcha javob maydonini to'smaydi
  await expect(robot).toHaveCount(0);
  await page.request.post('/api/lesson-questions', { data: { op: 'close', ref: mine[0].ref } });
  await page.context().close();
  await admin.context().close();
});

test('the robot speaks three languages, stays out of quizzes and staff pages, and the administrator removes it for everyone', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const [page, admin] = await Promise.all([
    person(browser, 'demo-student'),
    person(browser, 'demo-admin'),
  ]);
  await setRobot(admin, true);
  const robot = page.locator('.robot-fab');
  await go(page, 'home');
  await expect(robot).toBeVisible();
  // e'lonlar tugmasi bo'lsa — robotchaning ustida, bir-birini to'smaydi
  const chip = page.locator('.news-chip');
  if (await chip.count()) {
    const a = (await chip.boundingBox())!,
      b = (await robot.boundingBox())!;
    expect(a.y + a.height).toBeLessThanOrEqual(b.y);
  }
  // klaviatura: Enter ochadi, maydon tanlangan; Esc yopadi va tugmaga qaytadi
  await robot.focus();
  await page.keyboard.press('Enter');
  const panel = page.locator('.robot-panel');
  await expect(panel.getByLabel('Xabaringiz')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(robot).toBeFocused();
  for (const [lang, name] of [
    ['ru', 'Предложения и жалобы'],
    ['en', 'Ideas and complaints'],
    ['uz', 'Taklif va shikoyatlar'],
  ]) {
    await page.locator('.language-switch').first().selectOption(lang);
    await expect(robot).toHaveAccessibleName(name);
  }
  const quiz = (await (await page.request.get('/api/platform')).json()).quizzes[0].id;
  await go(page, 'quiz/' + quiz);
  await expect(page.locator('.app-shell[data-page="quiz"]')).toBeVisible();
  await expect(robot).toHaveCount(0);
  await go(page, 'course/restoran');
  await expect(robot).toBeVisible();
  await go(page, 'course/tad-asoslari/exam');
  await expect(robot).toHaveCount(0);

  // 🧑‍💼 o'chirish: Sayt boshqaruvi → Aloqa va jamoa → Robotcha. Foydalanuvchi o'chira olmaydi
  expect((await setRobot(page, false)).status()).toBe(403);
  await go(admin, 'admin/contacts');
  await expect(admin.locator('.robot-fab')).toHaveCount(0);
  await admin.getByRole('tab', { name: 'Robotcha' }).click();
  const box = admin.getByLabel('Robotchani saytda ko‘rsatish');
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(admin.locator('.toast').last()).toContainText('Saqlandi');
  await go(page, 'home');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('.app-main')).toBeVisible();
  await expect(robot).toHaveCount(0);
  await box.check();
  await expect(box).toBeChecked();
  await expect
    .poll(async () => (await (await page.request.get('/api/platform')).json()).robot)
    .toBe(true);
  await page.context().close();
  await admin.context().close();
});

test('every design has its own helper character, readable by day and night, a custom design takes its base', async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const [page, admin] = await Promise.all([
    person(browser, 'demo-student', 320, 640),
    person(browser, 'demo-admin'),
  ]);
  await setRobot(admin, true);
  await cmsReset(admin.request);
  const skins = (data: Record<string, string>) => admin.request.post('/api/skin', { data });
  /** yozuv va uning ostidagi fon nisbati: gradient bo'lsa — undagi eng yomon rang */
  const worst = () =>
    page.evaluate(() => {
      const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      const rgba = (c: string) => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = c;
        ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data];
      };
      const lum = (c: number[]) =>
        [0.2126, 0.7152, 0.0722].reduce((sum, k, i) => {
          const v = c[i] / 255;
          return sum + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        }, 0);
      const ratio = (a: number[], b: number[]) => {
        const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
        return (x + 0.05) / (y + 0.05);
      };
      const out: Record<string, number> = {};
      for (const [q, on] of [
        ['.robot-head h2', '.robot-head'],
        ['.robot-head p', '.robot-head'],
        ['.robot-head button', '.robot-head'],
        ['.robot-say', '.robot-say'],
        ['.robot-kinds [aria-pressed="true"]', '.robot-kinds [aria-pressed="true"]'],
        ['.robot-kinds [aria-pressed="false"]', '.robot-kinds [aria-pressed="false"]'],
      ]) {
        const back = getComputedStyle(document.querySelector(on)!),
          ink = rgba(getComputedStyle(document.querySelector(q)!).color);
        const solid = rgba(back.backgroundColor);
        // yarim shaffof naqsh (nuqta, chiziq) hisobga olinmaydi — faqat to'liq ranglar
        const tones = (back.backgroundImage.match(/rgba?\([^)]+\)/g) || [])
          .map(rgba)
          .filter((c) => c[3] === 255);
        if (solid[3] === 255) tones.push(solid);
        out[q] = tones.length ? Math.min(...tones.map((t) => ratio(ink, t))) : 0;
      }
      return out;
    });
  try {
    expect((await skins({ mode: 'all', access: 'all', default: 'asl' })).ok()).toBe(true);
    await cms(admin.request, { op: 'mode', mode: 'all' });
    // administrator «Komiks» va asl dizayn asosida o'z dizaynlarini yaratadi
    const own = new Map<string, string>();
    for (const base of ['comic', 'asl']) {
      type Made = { theme: { id: string; v: number; spec: unknown } };
      const made = await cms<Made>(admin.request, {
        op: 'theme.create',
        from: base,
        name: `Bizniki ${base} ${RUN}`,
      });
      const saved = await cms<Made>(admin.request, {
        op: 'theme.save',
        id: made.theme.id,
        v: made.theme.v,
        spec: made.theme.spec,
        access: { mode: 'all' },
      });
      await cms(admin.request, { op: 'theme.publish', id: saved.theme.id, v: saved.theme.v });
      own.set(made.theme.id, base);
    }
    const looks = new Set<string>();
    for (const skin of ['asl', 'daftar', 'campus', 'comic', 'notebook', 'voxel', ...own.keys()]) {
      const base = own.get(skin) || skin;
      expect((await page.request.put('/api/skin', { data: { skin } })).ok()).toBe(true);
      await page.goto('about:blank');
      await go(page, 'services');
      const fab = page.locator('.robot-fab');
      await expect(fab.locator(`[data-face="${base}"]`), skin).toBeVisible();
      const size = (await fab.boundingBox())!;
      expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(44);
      if (skin === base) looks.add(await fab.locator('.robot-avatar').innerHTML());
      await fab.click();
      const panel = page.getByRole('dialog', { name: 'Taklif va shikoyatlar' });
      await expect(panel.locator(`[data-face="${base}"]`)).toBeVisible();
      // odam qahramon o'zini robot deb tanishtirmaydi; kim o'qishi hamma joyda aytiladi
      await expect(panel.locator('.robot-say')).toContainText('xodimlarga yetkazaman');
      if (base === 'asl') await expect(panel).toContainText('robotchaman');
      else await expect(panel).not.toContainText('robotcha');
      await expect(panel).toContainText('Xabaringizni sayt xodimlari o‘qiydi');
      const box = (await panel.boundingBox())!;
      expect(box.x, skin).toBeGreaterThanOrEqual(0);
      expect(box.y, skin).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, skin).toBeLessThanOrEqual(320);
      expect(await fits(page), skin).toBe(true);
      for (const dark of [false, true]) {
        await page.evaluate((d) => document.documentElement.classList.toggle('dark', d), dark);
        // rang silliq almashadi — o'zgarish tugagach o'lchanadi
        await expect
          .poll(async () => Math.min(...Object.values(await worst())), {
            message: `${skin}, ${dark ? 'tun' : 'kun'}: ${JSON.stringify(await worst())}`,
          })
          .toBeGreaterThanOrEqual(4.5);
      }
    }
    // olti dizayn — olti xil qahramon
    expect(looks.size).toBe(6);
  } finally {
    await page.request.put('/api/skin', { data: { skin: 'asl' } });
    await skins({ mode: 'off', access: 'premium', default: 'asl' });
    await cmsReset(admin.request);
    await page.context().close();
    await admin.context().close();
  }
});

test('anyone hides the helper for themselves and brings it back from the menu, on a phone and on a computer', async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const [page, other, admin] = await Promise.all([
    person(browser, 'demo-student', 360, 740),
    person(browser, '', 1280, 900),
    person(browser, 'demo-admin'),
  ]);
  await setRobot(admin, true);
  const robot = page.locator('.robot-fab'),
    panel = page.locator('.robot-panel'),
    tool = page.getByRole('button', { name: 'Yordamchi', exact: true });
  // 📱 telefon: oynadan yashiriladi, yozib turgan matni yo'qolmaydi, qayta ochilganda ham yashirin qoladi
  await go(page, 'home');
  await robot.click();
  await panel.getByLabel('Xabaringiz').fill('Yarim yozilgan gap ' + RUN);
  await panel.getByRole('button', { name: 'Ekrandan yashirish' }).click();
  await expect(panel).toHaveCount(0);
  await expect(robot).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText('Yordamchi yashirildi');
  await page.getByRole('button', { name: 'Menyu', exact: true }).click();
  await expect(tool).toHaveAttribute('aria-pressed', 'false');
  expect((await tool.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await tool.click();
  await expect(tool).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.sidebar-scrim').click({ position: { x: 350, y: 300 } });
  await robot.click();
  await expect(panel.getByLabel('Xabaringiz')).toHaveValue('Yarim yozilgan gap ' + RUN);
  await panel.getByRole('button', { name: 'Ekrandan yashirish' }).click();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('.bottom-nav')).toBeVisible();
  await go(page, 'services');
  await expect(page.locator('.app-shell[data-page="services"]')).toBeVisible();
  await expect(robot).toHaveCount(0);

  // 💻 mehmon, kompyuter: faqat o'zida yashirilgan — boshqa odamda turibdi. Menyu chapda
  await go(other, 'services');
  const his = other.locator('.robot-fab'),
    his2 = other.getByRole('button', { name: 'Yordamchi', exact: true });
  await expect(his).toBeVisible();
  await expect(his2).toHaveAttribute('aria-pressed', 'true');
  await his2.click();
  await expect(his).toHaveCount(0);
  // ikkinchi oynasida ham darhol yashirinadi va qaytadi
  const twin = await other.context().newPage();
  await go(twin, 'services');
  await expect(twin.locator('.app-shell[data-page="services"]')).toBeVisible();
  await expect(twin.locator('.robot-fab')).toHaveCount(0);
  await his2.click();
  await expect(twin.locator('.robot-fab')).toBeVisible();
  await twin.close();
  // menyu tepada: yashirilgan bo'lsa «Yana» ichida turadi
  await his.click();
  await other.getByRole('button', { name: 'Ekrandan yashirish' }).click();
  await other.getByRole('button', { name: 'Menyuni tepaga o‘tkazish' }).click();
  await other.getByRole('button', { name: 'Yana', exact: true }).click();
  await his2.click();
  await expect(his).toBeVisible();
  expect(await fits(other)).toBe(true);

  // administrator hammadan olib tashlasa — menyudagi tugmacha ham yo'q
  await setRobot(admin, false);
  await other.reload({ waitUntil: 'domcontentloaded' });
  await expect(other.locator('.daftar-nav')).toBeVisible();
  await expect(his2).toHaveCount(0);
  await setRobot(admin, true);
  await Promise.all([page, other, admin].map((p) => p.context().close()));
});
