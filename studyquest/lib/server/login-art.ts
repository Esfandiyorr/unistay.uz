import 'server-only';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { isLoginDesign, type LoginDesign } from '../login-design';
import type { Actor } from '../types';
import {
  BUILTIN_SCENES,
  LOGIN_LAYOUTS,
  LOGIN_MODES,
  nextTurn,
  pickScene,
  type LoginLayout,
  type LoginMode,
  type LoginPicture,
  type LoginScene,
} from '../login-art';
import { MEDIA_KEY, mediaUrl } from '../illustrations';
import { administrator, check } from './auth';
import { dropMedia, makeImage, openImage, putMedia, type OpenImage } from './media-files';
import { siteGet, siteTransaction } from './site-content';

/* 🔑 Kirish oynasi rasmlari (server). site/loginArt = {mode, current, skip: {<id>: true}, items: {<id>: yozuv}}:
   mode — administrator tanlagani (fixed) yoki navbat bilan (day, week, month); skip — navbatga qo'shilmaydigan
   rasmlar. Rasm fayllari — umumiy omborda (media-files.ts): turi baytlaridan tekshiriladi, WebP'ga qayta yoziladi,
   EXIF va joylashuv ma'lumoti qolmaydi. O'zgartirish — faqat administrator; ko'rish — hamma (kirishdan oldin). */
const PATH = 'loginArt';
export const MAX_PICTURES = 20;

type Item = {
  id: string;
  name: string;
  key: string;
  small: string;
  thumb: string;
  smallW: number;
  w: number;
  h: number;
  layout: LoginLayout;
  wall: string;
  calm: boolean;
  at: number;
  by: string;
};
type Stored = {
  design?: LoginDesign;
  mode?: LoginMode;
  current?: string;
  skip?: Record<string, true | null>;
  items?: Record<string, Item | null>;
};

function read(s: Stored | null) {
  const pictures: LoginPicture[] = BUILTIN_SCENES.map((b) => ({
    ...b,
    name: b.name[0],
    builtin: true,
    rotate: !s?.skip?.[b.id],
    at: 0,
    by: '',
  }));
  const own = Object.values(s?.items || {})
    .filter((x): x is Item => !!x?.id && MEDIA_KEY.test(x.key))
    .sort((a, b) => a.at - b.at);
  for (const x of own)
    pictures.push({
      id: x.id,
      name: x.name,
      src: mediaUrl(x.key),
      small: mediaUrl(x.small),
      smallW: x.smallW,
      w: x.w,
      h: x.h,
      layout: x.layout,
      wall: x.wall,
      calm: x.calm,
      builtin: false,
      rotate: !s?.skip?.[x.id],
      at: x.at,
      by: x.by,
    });
  const mode: LoginMode = s?.mode && LOGIN_MODES.includes(s.mode) ? s.mode : 'fixed';
  return { pictures, mode, current: s?.current || pictures[0].id };
}

/** Hamma uchun: hozir ko'rinadigan rasm (nomi va kim qo'ygani berilmaydi). */
export async function loginScene(now = Date.now()): Promise<LoginScene> {
  const saved = await siteGet<Stored>(PATH);
  const { pictures, mode, current } = read(saved);
  const { id, src, small, smallW, w, h, layout, wall, calm } = pickScene(
    pictures,
    mode,
    current,
    now,
  );
  return {
    ...(isLoginDesign(saved?.design) ? { design: saved.design } : {}),
    id,
    src,
    ...(small ? { small, smallW } : {}),
    w,
    h,
    layout,
    wall,
    calm,
  };
}

export type LoginArtView = {
  design: LoginDesign | null;
  mode: LoginMode;
  /** hozir ko'rinayotgan rasm */
  shown: string;
  /** keyingi almashish vaqti (navbat bilan bo'lsa) */
  next: number;
  max: number;
  pictures: LoginPicture[];
};
const view = (s: Stored | null, now: number): LoginArtView => {
  const { pictures, mode, current } = read(s);
  return {
    design: isLoginDesign(s?.design) ? s.design : null,
    mode,
    shown: pickScene(pictures, mode, current, now).id,
    next: mode === 'fixed' || pictures.filter((x) => x.rotate).length < 2 ? 0 : nextTurn(mode, now),
    max: MAX_PICTURES,
    pictures,
  };
};
export async function loginArtAdmin(a: Actor, now = Date.now()) {
  administrator(a);
  return view(await siteGet<Stored>(PATH), now);
}

/** Yozuv turadigan chap tomon: o'rtacha rangining och tusi va u tinchmi (deyarli bir tekis va och). */
export async function leftSide(img: OpenImage) {
  const n = 24;
  const px = await sharp(img.bytes)
    .extract({ left: 0, top: 0, width: Math.max(1, Math.round(img.w * 0.34)), height: img.h })
    .flatten({ background: '#ffffff' })
    .resize(n, n, { fit: 'fill' })
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer();
  const ch = px.length / (n * n);
  const sum = [0, 0, 0];
  const light: number[] = [];
  for (let i = 0; i < n * n; i++) {
    const rgb = [0, 1, 2].map((c) => px[i * ch + (ch < 3 ? 0 : c)]);
    rgb.forEach((v, c) => (sum[c] += v));
    light.push(luminance(rgb));
  }
  const mean = sum.map((v) => v / (n * n));
  const avg = light.reduce((x, y) => x + y, 0) / light.length;
  const spread = Math.sqrt(light.reduce((x, y) => x + (y - avg) ** 2, 0) / light.length);
  // yozuv o'qilishi uchun rang och bo'lguncha oqlanadi
  let wall = mean;
  for (let k = 0.05; luminance(wall) < 0.83 && k <= 1; k += 0.05)
    wall = mean.map((v) => v + (255 - v) * k);
  return {
    wall: '#' + wall.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''),
    calm: spread < 0.09 && Math.min(...light) > 0.45,
  };
}
const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const nameInput = z.string().trim().min(1, 'Rasmga nom bering.').max(80);
const metaInput = z.object({ name: nameInput, layout: z.enum(LOGIN_LAYOUTS) }).strict();
/** Yangi rasm: ro'yxat oxiriga qo'shiladi. Ko'rinadigan rasm o'zgarmaydi — uni administrator alohida tanlaydi. */
export async function addLoginPicture(a: Actor, raw: unknown, bytes: Buffer, now = Date.now()) {
  administrator(a);
  const meta = metaInput.parse(raw);
  const room = (s: Stored | null) =>
    check(
      Object.values(s?.items || {}).filter(Boolean).length < MAX_PICTURES,
      400,
      `Ko‘pi bilan ${MAX_PICTURES} ta rasm saqlanadi. Keraksizini o‘chiring.`,
    );
  room(await siteGet<Stored>(PATH));
  const open = await openImage(bytes, { min: 1000 });
  const [img, side] = await Promise.all([
    makeImage(open, { main: 2200, small: 1000 }),
    leftSide(open),
  ]);
  const keys: string[] = [];
  try {
    for (const b of [img.main, img.small, img.thumb]) keys.push(await putMedia(b));
    const id = 'k' + now.toString(36) + crypto.randomBytes(3).toString('hex');
    const s = await siteTransaction<Stored>(PATH, (cur) => {
      room(cur);
      const item: Item = {
        id,
        ...meta,
        ...side,
        key: keys[0],
        small: keys[1],
        thumb: keys[2],
        smallW: img.smallW,
        w: img.w,
        h: img.h,
        at: now,
        by: (a.name || a.id).slice(0, 60),
      };
      return { ...(cur || {}), items: { ...(cur?.items || {}), [id]: item } };
    });
    return view(s, now);
  } catch (e) {
    await dropMedia(keys);
    throw e;
  }
}

const id = z.string().regex(/^[a-z0-9_-]{2,60}$/i);
const opInput = z.discriminatedUnion('op', [
  z
    .object({ op: z.literal('design'), design: z.custom<LoginDesign>(isLoginDesign).nullable() })
    .strict(),
  z.object({ op: z.literal('mode'), mode: z.enum(LOGIN_MODES) }).strict(),
  z.object({ op: z.literal('show'), id }).strict(),
  z.object({ op: z.literal('rotate'), id, on: z.boolean() }).strict(),
  z
    .object({
      op: z.literal('update'),
      id,
      name: nameInput.optional(),
      layout: z.enum(LOGIN_LAYOUTS).optional(),
    })
    .strict(),
  z.object({ op: z.literal('delete'), id }).strict(),
]);
/** Administrator: qaysi rasm ko'rinishi, navbat, nomi va joylashuvi, o'chirish (tayyor rasm o'chirilmaydi). */
export async function manageLoginArt(a: Actor, raw: unknown, now = Date.now()) {
  administrator(a);
  const p = opInput.parse(raw);
  let gone: string[] = [];
  const s = await siteTransaction<Stored>(PATH, (cur) => {
    gone = [];
    const now_ = read(cur);
    const next: Stored = { ...(cur || {}) };
    // Keep the administrator's existing background and rotation when switching layouts.
    if (p.op === 'design') {
      if (p.design === null) delete next.design;
      else next.design = p.design;
      return next;
    }
    if (p.op === 'mode') {
      // navbatdan qo'lda tanlashga qaytganda hozir ko'rinib turgan rasm qoladi
      if (p.mode === 'fixed' && now_.mode !== 'fixed')
        next.current = pickScene(now_.pictures, now_.mode, now_.current, now).id;
      next.mode = p.mode;
      return next;
    }
    const x = now_.pictures.find((i) => i.id === p.id);
    check(x, 404, 'Rasm topilmadi.');
    if (p.op === 'show') return { ...next, mode: 'fixed', current: p.id };
    const skip = { ...(cur?.skip || {}) };
    if (p.op === 'rotate') {
      if (p.on) delete skip[p.id];
      else {
        check(
          now_.pictures.some((i) => i.rotate && i.id !== p.id),
          400,
          'Navbatda kamida bitta rasm qolsin.',
        );
        skip[p.id] = true;
      }
      return { ...next, skip };
    }
    const item = cur?.items?.[p.id];
    check(item, 400, 'Saytning tayyor rasmini o‘zgartirib yoki o‘chirib bo‘lmaydi.');
    const items = { ...cur!.items };
    if (p.op === 'update')
      items[p.id] = {
        ...item!,
        ...(p.name ? { name: p.name } : {}),
        ...(p.layout ? { layout: p.layout } : {}),
      };
    else {
      delete items[p.id];
      delete skip[p.id];
      gone = [item!.key, item!.small, item!.thumb];
      if (next.current === p.id) delete next.current;
      // navbatda boshqa rasm qolmagan bo'lsa — tayyor rasm qaytadi
      if (!read({ ...next, items, skip }).pictures.some((i) => i.rotate))
        delete skip[BUILTIN_SCENES[0].id];
    }
    return { ...next, items, skip };
  });
  // yozuv o'chgandan keyin: fayl qolib ketsa ham sahifa buzilmaydi
  await dropMedia(gone);
  return view(s, now);
}
