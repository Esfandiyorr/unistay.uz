import type { NextRequest } from 'next/server';
import { check } from '@/lib/server/auth';
import { marketOn, PIC_BYTES, putPics } from '@/lib/server/market';
import { ModuleDisabled } from '@/lib/server/unistay/mode';
import { ok, route } from '@/lib/server/unistay/route';
import { sessionActor } from '@/lib/server/unistay/sessions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* 🖼 20: e'lon rasmini yuklash. Tana — faylning o'zi; ?sample=1 — raqamli mahsulot namunasi (rasm yoki PDF, belgi
   bosiladi). Rasm qayta yoziladi: joylashuv ma'lumoti qolmaydi, asl fayl saqlanmaydi. */
export const POST = route(async (req: NextRequest) => {
  if (!marketOn()) throw new ModuleDisabled('marketplace');
  const a = await sessionActor(req);
  const length = Number(req.headers.get('content-length') || 0);
  check(length > 0, 411, 'Fayl hajmi noma’lum.');
  check(length <= PIC_BYTES, 413, 'Fayl 10 MB dan katta.');
  const body = Buffer.from(await req.arrayBuffer());
  check(body.length <= PIC_BYTES, 413, 'Fayl 10 MB dan katta.');
  return ok({ pics: await putPics(a, body, req.nextUrl.searchParams.get('sample') === '1') });
});
