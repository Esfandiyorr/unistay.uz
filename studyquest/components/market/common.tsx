'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowLeft, Flag, ImageOff, ShieldAlert } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { useL } from '../courses/parts';
import { Sheet } from '../admin/kit';
import { dayText, tr } from '@/lib/points';
import { money, toTiyin } from '@/lib/commerce/money';
import { tashDay } from '@/lib/commerce/time';
import { gapNames, marketNames, privateNames, reasonNames } from '@/lib/market-text';
import { canSell, everyoneSells } from '@/lib/market-seller';
import { responseError, type RequestError } from '@/lib/outcome';
import {
  COMPLAINTS,
  MARKET,
  type Complaint,
  type Decision,
  type Place,
  type Stage,
} from '@/lib/market';
import type { Lang } from '@/lib/types';

/* 🛍 20: bozor sahifalarining umumiy qismlari — nomlar, ma'lumot olish, rasm, holat belgisi, shikoyat oynasi. */
export const MARKET_API = '/api/market';
export function useNames() {
  const L = useL();
  return useMemo(
    () => ({ L, N: marketNames(L), R: reasonNames(L), P: privateNames(L), G: gapNames(L) }),
    [L],
  );
}
/** Kim sotadi: all — har kim, me — men e'lon bera olaman (ruxsat baribir serverda tekshiriladi). */
export function useSellers() {
  const { data } = useApp();
  return {
    all: everyoneSells(data?.enabledModules),
    me: canSell(data?.user?.role, data?.enabledModules),
  };
}
export function useMarketPost() {
  const { request } = useApp();
  return useCallback(
    async <T,>(body: object): Promise<T> => {
      const r = await request(MARKET_API, { method: 'POST', body: JSON.stringify(body) });
      if (!r.ok) throw await responseError(r);
      return (await r.json()) as T;
    },
    [request],
  );
}
/** Bitta amal: ketma-ket bosilsa ikkinchisi kutilmaydi, xatosi matn bo'lib qaytadi. */
export function useAct() {
  const post = useMarketPost();
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const run = useCallback(
    async <T,>(body: object, ok?: string): Promise<T | RequestError> => {
      if (lock.current) return Object.assign(new Error(''), { code: 'BUSY' });
      lock.current = true;
      setBusy(true);
      setError('');
      try {
        const v = await post<T>(body);
        if (ok) toast(ok);
        return v;
      } catch (e) {
        setError((e as Error).message);
        return e as RequestError;
      } finally {
        lock.current = false;
        setBusy(false);
      }
    },
    [post, toast],
  );
  return { run, busy, error, setError };
}
/** Sahifa ko'rinib turganda har 10 soniyada chaqiradi. */
export function usePoll(fn: () => void) {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    const t = setInterval(() => !document.hidden && ref.current(), 10_000);
    return () => clearInterval(t);
  }, []);
}

export const priceOf = (price: number | null, lang: Lang) =>
  price === null
    ? tr(lang, 'Kelishiladi', 'Negotiable', 'Договорная', 'market.negotiable.text')
    : money(toTiyin(price), lang);
export const Back = ({ href, children }: { href: string; children: ReactNode }) => (
  <a className="cb-back" href={href}>
    <ArrowLeft size={16} aria-hidden="true" /> {children}
  </a>
);
/** E'lon rasmi; yo'q yoki ochilmasa — joyi bo'sh qolmaydi. */
export function Pic({ id, alt, big }: { id: string; alt: string; big?: boolean }) {
  const [lost, setLost] = useState(false);
  if (!id || lost)
    return (
      <span className="mk-pic is-none">
        <ImageOff size={big ? 34 : 24} aria-hidden="true" />
      </span>
    );
  return (
    <span className="mk-pic">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={MARKET_API + '/pic/' + id}
        alt={alt}
        loading={big ? 'eager' : 'lazy'}
        decoding="async"
        onError={() => setLost(true)}
      />
    </span>
  );
}

/** Egasiga ko'rinadigan holat: qoralama, tekshiruv, saytda, sotildi, arxiv, olingan; back — moderator qaytargan. */
export function StateBadge({ stage, place, back }: { stage: Stage; place: Place; back?: boolean }) {
  const { L } = useNames();
  const where: Record<Place, [string, string]> = {
    none: ['', ''],
    live: [L('Saytda', 'Published', 'На сайте', 'market.state-live.text'), 'live'],
    sold: [L('Sotildi', 'Sold', 'Продано', 'market.state-sold.text'), 'open'],
    archive: [L('Arxivda', 'Archived', 'В архиве', 'market.state-archive.text'), ''],
    removed: [L('Saytdan olingan', 'Removed', 'Снято', 'market.state-removed.text'), 'rejected'],
  };
  const [name, tone] = where[place];
  return (
    <span className="gd-badges">
      {name && <em className={'px-badge is-' + tone}>{name}</em>}
      {stage === 'review' && (
        <em className="px-badge is-wait">
          {L('Tekshiruvda', 'In review', 'На проверке', 'market.state-review.text')}
        </em>
      )}
      {stage === 'draft' && place !== 'removed' && (
        <em className={'px-badge' + (back ? ' is-rejected' : '')}>
          {back
            ? L('Tuzatish kerak', 'Needs changes', 'Нужно исправить', 'market.state-back.text')
            : place === 'none'
              ? L('Qoralama', 'Draft', 'Черновик', 'market.state-draft.text')
              : L(
                  'O‘zgarish yuborilmagan',
                  'Changes not sent',
                  'Изменения не отправлены',
                  'market.state-changed.text',
                )}
        </em>
      )}
    </span>
  );
}

/** Moderator qarori: sababi, izohi va e'tiroz yo'li. */
export function DecisionBox({ d, onDone }: { d: Decision; onDone: () => void }) {
  const { lang } = useApp();
  const { L, R } = useNames();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const act = useAct();
  const title =
    d.kind === 'ban'
      ? L(
          'Marketplace’da cheklangansiz',
          'You are limited in the marketplace',
          'Вы ограничены на маркетплейсе',
          'market.decision-ban.title',
        )
      : d.kind === 'remove'
        ? L(
            'E’lon saytdan olindi',
            'The listing was removed',
            'Объявление снято с сайта',
            'market.decision-remove.title',
          )
        : L(
            'E’lon tuzatishga qaytarildi',
            'The listing was returned for changes',
            'Объявление вернули на доработку',
            'market.decision-reject.title',
          );
  return (
    <section className="mk-decision panel" aria-label={title}>
      <h2>
        <ShieldAlert size={20} aria-hidden="true" />
        {title}
      </h2>
      <p>
        <b>{R[d.reason]}</b>
        {d.note && <span className="mk-quote">{d.note}</span>}
      </p>
      {d.kind === 'ban' && (
        <p>
          {d.until
            ? L(
                '{day}gacha e’lon va xabar yubora olmaysiz.',
                'Until {day} you cannot send listings or messages.',
                'До {day} вы не можете отправлять объявления и сообщения.',
                'market.ban-until.text',
                { day: dayText(tashDay(d.until), lang) },
              )
            : L(
                'E’lon va xabar yubora olmaysiz.',
                'You cannot send listings or messages.',
                'Вы не можете отправлять объявления и сообщения.',
                'market.ban-forever.text',
              )}
        </p>
      )}
      {d.kind !== 'ban' && !d.appeal && (
        <p className="muted">
          {L(
            'Kamchilikni tuzatib, qayta yuboring. Qarorga rozi bo‘lmasangiz, e’tiroz bildiring.',
            'Fix it and send it again. If you disagree with the decision, you can appeal.',
            'Исправьте и отправьте снова. Если не согласны с решением, подайте возражение.',
            'market.fix-or-appeal.text',
          )}
        </p>
      )}
      {d.appeal ? (
        <div className="mk-appeal">
          <b>
            {d.appeal.state === 'open'
              ? L(
                  'E’tirozingiz ko‘rib chiqilmoqda',
                  'Your appeal is being reviewed',
                  'Ваше возражение рассматривается',
                  'market.appeal-open.text',
                )
              : L(
                  'E’tiroz qabul qilinmadi, qaror o‘z kuchida',
                  'The appeal was declined, the decision stands',
                  'Возражение отклонено, решение в силе',
                  'market.appeal-denied.text',
                )}
          </b>
          <span className="mk-quote">{d.appeal.text}</span>
          {d.appeal.answer && (
            <p>
              {L('Javob:', 'Answer:', 'Ответ:', 'market.appeal-answer.text')} {d.appeal.answer}
            </p>
          )}
        </div>
      ) : open ? (
        <form
          className="fn-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const r = await act.run(
              { op: 'appeal', id: d.id, text },
              L(
                'E’tiroz yuborildi',
                'Appeal sent',
                'Возражение отправлено',
                'market.appeal-sent.toast',
              ),
            );
            if (!(r instanceof Error)) onDone();
          }}
        >
          <label className="ad-field">
            {L(
              'Nega bu qaror noto‘g‘ri?',
              'Why is this decision wrong?',
              'Почему это решение неверно?',
              'market.appeal-why.label',
            )}
            <textarea
              required
              autoFocus
              minLength={10}
              maxLength={1000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <small>
              {L(
                'Uni boshqa moderator ko‘radi. Bitta qarorga bitta e’tiroz yuboriladi.',
                'Another moderator will read it. You can appeal a decision once.',
                'Его рассмотрит другой модератор. На одно решение — одно возражение.',
                'market.appeal-once.hint',
              )}
            </small>
          </label>
          <Fault text={act.error} />
          <div className="ad-actions">
            <Button disabled={act.busy || text.trim().length < 10}>
              {L(
                'E’tiroz yuborish',
                'Send appeal',
                'Отправить возражение',
                'market.send-appeal.button',
              )}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {L('Bekor qilish', 'Cancel', 'Отмена', 'market.cancel.button')}
            </Button>
          </div>
        </form>
      ) : (
        <button type="button" className="gr-link" onClick={() => setOpen(true)}>
          {L('E’tiroz bildirish', 'Appeal', 'Подать возражение', 'market.appeal.button')}
        </button>
      )}
    </section>
  );
}
export function Fault({ text }: { text: string }) {
  return text ? (
    <p className="form-error" role="alert">
      {text}
    </p>
  ) : null;
}

/** 🚩 Shikoyat oynasi: e'longa yoki suhbatga. */
export function ReportSheet({
  to,
  onClose,
}: {
  to: { item: string } | { chat: string };
  onClose: () => void;
}) {
  const { L, R } = useNames();
  const [reason, setReason] = useState<Complaint | ''>('');
  const [text, setText] = useState('');
  const act = useAct();
  const chat = 'chat' in to;
  const list = COMPLAINTS.filter((c) => (chat ? c !== 'sold' : c !== 'rude'));
  return (
    <Sheet
      title={L('Shikoyat qilish', 'Report', 'Пожаловаться', 'market.report.title')}
      closeLabel={L('Yopish', 'Close', 'Закрыть', 'market.close.aria')}
      onClose={onClose}
    >
      <form
        className="fn-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await act.run(
            { op: 'report', ...to, reason, text },
            L(
              'Shikoyat yuborildi. Natijasini xabar qilamiz.',
              'Report sent. We will tell you the result.',
              'Жалоба отправлена. Мы сообщим о результате.',
              'market.report-sent.toast',
            ),
          );
          if (!(r instanceof Error)) onClose();
        }}
      >
        <fieldset className="mk-radios">
          <legend>
            {L('Nima bo‘ldi?', 'What is wrong?', 'Что не так?', 'market.report-what.label')}
          </legend>
          {list.map((c) => (
            <label key={c} className="fn-check">
              <input
                type="radio"
                name="reason"
                checked={reason === c}
                onChange={() => setReason(c)}
              />
              <span>{R[c]}</span>
            </label>
          ))}
        </fieldset>
        <label className="ad-field">
          {reason === 'other'
            ? L(
                'Nima bo‘lganini yozing',
                'Tell us what happened',
                'Опишите, что случилось',
                'market.report-tell.label',
              )
            : L(
                'Izoh (ixtiyoriy)',
                'Comment (optional)',
                'Комментарий (необязательно)',
                'market.report-comment.label',
              )}
          <textarea
            maxLength={MARKET.message}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <p className="gr-note">
          {chat
            ? L(
                'Moderator shu suhbatning hozirgacha bo‘lgan oxirgi xabarlarini o‘qiydi. Suhbatdoshingizga kim shikoyat qilgani aytilmaydi.',
                'A moderator will read the latest messages of this chat up to now. The other person is not told who reported.',
                'Модератор прочитает последние сообщения этой переписки до этого момента. Собеседнику не скажут, кто пожаловался.',
                'market.report-chat.hint',
              )
            : L(
                'Sotuvchiga kim shikoyat qilgani aytilmaydi.',
                'The seller is not told who reported.',
                'Продавцу не скажут, кто пожаловался.',
                'market.report-item.hint',
              )}
        </p>
        <Fault text={act.error} />
        <div className="ad-actions">
          <Button disabled={act.busy || !reason || (reason === 'other' && text.trim().length < 5)}>
            <Flag size={16} aria-hidden="true" />
            {L('Yuborish', 'Send', 'Отправить', 'market.report-send.button')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
