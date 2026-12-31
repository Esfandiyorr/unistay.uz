'use client';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { PencilLine } from 'lucide-react';
import { useApp } from './provider';
import { navigate } from './nav';
import { Button } from './ui/button';
import { tr } from '@/lib/points';
import { isPlayApp } from '@/lib/play-app';
import { DOC_SERVICE, type DocKind, type ServiceCard, type ServicesView } from '@/lib/services';
import type { Vars } from '@/lib/cms/runtime';

const OrderForm = dynamic(() => import('./services').then((m) => m.OrderForm), { ssr: false });

/** Xizmatlar bo'limi shu foydalanuvchiga ochiqmi (Play ilovasida pullik xizmat yo'q). */
export function useServicesOn() {
  const { data } = useApp();
  const [play, setPlay] = useState(false);
  useEffect(() => setPlay(isPlayApp()), []);
  return !play && !!data?.servicesShown && !data.user?.closed?.includes('services');
}

/** ✉️ Tayyor CV yoki grant hujjatini xohlovchi tahrirga beradi. Fayl shu yerda faqat tayyorlanadi: buyurtma oynasida
    nomi ko'rinadi va alohida rozilik belgisi qo'yilmaguncha hech qayerga yuborilmaydi. */
export function DocEdit({
  doc,
  title,
  file,
  disabled,
  label,
}: {
  doc: DocKind;
  title: string;
  /** yuboriladigan aynan bitta fayl (null — tayyorlab bo'lmadi) */
  file: () => Promise<File | null>;
  disabled?: boolean;
  label: string;
}) {
  const { lang, request, toast } = useApp();
  const L = (uz: string, en: string, ru: string, key?: string, vars?: Vars) =>
    tr(lang, uz, en, ru, key, vars);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<{ card: ServiceCard; view: ServicesView; file: File } | null>(
    null,
  );
  const read = async () => {
    const r = await request('/api/services');
    const v = await r.json();
    if (!r.ok) throw new Error(v.error);
    return v as ServicesView;
  };
  async function start() {
    setBusy(true);
    try {
      const view = await read();
      const card = view.catalog.find((k) => k.id === DOC_SERVICE);
      if (!card || card.state === 'paused' || !view.open || view.banned)
        return toast(
          L(
            'Tahrir xizmati hozir ochiq emas. Hujjatingiz hech qayerga yuborilmadi.',
            'The editing service is not open now. Your document was not sent anywhere.',
            'Услуга редактуры сейчас недоступна. Ваш документ никуда не отправлен.',
            'services.editing-closed.message',
          ),
        );
      const f = await file();
      if (f) setOpen({ card, view, file: f });
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={busy || disabled}
        onClick={() => void start()}
      >
        <PencilLine size={17} aria-hidden="true" /> {label}
      </Button>
      {open && (
        <OrderForm
          card={open.card}
          trial={open.view.trial}
          workdays={open.view.workdays}
          send={{ doc, file: open.file, title }}
          reload={async () => {
            const view = await read();
            const card = view.catalog.find((k) => k.id === DOC_SERVICE);
            if (card) setOpen({ ...open, view, card });
          }}
          onClose={() => setOpen(null)}
          onDone={() => {
            setOpen(null);
            navigate('services/mine');
          }}
        />
      )}
    </>
  );
}
