'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleCheck, CircleHelp, X } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { onPayTouched, reloadPay } from './store';
import { tr } from '@/lib/points';
import { goodsHash, payChanges, watchPause, type PayEvent } from '@/lib/commerce/watch';
import type { PayWatchView } from '@/lib/commerce/types';
import type { Vars } from '@/lib/cms/runtime';

/* 👀 To'lov holati kuzatuvchisi (bitta, shell.tsx ichida). Administrator qaror qilganda xaridor sahifani yangilamaydi:
   holat izi o'zgarsa — kurslar, «Xaridlarim» va ochiq to'lov oynasi birga yangilanadi. Kutilayotgan to'lov bo'lmasa
   server tez-tez so'ralmaydi (faqat oynaga qaytilganda). Kirish huquqini baribir server hal qiladi. */
const CHANNEL = 'unistay-pay';
/** Shu oynada ma'lum bo'lgan oxirgi holat (dars va oddiy sahifa almashganda ham saqlanadi). */
let known: { user: string; view: PayWatchView } | null = null;
let since = 0;

export function PayWatch() {
  const { data, lang, request, refresh } = useApp();
  const L = (uz: string, en: string, ru: string, key?: string, vars?: Vars) =>
    tr(lang, uz, en, ru, key, vars);
  const user = data?.user?.id || '';
  const [card, setCard] = useState<PayEvent | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const busy = useRef(false);
  const again = useRef(false);
  const tell = useRef<(() => void) | null>(null);

  /** Yangi holat keldi (kuzatuvdan yoki sahifa ma'lumotidan). */
  const accept = useCallback(
    (view: PayWatchView, own: boolean) => {
      if (!known || known.user !== user) {
        known = { user, view };
        since = Date.now();
        return;
      }
      if (view.sign === known.view.sign) return void (known = { user, view });
      const { events, refresh: need } = payChanges(known.view.list, view.list);
      if (view.live > known.view.live) since = Date.now();
      known = { user, view };
      const last = events[0];
      if (last) setCard(last);
      reloadPay();
      if (need && own) void refresh();
    },
    [user, refresh],
  );
  const check = useCallback(async () => {
    if (!user) return;
    if (busy.current) return void (again.current = true);
    busy.current = true;
    try {
      const r = await request('/api/pay?watch=1');
      if (r.ok) {
        const v = (await r.json()) as PayWatchView;
        const changed = known?.user === user && known.view.sign !== v.sign;
        accept(v, true);
        if (changed) tell.current?.();
      }
    } catch {
      /* internet yo'q — keyingi safar */
    } finally {
      busy.current = false;
    }
    if (again.current) {
      again.current = false;
      void check();
    }
  }, [user, request, accept]);

  // sahifa ma'lumoti bilan kelgan holat
  const own = data?.pay;
  useEffect(() => {
    if (own && user) accept(own, false);
  }, [own, user, accept]);

  useEffect(() => {
    if (!user) return;
    let stop = false;
    const next = () => {
      if (timer.current) clearTimeout(timer.current);
      const wait = watchPause(known?.view.live || 0, since);
      if (stop || !wait || document.visibilityState !== 'visible') return;
      timer.current = setTimeout(() => void check().then(next), wait);
    };
    const now = () => void check().then(next);
    const back = () => (document.visibilityState === 'visible' ? now() : next());
    // 🪟 boshqa ochiq oynalar: birida o'zgarsa, qolganlari ham darhol so'raydi
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL) : null;
    const stored = (e: StorageEvent) => e.key === CHANNEL && now();
    tell.current = () => {
      if (channel) return channel.postMessage(1);
      try {
        localStorage.setItem(CHANNEL, String(Date.now()));
      } catch {}
    };
    if (channel) channel.onmessage = now;
    else window.addEventListener('storage', stored);
    const touched = onPayTouched(now);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', now);
    next();
    return () => {
      stop = true;
      if (timer.current) clearTimeout(timer.current);
      channel?.close();
      window.removeEventListener('storage', stored);
      touched();
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('online', now);
    };
  }, [user, check]);
  if (!card) return null;
  const { kind, row } = card;
  const go = (hash: string) => {
    setCard(null);
    location.hash = hash;
  };
  return (
    <section className={'pw-news is-' + kind} role="status" aria-live="polite">
      {kind === 'paid' ? (
        <CircleCheck size={24} aria-hidden="true" />
      ) : (
        <CircleHelp size={24} aria-hidden="true" />
      )}
      <div>
        <b>
          {kind === 'paid'
            ? L(
                'To‘lov tasdiqlandi',
                'Payment confirmed',
                'Оплата подтверждена',
                'pay.news-confirmed.title',
              )
            : kind === 'question'
              ? L(
                  'To‘lovingiz bo‘yicha savol bor',
                  'There is a question about your payment',
                  'Есть вопрос по вашей оплате',
                  'pay.news-question.title',
                )
              : kind === 'rejected'
                ? L(
                    'To‘lov tasdiqlanmadi',
                    'Payment not confirmed',
                    'Оплата не подтверждена',
                    'pay.news-rejected.title',
                  )
                : L(
                    'Pul qaytarildi',
                    'Money refunded',
                    'Деньги возвращены',
                    'pay.news-refunded.title',
                  )}
        </b>
        <small>{row.title}</small>
      </div>
      <Button size="sm" onClick={() => go(kind === 'paid' ? goodsHash(row) : 'xaridlar/' + row.id)}>
        {kind === 'paid'
          ? row.kind === 'course'
            ? L('Kursni boshlash', 'Start the course', 'Начать курс', 'pay.news-start.button')
            : L('Buyurtmani ko‘rish', 'View the order', 'Посмотреть заказ', 'pay.news-order.button')
          : kind === 'question'
            ? L('Javob berish', 'Answer', 'Ответить', 'pay.news-answer.button')
            : L('Tafsilot', 'Details', 'Подробнее', 'pay.news-details.button')}
      </Button>
      <button
        type="button"
        className="pw-news-close"
        aria-label={L('Yopish', 'Close', 'Закрыть', 'pay.news-close.aria')}
        onClick={() => setCard(null)}
      >
        <X size={18} aria-hidden="true" />
      </button>
    </section>
  );
}
