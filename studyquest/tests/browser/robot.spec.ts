import { test, expect, type Browser, type Page } from '@playwright/test';

/* 🤖 Pastki o'ng burchakdagi robotcha: mehmon yozadi, kirgach matni joyida turadi; internet uzilsa ham bir marta
   yuboriladi; xabar «Bugungi ishlar»ga tushadi, javob egasiga robotchada ko'rinadi; test va xodim bo'limlarida
   robotcha yo'q; administrator o'chirsa hammadan yo'qoladi. */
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
