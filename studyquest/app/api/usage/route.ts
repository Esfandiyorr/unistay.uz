import { NextRequest } from 'next/server';
import { countUsage, guestEvents, usageCounted, usageInput } from '@/lib/server/usage';
import { ApiError } from '@/lib/server/auth';
import { requireModule } from '@/lib/server/admin/gate';
import { jsonBody, ok, route } from '@/lib/server/unistay/route';
import { clientIp, hit, requireNotLimited, sessionActor } from '@/lib/server/unistay/sessions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* 📈 11: brauzerdan jamlangan hisobga qo'shish (modul «usage-stats», faqat mustaqil rejim).
     POST { e: [[yo'l, bosqich, turi], …] } — kimligi yozilmaydi. Mehmon faqat «shop» yo'lini (tashrif, mahsulotni ko'rish)
     sanata oladi; uning IP manzili faqat xotiradagi cheklov uchun ishlatiladi, saqlanmaydi. */
export const POST = route(async (req: NextRequest) => {
  requireModule('usage-stats');
  const { e } = await jsonBody(req, usageInput, 2_000);
  const a = await sessionActor(req).catch((x) => {
    if (x instanceof ApiError && x.status === 401 && guestEvents(e)) return null;
    throw x;
  });
  if (!a) {
    const ip = clientIp(req);
    requireNotLimited(['usageGuest', ip]);
    hit('usageGuest', ip);
    await countUsage(e);
    return ok();
  }
  requireNotLimited(['usage', a.id]);
  hit('usage', a.id);
  if (usageCounted(a)) await countUsage(e);
  return ok();
});
