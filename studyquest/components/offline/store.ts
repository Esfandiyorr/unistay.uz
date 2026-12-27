'use client';
import { useCallback, useMemo, useSyncExternalStore } from 'react';
import * as core from '../../public/offline-core.js';
import { useApp } from '../provider';
import { useL } from '../courses/parts';
import { offlineWords } from '@/lib/offline-text';
import type { OfflineHome, PartKind } from '@/lib/offline';
import type { Op, Pack } from '../../public/offline-core.js';

/* 📥 24: telefondagi darslar holati — hamma sahifaga bitta. Ma'lumot IndexedDB'da (public/offline-core.js); bu yerda
   uning ekranga chiqadigan nusxasi. Yuklash sahifadan chiqqanda ham davom etadi. */
export type Load = { got: number; total: number; error?: string; stop: () => void; on: boolean };
type State = {
  user: string;
  packs: Pack[];
  ops: Op[];
  home: OfflineHome | null;
  loads: Record<string, Load>;
  /** oxirgi yuborish xatosi kodi */
  error: string;
};
const empty: State = { user: '', packs: [], ops: [], home: null, loads: {}, error: '' };
let state = empty;
const subs = new Set<() => void>();
const set = (p: Partial<State>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export async function reload() {
  const user = state.user;
  if (!user) return;
  const [packs, ops] = await Promise.all([core.packsOf(user), core.opsOf(user)]);
  if (state.user === user) set({ packs, ops });
}
export function reset(user: string) {
  Object.values(state.loads).forEach((l) => l.stop());
  state = { ...empty, user };
  subs.forEach((f) => f());
}
export const setHome = (home: OfflineHome | null) => set({ home });
/** Avtomatik ham, tugma bilan ham shu: ruxsat yangilanadi, navbat yuboriladi. */
export async function syncNow() {
  const { user } = state;
  if (!user) return;
  try {
    await core.sync(user);
    set({ home: await core.refresh(user), error: '' });
  } catch (e) {
    const code = (e as { code?: string }).code || 'NET';
    set({ error: code });
    if (code === 'MODULE_DISABLED') await core.wipe();
  }
  await reload();
}
/** Ro'yxatda yo'q dars ochildi (masalan, kursga endi kirildi): ro'yxat bir daqiqada ko'pi bilan bir marta yangilanadi. */
let looked = 0;
export function lookAgain() {
  if (!navigator.onLine || Date.now() - looked < 60_000) return;
  looked = Date.now();
  void syncNow();
}
export async function start(lesson: string, parts: PartKind[]) {
  const { user } = state;
  if (!user || state.loads[lesson]?.on) return;
  const stop = new AbortController();
  const put = (l: Partial<Load>) =>
    state.user === user &&
    set({
      loads: {
        ...state.loads,
        [lesson]: {
          ...(state.loads[lesson] || { got: 0, total: 0 }),
          stop: () => stop.abort(),
          on: true,
          ...l,
        },
      },
    });
  put({ error: undefined });
  try {
    await core.savePack(user, lesson, parts, (got, total) => put({ got, total }), stop.signal);
    put({ on: false, error: undefined });
  } catch (e) {
    const x = e as { code?: string; message?: string };
    put({ on: false, error: x.code || 'NET' });
  }
  await reload();
}
export async function remove(lesson: string) {
  state.loads[lesson]?.stop();
  await core.removePack(state.user, lesson);
  const { [lesson]: _old, ...loads } = state.loads;
  set({ loads });
  await reload();
}

export function useOffline() {
  const { data, standalone } = useApp();
  const s = useSyncExternalStore(
    subscribe,
    () => state,
    () => empty,
  );
  const on = standalone && !!data?.enabledModules?.includes('offline');
  return { ...s, on, waiting: useMemo(() => core.waiting(s.ops), [s.ops]) };
}
export function useOfflineWords() {
  const L = useL();
  return useMemo(() => ({ L, W: offlineWords(L) }), [L]);
}
export const put = (text: string, v: Record<string, string | number | undefined>) =>
  text.replace(/\{(\w+)\}/g, (all, k: string) => String(v[k] ?? all));
/** Yuklash xatosi — oddiy tilda. */
export function useLoadError() {
  const L = useL();
  return useCallback(
    (code?: string) =>
      !code || code === 'STOP'
        ? ''
        : code === 'FULL'
          ? L(
              'Telefonda joy yetmadi. Oldingi nusxa joyida turibdi. Joy bo‘shatib, qayta urinib ko‘ring.',
              'Not enough space on this device. Your earlier copy is untouched. Free up some space and try again.',
              'На устройстве не хватило места. Прежняя копия на месте. Освободите место и попробуйте снова.',
              'offline.no-space.error',
            )
          : code === 'ONLINE' || code === 'MODULE_DISABLED'
            ? L(
                'Bu dars endi faqat onlayn ochiladi.',
                'This lesson is now online only.',
                'Этот урок теперь доступен только онлайн.',
                'offline.online-only.error',
              )
            : L(
                'Aloqa uzildi. Yuklangan qismi saqlandi, «Davom ettirish»ni bosing.',
                'The connection dropped. The downloaded part is kept; press “Continue”.',
                'Связь прервалась. Загруженная часть сохранена, нажмите «Продолжить».',
                'offline.cut-off.error',
              ),
    [L],
  );
}
