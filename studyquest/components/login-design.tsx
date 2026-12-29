'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from './provider';
import { Pause, Play, X } from 'lucide-react';
import {
  loginArt,
  loginStickers,
  loginWords,
  stickerLabels,
  stickerPath,
  type LoginDesign,
  type Sticker,
} from '@/lib/login-design';
import { tr } from '@/lib/points';
import type { Lang } from '@/lib/types';
import { SitePicture, useSiteContent } from './site-content';
import { Wordmark } from './cms/brand';
import { useLoginOwn } from './login-scene';

export function LoginSticker({
  design,
  icon,
  fallback,
}: {
  design: LoginDesign;
  icon: Sticker;
  fallback?: string;
}) {
  if (!loginStickers[design].length) return <>{fallback}</>;
  const src = stickerPath(design, icon);
  return <SitePicture className="la-sticker" imageKey={src} original={src} />;
}

export function LoginIntro({ design, lang }: { design: LoginDesign; lang: Lang }) {
  const { words } = useLoginOwn();
  const title = words?.title?.[lang] || tr(lang, ...loginWords[design].title);
  // daftarda oxirgi gap ajratib yoziladi
  const last = design === 'notebook' && /^(.+?[.!?…])\s+(.+)$/.exec(title);
  return (
    <div className="la-intro">
      <h2>
        {last ? (
          <>
            {last[1]} <em>{last[2]}</em>
          </>
        ) : (
          title
        )}
      </h2>
      <p>{words?.text?.[lang] || tr(lang, ...loginWords[design].text)}</p>
    </div>
  );
}

/** Kirish oynasining logotipi: administrator qo'ygani yoki saytniki. Qaysi biri ko'rinishini fon rangi belgilaydi. */
export function LoginMark(size: { className: string; width: number; height: number }) {
  const { logo } = useLoginOwn();
  const [broken, setBroken] = useState('');
  if (!logo || broken === logo.src) return <Wordmark {...size} />;
  const { className, ...box } = size;
  return (
    <>
      {[
        ['light', logo.src, ''],
        ['dark', logo.dark || logo.src, logo.dark ? '' : ' la-plate'],
      ].map(([kind, src, plate]) => (
        <img
          key={kind}
          className={className + ' la-own wordmark-' + kind + plate}
          src={src}
          alt="UniStay"
          {...box}
          onError={() => setBroken(logo.src)}
        />
      ))}
    </>
  );
}

export function LoginFeatures({ design, lang }: { design: LoginDesign; lang: Lang }) {
  if (!loginStickers[design].length || design === 'comic') return null;
  return (
    <ul className="la-features">
      {loginStickers[design].map((icon) => (
        <li key={icon}>
          <LoginSticker design={design} icon={icon} />
          {design === 'campus' && icon === 'courses'
            ? tr(lang, 'Darslar', 'Lessons', 'Уроки')
            : tr(lang, ...stickerLabels[icon])}
        </li>
      ))}
    </ul>
  );
}

export function LoginArt({ design, lang }: { design: LoginDesign; lang: Lang }) {
  const path = loginArt(design);
  const override = useSiteContent().images[path];
  const frame = useRef<HTMLDivElement>(null);
  const [animate, setAnimate] = useState(false);
  const [paused, setPaused] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (design !== 'workspace' || override) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setAnimate(!!frame.current?.offsetWidth && !reduced.matches);
    const observer = new ResizeObserver(sync);
    observer.observe(frame.current!);
    reduced.addEventListener('change', sync);
    return () => {
      observer.disconnect();
      reduced.removeEventListener('change', sync);
    };
  }, [design, override]);
  return (
    <div ref={frame} className="la-art">
      {design === 'workspace' && animate && !override ? (
        <>
          <video
            ref={video}
            muted
            loop
            playsInline
            autoPlay={!paused}
            poster={path}
            aria-hidden="true"
          >
            <source src="/legacy/fayllar/auth-workspace.webm" type="video/webm" />
            <source src="/legacy/fayllar/auth-workspace.mp4" type="video/mp4" />
          </video>
          <button
            type="button"
            aria-label={
              paused
                ? tr(lang, 'Ijro', 'Play', 'Воспроизвести')
                : tr(lang, 'Pauza', 'Pause', 'Пауза')
            }
            onClick={() => {
              if (paused) void video.current?.play();
              else video.current?.pause();
              setPaused(!paused);
            }}
          >
            {paused ? <Play size={18} /> : <Pause size={18} />}
          </button>
        </>
      ) : (
        <SitePicture imageKey={path} original={path} />
      )}
    </div>
  );
}

export function DesignPage({
  design,
  step,
  preview,
  children,
  onClose,
}: {
  design: LoginDesign;
  step: string;
  preview: boolean;
  children: ReactNode;
  onClose?: () => void;
}) {
  const { lang, setLang, standalone } = useApp();
  const L = (uz: string, en: string, ru: string) => tr(lang, uz, en, ru);
  return (
    <main
      className={'la-page la-step-' + step}
      data-design={design}
      data-auth={standalone ? 'standalone' : 'legacy'}
      lang={lang}
    >
      <div className="la-stage">
        {design === 'campus' && <LoginArt design={design} lang={lang} />}
        <header className="la-top">
          {onClose ? (
            <button
              type="button"
              className="la-close"
              aria-label={L('Yopish', 'Close', 'Закрыть')}
              onClick={onClose}
            >
              <X size={20} />
            </button>
          ) : null}
          <h1 className="la-brand">
            <LoginMark className="la-wordmark" width={200} height={98} />
            {design === 'comic' && <LoginSticker design={design} icon="think" />}
          </h1>
          <div className="la-langs" role="group" aria-label={L('Til', 'Language', 'Язык')}>
            {(
              [
                ['uz', 'UZ', 'O‘zbekcha'],
                ['en', 'ENG', 'English'],
                ['ru', 'RUS', 'Русский'],
              ] as const
            ).map(([id, short, name]) => (
              <button
                key={id}
                type="button"
                lang={id}
                aria-label={name}
                aria-pressed={lang === id}
                className={lang === id ? 'on' : ''}
                disabled={!!preview}
                onClick={() => setLang(id as Lang)}
              >
                {short}
              </button>
            ))}
          </div>
        </header>
        <div className="la-spread">
          <LoginIntro design={design} lang={lang} />
          <div className="la-story">
            {design !== 'campus' && <LoginArt design={design} lang={lang} />}
            <LoginFeatures design={design} lang={lang} />
          </div>
          <div className="la-column">
            {step === 'login' && design === 'notebook' && <h2>{L('Kirish', 'Log in', 'Войти')}</h2>}
            <fieldset className="la-controls" disabled={!!preview}>
              {children}
            </fieldset>
          </div>
        </div>
      </div>
    </main>
  );
}
