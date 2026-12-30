import { NextRequest } from 'next/server';
import { staffActor } from '@/lib/server/auth';
import { requireModule } from '@/lib/server/admin/gate';
import { ok, route } from '@/lib/server/unistay/route';
import { usageView } from '@/lib/server/usage';
import { notReady, shopView } from '@/lib/server/shop-stats';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* 📈 11: «Foydalanish statistikasi» — faqat administrator. GET ?days=7|30|90 — jamlangan sonlar va xarid bosqichlari;
   ?view=ready — sotuvga tayyor bo'lmagan mahsulotlar va sababi. */
export const GET = route(async (req: NextRequest) => {
  requireModule('usage-stats');
  const a = await staffActor(req);
  const q = req.nextUrl.searchParams;
  if (q.get('view') === 'ready') return ok({ list: await notReady(a) });
  const days = Number(q.get('days') || 30);
  const [usage, shop] = await Promise.all([usageView(a, days), shopView(a, days)]);
  return ok({ ...usage, shop });
});
