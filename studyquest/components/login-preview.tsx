'use client';

import { useEffect, useRef, useState, type ContextType, type ReactNode } from 'react';
import { Monitor, Smartphone, X } from 'lucide-react';
import { isLoginDesign, loginDesigns, type LoginDesign } from '@/lib/login-design';
import { tr } from '@/lib/points';
import { useApp } from './provider';
import { AuthPanel } from './auth-panel';
import { LoginOwn } from './login-scene';

const NONE = {};

// The classic panel runs inside a hidden NativeSurface. Preview the real React form
// in the visible page, leaving Apply and all other actions with the teacher panel.
export function LoginPreviews({ children }: { children: ReactNode }) {
  const [design, setDesign] = useState<LoginDesign | null>(null);
  return (
    <section
      className="panel"
      onClickCapture={(event) => {
        const id = (event.target as Element).closest<HTMLElement>(
          '#rtDesignLibrary .rt-design-preview',
        )?.dataset.design;
        if (!isLoginDesign(id)) return;
        event.stopPropagation();
        setDesign(id);
      }}
    >
      {children}
      {design && <LoginPreview design={design} close={() => setDesign(null)} />}
    </section>
  );
}

export function LoginPreview({
  design,
  own = NONE,
  close,
}: {
  design: LoginDesign;
  own?: ContextType<typeof LoginOwn>;
  close: () => void;
}) {
  const [phone, setPhone] = useState(() => window.innerWidth < 700);
  const dialog = useRef<HTMLDialogElement>(null);
  const { lang } = useApp();
  useEffect(() => {
    const node = dialog.current!;
    if (!node.open) node.showModal();
    const fit = () => {
      const width = phone ? 390 : 1440;
      node.style.setProperty('--preview-scale', String(Math.min(1, node.clientWidth / width)));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    fit();
    return () => observer.disconnect();
  }, [design, phone]);
  return (
    <dialog
      className="la-preview"
      ref={dialog}
      onClose={close}
      aria-label={tr(lang, ...loginDesigns[design])}
      data-se-ui
    >
      <div className="la-toolbar">
        <strong>{tr(lang, ...loginDesigns[design])}</strong>
        <button type="button" aria-pressed={!phone} onClick={() => setPhone(false)}>
          <Monitor size={18} />
          {tr(lang, 'Kompyuter', 'Desktop', 'Компьютер')}
        </button>
        <button type="button" aria-pressed={phone} onClick={() => setPhone(true)}>
          <Smartphone size={18} />
          {tr(lang, 'Telefon', 'Phone', 'Телефон')}
        </button>
        <button
          type="button"
          aria-label={tr(lang, 'Yopish', 'Close', 'Закрыть')}
          onClick={() => dialog.current?.close()}
        >
          <X size={22} />
        </button>
      </div>
      <div className="la-sample" data-phone={phone}>
        <LoginOwn.Provider value={own}>
          <AuthPanel preview={design} />
        </LoginOwn.Provider>
      </div>
    </dialog>
  );
}
