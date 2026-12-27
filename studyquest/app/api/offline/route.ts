import { NextRequest } from 'next/server';
import { ModuleDisabled } from '@/lib/server/unistay/mode';
import { jsonBody, noStore, ok, route } from '@/lib/server/unistay/route';
import { sessionActor } from '@/lib/server/unistay/sessions';
import {
  offlineHome,
  offlineInput,
  offlineItem,
  offlineOn,
  offlinePack,
  permitCourse,
  syncOps,
} from '@/lib/server/offline';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* 📥 24: internetsiz dars (modul «offline», faqat mustaqil rejim). Kimligi faqat seansdan; javob umumiy keshga
   tushmaydi (no-store) — nusxani brauzer shu hisobga bog'lab o'zi saqlaydi.
     GET ?have=m1,m2                  — saqlash mumkin bo'lgan darslar, telefondagi nusxalar holati, oxirgi joylar
     GET ?lesson=m1                   — dars mazmunining ro'yxati (hajm, versiya, bo'laklar)
     GET ?lesson=m1&ver=…&item=t0     — bitta bo'lak
     POST {op: 'sync', user, device, ops} — telefondagi amallar; har biri bir marta hisoblanadi
     POST {op: 'permit', course, allow}   — kurs egasi yoki administrator: saqlashga ruxsat */
const open = () => {
  if (!offlineOn()) throw new ModuleDisabled('offline');
};
export const GET = route(async (req: NextRequest) => {
  open();
  const a = await sessionActor(req);
  const q = req.nextUrl.searchParams,
    lesson = q.get('lesson');
  if (!lesson) return ok(await offlineHome(a, (q.get('have') || '').split(',')));
  const item = q.get('item');
  if (!item) return ok(await offlinePack(a, lesson));
  const f = await offlineItem(a, lesson, q.get('ver') || '', item);
  return new Response(new Uint8Array(f.body), {
    headers: { ...noStore, 'Content-Type': f.type, 'X-Content-Type-Options': 'nosniff' },
  });
});
export const POST = route(async (req: NextRequest) => {
  open();
  const a = await sessionActor(req);
  const p = await jsonBody(req, offlineInput, 200_000);
  return ok(p.op === 'permit' ? await permitCourse(a, p.course, p.allow) : await syncOps(a, p));
});
