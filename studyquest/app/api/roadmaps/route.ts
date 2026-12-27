import { NextRequest } from 'next/server';
import { roadInput, roadmapAct, roadmapsMine, roadmapsOn } from '@/lib/server/roadmaps';
import { ModuleDisabled } from '@/lib/server/unistay/mode';
import { jsonBody, ok, route } from '@/lib/server/unistay/route';
import { sessionActor } from '@/lib/server/unistay/sessions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* 🗺 Yo'l xaritasi — odamning o'zi (modul «roadmaps»).
     GET            — so'rovim, menga yuborilganlar va biriktirsa bo'ladigan CV'larim
     POST {op: ask | withdraw | take | decline} */
const open = () => {
  if (!roadmapsOn()) throw new ModuleDisabled('roadmaps');
};
export const GET = route(async (req: NextRequest) => {
  open();
  return ok(await roadmapsMine(await sessionActor(req)));
});
export const POST = route(async (req: NextRequest) => {
  open();
  const a = await sessionActor(req);
  return ok(await roadmapAct(a, await jsonBody(req, roadInput)));
});
