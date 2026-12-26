import 'server-only';
import sharp from 'sharp';
import { MARKET, PIC } from '../../market';
import type { Actor } from '../../types';
import { ApiError, check } from '../auth';
import { buildPreview } from '../commerce/preview';
import { openImage } from '../media-files';
import { query } from '../unistay/db';
import { antivirusScan, FileRejected, inspectFile } from '../unistay/file-check';
import { fileStore } from '../unistay/files';
import { hit, requireNotLimited } from '../unistay/sessions';
import { BLOCKED, isModerator, LIVE, requireSeller } from './common';

/* 🖼 E'lon rasmlari. Rasm har doim qayta yoziladi (WebP): EXIF va GPS qolmaydi, yuklangan asl fayl saqlanmaydi.
   Raqamli mahsulotda hamma rasm va PDF — himoyalangan namuna: kichraytiriladi va belgi bosiladi (lib/server/commerce/
   preview.ts). Asl fayl diskka umuman yozilmaydi, shuning uchun uni hech qanday havola bilan ochib bo'lmaydi. */
const PLAIN = 'market';
const SAMPLE = 'market-sample';
const SIDE = 1280;
const ORPHAN_MS = 24 * 3600_000;
const MAX_FILES = MARKET.pics * (MARKET.active + MARKET.drafts);
/** Namuna uchun PDF; rasm chegarasi — 4 MB (media-files.ts). */
export const PIC_BYTES = 10 * 1024 * 1024;

type Pic = { id: string; purpose: string; created_at: Date };
const ownPics = (uid: string) =>
  query<Pic>(
    `select id, purpose, created_at from files
      where owner_id = $1 and purpose in ('${PLAIN}', '${SAMPLE}') and deleted_at is null`,
    [uid],
  );
/** Hech qaysi e'londa turmagan rasmlar o'chadi (keys berilsa — faqat shular). */
export async function dropUnusedPics(uid: string, keys?: string[], older = 0, now = Date.now()) {
  const mine = await ownPics(uid);
  const pool = mine.filter(
    (p) => (!keys || keys.includes(p.id)) && now - p.created_at.getTime() >= older,
  );
  if (!pool.length) return;
  const rows = await query<{ pics: string[] | null; pub: string[] | null }>(
    `select data->'pics' as pics, pub->'pics' as pub from market_items where owner_id = $1`,
    [uid],
  );
  const used = new Set(rows.flatMap((r) => [...(r.pics || []), ...(r.pub || [])]));
  for (const p of pool) if (!used.has(p.id)) await fileStore().remove(p.id);
}
/** Rasmlar shu odamniki bo'lsin; raqamli mahsulotda — faqat himoyalangan namuna. */
export async function requirePics(a: Actor, keys: string[], sample: boolean) {
  if (!keys.length) return;
  const mine = new Map((await ownPics(a.id)).map((p) => [p.id, p.purpose]));
  check(
    keys.every((k) => mine.has(k)),
    400,
    'Rasm topilmadi — uni qayta yuklang.',
  );
  check(
    !sample || keys.every((k) => mine.get(k) === SAMPLE),
    400,
    'Raqamli mahsulot rasmlarini qayta yuklang: ularga himoya belgisi qo‘yiladi.',
  );
}

/** Tana — rasm baytlari; raqamli mahsulotda PDF ham (bir nechta sahifa — bir nechta namuna). */
export async function putPics(a: Actor, bytes: Buffer, sample: boolean): Promise<string[]> {
  requireSeller(a);
  requireNotLimited(['marketPic', a.id]);
  hit('marketPic', a.id);
  check(bytes.length > 0, 400, 'Rasm tanlang.');
  const pdf = bytes.subarray(0, 5).toString('latin1') === '%PDF-';
  check(!pdf || sample, 400, 'PDF faqat raqamli mahsulot namunasi uchun. Bu yerga rasm yuklang.');
  await dropUnusedPics(a.id, undefined, ORPHAN_MS);
  check(
    (await ownPics(a.id)).length < MAX_FILES,
    409,
    `Rasmlar soni chegarasi — ${MAX_FILES} ta. Keraksiz qoralamani o‘chiring.`,
  );
  let out: Buffer[];
  try {
    const img = pdf ? null : await openImage(bytes, { min: 200 });
    if (pdf) inspectFile(bytes);
    if ((await antivirusScan(bytes)) === 'infected') throw new FileRejected('Zararli kod topildi.');
    if (sample) {
      const made = await buildPreview([
        { name: 'namuna', ext: pdf ? 'pdf' : 'png', bytes: async () => (img ? img.bytes : bytes) },
      ]);
      out = made.pages.map((p) => p.bytes);
    } else
      out = [
        await sharp(img!.bytes)
          .resize({ width: SIDE, height: SIDE, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82, effort: 4 })
          .toBuffer(),
      ];
  } catch (e) {
    if (e instanceof FileRejected) throw new ApiError(415, e.message, 'FILE_REJECTED');
    throw e;
  }
  const keys: string[] = [];
  for (const body of out)
    keys.push(
      (
        await fileStore().put({
          body,
          contentType: 'image/webp',
          purpose: sample ? SAMPLE : PLAIN,
          ownerId: a.id,
        })
      ).id,
    );
  return keys;
}

/** Rasmni kim ko'radi: egasi, moderator, saytdagi e'lonni ko'ra oladigan odam yoki shu e'lon bo'yicha suhbati borlar. */
export async function readPic(a: Actor, key: string): Promise<Buffer | null> {
  if (!PIC.test(key)) return null;
  const [f] = await query<{ owner_id: string | null }>(
    `select owner_id from files where id = $1 and purpose in ('${PLAIN}', '${SAMPLE}') and deleted_at is null`,
    [key],
  );
  if (!f?.owner_id) return null;
  if (f.owner_id !== a.id && !(await isModerator(a))) {
    const seen = await query(
      `select 1 from market_items i join users u on u.id = i.owner_id
        where i.owner_id = $1 and i.pub->'pics' ? $2 and i.place <> 'removed'
          and ((${LIVE()} and not ${BLOCKED('i.owner_id', '$3')})
            or exists (select 1 from market_chats h where h.item_id = i.id and h.buyer_id = $3))
        limit 1`,
      [f.owner_id, key, a.id],
    );
    if (!seen.length) return null;
  }
  return (await fileStore().get(key))?.body || null;
}
