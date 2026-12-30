'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { LogIn, UserPlus } from 'lucide-react';
import { useApp } from './provider';
import { navigate } from './nav';
import { Button } from './ui/button';
import { tr } from '@/lib/points';
import {
  isEntry,
  keepReturn,
  LOGIN_HASH,
  SIGNUP_HASH,
  takePick,
  type EntryMode,
} from '@/lib/return-to';

/* 🚪 Kirish eshigi: qaysi forma ochiladi (kirish yoki ro'yxatdan o'tish) va undan keyin qayerga qaytiladi. */

/** Ro'yxatdan o'tish shu saytda ochiqmi (mustaqil rejim, modul «signup»). */
export const useSignupOn = () => {
  const { data, standalone } = useApp();
  return standalone && !!data?.enabledModules?.includes('signup');
};
/** Oynani ochish. want — qaytish manzili (aytilmasa — hozirgi sahifa). */
export function useEnter() {
  const { data, setLogin } = useApp();
  const signup = useSignupOn();
  return (mode: EntryMode = 'login', want?: string) => {
    const here = location.hash.slice(1);
    // manzil o'zgarishida provider hozirgi sahifani eslab qoladi; bu yerda aniqroq joy aytilsa — o'sha
    if (want === undefined || want === here) {
      if (mode === 'signup' && signup) return navigate(SIGNUP_HASH);
      if (data?.mode === 'demo') return navigate(LOGIN_HASH);
      return setLogin(true);
    }
    if (data?.mode !== 'demo' && data?.mode !== 'standalone') return setLogin(true);
    if (!isEntry(here)) keepReturn(want, true);
    navigate(mode === 'signup' && signup ? SIGNUP_HASH : LOGIN_HASH);
  };
}
/** Mehmonga: ro'yxatdan o'tish (asosiy) va kirish. Ro'yxat yopiq bo'lsa — avvalgi bitta tugma. */
export function EntryButtons({ want, single }: { want?: string; single?: ReactNode }) {
  const { lang } = useApp();
  const enter = useEnter();
  if (!useSignupOn())
    return (
      <Button onClick={() => enter('login', want)}>
        {single ||
          tr(
            lang,
            'Kirish yoki ro‘yxatdan o‘tish',
            'Sign in or register',
            'Войти или зарегистрироваться',
            'courses.sign-in-register.button',
          )}
      </Button>
    );
  return (
    <>
      <Button onClick={() => enter('signup', want)}>
        <UserPlus size={17} aria-hidden="true" />
        {tr(
          lang,
          'Ro‘yxatdan o‘tish',
          'Sign up',
          'Зарегистрироваться',
          'login.sign-up-entry.button',
        )}
      </Button>
      <Button variant="outline" onClick={() => enter('login', want)}>
        <LogIn size={17} aria-hidden="true" />
        {tr(lang, 'Kirish', 'Log in', 'Войти', 'login.log-in-entry.button')}
      </Button>
    </>
  );
}
/** 🛒 Odam aynan shu mahsulotni tanlab hisobga kirdimi: sahifa buni bir marta eslatadi. */
export function usePicked(hash: string, ready = true) {
  const [picked, setPicked] = useState(false);
  useEffect(() => {
    if (ready && takePick(hash)) setPicked(true);
  }, [hash, ready]);
  return picked;
}
