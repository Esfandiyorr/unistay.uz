'use client';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { tr } from '@/lib/points';
import { DEFAULT_SKIN } from '@/lib/skins';
import { LoginArt } from './cms/brand';
import { LoginMark } from './login-design';
import { useCmsDesign } from './cms/live';
import { CmsSlot } from './cms/picture';
import { useApp } from './provider';
import { DEFAULT_SCENE, type LoginScene } from '@/lib/login-art';
import { dropLoginScene, useLoginScene } from './login-scene';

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
  const scene = useLoginScene();
  if (!step || design !== DEFAULT_SKIN)
    return (
      <div className="la-column">
        <h1 className="la-brand">{brand}</h1>
        <LoginArt />
        {children}
      </div>
    );
  const own = scene?.design ? undefined : scene?.words;
  const title =
    step === 'login' || step === 'welcome'
      ? (step === 'login' && own?.title?.[lang]) ||
        tr(lang, 'Xush kelibsiz!', 'Welcome!', 'Добро пожаловать!', 'login.welcome.title')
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
              'Подтвердите вход',
              'login.verify-sign-in.title',
            );
  const picture = scene && <ScenePicture scene={scene} onError={dropLoginScene} />;
  return (
    <div
      className="la-asl"
      data-step={step}
      data-layout={scene?.layout}
      data-busy={scene?.calm === false || undefined}
      ref={(el) =>
        el
          ?.closest<HTMLElement>('.la-page')
          ?.style.setProperty('--scene-wall', (scene || DEFAULT_SCENE).wall)
      }
    >
      <div className="la-column">
        <LoginMark className="la-logo" width={220} height={108} />
        <h1 className="la-brand">{title}</h1>
        {step === 'login' && (
          <p className="la-intro">
            {own?.text?.[lang] ||
              tr(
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
        {!scene ? (
          // rasm kelguncha joylashuv o'zgarmaydi
          <span className="la-room" />
        ) : scene.id !== DEFAULT_SCENE.id ? (
          picture
        ) : (
          <CmsSlot slot="login.art" sizes="(max-width: 699px) 180px, 49vw" priority>
            {picture}
          </CmsSlot>
        )}
      </div>
    </div>
  );
}

/** Butun ekran yoki o'ng yarmidagi rasm. Tayyor rasm Next orqali kichraytiriladi, yuklangani — o'z nusxalari bilan. */
export function ScenePicture({
  scene,
  sizes = '(max-width: 699px) 150vw, 100vw',
  onError,
}: {
  scene: LoginScene;
  sizes?: string;
  onError?: () => void;
}) {
  const shared = {
    className: 'la-room',
    src: scene.src,
    width: scene.w,
    height: scene.h,
    sizes,
    alt: '',
    'data-scene': scene.id,
    'data-cms-slot': 'login.art',
  };
  if (!scene.small)
    // eslint-disable-next-line jsx-a11y/alt-text
    return <Image {...shared} loading="eager" fetchPriority="high" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img
      {...shared}
      srcSet={`${scene.small} ${scene.smallW}w, ${scene.src} ${scene.w}w`}
      fetchPriority="high"
      onError={onError}
    />
  );
}
