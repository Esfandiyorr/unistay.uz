'use client';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { tr } from '@/lib/points';
import { DEFAULT_SKIN } from '@/lib/skins';
import { LoginArt, Wordmark } from './cms/brand';
import { useCmsDesign } from './cms/live';
import { CmsSlot } from './cms/picture';
import { useApp } from './provider';

const titles = {
  login: ['Xush kelibsiz!', 'Welcome!', 'Добро пожаловать!'],
  signup: ['Ro‘yxatdan o‘tish', 'Create an account', 'Регистрация'],
  forgot: ['Parolni tiklash', 'Reset password', 'Сброс пароля'],
  mfa: ['Kirishni tasdiqlash', 'Verify sign-in', 'Подтверждение входа'],
} as const;

export function LoginBody({
  step,
  brand,
  children,
}: {
  step?: keyof typeof titles;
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
  const [uz, en, ru] = titles[step];
  return (
    <div className="la-asl">
      <div className="la-column">
        <Wordmark className="la-logo" width={144} height={62} />
        <h1 className="la-brand">{tr(lang, uz, en, ru)}</h1>
        {step === 'login' && (
          <p className="la-intro">
            {tr(
              lang,
              'Davom etish uchun hisobingizga kiring.',
              'Sign in to continue.',
              'Войдите в аккаунт, чтобы продолжить.',
            )}
          </p>
        )}
        {children}
      </div>
      <div className="la-art">
        <CmsSlot slot="login.art" sizes="(max-width: 699px) 180px, 49vw" priority>
          <Image
            className="la-room"
            src="/skins/asl/study-room.png"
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
