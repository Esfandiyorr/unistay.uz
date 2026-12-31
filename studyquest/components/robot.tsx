'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { EyeOff, Lightbulb, MessageSquareWarning, Send, Wrench, X } from 'lucide-react';
import { useApp } from './provider';
import { Button } from './ui/button';
import { EntryButtons } from './entry';
import { useLearnFeed } from './learn-feed';
import { useReport } from './report-problem';
import { RobotFace } from './robot-faces';
import { setRobotHidden, useRobotHidden } from './robot-switch';
import { useCmsBase } from './cms/live';
import { tr } from '@/lib/points';
import { isSiteKind, sitePage, type SiteKind } from '@/lib/lesson-questions';
import type { Vars } from '@/lib/cms/runtime';

/* 🤖 Robotcha — pastki o'ng burchakda: foydalanuvchi sayt haqida taklif, kamchilik yoki shikoyat yozadi. Javob
   yozadigan sun'iy intellekt emas: xabar xodimlarning murojaatlar bo'limiga tushadi, javobni xodim yozadi
   (lib/server/lesson-questions.ts, op: 'report'). Mehmon yozadi-yu, yuborish uchun kiradi — matni shu oynada
   saqlanib turadi. Ko'rinishi tanlangan dizaynga qarab almashadi (robot-faces.tsx, app/robot.css). Har kim o'zi uchun
   yashira oladi (robot-switch.tsx). Vaqtincha: administrator «Aloqa va jamoa → Robotcha»da hammadan o'chiradi (site/robot). */
const DRAFT = 'unistay-robotcha';
const DRAFT_MS = 2 * 3600_000;
type Draft = { kind: SiteKind; text: string };
function takeDraft(): Draft | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(DRAFT) || 'null');
    sessionStorage.removeItem(DRAFT);
    return v && isSiteKind(v.kind) && typeof v.text === 'string' && Date.now() - v.at < DRAFT_MS
      ? { kind: v.kind, text: v.text.slice(0, 2000) }
      : null;
  } catch {
    return null;
  }
}
function keepDraft(d: Draft) {
  try {
    sessionStorage.setItem(DRAFT, JSON.stringify({ ...d, at: Date.now() }));
  } catch {}
}

export function Robot({ view }: { view: string }) {
  const { data, lang, toast } = useApp();
  const L = (uz: string, en: string, ru: string, key?: string, vars?: Vars) =>
    tr(lang, uz, en, ru, key, vars);
  const user = data?.user?.id || '';
  const base = useCmsBase();
  const hidden = useRobotHidden();
  const { feed } = useLearnFeed();
  const { text, setText, busy, err, sent, send, again } = useReport();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<SiteKind>('idea');
  // mehmon «Yuborish»ni bosdi: kirish tugmalari chiqadi
  const [entry, setEntry] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const replies = feed?.ask?.replies || 0;

  // kirgandan keyin: mehmon yozgan matn joyida, oyna o'zi ochiladi (yuborishni odamning o'zi bosadi)
  useEffect(() => {
    setEntry(false);
    if (!user) return;
    const d = takeDraft();
    if (!d) return;
    setKind(d.kind);
    setText(d.text);
    setOpen(true);
  }, [user, setText]);
  useEffect(() => {
    if (!open) return;
    // telefonda klaviatura o'zi chiqib, robotcha gapini to'sib qo'ymasin
    if (matchMedia('(pointer: fine)').matches) area.current?.focus({ preventScroll: true });
    else panel.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !panel.current?.contains(document.activeElement)) return;
      setOpen(false);
      button.current?.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open]);

  const kinds: [SiteKind, typeof Wrench, string, string][] = [
    [
      'idea',
      Lightbulb,
      L('Taklif', 'Idea', 'Предложение', 'help.robot-idea.button'),
      L(
        'Nimani qo‘shsak yoki o‘zgartirsak, sizga qulay bo‘ladi?',
        'What should we add or change to make it easier for you?',
        'Что добавить или изменить, чтобы вам было удобнее?',
        'help.robot-idea.placeholder',
      ),
    ],
    [
      'bug',
      Wrench,
      L('Kamchilik', 'Problem', 'Недостаток', 'help.robot-problem.button'),
      L(
        'Nima ishlamadi? Qaysi tugmani bosganingizni ham yozing.',
        'What did not work? Say which button you pressed.',
        'Что не сработало? Напишите, какую кнопку вы нажали.',
        'help.robot-problem.placeholder',
      ),
    ],
    [
      'complaint',
      MessageSquareWarning,
      L('Shikoyat', 'Complaint', 'Жалоба', 'help.robot-complaint.button'),
      L(
        'Nima yoqmadi? Qachon va qaysi bo‘limda bo‘lganini yozing.',
        'What went wrong? Say when and in which section.',
        'Что не понравилось? Напишите, когда и в каком разделе.',
        'help.robot-complaint.placeholder',
      ),
    ],
  ];
  const title = L(
    'Taklif va shikoyatlar',
    'Ideas and complaints',
    'Предложения и жалобы',
    'help.robot.title',
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim().length < 3 || busy) return;
    if (user) return void send(kind, sitePage(view));
    keepDraft({ kind, text: text.trim() });
    setEntry(true);
  };
  const hide = () => {
    setOpen(false);
    setRobotHidden(true);
    toast(
      L(
        'Yordamchi yashirildi. Menyudagi «Yordamchi»ni yoqsangiz, qaytadi.',
        'The helper is hidden. Turn on “Helper” in the menu to bring it back.',
        'Помощник скрыт. Чтобы вернуть его, включите «Помощник» в меню.',
        'help.robot-hidden.text',
      ),
    );
  };
  // yashirilgan: yozib turgan matni yo'qolmaydi, qaytarilsa joyida turadi
  if (hidden) return null;
  return (
    <>
      {open && (
        <section
          ref={panel}
          className="robot-panel"
          role="dialog"
          aria-labelledby="robot-h"
          tabIndex={-1}
        >
          <header className="robot-head">
            <RobotFace base={base} />
            <div>
              <h2 id="robot-h">{title}</h2>
              <p>
                {L(
                  'Xabaringizni sayt xodimlari o‘qiydi',
                  'The site staff read your message',
                  'Ваше сообщение читают сотрудники сайта',
                  'help.robot-staff-read.text',
                )}
              </p>
            </div>
            <button
              type="button"
              className="robot-close"
              aria-label={L('Yopish', 'Close', 'Закрыть', 'help.robot-close.aria')}
              onClick={() => {
                setOpen(false);
                button.current?.focus({ preventScroll: true });
              }}
            >
              <X size={20} aria-hidden="true" />
            </button>
          </header>
          <div className="robot-body">
            {replies > 0 && (
              <a
                className="robot-reply"
                href={
                  '#savollar' +
                  (replies === 1 && feed?.ask?.latest ? '/' + feed.ask.latest.ref : '')
                }
                onClick={() => setOpen(false)}
              >
                {L(
                  'Sizga javob keldi: {count} ta. O‘qish',
                  'You have new answers: {count}. Read',
                  'Вам ответили: {count}. Прочитать',
                  'help.robot-replies.label',
                  { count: replies },
                )}
              </a>
            )}
            <p className="robot-say">
              {base === 'asl'
                ? L(
                    'Salom! Men robotchaman. Saytda nima yoqmadi yoki nima yetishmayapti? Yozing, xodimlarga yetkazaman.',
                    'Hi! I’m the site robot. What did you dislike or miss here? Write it and I’ll pass it to the staff.',
                    'Здравствуйте! Я робот сайта. Что не понравилось или чего не хватает? Напишите, я передам сотрудникам.',
                    'help.robot-hello.text',
                  )
                : L(
                    'Salom! Saytda nima yoqmadi yoki nima yetishmayapti? Yozing, xodimlarga yetkazaman.',
                    'Hi! What did you dislike or miss here? Write it and I’ll pass it to the staff.',
                    'Здравствуйте! Что не понравилось или чего не хватает? Напишите, я передам сотрудникам.',
                    'help.robot-hello-person.text',
                  )}
            </p>
            {sent ? (
              <>
                <p className="robot-say is-me">{sent.msgs[0]?.text}</p>
                <div className="robot-say" role="status">
                  <b>
                    {L(
                      'Rahmat, xabaringiz yetkazildi.',
                      'Thank you, your message was delivered.',
                      'Спасибо, сообщение передано.',
                      'help.robot-delivered.text',
                    )}
                  </b>{' '}
                  {L(
                    'Javob yozilsa, bosh sahifangizda va shu yerda ko‘rasiz.',
                    'When there is an answer, you will see it on your home page and here.',
                    'Ответ появится на вашей главной странице и здесь.',
                    'help.robot-where-answer.text',
                  )}
                </div>
                <div className="robot-actions">
                  <Button asChild variant="outline" size="sm">
                    <a href={'#savollar/' + sent.ref} onClick={() => setOpen(false)}>
                      {L(
                        'Xabarni ko‘rish',
                        'View message',
                        'Открыть сообщение',
                        'help.robot-view-message.label',
                      )}
                    </a>
                  </Button>
                  <Button type="button" size="sm" onClick={again}>
                    {L('Yana yozish', 'Write another', 'Написать ещё', 'help.robot-again.button')}
                  </Button>
                </div>
              </>
            ) : (
              <form onSubmit={submit}>
                <div className="robot-kinds" role="group" aria-label={title}>
                  {kinds.map(([id, Icon, name]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={kind === id}
                      onClick={() => setKind(id)}
                    >
                      <Icon size={16} aria-hidden="true" />
                      {name}
                    </button>
                  ))}
                </div>
                <textarea
                  ref={area}
                  className="input"
                  rows={4}
                  maxLength={2000}
                  aria-label={L(
                    'Xabaringiz',
                    'Your message',
                    'Ваше сообщение',
                    'help.robot-message.aria',
                  )}
                  placeholder={kinds.find(([id]) => id === kind)![3]}
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setEntry(false);
                  }}
                />
                {err && (
                  <p className="ask-note is-error" role="alert">
                    {err}
                  </p>
                )}
                {entry && !user ? (
                  <>
                    <p className="robot-say" role="status">
                      {L(
                        'Javob qaytarishimiz uchun hisobingizga kiring. Yozganingiz saqlanib turadi.',
                        'Sign in so that we can answer you. Your text is kept.',
                        'Войдите, чтобы мы могли вам ответить. Текст сохранится.',
                        'help.robot-sign-in.text',
                      )}
                    </p>
                    <div className="robot-actions">
                      <EntryButtons />
                    </div>
                  </>
                ) : (
                  <div className="robot-actions">
                    <Button type="submit" disabled={busy || text.trim().length < 3}>
                      <Send size={16} aria-hidden="true" />
                      {busy
                        ? L('Yuborilmoqda…', 'Sending…', 'Отправка…', 'help.robot-sending.button')
                        : L('Yuborish', 'Send', 'Отправить', 'help.robot-send.button')}
                    </Button>
                  </div>
                )}
              </form>
            )}
            <button type="button" className="robot-hide" onClick={hide}>
              <EyeOff size={15} aria-hidden="true" />
              {L(
                'Ekrandan yashirish',
                'Hide from the screen',
                'Убрать с экрана',
                'help.robot-hide.button',
              )}
            </button>
          </div>
        </section>
      )}
      <button
        ref={button}
        type="button"
        className="robot-fab"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          title +
          (replies
            ? '. ' +
              L(
                'Yangi javob: {count}',
                'New answers: {count}',
                'Новых ответов: {count}',
                'help.robot-new-answers.aria',
                { count: replies },
              )
            : '')
        }
        onClick={() => setOpen(!open)}
      >
        <RobotFace base={base} />
        {replies > 0 && <em aria-hidden="true">{replies}</em>}
        {!open && (
          <span className="robot-hint" aria-hidden="true">
            {L(
              'Taklif yoki shikoyat bormi?',
              'Any ideas or complaints?',
              'Есть предложение или жалоба?',
              'help.robot-hint.text',
            )}
          </span>
        )}
      </button>
    </>
  );
}
