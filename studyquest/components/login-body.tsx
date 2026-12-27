'use client';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { tr } from '@/lib/points';
import { DEFAULT_SKIN } from '@/lib/skins';
import { LoginArt, Wordmark } from './cms/brand';
import { useCmsDesign } from './cms/live';
import { CmsSlot } from './cms/picture';
import { useApp } from './provider';

/** 'welcome' — taklif yoki e-pochta havolasi: sarlavha kirishdagidek, «hisobingizga kiring» yozuvisiz. */
export type LoginStep = 'login' | 'signup' | 'forgot' | 'mfa' | 'welcome';

/* 🔑 Kirish oynasining tuzilishi. Asl dizaynda — logotip, sarlavha va xona rasmi; boshqa dizaynlarda
   (yoki step berilmasa) avvalgi bitta ustun qoladi. */
export function LoginBody({
  step,
  brand,
  children,
}: {
  step?: LoginStep;
  brand: ReactNode;
  children: ReactNode;
}) {
  const { lang } = useApp();
  const design = useCmsDesign();
  if (!step || design !== DEFAULT_SKIN)
    return (
      <div className="la-column">
        <h1 className="la-brand">{brand}</h1>
        <LoginArt />
        {children}
      </div>
    );
  const title =
    step === 'login' || step === 'welcome'
      ? tr(lang, 'Xush kelibsiz!', 'Welcome!', 'Добро пожаловать!', 'login.welcome.title')
      : step === 'signup'
        ? tr(
            lang,
            'Ro‘yxatdan o‘tish',
            'Create an account',
            'Регистрация',
            'login.create-account.title',
          )
        : step === 'forgot'
          ? tr(
              lang,
              'Parolni tiklash',
              'Reset password',
              'Сброс пароля',
              'login.reset-password.title',
            )
          : tr(
              lang,
              'Kirishni tasdiqlash',
              'Verify sign-in',
              'Подтверждение входа',
              'login.verify-sign-in.title',
            );
  return (
    <div className="la-asl">
      <div className="la-column">
        <Wordmark className="la-logo" width={144} height={71} />
        <h1 className="la-brand">{title}</h1>
        {step === 'login' && (
          <p className="la-intro">
            {tr(
              lang,
              'Davom etish uchun hisobingizga kiring.',
              'Sign in to continue.',
              'Войдите в аккаунт, чтобы продолжить.',
              'login.sign-in-to-continue.text',
            )}
          </p>
        )}
        {children}
      </div>
      <div className="la-art">
        <CmsSlot slot="login.art" sizes="(max-width: 699px) 180px, 49vw" priority>
          <Image
            className="la-room"
            src="/skins/asl/study-room.webp"
            width={1586}
            height={992}
            sizes="(max-width: 699px) 150vw, 100vw"
            loading="eager"
            fetchPriority="high"
            alt=""
            data-cms-slot="login.art"
          />
        </CmsSlot>
      </div>
    </div>
  );
}
