import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../lib/types';
import {
  BUILTIN_SCENES,
  DEFAULT_SCENE,
  isScene,
  nextTurn,
  pickScene,
  turnOf,
  type LoginPicture,
} from '../lib/login-art';
import {
  addLoginPicture,
  loginArtAdmin,
  loginScene,
  manageLoginArt,
  MAX_PICTURES,
  setLoginLogo,
} from '../lib/server/login-art';
import { readMedia } from '../lib/server/illustrations';
import { resetSiteMemory } from '../lib/server/site-content';
import {
  loginArt,
  loginStickers,
  loginDesigns,
  loginWords,
  LOGIN_LOOKS,
  LOGIN_TITLE_MAX,
  stickerPath,
  type LoginDesign,
} from '../lib/login-design';
import { WORDMARK, WORDMARK_DARK } from '../lib/wordmark';

/* 🔑 Kirish oynasi rasmlari: tanlash, navbat (kun, hafta, oy — Toshkent), yuklash, ruxsat. Rasmlar — sinov uchun
   yasalgan, hisoblar o'ylab topilgan. */
beforeAll(() => {
  process.env.STUDYQUEST_DEMO = 'true';
});
beforeEach(() => resetSiteMemory());
const who = (role: string) =>
  ({ id: 'sinov_' + role, uid: role, role, name: 'Sinov' }) as unknown as Actor;
const admin = who('admin');
const pub = (f: string) => path.join(__dirname, '..', 'public', f);
const flat = (background: string, width = 1600, height = 900) =>
  sharp({ create: { width, height, channels: 3, background } })
    .png()
    .toBuffer();
/** Rang-barang rasm: katta oq va to'q kataklar. */
const noisy = async () => {
  const cell = await flat('#1d2b3a', 200, 180);
  return sharp({ create: { width: 1600, height: 900, channels: 3, background: '#ffffff' } })
    .composite([0, 2, 4].map((k) => ({ input: cell, left: (k % 4) * 200, top: k * 180 })))
    .png()
    .toBuffer();
};
/** Yozuv rangi (#252238) va fon orasidagi kontrast. */
const contrast = (hex: string) => {
  const lum = (h: string) => {
    const [r, g, b] = [1, 3, 5]
      .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  return (lum(hex) + 0.05) / (lum('#252238') + 0.05);
};
const at = (s: string) => Date.parse(s + '+05:00');

describe('tayyor rasmlar va logotip', () => {
  it('har bir tayyor rasm fayli bor, o‘lchami yozilganidek va yozuv tomoni o‘qiladi', async () => {
    expect(BUILTIN_SCENES.length).toBeGreaterThanOrEqual(3);
    expect(BUILTIN_SCENES[0]).toMatchObject(DEFAULT_SCENE);
    for (const x of BUILTIN_SCENES) {
      const m = await sharp(pub(x.src)).metadata();
      expect([m.width, m.height], x.id).toEqual([x.w, x.h]);
      expect(isScene(x), x.id).toBe(true);
      expect(contrast(x.wall), x.id).toBeGreaterThan(7);
    }
  });
  it('logotip manzilidagi belgi fayl mazmuniga mos: fayl o‘zgarsa, brauzer eskisini ko‘rsatmaydi', () => {
    for (const url of [WORDMARK, WORDMARK_DARK]) {
      const [file, v] = url.split('?v=');
      expect(existsSync(pub(file))).toBe(true);
      expect(v).toBe(
        createHash('sha1')
          .update(readFileSync(pub(file)))
          .digest('hex')
          .slice(0, 8),
      );
    }
  });
});

describe('navbat (Toshkent vaqti)', () => {
  it('kun yarim tunda, hafta dushanbada, oy birinchi kunida almashadi', () => {
    const night = at('2026-12-31T23:59:59');
    expect(turnOf('day', night + 1000)).toBe(turnOf('day', night) + 1);
    expect(turnOf('month', night + 1000)).toBe(turnOf('month', night) + 1);
    // 2026-12-28 — dushanba
    const sunday = at('2026-12-27T23:59:59');
    expect(turnOf('week', sunday + 1000)).toBe(turnOf('week', sunday) + 1);
    expect(turnOf('week', at('2026-12-28T00:00:00'))).toBe(
      turnOf('week', at('2027-01-03T23:00:00')),
    );
    const t = at('2026-12-30T15:00:00');
    expect(nextTurn('day', t)).toBe(at('2026-12-31T00:00:00'));
    expect(nextTurn('week', t)).toBe(at('2027-01-04T00:00:00'));
    expect(nextTurn('month', t)).toBe(at('2027-01-01T00:00:00'));
  });
  it('navbatdagi rasmlar ketma-ket chiqadi, belgilanmagani chiqmaydi', () => {
    const list = ['a', 'b', 'c'].map(
      (id) => ({ ...DEFAULT_SCENE, id, rotate: id !== 'b' }) as LoginPicture,
    );
    const t = at('2026-12-28T10:00:00');
    const seen = [0, 1, 2, 3].map((d) => pickScene(list, 'day', 'b', t + d * 86_400_000).id);
    expect(new Set(seen)).toEqual(new Set(['a', 'c']));
    expect(seen[0]).toBe(seen[2]);
    expect(seen[0]).not.toBe(seen[1]);
    expect(pickScene(list, 'fixed', 'b', t).id).toBe('b');
    expect(pickScene(list, 'fixed', 'yo‘q', t).id).toBe('a');
  });
  it('qurilma xotirasidan kelgan begona manzil qabul qilinmaydi', () => {
    for (const src of ['https://yomon.uz/a.webp', '//yomon.uz/a', '/api/accounts', 'javascript:1'])
      expect(isScene({ ...DEFAULT_SCENE, src }), src).toBe(false);
    expect(isScene({ ...DEFAULT_SCENE, wall: 'url(x)' })).toBe(false);
    expect(isScene(null)).toBe(false);
  });
});

describe('administrator', () => {
  it('boshqa rol ro‘yxatni ko‘rmaydi va o‘zgartira olmaydi', async () => {
    for (const role of ['student', 'teacher', 'moderator', 'assistant']) {
      await expect(loginArtAdmin(who(role))).rejects.toMatchObject({ status: 403 });
      await expect(manageLoginArt(who(role), { op: 'mode', mode: 'day' })).rejects.toMatchObject({
        status: 403,
      });
      await expect(
        addLoginPicture(who(role), { name: 'x', layout: 'full' }, await flat('#eee')),
      ).rejects.toMatchObject({ status: 403 });
    }
    expect((await loginScene()).id).toBe('xona');
  });
  it('tayyor rasmni qo‘yadi; ommaga nomi va kim qo‘ygani chiqmaydi', async () => {
    const v = await manageLoginArt(admin, { op: 'show', id: 'bahor' });
    expect(v).toMatchObject({ mode: 'fixed', shown: 'bahor', next: 0 });
    const s = await loginScene();
    expect(s.id).toBe('bahor');
    expect(Object.keys(s).sort()).toEqual(['calm', 'h', 'id', 'layout', 'src', 'w', 'wall']);
    await expect(manageLoginArt(admin, { op: 'show', id: 'yoq-rasm' })).rejects.toMatchObject({
      status: 404,
    });
    await expect(manageLoginArt(admin, { op: 'delete', id: 'bahor' })).rejects.toMatchObject({
      status: 400,
    });
  });
  it('yuklash: tur va o‘lcham tekshiriladi, yozuv tomoni o‘lchanadi, o‘chirilsa fayl ham ketadi', async () => {
    await expect(
      addLoginPicture(admin, { name: 'Kichik', layout: 'full' }, await flat('#eee', 600, 400)),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      addLoginPicture(admin, { name: 'Matn', layout: 'full' }, Buffer.from('<svg onload=1>')),
    ).rejects.toThrow();
    await expect(
      addLoginPicture(admin, { name: '  ', layout: 'full' }, await flat('#eee')),
    ).rejects.toThrow();
    // to'q rangli rasm: fon yozuv o'qiladigan darajada oqlanadi; tinch
    let v = await addLoginPicture(admin, { name: 'To‘q', layout: 'side' }, await flat('#203050'));
    const dark = v.pictures.at(-1)!;
    expect(dark).toMatchObject({ builtin: false, layout: 'side', name: 'To‘q', w: 1600, h: 900 });
    expect(contrast(dark.wall)).toBeGreaterThan(7);
    expect(v.shown).toBe('xona'); // o'zi chiqib qolmaydi
    v = await addLoginPicture(admin, { name: 'Och', layout: 'full' }, await flat('#f8efe8'));
    expect(v.pictures.at(-1)).toMatchObject({ calm: true, wall: '#f8efe8' });
    v = await addLoginPicture(admin, { name: 'Gavjum', layout: 'full' }, await noisy());
    expect(v.pictures.at(-1)!.calm).toBe(false);
    v = await manageLoginArt(admin, { op: 'show', id: dark.id });
    expect((await loginScene()).src).toBe(dark.src);
    const key = dark.src.split('/').pop()!;
    expect(await readMedia(key)).toBeTruthy();
    v = await manageLoginArt(admin, { op: 'update', id: dark.id, name: 'Yangi', layout: 'full' });
    expect(v.pictures.find((x) => x.id === dark.id)).toMatchObject({
      name: 'Yangi',
      layout: 'full',
    });
    v = await manageLoginArt(admin, { op: 'delete', id: dark.id });
    expect(v.shown).toBe('xona');
    expect(await readMedia(key)).toBeFalsy();
    expect(v.max).toBe(MAX_PICTURES);
  });
  it('navbat: oxirgi rasmni chiqarib bo‘lmaydi; qo‘lda tanlashga qaytganda ko‘rinib turgani qoladi', async () => {
    const t = at('2026-12-28T10:00:00');
    let v = await manageLoginArt(admin, { op: 'mode', mode: 'day' }, t);
    expect(v.next).toBe(at('2026-12-29T00:00:00'));
    const shown = v.shown;
    expect((await loginScene(t + 86_400_000)).id).not.toBe(shown);
    v = await manageLoginArt(admin, { op: 'mode', mode: 'fixed' }, t);
    expect(v.shown).toBe(shown);
    for (const x of BUILTIN_SCENES.slice(1))
      v = await manageLoginArt(admin, { op: 'rotate', id: x.id, on: false }, t);
    v = await manageLoginArt(admin, { op: 'mode', mode: 'week' }, t);
    expect(v).toMatchObject({ shown: 'xona', next: 0 });
    await expect(
      manageLoginArt(admin, { op: 'rotate', id: 'xona', on: false }, t),
    ).rejects.toMatchObject({ status: 400 });
  });
});

describe('kirish dizaynlari', () => {
  it('faqat administrator tanlaydi, asl fon va almashish tartibi saqlanadi', async () => {
    const now = at('2026-12-28T08:00:00');
    const before = await manageLoginArt(admin, { op: 'mode', mode: 'week' }, now);
    const design = (value: unknown) => ({ op: 'design', design: value });
    for (const role of ['teacher', 'student', 'moderator', 'assistant'])
      await expect(manageLoginArt(who(role), design('voxel'))).rejects.toMatchObject({
        status: 403,
      });
    expect((await loginScene(now)).design).toBeUndefined();
    for (const id of Object.keys(loginDesigns) as LoginDesign[]) {
      const view = await manageLoginArt(admin, design(id), now);
      expect(view).toMatchObject({ design: id, shown: before.shown, mode: 'week' });
      const scene = await loginScene(now);
      expect(isScene(scene)).toBe(true);
      expect(scene.design).toBe(id);
      expect(existsSync(pub(loginArt(id)))).toBe(true);
      for (const icon of loginStickers[id])
        expect(existsSync(pub(stickerPath(id, icon)))).toBe(true);
      const cover = await sharp(pub('/legacy/fayllar/auth-covers/' + id + '.webp')).metadata();
      expect([cover.width, cover.height]).toEqual([480, 300]);
    }
    for (const bad of ['unknown', '__proto__', '/not-a-design', 42]) {
      expect(isScene({ ...DEFAULT_SCENE, design: bad })).toBe(false);
      await expect(manageLoginArt(admin, design(bad))).rejects.toThrow();
    }
    expect((await loginScene(now)).design).toBe('campus');
    expect(await manageLoginArt(admin, design(null), now)).toEqual(before);
  });
});

describe('kirish oynasining yozuvlari va logotipi', () => {
  const none = { uz: '', en: '', ru: '' };
  const clear = (width = 800, height = 400) =>
    sharp({ create: { width, height, channels: 4, background: '#00000000' } })
      .composite([
        {
          input: { create: { width: 300, height: 100, channels: 4, background: '#0b5' } },
          left: 200,
          top: 150,
        },
      ])
      .png()
      .toBuffer();
  const key = (src: string) => src.replace('/api/site/img/', '');

  it('yozuv faqat o‘z ko‘rinishida chiqadi, bo‘sh saqlansa tayyoriga qaytadi', async () => {
    for (const look of LOGIN_LOOKS)
      for (const t of [...loginWords[look].title, ...loginWords[look].text])
        expect(t.length).toBeGreaterThan(3);
    const before = await loginScene();
    const op = {
      op: 'words',
      look: 'comic',
      title: { ...none, uz: '  Yangi\n yozuv ' },
      text: none,
    };
    for (const role of ['teacher', 'student', 'moderator', 'assistant'])
      await expect(manageLoginArt(who(role), op)).rejects.toMatchObject({ status: 403 });
    expect((await manageLoginArt(admin, op)).words).toEqual({
      comic: { title: { ...none, uz: 'Yangi yozuv' } },
    });
    expect(await loginScene()).toEqual(before);
    await manageLoginArt(admin, { op: 'design', design: 'comic' });
    const scene = await loginScene();
    expect(scene.words?.title?.uz).toBe('Yangi yozuv');
    expect(isScene(scene)).toBe(true);
    await manageLoginArt(admin, { op: 'design', design: 'voxel' });
    expect((await loginScene()).words).toBeUndefined();
    for (const bad of [
      { ...op, look: 'boshqa' },
      { ...op, look: '__proto__' },
      { ...op, title: { uz: 'x' } },
      { ...op, title: { ...none, uz: 'x'.repeat(LOGIN_TITLE_MAX + 1) } },
    ])
      await expect(manageLoginArt(admin, bad)).rejects.toThrow();
    expect((await manageLoginArt(admin, { ...op, title: none })).words).toEqual({});
    await manageLoginArt(admin, { op: 'design', design: null });
    expect(await loginScene()).toEqual(before);
  });

  it('logotip: shaffof cheti qirqiladi, almashganda eski fayl o‘chadi, qaytarsa bo‘ladi', async () => {
    const before = await loginScene();
    await expect(setLoginLogo(who('moderator'), 'light', await clear())).rejects.toMatchObject({
      status: 403,
    });
    await expect(setLoginLogo(admin, 'dark', await clear())).rejects.toMatchObject({ status: 400 });
    await expect(setLoginLogo(admin, 'boshqa', await clear())).rejects.toThrow();
    await expect(setLoginLogo(admin, 'light', await flat('#fff', 120, 60))).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      setLoginLogo(admin, 'light', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')),
    ).rejects.toMatchObject({ status: 400 });
    const first = (await setLoginLogo(admin, 'light', await clear())).logo!.src;
    const meta = await sharp((await readMedia(key(first)))!.bytes).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', 300, 100]);
    const scene = await loginScene();
    expect(scene.logo).toEqual({ src: first });
    expect(isScene(scene)).toBe(true);
    expect(isScene({ ...scene, logo: { src: 'https://boshqa.uz/a.png' } })).toBe(false);
    const second = (await setLoginLogo(admin, 'light', await flat('#fff', 600, 300))).logo!.src;
    expect(await readMedia(key(first))).toBeNull();
    const both = (await setLoginLogo(admin, 'dark', await clear())).logo!;
    expect(both.src).toBe(second);
    expect((await manageLoginArt(admin, { op: 'logo-off', kind: 'dark' })).logo).toEqual({
      src: second,
    });
    expect(await readMedia(key(both.dark!))).toBeNull();
    expect((await manageLoginArt(admin, { op: 'logo-off', kind: 'light' })).logo).toBeNull();
    expect(await readMedia(key(second))).toBeNull();
    expect(await loginScene()).toEqual(before);
  });

  it('butunlay shaffof rasm logotip bo‘lmaydi', async () => {
    const empty = await sharp({
      create: { width: 400, height: 200, channels: 4, background: '#00000000' },
    })
      .png()
      .toBuffer();
    await expect(setLoginLogo(admin, 'light', empty)).rejects.toMatchObject({ status: 400 });
  });
});
