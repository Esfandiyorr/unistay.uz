import { NextRequest } from 'next/server';
import { check } from '@/lib/server/auth';
import {
  roadDeskInput,
  roadmapDesk,
  roadmapDeskAct,
  roadmapOne,
  roadmapPeople,
  roadmapsOn,
} from '@/lib/server/roadmaps';
import { ModuleDisabled } from '@/lib/server/unistay/mode';
import { ok, route } from '@/lib/server/unistay/route';
import { sessionActor } from '@/lib/server/unistay/sessions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* 🗺 Yo'l xaritalari — administrator yoki «roadmap» vakolati, ikki bosqichli kirish bilan.
     GET            — so'rovlar, qoralamalar va yuborilganlar
     GET ?id=<xarita> — bittasi: talab, biriktirilgan CV nusxasi va xarita (jurnalga yoziladi)
     GET ?q=<ism>   — odam qidirish (so'rovsiz yuborish uchun)
     POST {op: start | save | send | recall | refuse | drop} */
const open = () => {
  if (!roadmapsOn()) throw new ModuleDisabled('roadmaps');
};
export const GET = route(async (req: NextRequest) => {
  open();
  const a = await sessionActor(req);
  const s = req.nextUrl.searchParams;
  const id = s.get('id');
  const q = s.get('q');
  return ok(
    id
      ? await roadmapOne(a, id.slice(0, 60))
      : q !== null
        ? await roadmapPeople(a, q)
        : await roadmapDesk(a),
  );
});
const LIMIT = 100_000;
export const POST = route(async (req: NextRequest) => {
  open();
  const a = await sessionActor(req);
  const text = await req.text();
  check(text.length <= LIMIT, 413, 'So‘rov juda katta.');
  return ok(await roadmapDeskAct(a, roadDeskInput.parse(JSON.parse(text || '{}'))));
});
