'use client';
import { useEffect, useState } from 'react';
import { ArrowRight, LibraryBig, Lock } from 'lucide-react';
import { useApp } from './provider';
import { LIBRARY_KIND, type LibraryItem } from '@/lib/library';
import { tr } from '@/lib/points';
import type { Vars } from '@/lib/cms/runtime';

/* 📎 Kurs va dars yonida: kutubxonadagi aynan shu kursga (yoki darsga) biriktirilgan materiallar. Biriktirishni
   administrator kutubxonada qiladi (kurs va mavzu maydoni). Material bo'lmasa yoki o'qib bo'lmasa — hech narsa
   chiqmaydi: bu qo'shimcha tavsiya, darsning o'zi emas. Bitta kurs uchun so'rov bir marta yuboriladi. */
const SHOWN = 4;
const cache = new Map<string, Promise<LibraryItem[]>>();

export function CourseBooks({ course, lesson }: { course: string; lesson?: string }) {
  const { data, lang, request } = useApp();
  const L = (uz: string, en: string, ru: string, key?: string, vars?: Vars) =>
    tr(lang, uz, en, ru, key, vars);
  const [all, setAll] = useState<LibraryItem[]>([]);
  const uid = data?.user?.id || '';
  const shut = !!data?.user?.closed?.includes('library');
  useEffect(() => {
    if (shut) return;
    let live = true;
    const key = uid + '|' + course;
    let load = cache.get(key);
    if (!load) {
      load = request('/api/platform?view=library&course=' + encodeURIComponent(course)).then(
        async (r) => {
          if (!r.ok) throw new Error(String(r.status));
          return ((await r.json()) as { items: LibraryItem[] }).items;
        },
      );
      cache.set(key, load);
      load.catch(() => cache.delete(key));
    }
    load.then((v) => live && setAll(v)).catch(() => {});
    return () => {
      live = false;
    };
  }, [request, uid, course, shut]);
  const list = shut ? [] : all.filter((x) => !lesson || x.lesson === lesson);
  if (!list.length) return null;
  const i = lang === 'en' ? 1 : lang === 'ru' ? 2 : 0;
  return (
    <section className="cx-books" aria-labelledby="cx-books-h" data-testid="course-books">
      <h2 id="cx-books-h">
        <LibraryBig size={19} aria-hidden="true" />
        {lesson
          ? L(
              'Shu darsga mos materiallar',
              'Materials for this lesson',
              'Материалы к этому уроку',
              'courses.lesson-books.title',
            )
          : L(
              'Kutubxonadan shu kursga',
              'From the library for this course',
              'Из библиотеки к этому курсу',
              'courses.course-books.title',
            )}
      </h2>
      <ul>
        {list.slice(0, SHOWN).map((x) => (
          <li key={x.id}>
            <a href={'#library/' + x.id}>
              <span>
                <b>{x.h}</b>
                <small>{LIBRARY_KIND[x.kind].name[i]}</small>
              </span>
              {x.locked ? (
                <Lock size={16} aria-hidden="true" />
              ) : (
                <ArrowRight size={16} aria-hidden="true" />
              )}
            </a>
          </li>
        ))}
      </ul>
      {list.length > SHOWN && (
        <a className="cx-books-all" href="#library">
          {L('Yana {n} ta', '{n} more', 'Ещё {n}', 'courses.more-books.label', {
            n: list.length - SHOWN,
          })}
        </a>
      )}
    </section>
  );
}
