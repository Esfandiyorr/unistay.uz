'use client';
import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';
import { DEFAULT_SCENE, isScene, type LoginScene } from '@/lib/login-art';
import { safeMode } from './cms/live';

/* 🔑 Kirish oynasida hozir qaysi rasm turishi. Oxirgi ko'ringani shu qurilmada saqlanadi — keyingi ochishda darhol
   chiqadi va yangisi fonda tekshiriladi. Birinchi tashrifda qisqa vaqt (WAIT_MS) server javobi kutiladi: rasm ko'z
   oldida almashib ketmasin. Server javob bermasa yoki rasm ochilmasa — saytning tayyor rasmi. */
const CACHE = 'sq-login-art',
  WAIT_MS = 1200;
let scene: LoginScene | null = null;
let asked = false;
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
function show(next: LoginScene) {
  if (scene && JSON.stringify(scene) === JSON.stringify(next)) return;
  scene = next;
  listeners.forEach((f) => f());
}
const forget = () => {
  try {
    localStorage.removeItem(CACHE);
  } catch {}
};
const typing = () =>
  [...document.querySelectorAll<HTMLInputElement>('.la-page input')].some((x) => x.value);
async function load() {
  if (safeMode()) return show(DEFAULT_SCENE);
  try {
    const kept = JSON.parse(localStorage.getItem(CACHE) || 'null');
    if (isScene(kept)) show(kept);
  } catch {}
  const late = setTimeout(() => scene || show(DEFAULT_SCENE), WAIT_MS);
  const v = await fetch('/api/site/login-art', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  clearTimeout(late);
  if (!isScene(v)) return void (scene || show(DEFAULT_SCENE));
  // Odam yoza boshlagan bo'lsa, butun sahifa almashmaydi: yangi dizayn keyingi ochilishda chiqadi.
  if (!scene || scene.design === v.design || !typing()) show(v);
  try {
    localStorage.setItem(CACHE, JSON.stringify(v));
  } catch {}
}
/** Rasm fayli ochilmadi — tayyor rasm. */
export function dropLoginScene() {
  forget();
  show(DEFAULT_SCENE);
}
/** Administrator o'zgartirgandan keyin: keyingi ochilishda serverdan qayta so'raladi. */
export function resetLoginScene() {
  forget();
  scene = null;
  asked = false;
}
type Own = Pick<LoginScene, 'words' | 'logo'>;
/** Boshqaruvdagi namuna: saqlangan yozuv va logotip shu yerdan beriladi (sahifaning o'zida — serverdan). */
export const LoginOwn = createContext<Own | null>(null);
export function useLoginOwn(): Own {
  const given = useContext(LoginOwn);
  const live = useSyncExternalStore(
    subscribe,
    () => scene,
    () => null,
  );
  return given || live || {};
}
export function useLoginScene(preview = false) {
  useEffect(() => {
    if (preview || asked) return;
    asked = true;
    void load();
  }, [preview]);
  return useSyncExternalStore(
    subscribe,
    () => scene,
    () => null,
  );
}
