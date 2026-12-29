import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { staffActor, administrator, check, sameOrigin } from '@/lib/server/auth';
import { failure } from '@/lib/server/http';
import { jsonBody } from '@/lib/server/unistay/route';
import { MAX_UPLOAD } from '@/lib/server/media-files';
import {
  addLoginPicture,
  loginArtAdmin,
  loginScene,
  manageLoginArt,
  setLoginLogo,
} from '@/lib/server/login-art';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* 🔑 Kirish oynasi rasmi (lib/server/login-art.ts). GET — hozir ko'rinadigan rasm (hammaga, kirishdan oldin);
   GET ?royxat=1, POST {op: design | mode | show | rotate | update | delete | words | logo-off} va PUT (multipart: file, name,
   layout yoki file, logo = light | dark) — faqat administrator. */
const noStore = { 'Cache-Control': 'private, no-store', Vary: 'Cookie, Authorization' };

export async function GET(req: NextRequest) {
  try {
    if (req.nextUrl.searchParams.has('royxat'))
      return NextResponse.json(await loginArtAdmin(await staffActor(req)), { headers: noStore });
    return NextResponse.json(await loginScene(), {
      headers: noStore,
    });
  } catch (e) {
    return failure(e, req);
  }
}

export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    const a = await staffActor(req);
    return NextResponse.json(await manageLoginArt(a, await jsonBody(req, z.unknown(), 6_000)), {
      headers: noStore,
    });
  } catch (e) {
    return failure(e, req);
  }
}

export async function PUT(req: NextRequest) {
  try {
    sameOrigin(req);
    check(
      Number(req.headers.get('content-length') || 0) <= MAX_UPLOAD + 64_000,
      413,
      'Rasm 4 MB dan oshmasin.',
    );
    const a = await staffActor(req);
    administrator(a);
    const form = await req.formData();
    const file = form.get('file');
    check(file instanceof File && file.size > 0, 400, 'Rasm tanlang.');
    check((file as File).size <= MAX_UPLOAD, 413, 'Rasm 4 MB dan oshmasin.');
    const bytes = Buffer.from(await (file as File).arrayBuffer());
    return NextResponse.json(
      form.has('logo')
        ? await setLoginLogo(a, form.get('logo'), bytes)
        : await addLoginPicture(
            a,
            { name: String(form.get('name') || ''), layout: String(form.get('layout') || 'full') },
            bytes,
          ),
      { headers: noStore },
    );
  } catch (e) {
    return failure(e, req);
  }
}
