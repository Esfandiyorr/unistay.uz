import { NextRequest } from 'next/server';
import { lifeAct, lifeInput, lifeOn, lifePlan, lifeView } from '@/lib/server/life';
import { ModuleDisabled } from '@/lib/server/unistay/mode';
import { jsonBody, ok, route } from '@/lib/server/unistay/route';
import { sessionActor } from '@/lib/server/unistay/sessions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* 🎯 23: shaxsiy reja (modul «life-ai», faqat mustaqil rejim). Kimligi faqat seansdan, javob keshlanmaydi.
     GET            — o'z rejalarim, arxiv ro'yxati va ochiq bo'limlar havolasi
     GET ?plan=<id> — arxivdagi bitta rejam
     POST {op, …}   — lib/server/life.ts lifeInput; javobi — yangilangan ro'yxat */
const open = () => {
  if (!lifeOn()) throw new ModuleDisabled('life-ai');
};
export const GET = route(async (req: NextRequest) => {
  open();
  const a = await sessionActor(req);
  const plan = req.nextUrl.searchParams.get('plan');
  return ok(plan ? await lifePlan(a, plan) : await lifeView(a));
});
export const POST = route(async (req: NextRequest) => {
  open();
  const a = await sessionActor(req);
  return ok(await lifeAct(a, await jsonBody(req, lifeInput)));
});
