import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { check } from '@/lib/server/auth';
import {
  appealCase,
  chatInput,
  DEAL_STATES,
  dealInput,
  DESK_LISTS,
  deskCase,
  deskInput,
  listInput,
  marketChat,
  marketDeal,
  marketDeals,
  marketDesk,
  marketDo,
  marketItem,
  marketList,
  marketMine,
  marketOn,
  mineInput,
  myCase,
  myChat,
  myChats,
  myMarket,
  reportCase,
  reportsDesk,
  rulesDesk,
  termsPage,
} from '@/lib/server/market';
import { ModuleDisabled } from '@/lib/server/unistay/mode';
import { ok, route } from '@/lib/server/unistay/route';
import { sessionActor } from '@/lib/server/unistay/sessions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* 🛍 20: foydalanuvchilar bozori (modul «marketplace», faqat mustaqil rejim). Faqat kirgan odamga; kurs, guruh yoki
   Premium so'ralmaydi.
     GET                          — saytdagi e'lonlar (?q=&form=&cat=&area=&sort=&from=)
     GET ?id=                     — bitta e'lon
     GET ?view=mine | edit&id=    — o'z e'lonlarim | bittasi
     GET ?view=chats | chat&id=   — o'z suhbatlarim | bittasi (faqat ishtirokchisiga)
     GET ?view=desk | rules | case&id= | reports | report&id= | appeal&id=   — moderator (2FA bilan)
     POST {op: write | submit | withdraw | sold | archive | drop | copy | appeal}      — o'z e'lonim
     POST {op: say | seen | block | unblock | report}                                  — yozishma
     POST {op: rules | approve | reject | remove | judge | answer | lift}              — moderator
     GET ?view=deals(&id=&state=)  |  POST {op: dealOpen | dealEdit | dealHand | dealCancel} — savdo: faqat moliyaviy
                                    vakolatli administrator (2FA bilan)
   Kimligi faqat seansdan, huquq har so'rovda bazadan. Javoblar keshlanmaydi. */
const open = () => {
  if (!marketOn()) throw new ModuleDisabled('marketplace');
};
export const GET = route(async (req: NextRequest) => {
  open();
  const a = await sessionActor(req);
  const q = req.nextUrl.searchParams;
  const id = (q.get('id') || '').slice(0, 60);
  switch (q.get('view')) {
    case 'mine':
      return ok(await myMarket(a));
    case 'edit':
      return ok(await myCase(a, id));
    case 'chats':
      return ok(await myChats(a));
    case 'chat':
      return ok(await myChat(a, id));
    case 'desk':
      return ok(
        await marketDesk(
          a,
          z.enum(DESK_LISTS).catch('review').parse(q.get('list')),
          q.get('q') || '',
        ),
      );
    case 'deals':
      return ok(
        await marketDeals(
          a,
          id,
          z.enum(DEAL_STATES).or(z.literal('')).catch('').parse(q.get('state')),
        ),
      );
    case 'terms':
      return ok({ terms: await termsPage() });
    case 'rules':
      return ok(await rulesDesk(a));
    case 'case':
      return ok(await deskCase(a, id));
    case 'reports':
      return ok(await reportsDesk(a));
    case 'report':
      return ok(await reportCase(a, id));
    case 'appeal':
      return ok(await appealCase(a, id));
  }
  return ok(
    id ? await marketItem(a, id) : await marketList(a, listInput.parse(Object.fromEntries(q))),
  );
});

const TEXT_MAX = 20_000;
const ops = (s: { options: { shape: { op: { value: string } } }[] }) =>
  s.options.map((o) => o.shape.op.value);
const MINE = ops(mineInput),
  CHAT = ops(chatInput),
  DEAL = ops(dealInput);
export const POST = route(async (req: NextRequest) => {
  open();
  const a = await sessionActor(req);
  check(Number(req.headers.get('content-length') || 0) <= TEXT_MAX, 413, 'So‘rov juda katta.');
  const text = await req.text();
  check(text.length <= TEXT_MAX, 413, 'So‘rov juda katta.');
  const raw = z.looseObject({ op: z.string().max(20) }).parse(JSON.parse(text || '{}'));
  return ok(
    MINE.includes(raw.op)
      ? await marketMine(a, mineInput.parse(raw))
      : CHAT.includes(raw.op)
        ? await marketChat(a, chatInput.parse(raw))
        : DEAL.includes(raw.op)
          ? await marketDeal(a, dealInput.parse(raw))
          : await marketDo(a, deskInput.parse(raw)),
  );
});
