import { NextRequest } from 'next/server';
import { setLessonAccess } from '@/lib/server/course-assets';
import { openTrial } from '@/lib/server/unistay/course-files';
import { ok, route } from '@/lib/server/unistay/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/* 🎁 16.1: bepul sinov darsi — GET ?id=<dars>. Kirish, guruh, yozilish va to'lov talab qilinmaydi; faqat administrator
   tasdiqlagan dars va ilovalari qaytadi. Natija, ball va tarix yozilmaydi (modul «trial-lessons»).
   Tayyor taqdimotli namuna bo'lsa — faqat shu dars fayliga 15 daqiqalik ruxsat belgisi ham beriladi. */
export const GET = route(async (req: NextRequest) => {
  const lesson = await openTrial((req.nextUrl.searchParams.get('id') || '').slice(0, 80));
  const res = ok(lesson);
  return lesson.legacyFile ? setLessonAccess(res, lesson.id) : res;
});
