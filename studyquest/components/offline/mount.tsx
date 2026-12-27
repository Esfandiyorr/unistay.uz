'use client';
import { useEffect, useState } from 'react';
import { useApp } from '../provider';
import { part } from '../part';

const OfflineAgent = part(() => import('./agent').then((m) => m.OfflineAgent));
/** Bo'lim o'chirilgandan keyin ham shu brauzerdagi nusxalar tozalanishi uchun: ombor ochilgani belgisi. */
export const USED = 'unistay-offline-used';
/** 📥 24: fon qismi faqat bo'lim yoqiq (yoki avval ishlatilgan) bo'lsa yuklanadi. */
export function OfflineMount() {
  const { data, standalone } = useApp();
  const on = standalone && !!data?.enabledModules?.includes('offline');
  const [used, setUsed] = useState(false);
  useEffect(() => {
    try {
      if (on) localStorage.setItem(USED, '1');
      setUsed(!!localStorage.getItem(USED));
    } catch {}
  }, [on]);
  return standalone && data && (on || used) ? <OfflineAgent /> : null;
}
