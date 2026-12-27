'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import * as core from '../../public/offline-core.js';
import { useApp } from '../provider';
import { useShownSkin } from '../skin';
import { Sheet } from '../admin/kit';
import { Button } from '../ui/button';
import { setLeaveGuard } from './leave';
import { USED } from './mount';
import { reload, reset, syncNow, useOffline, useOfflineWords } from './store';
import { cmsVersion, subscribeCms } from '@/lib/cms/runtime';
import { offlineWords } from '@/lib/offline-text';
import { tr } from '@/lib/points';
import type { Lang } from '@/lib/types';

/* 📥 24: fonda ishlaydi. Kim kirganini telefondagi omborga yozadi (boshqa hisobning nusxalari o'chadi), internet
   qaytganda navbatni yuboradi va ruxsatni yangilaydi, chiqishdan oldin yuborilmagan ishni ko'rsatadi. */
type Left = { tests: number; marks: number; drafts: number };
export function OfflineAgent() {
  const { data, lang, dark, standalone } = useApp();
  const { on } = useOffline();
  const { L } = useOfflineWords();
  const skin = useShownSkin();
  const cms = useSyncExternalStore(subscribeCms, cmsVersion, () => 0);
  const uid = data?.user?.id || '';
  const known = !!data && standalone;
  const [left, setLeft] = useState<Left | null>(null);
  const [busy, setBusy] = useState(false);
  const answer = useRef<(v: boolean) => void>(() => {});

  useEffect(() => {
    if (!known || !core.supported()) return;
    let live = true;
    const off = core.onChange(() => void reload());
    const go = () => void (navigator.onLine && syncNow());
    void (async () => {
      reset(on ? uid : '');
      if (!on) {
        // bo'lim o'chirilgan: nusxalar tozalanadi, yuborilmagan ish qoladi
        await core.wipe();
        localStorage.removeItem(USED);
        return;
      }
      await core.setOwner(uid || null);
      if (!live || !uid) return;
      await reload();
      go();
    })().catch(() => {});
    if (on && uid) window.addEventListener('online', go);
    return () => {
      live = false;
      off();
      window.removeEventListener('online', go);
    };
  }, [known, on, uid]);

  useEffect(() => {
    if (!on || !uid || !core.supported()) return;
    const texts = Object.fromEntries(
      (['uz', 'en', 'ru'] as Lang[]).map((l) => [
        l,
        offlineWords((uz, en, ru, key, vars) => tr(l, uz, en, ru, key, vars)),
      ]),
    );
    void core.setMeta('texts', texts).catch(() => {});
    void core.setMeta('look', { lang, dark, skin }).catch(() => {});
  }, [on, uid, lang, dark, skin, cms]);

  useEffect(() => {
    if (!on || !uid || !core.supported()) return;
    setLeaveGuard(async () => {
      const v = await core.unsent(uid);
      if (!v.tests && !v.marks && !v.drafts) return true;
      setLeft(v);
      return new Promise<boolean>((yes) => (answer.current = yes));
    });
    return () => setLeaveGuard(null);
  }, [on, uid]);

  if (!left) return null;
  const close = (v: boolean) => {
    setLeft(null);
    answer.current(v);
  };
  const send = async () => {
    setBusy(true);
    await syncNow();
    const v = await core.unsent(uid).catch(() => left);
    setBusy(false);
    if (!v.tests && !v.marks && !v.drafts) close(true);
    else setLeft(v);
  };
  return (
    <Sheet
      title={L(
        'Yuborilmagan ish bor',
        'Some work is not sent yet',
        'Есть неотправленная работа',
        'offline.leave.title',
      )}
      closeLabel={L('Yopish', 'Close', 'Закрыть', 'offline.close.aria')}
      onClose={() => close(false)}
    >
      <div className="of-leave">
        <ul>
          {!!left.tests && (
            <li>
              {L(
                'Tayyor mashqlar: {n}',
                'Finished exercises: {n}',
                'Готовые упражнения: {n}',
                'offline.leave-tests.text',
                { n: left.tests },
              )}
            </li>
          )}
          {!!left.marks && (
            <li>
              {L(
                'O‘qilgan joy va sahifalar: {n} ta yozuv',
                'Reading progress: {n} records',
                'Прогресс чтения: записей {n}',
                'offline.leave-marks.text',
                { n: left.marks },
              )}
            </li>
          )}
          {!!left.drafts && (
            <li>
              {L(
                'Tugallanmagan mashqlar: {n}. Chiqsangiz, ular o‘chadi.',
                'Unfinished exercises: {n}. They are deleted if you sign out.',
                'Незавершённые упражнения: {n}. При выходе они удалятся.',
                'offline.leave-drafts.text',
                { n: left.drafts },
              )}
            </li>
          )}
        </ul>
        <p>
          {L(
            'Chiqsangiz, saqlangan darslar telefondan o‘chadi. Yuborilmagan tayyor ish telefonda qoladi va faqat shu hisobga qayta kirganda yuboriladi.',
            'If you sign out, saved lessons are removed from this device. Finished work that is not sent stays here and is sent only when you sign in to this account again.',
            'При выходе сохранённые уроки удалятся с устройства. Готовая неотправленная работа останется и отправится, только когда вы снова войдёте в этот аккаунт.',
            'offline.leave.text',
          )}
        </p>
        <div className="of-actions">
          {!!(left.tests || left.marks) && (
            <Button disabled={busy} onClick={() => void send()}>
              {busy
                ? L('Yuborilmoqda…', 'Sending…', 'Отправляется…', 'offline.sending.button')
                : L(
                    'Avval yuborish',
                    'Send first',
                    'Сначала отправить',
                    'offline.send-first.button',
                  )}
            </Button>
          )}
          <Button variant="outline" onClick={() => close(true)}>
            {L('Baribir chiqish', 'Sign out anyway', 'Всё равно выйти', 'offline.leave.button')}
          </Button>
          <Button variant="ghost" onClick={() => close(false)}>
            {L('Bekor qilish', 'Cancel', 'Отмена', 'offline.cancel.button')}
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
