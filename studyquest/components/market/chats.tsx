'use client';
import { useEffect, useRef, useState } from 'react';
import { Ban, Check, CheckCheck, Flag, MessageCircle, Send } from 'lucide-react';
import { useApp } from '../provider';
import { money } from '@/lib/commerce/money';
import { Button } from '../ui/button';
import { Confirm } from '../admin/kit';
import { Lost, useGrantData, Wait } from '../grants/common';
import {
  Back,
  DecisionBox,
  Fault,
  MARKET_API,
  Pic,
  ReportSheet,
  useAct,
  useMarketPost,
  useNames,
  usePoll,
} from './common';
import { tashDay, tashTime } from '@/lib/commerce/time';
import { dayText } from '@/lib/points';
import { MARKET, privateIn, type ChatList, type ChatMsg, type ChatPage } from '@/lib/market';
import type { Lang } from '@/lib/types';

/* 💬 20: e'longa biriktirilgan shaxsiy yozishma. Uni faqat sotuvchi va shu xaridor o'qiydi (server: chat.ts). */
const when = (at: number, lang: Lang) =>
  tashDay(at) === tashDay(Date.now()) ? tashTime(at) : dayText(tashDay(at), lang);

/* ---------- 📥 ro'yxat ---------- */
export function Chats() {
  const { lang } = useApp();
  const { L } = useNames();
  const { data, error, load, set } = useGrantData<ChatList>(MARKET_API + '?view=chats');
  const act = useAct();
  usePoll(() => void load());
  if (!data) return error ? <Lost retry={() => void load()} /> : <Wait />;
  return (
    <>
      {data.ban && <DecisionBox d={data.ban} onDone={() => void load()} />}
      {data.list.length ? (
        <ul className="mk-rows">
          {data.list.map((c) => (
            <li key={c.id}>
              <a href={'#bozor/xabarlar/' + c.id} className={c.fresh ? 'is-new' : ''}>
                <Pic id={c.item.pic} alt="" />
                <span className="mk-row-main">
                  <b>{c.item.title}</b>
                  <span>
                    {c.who} ·{' '}
                    {c.as === 'seller'
                      ? L('xaridor', 'buyer', 'покупатель', 'market.buyer.text')
                      : L('sotuvchi', 'seller', 'продавец', 'market.seller.text')}
                  </span>
                  {c.last && (
                    <small>
                      {c.last.mine && L('Siz:', 'You:', 'Вы:', 'market.you.text') + ' '}
                      {c.last.text}
                    </small>
                  )}
                </span>
                <span className="mk-row-side">
                  {c.last && <small>{when(c.last.at, lang)}</small>}
                  {c.fresh > 0 && (
                    <b
                      className="gr-count"
                      aria-label={L(
                        'O‘qilmagan: {n}',
                        'Unread: {n}',
                        'Непрочитано: {n}',
                        'market.unread.aria',
                        { n: c.fresh },
                      )}
                    >
                      {c.fresh}
                    </b>
                  )}
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <section className="panel gr-empty">
          <MessageCircle size={30} aria-hidden="true" />
          <h2>
            {L('Hali yozishma yo‘q', 'No chats yet', 'Переписок пока нет', 'market.no-chats.title')}
          </h2>
          <p>
            {L(
              'Mahsulot sahifasidan sotuvchiga yozsangiz, suhbat shu yerda turadi.',
              'When you write to a seller from a product page, the chat appears here.',
              'Когда вы напишете продавцу со страницы товара, переписка появится здесь.',
              'market.chat-appears-here.text',
            )}
          </p>
        </section>
      )}
      {data.blocked.length > 0 && (
        <section className="panel mk-blocked">
          <h2>
            {L('Bloklanganlar', 'Blocked people', 'Заблокированные', 'market.blocked-people.title')}
          </h2>
          <ul>
            {data.blocked.map((b) => (
              <li key={b.id}>
                <span>{b.who}</span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={act.busy}
                  onClick={async () => {
                    const r = await act.run<ChatList>({ op: 'unblock', id: b.id });
                    if (!(r instanceof Error)) set(r);
                  }}
                >
                  {L('Blokdan chiqarish', 'Unblock', 'Разблокировать', 'market.unblock.button')}
                </Button>
              </li>
            ))}
          </ul>
          <Fault text={act.error} />
        </section>
      )}
    </>
  );
}

/* ---------- 💬 bitta suhbat ---------- */
export function ChatPageView({ id }: { id: string }) {
  const { L } = useNames();
  const { data, error, load, set } = useGrantData<ChatPage>(
    MARKET_API + '?view=chat&id=' + encodeURIComponent(id),
  );
  usePoll(() => void load());
  return (
    <div className="gr mk">
      <Back href="#bozor/xabarlar">
        {L('Hamma xabarlar', 'All messages', 'Все сообщения', 'market.all-messages.link')}
      </Back>
      {data ? (
        <Chat c={data} set={set} reload={load} />
      ) : error ? (
        <Lost
          text={
            error.status === 404
              ? L(
                  'Suhbat topilmadi',
                  'Chat not found',
                  'Переписка не найдена',
                  'market.chat-not-found.text',
                )
              : undefined
          }
          retry={() => void load()}
        />
      ) : (
        <Wait />
      )}
    </div>
  );
}
function Chat({
  c,
  set,
  reload,
}: {
  c: ChatPage;
  set: (v: ChatPage) => void;
  reload: () => Promise<void>;
}) {
  const { lang, toast } = useApp();
  const { L } = useNames();
  const post = useMarketPost();
  const act = useAct();
  const [report, setReport] = useState(false);
  const [block, setBlock] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const { chat, messages, shut, deal } = c;
  const last = messages.at(-1)?.id || 0;
  // yangi xabar kelsa pastga tushadi (foydalanuvchi yuqorini o'qiyotgan bo'lsa — joyida qoladi)
  useEffect(() => {
    if (stick.current) log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [last]);
  useEffect(() => {
    if (chat.fresh && last && !document.hidden)
      void post({ op: 'seen', chat: chat.id, upto: last }).catch(() => {});
  }, [chat.fresh, chat.id, last, post]);
  const closed: Record<Exclude<ChatPage['shut'], ''>, string> = {
    mine: L(
      'Siz bu odamni bloklagansiz.',
      'You blocked this person.',
      'Вы заблокировали этого человека.',
      'market.shut-mine.text',
    ),
    theirs: L(
      'Bu suhbatda endi yozib bo‘lmaydi.',
      'You can no longer write in this chat.',
      'В этой переписке больше нельзя писать.',
      'market.shut-theirs.text',
    ),
    removed: L(
      'E’lon olib tashlangan, suhbat yopiq.',
      'The listing was removed, so the chat is closed.',
      'Объявление снято, переписка закрыта.',
      'market.shut-removed.text',
    ),
    ban: L(
      'Siz Marketplace’da cheklangansiz, xabar yubora olmaysiz.',
      'You are limited in the marketplace and cannot send messages.',
      'Вы ограничены на маркетплейсе и не можете писать.',
      'market.shut-ban.text',
    ),
  };
  const DEAL = {
    agreed: L('kelishildi', 'agreed', 'согласована', 'market.deal-agreed.text'),
    handed: L('topshirildi', 'handed over', 'передано', 'market.deal-handed.text'),
    cancelled: L('bekor qilindi', 'cancelled', 'отменена', 'market.deal-cancelled.text'),
  };
  return (
    <section className="tg-chat mk-chat panel" aria-label={chat.item.title}>
      <header className="tg-head">
        <Pic id={chat.item.pic} alt="" />
        <span className="tg-who">
          <b>
            {chat.item.place === 'live' || chat.item.place === 'sold' ? (
              <a href={'#bozor/' + chat.item.id}>{chat.item.title}</a>
            ) : (
              chat.item.title
            )}
          </b>
          <small>
            {chat.who}
            {chat.item.place === 'sold' &&
              ' · ' + L('sotilgan', 'sold', 'продано', 'market.chat-sold.text')}
          </small>
          {deal && (
            <small data-testid="chat-deal">
              {L('Savdo', 'Deal', 'Сделка', 'market.chat-deal.label')}: {DEAL[deal.state]} ·{' '}
              {money(deal.price, lang)}
            </small>
          )}
        </span>
        <span className="mk-small">
          <button type="button" onClick={() => setReport(true)}>
            <Flag size={15} aria-hidden="true" />
            <span>{L('Shikoyat', 'Report', 'Жалоба', 'market.chat-report.button')}</span>
          </button>
          {shut !== 'mine' && (
            <button type="button" onClick={() => setBlock(true)}>
              <Ban size={15} aria-hidden="true" />
              <span>{L('Bloklash', 'Block', 'Заблокировать', 'market.chat-block.button')}</span>
            </button>
          )}
        </span>
      </header>
      <div
        className="tg-thread"
        ref={log}
        role="log"
        aria-live="polite"
        tabIndex={0}
        aria-label={L('Xabarlar', 'Messages', 'Сообщения', 'market.messages.aria')}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        <p className="tg-note">
          {L(
            'Suhbatni faqat ikkingiz o‘qiysiz. {n} kun jim tursa, o‘chiriladi.',
            'Only the two of you can read this. It is deleted after {n} days of silence.',
            'Переписку видите только вы двое. Через {n} дней без сообщений она удаляется.',
            'market.only-two-read.text',
            { n: MARKET.chatDays },
          )}
        </p>
        {messages.map((m, i) => (
          <Bubble key={m.id} m={m} prev={messages[i - 1]} seen={c.seen >= m.id} lang={lang} />
        ))}
      </div>
      {shut ? (
        <p className="mk-shut">{closed[shut]}</p>
      ) : (
        <Compose
          to={{ chat: chat.id }}
          done={(v) => {
            stick.current = true;
            set(v);
          }}
        />
      )}
      {report && <ReportSheet to={{ chat: chat.id }} onClose={() => setReport(false)} />}
      {block && (
        <Confirm
          title={L(
            '{name} bloklansinmi?',
            'Block {name}?',
            'Заблокировать: {name}?',
            'market.block-person.title',
            {
              name: chat.who,
            },
          )}
          text={L(
            'Bir-biringizga yoza olmaysiz va e’lonlaringiz bir-biringizga ko‘rinmaydi. Istalgan payt bekor qilasiz.',
            'You cannot message each other or see each other’s listings. You can undo this at any time.',
            'Вы не сможете писать друг другу и видеть объявления друг друга. Отменить можно в любой момент.',
            'market.block-both.text',
          )}
          yes={L('Bloklash', 'Block', 'Заблокировать', 'market.block.button')}
          no={L('Bekor qilish', 'Cancel', 'Отмена', 'market.cancel.button')}
          danger
          busy={act.busy}
          onYes={async () => {
            const r = await act.run<ChatPage>({ op: 'block', chat: chat.id });
            if (r instanceof Error) {
              toast(r.message);
              await reload();
            } else set(r);
            setBlock(false);
          }}
          onClose={() => setBlock(false)}
        />
      )}
    </section>
  );
}
function Bubble({
  m,
  prev,
  seen,
  lang,
}: {
  m: ChatMsg;
  prev?: ChatMsg;
  seen: boolean;
  lang: Lang;
}) {
  const { L } = useNames();
  const day = tashDay(m.at);
  return (
    <div className="tg-row">
      {(!prev || tashDay(prev.at) !== day) && (
        <div className="tg-day">
          <span>
            {day === tashDay(Date.now())
              ? L('Bugun', 'Today', 'Сегодня', 'market.today.text')
              : dayText(day, lang)}
          </span>
        </div>
      )}
      <div className={'tg-msg ' + (m.mine ? 'mine' : 'theirs')}>
        <div className="tg-bubble">
          <p className="tg-text">{m.text}</p>
          <span className="tg-meta">
            {tashTime(m.at)}
            {m.mine && (
              <span
                className={'tg-ticks' + (seen ? ' seen' : '')}
                role="img"
                aria-label={
                  seen
                    ? L('O‘qildi', 'Read', 'Прочитано', 'market.read.aria')
                    : L('Yuborildi', 'Sent', 'Отправлено', 'market.sent.aria')
                }
              >
                {seen ? <CheckCheck size={14} /> : <Check size={14} />}
              </span>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Xabar yozish. Matnda telefon yoki karta raqami bo'lsa, yuborishdan oldin bir marta so'raydi. */
export function Compose({
  to,
  start,
  done,
}: {
  to: { item: string } | { chat: string };
  /** birinchi xabar uchun namuna yozuv */
  start?: string;
  done: (c: ChatPage) => void;
}) {
  const { L, P } = useNames();
  const [text, setText] = useState('');
  const [warn, setWarn] = useState('');
  const act = useAct();
  const send = async (sure = false) => {
    const t = text.trim();
    if (!t || act.busy) return;
    const found = privateIn(t).filter((k) => k !== 'link');
    if (found.length && !sure) return setWarn(found.map((k) => P[k]).join(', '));
    setWarn('');
    const r = await act.run<ChatPage>({ op: 'say', ...to, text: t });
    if (r instanceof Error) return;
    setText('');
    done(r);
  };
  return (
    <form
      className="tg-compose"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      {warn && (
        <div className="mk-warn" role="alert">
          <p>
            {L(
              'Xabarda bor: {what}. Uni suhbatdoshingiz saqlab olishi mumkin. PIN-kod, CVV va SMS-kodni hech kimga yozmang.',
              'Your message contains {what}. The other person can keep it. Never share a PIN, CVV or SMS code.',
              'В сообщении есть: {what}. Собеседник может это сохранить. Никому не пишите PIN-код, CVV и коды из SMS.',
              'market.private-warning.text',
              { what: warn },
            )}
          </p>
          <div className="ad-actions">
            <Button type="button" size="sm" disabled={act.busy} onClick={() => void send(true)}>
              {L(
                'Baribir yuborish',
                'Send anyway',
                'Всё равно отправить',
                'market.send-anyway.button',
              )}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setWarn('')}>
              {L('Tahrirlash', 'Edit', 'Изменить', 'market.edit-message.button')}
            </Button>
          </div>
        </div>
      )}
      <Fault text={act.error} />
      <div className="tg-input-row">
        <textarea
          rows={1}
          maxLength={MARKET.message}
          value={text}
          aria-label={L('Xabar', 'Message', 'Сообщение', 'market.message.aria')}
          placeholder={
            start ||
            L(
              'Xabar yozing…',
              'Write a message…',
              'Напишите сообщение…',
              'market.write-message.placeholder',
            )
          }
          onChange={(e) => {
            setText(e.target.value);
            setWarn('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send();
            }
          }}
        />
        <button
          type="submit"
          className="tg-send"
          disabled={act.busy || !text.trim()}
          aria-label={L('Yuborish', 'Send', 'Отправить', 'market.send.aria')}
        >
          <Send size={18} aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
