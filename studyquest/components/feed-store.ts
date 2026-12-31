'use client';
import { useCallback, useEffect, useState } from 'react';
import { useApp } from './provider';

/* 📥 Kirgan odamning shaxsiy ma'lumoti (masalan, GET /api/learn): bir sahifada bir necha joy ishlatadi — bitta so'rov
   va qisqa kesh. Xato bo'lsa oldingi holat qoladi va failed = true (chaqiruvchi «Ma'lumot olinmadi» deydi). Boshqa
   hisobga o'tilganda eski odamning ma'lumoti ko'rinmaydi.
   Yangilash uzilib, ekranda eski holat qolsa — sahifa buni bildirmaydi, shuning uchun so'rov o'zi yana yuboriladi (ko'pi
   bilan uch marta). Eski holat bo'lmasa takrorlanmaydi: u yerda «Ma'lumot olinmadi» va «Qayta urinish» turadi.
   perVisit — ma'lumotni ishlatadigan sahifadan chiqilsa, kesh va yo'ldagi so'rov eskiradi: odam boshqa bo'limda ish
   qilib tez (yoki sekin internetda) qaytsa ham eski holatni ko'rmaydi. Kesh faqat bitta ochilish ichida umumiy. */
const AGAIN = [1_500, 5_000, 15_000];
export function feedStore<T>(url: string, ttl: number, perVisit = false) {
  type Cache = { uid: string; at: number; v: T };
  let cache: Cache | null = null;
  let pending: { uid: string; job: Promise<void> } | null = null;
  const listeners = new Set<(v: T) => void>();
  const troubles = new Set<(failed: boolean) => void>();
  let tries = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let again: (() => Promise<void>) | undefined;

  /** enabled = false — so'rov yuborilmaydi (bo'lim yopiq). */
  function useFeed(enabled = true) {
    const { data, request } = useApp();
    const uid = (enabled && data?.user?.id) || '';
    const [feed, setFeed] = useState<T | null>(cache && cache.uid === uid ? cache.v : null);
    const [failed, setFailed] = useState(false);
    const reload = useCallback(
      async (force = true) => {
        if (!uid) return;
        if (!force && cache?.uid === uid && Date.now() - cache.at < ttl) return setFeed(cache.v);
        if (pending?.uid !== uid) {
          const mine = { uid, job: Promise.resolve() };
          pending = mine;
          mine.job = (async () => {
            let ok = false,
              refused = false;
            try {
              const r = await request(url);
              // ruxsat yo'q yoki bo'lim yopiq — takrorlashdan foyda yo'q
              refused = r.status >= 400 && r.status < 500 && r.status !== 429;
              if (!r.ok) return;
              const v = (await r.json()) as T;
              // shu orada boshqa hisobga kirilgan bo'lsa — kechikkan javob tashlab yuboriladi
              if (pending !== mine) return;
              cache = { uid, at: Date.now(), v };
              for (const f of listeners) f(v);
              ok = true;
            } catch {
              // tarmoq yoki server xatosi — oldingi holat qoladi
            } finally {
              if (pending === mine) {
                pending = null;
                clearTimeout(timer);
                if (ok) tries = 0;
                else if (!refused && cache?.uid === uid && tries < AGAIN.length)
                  timer = setTimeout(() => {
                    if (listeners.size && cache?.uid === uid) void again?.();
                  }, AGAIN[tries++]);
                for (const f of troubles) f(!ok);
              }
            }
          })();
        }
        await pending?.job;
      },
      [uid, request],
    );
    useEffect(() => {
      listeners.add(setFeed);
      troubles.add(setFailed);
      again = reload;
      tries = 0;
      void reload(false);
      return () => {
        listeners.delete(setFeed);
        troubles.delete(setFailed);
        if (!perVisit || listeners.size) return;
        stale();
        pending = null;
      };
    }, [reload]);
    return { feed: uid && cache?.uid === uid ? feed : null, failed, reload };
  }
  /** Keshdagi holatni joyida yangilaydi (masalan, dars sahifasi joyni saqlagach). */
  function patch(uid: string, change: (v: T) => T | null) {
    const v = cache?.uid === uid ? change(cache.v) : null;
    if (!cache || !v) return;
    cache = { ...cache, v };
    for (const f of listeners) f(v);
  }
  /** Ma'lumot o'zgardi: keyingi ko'rsatishda kesh kutilmasdan qayta so'raladi. */
  function stale() {
    if (cache) cache = { ...cache, at: 0 };
  }
  return { useFeed, patch, stale };
}
