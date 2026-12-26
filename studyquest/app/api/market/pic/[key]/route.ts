import { NextRequest, NextResponse } from 'next/server';
import { ApiError } from '@/lib/server/auth';
import { marketOn, readPic } from '@/lib/server/market';
import { ModuleDisabled } from '@/lib/server/unistay/mode';
import { route } from '@/lib/server/unistay/route';
import { sessionActor } from '@/lib/server/unistay/sessions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* 🖼 20: e'lon rasmi — faqat kirgan odamga va faqat u ko'ra oladigan e'londan. Umumiy keshga tushmaydi; brauzerda bir
   soat turadi, e'lon saytdan olinsa shundan keyin ochilmaydi. */
export const GET = (req: NextRequest, { params }: { params: Promise<{ key: string }> }) =>
  route(async () => {
    if (!marketOn()) throw new ModuleDisabled('marketplace');
    const body = await readPic(await sessionActor(req), (await params).key);
    if (!body) throw new ApiError(404, 'Rasm topilmadi.');
    return new NextResponse(new Uint8Array(body), {
      headers: {
        'Content-Type': 'image/webp',
        'Content-Length': String(body.length),
        'Cache-Control': 'private, max-age=3600',
        Vary: 'Cookie',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  })(req);
