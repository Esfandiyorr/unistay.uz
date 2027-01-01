import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';
import sharp from 'sharp';
import { expect, request, test, type Browser, type Locator, type Page } from '@playwright/test';
import { STANDALONE_PORT } from '../../playwright.standalone.config';
import { base32Decode, totp } from '../../lib/server/unistay/totp';
import { tashDay, tashTime } from '../../lib/commerce/time';
import { MODULES } from '../../lib/unistay/modules';
import { WORDMARK, WORDMARK_DARK } from '../../lib/wordmark';
import { dense, pdfPages } from '../fixtures/pdf';

/* 🐘 02-topshiriq qabul sinovi (brauzer): BO'SH bazadan ishga tushirish, Firebase/Vercel kalitlarisiz.
   Talaba kiradi → darsni ochadi → testga javob beradi → server TO'XTATILIB qayta ishga tushiriladi → talaba
   chiqib qayta kiradi va oldingi natijani ko'radi. Yopiq modulga to'g'ridan-to'g'ri so'rov ishlamaydi.
   Butun sinov davomida brauzer Google, Firebase yoki Vercel manzillariga bitta ham so'rov yubormaydi.
   03-topshiriq (ikkinchi sinov): sun'iy talabalar A va B — A boshqa talabaning bahosi, fayli va ma'lumotini
   ko'rmaydi; bekor qilingan seans qayta ishlamaydi; ruxsat xatosi yopiq maydonlarni ko'rsatmaydi.
   Sinov bazasi TOZALANADI. Ma'lumotlar sun'iy. */

const APP_URL = process.env.UNISTAY_TEST_DATABASE_URL;
const OWNER_URL = process.env.UNISTAY_TEST_MIGRATE_URL;
const MODE = process.env.UNISTAY_TEST_SERVER === 'dev' ? 'dev' : 'start';
const ROOT = path.resolve(__dirname, '../..');
const STANDALONE = path.join(ROOT, '.next/standalone');
const BASE = 'http://127.0.0.1:' + STANDALONE_PORT;
const LOGIN = 'qabul.talaba';
const PASSWORD = 'qabul-parol-' + crypto.randomBytes(4).toString('hex');
const FOREIGN = /google|gstatic|firebase|vercel/i;

test.skip(!APP_URL || !OWNER_URL, 'UNISTAY_TEST_DATABASE_URL va UNISTAY_TEST_MIGRATE_URL kerak');

const serverEnv = () => {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    NODE_ENV: MODE === 'start' ? 'production' : 'development',
    UNISTAY_BACKEND: 'postgres',
    DATABASE_URL: APP_URL,
    PLATFORM_ACCESS_SECRET: 'qabul-sinovi-' + crypto.randomBytes(16).toString('hex'),
    UNISTAY_FILES_DIR: path.join(ROOT, 'tests/artifacts/standalone-files'),
    PORT: String(STANDALONE_PORT),
    HOSTNAME: '127.0.0.1',
    NEXT_TELEMETRY_DISABLED: '1',
  };
  // Firebase/Vercel kalitlari ataylab berilmaydi
  return env;
};
const SECRET = serverEnv().PLATFORM_ACCESS_SECRET;

let server: ChildProcess | null = null;
let extraEnv: Record<string, string> = {};
/** Server chiqishining oxiri — sinov yiqilsa jurnalga chiqariladi (CI da sababni ko'rish uchun). */
let serverLog = '';
const remember = (d: Buffer) => (serverLog = (serverLog + d.toString('utf8')).slice(-8000));
const health = () =>
  fetch(BASE + '/api/health')
    .then((r) => r.ok)
    .catch(() => false);
async function startServer() {
  const env = { ...serverEnv(), PLATFORM_ACCESS_SECRET: SECRET, ...extraEnv };
  serverLog = '';
  const child =
    MODE === 'start'
      ? spawn(process.execPath, ['server.js'], {
          cwd: STANDALONE,
          env,
          detached: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      : spawn(
          'npx',
          ['next', 'dev', '--port', String(STANDALONE_PORT), '--hostname', '127.0.0.1'],
          {
            cwd: ROOT,
            env,
            detached: true,
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        );
  child.stdout?.on('data', remember);
  child.stderr?.on('data', remember);
  child.on('exit', (code, signal) => (serverLog += `\n[server to‘xtadi: ${code ?? signal}]`));
  server = child;
  const until = Date.now() + 180_000;
  while (Date.now() < until) {
    if (child.exitCode !== null || child.signalCode !== null)
      throw new Error('Server ishga tushmay to‘xtadi:\n' + serverLog);
    if (await health()) {
      // javob aynan YANGI jarayondan: bir oz kutib, u hali tirikligini tekshiramiz
      await new Promise((r) => setTimeout(r, 300));
      if (child.exitCode === null && child.signalCode === null) return;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('Server ishga tushmadi:\n' + serverLog);
}
async function stopServer() {
  const child = server;
  server = null;
  if (!child?.pid) return;
  const gone = new Promise<void>((r) =>
    child.exitCode !== null || child.signalCode !== null ? r() : child.once('exit', () => r()),
  );
  const wait = (ms: number) =>
    Promise.race([
      gone.then(() => true),
      new Promise<boolean>((r) => setTimeout(() => r(false), ms)),
    ]);
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {}
  if (!(await wait(15_000))) {
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {}
    await wait(5_000);
  }
  // port bo'shaguncha (eski jarayon javob bermay qolguncha)
  const until = Date.now() + 10_000;
  while (Date.now() < until && (await health())) await new Promise((r) => setTimeout(r, 200));
}
test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus && serverLog)
    console.log('--- server jurnali (oxiri) ---\n' + serverLog);
});

async function owner<T>(f: (c: pg.Client) => Promise<T>) {
  const c = new pg.Client({ connectionString: OWNER_URL });
  await c.connect();
  try {
    return await f(c);
  } finally {
    await c.end();
  }
}

test.beforeAll(async () => {
  test.setTimeout(240_000);
  if (MODE === 'start') {
    if (!fs.existsSync(path.join(STANDALONE, 'server.js')))
      throw new Error(
        'Avval: UNISTAY_BACKEND=postgres NEXT_OUTPUT=standalone npm run build (yoki UNISTAY_TEST_SERVER=dev)',
      );
    // Docker obrazidagi kabi: statik fayllar, public va migratsiyalar server.js yonida
    fs.cpSync(path.join(ROOT, '.next/static'), path.join(STANDALONE, '.next/static'), {
      recursive: true,
    });
    fs.cpSync(path.join(ROOT, 'public'), path.join(STANDALONE, 'public'), { recursive: true });
    fs.cpSync(path.join(ROOT, 'db'), path.join(STANDALONE, 'db'), { recursive: true });
  }
  // bo'sh baza → migratsiya (serverdagi kabi, CLI orqali)
  await owner(async (c) => {
    const t = await c.query(`select tablename from pg_tables where schemaname = 'public'`);
    for (const r of t.rows) await c.query(`drop table if exists "${r.tablename}" cascade`);
  });
  const migrated = spawnSync(process.execPath, ['scripts/unistay-migrate.mjs'], {
    cwd: ROOT,
    env: { PATH: process.env.PATH, NODE_ENV: 'test', UNISTAY_MIGRATE_DATABASE_URL: OWNER_URL },
    encoding: 'utf8',
  });
  expect(migrated.status, migrated.stderr).toBe(0);
  expect(migrated.stdout).toContain('0001_core.sql');
  // talabani serverdagi skript yaratadi (parol muhitdan, ekranga chiqmaydi)
  const made = spawnSync(
    process.execPath,
    [
      'scripts/unistay-user.mjs',
      '--login',
      LOGIN,
      '--name',
      'Qabul Sinovchi',
      '--role',
      'student',
      '--group',
      'AP-QABUL',
    ],
    {
      cwd: ROOT,
      env: { ...process.env, DATABASE_URL: APP_URL, UNISTAY_USER_PASSWORD: PASSWORD },
      encoding: 'utf8',
    },
  );
  expect(made.status, made.stderr).toBe(0);
  expect(made.stdout + made.stderr).not.toContain(PASSWORD);
  await startServer();
});
test.afterAll(async () => {
  await stopServer();
});

async function signIn(page: Page) {
  await page.goto('/#login');
  await page.locator('#us-login').fill(LOGIN);
  await page.locator('#us-password').fill(PASSWORD);
  await page.locator('button.la-submit').click();
  await expect(page.locator('aside.sidebar')).toBeVisible();
  await expect(page.getByText('Qabul', { exact: false }).first()).toBeVisible();
}

/** Mavzu testini to'liq to'g'ri ishlash: javoblar brauzerda yo'q — sinov ularni bazadan oladi. */
async function solveQuiz(page: Page, submit: string | RegExp) {
  const key = await owner(
    async (c) =>
      (
        await c.query(
          `select data from documents where collection = 'quizKeys' and id = 'entrepreneurship-check'`,
        )
      ).rows[0].data as {
        questions: {
          prompt: string;
          type: string;
          answer?: unknown;
          accepted?: string[];
        }[];
      },
  );
  await page.goto('/#quiz/entrepreneurship-check');
  await page.getByRole('button', { name: /Boshlash/ }).click();
  for (const q of key.questions) {
    const card = page.locator('.question-card').filter({ hasText: q.prompt });
    if (q.type === 'choice')
      await card.locator('label.answer-option', { hasText: String(q.answer) }).click();
    else if (q.type === 'boolean')
      await card
        .locator('label.answer-option', { hasText: q.answer ? /^To‘g‘ri$/ : /^Noto‘g‘ri$/ })
        .click();
    else if (q.type === 'short') await card.locator('input').fill(q.accepted![0]);
    else if (q.type === 'matching')
      for (const [pair, value] of Object.entries(q.answer as Record<string, string>))
        await card
          .locator('label.matching-row', { hasText: pair })
          .locator('select')
          .selectOption(value);
  }
  await page.getByRole('button', { name: submit }).click();
  await expect(page.locator('.quiz-result h2')).toHaveText('100%');
}

test('bo‘sh bazadan: kirish → dars → test → qayta ishga tushirish → natija saqlangan', async ({
  page,
}) => {
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));

  // Firebase kalitisiz: sayt ochiladi, mustaqil rejim, login-parol oynasi
  const guest = await (await page.request.get('/api/platform')).json();
  expect(guest.mode).toBe('standalone');
  expect(guest.enabledModules).toEqual([
    'auth',
    'account',
    'accounts',
    'signup',
    'course-groups',
    'course-access',
    'courses',
    'quizzes',
    'lesson-points',
    'ranking',
  ]);
  await page.goto('/#login');
  await expect(page.locator('[data-auth="standalone"]')).toBeVisible();
  await page.locator('#us-login').fill(LOGIN);
  await page.locator('#us-password').fill('notogri-parol-1');
  await page.locator('button.la-submit').click();
  await expect(page.locator('p.la-error')).toContainText('Login yoki parol noto‘g‘ri');

  await signIn(page);
  const cookie = (await page.context().cookies()).find((c) => c.name === 'us-session');
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict' });

  // menyu: faqat yoqilgan bo'limlar
  const nav = await page
    .locator('aside.sidebar nav a')
    .evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  expect(nav).toEqual(['#home', '#courses', '#badges']);

  // dars: 7-mavzu ochiladi, taqdimot serverdan (ruxsat cookie'si bilan) yuklanadi
  const lessonFile = page.waitForResponse(
    (r) => r.url().includes('/legacy/mavzu-7.html') && r.status() === 200,
  );
  await page.goto('/#lesson/m7');
  await lessonFile;
  await expect(page.locator('iframe[src*="mavzu-7.html"]')).toBeVisible();

  await solveQuiz(page, /Javoblarni topshirish/);

  // ⏹ server to'xtatiladi va qayta ishga tushiriladi
  await stopServer();
  expect(
    await fetch(BASE + '/api/health')
      .then(() => 'up')
      .catch(() => 'down'),
  ).toBe('down');
  await startServer();

  // seans saqlangan; chiqish va qayta kirish
  await page.goto('/#profile');
  await page
    .locator('.page-heading')
    .getByRole('button', { name: /Chiqish/ })
    .click();
  // chiqish serverda yakunlanganini kutamiz (kirish oynasi qaytadi), keyin eski ruxsat tekshiriladi
  await expect(page.locator('[data-auth="standalone"]')).toBeVisible();
  expect((await page.request.get('/api/platform?view=legacyLesson&lesson=m7')).status()).toBe(401);
  await signIn(page);
  await page.goto('/#quiz/entrepreneurship-check');
  await expect(page.locator('.attempt-history')).toContainText('100%');

  // yopiq modullar: menyuda yo'q, havola bilan — yopiq, API — 404
  await page.goto('/#arena');
  await expect(page.locator('.feature-closed')).toBeVisible();
  await page.goto('/#teacher');
  await expect(page.locator('.feature-closed')).toContainText('yoqilmagan');
  for (const url of [
    '/api/exam',
    '/api/admin-access',
    '/api/backup',
    '/api/site/news',
    '/api/platform?view=leaderboard',
    '/api/platform?view=staff',
    // 06: Premium dizaynlar — o'chiq holatda ro'yxatga olingan
    '/api/skin',
  ]) {
    const r = await page.request.get(url);
    expect(r.status(), url).toBe(404);
    expect((await r.json()).code, url).toBe('MODULE_DISABLED');
  }
  const action = await page.request.post('/api/platform', {
    data: { action: 'role', input: {} },
  });
  expect(action.status()).toBe(404);
  await page.goto('/#dizaynlar');
  await expect(page.locator('.feature-closed')).toContainText('yoqilmagan');
  expect(await page.evaluate(() => document.documentElement.dataset.skin || '')).toBe('');
  expect((await page.request.get('/poyga')).status()).toBe(404);

  // tashqi xizmatlarga birorta ham so'rov yo'q
  expect([...hosts].filter((h) => FOREIGN.test(h))).toEqual([]);
  expect([...hosts]).toEqual(['127.0.0.1:' + STANDALONE_PORT]);
});

/* ───────────── 03: akkauntlar va talaba maxfiyligi ───────────── */

const hex = () => crypto.randomBytes(5).toString('hex');
const A = { login: 'qabul.a', name: 'Sinov Talaba A', password: 'a-parol-' + hex() };
const B = { login: 'qabul.b', name: 'Sinov Talaba B', password: 'b-parol-' + hex() };
const T = { login: 'qabul.ustoz', name: 'Sinov Ustoz', password: 't-parol-' + hex() };
const ADMIN = { login: 'qabul.admin', name: 'Sinov Admin', password: 'admin-parol-' + hex() };
const PRIVATE_KEY = /"(password\w*|pin\w*|phone\w*|push\w*|secret\w*|token\w*)"\s*:/i;

function cli(args: string[], password?: string) {
  const r = spawnSync(process.execPath, ['scripts/unistay-user.mjs', ...args], {
    cwd: ROOT,
    env: {
      ...process.env,
      DATABASE_URL: APP_URL,
      ...(password ? { UNISTAY_USER_PASSWORD: password } : {}),
    },
    encoding: 'utf8',
  });
  expect(r.status, r.stderr).toBe(0);
  if (password) expect(r.stdout + r.stderr).not.toContain(password);
}

/** Brauzerning o'zidan (shu sahifa cookie'si bilan) so'rov — talaba qo'lda yuborishi mumkin bo'lgan narsa. */
async function call(page: Page, url: string, method = 'GET', body?: unknown) {
  return page.evaluate(
    async ([url, method, body]) => {
      const r = await fetch(url as string, {
        method: method as string,
        headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const text = await r.text();
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(text);
      } catch {}
      return { status: r.status, text, json };
    },
    [url, method, body] as const,
  );
}

async function signInAs(page: Page, who: { login: string; password: string }) {
  // faqat #belgi o'zgarsa sahifa qayta yuklanmaydi — xotiradagi eski hisob bilan qolib ketmasin
  await page.goto('about:blank');
  await page.goto('/#login');
  await page.locator('#us-login').fill(who.login);
  await page.locator('#us-password').fill(who.password);
  await page.locator('button.la-submit').click();
}

const userId = (login: string) =>
  owner(
    async (c) =>
      (await c.query('select id from users where login = $1', [login])).rows[0].id as string,
  );

/** Ruxsat xatosi: faqat umumiy xabar, boshqa odamning hech qanday maydoni yo'q. */
function deniedClean(r: { status: number; text: string; json: Record<string, unknown> }) {
  expect([403, 404]).toContain(r.status);
  expect(Object.keys(r.json).every((k) => k === 'error' || k === 'code')).toBe(true);
  for (const s of [B.login, B.name, A.login, A.name]) expect(r.text).not.toContain(s);
}

test('03: A va B — boshqa talabaning bahosi, fayli va ma’lumoti ko‘rinmaydi; seans bekor qilinadi', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  // yopiq fayllar moduli faqat shu sinovda yoqiladi (sukut bo'yicha o'chiq)
  extraEnv = { UNISTAY_MODULES: '+files' };
  await stopServer();
  await startServer();
  cli(['--login', T.login, '--name', T.name, '--role', 'teacher'], T.password);
  cli(['--login', T.login, '--assign-group', 'AP-A']);
  cli(['--login', ADMIN.login, '--name', ADMIN.name, '--role', 'admin'], ADMIN.password);
  cli(['--login', B.login, '--name', B.name, '--role', 'student', '--group', 'AP-B'], B.password);
  const bId = await userId(B.login);
  const hosts = new Set<string>();
  const watch = (p: Page) => p.on('request', (r) => hosts.add(new URL(r.url()).host));
  watch(page);

  // ── o'qituvchi: 2FA yoqilmaguncha talabalar ma'lumoti yo'q ──
  await signInAs(page, T);
  await expect(page.locator('aside.sidebar a[href="#hisoblar"]')).toBeVisible();
  await page.goto('/#hisoblar');
  await expect(page.locator('[data-accounts="mfa"]')).toBeVisible();
  const noMfa = await call(page, '/api/accounts');
  expect(noMfa.status).toBe(403);
  expect(noMfa.json.code).toBe('MFA_REQUIRED');
  expect(noMfa.json).not.toHaveProperty('students');

  // profil → ikki bosqichli kirishni sozlash (kodni sinov o'zi hisoblaydi — autentifikator ilova o'rnida)
  await page.goto('/#profile');
  const mfa = page.locator('[data-card="mfa"]');
  await mfa.getByRole('button', { name: 'Sozlash' }).click();
  await expect(mfa.locator('img.mfa-qr')).toBeVisible();
  const secret = base32Decode(
    ((await mfa.locator('[data-secret]').textContent()) || '').replace(/\s/g, ''),
  );
  await mfa.getByLabel('Ilovadagi kod').fill(totp(secret));
  await mfa.getByRole('button', { name: 'Yoqish' }).click();
  await expect(mfa.locator('[data-codes] li')).toHaveCount(10);
  const recovery = (await mfa.locator('[data-codes] code').allTextContents()).map((x) => x.trim());
  await mfa.getByRole('button', { name: 'Yozib oldim' }).click();
  await expect(mfa.locator('[data-mfa="on"]')).toContainText('10');

  // ── o'qituvchi talaba A ni yaratadi va bir martalik taklif havolasini oladi ──
  await page.goto('/#hisoblar');
  const create = page.locator('[data-card="create"]');
  await create.getByLabel('Ism va familiya').fill(A.name);
  await create.getByLabel('Login').fill(A.login);
  await create.getByLabel('Guruh').selectOption('AP-A');
  await create.getByRole('button', { name: /Yaratish/ }).click();
  const linkUrl = await page.locator('[data-link-url]').inputValue();
  expect(linkUrl).toMatch(/\/#taklif=[A-Za-z0-9_-]{20,}$/);
  // ro'yxatda faqat o'z guruhi: A bor, boshqa guruhdagi B yo'q
  await expect(page.locator(`[data-student="${A.login}"]`)).toBeVisible();
  await expect(page.locator(`[data-student="${B.login}"]`)).toHaveCount(0);
  const aId = await userId(A.login);

  // ── A havola orqali birinchi parolni qo'yadi va kiradi; kalit manzilda qolmaydi ──
  const aCtx = await browser.newContext();
  const pageA = await aCtx.newPage();
  watch(pageA);
  await pageA.goto(linkUrl);
  await expect(pageA.locator('[data-link="password"]')).toBeVisible();
  expect(pageA.url()).not.toContain('taklif=');
  await pageA.locator('#us-new').fill(A.password);
  await pageA.locator('#us-repeat').fill(A.password);
  await pageA.getByRole('button', { name: /Saqlash va kirish/ }).click();
  await expect(pageA.locator('aside.sidebar')).toBeVisible();
  await expect(pageA.locator('aside.sidebar a[href="#hisoblar"]')).toHaveCount(0);
  // havola ikkinchi marta ishlamaydi
  const again = await browser.newContext();
  const pageAgain = await again.newPage();
  await pageAgain.goto(linkUrl);
  await expect(pageAgain.locator('[data-link="bad"]')).toBeVisible();
  await again.close();

  // ── B fayl yuklaydi (faqat o'zi va o'z guruhi xodimi ko'radi) ──
  const bCtx = await browser.newContext();
  const pageB = await bCtx.newPage();
  watch(pageB);
  await signInAs(pageB, B);
  await expect(pageB.locator('aside.sidebar')).toBeVisible();
  const uploaded = await pageB.evaluate(async () => {
    const pdf = '%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n';
    const r = await fetch('/api/files?purpose=homework', {
      method: 'POST',
      body: new TextEncoder().encode(pdf),
    });
    return { status: r.status, json: await r.json() };
  });
  expect(uploaded.status, JSON.stringify(uploaded.json)).toBe(200);
  const fileId = uploaded.json.id as string;
  const bLink = await call(pageB, '/api/files?link=' + fileId);
  expect(bLink.status).toBe(200);
  const fileUrl = bLink.json.url as string;
  const own = await pageB.evaluate(async (u) => {
    const r = await fetch(u);
    return { status: r.status, type: r.headers.get('content-type') };
  }, fileUrl);
  expect(own).toEqual({ status: 200, type: 'application/pdf' });

  // ── A: boshqa talabaning bahosi, guruhi, fayli — yopiq; xato hech narsa oshkor qilmaydi ──
  deniedClean(await call(pageA, '/api/accounts?user=' + encodeURIComponent(bId)));
  deniedClean(await call(pageA, '/api/accounts?group=AP-B'));
  deniedClean(await call(pageA, '/api/accounts?view=deletion'));
  deniedClean(await call(pageA, '/api/files?link=' + fileId));
  const stolen = await call(pageA, fileUrl);
  expect(stolen.status).toBe(404);
  expect(stolen.text).not.toContain('%PDF');
  deniedClean(await call(pageA, '/api/accounts', 'POST', { action: 'link', userId: bId }));
  deniedClean(
    await call(pageA, '/api/accounts', 'POST', {
      action: 'group',
      userId: aId,
      group: 'AP-B',
      reason: 'o‘zim',
    }),
  );
  // buyurtmalar (14-topshiriq) hali yo'q — xizmatlar moduli yopiq
  expect((await call(pageA, '/api/platform?view=services')).status).toBe(404);
  // A ning platforma holatida boshqa talaba ham, yashirin maydon ham yo'q
  const state = await call(pageA, '/api/platform');
  expect(state.status).toBe(200);
  expect(state.text).not.toContain(B.login);
  expect(state.text).not.toContain(B.name);
  expect(state.text).not.toMatch(PRIVATE_KEY);
  // o'qituvchi ham boshqa guruh talabasining faylini ololmaydi
  deniedClean(await call(page, '/api/files?link=' + fileId));
  deniedClean(await call(page, '/api/accounts?user=' + encodeURIComponent(bId)));

  // ── reytingda ko'rinish — talabaning o'z tanlovi ──
  await pageA.goto('/#profile');
  await pageA.getByLabel('Platforma reytingida ko‘rinish').uncheck();
  await pageA
    .locator('form')
    .filter({ hasText: 'Ism va familiya' })
    .getByRole('button', { name: 'Saqlash' })
    .click();
  await expect
    .poll(async () => (await call(pageA, '/api/account')).json.rankingVisible)
    .toBe(false);

  // ── seanslar: ikkinchi qurilmadan chiqarish; bekor qilingan seans qayta ishlamaydi ──
  const a2Ctx = await browser.newContext();
  const pageA2 = await a2Ctx.newPage();
  await signInAs(pageA2, A);
  await expect(pageA2.locator('aside.sidebar')).toBeVisible();
  const a2Cookie = (await a2Ctx.cookies()).find((c) => c.name === 'us-session')!.value;
  await pageA.reload();
  const sessions = pageA.locator('[data-card="sessions"]');
  await expect(sessions.locator('li')).toHaveCount(2);
  await sessions.getByRole('button', { name: 'Boshqa qurilmalardan chiqish' }).click();
  await expect(sessions.locator('li')).toHaveCount(1);
  expect((await call(pageA2, '/api/account')).status).toBe(401);
  const replay = await request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { cookie: 'us-session=' + a2Cookie },
  });
  expect((await replay.get('/api/account')).status()).toBe(401);
  expect((await replay.get('/api/auth/sessions')).status()).toBe(401);
  await replay.dispose();
  await a2Ctx.close();

  // ── guruh almashsa o'qituvchining eski ruxsati darhol tugaydi; tuzatish sababi va mas'uli yoziladi ──
  await page.goto('/#hisoblar');
  await page
    .locator(`[data-student="${A.login}"]`)
    .getByRole('button', { name: 'Baholar' })
    .click();
  await expect(page.locator('[data-card="grades"]')).toContainText(A.name);
  const adminCtx = await browser.newContext();
  const pageAdmin = await adminCtx.newPage();
  watch(pageAdmin);
  await signInAs(pageAdmin, ADMIN);
  await expect(pageAdmin.locator('aside.sidebar')).toBeVisible();
  expect(
    (
      await call(pageAdmin, '/api/accounts', 'POST', {
        action: 'group',
        userId: aId,
        group: 'AP-B',
        reason: 'Sinov: guruh almashdi',
      })
    ).json.code,
  ).toBe('MFA_REQUIRED');
  const setup = await call(pageAdmin, '/api/auth/mfa', 'PUT');
  const adminSecret = base32Decode(setup.json.secret as string);
  expect(
    (await call(pageAdmin, '/api/auth/mfa', 'PATCH', { code: totp(adminSecret) })).status,
  ).toBe(200);
  const moved = await call(pageAdmin, '/api/accounts', 'POST', {
    action: 'group',
    userId: aId,
    group: 'AP-B',
    reason: 'Sinov: guruh almashdi',
  });
  expect(moved.status, moved.text).toBe(200);
  deniedClean(await call(page, '/api/accounts?user=' + encodeURIComponent(aId)));
  await page.reload();
  await expect(page.locator(`[data-student="${A.login}"]`)).toHaveCount(0);
  const fix = await owner(
    async (c) =>
      (await c.query('select field, reason, actor_id from corrections where user_id = $1', [aId]))
        .rows,
  );
  expect(fix).toEqual([
    { field: 'group', reason: 'Sinov: guruh almashdi', actor_id: await userId(ADMIN.login) },
  ]);
  await adminCtx.close();

  // ── CSRF: begona sayt nomidan yozish rad etiladi; HTTPS proksi (Caddy) orqali o'z sayti — o'tadi ──
  const evil = await page.request.post('/api/account', {
    headers: { origin: 'http://yomon.example' },
    data: { action: 'requestDeletion' },
  });
  expect(evil.status()).toBe(403);
  expect((await evil.json()).code).toBe('CSRF');
  const crossSite = await page.request.post('/api/auth/session', {
    headers: { 'sec-fetch-site': 'cross-site' },
    data: { login: A.login, password: A.password },
  });
  expect(crossSite.status()).toBe(403);
  const proxied = await page.request.post('/api/auth/session', {
    headers: {
      origin: 'https://127.0.0.1:' + STANDALONE_PORT,
      'x-forwarded-proto': 'https',
    },
    data: { login: A.login, password: 'notogri-parol-1' },
  });
  expect(proxied.status()).toBe(401);

  // ── chiqish: eski cookie qayta ishlamaydi ──
  const aCookie = (await aCtx.cookies()).find((c) => c.name === 'us-session')!.value;
  await pageA.goto('/#profile');
  await pageA
    .locator('.page-heading')
    .getByRole('button', { name: /Chiqish/ })
    .click();
  await expect(pageA.locator('[data-auth="standalone"]')).toBeVisible();
  const old = await request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { cookie: 'us-session=' + aCookie },
  });
  expect((await old.get('/api/account')).status()).toBe(401);
  await old.dispose();

  // ── o'qituvchi qayta kiradi: parol + zaxira kod (ikkinchi bosqich) ──
  await page.goto('/#profile');
  await page
    .locator('.page-heading')
    .getByRole('button', { name: /Chiqish/ })
    .click();
  await expect(page.locator('[data-auth="standalone"]')).toBeVisible();
  await signInAs(page, T);
  await expect(page.locator('form[data-step="mfa"]')).toBeVisible();
  expect((await call(page, '/api/account')).status).toBe(401);
  await page.locator('#us-code').fill(recovery[0]);
  await page.getByRole('button', { name: 'Tasdiqlash' }).click();
  await expect(page.locator('aside.sidebar a[href="#hisoblar"]')).toBeVisible();

  // ── parolni unutdim: pochta ulanmagan — aniq yo'l-yo'riq ──
  const guest = await browser.newContext();
  const pageGuest = await guest.newPage();
  await pageGuest.goto('/#login');
  await pageGuest.getByRole('button', { name: /Parolni unutdingizmi/ }).click();
  // xat va'da qilinmaydi: e-pochta maydoni ham, «Havola yuborish» ham yo'q
  await expect(pageGuest.locator('#us-forgot')).toHaveCount(0);
  await expect(pageGuest.locator('.la-page')).toContainText('administratorga murojaat qiling');
  await expect(pageGuest.locator('.la-contacts a[href^="/contact"]')).toBeVisible();
  expect((await call(pageGuest, '/api/auth/forgot', 'POST', { login: A.login })).status).toBe(503);
  await guest.close();

  // audit jurnalida ism, login va parol yo'q
  const audit = await owner(async (c) =>
    JSON.stringify((await c.query('select * from audit_log')).rows),
  );
  for (const s of [A.name, B.name, A.password, B.password, T.password, A.login, B.login])
    expect(audit).not.toContain(s);

  await aCtx.close();
  await bCtx.close();
  expect([...hosts].filter((h) => FOREIGN.test(h))).toEqual([]);
});

/* ───────────── 04: «Zaxiralar» sahifasi ───────────── */

const Z = { login: 'qabul.zaxira', name: 'Sinov Zaxirachi', password: 'z-parol-' + hex() };

test('04: zaxiralar — faqat admin, ishchi zaxira qiladi, yuklab olishda parol va 2FA qayta so‘raladi', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  const root = path.join(ROOT, 'tests/artifacts/standalone-backups');
  fs.rmSync(root, { recursive: true, force: true });
  const backupEnv = {
    UNISTAY_BACKUP_DIR: path.join(root, 'main'),
    UNISTAY_BACKUP_COPY_DIR: path.join(root, 'copy'),
    UNISTAY_BACKUP_PUBLIC_KEY: crypto
      .generateKeyPairSync('x25519')
      .publicKey.export({ format: 'der', type: 'spki' })
      .toString('base64'),
  };
  fs.mkdirSync(backupEnv.UNISTAY_BACKUP_DIR, { recursive: true });
  fs.mkdirSync(backupEnv.UNISTAY_BACKUP_COPY_DIR, { recursive: true });

  // modul sukut bo'yicha yopiq: to'g'ridan-to'g'ri API ham 404
  extraEnv = {};
  await stopServer();
  await startServer();
  cli(['--login', Z.login, '--name', Z.name, '--role', 'admin'], Z.password);
  await signInAs(page, Z);
  await expect(page.locator('aside.sidebar')).toBeVisible();
  await expect(page.locator('aside.sidebar a[href="#zaxiralar"]')).toHaveCount(0);
  const closed = await call(page, '/api/backups');
  expect(closed.status).toBe(404);
  expect(closed.json.code).toBe('MODULE_DISABLED');

  extraEnv = { UNISTAY_MODULES: '+backups', ...backupEnv };
  await stopServer();
  await startServer();
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));

  // talaba: menyuda yo'q, API 403, sahifa manzili ochilmaydi
  const sCtx = await browser.newContext();
  const pageS = await sCtx.newPage();
  await signInAs(pageS, { login: LOGIN, password: PASSWORD });
  await expect(pageS.locator('aside.sidebar')).toBeVisible();
  await expect(pageS.locator('aside.sidebar a[href="#zaxiralar"]')).toHaveCount(0);
  deniedClean(await call(pageS, '/api/backups'));
  deniedClean(await call(pageS, '/api/backups', 'POST', { action: 'run' }));
  await pageS.goto('/#zaxiralar');
  await expect(pageS.locator('[data-backups]')).toHaveCount(0);
  await sCtx.close();

  // admin 2FA siz: sahifa profilga yo'naltiradi (server qayta ishga tushdi — sahifa ham qayta yuklanadi)
  await page.goto('/#zaxiralar');
  await page.reload();
  await expect(page.locator('aside.sidebar a[href="#zaxiralar"]')).toBeVisible();
  await expect(page.locator('[data-backups="mfa"]')).toBeVisible();
  const setup = await call(page, '/api/auth/mfa', 'PUT');
  const secret = base32Decode(setup.json.secret as string);
  expect((await call(page, '/api/auth/mfa', 'PATCH', { code: totp(secret) })).status).toBe(200);
  await page.reload();
  const view = page.locator('[data-backups]');
  await expect(view).toHaveAttribute('data-backups', 'stale');
  await expect(page.locator('[data-card="settings"] li.is-ok').first()).toContainText(
    /ochiq kalit izi [0-9a-f]{16}/,
  );

  // «Hozir zaxiralash» → ishchi bajaradi (serverdagi kabi alohida jarayon)
  await page.getByRole('button', { name: 'Hozir zaxiralash' }).click();
  await expect(page.locator('[data-card="state"] [role="status"]')).toContainText('navbatga');
  const worker = spawn(process.execPath, ['scripts/unistay-worker.mjs'], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'production',
      DATABASE_URL: APP_URL,
      UNISTAY_FILES_DIR: serverEnv().UNISTAY_FILES_DIR,
      UNISTAY_WORKER_IDLE_MS: '1000',
      UNISTAY_BACKUP_TIME: '03:30',
      ...backupEnv,
    },
    detached: true,
    stdio: 'ignore',
  });
  // ishchi ishga tushganda bugungi (o'tib ketgan) kunlik zaxirani ham bajaradi — ikkalasi tugashini kutamiz
  const manual = page.locator('li[data-run="ok"]', { hasText: 'qo‘lda' });
  try {
    await expect
      .poll(
        async () => {
          await page.reload();
          await expect(view).toBeVisible();
          return [
            await view.getAttribute('data-backups'),
            await manual.count(),
            await page.getByRole('button', { name: 'Hozir zaxiralash' }).count(),
          ];
        },
        { timeout: 90_000, intervals: [1000, 2000] },
      )
      .toEqual(['ok', 1, 1]);
  } finally {
    try {
      process.kill(-worker.pid!, 'SIGTERM');
    } catch {}
  }
  await expect(page.locator('[data-fact="status"]')).toHaveText('to‘liq');
  await expect(page.locator('[data-fact="sources"]')).toContainText('hisoblar:');
  const item = page.locator('li[data-archive]').first();
  await expect(item).toContainText('2-joyda bor');
  const name = (await item.getAttribute('data-archive'))!;
  expect(name).toMatch(/^unistay-\d{8}-\d{6}\.usb2$/);
  const onDisk = fs.readFileSync(path.join(backupEnv.UNISTAY_BACKUP_DIR, name));
  expect(onDisk.subarray(0, 4).toString()).toBe('USB2');
  expect(onDisk.includes(Buffer.from(Z.login))).toBe(false); // shifrlangan
  expect((await (await page.request.get('/api/health')).json()).backup).toBe('ok');

  // yuklab olish: noto'g'ri parol — rad; to'g'ri parol + 2FA kodi — fayl baytma-bayt
  await item.getByRole('button', { name: 'Yuklab olish' }).click();
  const confirm = page.locator('form[data-confirm]');
  await confirm.locator('#bk-password').fill('notogri-parol');
  await confirm.locator('#bk-code').fill(totp(secret, Date.now() + 30_000));
  await confirm.getByRole('button', { name: 'Yuklab olish' }).click();
  await expect(confirm.locator('[role="alert"]')).toContainText('Parol noto‘g‘ri');
  await confirm.locator('#bk-password').fill(Z.password);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    confirm.getByRole('button', { name: 'Yuklab olish' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(name);
  expect(fs.readFileSync((await download.path())!).equals(onDisk)).toBe(true);
  await expect(confirm).toHaveCount(0);

  const audit = await owner(
    async (c) =>
      (
        await c.query(
          `select action, target, meta from audit_log where action like 'backup.%' order by id`,
        )
      ).rows,
  );
  expect(audit.map((a) => a.action)).toEqual([
    'backup.requested',
    'backup.download_denied',
    'backup.download',
  ]);
  expect(audit[2]).toMatchObject({ target: name, meta: { size: onDisk.length } });
  expect(JSON.stringify(audit)).not.toContain(Z.password);
  expect([...hosts].filter((h) => FOREIGN.test(h))).toEqual([]);
  extraEnv = {};
});

/* ───────────── 05: eski akkauntlar importi ───────────── */

const IM = { login: 'qabul.import', name: 'Sinov Importchi', password: 'i-parol-' + hex() };

test('05: import — modul yopiq/ochiq, ikki marta yuklash, nizolarni hal qilish, sinov, tasdiq, eski tarix, bekor qilish', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  // sun'iy eksport va reyestr (serverdagi kabi CLI bilan)
  const dir = path.join(ROOT, 'tests/artifacts/standalone-import');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const made = spawnSync(
    process.execPath,
    [
      'scripts/unistay-legacy-sample.mjs',
      path.join(dir, 'eksport.json.gz'),
      path.join(dir, 'reyestr.csv'),
      '--students',
      '24',
    ],
    { cwd: ROOT, encoding: 'utf8' },
  );
  expect(made.status, made.stderr).toBe(0);
  const exportFile = fs.readFileSync(path.join(dir, 'eksport.json.gz'));
  const csv = fs.readFileSync(path.join(dir, 'reyestr.csv'), 'utf8');
  // oxirgi reyestr qatori — oddiy talaba; u yangi tizimda allaqachon bor (parol bilan) — eski tarixini ko'radi
  const [sid, fullName, group] = csv.trim().split('\n').pop()!.split(',');
  const S = { login: sid, password: 's-parol-' + hex() };

  // modul sukut bo'yicha yopiq: menyuda yo'q, API (o'qish ham, yuklash ham) 404
  extraEnv = {};
  await stopServer();
  await startServer();
  cli(['--login', IM.login, '--name', IM.name, '--role', 'admin'], IM.password);
  cli(['--login', S.login, '--name', fullName, '--role', 'student', '--group', group], S.password);
  await signInAs(page, IM);
  await expect(page.locator('aside.sidebar')).toBeVisible();
  await expect(page.locator('aside.sidebar a[href="#import"]')).toHaveCount(0);
  for (const [url, method] of [
    ['/api/legacy-import', 'GET'],
    ['/api/legacy-import?mine=1', 'GET'],
    ['/api/legacy-import', 'POST'],
  ] as const) {
    const r = await call(
      page,
      url,
      method,
      method === 'POST' ? { action: 'plan', batch: 1 } : undefined,
    );
    expect(r.status).toBe(404);
    expect(r.json.code).toBe('MODULE_DISABLED');
  }
  // to'g'ridan-to'g'ri havola — «yoqilmagan», qidiruvda ham yo'q
  await page.goto('/#import');
  await expect(page.locator('.feature-closed')).toContainText('Bu bo‘lim hozircha yoqilmagan');
  await expect(page.locator('[data-import]')).toHaveCount(0);
  const search = page.locator('input[type="search"]').first();
  await search.fill('Import');
  await expect(page.locator('#search-results [role="option"]', { hasText: 'Import' })).toHaveCount(
    0,
  );
  await search.fill('');

  extraEnv = {
    UNISTAY_MODULES: '+legacy-import',
    UNISTAY_BACKUP_PUBLIC_KEY: crypto
      .generateKeyPairSync('x25519')
      .publicKey.export({ format: 'der', type: 'spki' })
      .toString('base64'),
  };
  await stopServer();
  await startServer();
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));

  // talaba: menyuda yo'q, administrator API si 403, o'z tarixi hali bo'sh
  const sCtx = await browser.newContext();
  const pageS = await sCtx.newPage();
  await signInAs(pageS, S);
  await expect(pageS.locator('aside.sidebar')).toBeVisible();
  await expect(pageS.locator('aside.sidebar a[href="#import"]')).toHaveCount(0);
  deniedClean(await call(pageS, '/api/legacy-import'));
  deniedClean(await call(pageS, '/api/legacy-import', 'POST', { action: 'registry', csv }));
  expect((await call(pageS, '/api/legacy-import?mine=1')).json).toEqual({ imported: false });
  await pageS.goto('/#import');
  await expect(pageS.locator('[data-import]')).toHaveCount(0);

  // admin: avval 2FA
  await page.goto('/#import');
  await page.reload();
  await expect(page.locator('[data-import="mfa"]')).toBeVisible();
  const setup = await call(page, '/api/auth/mfa', 'PUT');
  const secret = base32Decode(setup.json.secret as string);
  expect((await call(page, '/api/auth/mfa', 'PATCH', { code: totp(secret) })).status).toBe(200);
  const adminId = await userId(IM.login);
  const freshCode = async () => {
    await owner((c) => c.query('update user_mfa set last_step = 0 where user_id = $1', [adminId]));
    return totp(secret);
  };
  await page.reload();
  await expect(page.locator('[data-import="list"]')).toBeVisible();

  // reyestr va eksport fayli (bo'laklab yuklanadi); o'sha faylni ikkinchi marta — yangi partiya yo'q
  await page.locator('input[data-input="registry"]').setInputFiles({
    name: 'reyestr.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await expect(page.locator('[data-note]')).toContainText('Reyestr: 22 qator');
  const upload = () =>
    page.locator('input[data-input="export"]').setInputFiles({
      name: 'eksport.json.gz',
      mimeType: 'application/gzip',
      buffer: exportFile,
    });
  await upload();
  await expect(page.locator('[data-note]')).toContainText('Fayl qabul qilindi: №1 partiya');
  await expect(page.locator('[data-card="review"]')).toContainText('Importni tekshirish · №1');
  await expect(page.locator('[data-fact="sources"]')).toContainText('talabalar 24');
  await upload();
  await expect(page.locator('[data-note]')).toContainText('Bu fayl avval yuklangan — №1 partiya');
  await expect(page.locator('li[data-batch]')).toHaveCount(1);

  // ismdoshlar: ikkalasi nizo, har biri boshqa Student ID ga bog'lanadi (aralashmaydi)
  const twins = page.locator('li[data-outcome="conflict"]', { hasText: 'Sardor Ismdoshov' });
  await expect(twins).toHaveCount(2);
  const first = (await twins.first().locator('[data-link]').first().getAttribute('data-link'))!;
  await twins.first().locator(`[data-link="${first}"]`).click();
  await expect(twins).toHaveCount(1);
  const second = twins.first().locator('[data-link]:not([data-link="' + first + '"])');
  const secondId = (await second.getAttribute('data-link'))!;
  expect(secondId).not.toBe(first);
  await second.click();
  await expect(twins).toHaveCount(0);
  // umumiy ball yo'q / mos emas — reyestrdagi yagona nomzodga; bloklangan — o'tkazib yuborish
  for (const who of ['Bosh Ballov', 'Mos Kelmasov']) {
    const row = page.locator('li[data-actor]', { hasText: who });
    await expect(row).toContainText(/umumiy ball (yo‘q|mos emas)/);
    await row.locator('[data-link]').click();
    await expect(row).toHaveCount(0);
  }
  await page
    .locator('li[data-actor]', { hasText: 'Bloklangan Profilov' })
    .locator('[data-skip]')
    .click();
  // reyestrda yo'q — yangi hisob; mustaqil va faqat Google — o'tkazib yuborish
  const ghost = page.locator('li[data-actor]', { hasText: 'Notanish Reyestrsizov' });
  await ghost.getByPlaceholder('yangi login').fill('notanish.qabul');
  await ghost.getByRole('button', { name: 'Yangi hisob' }).click();
  await expect(ghost).toHaveCount(0);
  for (const who of ['Mustaqil Oquvchiyev', 'Faqat Google']) {
    await page.locator('li[data-actor]', { hasText: who }).locator('[data-skip]').click();
    await expect(page.locator('li[data-actor]', { hasText: who })).toHaveCount(0);
  }
  // qolgan nomzodlar — bir bosishda (tasdiqlanmagan profil hal qilinmay qoladi)
  await page.locator('[data-bulk="all"]').click();
  await expect(page.locator('li[data-actor]')).toHaveCount(1);
  await expect(page.locator('li[data-actor]')).toContainText('Kutayotgan Tasdiqsizov');
  await page.locator('[data-filter="all"]').click();
  await page.locator('[data-card="review"]').screenshot({ path: path.join(dir, 'review.png') });
  await page.locator('[data-filter="open"]').click();

  // yozuvsiz sinov
  await page.locator('[data-action="plan"]').click();
  const sum = (k: string) => page.locator(`[data-sum="${k}"] dd`);
  await expect(sum('old')).toHaveText('25');
  await expect(sum('pending')).toHaveText('1');
  await expect(sum('skip')).toHaveText('3');
  await expect(sum('create')).toHaveText('1');
  await expect(sum('final')).toHaveText('21');
  await expect(page.locator('[data-table="groups"] tbody tr')).toHaveCount(3);
  const legacyRows = () =>
    owner(async (c) =>
      Number((await c.query('select count(*) as n from legacy_accounts')).rows[0].n),
    );
  expect(await legacyRows()).toBe(0);

  // tasdiq: noto'g'ri parol — rad; to'g'ri parol + 2FA — yoziladi, solishtirish mos
  await page.locator('[data-action="apply"]').click();
  const form = page.locator('form[data-confirm="apply"]');
  await form.locator('#im-password').fill('notogri-parol');
  await form.locator('#im-code').fill(await freshCode());
  await form.getByRole('button', { name: 'Tasdiqlash' }).click();
  await expect(page.locator('[data-card="setup"] [data-note]')).toContainText('Parol noto‘g‘ri');
  expect(await legacyRows()).toBe(0);
  await form.locator('#im-password').fill(IM.password);
  await form.locator('#im-code').fill(await freshCode());
  await form.getByRole('button', { name: 'Tasdiqlash' }).click();
  await expect(page.locator('[data-result]')).toContainText('Yozildi: 21 hisob');
  await expect(page.locator('[data-card="report"] h2')).toHaveText('Solishtirish: hammasi mos');
  await expect(page.locator('[data-table="report"] tbody tr')).toHaveCount(3);
  await expect(page.locator('[data-table="report"] tbody tr.is-bad')).toHaveCount(0);
  expect(await legacyRows()).toBe(21);
  for (const card of ['plan', 'report'])
    await page.locator(`[data-card="${card}"]`).screenshot({ path: path.join(dir, `${card}.png`) });
  // telefonda: alohida oyna (o'lchamni o'zgartirish o'rtasida suratga olmaslik uchun)
  const phoneCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    storageState: await page.context().storageState(),
  });
  const phone = await phoneCtx.newPage();
  await phone.goto('/#import');
  await phone.locator('li[data-batch]').first().getByRole('button', { name: 'Ochish' }).click();
  await expect(phone.locator('[data-card="report"] h2')).toHaveText('Solishtirish: hammasi mos');
  expect(
    await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
  // qator ichidagi tugmalar kartadan chiqib ketmaydi
  expect(
    await phone.evaluate(() =>
      Array.from(document.querySelectorAll('.import-row')).every((row) => {
        const box = row.getBoundingClientRect();
        return Array.from(row.querySelectorAll('button, input')).every(
          (el) => el.getBoundingClientRect().right <= box.right + 0.5,
        );
      }),
    ),
  ).toBe(true);
  for (const card of ['review', 'plan'])
    await phone
      .locator(`[data-card="${card}"]`)
      .screenshot({ path: path.join(dir, `${card}-mobile.png`) });
  await phoneCtx.close();

  // talaba profilida eski tarix — yangi natijadan alohida
  await pageS.goto('/#profile');
  await pageS.reload();
  const legacy = pageS.locator('[data-card="legacy"]');
  await expect(legacy).toBeVisible();
  await expect(legacy).toContainText('Eski platformadagi tarix');
  await expect(legacy.locator('[data-fact="total"]')).not.toHaveText('');
  await expect(legacy.locator('[data-fact="xp"]')).toContainText('yangi 0');

  // bekor qilish: aynan shu partiya; bor hisob (talaba) qoladi, uning eski tarixi yo'qoladi
  await page.locator('[data-action="rollback"]').click();
  const rb = page.locator('form[data-confirm="rollback"]');
  await rb.locator('#im-password').fill(IM.password);
  await rb.locator('#im-code').fill(await freshCode());
  await rb.getByRole('button', { name: 'Bekor qilish' }).click();
  await expect(page.locator('[data-result]')).toContainText('Bekor qilindi: 21 hisob');
  await expect(page.locator('[data-fact="status"]')).toHaveText('bekor qilingan');
  expect(await legacyRows()).toBe(0);
  await pageS.reload();
  await expect(pageS.locator('aside.sidebar')).toBeVisible();
  await expect(pageS.locator('[data-card="legacy"]')).toHaveCount(0);
  expect((await call(pageS, '/api/legacy-import?mine=1')).json).toEqual({ imported: false });
  await sCtx.close();

  const audit = await owner(async (c) =>
    (
      await c.query(`select action from audit_log where action like 'import.%' order by id`)
    ).rows.map((r) => r.action as string),
  );
  for (const a of [
    'import.registry',
    'import.staged',
    'import.duplicate_upload',
    'import.decision',
    'import.bulk_confirm',
    'import.dry_run',
    'import.apply_denied',
    'import.approved',
    'import.applied',
    'import.rolled_back',
  ])
    expect(audit).toContain(a);
  expect([...hosts].filter((h) => FOREIGN.test(h))).toEqual([]);
  extraEnv = {};
});

/* ───────────── 10.1–10.3: «Dizayn va kontent» mustaqil serverda ───────────── */

const K = { login: 'qabul.kontent', name: 'Sinov Kontentchi', password: 'k-parol-' + hex() };
const KS = { login: 'qabul.oquvchi', name: 'Sinov Oquvchi', password: 'o-parol-' + hex() };

test('10.x: kontent — administrator matn va logotipni almashtiradi, server qayta ishga tushsa ham, baza o‘qilmasa ham sayt ishlaydi', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  page.setDefaultTimeout(20_000);
  // modul sukut bo'yicha yopiq: API 404, ochiq nashr bo'sh
  extraEnv = {};
  await stopServer();
  await startServer();
  cli(['--login', K.login, '--name', K.name, '--role', 'admin'], K.password);
  cli(
    ['--login', KS.login, '--name', KS.name, '--role', 'student', '--group', 'AP-KON'],
    KS.password,
  );
  await signInAs(page, K);
  await expect(page.locator('aside.sidebar')).toBeVisible();
  expect((await call(page, '/api/cms?view=state')).status).toBe(404);
  expect((await call(page, '/api/site/cms')).status).toBe(404);

  // bazada boshqa sinovlarning administratori ham bor: bosh administrator server sozlamasida aniq ko'rsatiladi
  const chief = { STUDYQUEST_ADMIN_UIDS: await userId(K.login) };
  extraEnv = { UNISTAY_MODULES: '+admin,+cms,+content,+skins', ...chief };
  await stopServer();
  await startServer();
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  // ikki bosqichli kirishsiz administratorga ham ochilmaydi
  await page.reload();
  expect((await call(page, '/api/cms?view=state')).status).toBe(403);
  const setup = await call(page, '/api/auth/mfa', 'PUT');
  const secret = base32Decode(setup.json.secret as string);
  expect((await call(page, '/api/auth/mfa', 'PATCH', { code: totp(secret) })).status).toBe(200);

  // vizual muharrir (haqiqiy yig'ilgan sayt): yozuv va logotip shu sahifaning o'zida almashtiriladi
  await page.goto('/#home');
  await page.reload();
  await page.locator('.sidebar nav').getByText('Saytni tahrirlash').click();
  const panel = page.getByRole('complementary', { name: 'Saytni tahrirlash' });
  await expect(panel.locator('.cv-hint')).toBeVisible();
  await page.locator('.sidebar a[href="#courses"]').click();
  await panel.locator('textarea').fill('Darslar olami');
  await page.locator('.sidebar .sq-brand img').first().click();
  const image = page.getByRole('dialog');
  await image.locator('input[type=file]').setInputFiles('tests/fixtures/white-bg.png');
  await image.getByRole('button', { name: 'Sahifada qo‘llash' }).click();
  await expect(panel).toContainText('1 ta matn o‘zgartirildi. 1 ta rasm almashtirildi.');
  await panel.getByRole('button', { name: 'Nashr qilish' }).click();
  const publish = page.getByRole('dialog', { name: 'Nashr qilish' });
  await publish.getByRole('button', { name: 'Nashr qilish (2)' }).click();
  await expect(publish).toBeHidden();
  await panel.getByRole('button', { name: 'Tahrirlashdan chiqish' }).click();
  await expect(panel).toHaveCount(0);

  // talaba: yopiq sinovda standart ko'rinish, API esa yopiq
  const ctx = await browser.newContext();
  const student = await ctx.newPage();
  student.on('request', (r) => hosts.add(new URL(r.url()).host));
  await signInAs(student, KS);
  const label = student.locator('.sidebar a[href="#courses"]');
  const logo = student.locator('.sidebar .sq-brand img').first();
  await expect(label).toHaveText('Kurslar');
  deniedClean(await call(student, '/api/cms?view=state'));
  deniedClean(await call(student, '/api/cms', 'POST', { op: 'mode', mode: 'all' }));

  // yana ikki tugma yozuvi va yangi dizayn — API orqali (muharrirda yuqorida sinaldi)
  const op = async (body: Record<string, unknown>) => {
    const r = await call(page, '/api/cms', 'POST', body);
    expect(r.status, r.text).toBe(200);
    return r.json;
  };
  const word = { kind: 'text', lang: 'uz', design: '*', expect: 0 };
  await op({
    op: 'draft',
    items: [
      { ...word, key: 'login.log-in-3.button', value: 'Saytga kirish' },
      { ...word, key: 'lesson.submit-answers.button', value: 'Ishni topshiraman' },
    ],
  });
  const drafts = (await call(page, '/api/cms?view=state')).json.drafts as {
    id: string;
    v: number;
  }[];
  await op({ op: 'publish', ids: drafts.map(({ id, v }) => ({ id, v, base: 0 })) });
  type Made = { theme: { id: string; v: number; spec: { colors: { light: { page: string } } } } };
  let { theme } = (await op({ op: 'theme.create', from: 'asl', name: 'Bahor' })) as Made;
  theme.spec.colors.light.page = '#eaf7ee';
  ({ theme } = (await op({
    op: 'theme.save',
    id: theme.id,
    v: theme.v,
    spec: theme.spec,
    access: { mode: 'all' },
  })) as Made);
  await op({ op: 'theme.publish', id: theme.id, v: theme.v });

  // hammaga ochiladi; server BUTUNLAY qayta ishga tushadi (yangi jarayon — xotirada hech narsa qolmaydi)
  await op({ op: 'mode', mode: 'all' });
  expect((await call(student, '/api/skin', 'PUT', { skin: theme.id })).status).toBe(200);
  await stopServer();
  await startServer();
  await student.reload();
  await expect(label).toHaveText('Darslar olami');
  await expect(logo).toHaveAttribute('src', /^\/api\/site\/img\//);
  expect(
    await logo.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth)),
  ).toBeGreaterThan(50);
  await label.click();
  await expect(student).toHaveURL(/#courses$/);

  // yangi dizayn va yangi yozuvlar ostida: chiqish, qayta kirish, dars, test va ball avvalgidek
  const design = () => student.evaluate(() => document.documentElement.dataset.design || '');
  await expect.poll(design).toBe(theme.id);
  await student.goto('/#profile');
  await student
    .locator('.page-heading')
    .getByRole('button', { name: /Chiqish/ })
    .click();
  await student.locator('#us-login').fill(KS.login);
  await student.locator('#us-password').fill(KS.password);
  await student.getByRole('button', { name: 'Saytga kirish' }).click();
  await expect(student.locator('aside.sidebar')).toBeVisible();
  await expect.poll(design).toBe(theme.id); // tanlov hisobda
  await student.goto('/#lesson/m7');
  await expect(student.locator('iframe[src*="mavzu-7.html"]')).toBeVisible();
  await solveQuiz(student, 'Ishni topshiraman');
  const uid = await userId(KS.login);
  const score = () =>
    owner(async (c) => ({
      attempts: Number(
        (await c.query('select count(*) from attempts where user_id = $1', [uid])).rows[0].count,
      ),
      points: (await c.query('select * from point_events where user_id = $1 order by id', [uid]))
        .rows,
    }));
  const earned = await score();
  expect(earned.attempts).toBe(1);
  expect(earned.points.length).toBeGreaterThan(0);

  // baza kontentni bermayapti va server ham yangi: oldin kirgan odamda oxirgi nashr, yangi kelganda standart
  // ko'rinish; kirish va darslar ishlayveradi
  await owner((c) => c.query('revoke select on cms_records from unistay_app'));
  try {
    await stopServer();
    await startServer();
    expect((await fetch(BASE + '/api/site/cms')).status).toBeGreaterThanOrEqual(500);
    await student.goto('/#home');
    await student.reload();
    await expect(label).toHaveText('Darslar olami');
    const guest = await browser.newContext();
    const fresh = await guest.newPage();
    await signInAs(fresh, KS);
    await expect(fresh.locator('.sidebar a[href="#courses"]')).toHaveText('Kurslar');
    await fresh.goto('/#courses');
    await expect(fresh.getByRole('heading', { level: 1 })).toBeVisible();
    await guest.close();
  } finally {
    await owner((c) => c.query('grant select on cms_records to unistay_app'));
  }

  // modulni o'chirish — darhol standart ko'rinish; yozuvlar o'chmaydi, qayta yoqilsa hammasi joyida
  extraEnv = { UNISTAY_MODULES: '+admin,+content,+skins', ...chief };
  await stopServer();
  await startServer();
  await student.goto('/#home');
  await student.reload();
  await expect(label).toHaveText('Kurslar');
  extraEnv = { UNISTAY_MODULES: '+admin,+cms,+content,+skins', ...chief };
  await stopServer();
  await startServer();
  await student.reload();
  await expect(label).toHaveText('Darslar olami');
  await expect.poll(design).toBe(theme.id);
  expect(await score()).toEqual(earned); // kontent bilan bog'liq hech bir amal ballga tegmagan
  await ctx.close();
  expect([...hosts].filter((h) => FOREIGN.test(h))).toEqual([]);
});

test('UZCLOUD: pastki qism, menyu joyi va «Bizning jamoa» — bazada saqlanadi, to‘lov ulanmaguncha obuna taklifi yo‘q', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  const KT = {
    login: 'qabul.jamoa.admin',
    name: 'Jamoa Administratori',
    password: 'jamoa-parol-' + crypto.randomBytes(4).toString('hex'),
  };
  cli(['--login', KT.login, '--name', KT.name, '--role', 'admin'], KT.password);
  const hosts = new Set<string>();
  // kontent moduli yopiq: havolalar va sahifalar ishlaydi, boshqaruv va yangiliklar havolasi yo'q
  extraEnv = {};
  await stopServer();
  await startServer();
  await page.goto('/team');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bizning jamoa');
  await expect(page.locator('.team-card')).toHaveCount(0);
  await signInAs(page, KT);
  const foot = page.locator('.site-footer');
  await expect(foot.getByRole('link', { name: 'Loyiha haqida' })).toBeVisible();
  await expect(foot.getByRole('link', { name: 'So‘nggi yangiliklar' })).toHaveCount(0);
  await expect(page.locator('.site-footer-hint')).toHaveCount(0);
  expect((await call(page, '/api/platform?view=siteContacts')).status).toBe(404);

  // modul yoqildi: administrator odam va tarmoq havolasini kiritadi
  extraEnv = {
    UNISTAY_MODULES: '+admin,+content',
    STUDYQUEST_ADMIN_UIDS: await userId(KT.login),
  };
  await stopServer();
  await startServer();
  await page.reload();
  const setup = await call(page, '/api/auth/mfa', 'PUT');
  const secret = base32Decode(setup.json.secret as string);
  expect((await call(page, '/api/auth/mfa', 'PATCH', { code: totp(secret) })).status).toBe(200);
  await page.goto('/#admin/contacts');
  await page.reload();
  const box = page.locator('.bo-contacts');
  await box.getByRole('button', { name: 'Odam qo‘shish' }).click();
  await box.getByLabel('Ism va familiya').fill('Namuna Birinchi');
  await box.getByLabel('Lavozimi', { exact: true }).fill('Dizayner');
  await box.locator('.team-form input[type=file]').setInputFiles('public/icon-192.png');
  await box.locator('.team-form').getByRole('button', { name: 'Saqlash' }).click();
  await expect(box.locator('.team-admin-list img')).toBeVisible();
  await box.getByRole('tab', { name: 'Aloqa va tarmoqlar' }).click();
  await box.getByLabel('Telegram').fill('@namuna_kanal');
  await box.getByRole('button', { name: 'Saqlash' }).click();
  await expect(page.locator('.toast').last()).toContainText('Saqlandi');
  // ✈️ menyudagi «Travel» tugmasi boshida o'chiq; yoqilsa administratorning menyusida darhol chiqadi
  await expect(page.locator('.side-foot .travel-link')).toHaveCount(0);
  await box.getByRole('tab', { name: 'Travel tugmasi' }).click();
  await box.getByLabel('Menyuda ko‘rsatish').check();
  await expect(page.locator('.side-foot .travel-link')).toBeVisible();

  // 🤖 xabar qabul qiladigan modul yoqilmagan — robotcha ham yo'q; keyingi ishga tushishda modul bilan chiqadi
  expect((await call(page, '/api/platform')).json.robot).toBe(false);
  extraEnv.UNISTAY_MODULES += ',+lesson-questions';

  // server qayta ishga tushsa ham mehmon hammasini ko'radi
  await stopServer();
  await startServer();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const guest = await ctx.newPage();
  guest.on('request', (r) => hosts.add(new URL(r.url()).host));
  await guest.goto('/team');
  await expect(guest.locator('.team-card h3')).toHaveText(['Namuna Birinchi']);
  await expect
    .poll(() =>
      guest.locator('.team-card img').evaluate((e) => (e as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(guest.locator('.site-footer-social a')).toHaveAttribute(
    'href',
    'https://t.me/namuna_kanal',
  );
  await guest.goto('/privacy');
  await expect(guest.locator('.legal-doc')).toContainText('UZCLOUD');
  await expect(guest.locator('.legal-doc')).not.toContainText('Firebase');

  // 🤖 mehmon robotchaga yozadi, yuborish uchun kiradi (kirish oynasida robotcha yo'q)
  const robot = guest.locator('.robot-fab');
  const panel = guest.getByRole('dialog', { name: 'Taklif va shikoyatlar' });
  await guest.goto('/#courses');
  await robot.click();
  await panel.getByLabel('Xabaringiz').fill('Tungi rejim o‘zi yonsin');
  await panel.getByRole('button', { name: 'Yuborish' }).click();
  await panel.getByRole('button', { name: 'Kirish', exact: true }).click();
  await expect(guest.locator('#us-login')).toBeVisible();
  await expect(robot).toHaveCount(0);
  await guest.locator('#us-login').fill(LOGIN);
  await guest.locator('#us-password').fill(PASSWORD);
  await guest.locator('button.la-submit').click();
  // yozgani joyida; yuborishni o'zi bosadi. Xabar bazaga bir marta tushadi, administrator sahifasi bilan ko'radi
  await expect(panel.getByLabel('Xabaringiz')).toHaveValue('Tungi rejim o‘zi yonsin');
  await panel.getByRole('button', { name: 'Yuborish' }).click();
  await expect(panel).toContainText('Rahmat, xabaringiz yetkazildi');
  await panel.getByRole('button', { name: 'Yopish' }).click();
  const inbox = await call(page, '/api/lesson-questions');
  expect(
    (inbox.json.items as { kind?: string; last: string; about?: string }[])
      .filter((i) => i.last === 'Tungi rejim o‘zi yonsin')
      .map((i) => [i.kind, i.about]),
  ).toEqual([['idea', 'courses']]);

  // foydalanuvchi: menyu chapda, tepaga ko'chadi va shunday qoladi; obuna taklifi chiqmaydi
  await expect(guest.locator('html')).toHaveAttribute('data-menu', 'side');
  await expect(guest.locator('.travel-link')).toHaveAttribute('href', 'https://travel.unistay.uz/');
  await expect(guest.locator('.site-footer-social a')).toHaveCount(1);
  await expect(guest.locator('.premium-side')).toHaveCount(0);
  await expect(guest.getByText('Obuna bo‘ling')).toHaveCount(0);
  // administrator o'chirsa — robotcha saytdan yo'qoladi
  const robotSwitch = (who: Page, on: boolean) =>
    call(who, '/api/platform', 'POST', { action: 'siteContacts', input: { op: 'robot', on } });
  expect((await robotSwitch(guest, false)).status).toBe(403);
  expect((await robotSwitch(page, false)).status).toBe(200);
  await guest.reload();
  await expect(guest.locator('.app-main')).toBeVisible();
  await expect(guest.locator('.site-footer-social a')).toHaveCount(1);
  await expect(robot).toHaveCount(0);
  await guest.getByRole('button', { name: 'Menyuni tepaga o‘tkazish' }).click();
  await guest.reload();
  await expect(guest.locator('.app-header nav a[href="#courses"]')).toBeVisible();
  await expect(guest.locator('aside.sidebar')).toHaveCount(0);
  expect((await call(guest, '/api/platform?view=siteContacts')).status).toBe(403);
  await ctx.close();
  expect([...hosts].filter((h) => FOREIGN.test(h))).toEqual([]);
});

test('UZCLOUD: o‘zi ro‘yxatdan o‘tish → kursda guruh tanlash → o‘qituvchi tasdiqlaydi', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  extraEnv = {};
  await stopServer();
  await startServer();
  const TJ = {
    login: 'qabul.guruh.ustoz',
    name: 'Guruh Ustozi',
    password: 'ustoz-parol-' + crypto.randomBytes(4).toString('hex'),
  };
  const NEW = {
    login: 'yangi.odam',
    password: 'yangi-parol-' + crypto.randomBytes(4).toString('hex'),
  };
  cli(['--login', TJ.login, '--name', TJ.name, '--role', 'teacher'], TJ.password);
  cli(['--login', TJ.login, '--assign-group', 'AP-JOIN']);
  // administrator «Kursdagi guruhlar» da belgilagan guruh
  await owner((c) =>
    c.query(
      `insert into groups (id, title, data)
       values ('AP-JOIN', 'AP-JOIN', '{"id":"AP-JOIN","title":"AP-JOIN","selectable":true}')
       on conflict (id) do update set data = groups.data || '{"selectable":true}'`,
    ),
  );

  // ── istalgan odam o'zi ro'yxatdan o'tadi va darhol kiradi ──
  const ctx = await browser.newContext();
  const user = await ctx.newPage();
  await user.goto('/#login');
  await user.getByRole('button', { name: 'Hisobingiz yo‘qmi? Ro‘yxatdan o‘ting' }).click();
  await user.locator('#us-first').fill('Yangi');
  await user.locator('#us-last').fill('Odam');
  await user.locator('#us-new-login').fill(NEW.login);
  await user.locator('#us-new-password').fill(NEW.password);
  // yozilgan parolni ko'rsatish tugmasi bilan tekshiriladi (ikkinchi marta yozish yo'q)
  await user.getByRole('button', { name: 'Parolni ko‘rsatish' }).click();
  await expect(user.locator('#us-new-password')).toHaveValue(NEW.password);
  await expect(user.locator('#us-new-password')).toHaveAttribute('type', 'text');
  await user.locator('button.la-submit').click();
  await expect(user.locator('aside.sidebar')).toBeVisible();
  expect((await ctx.cookies()).find((c) => c.name === 'us-session')).toMatchObject({
    httpOnly: true,
    sameSite: 'Strict',
  });

  // ── hali kurs o'qimaydi: bosh sahifada «0 ball» emas, boshlash mumkin bo'lgan kurs turadi ──
  const facts = user.locator('.stats-grid .stat-card');
  await expect(facts.filter({ hasText: 'Mavzu o‘qish mumkin' })).toHaveAttribute(
    'href',
    '#course/tad-asoslari',
  );
  await expect(facts.filter({ hasText: 'Umumiy ball' })).toHaveCount(0);

  // ── kurs: guruh tanlanmaguncha darslar yopiq; tanlagach — darhol ochiladi ──
  await user.goto('/#lesson/m7');
  const gate = user.locator('.course-gate');
  await expect(gate).toContainText('Kursni boshlash');
  await expect(gate.getByRole('button', { name: 'Guruhim yo‘q' })).toBeVisible();
  await gate.getByLabel('Guruhingiz').selectOption('AP-JOIN');
  const lessonFile = user.waitForResponse(
    (r) => r.url().includes('/legacy/mavzu-7.html') && r.status() === 200,
  );
  await gate.getByRole('button', { name: 'Guruh bilan boshlash' }).click();
  await lessonFile;
  await expect(user.locator('iframe[src*="mavzu-7.html"]')).toBeVisible();
  // so'rov o'qituvchida; foydalanuvchi hali guruhda emas
  await user.goto('/#course/tad-asoslari');
  await expect(user.locator('.course-gate-pending')).toContainText(
    'AP-JOIN guruhiga qo‘shilish so‘rovi',
  );
  expect((await call(user, '/api/course-group')).json).toMatchObject({
    group: '',
    entry: { ok: true, group: 'AP-JOIN' },
  });

  // ── o'qituvchi: 2FA yoqadi va «Hisoblar» da so'rovni tasdiqlaydi ──
  await signInAs(page, TJ);
  await expect(page.locator('aside.sidebar')).toBeVisible();
  await page.goto('/#profile');
  const mfa = page.locator('[data-card="mfa"]');
  await mfa.getByRole('button', { name: 'Sozlash' }).click();
  await expect(mfa.locator('img.mfa-qr')).toBeVisible();
  const secret = base32Decode(
    ((await mfa.locator('[data-secret]').textContent()) || '').replace(/\s/g, ''),
  );
  await mfa.getByLabel('Ilovadagi kod').fill(totp(secret));
  await mfa.getByRole('button', { name: 'Yoqish' }).click();
  await mfa.getByRole('button', { name: 'Yozib oldim' }).click();
  await page.goto('/#hisoblar');
  const requests = page.locator('[data-card="group-requests"]');
  await expect(requests).toContainText('Yangi Odam');
  await expect(requests).toContainText('AP-JOIN');
  await requests.getByRole('button', { name: 'Tasdiqlash' }).click();
  await expect(requests).toHaveCount(0);
  await expect(page.locator('[data-card="students"]')).toContainText('Yangi Odam');

  // ── foydalanuvchi endi guruhda: so'rov kartochkasi yo'q ──
  await user.reload();
  await expect(user.locator('.course-gate-pending')).toHaveCount(0);
  expect((await call(user, '/api/course-group')).json).toMatchObject({
    group: 'AP-JOIN',
    entry: { ok: true, via: 'student' },
  });
  await ctx.close();
});

test('UZCLOUD ball: o‘qituvchi mavzuni ochadi → slayd va test bali serverda → reyting va «Ballar»', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  extraEnv = {};
  await stopServer();
  await startServer();
  const pass = () => 'ball-parol-' + crypto.randomBytes(4).toString('hex');
  const TB = { login: 'ball.ustoz', name: 'Ball Ustozi', password: pass() };
  const A1 = { login: 'ball.bir', name: 'Birinchi Oquvchi', password: pass() };
  const A2 = { login: 'ball.ikki', name: 'Ikkinchi Oquvchi', password: pass() };
  const X1 = { login: 'ball.begona', name: 'Begona Oquvchi', password: pass() };
  cli(['--login', TB.login, '--name', TB.name, '--role', 'teacher'], TB.password);
  cli(['--login', TB.login, '--assign-group', 'AP-BALL']);
  for (const [who, group] of [
    [A1, 'AP-BALL'],
    [A2, 'AP-BALL'],
    [X1, 'AP-CHET'],
  ] as const)
    cli(
      ['--login', who.login, '--name', who.name, '--role', 'student', '--group', group],
      who.password,
    );
  const points = async (login: string) =>
    Number(
      (
        await owner((c) =>
          c.query(
            `select p.points from lesson_points p join users u on u.id = p.user_id
              where u.login = $1 and p.lesson_id = 'm1'`,
            [login],
          ),
        )
      ).rows[0]?.points ?? -1,
    );

  // ── o'qituvchi: 2FA → «Ballar» → 1-mavzuni ball uchun ochadi ──
  await signInAs(page, TB);
  await expect(page.locator('aside.sidebar a[href="#ballar"]')).toBeVisible();
  await page.goto('/#ballar');
  await expect(page.locator('[data-points="mfa"]')).toBeVisible();
  await page.goto('/#profile');
  const mfa = page.locator('[data-card="mfa"]');
  await mfa.getByRole('button', { name: 'Sozlash' }).click();
  await expect(mfa.locator('img.mfa-qr')).toBeVisible();
  const secret = base32Decode(
    ((await mfa.locator('[data-secret]').textContent()) || '').replace(/\s/g, ''),
  );
  await mfa.getByLabel('Ilovadagi kod').fill(totp(secret));
  await mfa.getByRole('button', { name: 'Yoqish' }).click();
  await mfa.getByRole('button', { name: 'Yozib oldim' }).click();
  await page.goto('/#ballar');
  const topicRow = page.locator('.topic-access li').filter({ hasText: 'Tadbirkorlik tafakkuri' });
  await topicRow.getByRole('button', { name: 'Hammaga ochiq' }).click();
  await expect(topicRow).toContainText('Ball beriladi');

  // ── o'quvchi: slaydlar va test ──
  const ctx = await browser.newContext();
  const user = await ctx.newPage();
  const outside = new Set<string>();
  user.on('request', (r) => outside.add(new URL(r.url()).host));
  await signInAs(user, A1);
  await expect(user.locator('aside.sidebar')).toBeVisible();
  await user.goto('/#lesson/m1');
  await expect(user.locator('.native-document > .inner')).toBeVisible();
  await expect.poll(() => points(A1.login)).toBe(1.7); // 1-slayd: 30 / 18
  for (let i = 0; i < 8; i++) await user.getByRole('button', { name: 'Keyingi' }).click();
  await expect.poll(() => points(A1.login)).toBeGreaterThanOrEqual(15); // 9 ta slayd
  const select = user.locator('.reader-controls').getByRole('combobox');
  await select.selectOption(String((await select.locator('option').count()) - 1)); // 10-slayd
  const bank = (
    (await (await user.request.get('/legacy/quiz/m1.json')).json()) as {
      questions: { q: string; a: string[]; c: number }[];
    }
  ).questions;
  const norm = (v: string) =>
    v
      .replace(/['‘’ʻʼ`´]/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  await user.locator('.native-document #qtGo').click();
  await user
    .locator('.native-dialog')
    .getByRole('button', { name: 'Davom etish', exact: true })
    .click();
  const boxes = user.locator('.native-document .qbox');
  await expect(boxes).toHaveCount(15);
  const reply = async (n: number, right: boolean) => {
    const box = boxes.nth(n);
    const text = norm(await box.locator('.q').innerText());
    const q = bank.find((x) => text.endsWith(norm(x.q)))!;
    expect(q, text).toBeTruthy();
    const labels = (await box.locator('button.opt').allInnerTexts()).map(norm);
    const at = labels.findIndex((l) => l.endsWith(norm(q.a[q.c])));
    await box
      .locator('button.opt')
      .nth(right ? at : (at + 1) % labels.length)
      .click();
    await expect(box.locator('.fb')).toContainText(right ? 'To‘g‘ri' : 'Noto‘g‘ri');
  };
  await reply(0, true);
  await reply(1, true);
  await reply(2, false);
  // 10 slayd (16,7) + 2 to'g'ri javob (6,7) + bir necha soniya vaqt; noto'g'ri javob ball bermaydi
  await expect.poll(() => points(A1.login)).toBeGreaterThanOrEqual(23.3);
  expect(await points(A1.login)).toBeLessThan(24);

  // ── sahifa yangilansa: test javoblari va ball joyida, server qayta ishga tushsa ham ──
  const before = await points(A1.login);
  await stopServer();
  await startServer();
  await user.reload();
  await expect(user.locator('.native-document > .inner')).toBeVisible();
  await select.selectOption(String((await select.locator('option').count()) - 1));
  await expect(boxes).toHaveCount(15); // boshlangan test davom etadi
  await expect(user.locator('.native-document .qbox .fb').first()).toContainText('To‘g‘ri');
  expect(await points(A1.login)).toBeGreaterThanOrEqual(before);

  // ── kurs sahifasi va reyting ──
  await user.goto('/#course/tad-asoslari/ranking');
  const board = user.locator('.rk-page');
  await expect(board).toContainText(A1.name);
  await expect(board).toContainText(A2.name);
  await expect(board).not.toContainText(X1.name);

  // ── bitta kompyuterda ikkinchi odam: birinchisining testi va bali aralashmaydi ──
  await user.goto('/#profile');
  await user
    .locator('.page-heading')
    .getByRole('button', { name: /Chiqish/ })
    .click();
  await expect(user.locator('[data-auth="standalone"]')).toBeVisible();
  await signInAs(user, A2);
  await expect(user.locator('aside.sidebar')).toBeVisible();
  await user.goto('/#lesson/m1');
  await expect(user.locator('.native-document > .inner')).toBeVisible();
  await expect.poll(() => points(A2.login)).toBe(1.7);
  await select.selectOption(String((await select.locator('option').count()) - 1));
  await expect(user.locator('.native-document #qtGo')).toBeVisible(); // yangi test, begona javoblarsiz

  // ── o'qituvchi natijani ko'radi va amaliy baho qo'yadi ──
  const table = page.locator('[data-card="points"]');
  await table.getByRole('button', { name: 'Yangilash' }).click();
  const line = table.locator('tr').filter({ hasText: A1.name });
  await expect(line).toContainText('10 / 18');
  await expect(table).not.toContainText(X1.name);
  await line.getByLabel(/amaliy baho/).selectOption('5');
  await expect(line.locator('b')).toHaveText(/^3[34]/); // 23,x + 10
  await ctx.close();
  expect([...outside].filter((h) => FOREIGN.test(h))).toEqual([]);
});

/** Administrator kutubxonaga bitta ochiq (kirganlar uchun) kitob qo'yadi. */
async function addBook(page: Page, title: string) {
  await page.evaluate(
    async ([b64, title]) => {
      const send = async (body: FormData) => {
        const r = await fetch('/api/site/library', { method: 'POST', body }),
          v = await r.json();
        if (!r.ok) throw new Error(v.error);
        return v as { id: string; up?: string };
      };
      const act = (input: unknown) => {
        const f = new FormData();
        f.set('input', JSON.stringify(input));
        return send(f);
      };
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const begun = await act({
        op: 'add',
        kind: 'textbook',
        h: title,
        access: 'signed',
        rights: 'own',
        state: 'published',
        upload: { size: bytes.length, pages: 3 },
      });
      const part = new FormData();
      part.set('book', begun.id);
      part.set('n', '0');
      part.set('up', begun.up || '');
      part.set('chunk', new Blob([bytes]), 'part.bin');
      await send(part);
      await act({ op: 'finish', id: begun.id });
    },
    [fs.readFileSync('tests/fixtures/book.pdf').toString('base64'), title] as const,
  );
}

test('UZCLOUD 11: guruhsiz odam xizmat, kitob va darsni ochadi; sonlar jamlanadi; bitta bo‘lim ishlamasa qolgani ochiladi', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  const pass = () => 'yol-parol-' + crypto.randomBytes(4).toString('hex');
  const KS = { login: 'yol.admin', name: 'Yol Admini', password: pass() };
  const TS = { login: 'yol.ustoz', name: 'Yol Ustozi', password: pass() };
  const NEW = { login: 'yol.odam', password: pass() };
  cli(['--login', KS.login, '--name', KS.name, '--role', 'admin'], KS.password);
  cli(['--login', TS.login, '--name', TS.name, '--role', 'teacher'], TS.password);
  const chief = await userId(KS.login);
  const env = (extra: string) => ({
    UNISTAY_MODULES: '+admin,+library,+services' + extra,
    STUDYQUEST_ADMIN_UIDS: chief,
  });
  extraEnv = env(',+usage-stats');
  await stopServer();
  await startServer();
  const counts = async () =>
    Object.fromEntries(
      // tashriflar soni alohida: sekin mashinada administratorning kirish sahifasi ham mehmon tashrifi bo'ladi
      (
        await owner((c) =>
          c.query(`select path, step, kind, n from usage_counts
                    where not (path = 'shop' and step = 'visit') order by 1, 2, 3`),
        )
      ).rows.map((r) => [`${r.path}.${r.step}${r.kind === 'error' ? '!' : ''}`, r.n]),
    );

  // ── administrator: xizmat ochadi va bitta kitob qo'yadi ──
  await signInAs(page, KS);
  await expect(page.locator('aside.sidebar')).toBeVisible();
  const setup = await call(page, '/api/auth/mfa', 'PUT');
  const secret = base32Decode(setup.json.secret as string);
  expect((await call(page, '/api/auth/mfa', 'PATCH', { code: totp(secret) })).status).toBe(200);
  for (const input of [
    { op: 'show', shown: true },
    { op: 'launch', open: true },
  ])
    expect((await call(page, '/api/services', 'POST', { scope: 'admin', input })).status).toBe(200);
  await addBook(page, 'Yo‘l kitobi');
  // xodimning o'zi bo'limlarni ochsa sanalmaydi
  await page.goto('/#library');
  await expect(page.getByText('Yo‘l kitobi').first()).toBeVisible();

  // ── yangi odam: ro'yxatdan o'tishda ham, kirganda ham guruh so'ralmaydi ──
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const user = await ctx.newPage();
  await user.goto('/#login');
  await user.getByRole('button', { name: 'Hisobingiz yo‘qmi? Ro‘yxatdan o‘ting' }).click();
  await expect(user.locator('[data-auth="standalone"] select')).toHaveCount(0);
  await expect(user.locator('[data-auth="standalone"]')).not.toContainText(
    /talaba|guruhingizni tanlang/i,
  );
  await user.locator('#us-first').fill('Namuna');
  await user.locator('#us-last').fill('Yolchi');
  await user.locator('#us-new-login').fill(NEW.login);
  await user.locator('#us-new-password').fill(NEW.password);
  await user.locator('button.la-submit').click();
  await expect(user.locator('.app-header, .topbar').first()).toBeVisible();
  await expect(user.locator('main h1').first()).toBeVisible();
  await expect(user.locator('main')).not.toContainText(/talaba/i);

  // ── kursga yozilmasdan: xizmat buyurtmasi va kitob ──
  await user.goto('/#services');
  await user.locator('.svc-card').filter({ hasText: 'Taqdimot' }).first().click();
  const form = user.getByRole('dialog', { name: /Taqdimot/ });
  await form.getByLabel('Mavzu yoki ish nomi').fill('Namuna mavzu');
  await form.getByLabel(/Nima kerak/).fill('Sinov uchun yozilgan namuna matn, 12 ta slayd');
  await form.getByRole('button', { name: /Taklif so‘rash/ }).click();
  await expect.poll(() => new URL(user.url()).hash).toBe('#services/mine');
  await user.goto('/#library');
  await user.getByText('Yo‘l kitobi').first().click();
  await expect.poll(() => new URL(user.url()).hash).toMatch(/^#library\/[^/]+$/);
  await user.goto('/' + new URL(user.url()).hash.replace('#library/', '#library/read/'));
  await expect(user.locator('canvas').first()).toBeVisible();

  // ── kurs: «Guruhim yo'q» bilan ham dars darhol ochiladi ──
  await user.goto('/#courses');
  await expect(user.locator('main a[href^="#course/"], main .course-card').first()).toBeVisible();
  await user.goto('/#course/tad-asoslari');
  await expect(user.locator('main h1').first()).toBeVisible();
  await user.goto('/#lesson/m1');
  await user.locator('.course-gate').getByRole('button', { name: 'Guruhim yo‘q' }).click();
  await expect(user.locator('.native-document > .inner')).toBeVisible();
  const whole = {
    'book.done': 1,
    'book.look': 1,
    'book.pick': 1,
    'book.read': 1,
    'lesson.done': 1,
    'lesson.look': 1,
    'lesson.open': 1,
    'lesson.pick': 1,
    'service.done': 1,
    'service.fill': 1,
    'service.look': 1,
    'service.pick': 1,
    'shop.buy': 1,
    'shop.join': 1,
    'shop.view': 1,
  };
  await expect.poll(counts, { timeout: 15_000 }).toEqual(whole);
  // sahifa yangilansa — o'sha tashrif, son o'zgarmaydi
  await user.goto('/#library');
  await user.reload();
  await expect(user.getByText('Yo‘l kitobi').first()).toBeVisible();

  // ── yangi oyna — yangi tashrif: xizmatni tanladi, lekin buyurtma bermadi ──
  const again = await ctx.newPage();
  await again.goto('/#services');
  await again.locator('.svc-card').filter({ hasText: 'Taqdimot' }).first().click();
  await expect(again.getByRole('dialog', { name: /Taqdimot/ })).toBeVisible();
  await expect
    .poll(counts, { timeout: 15_000 })
    .toEqual({ ...whole, 'service.look': 2, 'service.pick': 2, 'shop.view': 2 });

  // ── bitta bo'limning fayli kelmadi: faqat o'sha joyda xabar, menyu va qolgan sahifa ishlaydi ──
  const poor = await ctx.newPage();
  await poor.goto('/#home');
  await expect(poor.locator('main h1').first()).toBeVisible();
  await poor.waitForTimeout(1500); // bosh sahifaning o‘z bo‘laklari kelib bo‘lsin
  await poor.route('**/_next/static/chunks/**', (r) => r.abort());
  await poor.evaluate(() => (location.hash = 'library'));
  await expect(poor.getByTestId('part-failed')).toContainText('Bu bo‘lim yuklanmadi');
  await poor.evaluate(() => (location.hash = 'home'));
  await expect(poor.locator('main h1').first()).toBeVisible();
  await expect(poor.getByTestId('part-failed')).toHaveCount(0);
  await poor.unroute('**/_next/static/chunks/**');
  await poor.evaluate(() => (location.hash = 'library'));
  const book = poor.getByText('Yo‘l kitobi').first();
  // bo'lim o'zi ham qayta urinadi: tugma ko'rinib turgan bo'lsagina bosiladi
  await expect(async () => {
    const retry = poor.getByRole('button', { name: 'Qayta urinish' });
    if (await retry.isVisible()) await retry.click({ timeout: 1000 }).catch(() => {});
    await expect(book).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 40_000 });
  await expect.poll(async () => (await counts())['book.look!'], { timeout: 15_000 }).toBe(1);

  // ── administrator: sonlar sahifasi; o'qituvchi va foydalanuvchiga yopiq ──
  await page.goto('/#admin/usage');
  const stats = page.getByTestId('usage-stats');
  const service = stats.locator('[data-path="service"]');
  await expect(service.getByTestId('started')).toHaveText('2');
  await expect(service.getByTestId('finished')).toContainText('1');
  await expect(service.locator('[data-step="pick"]')).toContainText('1 tasi shu yerda to‘xtagan');
  await expect(stats.locator('[data-path="book"] .us-errors')).toContainText('Texnik xato');
  await expect(stats.locator('[data-path="lesson"]').getByTestId('finished')).toContainText('100%');
  expect((await call(user, '/api/admin/usage')).status).toBe(403);
  const tctx = await browser.newContext();
  const teacher = await tctx.newPage();
  await signInAs(teacher, TS);
  await expect(teacher.locator('aside.sidebar')).toBeVisible();
  expect((await call(teacher, '/api/admin/usage')).status).toBe(403);
  await tctx.close();

  // ── modul o'chiq: kartochka, manzil va API yopiq, brauzer ham hech narsa yubormaydi ──
  extraEnv = env('');
  await stopServer();
  await startServer();
  const posted: string[] = [];
  const calm = await ctx.newPage();
  calm.on('request', (r) => posted.push(new URL(r.url()).pathname));
  await calm.goto('/#library');
  await expect(calm.getByText('Yo‘l kitobi').first()).toBeVisible();
  await calm.waitForTimeout(2500);
  expect(posted).not.toContain('/api/usage');
  expect((await call(calm, '/api/usage', 'POST', { e: [['book', 'look', 'step']] })).status).toBe(
    404,
  );
  await page.goto('/#admin');
  await page.reload();
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect(page.getByText('Foydalanish statistikasi')).toHaveCount(0);
  await page.goto('/#admin/usage');
  await expect(page.getByTestId('usage-stats')).toHaveCount(0);
  expect((await call(page, '/api/admin/usage')).status).toBe(404);
  await ctx.close();
});

test('UZCLOUD 12: yangi hisob → buyurtma → guruh so‘rovi → guruh almashdi: «Bugun» va kabinet faqat o‘zinikini ko‘rsatadi', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  const pass = () => 'kabinet-parol-' + crypto.randomBytes(4).toString('hex');
  const KA = { login: 'kabinet.admin', name: 'Kabinet Admini', password: pass() };
  const MATE = { login: 'kabinet.dosh', name: 'Guruhdosh Namuna', password: pass() };
  const NEW = { login: 'kabinet.odam', password: pass() };
  cli(['--login', KA.login, '--name', KA.name, '--role', 'admin'], KA.password);
  cli(
    ['--login', MATE.login, '--name', MATE.name, '--role', 'student', '--group', 'KB-1'],
    MATE.password,
  );
  const env = (extra: string) => ({
    UNISTAY_MODULES: '+admin,+library,+services' + extra,
    STUDYQUEST_ADMIN_UIDS: '',
  });
  extraEnv = { ...env(',+my-cabinet'), STUDYQUEST_ADMIN_UIDS: await userId(KA.login) };
  await stopServer();
  await startServer();
  await signInAs(page, KA);
  await expect(page.locator('aside.sidebar')).toBeVisible();
  const setup = await call(page, '/api/auth/mfa', 'PUT');
  const code = totp(base32Decode(setup.json.secret as string));
  expect((await call(page, '/api/auth/mfa', 'PATCH', { code })).status).toBe(200);
  const boss = async (url: string, body: unknown) =>
    expect((await call(page, url, 'POST', body)).status, url).toBe(200);
  const service = (input: unknown) => boss('/api/services', { scope: 'admin', input });
  await service({ op: 'show', shown: true });
  await service({ op: 'launch', open: true });
  for (const group of ['KB-1', 'KB-2'])
    await boss('/api/accounts', { action: 'courseGroup', group, on: true });

  // ── yangi hisob: uchta ixtiyoriy boshlanish; nol ball, guruh talabi va majburiy dars yo'q ──
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const user = await ctx.newPage();
  await user.goto('/#login');
  await user.getByRole('button', { name: 'Hisobingiz yo‘qmi? Ro‘yxatdan o‘ting' }).click();
  await user.locator('#us-first').fill('Namuna');
  await user.locator('#us-last').fill('Kabinetchi');
  await user.locator('#us-new-login').fill(NEW.login);
  await user.locator('#us-new-password').fill(NEW.password);
  await user.locator('button.la-submit').click();
  const today = user.getByTestId('today');
  await expect(today.locator('.td-start a b')).toHaveText([
    'Kutubxonani ochish',
    'Xizmatlarni ko‘rish',
    'Kurslarni ko‘rish',
  ]);
  await expect(user.locator('main')).not.toContainText(/Umumiy ball|guruhingiz/i);
  await expect(user.getByRole('dialog')).toHaveCount(0);

  // ── faqat buyurtmasi bor odam: administrator yozgach javob birinchi kartada, o'qilgach yo'qoladi ──
  const odam = await userId(NEW.login);
  const input = {
    op: 'order',
    kind: 'taqdimot',
    title: 'Namuna taqdimot',
    text: 'Sinov uchun yozilgan namuna matn',
    contact: '@namuna',
  };
  expect((await call(user, '/api/services', 'POST', { input })).status).toBe(200);
  const feed = async (p: Page) => (await call(p, '/api/cabinet')).json as Record<string, any>;
  const order = (await feed(user)).orders.v[0].id as string;
  await service({ op: 'msg', uk: odam, id: order, text: 'Nechta slayd kerak?' });
  await user.reload();
  await expect(today.locator('.td-first h3')).toHaveText('Namuna taqdimot');
  await today.locator('.td-first').getByRole('link', { name: 'Xabarni o‘qish' }).click();
  await expect(user).toHaveURL(new RegExp('#services/mine/' + order));
  await expect(user.locator('#buyurtma-' + order)).toContainText('Nechta slayd kerak?');
  await expect.poll(async () => (await feed(user)).orders.v[0].need).toBeUndefined();

  // ── guruh so'rovi kutilmoqda: dars ochiq va o'z bali bor, guruh reytingi yopiq ──
  await user.goto('/#lesson/m1');
  const gate = user.locator('.course-gate');
  await gate.getByLabel('Guruhingiz').selectOption('KB-1');
  await gate.getByRole('button', { name: 'Guruh bilan boshlash' }).click();
  await expect(user.locator('.native-document > .inner')).toBeVisible();
  // ball ochilmagan mavzuga yoziladi: ochilgan m1 da birinchi slayd saqlansa, server ballni qayta hisoblaydi
  await owner((c) =>
    c.query(`insert into lesson_points (user_id, lesson_id, points) values ($1, 'm2', 41)`, [odam]),
  );
  const SCORE = /^4[1-4](,\d)? ball/; // 41 va m1 dan yig'ilgani (birinchi slayd va o'qish vaqti)
  await user.goto('/#profile');
  await user.reload();
  const cabinet = user.getByTestId('cabinet');
  const group = cabinet.locator('[data-box="group"] .cb-group');
  await expect(group).toHaveAttribute('data-state', 'pending');
  await expect(cabinet.locator('.cb-score')).toHaveText(SCORE);
  await user.goto('/#ranking');
  await expect(user.getByTestId('no-group-ranking')).toBeVisible();
  const board = async () =>
    ((await call(user, '/api/platform?view=academic')).json.leaderboard as { name: string }[]).map(
      (r) => r.name,
    );
  expect(await board()).toEqual([]);

  // ── tasdiqlandi, keyin administrator boshqa guruhga o'tkazdi: eski guruh yo'qoladi, ball qoladi ──
  await boss('/api/accounts', {
    action: 'groupRequest',
    userId: odam,
    group: 'KB-1',
    approve: true,
  });
  expect(await board()).toContain(MATE.name);
  await boss('/api/accounts', {
    action: 'group',
    userId: odam,
    group: 'KB-2',
    reason: 'Sinov: guruh almashdi',
  });
  expect(await board()).not.toContain(MATE.name);

  // ── administrator umumiy reytingni yoqadi: hamma guruh ko'rinadi; qaytarsa — shu zahoti faqat o'z guruhi ──
  await user.goto('/#ranking');
  await user.reload();
  const scopeNote = user.locator('.rk-scope');
  await expect(scopeNote).toHaveText('Faqat o‘z guruhingiz ko‘rinadi: KB-2.');
  await expect(user.locator('.rk-list')).not.toContainText(MATE.name);
  expect(
    (
      await call(user, '/api/platform', 'POST', {
        action: 'rankingScope',
        input: { op: 'all' },
      })
    ).status,
  ).toBe(403);
  await page.goto('/#admin/ranking');
  const scopeCard = page.locator('.skin-admin[data-scope]');
  await expect(scopeCard).toHaveAttribute('data-scope', 'group');
  await scopeCard.getByRole('radio', { name: /^Umumiy reyting/ }).check();
  await scopeCard.getByRole('button', { name: 'Saqlash' }).click();
  await expect(scopeCard).toHaveAttribute('data-scope', 'all');
  await user.reload();
  await expect(scopeNote).toHaveText('Umumiy reyting: hamma guruhlar.');
  await expect(user.locator('.rk-list')).toContainText(MATE.name);
  await user.locator('.rk-groups').getByRole('button', { name: 'KB-2' }).click();
  await expect(user.locator('.rk-list')).not.toContainText(MATE.name);
  await scopeCard.getByRole('radio', { name: /^Faqat o‘z guruhi/ }).check();
  await scopeCard.getByRole('button', { name: 'Saqlash' }).click();
  await expect(scopeCard).toHaveAttribute('data-scope', 'group');
  expect(await board()).not.toContain(MATE.name);

  await user.goto('/#profile');
  await user.reload();
  await expect(group).toHaveAttribute('data-state', 'approved');
  await expect(group).toContainText('KB-2');
  await expect(group).not.toContainText('KB-1');
  await expect(cabinet.locator('.cb-score')).toHaveText(SCORE);

  // ── boshqa odam begona buyurtma va suhbatni ko'rmaydi; kirmagan odamga manzil yopiq ──
  const mctx = await browser.newContext();
  const mate = await mctx.newPage();
  await signInAs(mate, MATE);
  await expect(mate.locator('aside.sidebar')).toBeVisible();
  expect((await feed(mate)).orders.v).toEqual([]);
  await mctx.close();
  const none = await browser.newContext();
  expect((await none.request.get(BASE + '/api/cabinet')).status()).toBe(401);
  await none.close();

  // ── hisobdan chiqish kabinetning o'zida: seans serverda ham yopiladi ──
  const octx = await browser.newContext();
  const leaver = await octx.newPage();
  await signInAs(leaver, MATE);
  await leaver.goto('/#profile');
  // profil rasmi: qo'yiladi, qayta ochilganda ham turadi, boshqa odamga berilmaydi
  const face = leaver.locator('.cb-head .cb-face img');
  await leaver.getByRole('button', { name: 'Rasm qo‘yish' }).click();
  const photo = leaver.getByRole('dialog', { name: 'Profil rasmi' });
  await photo.locator('input[type=file]').setInputFiles('public/skins/daftar/cover-crm-360.webp');
  await photo.getByRole('button', { name: 'Saqlash' }).click();
  await expect(photo).toHaveCount(0);
  await expect(face).toBeVisible();
  await leaver.reload();
  await expect(face).toBeVisible();
  await expect.poll(() => face.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(512);
  expect((await user.request.get(BASE + '/api/cabinet/photo')).status()).toBe(404);
  await leaver.locator('.cb-head').getByRole('button', { name: 'Chiqish' }).click();
  await expect(leaver.getByTestId('cabinet')).toHaveCount(0);
  await expect
    .poll(async () => (await leaver.request.get(BASE + '/api/cabinet')).status())
    .toBe(401);
  expect((await leaver.request.get(BASE + '/api/cabinet/photo')).status()).toBe(401);
  await octx.close();

  // ── modul o'chiq: manzil yopiq, bosh sahifa va profil avvalgidek ──
  extraEnv = env('');
  await stopServer();
  await startServer();
  const asked: string[] = [];
  user.on('request', (r) => asked.push(new URL(r.url()).pathname));
  await user.reload();
  await expect(user.locator('.profile-hero')).toBeVisible();
  await expect(cabinet).toHaveCount(0);
  await user.goto('/#home');
  await expect(user.locator('.home-banner')).toBeVisible();
  await expect(today).toHaveCount(0);
  expect(asked).not.toContain('/api/cabinet');
  expect((await call(user, '/api/cabinet')).status).toBe(404);
  await ctx.close();
});

test('UZCLOUD 13: bitta qidiruv — lotin, kirill va xatoli so‘z; bosganda aniq joy; begona e’lon va pullik matn chiqmaydi', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  const pass = () => 'qidiruv-parol-' + crypto.randomBytes(4).toString('hex');
  const KA = { login: 'qidiruv.admin', name: 'Qidiruv Admini', password: pass() };
  const ONE = { login: 'qidiruv.bir', name: 'Birinchi Namuna', password: pass() };
  const TWO = { login: 'qidiruv.ikki', name: 'Ikkinchi Namuna', password: pass() };
  cli(['--login', KA.login, '--name', KA.name, '--role', 'admin'], KA.password);
  cli(
    ['--login', ONE.login, '--name', ONE.name, '--role', 'student', '--group', 'QD-1'],
    ONE.password,
  );
  cli(
    ['--login', TWO.login, '--name', TWO.name, '--role', 'student', '--group', 'QD-2'],
    TWO.password,
  );
  const env = (extra: string) => ({
    UNISTAY_MODULES: '+admin,+library,+services,+content,+announcements' + extra,
    STUDYQUEST_ADMIN_UIDS: '',
  });
  extraEnv = { ...env(',+smart-search'), STUDYQUEST_ADMIN_UIDS: await userId(KA.login) };
  await stopServer();
  await startServer();
  await signInAs(page, KA);
  await expect(page.locator('aside.sidebar')).toBeVisible();
  const setup = await call(page, '/api/auth/mfa', 'PUT');
  const code = totp(base32Decode(setup.json.secret as string));
  expect((await call(page, '/api/auth/mfa', 'PATCH', { code })).status).toBe(200);
  const service = async (input: unknown) =>
    expect((await call(page, '/api/services', 'POST', { scope: 'admin', input })).status).toBe(200);
  await service({ op: 'show', shown: true });
  await service({ op: 'launch', open: true });
  const made = await page.evaluate(async () => {
    const f = new FormData();
    f.set(
      'input',
      JSON.stringify({
        op: 'add',
        h: 'Zangoriqayiq uchrashuvi',
        t: 'Faqat birinchi guruh uchun yig‘ilish',
        aud: { kind: 'group', id: 'QD-1' },
        publish: true,
      }),
    );
    const r = await fetch('/api/announcements', { method: 'POST', body: f });
    return { status: r.status, json: await r.json() };
  });
  expect(made.status, JSON.stringify(made.json)).toBe(200);
  const news = made.json.id as string;

  const search = async (p: Page, q: string, more: object = {}) => {
    const r = await call(p, '/api/search', 'POST', { q, ui: 'uz', ...more });
    expect(r.status, q).toBe(200);
    return r.json as unknown as {
      hits: { id: string; state: string; text?: string }[];
      total: number;
    };
  };
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const one = await ctx.newPage();
  await signInAs(one, ONE);
  const box = one.getByRole('combobox', { name: 'Saytdan qidirish' }).locator('visible=true');
  const options = one.locator('.smart-results [role="option"]');
  await expect(box).toBeVisible();

  // ── uch xil yozuv va xato bilan: bir xil mavzu ──
  for (const q of ['biznes reja', 'бизнес режа', 'biznes reia']) {
    await box.fill(q);
    await expect(options.filter({ hasText: 'Biznes-reja tuzish' }).first()).toBeVisible();
  }
  // ── dars matnidan: bosilsa aynan o'sha slayd ochiladi ──
  await box.fill('drel sotib olmaydi');
  await expect(options.first()).toContainText('slayd');
  await options.first().click();
  await expect(one).toHaveURL(/#lesson\/m2\/4$/);
  await expect(one.locator('.native-document > .inner')).toBeVisible();
  await one.goto('/#home'); // dars ichida menyu yo'q
  await expect(box).toHaveValue('');
  // ── xizmat: narxi bilan, bosilsa o'sha karta ajratib ko'rsatiladi ──
  await box.fill('taqdimot');
  await options
    .filter({ has: one.locator('.smart-price') })
    .first()
    .click();
  await expect(one).toHaveURL(/#services\/xizmat\/[\w-]+$/);
  await expect(one.locator('.svc-card.is-target')).toBeInViewport();
  // ── guruhga atalgan e'lon: egasiga chiqadi va o'sha e'lon ochiladi ──
  await box.fill('zangoriqayiq');
  await expect(options).toHaveCount(1);
  await options.first().click();
  await expect(one).toHaveURL(new RegExp('#yangiliklar/' + news + '$'));
  await expect(one.locator('#elon-' + news)).toContainText('Zangoriqayiq');

  // ── begona guruh, mehmon: natija ham, son ham yo'q; pullik dars matni topilmaydi ──
  const empty = { hits: [], total: 0, more: false, kinds: {}, langs: {}, states: {} };
  const ctx2 = await browser.newContext();
  const two = await ctx2.newPage();
  await signInAs(two, TWO);
  await expect(two.locator('aside.sidebar')).toBeVisible();
  const ctx3 = await browser.newContext();
  const guest = await ctx3.newPage();
  await guest.goto('/#home');
  for (const p of [two, guest])
    for (const q of ['zangoriqayiq', 'зангориқайиқ', 'Zangoriqayiq uchrashuvi'])
      expect(await search(p, q)).toEqual(empty);
  for (const p of [one, two, guest])
    for (const q of ['liqillasa oyog‘i sozlanadi', 'molton ostki mato'])
      expect(await search(p, q)).toEqual(empty);
  const paid = (await search(guest, 'stol servirovkasi')).hits[0];
  expect(paid).toMatchObject({ id: 'lesson:r3', state: 'locked' });
  expect(paid).not.toHaveProperty('text');
  // kirmagan odam ham menyudan qidira oladi
  const open = guest.getByRole('combobox', { name: 'Saytdan qidirish' }).locator('visible=true');
  await open.fill('maxfiylik');
  await expect(guest.locator('.smart-results [role="option"]').first()).toContainText('Maxfiylik');
  await guest.locator('.smart-results [role="option"]').first().click();
  await expect(guest).toHaveURL(/\/privacy\?lang=uz$/);

  // ── topilmasa: filtrni tozalash taklifi ──
  await one.goto('/#home');
  await box.fill('biznes');
  await one
    .locator('.smart-kinds')
    .getByRole('button', { name: /^Mavzu/ })
    .click();
  await box.fill('maxfiylik siyosati');
  await expect(one.locator('.smart-note')).toContainText('Hech narsa topilmadi');
  await one.getByRole('button', { name: 'Filtrlarni tozalash' }).click();
  await expect(options.first()).toContainText('Maxfiylik siyosati');

  // ── qidirilgan so'z server jurnalida ham, bazada ham qolmaydi ──
  const secret = 'izqolmasin' + crypto.randomBytes(3).toString('hex');
  expect(await search(one, secret)).toEqual(empty);
  expect(serverLog).not.toContain(secret);
  await ctx2.close();
  await ctx3.close();

  // ── modul o'chiq: manzil yopiq, menyuda avvalgi qidiruv ──
  extraEnv = env('');
  await stopServer();
  await startServer();
  await one.reload();
  await expect(one.locator('.search-box input:visible')).toHaveCount(1);
  await expect(one.locator('.smart-search')).toHaveCount(0);
  const shut = await call(one, '/api/search', 'POST', { q: 'biznes', ui: 'uz' });
  expect([shut.status, shut.json.code]).toEqual([404, 'MODULE_DISABLED']);
  await one.locator('.search-box input:visible').fill('6-mavzu');
  await expect(one.locator('#search-results [role="option"]').first()).toContainText(
    'Biznes-model',
  );
  await ctx.close();
});

/* ───────────── 14–16.1: xizmat, to'lov, o'qituvchi, taklif (hamma narx va foiz — sinov misoli) ───────────── */

const TRADE =
  '+admin,+admin-tasks,+services,+finance,+files,+teaching,+teacher-courses,+trial-lessons,+order-care,' +
  '+earnings,+promo-codes,+referral,+teacher-apply,+my-cabinet,+usage-stats';
const PAID_COURSE = 'restoran';
type Chief = { page: Page; sure: () => { password: string; code: string } };
/** Administrator kiradi, ikki bosqichli kirishni yoqadi va moliyani sozlaydi (rekvizit, usul, ulush, muddatlar). */
async function openShop(page: Page, login: string): Promise<Chief> {
  const who = { login, name: 'Savdo Admini', password: 'savdo-parol-' + hex() };
  cli(['--login', who.login, '--name', who.name, '--role', 'admin'], who.password);
  extraEnv = { UNISTAY_MODULES: TRADE, STUDYQUEST_ADMIN_UIDS: await userId(who.login) };
  await stopServer();
  await startServer();
  await signInAs(page, who);
  await expect(page.locator('aside.sidebar')).toBeVisible();
  const setup = await call(page, '/api/auth/mfa', 'PUT');
  const on = await call(page, '/api/auth/mfa', 'PATCH', {
    code: totp(base32Decode(setup.json.secret as string)),
  });
  expect(on.status, on.text).toBe(200);
  const codes = [...(on.json.recoveryCodes as string[])];
  const sure = () => ({ password: who.password, code: codes.pop()! });
  const finance = async (body: object) => {
    const r = await call(page, '/api/finance', 'POST', { ...body, ...sure() });
    expect(r.status, r.text).toBe(200);
  };
  const desk = async () =>
    (await call(page, '/api/finance')).json as {
      v: number;
      data: Record<string, unknown>;
      methods: { bank: boolean };
    };
  await finance({
    op: 'requisites',
    receiver: 'SINOV QABUL QILUVCHI',
    card: '8600 0000 0000 0007',
    account: '',
    bank: 'Sinov bank',
    mfo: '',
    inn: '',
    note: '',
  });
  if (!(await desk()).methods.bank)
    await finance({ op: 'methods', v: (await desk()).v, bank: true, click: false, payme: false });
  const now = await desk();
  await finance({
    op: 'settings',
    v: now.v,
    data: {
      ...now.data,
      docDays: 30,
      referral: {
        percent: 15,
        days: 60,
        wait: 0,
        kinds: ['course', 'service'],
        min: 0,
        by: 'platform',
      },
    },
  });
  for (const kind of ['course', 'service'])
    await finance({
      op: 'share',
      scope: 'platform',
      kind,
      ref: '',
      percent: 80,
      by: 'shared',
      from: '',
      reason: 'Sinov kelishuvi',
    });
  return { page, sure };
}
async function newcomer(browser: Browser, first: string, start = '/#royxat', phone = true) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 } } : {});
  const p = await ctx.newPage();
  await p.goto(start);
  if (!start.includes('#royxat')) {
    // havoladagi belgi saqlanib, manzildan olib tashlanadi
    await expect.poll(() => p.url()).not.toContain('taklif=');
    await p.goto('/#royxat');
  }
  const login = 'savdo.' + hex(),
    password = 'odam-parol-' + hex();
  await p.locator('#us-first').fill(first);
  await p.locator('#us-last').fill('Sinovov');
  await p.locator('#us-new-login').fill(login);
  await p.locator('#us-new-password').fill(password);
  await p.locator('button.la-submit').click();
  await expect.poll(async () => (await call(p, '/api/platform')).json.user).toBeTruthy();
  return { ctx, page: p, login, password, id: await userId(login) };
}
/** «To'lov qildim» shakli: kim nomidan, taxminiy vaqt (bugun, Toshkent) va yuborish. */
async function claimInUi(page: Page, payer: string) {
  const win = page.locator('.pw');
  await win.getByRole('button', { name: /To‘lov qildim/ }).click();
  await win.locator('.pw-form input').first().fill(payer);
  await win.getByLabel('Taxminiy vaqt').fill('00:01');
  await win.getByRole('button', { name: 'Tekshirishga yuborish' }).click();
  await expect(win).toContainText('Tekshirilmoqda');
}
/** Administrator «Bugungi ishlar» dagi to'lovni ochadi, bankdagi tushumni yozadi va tasdiqlaydi. */
async function approveInUi(page: Page, buyer: string, opRef: string) {
  await page.goto('/#ishlar');
  await page.reload();
  const row = page.locator('.dk-row').filter({ hasText: 'To‘lov' }).filter({ hasText: buyer });
  await expect(row).toHaveCount(1);
  await row.getByRole('link').first().click();
  const card = page.locator('.fn-claim');
  await expect(card).toContainText(buyer);
  await card.getByRole('button', { name: 'Tasdiqlash' }).click();
  await card.getByLabel(/Bank operatsiyasi raqami/).fill(opRef);
  await card.getByLabel(/Bankda tushumni tekshirdim/).check();
  await card.getByRole('button', { name: /Tasdiqlash/ }).click();
}

test('15 + 16.1: guruhsiz odam promokod bilan to‘laydi → admin bankdan tasdiqlaydi → kurs ochiladi; taklif mukofoti; modul yopilsa — yopiq', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  const hosts = new Set<string>();
  page.on('request', (r) => hosts.add(new URL(r.url()).host));
  const chief = await openShop(page, 'savdo.admin1');
  const shop = await call(page, '/api/platform', 'POST', {
    action: 'courseAccessAdmin',
    input: {
      op: 'shop',
      course: PAID_COURSE,
      price: '100 000',
      how: '',
      paid: true,
      groups: [],
    },
  });
  expect(shop.status, shop.text).toBe(200);
  const s = chief.sure();
  const promo = await call(page, '/api/promo-codes', 'POST', {
    op: 'save',
    id: '',
    v: 0,
    code: 'SINOV20',
    percent: 20,
    startDay: new Date(Date.now() - 86400_000).toISOString().slice(0, 10),
    startTime: '00:00',
    endDay: '',
    endTime: '',
    max: null,
    perUser: 1,
    first: true,
    courses: null,
    services: [],
    groups: [],
    by: 'shared',
    note: '',
    password: s.password,
    code2: s.code,
  });
  expect(promo.status, promo.text).toBe(200);

  // ── taklif qiluvchi havolasini oladi; do'sti shu havola bilan yangi hisob ochadi ──
  const host = await newcomer(browser, 'Taklifchi');
  await host.page.goto('/#taklif');
  const link = await host.page.locator('.iv-link input').inputValue();
  expect(link).toContain('?taklif=');
  const buyer = await newcomer(browser, 'Xaridor', link.replace(/^https?:\/\/[^/]+/, ''));

  // ── to'lov oynasi: kod summadan oldin tekshiriladi, chegirma aniq ko'rinadi ──
  const b = buyer.page;
  await b.goto('/#course/' + PAID_COURSE);
  await b.locator('.pw-panel button').first().click();
  const win = b.locator('.pw');
  await win.getByLabel(/Promokod/).fill('YOQKOD');
  await win.getByRole('button', { name: 'Qo‘llash' }).click();
  await expect(win.getByRole('alert')).toContainText(/promokod/i);
  await win.getByLabel(/Promokod/).fill('sinov20');
  await win.getByRole('button', { name: 'Qo‘llash' }).click();
  await expect(win).toContainText('80 000 so‘m');
  await win.getByRole('button', { name: /To‘lashga o‘tish/ }).click();
  await expect(win).toContainText('8600 0000 0000 0007');
  // to'lovgacha dars yopiq: havola orqali ham, API orqali ham
  const lessonUrl = '/api/platform?view=legacyLesson&lesson=r1';
  expect((await call(b, lessonUrl)).status).toBe(403);
  await claimInUi(b, 'Karim Sinovov');
  expect((await call(b, lessonUrl)).status).toBe(403);

  // ── admin tasdiqlaydi: bitta tushum, bitta huquq; ustma-ust bosish ikkinchisini yaratmaydi ──
  const other = await buyer.ctx.newPage();
  await other.goto('/#xaridlar');
  await expect(other.locator('main')).toContainText('Tekshirilmoqda');
  await approveInUi(page, 'Xaridor', 'QABUL-0001');
  await expect.poll(async () => (await call(b, lessonUrl)).status).toBe(200);
  // xaridor hech qaysi oynani yangilamaydi: ikkalasida ham holat o'zi almashadi va kurs ochiladi
  const start = b.getByRole('button', { name: 'Kursni boshlash' });
  await expect(start.first()).toBeVisible({ timeout: 40_000 });
  await expect(other.locator('main')).toContainText('To‘liq to‘langan', { timeout: 40_000 });
  await expect(other.locator('.px-go')).toHaveText('Kursni boshlash');
  await expect(b.locator('.course-gate.is-paid')).toHaveCount(0);
  await start.first().click();
  await expect(b).toHaveURL(new RegExp('#course/' + PAID_COURSE + '$'));
  await expect(b.locator('.pw-news')).toHaveCount(0);
  await other.close();
  const money = await owner((c) =>
    c.query(`select kind, amount, payee_share, platform_share from ledger order by id`),
  );
  expect(money.rows).toEqual([
    { kind: 'income', amount: '8000000', payee_share: '0', platform_share: '8000000' },
  ]);
  await b.goto('/#xaridlar');
  await expect(b.locator('main')).toContainText('To‘liq to‘langan');
  await b.goto('/#profile');
  await expect(b.locator('[data-box="pays"], .cb-tiles')).toContainText(/To‘langan/);
  // bosh sahifada yangi kurs birinchi turadi; bo'sh bo'limlar kabinetda bitta ixcham ro'yxatda
  await expect(b.locator('[data-box="more"]')).toContainText('O‘qituvchi bo‘lish');
  await expect(b.locator('[data-box="teach"]')).toHaveCount(0);
  await b.goto('/#home');
  const fresh = b.getByTestId('today').locator('.td-first');
  await expect(fresh).toContainText('Yangi kursingiz');
  await expect(fresh.locator('a')).toHaveAttribute('href', '#course/' + PAID_COURSE);
  // ishlar ro'yxatida qolmadi
  await page.goto('/#ishlar');
  await page.reload();
  await expect(page.locator('.dk-list')).toBeVisible();
  await expect(page.locator('.dk-row').filter({ hasText: 'Xaridor' })).toHaveCount(0);

  // ── taklif mukofoti: bitta, faqat egasida; do'stning ismi va xaridi ko'rsatilmaydi ──
  await host.page.reload();
  await expect(host.page.locator('.iv')).toContainText('−15%');
  await expect(host.page.locator('.iv')).toContainText('Tayyor');
  await expect(host.page.locator('.iv')).not.toContainText('Xaridor');
  // begona odam moliya bo'limini ham, promokodlarni ham ko'rmaydi
  for (const url of ['/api/finance', '/api/promo-codes', '/api/referral?view=desk'])
    expect((await call(host.page, url)).status, url).toBeGreaterThanOrEqual(403);

  // ── modullar yopilsa: manzil va API yopiq, sotib olingan kurs esa ochiq qoladi ──
  extraEnv = { ...extraEnv, UNISTAY_MODULES: '+admin,+services,+my-cabinet' };
  await stopServer();
  await startServer();
  for (const url of [
    '/api/pay',
    '/api/finance',
    '/api/promo-codes',
    '/api/referral',
    '/api/teacher-apply',
    '/api/teacher-courses',
    '/api/order-care',
    '/api/earnings',
    '/api/trial-lesson?id=m1',
  ]) {
    const r = await call(b, url);
    expect([url, r.status, r.json.code]).toEqual([url, 404, 'MODULE_DISABLED']);
  }
  expect((await call(b, lessonUrl)).status).toBe(200);
  for (const part of ['taklif', 'ariza', 'xaridlar', 'daromad', 'muharrir']) {
    await b.goto('/#' + part);
    await b.reload();
    await expect(b.locator('main h1, main h2').first()).toBeVisible();
    await expect(b.locator('.iv, .ta, .er, .cx-editor'), part).toHaveCount(0);
  }
  expect([...hosts].filter((h) => FOREIGN.test(h))).toEqual([]);
  await host.ctx.close();
  await buyer.ctx.close();
});

test('16 + 16.1: ariza → tasdiq → o‘qituvchi kursi → nashr → bepul sinov darsi → sotib olish → o‘qituvchi ulushi', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  const chief = await openShop(page, 'savdo.admin2');

  // ── oddiy foydalanuvchi ariza yozadi: qoralama, hujjat, tekshirish, yuborish ──
  const t = await newcomer(browser, 'Ustozbek');
  const u = t.page;
  await u.goto('/#ariza');
  const form = u.locator('.ta-form');
  await u.getByRole('button', { name: 'Tekshirib chiqish' }).click();
  await expect(u.locator('.ta-bad').first()).toBeVisible();
  await form.getByLabel('Mutaxassisligingiz').fill('Buxgalter');
  await form.getByLabel('Ish tajribasi, yil').fill('6');
  await form.getByLabel('Qayerda va nima ish qilgansiz').fill('Savdo korxonasida bosh buxgalter');
  await form.getByLabel('Yo‘nalish').fill('Kichik biznesda soliqlar');
  await form.getByLabel(/^Namunaviy dars: mavzusi/).fill('Aylanma soliq: reja va bitta misol');
  await u.locator('.ta input[type=file]').setInputFiles({
    name: 'diplom.pdf',
    mimeType: 'application/pdf',
    buffer: fs.readFileSync('tests/fixtures/book.pdf'),
  });
  await expect(u.locator('.ta-files')).toContainText('diplom.pdf');
  await expect(u.locator('.ta-privacy')).toContainText('30 kun');
  await u.getByRole('button', { name: 'Tekshirib chiqish' }).click();
  await u.locator('.ta-agree input').check();
  await u.getByRole('button', { name: 'Arizani yuborish' }).click();
  await expect(u.locator('.ta')).toContainText('Arizangiz tekshirilmoqda');
  // ariza vakolat bermaydi; hujjat begonaga ochilmaydi
  expect((await call(u, '/api/teacher-courses')).status).toBe(403);
  const file = await u.locator('.ta-files a').first().getAttribute('href');
  const other = await newcomer(browser, 'Begona');
  expect((await call(other.page, file!)).status).toBeGreaterThanOrEqual(403);

  // ── administrator «Bugungi ishlar» dan ochadi va parol + kod bilan tasdiqlaydi ──
  await page.goto('/#ishlar');
  await page.reload();
  await page
    .locator('.dk-row')
    .filter({ hasText: 'O‘qituvchilik arizasi' })
    .getByRole('link')
    .first()
    .click();
  const card = page.locator('.fn-claim');
  await expect(card).toContainText('Ustozbek Sinovov');
  await card.getByRole('button', { name: 'Tasdiqlash' }).click();
  const s = chief.sure();
  await card.getByLabel('Parolingiz').fill(s.password);
  await card.getByLabel('Ilovadagi 6 xonali kod').fill(s.code);
  await card.getByRole('button', { name: 'O‘qituvchi qilish' }).click();
  await expect.poll(async () => (await call(u, '/api/teacher-apply')).json.already).toBe(true);
  await u.reload();
  await expect(u.locator('.ta')).toContainText('Siz o‘qituvchisiz');
  // ikki bosqichli kirishsiz bo'lim ochilmaydi, o'z kabineti esa ishlaydi
  expect((await call(u, '/api/teacher-courses')).json.code).toBe('MFA_REQUIRED');
  expect((await call(u, '/api/cabinet')).status).toBe(200);
  const setup = await call(u, '/api/auth/mfa', 'PUT');
  expect(
    (
      await call(u, '/api/auth/mfa', 'PATCH', {
        code: totp(base32Decode(setup.json.secret as string)),
      })
    ).status,
  ).toBe(200);

  // ── kurs: muharrirda ochiladi, ko'rikka boradi, administrator nashr qiladi ──
  await u.goto('/#muharrir');
  await u.reload();
  await expect(u.locator('main h1').first()).toBeVisible();
  const course = async (body: object, p = u) => {
    const r = await call(p, '/api/teacher-courses', 'POST', body);
    expect(r.status, r.text).toBe(200);
    return r.json as Record<string, never>;
  };
  const id = (await course({ op: 'create', title: 'Soliqni sodda tushunish' })).id as string;
  const view = (await call(u, '/api/teacher-courses?id=' + id)).json as Record<string, never>;
  const lesson = (n: number, trial = false) => ({
    id: 'l' + n,
    title: n + '-dars: soliq',
    about: 'Qisqa izoh',
    minutes: 5,
    pages: [{ id: 'p1', title: 'Kirish', body: `${n}-dars yopiqmatn${n}` }],
    files: [],
    ...(trial ? { trial: true } : {}),
  });
  const saved = await course({
    op: 'save',
    id,
    rev: view.rev,
    draft: {
      ...(view.draft as object),
      about: 'Yakka tartibdagi tadbirkor uchun soliq turlari va hisobot muddati.',
      lessons: [lesson(1, true), lesson(2, true), lesson(3)],
    },
  });
  await course({ op: 'submit', id, rev: saved.rev });
  // o'qituvchi o'z kursini nashr qila olmaydi
  expect(
    (await call(u, '/api/teacher-courses', 'POST', { op: 'publish', id, version: 1, trial: {} }))
      .status,
  ).toBeGreaterThanOrEqual(403);
  await course({ op: 'decide', id, version: 1, approve: true, note: '' }, page);
  const shop = await call(page, '/api/platform', 'POST', {
    action: 'courseAccessAdmin',
    input: { op: 'shop', course: id, price: '100 000', how: '', paid: true, groups: [] },
  });
  expect(shop.status, shop.text).toBe(200);
  await course({ op: 'publish', id, version: 1, trial: { l1: [], l2: [] } }, page);

  // ── mehmon: bepul darsni ko'radi, uchinchisi yopiq, oxirida narx va sotib olish ──
  const g = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await g.goto('/#course/' + id);
  await expect(g.locator('.cx-free')).toHaveCount(2);
  await g.getByRole('button', { name: 'Bepul darsni ko‘rish' }).click();
  await expect(g.locator('.cx-reader')).toContainText('yopiqmatn1');
  await expect(g.locator('.cx-end')).toContainText('100 000 so‘m');
  await expect(g.getByRole('button', { name: 'Kursni sotib olish' })).toBeVisible();
  const trial = (l: string) => call(g, `/api/trial-lesson?id=${id}-${l}`);
  expect([
    (await trial('l1')).status,
    (await trial('l2')).status,
    (await trial('l3')).status,
  ]).toEqual([200, 200, 404]);
  expect((await call(g, '/api/platform')).text).not.toContain('yopiqmatn3');
  await g.goto(`/#sinov/${id}-l3`);
  await expect(g.locator('.cx-reader')).toContainText('Bu dars endi bepul ochilmaydi');

  // ── xaridor: butun to'lov yo'li, keyin hamma dars ochiq, sinov darsida «Davom etish» ──
  const o = other.page;
  await o.goto('/#course/' + id);
  await o.locator('.pw-panel button').first().click();
  await o
    .locator('.pw')
    .getByRole('button', { name: /To‘lashga o‘tish/ })
    .click();
  await claimInUi(o, 'Begona Sinovov');
  await approveInUi(page, 'Begona', 'QABUL-0002');
  await expect
    .poll(async () => (await call(o, '/api/platform')).text)
    .toContain(`"${id}":{"ok":true`);
  await o.goto(`/#sinov/${id}-l1`);
  await o.reload();
  await expect(o.getByRole('button', { name: 'Davom etish' })).toBeVisible();
  await expect(o.getByRole('button', { name: 'Kursni sotib olish' })).toHaveCount(0);

  // ── o'qituvchi: o'z kabinetida shu sotuvning kelishuvi va ulushi (80 000 / 20 000) ──
  await u.goto('/#daromad/komissiya');
  await u.reload();
  await expect(u.locator('.er-deals')).toContainText('80 000 so‘m');
  await expect(u.locator('main')).not.toContainText('Begona Sinovov');

  // ── [72] guruh jurnali: rahbar uchun hisobot 5 kishidan kamda chiqmaydi, chiqsa ham ism yo'q ──
  const crew = async (from: number, to: number) =>
    owner(async (c) => {
      for (let i = from; i <= to; i++) {
        await c.query(
          `insert into users (id, display_name, role, group_id) values ($1, $2, 'student', 'REST-7')`,
          ['sinov-xodim-' + i, 'Sinovxodim ' + i],
        );
        await c.query(
          `insert into course_members (user_id, course_id, with_group) values ($1, $2, true)`,
          ['sinov-xodim-' + i, id],
        );
      }
    });
  await owner(async (c) => {
    await c.query(`insert into groups (id, title) values ('REST-7', 'REST-7')`);
    await c.query(`insert into group_staff (group_id, user_id) values ('REST-7', $1)`, [t.id]);
  });
  const report = u.locator('details', { hasText: 'Rahbar uchun umumiy hisobot' });
  const openReport = async () => {
    await openAt(u, 'ballar');
    await u.locator('.cx-journal-pick select').selectOption(id);
    await report.locator('summary').click();
  };
  await crew(1, 4);
  await openReport();
  await expect(report).not.toContainText('O‘qiyotganlar');
  await crew(5, 10);
  await openReport();
  await expect(report).toContainText('O‘qiyotganlar: 10. Boshlagan: 0');
  await expect(report).not.toContainText('Sinovxodim');
  await snap(u, 'guruh-hisoboti-390');
  await g.context().close();
  await t.ctx.close();
  await other.ctx.close();
});

test('14 + 16.1: buyurtma → himoyalangan namuna → tuzatish → yangi versiya → to‘lov → asl fayl faqat xaridorga', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  await openShop(page, 'savdo.admin3');
  const EX = { login: 'savdo.ijro', name: 'Ijrochi Sinovov', password: 'ijro-parol-' + hex() };
  cli(['--login', EX.login, '--name', EX.name, '--role', 'executor'], EX.password);
  const execId = await userId(EX.login);
  const admin = async (input: object) => {
    const r = await call(page, '/api/services', 'POST', { scope: 'admin', input });
    expect(r.status, r.text).toBe(200);
  };
  await admin({ op: 'show', shown: true });
  await admin({ op: 'launch', open: true });
  await owner((c) =>
    c.query(
      `update documents set data = jsonb_set(data, '{serviceCatalog}', $1::jsonb)
       where collection = 'site' and id = 'root'`,
      [JSON.stringify({ taqdimot: { price: { mode: 'fixed', amount: 150_000 }, at: 1 } })],
    ),
  );
  const boss = await newcomer(browser, 'Buyurtmachi'),
    alien = await newcomer(browser, 'Begonaxon');
  const b = boss.page;
  const made = await call(b, '/api/services', 'POST', {
    scope: 'me',
    input: { op: 'order', kind: 'taqdimot', title: 'Savdo tarixi', text: 'O‘n slayd, qisqa matn' },
  });
  expect(made.status, made.text).toBe(200);
  const uk = boss.id.replace(/[^A-Za-z0-9_-]/g, '_'),
    id = made.json.id as string;
  await admin({ op: 'stage', uk, id, to: 'accepted', was: 'new' });
  await admin({ op: 'assign', uk, id, to: execId, was: '' });

  // ── ijrochi faylni yuklaydi va ko'rib chiqishga yuboradi; administrator topshiradi ──
  const ctx = await browser.newContext();
  const x = await ctx.newPage();
  await signInAs(x, EX);
  await expect(x.locator('aside.sidebar')).toBeVisible();
  const setup = await call(x, '/api/auth/mfa', 'PUT');
  await call(x, '/api/auth/mfa', 'PATCH', {
    code: totp(base32Decode(setup.json.secret as string)),
  });
  const pdf = fs.readFileSync('tests/fixtures/book.pdf');
  const put = async (name: string, note: string) => {
    await x.goto(`/#ishlar/buyurtma/${uk}/${id}`);
    await x.reload();
    const input = x.locator('.svc-attach input[type=file], input[type=file]').first();
    await input.setInputFiles({ name, mimeType: 'application/pdf', buffer: pdf });
    await expect(x.locator('main')).toContainText(name);
    await x.getByLabel(/Bu versiyada nima o‘zgardi/).fill(note);
    await x.getByRole('button', { name: 'Ko‘rib chiqishga yuborish' }).click();
    await expect(x.locator('.cr-versions')).toContainText(note);
    await admin({ op: 'status', uk, id, status: 'review' });
  };
  await put('birinchi.pdf', 'Birinchi variant');

  // ── buyurtmachi: suv belgili namuna; asl fayl hech bir so'rovda qaytmaydi ──
  await b.goto('/#services/mine');
  await b.reload();
  const later = b.getByRole('button', { name: 'Keyinroq' });
  if (await later.isVisible().catch(() => false)) await later.click();
  await b.getByRole('button', { name: 'Namunani ko‘rish' }).click();
  const picture = b.locator('.cr-paper img').first();
  await expect(picture).toBeVisible();
  expect(await picture.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(300);
  const orders = async (p: Page) => (await call(p, '/api/services')).text;
  const files = await owner(async (c) => {
    const r = await c.query(
      `select data #> array['serviceOrders', $1, $2] o from documents where collection = 'site' and id = 'root'`,
      [uk, id],
    );
    const o = r.rows[0].o as { files: Record<string, { side: string }> };
    return Object.entries(o.files)
      .filter(([, f]) => f.side === 'out')
      .map(([k]) => k);
  });
  expect(files.length).toBeGreaterThan(0);
  const chunk = (p: Page, f: string) =>
    call(p, `/api/services/file?o=${encodeURIComponent(uk + '/' + id)}&f=${f}&n=0`);
  for (const f of files) {
    expect((await chunk(b, f)).status).toBeGreaterThanOrEqual(403);
    expect((await chunk(alien.page, f)).status).toBe(404);
    expect(await orders(b)).not.toContain(f);
  }
  const src = (await picture.getAttribute('src'))!;
  if (!src.startsWith('blob:')) expect((await call(alien.page, src)).status).toBe(404);

  // ── tuzatish so'raladi, yangi versiya keladi ──
  await b.locator('dialog').getByRole('button', { name: 'Tuzatish so‘rash' }).click();
  await b.getByLabel('Nimani tuzatish kerak?').fill('Sarlavha kattaroq bo‘lsin');
  await b.getByRole('button', { name: 'Tuzatishni yuborish' }).click();
  await expect(b.locator('.cr-box')).toContainText('Tuzatish so‘ralgan');
  await expect(b.locator('.cr-box')).toContainText('Sarlavha kattaroq bo‘lsin');
  await put('ikkinchi.pdf', 'Sarlavha kattalashtirildi');

  // ── boshqa odam nomidan to'lov: tasdiqdan keyin asl fayl faqat xaridorga ochiladi ──
  await b.goto('/#home');
  await b.goto('/#services/mine');
  await b.reload();
  if (await later.isVisible().catch(() => false)) await later.click();
  await expect(b.locator('.cr-box')).toContainText('Sarlavha kattalashtirildi');
  await b.locator('.pw-panel button').first().click();
  const win = b.locator('.pw');
  await win.getByRole('button', { name: /To‘lashga o‘tish/ }).click();
  await claimInUi(b, 'Akasi Sinovov');
  await approveInUi(page, 'Buyurtmachi', 'QABUL-0003');
  await expect.poll(async () => (await orders(b)).includes('ikkinchi.pdf')).toBe(true);
  await b.goto('/#home');
  await b.goto('/#services/mine');
  await b.reload();
  if (await later.isVisible().catch(() => false)) await later.click();
  const [download] = await Promise.all([
    b.waitForEvent('download'),
    b
      .locator('.cr-box')
      .getByRole('button', { name: /ikkinchi\.pdf|Asl faylni/ })
      .first()
      .click(),
  ]);
  expect(fs.readFileSync((await download.path())!).equals(pdf)).toBe(true);
  for (const f of files) expect((await chunk(alien.page, f)).status).toBe(404);

  // ── ijrochi puli: tasdiqlangan tushumdan 80% ──
  await x.goto('/#daromad/komissiya');
  await x.reload();
  await expect(x.locator('.er-deals')).toContainText('120 000 so‘m');
  await ctx.close();
  await boss.ctx.close();
  await alien.ctx.close();
});

test('Arena: savollar blankasi — modul yopiq: faqat o‘ziniki; ochiq: rasmli blanka kutubxonada, boshqa odam o‘ynaydi', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const arena = (mode: 'all' | 'off') =>
    owner((c) =>
      c.query(
        `insert into documents (collection, id, data) values ('site', 'root', $1::jsonb)
         on conflict (collection, id) do update set data = documents.data || $1::jsonb`,
        [JSON.stringify({ learnConfig: { arena: { mode, groups: [] } } })],
      ),
    );
  const modules = async (list: string) => {
    extraEnv = { UNISTAY_MODULES: list };
    await stopServer();
    await startServer();
  };
  const title = 'Zakovat: ' + hex();
  const qs = [1, 2, 3].map((n) => ({
    q: 'Sinov savoli ' + n,
    a: ['Togri javob', 'Xato bir', 'Xato ikki'],
    c: 0,
  }));

  // ── 1) kutubxona moduli yopiq: Arena ishlaydi, rasm va ulashish yo'q (oynada ham, serverda ham) ──
  await arena('all');
  await modules('+arena,+files');
  const ali = await newcomer(browser, 'Tuzuvchi'),
    bek = await newcomer(browser, 'Oyinchi');
  const a = ali.page,
    b = bek.page;
  await a.goto('/#arena');
  await expect(a.locator('.ar-games .ar-game')).toHaveCount(3);
  await a.goto('/#arena/blanka/yangi');
  await expect(a.getByLabel('Blanka nomi')).toBeVisible();
  await expect(a.locator('.ar-setform input[type=file], .ar-qedit input[type=file]')).toHaveCount(
    0,
  );
  await expect(a.getByLabel('Kutubxonaga qo‘yish')).toHaveCount(0);
  const png = fs.readFileSync('tests/fixtures/white-bg.png');
  const send = (p: Page) =>
    p.request.post('/api/arena/rasm', {
      data: png,
      headers: { 'Content-Type': 'image/png', Origin: BASE },
    });
  const shut = await send(a);
  expect([shut.status(), (await shut.json()).code]).toEqual([404, 'MODULE_DISABLED']);
  const set = { op: 'saveSet', title, cat: 'zakovat', by: 'Lochin', qs };
  const refused = await call(a, '/api/arena', 'POST', { ...set, shared: true });
  expect([refused.status, refused.json.code]).toEqual([404, 'MODULE_DISABLED']);
  const own = await call(a, '/api/arena', 'POST', { ...set, shared: false });
  expect(own.status, own.text).toBe(200);
  const id = own.json.set as string;
  expect((await call(b, '/api/arena?blanka=' + id)).status).toBe(404);

  // ── 2) modul ochildi: egasi muqova qo'yib kutubxonaga chiqaradi ──
  await modules('+arena,+files,+question-bank');
  await a.goto('/#arena/blanka/' + id + '/tahrir');
  await a.reload();
  await a
    .locator('.ar-setform-cover input[type=file]')
    .setInputFiles({ name: 'muqova.png', mimeType: 'image/png', buffer: png });
  await expect(a.locator('.ar-setform-cover img')).toHaveAttribute('src', /\/api\/arena\/rasm\//);
  await a.getByLabel('Kutubxonaga qo‘yish').check();
  await a.getByRole('button', { name: 'Blankani saqlash' }).click();
  await expect(a.locator('.ar-set-meta')).toContainText('Kutubxonada');
  const src = (await a.locator('.ar-setpage img').first().getAttribute('src'))!;

  // ── 3) boshqa odam topadi va yakka o'ynaydi; javob oldindan kelmaydi, kirmagan odam rasmni ocholmaydi ──
  await b.goto('/#arena/blanka');
  await b.reload();
  await b.locator('.ar-search input').fill(title);
  const tile = b.locator('.ar-sets a.ar-set:not(.ar-set-new)');
  await expect(tile).toHaveCount(1);
  await expect
    .poll(() => tile.locator('img').evaluate((x) => (x as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  const card = await call(b, '/api/arena?blanka=' + id);
  expect(card.status).toBe(200);
  for (const hidden of ['Togri javob', ali.login, ali.id]) expect(card.text).not.toContain(hidden);
  expect((await fetch(BASE + src)).status).toBe(401);
  await tile.click();
  await b.getByRole('button', { name: 'O‘zim ishlayman' }).click();
  for (let i = 0; i < 3; i++) {
    await expect(b.locator('.ar-q-n')).toContainText(`Savol ${i + 1}/3`);
    await b.locator('.ar-opt', { hasText: 'Togri javob' }).click();
    await expect(b.locator('.ar-review-me.is-ok')).toBeVisible();
    await b
      .locator('.ar-actions')
      .getByRole('button', { name: i < 2 ? 'Keyingi savol' : /Natija|Yakunlash/ })
      .click();
  }
  await expect(b.locator('.ar-result')).toContainText('3/3');

  // ── 4) server qayta ishga tushdi: blanka, rasm va natija joyida ──
  await stopServer();
  await startServer();
  await b.goto('/#arena');
  await b.reload();
  await expect(b.locator('.ar-me')).toContainText('100%');
  expect((await b.request.get(src)).status()).toBe(200);

  // ── 5) administrator Arenani yopdi — blankalar va rasmlar ham yopiladi ──
  await arena('off');
  await stopServer();
  await startServer();
  expect((await b.request.get(src)).status()).toBe(404);
  expect((await call(b, '/api/arena?bank=all')).status).toBe(404);
  await ali.ctx.close();
  await bek.ctx.close();
});

/** Xodim kiradi va ikki bosqichli kirishni yoqadi (vakolatlar shundan keyin ishlaydi). */
async function staffIn(page: Page, login: string, name: string, role: string) {
  const who = { login, name, password: 'xodim-parol-' + hex() };
  cli(['--login', who.login, '--name', who.name, '--role', role], who.password);
  await signInAs(page, who);
  await expect(page.locator('aside.sidebar')).toBeVisible();
  const setup = await call(page, '/api/auth/mfa', 'PUT');
  const on = await call(page, '/api/auth/mfa', 'PATCH', {
    code: totp(base32Decode(setup.json.secret as string)),
  });
  expect(on.status, on.text).toBe(200);
  return userId(who.login);
}

test('Hisoblar: administrator hisobni yopadi, qayta ochadi va butunlay o‘chiradi', async ({
  browser,
}) => {
  extraEnv = {};
  await stopServer();
  await startServer();
  const ctx = await browser.newContext();
  const admin = await ctx.newPage();
  await staffIn(admin, 'hisob.admin.' + hex(), 'Hisob Admini', 'admin');
  const one = await newcomer(browser, 'Yopilovchi'),
    two = await newcomer(browser, 'Qoluvchi');
  await admin.goto('/#hisoblar');
  await admin.reload();
  const row = admin.locator(`[data-student="${one.login}"]`),
    card = admin.locator('[data-card="end-account"]');

  await row.getByRole('button', { name: /^Hisobni yopish/ }).click();
  await card.getByRole('button', { name: 'Hisobni yopish' }).click();
  await expect(row).toContainText('Yopilgan');
  expect((await call(one.page, '/api/account')).status).toBe(401);
  expect((await call(two.page, '/api/account')).status).toBe(200);

  await row.getByRole('button', { name: /^Hisobni qayta ochish/ }).click();
  await expect(row).toContainText('Faol');
  await one.page.goto('/#home');
  await one.page.reload();
  await signInAs(one.page, one);
  await expect.poll(async () => (await call(one.page, '/api/account')).status).toBe(200);

  // o'chirish faqat o'sha odamning logini yozilganda ishlaydi
  await row.getByRole('button', { name: /^Hisobni o‘chirish/ }).click();
  const go = card.getByRole('button', { name: 'Butunlay o‘chirish' });
  await expect(go).toBeDisabled();
  await card.locator('input').fill(two.login);
  await expect(go).toBeDisabled();
  await card.locator('input').fill(one.login);
  await go.click();
  await expect(row).toHaveCount(0);
  await expect(admin.locator(`[data-student="${two.login}"]`)).toHaveCount(1);
  expect((await call(one.page, '/api/account')).status).toBe(401);
  for (const x of [ctx, one.ctx, two.ctx]) await x.close();
});

test('17: grantlar — kirituvchi yozadi → admin manbani tekshirib chiqaradi → mehmon topadi → odam moslik, hujjat va eslatmani ko‘radi → modul yopilsa yopiq', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const grants = '+grant-ai,+admin-tasks,+staff-duties,+my-cabinet,+smart-search';
  const modules = async (list: string, admin = '') => {
    extraEnv = { UNISTAY_MODULES: list, STUDYQUEST_ADMIN_UIDS: admin };
    await stopServer();
    await startServer();
  };
  const day = (n: number) =>
    new Date(Date.now() + 5 * 3600_000 + n * 86400_000).toISOString().slice(0, 10);
  const title = 'Sinov stipendiyasi ' + hex();

  // ── 1) xodimlar: vakolatni administrator beradi ──
  await modules(grants);
  const chief = await browser.newContext(),
    desk = await browser.newContext();
  const c = await chief.newPage(),
    e = await desk.newPage();
  const adminId = await staffIn(c, 'grant.admin.' + hex(), 'Grant Admini', 'admin');
  const editorId = await staffIn(e, 'grant.kirit.' + hex(), 'Grant Kirituvchi', 'moderator');
  await modules(grants, adminId);
  expect((await call(e, '/api/grants?view=desk')).status).toBe(403);
  const people = (await call(c, '/api/admin/staff')).json.people as { id: string; v: number }[];
  const given = await call(c, '/api/admin/staff', 'POST', {
    op: 'duties',
    uid: editorId,
    duties: ['grant-editor'],
    v: people.find((x) => x.id === editorId)!.v,
  });
  expect(given.status, given.text).toBe(200);

  // ── 2) kirituvchi shaklni to'ldiradi va tekshiruvga yuboradi ──
  await e.goto('/#ishlar/grantlar/yangi');
  await e.reload();
  const form = e.locator('form').filter({ hasText: 'Rasmiy nomi' });
  await form.getByLabel('Tashkilot', { exact: true }).fill('Sinov jamg‘armasi');
  await form.getByLabel(/^Rasmiy nomi/).fill(title);
  await form.getByLabel(/^Rasmiy havola/).fill('https://www.example.org/stipendiya');
  await form.getByLabel('Davlat qo‘shish').selectOption({ label: 'Germaniya' });
  await form.getByLabel('Qisqa tavsif (o‘zbekcha)').fill('Sun’iy sinov yozuvi.');
  await form.getByLabel('Bakalavriatda o‘qiydigan').check();
  await form.getByLabel('Hamma yo‘nalish').check();
  await form.getByLabel(/^Manbada qanday yozilgan/).selectOption({ label: 'Aniq sana bor' });
  await form.getByLabel('Sana', { exact: true }).fill(day(10));
  await form.getByLabel('Til talabi').selectOption({ label: 'Talab bor' });
  await form.getByLabel('Til qo‘shish').selectOption({ label: 'Ingliz tili' });
  await form.getByLabel(/^Daraja/).selectOption('B2');
  await form.getByRole('button', { name: 'Hujjat qo‘shish' }).click();
  await form.getByRole('button', { name: 'Qoralamani saqlash' }).click();
  await expect(e).toHaveURL(/#ishlar\/grantlar\/g_/);
  const id = e.url().split('/').pop()!;
  await e.getByRole('button', { name: 'Tekshiruvga yuborish' }).click();
  await expect(e.getByRole('button', { name: 'Tekshiruvga yuborish' })).toHaveCount(0);
  await expect(e.getByRole('button', { name: 'Manbani tekshirish' })).toHaveCount(0);

  // ── 3) nashr qilinmagan yozuvni mehmon ko'rmaydi (ro'yxatda ham, to'g'ridan-to'g'ri ham) ──
  const guest = await browser.newContext();
  const g = await guest.newPage();
  await g.goto('/#grantlar');
  await expect(g.getByRole('heading', { name: 'Grantlar va stajirovkalar' })).toBeVisible();
  await expect(g.locator('.gr-card')).toHaveCount(0);
  expect((await call(g, '/api/grants?id=' + id)).status).toBe(404);
  expect((await call(g, '/api/grants?view=one&id=' + id)).status).toBe(401);

  // ── 4) administrator «Bugungi ishlar»dan ochadi, manbani belgilab tasdiqlaydi va chiqaradi ──
  await c.goto('/#ishlar');
  await c.reload();
  const row = c.locator('.dk-row').filter({ hasText: title });
  await expect(row).toHaveCount(1);
  await row.getByRole('link').first().click();
  await c.getByRole('button', { name: 'Manbani tekshirish' }).click();
  const sheet = c.getByRole('dialog');
  const confirm = sheet.getByRole('button', { name: 'Tasdiqlash' });
  await expect(confirm).toBeDisabled();
  for (const box of await sheet.getByRole('checkbox').all()) await box.check();
  await confirm.click();
  await c.getByRole('button', { name: 'Saytga chiqarish' }).click();
  await c.getByRole('dialog').getByRole('button', { name: 'Saytga chiqarish' }).click();
  await expect(c.getByRole('button', { name: 'Manbani qayta tekshirish' })).toBeVisible();

  // ── 5) mehmon topadi va filtrlaydi; saqlash uchun kirish kerak ──
  await g.reload();
  await expect(g.locator('.gr-card')).toHaveCount(1);
  await g.getByRole('button', { name: 'Stajirovka' }).click();
  await expect(g.locator('.gr-card')).toHaveCount(0);
  await g.getByRole('button', { name: 'Grant', exact: true }).click();
  await g.locator('.gr-card').click();
  await expect(g.getByRole('heading', { level: 1 })).toHaveText(title);
  await expect(g.getByRole('link', { name: 'Rasmiy sahifani ochish' })).toHaveAttribute(
    'href',
    'https://www.example.org/stipendiya',
  );
  await expect(g.getByRole('button', { name: 'Saqlash' })).toHaveCount(0);
  expect((await call(g, '/api/grants', 'POST', { op: 'save', id })).status).toBe(401);

  // ── 6) kurssiz odam (telefon): saqlaydi, moslik uchun rozilik bilan ma'lumot beradi ──
  const ali = await newcomer(browser, 'Izlovchi');
  const a = ali.page;
  await a.goto('/#grantlar/' + id);
  await a.getByRole('button', { name: 'Saqlash' }).click();
  const plan = a.getByTestId('grant-plan').first();
  await expect(plan).toContainText('0/1');
  await plan.getByRole('checkbox').first().check();
  await expect(plan).toContainText('1/1');
  await a.goto('/#grantlar/moslik');
  await a.getByLabel('Hozirgi bosqichingiz').selectOption({ label: 'Bakalavriatda o‘qiydigan' });
  await a.getByLabel('Til qo‘shish').selectOption({ label: 'Ingliz tili' });
  await a.getByLabel(/^Daraja/).selectOption('B1');
  const save = a.getByRole('button', { name: 'Saqlash', exact: true });
  await expect(save).toBeDisabled();
  await a.getByLabel(/saqlanishiga roziman/).check();
  await save.click();
  // saqlagach katalogga qaytadi: kartada moslik belgisi bor
  await expect(a.locator('.gr-card')).toContainText('Talab bajarilmagan');
  await a.goto('/#grantlar/' + id);
  const match = a.getByTestId('grant-match');
  await expect(match).toContainText('Talab bajarilmagan');
  await expect(match).toContainText('Bu grant yutish ehtimoli emas');
  expect(await match.innerText()).not.toMatch(/\d\s*%/);
  const remind = a.getByTestId('grant-remind');
  await remind.getByLabel(/^7 kun oldin/).check();
  await expect(remind.getByLabel(/^7 kun oldin/)).toBeChecked();
  // boshqa odam uning ro'yxatini ko'rmaydi
  const own = await call(c, '/api/grants?view=saved');
  expect(own.text).not.toContain(ali.id);
  expect(own.text).not.toContain(id);
  // bosh sahifa («Bugun»: 14 kun qolganda chiqadi) va kabinet
  await a.goto('/#home');
  await expect(a.locator('.td')).toContainText(title);
  await a.goto('/#profile');
  await expect(a.locator('[data-box="grants"]')).toContainText(title);

  // ── 7) manba o'zgardi: yangi sana tekshirilib chiqqach, saqlagan odam nima o'zgarganini ko'radi ──
  const now = (await call(e, '/api/grants?view=one&id=' + id)).json as {
    v: number;
    data: { deadline: { day: string } };
  };
  let v = now.v;
  const step = async (page: Page, body: object) => {
    const r = await call(page, '/api/grants', 'POST', { id, v, ...body });
    expect(r.status, r.text).toBe(200);
    v = r.json.v as number;
  };
  await step(e, {
    op: 'write',
    sample: false,
    data: { ...now.data, deadline: { ...now.data.deadline, day: day(30) } },
  });
  await step(e, { op: 'submit' });
  await step(c, { op: 'check', seen: ['official', 'deadline', 'needs', 'money'], self: false });
  await step(c, { op: 'publish' });
  await a.goto('/#grantlar/' + id);
  await a.reload();
  await expect(a.locator('.gr-changed')).toContainText('muddat');
  await a.getByRole('button', { name: 'Ko‘rdim' }).click();
  await expect(a.locator('.gr-changed')).toHaveCount(0);

  // ── 8) server qayta ishga tushdi: belgi, eslatma va moslik joyida ──
  await modules(grants, adminId);
  await a.reload();
  await expect(a.getByTestId('grant-plan').first()).toContainText('1/1');
  await expect(a.getByTestId('grant-remind').getByLabel(/^7 kun oldin/)).toBeChecked();

  // ── 9) modul yopiq: menyu, manzil, API va xodim bo'limi ham yopiq; ma'lumot o'chmaydi ──
  await modules('+admin-tasks,+staff-duties,+my-cabinet', adminId);
  await a.reload();
  await expect(a.locator('.feature-closed')).toBeVisible();
  await expect(a.locator('a[href="#grantlar"]')).toHaveCount(0);
  for (const p of [a, g, c]) {
    const shut = await call(p, '/api/grants');
    expect([shut.status, shut.json.code]).toEqual([404, 'MODULE_DISABLED']);
  }
  expect((await call(a, '/api/grants', 'POST', { op: 'unsave', id })).status).toBe(404);
  await c.goto('/#ishlar');
  await c.reload();
  await expect(c.locator('a[href="#ishlar/grantlar"]')).toHaveCount(0);
  for (const x of [chief, desk, guest, ali.ctx]) await x.close();
});

test('19: yutuqlar pasporti — odam rozilik berib savollarga javob beradi, administrator o‘qiydi; CV tuzadi; havola yopilgach ochilmaydi; bekor qilingan sertifikat haqiqiy emas', async ({
  browser,
}) => {
  test.setTimeout(270_000);
  const on = '+passport,+grant-ai,+exam,+admin-tasks,+staff-duties,+my-cabinet';
  const modules = async (list: string, admin = '') => {
    extraEnv = { UNISTAY_MODULES: list, STUDYQUEST_ADMIN_UIDS: admin };
    await stopServer();
    await startServer();
  };
  const NAME = 'Oʻgʻiloy Shahlo-Gʻunchaoy Toʻlqinjonovna Abduqahhorxoʻjayeva-Mirzoulugʻbekova';
  const PHONE = '+998 00 123 45 67';

  // ── 1) administrator savol qo'shadi; kursga yozilmagan odam rozilik berib javob beradi: hech narsa yuklamaydi ──
  await modules(on);
  const chief = await browser.newContext();
  const c = await chief.newPage();
  const adminId = await staffIn(c, 'pasport.admin.' + hex(), 'Pasport Admini', 'admin');
  await modules(on, adminId);
  await c.goto('/#ishlar');
  await c.getByRole('link', { name: 'Men haqimda: savol va javoblar' }).click();
  await c.getByRole('button', { name: 'Yangi savol' }).click();
  let form = c.getByRole('dialog');
  const three = async (legend: string, uz: string) => {
    const set = form.getByRole('group', { name: legend, exact: true });
    await set.getByLabel('O‘zbekcha').fill(uz);
    await set.getByLabel('Inglizcha').fill(uz + ' (en)');
    await set.getByLabel('Ruscha').fill(uz + ' (ru)');
  };
  await three('Savol', 'Qaysi vaqt qulay?');
  await three('1-variant', 'Ertalab');
  // uch tilda to'ldirilmaguncha saqlanmaydi
  await form.getByRole('button', { name: 'Savolni qo‘shish' }).click();
  await expect(form.getByRole('alert')).toContainText('uch tilda');
  await three('2-variant', 'Kechqurun');
  await form.getByRole('button', { name: 'Savolni qo‘shish' }).click();
  await expect(form).toHaveCount(0);
  const asks = c.locator('.aq-list > li');
  const askRow = (name: string) => asks.filter({ hasText: name });
  // «Yana nima qo'shmoqchisiz?» oxirida qoladi; yangi savol birinchiga ko'tariladi, bittasi yashiriladi
  await expect(asks).toHaveCount(15);
  await expect(asks.last()).toContainText('Yana nima qo‘shmoqchisiz?');
  for (let n = 13; n > 0; n--) {
    await c.getByRole('button', { name: 'Yuqoriga: Qaysi vaqt qulay?' }).click();
    await expect(asks.nth(n - 1)).toContainText('Qaysi vaqt qulay?');
  }
  await c.getByRole('button', { name: 'Yashirish: Qatnashish uchun pul to‘lay olasizmi?' }).click();
  await expect(askRow('pul to‘lay')).toContainText('Yashirilgan');

  const own = await newcomer(browser, 'Egasi');
  const a = own.page;
  await a.goto('/#pasport');
  await expect(a.getByRole('heading', { level: 1, name: 'Men haqimda va CV' })).toBeVisible();
  // kim o'qishini ko'rib, rozi bo'lmaguncha savol chiqmaydi va javob saqlanmaydi
  const start = a.getByRole('button', { name: 'Savollarni boshlash' });
  await expect(a.getByRole('heading', { name: 'Javoblaringizni kim o‘qiydi?' })).toBeVisible();
  await expect(start).toBeDisabled();
  const early = await call(a, '/api/passport', 'POST', { op: 'answer', key: 'time', value: '5' });
  expect([early.status, early.json.code]).toEqual([409, 'CONSENT']);
  await a.getByRole('checkbox', { name: /^Roziman/ }).check();
  await start.click();
  const HOURS = 'Faqat dam olish kuni';
  await expect(a.getByRole('heading', { level: 2, name: 'Qaysi vaqt qulay?' })).toBeFocused();
  await a.getByRole('radio', { name: 'Boshqa, o‘zim yozaman' }).check();
  await a.getByRole('button', { name: 'Saqlash va davom etish' }).click();
  await expect(a.locator('.pq').getByRole('alert')).toContainText('o‘z javobingizni yozing');
  await a.getByLabel('O‘z javobingiz').fill(HOURS);
  await a.getByRole('button', { name: 'Saqlash va davom etish' }).click();
  const IDEA = 'Qishloq maktabi uchun kutubxona ilovasi';
  const question = (name: string) => a.getByRole('heading', { level: 2, name });
  const forward = () => a.getByRole('button', { name: 'Saqlash va davom etish' }).click();
  await expect(question('Yaqin 1–2 yilda nimaga erishmoqchisiz?')).toBeVisible();
  await expect(a.locator('main input[type="file"]')).toHaveCount(0);
  await expect(a.getByRole('button', { name: 'Saqlash va davom etish' })).toBeDisabled();
  for (const x of ['Grant yoki stipendiya yutish', 'Ish topish', 'O‘z biznesimni boshlash'])
    await a.getByRole('checkbox', { name: x }).check();
  // ko'pi bilan uchta
  await expect(a.getByRole('checkbox', { name: 'Chet elda o‘qish' })).toBeDisabled();
  await forward();
  await expect(question('Ta’lim bosqichingiz qaysi?')).toBeFocused();
  await a.getByRole('radio', { name: 'Bakalavriatda o‘qiydigan' }).check();
  await forward();
  // qolganini o'tkazib yuboradi, faqat g'oyasini yozadi (yashirilgan savol chiqmaydi)
  for (let i = 0; i < 9; i++) {
    await expect(question('Qatnashish uchun pul to‘lay olasizmi?')).toHaveCount(0);
    const title = await a.locator('.pq h2').innerText();
    await a.getByRole('button', { name: 'O‘tkazib yuborish' }).click();
    await expect(a.locator('.pq h2')).not.toHaveText(title);
  }
  await expect(question('Amalga oshirmoqchi bo‘lgan g‘oyangiz bormi?')).toBeVisible();
  await a.locator('.pq textarea').fill(IDEA);
  await forward();
  await expect(question('Yana nima qo‘shmoqchisiz?')).toBeVisible();
  await a.getByRole('button', { name: 'O‘tkazib yuborish' }).click();
  await expect(question('Yana 10 ta savol qoldi')).toBeVisible();
  // o'zgartiradi, bittasini o'chiradi; sahifa yangilansa ham joyida
  await a.getByRole('button', { name: 'O‘zgartirish: Maqsadim' }).click();
  await a.getByRole('checkbox', { name: 'Ish topish' }).uncheck();
  await forward();
  await expect(a.locator('.pq-given')).not.toContainText('Ish topish');
  await a.reload();
  await expect(a.locator('.pq-given li')).toHaveCount(4);
  await expect(a.locator('.pq-given')).toContainText(HOURS);
  await expect(a.locator('.pq-given')).toContainText(
    'Grant yoki stipendiya yutish, O‘z biznesimni',
  );
  await expect(a.locator('.pq-given')).toContainText(IDEA);
  // grantlar: moslik oynasi shu javob bilan ochiladi, lekin rozilik berilmaguncha saqlanmagan
  await a.goto('/#grantlar/moslik');
  await expect(a.locator('.gr-form select').first()).toHaveValue('bachelor');
  await expect(a.locator('.gr-form .fn-check input')).not.toBeChecked();

  // ── 2) yozuvlarini qo'shadi: hammasi «o'zi kiritgan» ──
  await a.goto('/#pasport/yozuvlar');
  await expect(a.locator('.pp-item')).toHaveCount(0);
  await a.locator('.pp-about').getByRole('button', { name: 'Tahrirlash' }).click();
  let sheet = a.getByRole('dialog');
  await sheet.getByLabel(/^CV’dagi ism/).fill(NAME);
  await sheet.getByLabel('Kasb yoki maqsad').fill('Savdo bo‘yicha mutaxassis');
  await sheet.getByLabel('Telefon').fill(PHONE);
  await sheet.getByRole('button', { name: 'Saqlash' }).click();
  await expect(sheet).toHaveCount(0);
  const add = async (kind: string, fill: (d: Locator) => Promise<void>) => {
    await a
      .getByRole('group', { name: 'Yozuv qo‘shish' })
      .getByRole('button', { name: kind, exact: true })
      .click();
    sheet = a.getByRole('dialog');
    await fill(sheet);
    await sheet.getByRole('button', { name: 'Saqlash' }).click();
    await expect(sheet).toHaveCount(0);
  };
  await add('Ko‘nikma', (d) => d.getByRole('textbox').first().fill('Сотувчилик ва ҳисоб-китоб'));
  await add('Loyiha', (d) => d.getByRole('textbox').first().fill('Maktab uchun onlayn do‘kon'));
  await add('Boshqa sertifikat', (d) => d.getByRole('textbox').first().fill('Excel kursi'));
  await expect(a.locator('.pp-item')).toHaveCount(3);
  // ── 3) CV: telefon o'zi belgilamaguncha yo'q; ism va kirill matn PDFda butun; bo'sh bo'lim chiqmaydi ──
  await a.goto('/#pasport/cv');
  await a.getByRole('radio', { name: /^Grant uchun/ }).check();
  await a.getByRole('button', { name: 'Oldindan ko‘rish' }).click();
  await expect(a.locator('canvas[data-drawn]').first()).toBeVisible();
  const cvText = async () => {
    const [file] = await Promise.all([
      a.waitForEvent('download'),
      a.getByRole('button', { name: 'PDF yuklab olish' }).click(),
    ]);
    return (await pdfPages(fs.readFileSync(await file.path()))).map(dense);
  };
  const pages = await cvText();
  expect(pages).toHaveLength(1);
  // bir xil ko'rinadigan apostroflar bitta belgiga keltiriladi — harflar esa aynan
  const plain = (s: string) => dense(s).replace(/[ʻʼ‘’']/g, '’');
  expect(plain(pages[0])).toContain(plain(NAME));
  expect(pages[0]).toContain(dense('Сотувчилик ва ҳисоб-китоб'));
  expect(pages[0]).not.toContain(dense(PHONE));
  // savollarga javoblar CV'ga chiqmaydi
  for (const x of [IDEA, HOURS, 'stipendiya', 'Bakalavriatda'])
    expect(plain(pages[0])).not.toContain(plain(x));
  for (const empty of ['Ish tajribasi', 'Volontyorlik', own.login])
    expect(plain(pages[0])).not.toContain(plain(empty));
  await a.getByRole('checkbox', { name: /^Telefon/ }).check();
  expect((await cvText())[0]).toContain(dense(PHONE));
  await a.getByRole('button', { name: 'Tanlovni saqlash' }).click();
  await expect(a.locator('.pp-drafts li')).toHaveCount(1);

  // ── 4) boshqa hisob javob, qoralama va yozuvni ololmaydi; administrator faqat javobni o'z bo'limida o'qiydi ──
  const mine = (await call(a, '/api/passport')).json as unknown as {
    cvs: { id: string }[];
    items: { id: string; v: number }[];
  };
  const other = await newcomer(browser, 'Begona');
  const b = other.page;
  const theirs = await call(b, '/api/passport');
  for (const id of [mine.cvs[0].id, ...mine.items.map((i) => i.id)])
    expect(theirs.text).not.toContain(id);
  for (const p of [b, c]) {
    const r = await call(p, '/api/passport');
    expect(r.json).toMatchObject({ answers: {} });
    expect(r.text).not.toContain(IDEA);
  }
  for (const q of ['', '?view=people', '?view=texts&id=idea', '?view=person&id=' + own.id]) {
    const r = await call(b, '/api/passport/desk' + q);
    expect(r.status).toBe(403);
    expect(r.text).not.toContain(IDEA);
  }
  await b.goto('/#ishlar/men-haqimda');
  await expect(b.locator('.aq')).toHaveCount(0);
  await c.goto('/#ishlar/men-haqimda/natijalar');
  const result = (name: string) => c.locator('.aq-result').filter({ hasText: name });
  await expect(result('Yaqin 1–2 yilda')).toContainText('O‘z biznesimni boshlash1 · 100 %');
  await expect(result('Ta’lim bosqichingiz qaysi?')).toContainText('1 kishi javob bergan');
  await expect(c.locator('.aq')).not.toContainText(IDEA);
  await result('Amalga oshirmoqchi')
    .getByRole('link', { name: /^Yozilgan javoblar/ })
    .click();
  await expect(c.locator('.aq-texts')).toContainText(IDEA);
  await c.goto('/#ishlar/men-haqimda/odamlar');
  await c.getByRole('searchbox', { name: 'Ism yoki login' }).fill(own.login);
  await c.locator('.fn-rows a').filter({ hasText: own.login }).click();
  const person = c.locator('.aq-person');
  for (const x of [IDEA, HOURS, 'Bakalavriatda o‘qiydigan']) await expect(person).toContainText(x);
  // CV va yozuvlar administratorga ko'rinmaydi
  for (const x of [NAME, PHONE, 'Excel kursi']) await expect(person).not.toContainText(x);
  // javob berilgan savolning turi o'zgarmaydi va o'chirilmaydi
  await c.goto('/#ishlar/men-haqimda');
  await expect(askRow('Qaysi vaqt qulay?')).toContainText('1 kishi javob bergan');
  await expect(c.getByRole('button', { name: 'O‘chirish: Qaysi vaqt qulay?' })).toHaveCount(0);
  await c.getByRole('button', { name: 'Tahrirlash: Qaysi vaqt qulay?' }).click();
  form = c.getByRole('dialog');
  await expect(form.getByRole('radio', { name: 'O‘zi yozadi' })).toBeDisabled();
  await form.getByRole('button', { name: 'Bekor qilish' }).click();
  expect(
    (await call(b, '/api/passport', 'POST', { op: 'drop', id: mine.items[0].id })).status,
  ).toBe(404);

  // ── 5) havola: avval ommaviy nusxa, keyin manzil; mehmon faqat tanlanganini ko'radi ──
  await a.goto('/#pasport/havola');
  await expect(a.getByRole('button', { name: 'To‘g‘ri, havola yaratish' })).toHaveCount(0);
  await a.locator('[data-section="project"] .pp-check input').first().check();
  await a.locator('[data-section="document"] .pp-check input').first().check();
  await a.getByRole('button', { name: 'Ommaviy nusxani ko‘rish' }).click();
  await expect(a.getByRole('region', { name: 'Ommaviy nusxa' })).toContainText('Maktab uchun');
  await a.getByRole('button', { name: 'To‘g‘ri, havola yaratish' }).click();
  const address = await a.getByRole('textbox', { name: 'Havola manzili' }).inputValue();
  const guest = await browser.newContext();
  const g = await guest.newPage();
  await g.goto(address);
  const shown = g.locator('article.pf');
  await expect(shown).toContainText('Maktab uchun onlayn do‘kon');
  await expect(shown).toContainText('O‘zi kiritgan');
  await expect(shown).not.toContainText('UniStay tasdiqlagan');
  for (const secret of [PHONE, own.login, own.id, 'Сотувчилик', IDEA])
    expect(await g.locator('body').innerText()).not.toContain(secret);
  // begona sahifa manzilni bilmasa ham, bilsa ham — boshqa yozuvlarni so'rab ololmaydi
  const token = address.split('#portfolio/')[1];
  const open = (p: Page, key: string) =>
    p.evaluate(async (t) => {
      const r = await fetch('/api/passport?view=public', { headers: { 'X-Share': t } });
      return { status: r.status, cache: r.headers.get('cache-control'), text: await r.text() };
    }, key);
  const raw = await open(g, token);
  expect([raw.status, raw.cache]).toEqual([200, 'private, no-store']);
  for (const id of [own.id, own.login, IDEA, 'answers', ...mine.items.map((i) => i.id)])
    expect(raw.text).not.toContain(id);

  // ── 6) yangi manzil → eskisi yopiq; keyin yopiladi: ochiq turgan oyna, orqaga qaytish va yangi so'rov ham yopiq ──
  await a.getByRole('button', { name: 'Yangi manzil olish' }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Yangi manzil', exact: true }).click();
  const box = a.getByRole('textbox', { name: 'Havola manzili' });
  await expect(box).not.toHaveValue(address);
  const next = await box.inputValue();
  expect((await open(g, token)).status).toBe(404);
  await g.reload();
  await expect(g.getByText('Bu havola ishlamaydi')).toBeVisible();
  await g.goto(next);
  await expect(shown).toContainText('Maktab uchun onlayn do‘kon');
  await g.goto('/#kutubxona');
  await a.getByRole('button', { name: 'Havolani yopish' }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Yopish', exact: true }).last().click();
  await expect(a.getByText('Profilingiz yopiq')).toBeVisible();
  await g.goBack();
  await expect(g.getByText('Bu havola ishlamaydi')).toBeVisible();
  await expect(shown).toHaveCount(0);
  const shut = await open(g, next.split('#portfolio/')[1]);
  expect([shut.status, shut.cache]).toEqual([404, 'private, no-store']);

  // ── 7) sertifikat: savollar to'liq bo'lmasa sinov ham yopiq; to'liq bo'lsa bitta va pasportda o'zi chiqadi ──
  const load = async (topic: number) => {
    const text = [1, 2, 3].map((n) => `${n}. ${topic}-mavzu ${n}-savol?\nA) yo‘q\n*B) ha`);
    const r = await call(c, '/api/exam', 'POST', {
      scope: 'admin',
      input: { op: 'import', topic: 'm' + topic, text: text.join('\n\n'), replace: true },
    });
    expect(r.status, r.text).toBe(200);
  };
  const final = async () => {
    const start = await call(a, '/api/exam', 'POST', {
      scope: 'me',
      input: { op: 'start', mode: 'final' },
    });
    expect(start.status, start.text).toBe(200);
    const run = start.json as { run: string; items: { id: string }[] };
    const end = await call(a, '/api/exam', 'POST', {
      scope: 'me',
      input: {
        op: 'finish',
        run: run.run,
        answers: Object.fromEntries(run.items.map((i) => [i.id, 1])),
      },
    });
    expect(end.status, end.text).toBe(200);
    return end.json as { pct: number; cert?: string };
  };
  for (let t = 1; t <= 14; t++) await load(t);
  const short = await call(a, '/api/exam', 'POST', {
    scope: 'me',
    input: { op: 'start', mode: 'final' },
  });
  expect([short.status, short.json.code]).toEqual([409, 'FINAL_NOT_READY']);
  await load(15);
  const cert = (await final()).cert!;
  expect(cert).toMatch(/^TA-/);
  await a.goto('/#pasport/yozuvlar');
  await a.reload();
  const platform = a.locator('.pp-platform');
  await expect(platform.getByText(cert)).toHaveCount(1);
  await expect(platform.locator('.pp-item')).toHaveCount(1);
  await g.goto('/#sertifikat/' + cert);
  await expect(g.locator('.cert-valid')).not.toHaveClass(/is-off/);
  const known = await call(g, '/api/exam?cert=' + cert);
  for (const secret of ['"pct"', '"group"', '"uid"', own.id, own.login, 'portfolio'])
    expect(known.text).not.toContain(secret);

  // ── 8) bekor qilindi: QR haqiqiy demaydi, CV va havolaga chiqmaydi ──
  const off = await call(c, '/api/exam', 'POST', {
    scope: 'admin',
    input: { op: 'cert-off', id: cert, why: 'Sinov uchun' },
  });
  expect(off.status, off.text).toBe(200);
  await g.reload();
  await expect(g.locator('.cert-valid.is-off')).toContainText('bekor qilingan');
  expect((await call(g, '/api/exam?cert=' + cert)).text).not.toContain('Sinov uchun');
  await a.reload();
  await expect(platform).toContainText('Bekor qilingan');
  await a.goto('/#pasport/cv');
  await expect(a.locator('[data-section="project"]').first()).toBeVisible();
  await expect(a.locator('[data-section="cert"]')).toHaveCount(0);

  // ── 9) server qayta ishga tushdi: hammasi joyida; modul yopilsa — menyu, manzil, API va havola yopiq ──
  await modules(on, adminId);
  await a.goto('/#pasport');
  await a.reload();
  await expect(a.locator('.pq-given')).toContainText(IDEA);
  await a.goto('/#pasport/yozuvlar');
  await expect(a.locator('.pp-own .pp-item')).toHaveCount(3);
  await modules('+exam,+admin-tasks,+staff-duties,+my-cabinet', adminId);
  await a.reload();
  await expect(a.locator('.feature-closed')).toBeVisible();
  await expect(a.locator('a[href^="#pasport"]')).toHaveCount(0);
  for (const p of [a, g, c])
    for (const url of ['/api/passport', '/api/passport/desk']) {
      const r = await call(p, url);
      expect([r.status, r.json.code]).toEqual([404, 'MODULE_DISABLED']);
    }
  await c.goto('/#ishlar');
  await c.reload();
  await expect(c.getByRole('button', { name: 'Vazifa qo‘shish' })).toBeVisible();
  await expect(c.locator('a[href="#ishlar/men-haqimda"]')).toHaveCount(0);
  expect((await open(g, token)).status).toBe(404);
  expect((await call(a, '/api/passport', 'POST', { op: 'close' })).status).toBe(404);
  for (const x of [chief, guest, own.ctx, other.ctx]) await x.close();
});

/* ───────────── 20: foydalanuvchilar bozori ───────────── */

test('20: bozor, savdo hammaga ochiq — kurssiz odam e’lon beradi → qoida tasdig‘isiz chiqmaydi → rad, tuzatish, nashr → ikki xaridor yozishmasi aralashmaydi → sotilgan qaytmaydi → modul yopilsa yopiq', async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const base = '+admin-tasks,+staff-duties,+my-cabinet,+smart-search,+cms';
  const modules = async (list: string, admin = '') => {
    extraEnv = { UNISTAY_MODULES: list, STUDYQUEST_ADMIN_UIDS: admin };
    await stopServer();
    await startServer();
  };
  const title = 'Sinov so‘zanasi ' + hex();
  const api = '/api/market';
  const search = async (p: Page) =>
    (await call(p, '/api/search', 'POST', { q: title, ui: 'uz' })).text;
  const say = async (p: Page, text: string) => {
    await p.getByLabel('Xabar', { exact: true }).fill(text);
    await p.getByRole('button', { name: 'Yuborish', exact: true }).click();
  };
  /** Modul yopiq: menyuda yo'q, manzil «yopiq» deydi, o'qish ham, yozish ham, rasm ham 404. */
  const shut = async (p: Page) => {
    await p.goto('/#bozor');
    await p.reload();
    await expect(p.locator('.feature-closed')).toBeVisible();
    await expect(p.locator('a[href^="#bozor"]')).toHaveCount(0);
    for (const [url, method, body] of [
      [api],
      [api + '?view=mine'],
      [api + '?view=desk'],
      [api, 'POST', { op: 'block', item: 'm_' + 'a'.repeat(16) }],
      [api + '/pic', 'POST', {}],
      [api + '/pic/aaaaaaaaaaaaaaaaaaaaaaaa'],
    ] as [string, string?, object?][]) {
      const r = await call(p, url, method, body);
      expect([url, r.status, r.json.code]).toEqual([url, 404, 'MODULE_DISABLED']);
    }
  };

  // ── 1) xodimlar tayyorlanadi; bozor hali yopiq ──
  await modules(base);
  const chief = await browser.newContext(),
    desk = await browser.newContext();
  const c = await chief.newPage(),
    m = await desk.newPage();
  const adminId = await staffIn(c, 'bozor.admin.' + hex(), 'Bozor Admini', 'admin');
  const modId = await staffIn(m, 'bozor.moder.' + hex(), 'Bozor Moderatori', 'mentor');
  const sotuvchi = await newcomer(browser, 'Sotuvchi');
  const s = sotuvchi.page;
  await shut(s);
  await modules(base + ',+marketplace,+market-sellers', adminId);
  // xodim (mentor) navbatni faqat «Moderator» vakolati berilgach ko'radi
  for (const [duties, status] of [
    [[], 403],
    [['moderator'], 200],
  ] as [string[], number][]) {
    if (duties.length) {
      const people = (await call(c, '/api/admin/staff')).json.people as { id: string; v: number }[];
      const given = await call(c, '/api/admin/staff', 'POST', {
        op: 'duties',
        uid: modId,
        duties,
        v: people.find((x) => x.id === modId)!.v,
      });
      expect(given.status, given.text).toBe(200);
    }
    expect((await call(m, api + '?view=desk')).status).toBe(status);
  }

  // ── 2) kursi, guruhi va obunasi yo'q odam telefondan e'lon beradi ──
  await s.goto('/#bozor');
  await s.reload();
  await expect(s.getByRole('heading', { level: 1, name: 'Marketplace' })).toBeVisible();
  await s.getByRole('link', { name: 'E’lon berish' }).click();
  const form = s.locator('form.mk-form');
  const about = form.getByLabel(/^Qisqa tavsif/);
  await form.getByLabel(/^Turi/).selectOption({ label: 'Hunarmandchilik' });
  await form.getByLabel(/^Holati/).selectOption({ label: 'Yangi' });
  await form.getByLabel('Nomi', { exact: true }).fill(title);
  await about.fill('Qo‘lda tikilgan. Telefon: +998 90 123 45 67');
  await expect(form.getByRole('alert')).toContainText('Matnda bor');
  await about.fill('Qo‘lda tikilgan, paxta matoga ipak ip bilan.');
  await expect(form.getByRole('alert')).toHaveCount(0);
  // juda kichik rasm sababi bilan qaytadi, to'g'risi yuklanadi
  const file = form.locator('input[type=file]');
  await file.setInputFiles('tests/fixtures/white-bg.png');
  await expect(form.getByRole('alert')).toContainText('kichik');
  await file.setInputFiles('public/skins/daftar/cover-crm-360.webp');
  await expect(form.locator('.mk-pics img')).toHaveCount(1);
  await expect(form.getByRole('alert')).toHaveCount(0);
  await form.getByLabel('Kelishiladi').uncheck();
  await form.getByLabel(/^Narxi, so‘m/).fill('650000');
  await form.getByLabel(/^Hudud/).selectOption({ label: 'Surxondaryo' });
  await form.getByLabel('Uchrashib topshiriladi').check();
  await form.getByLabel(/^Bu kimniki/).selectOption({ label: 'O‘z ishi' });
  // qoidalar tasdiqlanmaguncha faqat qoralama saqlanadi
  const send = form.getByRole('button', { name: 'Tekshiruvga yuborish' });
  await expect(send).toHaveCount(0);
  await form.getByRole('button', { name: 'Qoralama saqlash' }).click();
  await expect(s).toHaveURL(/#bozor\/elonlarim\/m_/);
  await expect(s.locator('.mk-state')).toContainText('Qoralama');
  const id = s.url().split('/').pop()!;
  const mine = async () =>
    (await call(s, api + '?view=edit&id=' + id)).json as {
      v: number;
      data: { pics: string[]; price: number; title: string };
    };

  // ── 3) qoidalarni bosh administrator tasdiqlamaguncha e'lon tekshiruvga ham ketmaydi ──
  const early = await call(s, api, 'POST', { op: 'submit', id, v: (await mine()).v, agree: true });
  expect(early.status, early.text).toBe(409);
  const draft = (await call(m, api + '?view=rules')).json as { hash: string; chief: boolean };
  expect(draft.chief).toBe(false);
  expect((await call(m, api, 'POST', { op: 'rules', hash: draft.hash })).status).toBe(403);
  await c.goto('/#ishlar/bozor/qoidalar');
  await c.reload();
  await expect(c.getByText('Bu — loyiha')).toBeVisible();
  await c.getByRole('button', { name: 'Ruscha' }).click();
  await expect(c.locator('.mk-rules')).toContainText('Мошенничество');
  await c.getByRole('button', { name: 'Qoidalarni tasdiqlash' }).click();
  await c.getByRole('dialog').getByRole('button', { name: 'Tasdiqlash', exact: true }).click();
  await expect(c.getByText(/^Qoidalar tasdiqlangan:/)).toBeVisible();
  await s.reload();
  await expect(send).toBeDisabled();
  await form.getByLabel(/Marketplace qoidalariga rioya qilaman/).check();
  await send.click();
  await expect(s.locator('.mk-state')).toContainText('Tekshiruvda');

  // ── 4) tasdiqlanmagan e'lon hech qayerda chiqmaydi ──
  const xaridor = await newcomer(browser, 'Xaridor'),
    ikkinchi = await newcomer(browser, 'Ikkinchi', '/#royxat', false);
  const b1 = xaridor.page,
    b2 = ikkinchi.page;
  const guest = await browser.newContext();
  const g = await guest.newPage();
  await g.goto('/');
  const pic = '/pic/' + (await mine()).data.pics[0];
  const hidden = async () => {
    await b1.goto('/#bozor');
    await b1.reload();
    await expect(b1.getByRole('heading', { level: 1 })).toHaveText('Marketplace');
    await expect(b1.locator('.mk-card')).toHaveCount(0);
    expect((await call(b1, api)).text).not.toContain(title);
    expect((await call(b1, api + '?id=' + id)).status).toBe(404);
    expect((await call(b1, api + pic)).status).toBe(404);
    expect(await search(b1)).not.toContain(id);
    expect((await call(b1, api, 'POST', { op: 'say', item: id, text: 'Salom' })).status).toBe(404);
  };
  await hidden();
  for (const url of [api, api + '?id=' + id, api + pic])
    expect((await call(g, url)).status).toBe(401);
  // oddiy odam moderator amalini bajara olmaydi, sotuvchiga xodim vakolati berilmagan
  for (const p of [s, b1]) {
    expect((await call(p, api + '?view=desk')).status).toBe(403);
    const v = (await mine()).v;
    const try1 = await call(p, api, 'POST', {
      op: 'approve',
      id,
      v,
      seen: ['allowed', 'private', 'rights', 'graded', 'clear'],
    });
    expect(try1.status).toBe(403);
  }

  // ── 5) moderator sababini yozib qaytaradi, sotuvchi sababni o'qib tuzatadi, keyin nashr ──
  await m.goto('/#ishlar');
  await m.reload();
  const row = m.locator('.dk-row').filter({ hasText: title });
  await expect(row).toHaveCount(1);
  await row.getByRole('link').first().click();
  const kase = m.getByTestId('market-case');
  await kase.getByRole('button', { name: 'Tuzatishga qaytarish' }).click();
  const sheet = m.getByRole('dialog');
  await sheet.getByLabel(/^Sababi/).selectOption({ label: 'Rasm yoki tavsif tushunarsiz' });
  await sheet.getByLabel('Izoh').fill('O‘lchamini yozing.');
  await sheet.getByRole('button', { name: 'Qaytarish' }).click();
  await expect(sheet).toHaveCount(0);
  await s.goto('/#home');
  await s.reload();
  await expect(s.locator('.td')).toContainText(title);
  await s.goto('/#bozor/elonlarim/' + id);
  await expect(s.locator('.mk-decision')).toContainText('O‘lchamini yozing.');
  await expect(s.locator('.mk-state')).toContainText('Tuzatish kerak');
  await about.fill('Qo‘lda tikilgan, paxta matoga ipak ip bilan. 90 × 120 sm.');
  await form.getByLabel(/Marketplace qoidalariga rioya qilaman/).check();
  await send.click();
  await expect(s.locator('.mk-state')).toContainText('Tekshiruvda');
  const approve = async () => {
    await m.goto('/#ishlar/bozor/' + id);
    await m.reload();
    await kase.getByRole('button', { name: 'Tasdiqlash' }).click();
    const ok = sheet.getByRole('button', { name: 'Saytga chiqarish' });
    for (const box of await sheet.getByRole('checkbox').all()) {
      await expect(ok).toBeDisabled();
      await box.check();
    }
    await ok.click();
    await expect(sheet).toHaveCount(0);
  };
  await approve();

  // ── 6) endi hamma ko'radi; shaxsiy ma'lumot yo'q ──
  await b1.reload();
  await expect(b1.locator('.mk-card')).toHaveCount(1);
  expect(await search(b1)).toContain(id);
  await b1.locator('.mk-card').click();
  await expect(b1.getByRole('heading', { level: 1 })).toHaveText(title);
  await expect(b1.locator('.mk-ask')).toContainText('Sotuvchi: Sotuvchi S.');
  const open = await call(b1, api + '?id=' + id);
  for (const secret of [sotuvchi.id, sotuvchi.login, 'Sinovov', '"owner', '"phone', '"email'])
    expect(open.text).not.toContain(secret);
  expect((await call(b1, api + pic)).status).toBe(200);
  expect((await call(g, api)).status).toBe(401);

  // ── 7) ikki xaridor yozadi: suhbatlar aralashmaydi, uchinchi odam va shikoyatsiz moderator o'qiy olmaydi ──
  await say(b1, 'Birinchi xaridor savoli');
  await expect(b1).toHaveURL(/#bozor\/xabarlar\/mc_/);
  await b2.goto('/#bozor/' + id);
  await say(b2, 'Ikkinchi xaridor savoli');
  await expect(b2).toHaveURL(/#bozor\/xabarlar\/mc_/);
  const chat1 = b1.url().split('/').pop()!,
    chat2 = b2.url().split('/').pop()!;
  expect(chat1).not.toBe(chat2);
  await s.goto('/#bozor/xabarlar');
  await expect(s.locator('.mk-rows > li')).toHaveCount(2);
  await s.goto('/#bozor/xabarlar/' + chat1);
  await expect(s.locator('.tg-thread')).toContainText('Birinchi xaridor savoli');
  await expect(s.locator('.tg-thread')).not.toContainText('Ikkinchi');
  await say(s, 'Javob faqat birinchisiga');
  await expect(s.locator('.tg-msg.mine')).toHaveCount(1);
  await b1.reload();
  await expect(b1.locator('.tg-thread')).toContainText('Javob faqat birinchisiga');
  await b2.reload();
  await expect(b2.locator('.tg-thread')).toContainText('Ikkinchi xaridor savoli');
  await expect(b2.locator('.tg-thread')).not.toContainText('birinchisiga');
  for (const [p, chat] of [
    [b2, chat1],
    [b1, chat2],
    [m, chat1],
    [c, chat2],
  ] as [Page, string][]) {
    const r = await call(p, api + '?view=chat&id=' + chat);
    expect([r.status, r.text.includes('xaridor')]).toEqual([404, false]);
    expect((await call(p, api, 'POST', { op: 'say', chat, text: 'begona' })).status).toBe(404);
  }
  expect((await call(b2, api + '?view=chats')).text).not.toContain(chat1);

  // ── 8) shikoyat: moderator faqat shu suhbatni o'qiydi, o'qigani jurnalga yoziladi ──
  await b1.locator('.tg-head').getByRole('button', { name: 'Shikoyat' }).click();
  const complain = b1.getByRole('dialog');
  await complain.getByLabel('Firibgarlik yoki yolg‘on ma’lumot').check();
  await complain.getByRole('button', { name: 'Yuborish' }).click();
  await expect(complain).toHaveCount(0);
  await m.goto('/#ishlar');
  await m.reload();
  await m
    .locator('.dk-row')
    .filter({ hasText: 'Shikoyat: ' + title })
    .getByRole('link')
    .first()
    .click();
  const report = m.getByTestId('market-report');
  await expect(report).toContainText('Birinchi xaridor savoli');
  await expect(report).not.toContainText('Ikkinchi xaridor savoli');
  const seen = await owner(async (db) =>
    Number(
      (
        await db.query(
          `select count(*) as n from decision_log where action = 'market.chat_read' and actor_id = $1`,
          [modId],
        )
      ).rows[0].n,
    ),
  );
  expect(seen).toBeGreaterThan(0);
  await report.getByRole('button', { name: 'Qaror chiqarish' }).click();
  await sheet.getByRole('button', { name: 'Qoidabuzarlik topilmadi' }).click();
  await expect(sheet).toHaveCount(0);

  // ── 9) nashrdan keyin: narx darhol, nomi esa faqat qayta tekshiruvdan so'ng o'zgaradi ──
  await s.goto('/#bozor/elonlarim/' + id);
  await form.getByLabel(/^Narxi, so‘m/).fill('600000');
  await form.getByRole('button', { name: 'Saytda yangilash' }).click();
  await expect.poll(async () => (await call(b1, api + '?id=' + id)).text).toContain('600000');
  await form.getByLabel('Nomi', { exact: true }).fill(title + ' yangi');
  await form.getByLabel(/Marketplace qoidalariga rioya qilaman/).check();
  await send.click();
  await expect(s.locator('.mk-state')).toContainText('Tekshiruvda');
  expect((await call(b1, api + '?id=' + id)).text).not.toContain(title + ' yangi');
  await m.goto('/#ishlar/bozor/' + id);
  await m.reload();
  await expect(kase).toContainText('Saytda eski nusxa turibdi');
  await approve();
  expect((await call(b1, api + '?id=' + id)).text).toContain(title + ' yangi');

  // ── 10) sotildi: ro'yxat, qidiruv va yangi xaridorga yopiq, qayta faol bo'lmaydi ──
  await s.reload();
  await s.locator('.mk-state').getByRole('button', { name: 'Sotildi' }).click();
  await s.getByRole('dialog').getByRole('button', { name: 'Sotildi' }).click();
  await expect(s.locator('.mk-state .gd-badges')).toContainText('Sotildi');
  const third = await newcomer(browser, 'Uchinchi');
  expect((await call(third.page, api)).text).not.toContain(title);
  expect((await call(third.page, api + '?id=' + id)).status).toBe(404);
  expect(await search(third.page)).not.toContain(id);
  const now = await mine();
  for (const body of [
    { op: 'submit', agree: true },
    { op: 'write', data: now.data },
    { op: 'archive' },
  ])
    expect((await call(s, api, 'POST', { id, v: now.v, ...body })).status).toBe(409);
  const late = await call(third.page, api, 'POST', { op: 'say', item: id, text: 'Hali bormi?' });
  expect([404, 409]).toContain(late.status);

  // ── 11) server qayta ishga tushdi va modul yopildi: menyu, manzil, API, qidiruv va boshqaruv yopiq ──
  await modules(base, adminId);
  await shut(s);
  await shut(m);
  expect(await search(b1)).not.toContain('"item"');
  await c.goto('/#ishlar');
  await c.reload();
  await expect(c.getByRole('button', { name: 'Vazifa qo‘shish' })).toBeVisible();
  await expect(c.locator('a[href^="#ishlar/bozor"]')).toHaveCount(0);
  for (const x of [chief, desk, guest, sotuvchi.ctx, xaridor.ctx, ikkinchi.ctx, third.ctx])
    await x.close();
});

test('20: bozor, hozirgi tartib — faqat administrator sotadi → oddiy odamda e’lon berish yo‘q → u faqat ko‘radi va sotib olish uchun yozadi', async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const api = '/api/market';
  const list = '+admin-tasks,+staff-duties,+my-cabinet,+smart-search,+cms,+marketplace,+finance';
  extraEnv = { UNISTAY_MODULES: list };
  await stopServer();
  await startServer();
  const chief = await browser.newContext();
  const c = await chief.newPage();
  const adminId = await staffIn(c, 'bozor.ega.' + hex(), 'Sayt Egasi', 'admin');
  extraEnv = { UNISTAY_MODULES: list, STUDYQUEST_ADMIN_UIDS: adminId };
  await stopServer();
  await startServer();
  const rules = (await call(c, api + '?view=rules')).json as { hash: string };
  expect((await call(c, api, 'POST', { op: 'rules', hash: rules.hash })).status).toBe(200);
  const title = 'Sinov daftari ' + hex();

  // ── 1) oddiy odam: tugma, bo'lim va sahifa yo'q; server ham rad etadi ──
  const xaridor = await newcomer(browser, 'Xaridor');
  const b = xaridor.page;
  await b.goto('/#bozor');
  await b.reload();
  await expect(b.getByText('Mahsulotlarni faqat UniStay sotadi.')).toBeVisible();
  await expect(b.locator('a[href="#bozor/yangi"], a[href="#bozor/elonlarim"]')).toHaveCount(0);
  for (const path of ['yangi', 'elonlarim']) {
    await b.goto('/#bozor/' + path);
    await expect(
      b.getByRole('heading', { name: 'Hozircha mahsulotni faqat UniStay sotadi' }),
    ).toBeVisible();
    await expect(b.locator('form.mk-form')).toHaveCount(0);
  }
  // qoidalar va maxfiylik matni ham shu tartibni aytadi
  await b.goto('/#bozor/qoidalar');
  await expect(b.locator('.mk-rules section').first()).toContainText('Kim sotadi');
  await expect(b.locator('.mk-rules')).toContainText('bir-biriga narsa sota olmaydi');
  await expect(b.locator('.mk-rules')).not.toContainText('ikki tomon');
  for (const [lang, text] of [
    ['uz', 'mahsulotlarni hozircha faqat UniStay sotadi'],
    ['en', 'for now only UniStay sells products'],
    ['ru', 'товары пока продаёт только UniStay'],
  ])
    expect(await (await b.request.get('/privacy?lang=' + lang)).text()).toContain(text);
  const data = {
    form: 'thing',
    cat: 'craft',
    title,
    about: 'Qo‘lda muqovalangan daftar, 96 varaq.',
    pics: [],
    cond: 'new',
    price: 45000,
    area: 'surxondaryo',
    ship: ['meet'],
    origin: 'made',
    rights: 'thing',
    format: '',
  };
  const no = await call(b, api, 'POST', { op: 'write', id: null, v: 0, data });
  expect([no.status, no.text.includes('faqat administrator')]).toEqual([403, true]);
  expect((await call(b, api + '/pic', 'POST', {})).status).toBe(403);

  // ── 2) administrator qo'yadi va o'zi tekshirib chiqaradi ──
  await c.goto('/#bozor');
  await c.reload();
  await c.getByRole('link', { name: 'E’lon berish' }).click();
  const form = c.locator('form.mk-form');
  await form.getByLabel(/^Turi/).selectOption({ label: 'Hunarmandchilik' });
  await form.getByLabel(/^Holati/).selectOption({ label: 'Yangi' });
  await form.getByLabel('Nomi', { exact: true }).fill(title);
  await form.getByLabel(/^Qisqa tavsif/).fill(data.about);
  await form.locator('input[type=file]').setInputFiles('public/skins/daftar/cover-crm-360.webp');
  await expect(form.locator('.mk-pics img')).toHaveCount(1);
  await form.getByLabel('Kelishiladi').uncheck();
  await form.getByLabel(/^Narxi, so‘m/).fill('45000');
  await form.getByLabel(/^Hudud/).selectOption({ label: 'Surxondaryo' });
  await form.getByLabel('Uchrashib topshiriladi').check();
  await form.getByLabel(/^Bu kimniki/).selectOption({ label: 'O‘z ishi' });
  await form.getByLabel(/Marketplace qoidalariga rioya qilaman/).check();
  await form.getByRole('button', { name: 'Tekshiruvga yuborish' }).click();
  await expect(c.locator('.mk-state')).toContainText('Tekshiruvda');
  expect((await call(b, api)).text).not.toContain(title);
  await c.getByRole('link', { name: 'Tekshirib, saytga chiqarish' }).click();
  await c.getByTestId('market-case').getByRole('button', { name: 'Tasdiqlash' }).click();
  const sheet = c.getByRole('dialog');
  for (const box of await sheet.getByRole('checkbox').all()) await box.check();
  await sheet.getByRole('button', { name: 'Saytga chiqarish' }).click();
  await expect(sheet).toHaveCount(0);

  // ── 3) xaridor topadi, sotib olish uchun yozadi; administrator javob beradi va sotildi deb belgilaydi ──
  await b.goto('/#bozor');
  await b.reload();
  await b.locator('.mk-card').filter({ hasText: title }).click();
  await expect(b.locator('.mk-ask')).toContainText('Sotib olish uchun shu yerdan yozing.');
  await expect(b.getByRole('heading', { name: 'Sotuvchi: UniStay' })).toBeVisible();
  await expect(b.locator('.mk-ask')).toContainText('qaytarib olinmaydi');
  await expect(b.locator('.mk-ask')).toContainText('onlayn to‘lov yo‘q');
  await expect(b.locator('.mk-item')).not.toContainText('Egasi');
  await b.getByLabel('Xabar', { exact: true }).fill('Shuni sotib olmoqchiman');
  await b.getByRole('button', { name: 'Yuborish', exact: true }).click();
  await expect(b).toHaveURL(/#bozor\/xabarlar\/mc_/);
  const chat = b.url().split('/').pop()!;
  const id = (
    (await call(b, api + '?view=chat&id=' + chat)).json as { chat: { item: { id: string } } }
  ).chat.item.id;
  await c.goto('/#bozor/xabarlar/' + chat);
  await expect(c.locator('.tg-thread')).toContainText('Shuni sotib olmoqchiman');
  await c.getByLabel('Xabar', { exact: true }).fill('Yaxshi, kelishdik');
  await c.getByRole('button', { name: 'Yuborish', exact: true }).click();
  await b.goto('/#profile');
  await b.reload();
  await expect(b.locator('[aria-labelledby="cb-market"]')).toContainText(title);
  await expect(b.getByText('Marketplace’dagi e’lonlarim')).toHaveCount(0);
  // ── 4) savdo: kelishuv tushum emas, topshirilganda bitta tushum; tannarx xaridorga hech qayerda chiqmaydi ──
  const income = async () =>
    (
      await owner((o) =>
        o.query(
          `select kind, amount::int, cost::int from ledger where deal_id is not null
                 and item = $1 order by id`,
          [id],
        ),
      )
    ).rows;
  await c.goto('/#ishlar/bozor/' + id);
  const box = c.getByTestId('market-deal');
  await box.getByRole('button', { name: 'Savdoni ochish' }).click();
  const deal = c.getByRole('dialog');
  await deal.getByRole('combobox').selectOption({ index: 1 });
  await deal.getByLabel(/^Sotuv narxi/).fill('45000');
  await deal.getByLabel(/^Tannarx/).fill('20123');
  await deal.getByRole('button', { name: 'Saqlash' }).click();
  await expect(deal).toHaveCount(0);
  await expect(box).toContainText('Kelishildi');
  expect(await income()).toEqual([]);
  const seen = await call(b, api + '?view=chat&id=' + chat);
  expect(seen.text).toContain('agreed');
  expect(seen.text + (await call(b, api)).text).not.toMatch(/20123|2012300|"cost"/);
  await box.getByRole('button', { name: 'Topshirildi' }).click();
  await deal.getByLabel(/^Vaqt/).fill('00:01');
  await deal.getByLabel(/Pul olinganini tekshirdim/).check();
  await snap(c, 'bozor-savdo-topshirish');
  await deal.getByRole('button', { name: 'Tasdiqlash' }).dblclick();
  await expect(deal).toHaveCount(0);
  await expect(box).toContainText('Topshirildi');
  expect(await income()).toEqual([{ kind: 'income', amount: 4_500_000, cost: 2_012_300 }]);
  await snap(c, 'bozor-savdo');
  expect((await call(b, api)).text).not.toContain(title);
  await box.getByRole('button', { name: 'Bekor qilish' }).click();
  await deal.getByLabel('Sababi').fill('Sinov: nuqson topildi');
  await deal.getByLabel(/^Vaqt/).fill('00:01');
  await deal.getByLabel(/Pul qaytarilganini tekshirdim/).check();
  await deal.getByRole('button', { name: 'Savdoni bekor qilish' }).click();
  await expect(deal).toHaveCount(0);
  await expect(box).toContainText('Bekor qilindi');
  expect((await income()).map((x) => [x.kind, x.amount])).toEqual([
    ['income', 4_500_000],
    ['refund', -4_500_000],
  ]);
  for (const x of [chief, xaridor.ctx]) await x.close();
});

/* ───────────── 23: shaxsiy reja ───────────── */

test('23: shaxsiy reja — kursi yo‘q odam reja tuzadi → bajaradi → 120 daqiqa 60 ga tushadi, bajarilgani qoladi → tanaffus → arxiv; begonaga ko‘rinmaydi; modul yopilsa yopiq', async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const modules = async (list: string) => {
    extraEnv = { UNISTAY_MODULES: list };
    await stopServer();
    await startServer();
  };
  await modules('+life-ai,+my-cabinet');
  const own = await newcomer(browser, 'Rejali');
  const a = own.page;
  // «Bugun» kartasidagi taklifdan boshlanadi: kurs ham, guruh ham so'ralmaydi
  await a.locator('a[href="#reja/yangi"]').first().click();
  await expect(a.getByRole('heading', { level: 1, name: 'Rejam' })).toBeVisible();
  await expect(a.getByLabel('Eslatib turilsin')).toHaveCount(0);
  await a.getByText('Kasbni o‘rganish').click();
  await expect(a.locator('.lf-preview li h3')).toHaveCount(3);
  await expect(a.getByLabel('Eslatib turilsin')).not.toBeChecked();
  await a.getByRole('button', { name: 'Rejani boshlash' }).click();
  const week = a.getByTestId('plan-week');
  await expect(week.locator('.lf-task').first()).toBeVisible();
  await expect(a.getByText('Haftasiga 2 soat')).toBeVisible();
  const name = await week.locator('.lf-task b').first().innerText();
  await a
    .getByRole('button', { name: 'Bajarildi: ' + name })
    .first()
    .click();
  await expect(week.locator('.lf-task[data-done]')).toHaveCount(1);
  await expect(a.locator('.lf-bar')).toContainText('Bajarilgan qadamlar: 1 /');

  // hozirgi va yangi reja yonma-yon; bekor qilinsa hech narsa o'zgarmaydi
  await a.getByRole('button', { name: 'Vaqt va muddat' }).click();
  const box = a.getByRole('dialog');
  await expect(a.getByTestId('plan-compare')).toHaveCount(0);
  await box.getByLabel('Haftada bo‘sh vaqt').selectOption('60');
  await expect(a.getByTestId('plan-compare').locator('section')).toHaveCount(2);
  await box.getByRole('button', { name: 'Bekor qilish' }).click();
  await expect(a.getByText('Haftasiga 2 soat')).toBeVisible();
  await a.getByRole('button', { name: 'Vaqt va muddat' }).click();
  await box.getByLabel('Haftada bo‘sh vaqt').selectOption('60');
  await box.getByRole('button', { name: 'Yangi rejani tasdiqlash' }).click();
  await expect(a.getByText('Haftasiga 1 soat')).toBeVisible();
  await expect(week.locator('.lf-task[data-done]')).toHaveCount(1);
  await expect(a.locator('.lf-bar')).toContainText('Bajarilgan qadamlar: 1 /');

  // o'z vazifasi qo'shiladi va «Bugun»da eng yaqin qadam ko'rinadi
  await week.getByRole('button', { name: 'Vazifa qo‘shish' }).click();
  await box.getByLabel('Vazifa').fill('Ustoz bilan gaplashish');
  await box.getByLabel('Qancha vaqt oladi?').selectOption('15');
  await box.getByRole('button', { name: 'Saqlash' }).click();
  await expect(box).toHaveCount(0);
  await a.reload();
  await expect(week).toContainText('Ustoz bilan gaplashish');
  await a.goto('/#home');
  await expect(a.locator('a[href^="#reja/lp_"]').first()).toBeVisible();

  // begona odam: ro'yxatida yo'q, belgisi bilan ham ochilmaydi
  const plan = ((await call(a, '/api/life')).json as { plans: { id: string; v: number }[] })
    .plans[0];
  const other = await newcomer(browser, 'Begona');
  expect((await call(other.page, '/api/life?plan=' + plan.id)).status).toBe(404);
  expect(
    (await call(other.page, '/api/life', 'POST', { op: 'archive', id: plan.id, v: plan.v })).status,
  ).toBe(404);

  // tanaffus: «Bugun»dan yo'qoladi; davom ettirish va arxiv
  await a.goto('/#reja');
  await a.getByRole('button', { name: 'Tanaffus' }).click();
  await expect(a.getByText('Eslatma kelmaydi va reja «Bugun»da chiqmaydi.')).toBeVisible();
  await a.goto('/#home');
  await a.reload();
  await expect(a.locator('main')).toBeVisible();
  await expect(a.locator('a[href^="#reja/lp_"]')).toHaveCount(0);
  await a.goto('/#reja');
  await a.getByRole('button', { name: 'Davom ettirish' }).click();
  await a.getByRole('button', { name: 'Arxivlash' }).click();
  await a.getByRole('link', { name: 'Arxiv' }).click();
  await a.locator('.lf-old a').click();
  await expect(a.locator('.lf-past')).toContainText(name);
  await expect(a.getByRole('button', { name: 'Vaqt va muddat' })).toHaveCount(0);

  // modul yopiq: menyu, manzil va API
  await modules('+my-cabinet');
  await a.goto('/#reja');
  await a.reload();
  await expect(a.locator('.feature-closed')).toBeVisible();
  await expect(a.locator('a[href^="#reja"]')).toHaveCount(0);
  const r = await call(a, '/api/life');
  expect([r.status, r.json.code]).toEqual([404, 'MODULE_DISABLED']);
  for (const x of [own.ctx, other.ctx]) await x.close();
});

/* ───────────── yo'l xaritasi ───────────── */

test('23: yo‘l xaritasi — odam talab va CV yuboradi → yordamchi xodim matndan tuzadi va yuboradi → qabul qilinadi va shaxsiy reja ochiladi; vakolatsiz xodimga yopiq', async ({
  browser,
  page,
}) => {
  test.setTimeout(150_000);
  const modules = async (list: string, admin = '') => {
    extraEnv = { UNISTAY_MODULES: list, STUDYQUEST_ADMIN_UIDS: admin };
    await stopServer();
    await startServer();
  };
  const on = '+life-ai,+roadmaps,+passport,+my-cabinet,+admin-tasks,+staff-duties';
  await modules(on);
  const chief = await browser.newContext();
  const c = await chief.newPage();
  const adminId = await staffIn(c, 'xarita.admin.' + hex(), 'Xarita Admini', 'admin');
  const helper = await staffIn(page, 'xarita.' + hex(), 'Yordamchi Sinovov', 'moderator');
  await modules(on, adminId);
  await page.goto('/#ishlar/xarita');
  await expect(page.locator('.rm')).toHaveCount(0);
  expect((await call(page, '/api/roadmaps/desk')).status).toBe(403);

  // odam: talab va o'z CV'si
  const own = await newcomer(browser, 'Maqsadli');
  const a = own.page;
  await owner(async (c) => {
    await c.query(`insert into passports (user_id, data) values ($1, $2)`, [
      own.id,
      JSON.stringify({ about: 'Savdoda ikki yil ishladim', phone: '+998900000001' }),
    ]);
    await c.query(
      `insert into passport_cvs (id, user_id, title, data) values ($1, $2, 'Ish uchun CV', $3)`,
      [
        'cv_' + hex() + hex(),
        own.id,
        JSON.stringify({
          purpose: 'job',
          lang: 'uz',
          contact: { phone: true, email: false, place: false, link: false },
          headline: true,
          sections: [{ key: 'about', on: true, ids: [] }],
        }),
      ],
    );
  });
  await a.goto('/#reja/xarita');
  await a
    .getByLabel('Nimaga erishmoqchisiz va hozir qayerdasiz?')
    .fill('Yarim yilda savdo bo‘limi rahbari bo‘lmoqchiman');
  await a.getByLabel('CV biriktirish (ixtiyoriy)').selectOption({ label: 'Ish uchun CV' });
  await a.getByRole('button', { name: 'So‘rov yuborish' }).click();
  await expect(a.getByTestId('road-waiting')).toContainText('Yarim yilda savdo');
  await a.getByText('Yuborilgan CV nusxasi').click();
  await expect(a.getByTestId('road-waiting')).toContainText('Savdoda ikki yil');
  await expect(a.getByTestId('road-waiting')).not.toContainText('998900000001');

  // vakolat berilgach bo'lim ochiladi
  const people = (await call(c, '/api/admin/staff')).json.people as { id: string; v: number }[];
  const given = await call(c, '/api/admin/staff', 'POST', {
    op: 'duties',
    uid: helper,
    duties: ['roadmap'],
    v: people.find((x) => x.id === helper)!.v,
  });
  expect(given.status, given.text).toBe(200);
  await page.goto('/#ishlar/xarita');
  await page.reload();
  await page.locator('.rm-list a', { hasText: 'Maqsadli' }).click();
  await expect(page.locator('.rm-ask')).toContainText('Savdoda ikki yil');
  await expect(page.locator('.rm-ask')).not.toContainText('998900000001');
  await expect(page.getByRole('link', { name: '«Men haqimda» javoblarini ko‘rish' })).toHaveCount(
    0,
  );
  const go = page.getByRole('button', { name: 'Yuborish', exact: true });
  await expect(go).toBeDisabled();
  await page.getByLabel('Nomi', { exact: true }).fill('Savdo rahbari yo‘li');
  await page.getByRole('button', { name: 'Matndan qo‘yish' }).click();
  const box = page.getByRole('dialog');
  await box
    .getByLabel('Yo‘l xaritasi matni')
    .fill(
      '# Tayyorgarlik\nHozirgi natijani hisoblash | 45 | Uch oylik savdo yozildi\nhar hafta: Sotuv mashqi | 60\n# Rahbarlik\nKichik jamoani boshqarish | 120',
    );
  await expect(box.getByRole('status')).toContainText('2 bosqich, 3 vazifa');
  await box.getByRole('button', { name: 'Qo‘yish' }).click();
  await expect(page.locator('.rm-stage')).toHaveCount(2);
  await page.getByRole('button', { name: 'Qoralamani saqlash' }).click();
  await expect(page.getByText('Saqlanmagan o‘zgarish bor')).toHaveCount(0);
  await expect(page.getByLabel('Nomi', { exact: true })).toHaveValue('Savdo rahbari yo‘li');
  await go.click();
  await box.getByRole('button', { name: 'Yuborish' }).click();
  await expect(page.locator('.rm-list')).toContainText('Yuborildi, javob kutilmoqda');

  // odam qabul qiladi: vaqti va kunlarini o'zi tanlaydi
  await a.goto('/#reja');
  await a.reload();
  await a.getByRole('link', { name: 'Sizga yo‘l xaritasi yuborildi' }).click();
  const offer = a.getByTestId('road-offer');
  await expect(offer).toContainText('Kichik jamoani boshqarish');
  await offer.getByRole('button', { name: 'Rejamga qo‘shish' }).click();
  await a.getByRole('dialog').getByRole('button', { name: 'Rejani boshlash' }).click();
  await expect(a.getByTestId('plan-week')).toContainText('Hozirgi natijani hisoblash');
  await expect(a.locator('.lf-stages')).toContainText('Rahbarlik');
  await page.reload();
  await expect(page.locator('.rm-list')).toContainText('Qabul qilindi');

  // «Yo'l xaritasi» yopilsa odamning rejasi qoladi
  await modules('+life-ai,+my-cabinet');
  await a.reload();
  await expect(a.getByTestId('plan-week')).toContainText('Hozirgi natijani hisoblash');
  await expect(a.getByRole('link', { name: 'Yo‘l xaritasi' })).toHaveCount(0);
  expect((await call(a, '/api/roadmaps')).json.code).toBe('MODULE_DISABLED');
  for (const x of [own.ctx, chief]) await x.close();
});

/* ───────────── 24: internetsiz dars ───────────── */

test('24: internetsiz dars — bo‘lingan yuklash davom etadi, joy yetmasa eski nusxa qoladi → samolyot rejimida o‘qish va mashq → uzilgan tasdiq bitta natija beradi → chiqish, boshqa hisob, modul yopilishi', async ({
  browser,
  page,
}) => {
  test.setTimeout(150_000);
  const modules = async (list: string) => {
    extraEnv = { UNISTAY_MODULES: list };
    await stopServer();
    await startServer();
  };
  await modules('+offline,+my-cabinet,+lesson-resume');
  await staffIn(page, 'oflayn.' + hex(), 'Oflayn Administrator', 'admin');
  const own = await newcomer(browser, 'Yo‘lovchi');
  const a = own.page;
  // ruxsat berilmaguncha tugma yo'q; kursga kirgach — administrator ochadi
  await a.goto('/#lesson/m1');
  await a.locator('.course-gate').getByRole('button', { name: 'Guruhim yo‘q' }).click();
  await expect(a.locator('iframe[src*="mavzu-1.html"]')).toBeVisible();
  await expect(a.locator('.of-open')).toHaveCount(0);
  await page.goto('/#telefonda');
  const permit = page.getByTestId('offline-permits').getByRole('checkbox', {
    name: 'Tadbirkorlik asoslari',
  });
  await permit.click();
  await expect(permit).toBeChecked();
  // kursga endi kirgan odamda tugma sahifa yangilanmasdan chiqadi
  const fresh = await newcomer(browser, 'Yangi');
  await fresh.page.goto('/#lesson/m1');
  await fresh.page.locator('.course-gate').getByRole('button', { name: 'Guruhim yo‘q' }).click();
  await expect(fresh.page.locator('.of-open')).toBeVisible();
  await fresh.ctx.close();
  await expect(
    page.getByTestId('offline-permits').getByRole('checkbox', { name: /Restoran/ }),
  ).toBeDisabled();

  // yuklash yarmida uziladi → qolgan bo'laklar yuklanadi, olingani qayta so'ralmaydi
  await a.reload();
  let cut = true;
  const asked: string[] = [];
  await a.route(/\/api\/offline\?.*item=/, (r) => {
    const item = new URL(r.request().url()).searchParams.get('item')!;
    if (cut && item === 'q') return r.abort('internetdisconnected');
    asked.push(item);
    return r.continue();
  });
  await a.locator('.of-open').click();
  const box = a.getByRole('dialog');
  await expect(box.getByLabel(/Mashq \(15 ta savol\)/)).toBeChecked();
  await box.getByRole('button', { name: 'Saqlash', exact: true }).click();
  await expect(box.getByText(/Yuklangan qismi saqlandi/)).toBeVisible();
  const first = asked.splice(0);
  expect(first).toContain('t0');
  cut = false;
  await box.getByRole('button', { name: 'Davom ettirish' }).click();
  await expect(box.getByText('Saqlangan nusxani ochish')).toBeVisible();
  expect(asked).toContain('q');
  expect(asked.filter((x) => first.includes(x))).toEqual([]);

  // xotira to'ldi: yangi nusxa tushmaydi, eskisi joyida
  await a.evaluate(() => {
    const w = window as unknown as { put?: IDBObjectStore['put'] };
    w.put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...x) {
      if (this.name === 'items') throw new DOMException('to‘ldi', 'QuotaExceededError');
      return w.put!.apply(this, x as [unknown]);
    };
  });
  await a.goto('/#telefonda');
  const free = a.getByTestId('offline-free');
  await free
    .getByRole('button', { name: /Telefonga saqlash/ })
    .first()
    .click();
  await box.getByRole('button', { name: 'Saqlash', exact: true }).click();
  await expect(box.getByText(/Telefonda joy yetmadi/)).toBeVisible();
  await box.getByRole('button', { name: 'Yopish' }).click();
  await expect(a.getByTestId('offline-packs').getByRole('link', { name: 'O‘qish' })).toHaveCount(1);

  // samolyot rejimi: sayt o'rniga saqlangan darslar ochiladi
  await a.evaluate(() => navigator.serviceWorker.ready.then(() => null));
  await a.goto('/offline.html');
  await expect(a.locator('[data-lesson="m1"]')).toBeVisible();
  await own.ctx.setOffline(true);
  await a.goto('/');
  await expect(a.locator('.of-net')).toHaveText('Internet yo‘q');
  await a.getByRole('link', { name: 'O‘qish' }).click();
  await expect(a.locator('.of-text')).toContainText('Tadbirkorlik');
  await expect(a.locator('.of-cover')).toHaveJSProperty('complete', true);
  await a.getByRole('button', { name: 'Keyingi' }).click();
  await expect(a.getByText('2 / 18-sahifa')).toBeVisible();
  await a.waitForTimeout(1300);
  await a.goto('/offline.html#mashq/m1/1');
  await a.locator('.of-opts input').first().check();
  await expect(a.locator('.of-opts [data-saved]')).toHaveCount(1);
  // sahifa yopilib ochilsa ham belgilangan javob turadi
  await a.reload();
  await expect(a.locator('.of-opts input').first()).toBeChecked();
  for (let i = 0; i < 15; i++) {
    await expect(a.getByText(`${i + 1} / 15-savol`)).toBeVisible();
    await a.locator('.of-opts input').first().check();
    await a.getByRole('button', { name: 'Keyingi' }).click();
  }
  await a.getByRole('button', { name: 'Mashqni yakunlash' }).click();
  await expect(a.locator('.of-state')).toHaveText('Telefonda saqlandi');

  // server qabul qildi, lekin tasdiq yo'lda uzildi → qo'lda qayta yuborish, uchinchi marta ham bitta natija
  let lost = 0;
  await own.ctx.route('**/api/offline', async (r) => {
    if (r.request().method() !== 'POST' || lost >= 2) return r.continue();
    lost++;
    await r.fetch();
    return r.abort('connectionreset');
  });
  const saved = () =>
    owner((c) =>
      c.query(`select state, result from offline_ops where user_id = $1 and kind = 'test'`, [
        own.id,
      ]),
    ).then((r) => r.rows as { state: string }[]);
  await own.ctx.setOffline(false);
  await expect.poll(async () => (await saved()).length).toBe(1);
  await expect(a.locator('.of-state')).toHaveText('Telefonda saqlandi');
  await a.getByRole('button', { name: 'Hozir yuborish' }).click();
  await expect.poll(() => lost).toBe(2);
  await expect(a.getByText('Serverga ulanib bo‘lmadi. Ish telefonda turibdi.')).toBeVisible();
  await a.getByRole('button', { name: 'Hozir yuborish' }).click();
  await expect(a.locator('.of-state')).toHaveText('Server qabul qildi');
  expect(await saved()).toHaveLength(1);

  // yana bitta mashq yuborilmay qoladi → chiqishda ko'rsatiladi; boshqa hisobga na nusxa, na navbat o'tadi
  await own.ctx.unroute('**/api/offline');
  await own.ctx.route('**/api/offline', (r) =>
    r.request().method() === 'POST' ? r.abort('connectionreset') : r.continue(),
  );
  await a.goto('/offline.html#mashq/m1/16');
  await a.getByRole('button', { name: 'Mashqni yakunlash' }).click();
  await expect(a.getByRole('button', { name: 'Hozir yuborish' })).toBeVisible();
  await a.goto('/#profile');
  await a.reload();
  await a.getByRole('button', { name: 'Chiqish' }).first().click();
  const leave = a.getByRole('dialog', { name: 'Yuborilmagan ish bor' });
  await expect(leave).toContainText('Tayyor mashqlar: 1');
  await leave.getByRole('button', { name: 'Bekor qilish' }).click();
  await expect(leave).toHaveCount(0);
  await a.getByRole('button', { name: 'Chiqish' }).first().click();
  await leave.getByRole('button', { name: 'Baribir chiqish' }).click();
  await expect
    .poll(async () => ((await call(a, '/api/platform')).json as { user?: unknown }).user ?? null)
    .toBeNull();
  await own.ctx.unroute('**/api/offline');
  const boxes = () =>
    a.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((ok, no) => {
        const r = indexedDB.open('unistay-offline');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => no(r.error);
      });
      const n = (s: string) =>
        new Promise<number>((ok) => {
          const r = db.transaction(s).objectStore(s).count();
          r.onsuccess = () => ok(r.result);
        });
      const out = { packs: await n('packs'), items: await n('items') };
      db.close();
      return out;
    });
  await expect.poll(boxes).toEqual({ packs: 0, items: 0 });
  const other = { login: 'boshqa.' + hex(), password: 'odam-parol-' + hex() };
  cli(['--login', other.login, '--name', 'Boshqa Sinovov', '--role', 'student'], other.password);
  await signInAs(a, other);
  await expect(a.locator('aside.sidebar')).toBeAttached();
  await a.goto('/#telefonda');
  await expect(a.getByText('Hali dars saqlanmagan.')).toBeVisible();
  await expect(a.getByTestId('offline-queue')).toHaveCount(0);
  expect(await saved()).toHaveLength(1);

  // egasi qaytadi: o'zining ishi yuboriladi
  await own.ctx.clearCookies();
  await a.goto('/#login');
  await a.reload();
  await signInAs(a, own);
  await expect.poll(async () => (await saved()).length).toBe(2);

  // modul yopiq: menyu, manzil, API va telefondagi nusxa
  await modules('+my-cabinet');
  await a.goto('/#telefonda');
  await a.reload();
  await expect(a.locator('.feature-closed')).toBeVisible();
  await expect(a.locator('a[href^="#telefonda"]')).toHaveCount(0);
  const r = await call(a, '/api/offline');
  expect([r.status, r.json.code]).toEqual([404, 'MODULE_DISABLED']);
  await own.ctx.close();
});

/* ---------- 25: chiqarishdan oldingi yakuniy sinov ---------- */

/** Hamma tayyor modul birga yoqiladi. Yoqilmaydiganlar: to'lov tizimlari (shartnoma yo'q), AI, mentorlik,
 *  chegirmalar, foydalanuvchi sotuvi (egasining qarori) va eski tizim modullari. */
const RELEASE =
  TRADE +
  ',+lesson-questions,+lesson-resume,+mistakes,+exam,+staff-duties,+system-status,+usage-stats,+smart-search,' +
  '+backups,+arena,+question-bank,+announcements,+library,+support,+content,+skins,+cms,+grant-ai,+passport,' +
  '+marketplace,+life-ai,+roadmaps,+offline';
type Api = { cookie: string; id: string; login: string; name: string; password: string };
type ApiReply = { status: number; json: Record<string, any>; text: string };
/** Brauzersiz so'rov (o'sha server, o'sha himoya): rollar jadvali tez tekshiriladi. */
async function ask(who: Api | null, url: string, body?: unknown): Promise<ApiReply> {
  const r = await fetch(BASE + url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(who ? { cookie: who.cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json', Origin: BASE }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let json: Record<string, any> = {};
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: r.status, json, text };
}
async function apiPerson(
  name: string,
  role = 'student',
  o: { group?: string; teaches?: string; mfa?: boolean } = {},
): Promise<Api> {
  const login = 'yakun.' + hex(),
    password = 'yakun-parol-' + hex();
  cli(
    ['--login', login, '--name', name, '--role', role, ...(o.group ? ['--group', o.group] : [])],
    password,
  );
  if (o.teaches) cli(['--login', login, '--assign-group', o.teaches]);
  const r = await fetch(BASE + '/api/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ login, password }),
  });
  expect(r.status, await r.text()).toBe(200);
  const cookie = r.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');
  const who = { cookie, id: await userId(login), login, name, password };
  if (role !== 'student' && o.mfa !== false) {
    const mfa = (method: string, body?: object) =>
      fetch(BASE + '/api/auth/mfa', {
        method,
        headers: { cookie, Origin: BASE, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
    const { secret } = (await (await mfa('PUT')).json()) as { secret: string };
    expect((await mfa('PATCH', { code: totp(base32Decode(secret)) })).status).toBe(200);
  }
  return who;
}

test('25: yopiq modul menyu, manzil, API, ko‘rinish va amal orqali ham ochilmaydi (bittama-bitta)', async ({
  page,
}) => {
  test.setTimeout(240_000);
  extraEnv = {};
  await stopServer();
  await startServer();
  const boss = await apiPerson('Yopiq Admini', 'admin');
  const plain = await apiPerson('Yopiq Odam');
  const on = MODULES.filter((m) => m.standalone === 'on');
  const off = MODULES.filter((m) => m.standalone !== 'on');
  expect(off.length).toBeGreaterThan(30);
  const under = (p: string, base: string) => p === base || p.startsWith(base + '/');
  let checked = 0;
  for (const m of off) {
    for (const url of m.api || []) {
      if (on.some((x) => x.api?.some((a) => under(url, a)))) continue;
      // administrator ham: yopiq modul rol bilan ochilmaydi
      for (const who of [null, plain, boss])
        for (const body of [undefined, { op: 'x' }]) {
          const r = await ask(who, url, body);
          expect([m.code, url, r.status, r.json.code]).toEqual([
            m.code,
            url,
            404,
            'MODULE_DISABLED',
          ]);
          checked++;
        }
    }
    for (const view of m.views || []) {
      if (on.some((x) => x.views?.includes(view))) continue;
      const r = await ask(boss, '/api/platform?view=' + encodeURIComponent(view));
      expect([m.code, view, r.status]).toEqual([m.code, view, 404]);
      checked++;
    }
    for (const action of m.actions || []) {
      if (on.some((x) => x.actions?.includes(action))) continue;
      const r = await ask(boss, '/api/platform', { action, input: {} });
      expect([m.code, action, r.status]).toEqual([m.code, action, 404]);
      checked++;
    }
    for (const url of m.pages || []) {
      expect([m.code, url, (await ask(boss, url)).status]).toEqual([m.code, url, 404]);
      checked++;
    }
  }
  console.info(`25: ${off.length} yopiq modul, ${checked} ta so‘rov — hammasi yopiq`);

  // menyu va to'g'ridan-to'g'ri manzil: bo'lim ochilmaydi, sahifa buzilmaydi
  await signInAs(page, plain);
  await expect(page.locator('aside.sidebar')).toBeVisible();
  for (const part of [
    'services',
    'library',
    'arena',
    'grantlar',
    'pasport',
    'bozor',
    'rejam',
    'telefonda',
    'taklif',
    'xaridlar',
    'daromad',
    'muharrir',
    'ishlar',
    'exam',
  ]) {
    await expect(page.locator(`aside.sidebar a[href="#${part}"]`), part).toHaveCount(0);
    await page.goto('/#' + part);
    await expect(page.locator('main').first(), part).toBeVisible();
    await expect(page.locator('main'), part).not.toContainText(/Application error|TypeError/);
  }
});

test('25: uchta to‘liq yo‘l — A xizmat va kitob, B bepul kurs, C pullik kurs va qaytarish; hamma modul birga', async ({
  browser,
  page,
}) => {
  test.setTimeout(300_000);
  // birinchi administrator moliyani sozlaydi, keyin shu baza bilan hamma modul birga yoqiladi
  const chief = await openShop(page, 'yakun.admin');
  extraEnv = { ...extraEnv, UNISTAY_MODULES: RELEASE };
  await stopServer();
  await startServer();
  const boss = async (url: string, body: unknown, status = 200) => {
    const r = await call(page, url, 'POST', body);
    expect(r.status, url + ' ' + r.text).toBe(status);
    return r.json as Record<string, any>;
  };
  for (const input of [
    { op: 'show', shown: true },
    { op: 'launch', open: true },
  ])
    await boss('/api/services', { scope: 'admin', input });
  for (const group of ['YK-1', 'YK-2'])
    await boss('/api/accounts', { action: 'courseGroup', group, on: true });
  for (const part of ['ask', 'resume', 'mistakes', 'arena'])
    await boss('/api/learn', { part, mode: 'all' });
  await boss('/api/platform', { action: 'topicMode', input: { topic: 'm1', mode: 'open' } });
  await addBook(page, 'Yakun kitobi');
  const teacher = await apiPerson('Yakun Ustozi', 'teacher', { teaches: 'YK-1' });
  const stranger = await apiPerson('Begona Ustoz', 'teacher', { teaches: 'YK-2' });
  const mate = await apiPerson('Guruhdosh Sinov', 'student', { group: 'YK-1' });
  const far = await apiPerson('Uzoqdagi Sinov', 'student', { group: 'YK-2' });

  // ── A: yangi hisob → guruhsiz xizmat → xabar → kitob; kursga yozilish so'ralmaydi ──
  const a = await newcomer(browser, 'Ayo‘l');
  const mine = async (p: Page, url: string, body?: unknown) =>
    call(p, url, body === undefined ? 'GET' : 'POST', body);
  const ordered = await mine(a.page, '/api/services', {
    input: {
      op: 'order',
      kind: 'taqdimot',
      title: 'A yo‘li taqdimoti',
      text: 'Sinov uchun yozilgan namuna matn',
      contact: '@namuna',
    },
  });
  expect(ordered.status, ordered.text).toBe(200);
  const cabinet = async (p: Page) => (await mine(p, '/api/cabinet')).json as Record<string, any>;
  const order = (await cabinet(a.page)).orders.v[0].id as string;
  await boss('/api/services', {
    scope: 'admin',
    input: { op: 'msg', uk: a.id, id: order, text: 'Nechta slayd kerak?' },
  });
  await a.page.goto('/#services/mine/' + order);
  const box = a.page.locator('#buyurtma-' + order);
  await expect(box).toContainText('Nechta slayd kerak?');
  const said = await mine(a.page, '/api/services', {
    input: { op: 'msg', id: order, text: 'O‘n ikkita' },
  });
  expect(said.status, said.text).toBe(200);
  await a.page.goto('/#library');
  await a.page.getByText('Yakun kitobi').first().click();
  await expect.poll(() => new URL(a.page.url()).hash).toMatch(/^#library\/[^/]+$/);
  await a.page.goto('/' + new URL(a.page.url()).hash.replace('#library/', '#library/read/'));
  await expect(a.page.locator('canvas').first()).toBeVisible();
  // guruhi ham, kurs a'zoligi ham yaratilmagan; begona odam buyurtmani ko'rmaydi
  const trace = await owner((c) =>
    c.query(
      `select u.group_id, (select count(*)::int from course_members m where m.user_id = u.id) as n
         from users u where u.id = $1`,
      [a.id],
    ),
  );
  expect(trace.rows[0]).toEqual({ group_id: null, n: 0 });
  expect((await ask(mate, '/api/cabinet')).json.orders.v).toEqual([]);

  // ── B: bepul kurs → guruh so'rovi → dars → savol → ball → xato → Arena → reyting ──
  const b = await newcomer(browser, 'Bepul');
  await b.page.goto('/#lesson/m1');
  const gate = b.page.locator('.course-gate');
  await gate.getByLabel('Guruhingiz').selectOption('YK-1');
  await gate.getByRole('button', { name: 'Guruh bilan boshlash' }).click();
  await expect(b.page.locator('.native-document > .inner')).toBeVisible();
  const points = async (id: string) =>
    Number(
      (
        await owner((c) =>
          c.query(`select coalesce(sum(points), 0) as p from lesson_points where user_id = $1`, [
            id,
          ]),
        )
      ).rows[0].p,
    );
  await expect.poll(() => points(b.id)).toBeGreaterThan(0);
  const asked = await mine(b.page, '/api/lesson-questions', {
    op: 'ask',
    lesson: 'm1',
    slide: 1,
    text: 'Bu slayddagi misolni tushuntirib bering',
    rid: crypto.randomBytes(8).toString('hex'),
  });
  expect(asked.status, asked.text).toBe(200);
  const ref = (asked.json as Record<string, any>).item.ref as string;
  const wrong = await mine(b.page, '/api/mistakes', { op: 'answer', t: 'm1', qi: 0, ai: 0 });
  const wrong2 = await mine(b.page, '/api/mistakes', { op: 'answer', t: 'm1', qi: 1, ai: 0 });
  expect([wrong.status, wrong2.status]).toEqual([200, 200]);
  // so'rov kutilayapti: reyting bo'sh; o'z guruhi ustozi tasdiqlaydi, begona ustoz tasdiqlay olmaydi
  const board = async (p: Page) =>
    ((await mine(p, '/api/platform?view=academic')).json.leaderboard as { name: string }[]).map(
      (r) => r.name,
    );
  expect(await board(b.page)).toEqual([]);
  const decide = { action: 'groupRequest', userId: b.id, group: 'YK-1', approve: true };
  expect((await ask(stranger, '/api/accounts', decide)).status).toBeGreaterThanOrEqual(403);
  const ok = await ask(teacher, '/api/accounts', decide);
  expect(ok.status, ok.text).toBe(200);
  expect(await board(b.page)).toContain(mate.name);
  expect(await board(b.page)).not.toContain(far.name);
  // savol o'z ustoziga ko'rinadi, begonasiga — yo'q
  expect((await ask(stranger, '/api/lesson-questions?ref=' + ref)).status).toBeGreaterThanOrEqual(
    403,
  );
  // Arena: ustoz ochadi, ikki kishi o'ynaydi, bal bir marta yoziladi
  const made = await ask(teacher, '/api/arena', {
    op: 'create',
    mode: 'classic',
    source: 'topics',
    topics: ['m1'],
    count: 3,
    perQ: 20,
  });
  expect(made.status, made.text).toBe(200);
  const { room, code } = made.json as { room: string; code: string };
  expect((await mine(b.page, '/api/arena', { op: 'join', code })).status).toBe(200);
  expect((await ask(mate, '/api/arena', { op: 'join', code })).status).toBe(200);
  for (const [qi, op] of ['start', 'next', 'next'].entries()) {
    expect((await ask(teacher, '/api/arena', { op, room })).status).toBe(200);
    expect((await mine(b.page, '/api/arena', { op: 'answer', room, qi, choice: 0 })).status).toBe(
      200,
    );
    expect((await ask(teacher, '/api/arena', { op: 'close', room })).status).toBe(200);
  }
  for (let i = 0; i < 2; i++) await ask(teacher, '/api/arena', { op: 'finish', room });
  const given = await owner((c) =>
    c.query('select user_id, count(*)::int as n from arena_points where room_id = $1 group by 1', [
      room,
    ]),
  );
  expect(given.rows.every((r) => r.n === 1)).toBe(true);
  expect(given.rows.map((r) => r.user_id)).toContain(b.id);
  // Arena bali akademik ballga qo'shilmaydi; boshqa guruhga o'tsa ball va xatolar qoladi
  const kept = await points(b.id);
  const errors = async () =>
    ((await mine(b.page, '/api/mistakes')).json as Record<string, any>).feed.total as number;
  const wasErrors = await errors();
  expect(wasErrors).toBeGreaterThan(0);
  await boss('/api/accounts', {
    action: 'group',
    userId: b.id,
    group: 'YK-2',
    reason: 'Sinov: guruh almashdi',
  });
  expect(await points(b.id)).toBeGreaterThanOrEqual(kept);
  expect(await errors()).toEqual(wasErrors);
  expect(await board(b.page)).toContain(far.name);
  expect(await board(b.page)).not.toContain(mate.name);
  const list = await ask(teacher, '/api/accounts');
  expect(list.text).not.toContain(b.id); // o'tib ketgan odam eski ustozga ko'rinmaydi

  // ── C: pullik kurs → qo'lda to'lov → takror xabar → bitta tushum → qaytarish; boshqa huquqlar joyida ──
  await boss('/api/platform', {
    action: 'courseAccessAdmin',
    input: { op: 'shop', course: PAID_COURSE, price: '100 000', how: '', paid: true, groups: [] },
  });
  const lessonUrl = '/api/platform?view=legacyLesson&lesson=';
  const opens = async (id: string) => (await mine(b.page, lessonUrl + id)).status;
  expect([await opens('m1'), await opens('r1')]).toEqual([200, 403]);
  const bought = await mine(b.page, '/api/pay', {
    op: 'open',
    kind: 'course',
    product: PAID_COURSE,
  });
  expect(bought.status, bought.text).toBe(200);
  const purchase = (bought.json as Record<string, any>).purchase.id as string;
  const at = (ms = Date.now() - 60_000) => ({ date: tashDay(ms), time: tashTime(ms) });
  const claim = {
    op: 'claim',
    id: purchase,
    payer: 'Sinov To‘lovchi',
    amount: 100_000,
    ...at(),
    opNo: '',
  };
  const twice = await Promise.all([
    mine(b.page, '/api/pay', claim),
    mine(b.page, '/api/pay', claim),
  ]);
  expect(twice.map((r) => r.status)).toEqual([200, 200]);
  expect(await opens('r1')).toBe(403);
  const claims = await owner((c) =>
    c.query('select id, v from pay_claims where purchase_id = $1', [purchase]),
  );
  expect(claims.rows).toHaveLength(1);
  const approve = {
    op: 'approve',
    id: claims.rows[0].id,
    v: claims.rows[0].v,
    amount: 100_000,
    opRef: 'YAKUN-1',
    ...at(),
    checked: true,
  };
  // foydalanuvchining o'zi yoki o'qituvchi tasdiqlay olmaydi
  expect((await mine(b.page, '/api/finance', approve)).status).toBe(403);
  expect((await ask(teacher, '/api/finance', approve)).status).toBe(403);
  const both = await Promise.all([
    call(page, '/api/finance', 'POST', approve),
    call(page, '/api/finance', 'POST', approve),
  ]);
  expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
  const money = async () =>
    (
      await owner((c) =>
        c.query('select kind, amount from ledger where purchase_id = $1 order by id', [purchase]),
      )
    ).rows;
  expect(await money()).toEqual([{ kind: 'income', amount: '10000000' }]);
  expect([await opens('m1'), await opens('r1')]).toEqual([200, 200]);
  // pullik kurs guruh ochmaydi va guruh pullik kurs ochmaydi
  expect((await ask(far, lessonUrl + 'r1')).status).toBe(403);
  const refund = await call(page, '/api/finance', 'POST', {
    op: 'refund',
    purchase,
    amount: 100_000,
    reason: 'Sinov: qaytarish',
    keep: false,
  });
  expect(refund.status, refund.text).toBe(200);
  const back = (
    (await call(page, '/api/finance')).json as { refunds: { id: string; amount: number }[] }
  ).refunds[0];
  const done = {
    op: 'refundDone',
    id: back.id,
    method: 'bank',
    amount: 100_000,
    opRef: 'YAKUN-2',
    ...at(),
    checked: true,
  };
  const ends = await Promise.all([
    call(page, '/api/finance', 'POST', done),
    call(page, '/api/finance', 'POST', done),
  ]);
  expect(ends.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await money()).map((r) => r.kind)).toEqual(['income', 'refund']);
  // faqat pullik kurs yopildi: hisob, guruh, bepul dars, ball va savol joyida
  expect([await opens('m1'), await opens('r1')]).toEqual([200, 403]);
  expect(await points(b.id)).toBeGreaterThanOrEqual(kept);
  expect((await mine(b.page, '/api/lesson-questions?ref=' + ref)).status).toBe(200);
  const state = (await mine(b.page, '/api/platform')).json as Record<string, any>;
  expect(state.user.classId).toBe('YK-2');
  await b.page.goto('/#profile');
  await b.page.reload();
  await expect(b.page.getByTestId('cabinet')).toBeVisible();
  expect(chief.page).toBe(page);
  await a.ctx.close();
  await b.ctx.close();
});

test('25: rollar — har hisob faqat o‘z amalini bajaradi; xodim ikkinchi bosqichsiz kira olmaydi', async () => {
  test.setTimeout(240_000);
  const admin = await apiPerson('Rol Admini', 'admin');
  extraEnv = { UNISTAY_MODULES: RELEASE, STUDYQUEST_ADMIN_UIDS: admin.id };
  await stopServer();
  await startServer();
  const who: Record<string, Api | null> = {
    mehmon: null,
    admin,
    kodsizAdmin: await apiPerson('Rol Kodsiz', 'admin', { mfa: false }),
    ustoz: await apiPerson('Rol Ustozi', 'teacher', { teaches: 'RL-1' }),
    begonaUstoz: await apiPerson('Rol Begona', 'teacher', { teaches: 'RL-2' }),
    kodsizUstoz: await apiPerson('Rol Kodsiz', 'teacher', { teaches: 'RL-1', mfa: false }),
    mentor: await apiPerson('Rol Mentori', 'mentor'),
    ijrochi: await apiPerson('Rol Ijrochisi', 'executor'),
    hamkor: await apiPerson('Rol Hamkori', 'partner'),
    moderator: await apiPerson('Rol Moderatori', 'moderator'),
    yangi: await apiPerson('Rol Yangi'),
    guruhsiz: await apiPerson('Rol Guruhsiz'),
    kutayotgan: await apiPerson('Rol Kutayotgan'),
    tasdiqlangan: await apiPerson('Rol Tasdiqlangan', 'student', { group: 'RL-1' }),
    otgan: await apiPerson('Rol Otgan', 'student', { group: 'RL-1' }),
    pullik: await apiPerson('Rol Pullik'),
  };
  const boss = async (url: string, body: unknown) => {
    const r = await ask(admin, url, body);
    expect(r.status, url + ' ' + r.text).toBe(200);
  };
  for (const group of ['RL-1', 'RL-2'])
    await boss('/api/accounts', { action: 'courseGroup', group, on: true });
  await boss('/api/platform', {
    action: 'courseAccessAdmin',
    input: { op: 'shop', course: PAID_COURSE, price: '100 000', how: '', paid: true, groups: [] },
  });
  await boss('/api/platform', {
    action: 'courseAccessAdmin',
    input: {
      op: 'grantUser',
      course: PAID_COURSE,
      uid: who.pullik!.id,
      name: who.pullik!.name,
    },
  });
  const join = (p: Api, group: string) => ask(p, '/api/course-group', { group });
  expect((await join(who.guruhsiz!, '')).status).toBe(200);
  expect((await join(who.kutayotgan!, 'RL-1')).status).toBe(200);
  await boss('/api/accounts', {
    action: 'group',
    userId: who.otgan!.id,
    group: 'RL-2',
    reason: 'Sinov',
  });

  // ── o'qish: kimga 200; qolganlarga 403/404, mehmonga 401, ikkinchi bosqichsiz xodimga MFA_REQUIRED ──
  const staffOnly = ['kodsizAdmin', 'kodsizUstoz'];
  const teachers = ['ustoz', 'begonaUstoz'];
  const lesson = '/api/platform?view=legacyLesson&lesson=';
  const learners = ['guruhsiz', 'kutayotgan', 'tasdiqlangan', 'otgan'];
  const staffSees = [
    'admin',
    'kodsizAdmin',
    ...teachers,
    'kodsizUstoz',
    'mentor',
    'ijrochi',
    'hamkor',
    'moderator',
  ];
  const table: [string, string[]][] = [
    ['/api/accounts', ['admin', ...teachers]],
    // baholarini odamning o'zi, administrator va faqat o'z guruhi ustozi ko'radi
    ['/api/accounts?user=' + who.tasdiqlangan!.id, ['admin', 'ustoz', 'tasdiqlangan']],
    ['/api/accounts?user=' + who.otgan!.id, ['admin', 'begonaUstoz', 'otgan']],
    ['/api/accounts?user=' + who.kutayotgan!.id, ['admin', 'kutayotgan']],
    ['/api/accounts?view=groupRequests', ['admin', ...teachers]],
    ['/api/accounts?view=deletion', ['admin']],
    ['/api/accounts?view=courseGroups', ['admin']],
    ['/api/finance', ['admin']],
    ['/api/promo-codes', ['admin']],
    ['/api/referral?view=desk', ['admin']],
    ['/api/teacher-apply?view=desk', ['admin']],
    ['/api/order-care?view=desk', ['admin']],
    ['/api/grants?view=desk', ['admin']],
    ['/api/market?view=desk', ['admin', 'moderator']],
    ['/api/teacher-courses', ['admin', ...teachers]],
    ['/api/earnings', [...teachers, 'ijrochi']],
    ['/api/admin/tasks', ['admin', ...teachers, 'ijrochi', 'moderator']],
    ['/api/admin/staff', ['admin']],
    ['/api/admin/system', ['admin']],
    ['/api/admin/usage', ['admin']],
    ['/api/staff-activity', ['admin', ...teachers]],
    ['/api/staff-summary', ['admin', ...teachers]],
    ['/api/backups', ['admin']],
    ['/api/cms', ['admin']],
    ['/api/platform?view=topicAccess', ['admin', ...teachers]],
    ['/api/platform?view=appAdmin', ['admin']],
    ['/api/platform?view=rankingScope', ['admin']],
    ['/api/platform?view=courseAccessAdmin', ['admin']],
    ['/api/platform?view=reminderTargets', ['admin']],
    ['/api/platform?view=libraryAdmin', ['admin', 'moderator']],
    [lesson + 'm1', [...staffSees, ...learners]],
    [lesson + 'r1', ['admin', 'kodsizAdmin', 'pullik']],
    ['/api/cabinet', Object.keys(who).filter((k) => k !== 'mehmon')],
    ['/api/life', Object.keys(who).filter((k) => k !== 'mehmon')],
    ['/api/passport', Object.keys(who).filter((k) => k !== 'mehmon')],
  ];
  const wrong: string[] = [];
  for (const [url, may] of table)
    for (const [name, p] of Object.entries(who)) {
      const r = await ask(p, url);
      const good = may.includes(name)
        ? r.status === 200
        : name === 'mehmon'
          ? r.status === 401
          : r.status === 403 || r.status === 404;
      if (!good) wrong.push(`${url} · ${name}: ${r.status}`);
      // rad javobida faqat xabar va kod bor
      if (!may.includes(name) && Object.keys(r.json).some((k) => k !== 'error' && k !== 'code'))
        wrong.push(`${url} · ${name}: ortiqcha maydon`);
    }
  expect(wrong).toEqual([]);
  for (const name of staffOnly)
    expect((await ask(who[name], '/api/accounts')).json.code, name).toBe('MFA_REQUIRED');

  // ── yozish: taqiqlangan amallar serverda rad etiladi va hech narsa o'zgarmaydi ──
  const groupOf = async (id: string) =>
    (await owner((c) => c.query('select group_id, role from users where id = $1', [id]))).rows[0];
  const target = who.tasdiqlangan!.id;
  const acts: [string, unknown][] = [
    ['/api/accounts', { action: 'role', userId: target, role: 'admin', reason: 'Sinov uchun' }],
    ['/api/accounts', { action: 'group', userId: target, group: 'RL-2', reason: 'Sinov uchun' }],
    ['/api/accounts', { action: 'courseGroup', group: 'RL-9', on: true }],
    [
      '/api/accounts',
      { action: 'groupRequest', userId: who.kutayotgan!.id, group: 'RL-1', approve: true },
    ],
    ['/api/platform', { action: 'topicMode', input: { topic: 'm2', mode: 'open' } }],
    ['/api/platform', { action: 'rankingScope', input: { op: 'all' } }],
    ['/api/learn', { part: 'arena', mode: 'all' }],
  ];
  for (const name of [
    'mehmon',
    'kodsizAdmin',
    'kodsizUstoz',
    'begonaUstoz',
    'mentor',
    'ijrochi',
    'hamkor',
    'moderator',
    'yangi',
    'kutayotgan',
    'tasdiqlangan',
    'pullik',
  ])
    for (const [url, body] of acts) {
      // o'qituvchiga mavzuni ochish ruxsat etilgan
      if (name === 'begonaUstoz' && JSON.stringify(body).includes('topicMode')) continue;
      const r = await ask(who[name], url, body);
      expect([401, 403, 404], `${name} ${JSON.stringify(body)}: ${r.text}`).toContain(r.status);
    }
  expect(await groupOf(target)).toEqual({ group_id: 'RL-1', role: 'student' });
  expect((await groupOf(who.kutayotgan!.id)).group_id).toBeNull();
  // reyting: guruhsiz va kutayotgan odamga guruh ro'yxati berilmaydi; o'tgan odam eski guruhini ko'rmaydi
  const names = async (p: Api) =>
    ((await ask(p, '/api/platform?view=academic')).json.leaderboard as { name: string }[]).map(
      (r) => r.name,
    );
  expect(await names(who.guruhsiz!)).toEqual([]);
  expect(await names(who.kutayotgan!)).toEqual([]);
  expect(await names(who.otgan!)).not.toContain(who.tasdiqlangan!.name);
  expect(await names(who.tasdiqlangan!)).not.toContain(who.otgan!.name);
  // o'z ustozi so'rovni tasdiqlaydi — endi ko'rinadi
  expect((await ask(who.ustoz, acts[3][0], acts[3][1])).status).toBe(200);
  expect(await names(who.kutayotgan!)).toContain(who.tasdiqlangan!.name);
});

/* ───────────── Kirish oynasi (asl dizayn): xona rasmi, to'rt qadam, uch til, qorong'i rejim ───────────── */
test('kirish oynasi — telefon va kompyuterda sig‘adi; ro‘yxatdan o‘tish → chiqish → xato parol → kirish → parolni unutish → tiklash havolasi → ikki bosqichli kirish', async ({
  page,
  browser,
}) => {
  // xodim: ikki bosqichli kirish yoqilgan hisob
  const own = await browser.newContext();
  const staff = await own.newPage();
  const who = { login: 'kirish.' + hex(), password: 'xodim-parol-' + hex() };
  cli(['--login', who.login, '--name', 'Xodim Sinovov', '--role', 'moderator'], who.password);
  await signInAs(staff, who);
  await expect(staff.locator('aside.sidebar')).toBeVisible();
  const secret = (await call(staff, '/api/auth/mfa', 'PUT')).json.secret as string;
  const on = await call(staff, '/api/auth/mfa', 'PATCH', { code: totp(base32Decode(secret)) });
  expect(on.status, on.text).toBe(200);
  await own.close();

  await page.goto('/#login');
  const h1 = page.getByRole('heading', { level: 1 });
  const step = (s: string) => page.locator(`form[data-step="${s}"]`);
  /** hamma ekran va til: yon tomonga surilmaydi, tugma va maydonlar ko'rinadi, rasm yozuvni bosmaydi */
  const fits = async (name: string) => {
    for (const [w, h] of [
      [1910, 911],
      [1440, 900],
      [1024, 768],
      [820, 1180],
      [390, 844],
      [360, 640],
      [844, 390],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      for (const dark of [false, true]) {
        await page.evaluate((d) => document.documentElement.classList.toggle('dark', d), dark);
        for (const lang of ['O‘zbekcha', 'English', 'Русский']) {
          await page.getByRole('button', { name: lang, exact: true }).click();
          const at = `${name} ${w}x${h} ${lang} ${dark ? 'tun' : 'kun'}`;
          const bad = await page.evaluate(() => {
            const out: string[] = [];
            if (document.documentElement.scrollWidth > innerWidth + 1) out.push('yon surilish');
            for (const e of document.querySelectorAll('.la-asl :is(h1, input, button, p)')) {
              const r = e.getBoundingClientRect();
              if (r.width && (r.left < 0 || r.right > innerWidth + 1))
                out.push('chetdan chiqqan: ' + e.className);
              if (r.width && e.scrollWidth > e.clientWidth + 1 && e.tagName !== 'INPUT')
                out.push('matn sig‘magan: ' + e.className);
            }
            const top = document.querySelector('.la-top')!.getBoundingClientRect();
            const logo = [...document.querySelectorAll('.la-logo')]
              .map((e) => e.getBoundingClientRect())
              .find((r) => r.width)!;
            if (logo.top + scrollY < top.bottom + scrollY - 1)
              out.push('logotip tepadagi qatorga tegdi');
            // logotip — sayt nomi: shakl o'rtasida va yirik
            const box = document.querySelector('.la-asl .la-column')!.getBoundingClientRect();
            if (Math.abs(logo.left + logo.right - box.left - box.right) > 4)
              out.push('logotip o‘rtada emas');
            if (logo.width < 145) out.push('logotip kichik: ' + logo.width);
            return out;
          });
          expect(bad, at).toEqual([]);
        }
      }
      await page.evaluate(() => document.documentElement.classList.remove('dark'));
      await page.getByRole('button', { name: 'O‘zbekcha', exact: true }).click();
    }
    await page.setViewportSize({ width: 390, height: 844 });
  };

  await expect(h1).toHaveText('Xush kelibsiz!');
  const room = page.locator('.la-room');
  await expect(room).toBeVisible();
  await expect
    .poll(() => room.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.locator('.la-logo:visible')).toHaveAttribute(
    'alt',
    'UniStay — Powered by TerDU',
  );
  await fits('kirish');

  // ro'yxatdan o'tish
  await page.getByRole('button', { name: 'Hisobingiz yo‘qmi? Ro‘yxatdan o‘ting' }).click();
  await expect(h1).toHaveText('Ro‘yxatdan o‘tish');
  await fits('royxat');
  const me = { login: 'yangi.' + hex(), password: 'yangi-parol-' + hex() };
  await page.locator('#us-first').fill('Sinov');
  await page.locator('#us-last').fill('Kirishov');
  await page.locator('#us-new-login').fill(me.login);
  await page.locator('#us-new-password').fill(me.password);
  await page.locator('button.la-submit').click();
  await expect(page.locator('.la-page')).toHaveCount(0);
  await expect.poll(() => userId(me.login).catch(() => '')).not.toBe('');

  // chiqish → xato parol → to'g'ri parol
  await page.context().clearCookies();
  await signInAs(page, { ...me, password: 'boshqa-parol-1' });
  await expect(page.locator('p.la-error')).toContainText('Login yoki parol noto‘g‘ri');
  await page.locator('#us-password').fill(me.password);
  await page.locator('#us-password').press('Enter');
  await expect(page.locator('.la-page')).toHaveCount(0);

  // parolni unutish (pochta ulanmagan) va orqaga
  await page.context().clearCookies();
  await page.goto('about:blank');
  await page.goto('/#login');
  await page.reload();
  await page.getByRole('button', { name: /Parolni unutdingizmi/ }).click();
  await expect(h1).toHaveText('Parolni tiklash');
  await fits('unutdim');
  await page.getByRole('button', { name: 'Kirishga qaytish' }).click();
  await expect(step('login')).toBeVisible();

  // tiklash havolasi: administrator beradi, odam yangi parol qo'yadi — eski parol va havola boshqa ishlamaydi
  const boss = { login: 'kirish.admin.' + hex(), name: 'Admin Sinovov' };
  const office = await browser.newContext();
  const desk = await office.newPage();
  await staffIn(desk, boss.login, boss.name, 'admin');
  const meId = await userId(me.login);
  const given = await call(desk, '/api/accounts', 'POST', { action: 'link', userId: meId });
  expect(given.status, given.text).toBe(200);
  const resetHash = /#tiklash=[A-Za-z0-9_-]{20,}/.exec(given.text)![0];
  await office.close();
  await page.goto('about:blank');
  await page.goto('/' + resetHash);
  await expect(page.locator('form[data-link="password"]')).toBeVisible();
  await expect(h1).toHaveText('Parolni tiklash');
  await fits('havola');
  const fresh = 'tiklangan-parol-' + hex();
  await page.locator('#us-new').fill(fresh);
  await page.locator('#us-repeat').fill(fresh + 'x');
  await page.locator('button.la-submit').click();
  await expect(page.locator('p.la-error')).toContainText('Parollar mos kelmadi');
  await page.locator('#us-repeat').fill(fresh);
  await page.locator('button.la-submit').click();
  await expect(page.locator('.la-page')).toHaveCount(0);
  await page.context().clearCookies();
  await page.goto('about:blank');
  await page.goto('/' + resetHash);
  await expect(page.locator('[data-link="bad"]')).toBeVisible();
  await expect(page.locator('.la-room')).toBeVisible();
  await page.goto('about:blank');
  await signInAs(page, me);
  await expect(page.locator('p.la-error')).toContainText('Login yoki parol noto‘g‘ri');

  // ikki bosqichli kirish: xato kod o'tmaydi, to'g'risi o'tadi
  await page.locator('#us-login').fill(who.login);
  await page.locator('#us-password').fill(who.password);
  await page.locator('button.la-submit').click();
  await expect(step('mfa')).toBeVisible();
  await expect(h1).toHaveText('Kirishni tasdiqlash');
  await fits('kod');
  const good = totp(base32Decode(secret), Date.now() + 30_000);
  await step('mfa')
    .locator('input')
    .fill(good === '000000' ? '111111' : '000000');
  await page.locator('button.la-submit').click();
  await expect(page.locator('p.la-error')).toBeVisible();
  await step('mfa')
    .locator('input')
    .fill(totp(base32Decode(secret), Date.now() + 30_000));
  await page.locator('button.la-submit').click();
  await expect(page.locator('.la-page')).toHaveCount(0);
});

/* ───────────── Kirish oynasi rasmi: tanlov va yuklangan rasm bazada saqlanadi ───────────── */
test('kirish oynasi rasmi — administrator almashtiradi, server qayta ishga tushsa ham qoladi; boshqa xodim o‘zgartira olmaydi', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  // modul yopiq: API yo'q, kirish oynasi odatdagi rasm bilan ishlayveradi
  extraEnv = {};
  await stopServer();
  await startServer();
  expect((await page.request.get('/api/site/login-art')).status()).toBe(404);
  await page.goto('/#login');
  await expect(page.locator('.la-room')).toHaveAttribute('data-scene', 'xona');
  extraEnv = { UNISTAY_MODULES: '+admin,+content' };
  await stopServer();
  await startServer();
  const office = await browser.newContext();
  const desk = await office.newPage();
  await staffIn(desk, 'rasm.admin.' + hex(), 'Admin Sinovov', 'admin');
  const API = '/api/site/login-art';
  const scene = async () => (await page.request.get(API)).json();
  expect((await page.request.get(API + '?royxat=1')).status()).toBe(401);
  const file = await sharp({
    create: { width: 1200, height: 800, channels: 3, background: '#e9d8c8' },
  })
    .png()
    .toBuffer();
  const up = await desk.request.put(API, {
    headers: { Origin: new URL(desk.url()).origin },
    multipart: {
      name: 'Sinov',
      layout: 'side',
      file: { name: 'a.png', mimeType: 'image/png', buffer: file },
    },
  });
  expect(up.status(), await up.text()).toBe(200);
  const mine = (await up.json()).pictures.at(-1);
  expect((await scene()).id).toBe('xona');
  expect((await call(desk, API, 'POST', { op: 'show', id: mine.id })).status).toBe(200);
  await stopServer();
  await startServer();
  expect(await scene()).toMatchObject({ id: mine.id, layout: 'side' });
  await page.goto('about:blank'); // manzil bir xil: aks holda sahifa qayta yuklanmaydi
  await page.goto('/#login');
  await expect(page.locator('.la-room')).toHaveAttribute('data-scene', mine.id);
  await expect
    .poll(() => page.locator('.la-room').evaluate((i: HTMLImageElement) => i.naturalWidth))
    .toBeGreaterThan(0);
  const other = await browser.newContext();
  const mod = await other.newPage();
  await staffIn(mod, 'rasm.mod.' + hex(), 'Moderator Sinovov', 'moderator');
  expect((await call(mod, API, 'POST', { op: 'show', id: 'xona' })).status).toBe(403);
  expect((await call(desk, API, 'POST', { op: 'delete', id: mine.id })).status).toBe(200);
  expect((await scene()).id).toBe('xona');
  expect((await page.request.get(mine.src)).status()).toBe(404);
  await office.close();
  await other.close();
});

test('kirish dizaynlari — namuna, tanlov, rasm va emoji PostgreSQL rejimida', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(420_000);
  extraEnv = { UNISTAY_MODULES: '+admin,+content,+signup' };
  await stopServer();
  await startServer();
  const api = '/api/site/login-art';
  const office = await browser.newContext({ viewport: { width: 1440, height: 1024 } });
  const desk = await office.newPage();
  await staffIn(desk, 'dizayn.admin.' + hex(), 'Dizayn Sinovov', 'admin');
  const before = await (await page.request.get(api)).json();
  const foreign: string[] = [];
  page.on('request', (r) => {
    if (FOREIGN.test(new URL(r.url()).hostname)) foreign.push(r.url());
  });
  const card = (id: string) => desk.locator('[data-login-design="' + id + '"]');
  const apply = (id: string) => card(id).getByRole('button', { name: 'Qo‘llash' });
  const current = async () => (await (await page.request.get(api)).json()).design || null;
  try {
    await desk.goto('/#admin/site');
    await desk.locator('.bo-card-btn').filter({ hasText: 'Kirish oynasi rasmi' }).click();
    const gallery = desk.locator('.ld-library');
    await expect(gallery.locator('article')).toHaveCount(6);
    await gallery
      .locator('.ld-cover')
      .evaluateAll((imgs) => Promise.all(imgs.map((i) => (i as HTMLImageElement).decode())));
    await gallery.screenshot({ path: info.outputPath('kutubxona.png') });
    expect((await call(desk, api, 'POST', { op: 'design', design: 'bad' })).status).toBe(400);
    expect(
      (
        await page.request.post(api, {
          headers: { Origin: BASE },
          data: { op: 'design', design: 'campus' },
        })
      ).status(),
    ).toBe(401);
    await desk.route('**/api/site/login-art', (r) =>
      r.request().method() === 'POST'
        ? r.fulfill({ status: 503, json: { error: 'Sinov' } })
        : r.continue(),
    );
    await apply('voxel').click();
    await expect(apply('voxel')).toBeEnabled();
    expect(await current()).toBeNull();
    await desk.unroute('**/api/site/login-art');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const id of ['workspace', 'rocket', 'voxel', 'notebook', 'comic', 'campus']) {
      const prev = await current();
      await card(id).getByRole('button', { name: 'Ko‘rib chiqish' }).click();
      const preview = desk.locator('dialog.la-preview');
      await expect(preview.locator('.la-page')).toHaveAttribute('data-design', id);
      await expect(preview.locator('.la-submit')).toBeDisabled();
      await expect(preview.locator('#us-login')).toBeDisabled();
      await expect(preview.locator('iframe')).toHaveCount(0);
      await preview.getByRole('button', { name: 'Telefon' }).click();
      await expect(preview.locator('.la-page')).toHaveCSS('width', '390px');
      await preview.getByRole('button', { name: 'Kompyuter' }).click();
      await expect(preview.locator('.la-page')).toHaveCSS('width', '1440px');
      await preview.getByRole('button', { name: 'Yopish' }).click();
      expect(await current()).toEqual(prev);
      await apply(id).click();
      await expect(card(id)).toHaveClass(/is-on/);
      expect(await current()).toBe(id);
      await page.goto('about:blank');
      await page.goto('/#login');
      const active = page.locator('.la-page[data-design="' + id + '"]');
      // yangi logotip: ikkisidan bittasi ko'rinadi, to'q fonda — oq yozuvlisi
      const mark = active.locator('h1 .la-wordmark:visible');
      await expect(mark).toHaveCount(1);
      await expect(mark).toHaveAttribute('alt', 'UniStay — Powered by TerDU');
      await expect(mark).toHaveAttribute(
        'src',
        ['rocket', 'campus'].includes(id) ? WORDMARK_DARK : WORDMARK,
      );
      await expect(active.locator('#us-login')).toBeEnabled();
      for (const width of [1440, 768, 390, 360]) {
        await page.setViewportSize({
          width,
          height: width === 1440 ? 900 : width === 768 ? 1024 : width === 390 ? 844 : 740,
        });
        for (const language of ['English', 'Русский', 'O‘zbekcha']) {
          await active.getByRole('button', { name: language, exact: true }).click();
          await expect(active.locator('.la-submit')).toBeInViewport();
          // logotip — sayt nomi: tepada aniq o'rtada, yirik, til tugmalariga tegmaydi
          const name = (await mark.boundingBox())!;
          const langs = (await active.locator('.la-langs').boundingBox())!;
          expect(Math.abs(name.x + name.width / 2 - width / 2), id + ' ' + width).toBeLessThan(3);
          expect(name.width).toBeGreaterThan(160);
          expect(
            name.x + name.width <= langs.x || name.y >= langs.y + langs.height - 1,
            id + ' ' + width + ' til tugmalari',
          ).toBe(true);
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
            id + ' ' + width + ' ' + language,
          ).toBe(true);
        }
        await active.locator('img').evaluateAll(async (imgs) => {
          await document.fonts.ready;
          await Promise.all(
            imgs.map((i) => {
              const img = i as HTMLImageElement;
              img.loading = 'eager';
              return img.decode();
            }),
          );
        });
        if (id === 'campus' && width === 1440)
          await expect(active.locator('.la-art img')).toHaveCSS('height', '900px');
        await page.screenshot({ path: info.outputPath(id + '-' + width + '.png'), fullPage: true });
      }
      await active.locator('.la-submit').click();
      await expect(active.getByRole('alert')).toBeVisible();
      await active.getByRole('button', { name: /Parolni unutdingizmi/ }).click();
      await expect(active.locator('.la-contacts')).toBeVisible();
      await active.getByRole('button', { name: 'Kirishga qaytish' }).click();
      await active.getByRole('button', { name: /Hisobingiz yo‘qmi/ }).click();
      await expect(active.locator('#us-first')).toBeVisible();
      // ro'yxatdan o'tishning o'z manzili bor: sahifa yangilansa ham shu forma qoladi
      await page.reload();
      await expect(active.locator('#us-first')).toBeVisible();
      await active.getByRole('button', { name: /Hisobingiz bormi/ }).click();
      await expect(active.locator('#us-login')).toBeVisible();
    }
    await card('campus').locator('.ld-edit[aria-expanded]').click();
    const controls = card('campus').locator('.ld-images button');
    const dialog = desk.locator('.se-dialog');
    for (const n of [0, 1]) {
      await controls.nth(n).click();
      if (n === 0)
        await dialog.locator('input[type=file]').setInputFiles('../fayllar/auth-notebook.webp');
      else {
        await dialog.locator('.la-picker summary').click();
        await expect(dialog.locator('.la-picker button')).toHaveCount(64);
        await dialog.locator('.la-picker img[src$="/lamp.webp"]').click();
      }
      await dialog.getByRole('button', { name: 'Saqlash' }).click();
      await expect(controls.nth(n).locator('img')).toHaveAttribute('src', /^\/api\/site\/img\//);
    }
    await stopServer();
    await startServer();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.reload();
    await expect(page.locator('.la-page')).toHaveAttribute('data-design', 'campus');
    for (const selector of ['.la-art img', '.la-features img'])
      await expect(page.locator(selector).first()).toHaveAttribute('src', /^\/api\/site\/img\//);
    for (const n of [0, 1]) {
      await controls.nth(n).click();
      await dialog.getByRole('button', { name: 'Asl holiga qaytarish' }).click();
      await expect(controls.nth(n).locator('img')).toHaveAttribute('src', /^\/legacy\/fayllar\//);
    }
    await gallery.getByRole('button', { name: 'Asl ko‘rinishga qaytish' }).click();
    await expect(gallery.locator('.is-on')).toHaveCount(0);
    expect(await (await page.request.get(api)).json()).toEqual(before);
    await page.reload();
    await expect(page.locator('.la-room')).toHaveAttribute('data-scene', before.id);
    expect(foreign).toEqual([]);
  } finally {
    await call(desk, api, 'POST', { op: 'design', design: null });
    await office.close();
  }
});

test('kirish yozuvi va logotipi — administrator almashtiradi, qayta ishga tushsa ham qoladi, tayyoriga qaytadi', async ({
  page,
  browser,
}, info) => {
  test.setTimeout(180_000);
  extraEnv = { UNISTAY_MODULES: '+admin,+content,+signup' };
  await stopServer();
  await startServer();
  const api = '/api/site/login-art';
  const office = await browser.newContext({ viewport: { width: 1440, height: 1024 } });
  const desk = await office.newPage();
  await staffIn(desk, 'yozuv.admin.' + hex(), 'Yozuv Sinovov', 'admin');
  const before = await (await page.request.get(api)).json();
  const visit = async () => {
    await page.goto('about:blank');
    await page.goto('/#login');
    await expect(page.locator('#us-login')).toBeEnabled();
  };
  try {
    await desk.goto('/#admin/site');
    await desk.locator('.bo-card-btn').filter({ hasText: 'Kirish oynasi rasmi' }).click();
    const box = desk.locator('.lb-brand');
    // asl ko'rinish: sarlavha va izoh
    await box.getByRole('button', { name: 'Yozuvlarni o‘zgartirish' }).click();
    const dialog = desk.locator('dialog.ill-dialog');
    const field = (l: string, name: string) =>
      dialog.locator(`fieldset[lang=${l}]`).getByLabel(name);
    await expect(dialog.getByLabel('Ko‘rinish')).toHaveValue('asl');
    await field('uz', 'Sarlavha').fill('Sinov sarlavhasi');
    await field('ru', 'Izoh').fill('Пробная подпись');
    await dialog.getByRole('button', { name: 'Saqlash' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(box.locator('.lb-words')).toContainText('Sinov sarlavhasi');
    await visit();
    await expect(page.locator('h1.la-brand')).toHaveText('Sinov sarlavhasi');
    await page.getByRole('button', { name: 'Русский', exact: true }).click();
    await expect(page.locator('h1.la-brand')).toHaveText('Добро пожаловать!');
    await expect(page.locator('.la-intro')).toHaveText('Пробная подпись');
    await page.getByRole('button', { name: 'O‘zbekcha', exact: true }).click();
    // dizayn yozuvi: kartadan, qo'llashdan oldin namunada ko'rinadi
    const card = desk.locator('[data-login-design="notebook"]');
    await card.locator('[data-words]').click();
    await expect(dialog.getByLabel('Ko‘rinish')).toHaveValue('notebook');
    await field('uz', 'Sarlavha').fill('Birinchi gap. Ikkinchisi.');
    await desk.screenshot({ path: info.outputPath('yozuv-oynasi.png') });
    await dialog.getByRole('button', { name: 'Saqlash' }).click();
    await expect(dialog).toHaveCount(0);
    // logotip: to'q fon uchun fayl bo'lmasa — oq lavhada
    const logo = await sharp({
      create: { width: 500, height: 200, channels: 4, background: '#d1331f' },
    })
      .png()
      .toBuffer();
    const file = { name: 'logo.png', mimeType: 'image/png', buffer: logo };
    await expect(box.locator('input[type=file]')).toHaveCount(1);
    await box.locator('[data-logo=light] input[type=file]').setInputFiles(file);
    await expect(box.locator('[data-logo=light] img')).toHaveAttribute(
      'src',
      /^\/api\/site\/img\//,
    );
    await expect(box.locator('[data-logo=dark] img')).toHaveClass(/la-plate/);
    await box.screenshot({ path: info.outputPath('logotip-bolimi.png') });
    await card.getByRole('button', { name: 'Ko‘rib chiqish' }).click();
    const preview = desk.locator('dialog.la-preview');
    await expect(preview.locator('.la-intro h2')).toHaveText('Birinchi gap. Ikkinchisi.');
    await expect(preview.locator('.la-own:visible')).toHaveCount(1);
    await preview.getByRole('button', { name: 'Yopish' }).click();
    await stopServer();
    await startServer();
    for (const [id, dark] of [
      ['notebook', false],
      ['rocket', true],
    ] as const) {
      expect((await call(desk, api, 'POST', { op: 'design', design: id })).status).toBe(200);
      await visit();
      const mark = page.locator('.la-page[data-design="' + id + '"] .la-own:visible');
      await expect(mark).toHaveCount(1);
      expect(
        await mark.evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth)),
      ).toBe(500);
      expect((await mark.getAttribute('class'))!.includes('la-plate')).toBe(dark);
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        const b = (await mark.boundingBox())!;
        expect(Math.abs(b.x + b.width / 2 - width / 2)).toBeLessThan(3);
        await expect(page.locator('.la-submit')).toBeInViewport();
        await page.screenshot({ path: info.outputPath(`logo-${id}-${width}.png`) });
      }
      if (id === 'notebook')
        await expect(page.locator('.la-intro h2 em')).toHaveText('Ikkinchisi.');
    }
    // boshqa xodim o'zgartira olmaydi
    const other = await browser.newContext();
    const mod = await other.newPage();
    await staffIn(mod, 'yozuv.mod.' + hex(), 'Moderator Sinovov', 'moderator');
    expect((await call(mod, api, 'POST', { op: 'logo-off', kind: 'light' })).status).toBe(403);
    expect(
      (
        await mod.request.put(api, {
          headers: { Origin: new URL(mod.url()).origin },
          multipart: { logo: 'light', file },
        })
      ).status(),
    ).toBe(403);
    await other.close();
    // tayyoriga qaytarish
    await box.getByRole('button', { name: 'Sayt logotipiga qaytish' }).click();
    await expect(box.locator('[data-logo=light] img')).toHaveAttribute('src', WORDMARK);
    await card.locator('[data-words]').click();
    await dialog.getByRole('button', { name: 'Tayyor yozuvga qaytarish' }).click();
    await expect(dialog).toHaveCount(0);
    await card.locator('[data-words]').click();
    await dialog.getByLabel('Ko‘rinish').selectOption('asl');
    await expect(field('uz', 'Sarlavha')).toHaveValue('Sinov sarlavhasi');
    await dialog.getByRole('button', { name: 'Tayyor yozuvga qaytarish' }).click();
    await expect(dialog).toHaveCount(0);
    expect((await call(desk, api, 'POST', { op: 'design', design: null })).status).toBe(200);
    expect(await (await page.request.get(api)).json()).toEqual(before);
  } finally {
    await office.close();
  }
});

/* ───────────── Savdo: mehmon tanlagan mahsulotiga qaytadi, xarid o'zi boshlanmaydi ───────────── */
test('mehmon: pullik kurs va xizmatdan ro‘yxatdan o‘tsa — aynan o‘sha joyga qaytadi, avtomatik xarid yo‘q; kira olmagan odam yordam so‘raydi', async ({
  browser,
  page,
}) => {
  test.setTimeout(200_000);
  extraEnv = {
    UNISTAY_MODULES:
      '+admin,+staff-duties,+services,+finance,+course-access,+support,+announcements',
  };
  await stopServer();
  await startServer();
  // xizmatlar bo'limini administrator ochadi (yangi o'rnatilgan saytda u yopiq turadi)
  const office = await browser.newContext();
  const desk = await office.newPage();
  await staffIn(desk, 'yordam.admin.' + hex(), 'Admin Sinovov', 'admin');
  for (const input of [
    { op: 'show', shown: true },
    { op: 'launch', open: true, trial: false },
  ])
    expect((await call(desk, '/api/services', 'POST', { scope: 'admin', input })).status).toBe(200);
  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });

  const fill = async (p: Page, first: string) => {
    const login = 'mehmon.' + hex();
    await p.locator('#us-first').fill(first);
    await p.locator('#us-last').fill('O‘ktamov');
    // login ismdan taklif qilinadi, odam uni o'zgartira oladi
    await expect(p.locator('#us-new-login')).toHaveValue(first.toLowerCase() + '.oktamov');
    await p.locator('#us-new-login').fill(login);
    await p.locator('#us-new-password').fill('mehmon-parol-' + hex());
    await p.locator('button.la-submit').click();
    await expect.poll(async () => (await call(p, '/api/platform')).json.user).toBeTruthy();
    return login;
  };

  const purchases = async () =>
    (await owner((c) => c.query('select count(*)::int as n from purchases'))).rows[0].n as number;
  const sold = await purchases();

  // ── pullik kurs → «Ro'yxatdan o'tish» to'g'ridan-to'g'ri shu formani ochadi → o'sha kursga qaytadi ──
  await page.goto('/#course/' + PAID_COURSE);
  await page.locator('.course-gate').getByRole('button', { name: 'Ro‘yxatdan o‘tish' }).click();
  await expect(page).toHaveURL(/#royxat$/);
  await expect(page.locator('.la-page')).toContainText('Pul avtomatik yechilmaydi');
  await fill(page, 'Birinchi');
  await expect(page).toHaveURL(new RegExp('#course/' + PAID_COURSE + '$'));
  await expect(page.locator('.course-gate-picked')).toBeVisible();
  expect(await purchases()).toBe(sold);
  // «Orqaga» kirish oynasini qayta ko'rsatmaydi
  await page.goto('/#login');
  await expect(page).toHaveURL(/#home$/);

  // ── xizmat: buyurtma shakli o'sha xizmat bilan ochiladi, buyurtma esa yaratilmaydi ──
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  await p.goto('/#services');
  const card = p.locator('.svc-card[id]:not([disabled])').first();
  const name = (await card.locator('.svc-card-name').innerText()).trim();
  const id = (await card.getAttribute('id'))!.replace('xizmat-', '');
  await card.click();
  await expect(p).toHaveURL(/#royxat$/);
  await fill(p, 'Ikkinchi');
  await expect(p).toHaveURL(new RegExp('#services/xizmat/' + id + '$'));
  // oyna sarlavhasida yo'nalishning aniq nomi turadi («Taqdimot bo'yicha maslahat»)
  await expect(p.locator('[role="dialog"]').first()).toContainText(name.split(' ')[0]);
  expect((await call(p, '/api/services')).json.orders || []).toEqual([]);

  // ── yopish (X) — kelgan joyiga; begona manzil qaytish manzili bo'lmaydi ──
  const out = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const g = await out.newPage();
  await g.goto('/#course/' + PAID_COURSE);
  await g.locator('.course-gate').getByRole('button', { name: 'Kirish', exact: true }).click();
  await expect(g.locator('#us-login')).toBeVisible();
  await g.getByRole('button', { name: 'Yopish' }).click();
  await expect(g).toHaveURL(new RegExp('#course/' + PAID_COURSE + '$'));

  // ── hisobiga kira olmagan odam: yordam so'rovi yuboradi, administrator javob beradi, javobni shu yerda ko'radi ──
  await g.goto('/#login');
  await g.getByRole('button', { name: /Parolni unutdingizmi/ }).click();
  await expect(g.locator('#us-forgot')).toHaveCount(0);
  const help = g.locator('.account-help');
  await help.locator('[name="name"]').fill('Sinov Kirolmagan');
  await help.locator('[name="login"]').fill('UN-SINOV-1');
  await help.locator('[name="contact"]').fill('sinov.aloqa');
  await help.locator('[name="message"]').fill('Loginimni unutdim, kursim bor edi.');
  await help.getByRole('button', { name: 'Yordam so‘rash' }).click();
  await expect(help).toContainText('So‘rovingiz saqlangan');
  const inbox = await call(desk, '/api/account-help?view=inbox');
  const row = (inbox.json.rows as { id: string; name: string; login?: string }[]).find(
    (x) => x.name === 'Sinov Kirolmagan',
  );
  expect(row?.login).toBe('UN-SINOV-1');
  const done = await call(desk, '/api/account-help', 'PATCH', {
    id: row!.id,
    status: 'resolved',
    reply: 'Tiklash havolasi aloqangizga yuborildi.',
  });
  expect(done.status, done.text).toBe(200);
  await help.getByRole('button', { name: 'So‘rov holatini tekshirish' }).click();
  await expect(help).toContainText('Tiklash havolasi aloqangizga yuborildi');
  // begona odam so'rovlar ro'yxatini ko'rmaydi
  expect((await call(g, '/api/account-help?view=inbox')).status).toBeGreaterThanOrEqual(401);
  await office.close();
  await out.close();
  await ctx.close();
});

/* ───────────── Mehmon: yo'nalishlar, bepul namuna darsi, aynan tanlangan mavzu, kurs kartasi ───────────── */
test('mehmon bosh sahifasi: 5 yo‘nalish birinchi ekranda; admin tanlagan namuna darsi ochiladi, boshqasi yopiq; kurs kartasida narx va shartlar', async ({
  browser,
  page,
}) => {
  test.setTimeout(200_000);
  extraEnv = {
    UNISTAY_MODULES:
      '+admin,+staff-duties,+services,+finance,+course-access,+trial-lessons,+teacher-apply,+exam',
  };
  await stopServer();
  await startServer();
  const office = await browser.newContext();
  const desk = await office.newPage();
  await staffIn(desk, 'mehmon.admin.' + hex(), 'Admin Sinovov', 'admin');
  const shop = (input: object) =>
    call(desk, '/api/platform', 'POST', {
      action: 'courseAccessAdmin',
      input: { op: 'shop', price: '', how: '', ...input },
    });
  expect((await shop({ course: 'tad-asoslari', samples: ['m2'], paid: false })).status).toBe(200);
  const info = { teacher: 'Sinov Ustoz', duration: '4 hafta', result: 'Sinov natijasi' };
  expect((await shop({ course: PAID_COURSE, price: '150 000', paid: true, info })).status).toBe(
    200,
  );
  expect(
    (
      await call(desk, '/api/services', 'POST', {
        scope: 'admin',
        input: { op: 'show', shown: true },
      })
    ).status,
  ).toBe(200);

  await page.context().clearCookies();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('about:blank');
  await page.goto('/');
  const ways = page.locator('.guest-way');
  await expect(ways).toHaveCount(5);
  // hammasi birinchi ekranda, pastki menyu berkitmaydi
  const last = (await ways.last().boundingBox())!;
  const nav = await page
    .locator('.mobile-nav, nav.bottom-nav')
    .first()
    .boundingBox()
    .catch(() => null);
  expect(last.y + last.height).toBeLessThanOrEqual(nav?.y || 844);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(page.locator('main')).not.toContainText('ro‘yxatdan o‘tish shart emas.\n15');

  // bepul yo'nalish va mavzu kartasi — aynan tanlangan dars
  const topics = page.locator('.guest-topic');
  await topics.filter({ hasText: 'Bepul' }).click();
  await expect(page).toHaveURL(/#sinov\/m2$/);
  await expect(page.locator('.cx-sample')).toContainText('Namuna darsi');
  await expect(page.locator('.focus-reader iframe')).toBeVisible();
  await expect
    .poll(() =>
      page
        .frameLocator('.focus-reader iframe')
        .locator('body')
        .innerText()
        .catch(() => ''),
    )
    .not.toBe('');
  expect((await call(page, '/api/trial-lesson?id=m1')).status).toBe(404);
  expect((await call(page, '/api/platform?view=legacyLesson&lesson=m1')).status).toBe(401);

  // namuna bo'lmagan mavzu: ro'yxatdan o'tish, keyin AYNAN o'sha dars
  await page.goto('/#home');
  await topics.first().click();
  await expect(page).toHaveURL(/#royxat$/);
  await page.locator('#us-first').fill('Tanlagan');
  await page.locator('#us-last').fill('Mavzuli');
  await page.locator('#us-new-login').fill('mavzu.' + hex());
  await page.locator('#us-new-password').fill('mavzu-parol-' + hex());
  await page.locator('button.la-submit').click();
  await expect(page).toHaveURL(/#lesson\/m1$/);

  // kurs kartasi: narx, o'qituvchi, davomiylik, natija; bepul kursda — «Bepul»
  await page.goto('/#courses');
  const paid = page.locator(`[data-course="${PAID_COURSE}"]`);
  await expect(paid.locator('.cc-price')).toContainText('150');
  for (const v of Object.values(info)) await expect(paid).toContainText(v);
  await expect(paid.getByRole('button', { name: 'Sotib olish' })).toBeVisible();
  await expect(page.locator('[data-course="tad-asoslari"] .cc-price')).toHaveText('Bepul');
  // sertifikat faqat imtihon savollari tayyor bo'lsa va'da qilinadi (baza boshqa sinovdan to'lgan bo'lishi mumkin)
  const { exam } = (await call(page, '/api/platform')).json as { exam: { ready: boolean } };
  const ready = exam.ready;
  const free = page.locator('[data-course="tad-asoslari"]');
  await expect(free).toContainText(ready ? 'Bor: yakuniy testda' : 'hozircha berilmaydi');
  await expect(free).not.toContainText(ready ? 'hozircha berilmaydi' : 'Bor: yakuniy testda');
  await paid.getByRole('button', { name: 'Sotib olish' }).click();
  await expect(page).toHaveURL(new RegExp('#course/' + PAID_COURSE + '$'));
  const buy = (await page.locator('.cc-buy').boundingBox())!;
  expect(buy.y + buy.height).toBeLessThanOrEqual(844);
  await page.goto('/#course/tad-asoslari/exam');
  await expect(page.locator('.ex-page')).toBeVisible();
  if (!ready) await expect(page.locator('.ex-page')).toContainText('hali yuklanmagan');
  await expect(page.locator('.ex-page')).not.toContainText('450');

  // admin shu sozlamalarni oynadan ham boshqaradi
  await office.close();
});

test('savdo boshqaruvi: «Sotuvga tayyor emas» → narx → mehmon ko‘radi, ro‘yxatdan o‘tadi, to‘laydi → xarid bosqichlari → xarajat va foyda → qisman qaytarish → hisobot', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  await openShop(page, 'savdo.boshqaruv');
  const money = async (body: object) => {
    const r = await call(page, '/api/finance', 'POST', body);
    expect(r.status, r.text).toBe(200);
  };
  const shop = (price: string) =>
    call(page, '/api/platform', 'POST', {
      action: 'courseAccessAdmin',
      input: { op: 'shop', course: PAID_COURSE, price, how: '', paid: true, groups: [] },
    });
  const steps = async () =>
    (await call(page, '/api/admin/usage?days=7')).json.shop as {
      visits: Record<string, number> | null;
      deals: Record<string, number>;
      people: Record<string, number>;
    };
  const before = await steps();

  // ── narxsiz kurs: administrator stolida sababi bilan; tuzatilgach ro'yxatdan chiqadi ──
  expect((await shop('')).status).toBe(200);
  await page.goto('/#admin');
  await page.reload();
  const list = page.getByTestId('not-ready');
  await list.locator('summary').click();
  await expect(list).toContainText('narxi belgilanmagan');
  await expect(list.locator('a[href="#admin/courseAccess"]').first()).toHaveText('Tuzatish');
  expect((await shop('200 000')).status).toBe(200);
  await page.reload();
  await expect(page.locator('main h1').first()).toBeVisible();
  await expect(page.getByText('narxi belgilanmagan')).toHaveCount(0);

  // ── mehmon kursni ko'radi → o'sha tashrifda ro'yxatdan o'tadi → to'laydi ──
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const b = await ctx.newPage();
  await b.goto('/#course/' + PAID_COURSE);
  await b
    .getByRole('button', { name: /Sotib olish/ })
    .first()
    .click();
  await expect(b).toHaveURL(/#royxat$/);
  await b.locator('#us-first').fill('Bosqich');
  await b.locator('#us-last').fill('Sinovov');
  await b.locator('#us-new-login').fill('bosqich.' + hex());
  await b.locator('#us-new-password').fill('bosqich-parol-' + hex());
  await b.locator('button.la-submit').click();
  await expect(b).toHaveURL(new RegExp('#course/' + PAID_COURSE + '$'));
  await b.locator('.pw-panel button').first().click();
  const win = b.locator('.pw');
  // qaytarish shartlari va «ikki marta to'lamang» to'lovdan OLDIN ko'rinadi
  await expect(win.locator('.pw-rules')).toContainText(/qaytar/i);
  await win.getByRole('button', { name: /To‘lashga o‘tish/ }).click();
  await claimInUi(b, 'Bosqich Sinovov');
  // administratorning birinchi sahifasida kutayotgan to'lov alohida kartada turadi, tasdiqlangach kamayadi
  const waiting = async () =>
    (
      (await call(page, '/api/admin/tasks')).json.tasks as { tag?: string; doneAt?: number }[]
    ).filter((t) => t.tag === 'payment' && !t.doneAt).length;
  const pays = await waiting();
  expect(pays).toBeGreaterThan(0);
  await page.goto('/#ishlar');
  await expect(page.locator('[data-tile="payments"] strong')).toHaveText(String(pays));
  await approveInUi(page, 'Bosqich', 'BOSQICH-1');
  await expect.poll(waiting).toBe(pays - 1);
  await expect(b.getByRole('button', { name: 'Kursni boshlash' }).first()).toBeVisible({
    timeout: 40_000,
  });

  // ── xarid bosqichlari: tashrif va ko'rish mehmondan, qolgani haqiqiy xariddan ──
  const visits = async () => {
    const v = (await steps()).visits;
    return ['view', 'guest', 'join', 'buy'].map((k) => (v?.[k] || 0) - (before.visits?.[k] || 0));
  };
  await expect.poll(visits, { timeout: 20_000 }).toEqual([1, 1, 1, 1]);
  const now = await steps();
  expect(now.visits!.all).toBeGreaterThan(before.visits?.all || 0);
  const grew = (k: string) => now.deals[k] - before.deals[k];
  expect(['started', 'claimed', 'confirmed', 'full', 'result'].map(grew)).toEqual([1, 1, 1, 1, 0]);
  await page.goto('/#admin/usage');
  const funnel = page.locator('.us-shop');
  await expect(funnel.locator('li[data-step]')).toHaveCount(9);
  await expect(funnel.locator('[data-step="confirm"]')).toContainText('xarid');

  // ── xarajat oynadan yoziladi; foyda = platforma ulushi − xarajat ──
  const total = async () =>
    (await call(page, '/api/finance?view=report&' + span())).json.total as Record<string, number>;
  const span = () => {
    const d = new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10);
    return `from=${d}&to=${d}`;
  };
  const t0 = await total();
  await page.goto('/#admin/moliya/report');
  await page.getByRole('button', { name: 'Xarajat yozish' }).click();
  const sheet = page.getByRole('dialog', { name: 'Xarajat yozish' });
  await sheet.getByLabel('Xarajat turi').selectOption('ads');
  await sheet.getByLabel('Qaysi mahsulot uchun').selectOption('course:' + PAID_COURSE);
  await sheet.getByLabel(/Nimaga sarflandi/).fill('Sinov reklamasi');
  await sheet.getByLabel(/Haqiqiy summa/).fill('30000');
  await sheet.getByLabel(/operatsiya/i).fill('REKLAMA-1');
  await sheet.getByLabel(/hisobotidan tekshirdim/).check();
  await sheet.getByRole('button', { name: 'Yozib qo‘yish' }).click();
  await expect(sheet).toHaveCount(0);
  const t1 = await total();
  expect(t1.ads - t0.ads).toBe(3_000_000);
  expect(t1.profit - t0.profit).toBe(-3_000_000);
  expect(t1.platform).toBe(t0.platform);
  await expect(
    page.locator('.fn-card').filter({ hasText: 'Soliqdan oldingi foyda' }),
  ).toBeVisible();

  // ── qisman qaytarish: tushum va foyda aynan shu summaga kamayadi, kurs ochiq qoladi ──
  const purchase = (
    await owner((c) =>
      c.query(`select p.id from purchases p join users u on u.id = p.user_id
                where p.kind = 'course' order by p.created_at desc limit 1`),
    )
  ).rows[0].id as string;
  await money({ op: 'refund', purchase, amount: 50_000, reason: 'Sinov: qisman', keep: true });
  const back = (
    (await call(page, '/api/finance')).json as { refunds: { id: string; amount: number }[] }
  ).refunds[0];
  const day = new Date(Date.now() + 5 * 3600_000).toISOString();
  await money({
    op: 'refundDone',
    id: back.id,
    method: 'bank',
    amount: 50_000,
    opRef: 'QAYTARISH-1',
    date: day.slice(0, 10),
    time: '00:01',
    checked: true,
  });
  const t2 = await total();
  expect(t2.refunds - t1.refunds).toBe(5_000_000);
  expect(t1.platform - t2.platform).toBe(5_000_000);
  expect(t1.profit - t2.profit).toBe(5_000_000);
  expect((await call(b, '/api/platform?view=legacyLesson&lesson=r1')).status).toBe(200);
  await b.goto('/#xaridlar');
  await b.reload();
  await expect(b.locator('main')).toContainText('50 000');
  await ctx.close();
});

/* 15: hamma asosiy sahifa 320 dan 1920 px gacha, olti dizayn, uch til, kunduzgi va tungi rejimda sig'adi; oynalar
   telefonga sig'adi. Sahifa bir marta ochiladi, kenglik keyin almashadi. */
const WIDTHS = [320, 360, 375, 390, 414, 768, 1024, 1366, 1440, 1920];
async function wideOf(page: Page, name: string, widths = WIDTHS) {
  const bad: string[] = [];
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 700 ? 740 : 900 });
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(0))));
    const over = await page.evaluate(() => {
      const root = document.documentElement;
      if (root.scrollWidth <= root.clientWidth) return '';
      const wide = [...document.querySelectorAll('body *')].filter(
        (e) => e.getBoundingClientRect().right > root.clientWidth + 1,
      );
      const last = wide[wide.length - 1];
      return root.scrollWidth + 'px: ' + (last?.className || last?.tagName);
    });
    if (over) bad.push(`${name} @${width} → ${over}`);
  }
  return bad;
}
/** Sahifa ochiladi va tinchiydi (saytda doimiy so'rovlar bor — tarmoq bo'shashi kutilmaydi). */
async function openAt(page: Page, hash: string) {
  await page.goto('about:blank');
  await page.goto('/#' + hash);
  await expect(page.locator('main h1, main h2, .la-page').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => 0));
  await page.waitForTimeout(700);
}
async function wideShop(page: Page, login: string) {
  await openShop(page, login);
  extraEnv = {
    ...extraEnv,
    UNISTAY_MODULES: extraEnv.UNISTAY_MODULES + ',+skins,+life-ai,+passport,+grant-ai,+marketplace',
  };
  await stopServer();
  await startServer();
  const ok = async (url: string, body: object) => {
    const r = await call(page, url, 'POST', body);
    expect(r.status, r.text).toBe(200);
  };
  const input = { op: 'shop', course: PAID_COURSE, price: '150 000', how: '', paid: true };
  await ok('/api/platform', { action: 'courseAccessAdmin', input: { ...input, groups: [] } });
  for (const x of [
    { op: 'show', shown: true },
    { op: 'launch', open: true, trial: false },
  ])
    await ok('/api/services', { scope: 'admin', input: x });
  await ok('/api/skin', { mode: 'all', access: 'all' });
}
const look = (page: Page, lang: string, theme: string) =>
  page.evaluate(
    ([l, t]) => (localStorage.setItem('sq-lang', l), localStorage.setItem('sq-theme', t)),
    [lang, theme],
  );

test('15: 320–1920 px — mehmon sahifalari uch tilda, kunduzgi va tungi rejimda sig‘adi', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  await wideShop(page, 'savdo.keng1');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const g = await ctx.newPage();
  const bad: string[] = [];
  for (const [lang, theme] of [
    ['uz', 'light'],
    ['ru', 'dark'],
    ['en', 'light'],
  ]) {
    await g.goto('/');
    await look(g, lang, theme);
    for (const hash of [
      'home',
      'courses',
      'course/' + PAID_COURSE,
      'services',
      'royxat',
      'kirish',
    ]) {
      await openAt(g, hash);
      bad.push(...(await wideOf(g, `${lang}/${theme} #${hash}`)));
    }
  }
  await ctx.close();
  expect(bad).toEqual([]);
});

test('15: 320–1920 px — olti dizaynda bosh sahifa, kurs, xizmat va kabinet; to‘lov va buyurtma oynasi klaviatura ochiqda ham sig‘adi', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  await wideShop(page, 'savdo.keng2');
  const bad: string[] = [];
  const { page: u, ctx } = await newcomer(browser, 'Kenglik');
  const skins = ['asl', 'daftar', 'voxel', 'notebook', 'comic', 'campus'];
  for (const [i, skin] of skins.entries()) {
    const set = await call(u, '/api/skin', 'PUT', { skin });
    expect(set.status, skin + set.text).toBe(200);
    await look(u, 'uz', i % 2 ? 'dark' : 'light');
    for (const hash of ['home', 'courses', 'services', 'profile', 'course/' + PAID_COURSE]) {
      await openAt(u, hash);
      bad.push(...(await wideOf(u, `${skin} #${hash}`, i ? [320, 390, 768, 1366] : WIDTHS)));
    }
  }
  // oyna ekrandan chiqmaydi, ichi suriladi va asosiy tugmaga yetib bosish mumkin (ustini hech narsa yopmaydi)
  const inside = async (box: ReturnType<Page['locator']>, main: RegExp, name: string) => {
    for (const [width, height] of [
      [320, 568],
      [390, 420], // klaviatura ochilgan holat
      [1366, 768],
    ]) {
      await u.setViewportSize({ width, height });
      await u.waitForTimeout(300);
      const r = (await box.boundingBox())!;
      if (r.x < -1 || r.x + r.width > width + 1 || r.y < -1 || r.y + r.height > height + 1)
        bad.push(`${name} @${width}×${height}: ${JSON.stringify(r)}`);
      const go = box.getByRole('button', { name: main }).first();
      await go.scrollIntoViewIfNeeded();
      await u.waitForTimeout(200);
      const open = await go.evaluate((e) => {
        const b = e.getBoundingClientRect();
        const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        return !!top && (e === top || e.contains(top));
      });
      if (!open) bad.push(`${name} @${width}×${height}: tugma berkilgan`);
    }
  };
  await u.setViewportSize({ width: 390, height: 844 });
  await openAt(u, 'course/' + PAID_COURSE);
  await u.locator('.pw-panel button').first().click();
  const pay = u.getByRole('dialog').filter({ has: u.locator('.pw') });
  await expect(pay).toBeVisible();
  await inside(pay, /To‘lashga o‘tish/, 'to‘lov oynasi');
  await u.setViewportSize({ width: 390, height: 844 });
  await openAt(u, 'services');
  await u.locator('button.svc-card').filter({ hasText: 'Taqdimot' }).first().click();
  const form = u.getByRole('dialog', { name: /Taqdimot/ });
  await form.getByLabel('Mavzu yoki ish nomi').fill('Namuna mavzu');
  await form.getByLabel(/Nima kerak/).fill('Sinov uchun yozilgan namuna matn, 12 ta slayd');
  await inside(form, /Taklif so‘rash|yuborish|Buyurtma berish/i, 'buyurtma shakli');
  await ctx.close();
  expect(bad).toEqual([]);
});

test('15: 320–1920 px — administratorning savdo, moliya va statistika sahifalari sig‘adi', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await wideShop(page, 'savdo.keng3');
  const bad: string[] = [];
  for (const hash of [
    'admin',
    'admin/usage',
    'admin/moliya/report',
    'admin/moliya/settings',
    'admin/moliya/shares',
    'admin/moliya/promo',
    'admin/services',
    'admin/courseAccess',
  ]) {
    await openAt(page, hash);
    bad.push(...(await wideOf(page, '#' + hash)));
  }
  expect(bad).toEqual([]);
});

/* ───────────── 24 ta yaxshilash: yangi oqimlar mehmon, foydalanuvchi, o'qituvchi va administrator ko'zi bilan ───────────── */

const SHOTS = process.env.SQ_SHOTS;
/** Ekran rasmi faqat SQ_SHOTS=<papka> berilganda olinadi. */
const snap = async (page: Page, name: string, box?: Locator) => {
  if (!SHOTS) return;
  await page.waitForTimeout(700); // oyna va aylantirish harakati tugasin
  await (box || page).screenshot({ path: path.join(SHOTS, name + '.png') });
};
async function openAll(page: Page, login: string, more = '') {
  await wideShop(page, login);
  extraEnv = {
    ...extraEnv,
    UNISTAY_MODULES:
      extraEnv.UNISTAY_MODULES + ',+staff-duties,+lesson-questions,+mistakes,+cms' + more,
  };
  await stopServer();
  await startServer();
}

test('24 band: o‘qituvchi — birinchi ekran, uch darsli andoza va tekshiruv ro‘yxati; ariza oldidan shartlar', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  await openAll(page, 'band.ustoz');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const t = await ctx.newPage();
  const teacher = await staffIn(t, 'band.ustoz2.' + hex(), 'Sinov Ustoz', 'teacher');
  await owner(async (c) => {
    await c.query(
      `insert into groups (id, title, data) values ('REST-1', 'REST-1', '{"selectable": true}') on conflict do nothing`,
    );
    await c.query(`insert into group_staff (group_id, user_id) values ('REST-1', $1)`, [teacher]);
  });
  await openAt(t, 'home');
  const desk = t.locator('.teacher-desk');
  await expect(desk).toContainText('REST-1');
  await expect(desk).toContainText('Hali kurs yo‘q');
  await expect(desk).toContainText('Sotildi: 0');
  await snap(t, 'ustoz-birinchi-ekran');
  // o'z o'qish bo'limi joyida
  await expect(t.locator('main')).toContainText(/Tadbirkorlik/);

  // [55] andoza → qoralama; belgili joylar turganda yuborilmaydi
  await t.goto('/#muharrir');
  await t.getByRole('button', { name: 'Yangi kurs' }).first().click();
  const sheet = t.getByRole('dialog');
  await expect(sheet.getByRole('radio', { name: /Uch darsli andoza/ })).toBeChecked();
  await expect(sheet.getByRole('radio', { name: /Bo‘sh kurs/ })).toBeVisible();
  await sheet.getByRole('textbox').first().fill('Restoran sinov kursi');
  await snap(t, 'ustoz-yangi-kurs');
  await sheet.getByRole('button', { name: /Yaratish|Boshlash/ }).click();
  await expect(t).toHaveURL(/#muharrir\/.+/);
  const list = t.locator('.cx-todo').first();
  await list.locator('summary').click();
  await expect(list).toContainText('2 ta qoldi');
  await expect(list).toContainText('Kamida bitta darsda mashq yoki test bor — tayyor');
  await t.getByRole('button', { name: 'Ko‘rib chiqishga yuborish' }).click();
  await expect(t.locator('body')).toContainText('belgili joylarni o‘z matningiz bilan');
  await snap(t, 'ustoz-andoza');
  await openAt(t, 'home');
  await expect(desk).toContainText('Restoran sinov kursi');
  await snap(t, 'ustoz-bosh-1440');
  const bad = await wideOf(t, 'ustoz bosh sahifa', [360, 390, 768, 1440]);
  await t.setViewportSize({ width: 390, height: 844 });
  if (SHOTS) await t.waitForTimeout(600);
  await snap(t, 'ustoz-bosh-390');
  await desk.getByRole('link', { name: /Sotuvlarim/ }).click();
  await expect(t).toHaveURL(/#daromad\/savdo/);
  await ctx.close();

  // [54] oddiy odam ariza yozishdan oldin shartlarni va shartli misolni ko'radi
  const u = await newcomer(browser, 'Arizachi');
  await openAt(u.page, 'ariza');
  const terms = u.page.locator('.ta-terms');
  await expect(terms).toContainText('Shartli misol');
  await expect(terms).toContainText('50 000 so‘m');
  await expect(terms).toContainText('40 000 so‘m');
  await expect(terms).toContainText('Bu va’da emas');
  await expect(u.page.locator('.teacher-desk')).toHaveCount(0);
  await snap(u.page, 'ariza-shartlar');
  bad.push(...(await wideOf(u.page, 'ariza', [360, 390, 768, 1440])));
  await u.ctx.close();
  expect(bad).toEqual([]);
});

test('24 band: mehmon namuna darsi, kabinet, CV rozilik bilan, qayta buyurtma va g‘oya ro‘yxati', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  await openAll(page, 'band.foyda');
  const ok = async (p: Page, url: string, body: object) => {
    const r = await call(p, url, 'POST', body);
    expect(r.status, r.text).toBe(200);
    return r.json as Record<string, any>;
  };
  // [33] administrator qisqa namunani belgilaydi, mehmon ro'yxatdan o'tmasdan ochadi
  await ok(page, '/api/platform', {
    action: 'courseAccessAdmin',
    input: {
      op: 'shop',
      course: PAID_COURSE,
      price: '150 000',
      how: '',
      paid: true,
      groups: [],
      samples: ['namuna-shikoyat'],
    },
  });
  const g = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await openAt(g, 'courses');
  await expect(g.locator(`[data-course="${PAID_COURSE}"]`)).toContainText(/Video|video/);
  await snap(g, 'katalog-tillar-390');
  await openAt(g, 'sinov/namuna-shikoyat');
  await expect(g.locator('main')).toContainText(/shikoyat/i);
  await snap(g, 'namuna-dars-390');
  const next = g.getByRole('button', { name: /Keyingi/ }).first();
  await next.click();
  await next.click();
  await snap(g, 'namuna-savol-390');
  expect((await call(g, '/api/platform?view=legacyLesson&lesson=r1')).status).toBe(401);
  await g.context().close();

  const u = await newcomer(browser, 'Mijoz');
  const b = u.page;
  // [61] tez o'tish tugmasi yig'ilgan bo'limni ochadi
  await openAt(b, 'profile');
  const quick = b.locator('.cb-quick');
  await expect(quick.getByRole('button')).toHaveCount(3);
  await quick.getByRole('button', { name: 'Buyurtmalarim' }).click();
  await expect(b.locator('#cb-orders')).toBeInViewport();
  await expect(b.locator('#cb-orders')).toBeFocused();
  await snap(b, 'kabinet-tez-390');
  // [35] mustaqil o'quvchi: shaxsiy natija va guruh bahosi alohida; o'sish uchun nima kerakligi aytiladi
  await ok(b, '/api/platform', { action: 'enroll', input: { courseId: 'tad-asoslari' } });
  await openAt(b, 'course/tad-asoslari');
  await b.locator('.course-gate').getByRole('button', { name: 'Guruhim yo‘q' }).click();
  await expect(b.locator('.course-gate')).toHaveCount(0);
  // «10.x» sinovi shu bazada tugma nomini almashtirgan bo'lishi mumkin (ketma-ket yurganda)
  await solveQuiz(b, /Javoblarni topshirish|Ishni topshiraman/);
  await openAt(b, 'profile');
  const result = b.locator('.cb-result');
  await expect(result.first()).toContainText('100%');
  await expect(result.first()).toContainText('O‘sishni hisoblash uchun');
  await expect(result.last()).toContainText('Siz mustaqil o‘qiyapsiz');
  await result.first().scrollIntoViewIfNeeded();
  await snap(b, 'shaxsiy-natija-390');
  // [63] bo'sh grant sahifasi: ishlaydigan yo'llar va obuna
  // «17» sinovi shu bazada ochiq grant qoldirgan bo'lishi mumkin — ular arxivga olinadi
  await owner((c) => c.query(`update grants set place = 'archive' where place in ('live', 'recheck')`));
  await openAt(b, 'grantlar');
  await expect(b.locator('main')).toContainText(/CV tayyorlash/);
  await snap(b, 'grant-bosh-390');

  // [48] yakunlangan buyurtmadan qoralama: faqat xizmat turi va hajm
  const made = await ok(b, '/api/services', {
    scope: 'me',
    input: {
      op: 'order',
      kind: 'taqdimot',
      title: 'Eski ish nomi',
      text: 'Eski ish matni: o‘n ikki slaydli taqdimotni tahrirlash.',
      vol: { qty: 12, unit: 'slayd' },
    },
  });
  const uk = u.id.replace(/[^A-Za-z0-9_-]/g, '_');
  await owner((c) =>
    c.query(
      `update documents set data = jsonb_set(jsonb_set(data, array['serviceOrders', $1, $2, 'status'], '"done"'),
         array['serviceOrders', $1, $2, 'doneAt'], to_jsonb($3::bigint))
        where collection = 'site' and id = 'root'`,
      [uk, made.id, Date.now()],
    ),
  );
  await openAt(b, 'services/mine/' + made.id);
  await b.getByRole('button', { name: 'Qayta buyurtma' }).first().click();
  const again = b.getByRole('dialog').filter({ has: b.getByLabel('Mavzu yoki ish nomi') });
  await expect(again.getByLabel('Mavzu yoki ish nomi')).toHaveValue('');
  await expect(again).not.toContainText('Eski ish matni');
  await expect(again.locator('input[value="12"]')).toHaveCount(1);
  await snap(b, 'qayta-buyurtma-390');

  // [69] CV faqat shu fayl uchun belgi qo'yilgach yuboriladi; anketa javoblari qo'shilmaydi
  await openAt(b, 'services');
  await expect(b.locator('#xizmat-kurs-ishi')).toContainText('Kurs ishini tahrirlash va maslahat');
  await snap(b, 'xizmatlar-390');
  await openAt(b, 'pasport/yozuvlar');
  await b
    .getByRole('group', { name: 'Yozuv qo‘shish' })
    .getByRole('button', { name: 'Ko‘nikma', exact: true })
    .click();
  const skill = b.getByRole('dialog');
  await skill.getByRole('textbox').first().fill('Hisob-kitob');
  await skill.getByRole('button', { name: 'Saqlash' }).click();
  await expect(skill).toHaveCount(0);
  await openAt(b, 'pasport/cv');
  await b.getByRole('button', { name: 'CVni tahrirlatish' }).click();
  const doc = b.getByRole('dialog').filter({ has: b.getByText('Yuboriladigan fayl') });
  await expect(doc).toContainText('CV.pdf');
  await expect(doc).toContainText('Ishga kirishni kafolatlamaydi');
  await doc.getByLabel(/Nima kerak/).fill('Matnni qisqartirib, imloni tekshirib bering.');
  const go = doc.locator('button[type=submit]');
  await expect(go).toBeDisabled();
  await snap(b, 'cv-rozilik-390');
  const orders = async () =>
    ((await call(b, '/api/services')).json as { orders: { id: string; kind: string }[] }).orders;
  const had = (await orders()).length;
  await doc.getByRole('checkbox', { name: /roziman/ }).check();
  await go.click();
  await expect.poll(async () => (await orders()).length, { timeout: 20_000 }).toBe(had + 1);
  await expect(b).toHaveURL(/#services\/mine/);

  // [74] 9-mavzu oxirida bepul ro'yxat; moduli yopiq pullik taklif chiqmaydi
  const services = await call(b, '/api/services');
  expect(services.text).not.toContain('goya-fikr');
  await u.ctx.close();
});

test('24 band: dars tugmalari telefonda, katta matnda va klaviaturada; g‘oya ro‘yxati bepul, pullik fikr ixtiyoriy', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  page.setDefaultTimeout(20_000);
  await openAll(page, 'band.dars', ',+idea-review');
  const set = await call(page, '/api/services', 'POST', {
    scope: 'admin',
    input: {
      op: 'service',
      id: 'goya-fikr',
      v: 0,
      name: 'Biznes g‘oyasi bo‘yicha fikr',
      text: 'Faqat sinov bazasidagi tavsif.',
      result: 'Yozma fikr',
      price: { mode: 'fixed', amount: 40_000 },
      days: '',
      exec: '',
      dirs: [],
    },
  });
  expect(set.status, set.text).toBe(200);
  for (const topic of ['m9', 'm10']) {
    const r = await call(page, '/api/platform', 'POST', {
      action: 'topicMode',
      input: { topic, mode: 'open' },
    });
    expect(r.status, r.text).toBe(200);
  }
  const u = await newcomer(browser, 'Darschi');
  const b = u.page;
  b.setDefaultTimeout(20_000);
  await openAt(b, 'course/tad-asoslari');
  const gate = b.locator('.course-gate');
  if (await gate.count()) await gate.getByRole('button', { name: 'Guruhim yo‘q' }).click();
  await expect(gate).toHaveCount(0);

  // [67] telefon: «Keyingi» ko'rinadi, ustini hech narsa yopmaydi va slaydni o'tkazadi
  await b.goto('/#lesson/m9');
  const next = b.locator('.reader-next'),
    counter = b.locator('.reader-counter');
  await expect(next).toBeEnabled({ timeout: 30_000 });
  await expect(counter).toHaveText(/^1 \/ \d+$/);
  const free = () =>
    next.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return (
        r.top >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1 && el.contains(top)
      );
    });
  for (const width of [360, 390]) {
    await b.setViewportSize({ width, height: 740 });
    await expect.poll(free).toBe(true);
  }
  await snap(b, 'dars-telefon-390');
  await next.click();
  await expect(counter).toHaveText(/^2 \//);
  // kattalashtirilgan matn (200%): boshqaruv ekranda qoladi
  await b.evaluate(() => (document.documentElement.style.fontSize = '32px'));
  await expect.poll(free).toBe(true);
  await snap(b, 'dars-katta-matn-390');
  await next.click();
  await expect(counter).toHaveText(/^3 \//);
  await b.evaluate(() => (document.documentElement.style.fontSize = ''));
  // sensorli ekran: surish ishorasi faqat birinchi sahifada
  const touch = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    storageState: await u.ctx.storageState(),
  });
  const f = await touch.newPage();
  await f.goto('/#lesson/m9');
  await expect(f.locator('.reader-next')).toBeEnabled({ timeout: 30_000 });
  await expect(f.locator('.reader-counter')).toHaveText(/^1 \//);
  await expect(f.locator('.reader-swipe')).toBeVisible();
  await snap(f, 'dars-surish-390');
  await f.locator('.reader-next').tap();
  await expect(f.locator('.reader-counter')).toHaveText(/^2 \//);
  await expect(f.locator('.reader-swipe')).toHaveCount(0);
  await touch.close();
  // kompyuter: yo'nalish tugmalari va klaviatura fokusi
  await b.setViewportSize({ width: 1440, height: 900 });
  await b.locator('.reader-heading h1').click();
  await b.keyboard.press('ArrowLeft');
  await expect(counter).toHaveText(/^2 \//);
  await b.keyboard.press('ArrowRight');
  await expect(counter).toHaveText(/^3 \//);
  await next.focus();
  await expect(next).toBeFocused();
  await b.keyboard.press('Enter');
  await expect(counter).toHaveText(/^4 \//);

  // [74] ro'yxat faqat dars oxirida; belgilar serverga ketmaydi; taklif alohida va ixtiyoriy
  const idea = b.locator('.idea-check');
  await expect(idea).toHaveCount(0);
  await b.setViewportSize({ width: 390, height: 844 });
  await b.locator('.reader-picker select').selectOption({ index: 0 });
  const last = (await b.locator('.reader-picker option').count()) - 1;
  await b.locator('.reader-picker select').selectOption(String(last));
  await expect(idea.locator('summary')).toBeVisible();
  // yig'ilgan ro'yxat oxirgi slaydni siqmaydi
  const slide = async () => (await b.locator('.focus-reader iframe').first().boundingBox())!.height;
  await expect.poll(slide).toBeGreaterThan(350);
  await snap(b, 'goya-yigilgan-390');
  await idea.locator('summary').click();
  await expect(idea.getByRole('checkbox')).toHaveCount(5);
  await expect(next).toBeDisabled();
  await expect(idea.locator('.idea-offer')).toContainText('40 000');
  await snap(b, 'goya-royxat-390');
  const sent: string[] = [];
  b.on('request', (r) => r.method() === 'POST' && sent.push(r.postData() || ''));
  for (const box of await idea.getByRole('checkbox').all()) await box.check();
  await idea.locator('.idea-offer').getByRole('button').first().click();
  const offer = b.locator('#xizmat-goya-fikr.is-target');
  await expect(offer).toContainText('40 000');
  await offer.click();
  await expect(b.getByRole('dialog')).toContainText('Biznes g‘oyasi bo‘yicha fikr');
  await snap(b, 'goya-buyurtma-390');
  expect(sent.join()).not.toMatch(/idea|goya/);
  expect((await call(b, '/api/services')).json.orders).toEqual([]);
  // taklif olinmasa ham keyingi dars ochiq
  await openAt(b, 'lesson/m10');
  await expect(next).toBeEnabled({ timeout: 30_000 });
  await u.ctx.close();
});

test('24 band: buyurtma puli bir joyda — narx, qisman to‘lov, qoldiq, xaridga o‘tish va qaytish; kechikkanlar filtri', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  await openAll(page, 'band.pul');
  const ok = async (p: Page, url: string, body: object) => {
    const r = await call(p, url, 'POST', body);
    expect(r.status, r.text).toBe(200);
    return r.json as Record<string, any>;
  };
  const u = await newcomer(browser, 'Tolovchi');
  const b = u.page;
  const uk = u.id.replace(/[^A-Za-z0-9_-]/g, '_');
  const { id } = await ok(b, '/api/services', {
    scope: 'me',
    input: {
      op: 'order',
      kind: 'dizayn',
      title: 'Sinov afishasi',
      text: 'Bitta afisha, faqat sinov uchun yozilgan matn.',
      vol: { qty: 1, unit: 'dona' },
    },
  });
  await openAt(b, 'services/mine/' + id);
  const card = b.locator('.svc-order').first();
  await expect(card).toContainText('Hali kelishilmagan');
  await expect(card).toContainText('Xarid hali yaratilmagan');

  // [57] javob muddati o'tgan ish: kutgan vaqti va kechikkani alohida yoziladi
  await owner((c) =>
    c.query(
      `update documents set data = jsonb_set(data, array['serviceOrders', $1, $2, 'at'], to_jsonb($3::bigint))
        where collection = 'site' and id = 'root'`,
      [uk, id, Date.now() - 6 * 86400_000],
    ),
  );
  await page.goto('/#ishlar');
  await page.reload();
  const late = page.locator('[data-late="reply-late"]');
  await expect(late.locator('em')).not.toHaveText('0');
  await late.click();
  await expect(late).toHaveAttribute('aria-pressed', 'true');
  const row = page.locator('.dk-row').filter({ hasText: 'Sinov afishasi' });
  await expect(row.locator('.dk-late')).toContainText(/kut/);
  await expect(row.locator('.dk-late')).toContainText(/o‘tdi|o‘tgan/);
  await expect(page.locator('[data-late="hand-late"]')).toBeVisible();
  await expect(page.locator('[data-late="stuck"] em')).toHaveText('0');
  await snap(page, 'admin-kechikkan');

  // narx kelishiladi → xarid ochiladi → 40 000 tushadi
  await ok(page, '/api/services', {
    scope: 'admin',
    input: {
      op: 'total',
      uk,
      id,
      total: 100_000,
      was: null,
      ready: new Date(Date.now() + 9 * 86400_000).toISOString().slice(0, 10),
      time: '18:00',
      fixes: 1,
    },
  });
  await openAt(b, 'services/mine/' + id);
  await snap(b, 'buyurtma-taklif-390');
  await ok(b, '/api/services', { scope: 'me', input: { op: 'agree', id, total: 100_000 } });
  await ok(page, '/api/services', {
    scope: 'admin',
    input: { op: 'stage', uk, id, to: 'accepted', was: 'new' },
  });
  await openAt(b, 'services/mine/' + id);
  await expect(card).toContainText('Xarid «To‘lash» bosilganda ochiladi');
  const got = await ok(b, '/api/pay', { op: 'open', kind: 'service', product: uk + '/' + id });
  const now = new Date(Date.now() + 5 * 3600_000 - 60_000).toISOString();
  const at = { date: now.slice(0, 10), time: now.slice(11, 16) };
  const buy = got.purchase.id as string;
  await ok(b, '/api/pay', {
    op: 'claim',
    id: buy,
    payer: 'Tolovchi Sinovov',
    amount: 40_000,
    opNo: '',
    ...at,
  });
  const claims = (await call(page, '/api/finance')).json.claims as {
    id: string;
    v: number;
    purchase: string;
  }[];
  const c = claims.find((x) => x.purchase === buy)!;
  await ok(page, '/api/finance', {
    op: 'approve',
    id: c.id,
    v: c.v,
    amount: 40_000,
    opRef: 'AFISHA-1',
    checked: true,
    ...at,
  });
  await openAt(b, 'services/mine/' + id);
  await expect(card.locator('[data-money="gross"]')).toContainText('40 000');
  await expect(card.locator('[data-money="gross"]')).toContainText('Qisman to‘langan');
  await expect(card.locator('[data-money="rest"]')).toContainText('60 000');
  await card.locator('[data-money="next"]').scrollIntoViewIfNeeded();
  await snap(b, 'buyurtma-puli-390');
  await card.getByRole('link', { name: /Xaridni ochish/ }).click();
  await expect(b).toHaveURL(new RegExp('#xaridlar/' + buy));
  await expect(b.locator('.px-item.is-focus')).toContainText('60 000');
  await b.locator('.px-item.is-focus a[href^="#services/mine/"]').click();
  await expect(b).toHaveURL(new RegExp('#services/mine/' + id));
  // begona odam: na buyurtma, na xarid
  const x = await newcomer(browser, 'Begona');
  const foreign = await call(x.page, '/api/services');
  expect(foreign.text).not.toContain('Sinov afishasi');
  expect((await call(x.page, '/api/pay?my=1')).text).not.toContain(buy);
  await openAt(x.page, 'xaridlar/' + buy);
  await expect(x.page.locator('main')).not.toContainText('Sinov afishasi');
  await openAt(x.page, 'services/mine/' + id);
  await expect(x.page.locator('main')).not.toContainText('Sinov afishasi');
  await x.ctx.close();
  await u.ctx.close();
});

test('24 band: o‘zgargan ekranlar 360, 390, 768 va 1440 px da uch tilda va olti dizaynda sig‘adi', async ({
  browser,
  page,
}) => {
  test.setTimeout(240_000);
  await openAll(page, 'band.keng');
  const bad: string[] = [];
  const W = [360, 390, 768, 1440];
  for (const [i, lang] of ['uz', 'en', 'ru'].entries()) {
    await look(page, lang, i % 2 ? 'dark' : 'light');
    for (const hash of [
      'admin/services',
      'admin/usage',
      'ishlar',
      'ishlar/bozor/savdolar',
      'ishlar/bozor/qoidalar',
    ]) {
      await openAt(page, hash);
      bad.push(...(await wideOf(page, `${lang} #${hash}`, W)));
    }
  }
  const u = await newcomer(browser, 'Kenglik');
  const skins = ['asl', 'daftar', 'voxel', 'notebook', 'comic', 'campus'];
  for (const [i, skin] of skins.entries()) {
    expect((await call(u.page, '/api/skin', 'PUT', { skin })).status).toBe(200);
    const lang = ['uz', 'en', 'ru'][i % 3];
    await look(u.page, lang, i % 2 ? 'dark' : 'light');
    for (const hash of ['profile', 'services', 'grantlar', 'ariza', 'courses', 'bozor/qoidalar']) {
      await openAt(u.page, hash);
      bad.push(...(await wideOf(u.page, `${skin}/${lang} #${hash}`, W)));
      if (hash === 'profile' || hash === 'services') {
        await u.page.setViewportSize({ width: 390, height: 844 });
        if (SHOTS) await u.page.waitForTimeout(600); // yon menyu yopilib bo'lsin
        await snap(u.page, `dizayn-${skin}-${lang}-${hash}`);
      }
    }
  }
  await u.ctx.close();
  expect(bad).toEqual([]);
});
