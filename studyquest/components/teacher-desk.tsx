'use client';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  Banknote,
  BookOpenText,
  MessageCircleQuestion,
  UsersRound,
} from 'lucide-react';
import { useApp } from './provider';
import { Button } from './ui/button';
import { settingsPath } from './nav';
import { useL } from './courses/parts';
import { money } from '@/lib/commerce/money';
import type { DeskWork, TeacherDesk } from '@/lib/teacher-desk';

/* 👩‍🏫 [53]: o'qituvchi kirganda birinchi ko'radigan qism — guruhlari, javob kutayotganlar, kurslari va o'z sotuvi.
   Shaxsiy o'qish bo'limi pastda o'z joyida qoladi. Sonlar serverdan (lib/server/teacher-desk.ts), begona ish yo'q. */
export function TeacherDeskPanel() {
  const { data } = useApp();
  // eski rejim va boshqa rollarda chiqmaydi
  if (data?.user?.role !== 'teacher' || !data.enabledModules || !data.cabinet) return null;
  return <Desk />;
}
function Desk() {
  const { data, lang, request } = useApp();
  const L = useL();
  const [v, setV] = useState<TeacherDesk | null>(null);
  const [lost, setLost] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await request('/api/cabinet?teacher=1');
      if (!r.ok) throw new Error();
      setV(await r.json());
      setLost(false);
    } catch {
      setLost(true);
    }
  }, [request]);
  useEffect(() => void load(), [load]);
  const missing = (
    <span className="td-lost">
      {L('Ma’lumot olinmadi', 'Could not load', 'Не удалось загрузить', 'home.desk-lost.text')}{' '}
      <button type="button" className="text-link" onClick={() => void load()}>
        {L('Qayta urinish', 'Try again', 'Повторить', 'home.desk-retry.button')}
      </button>
    </span>
  );
  const card = (href: string, icon: ReactNode, title: string, body: ReactNode) => (
    <li>
      <h3>
        <a href={'#' + href}>
          {icon} {title} <ArrowRight size={16} aria-hidden="true" />
        </a>
      </h3>
      <div>{body}</div>
    </li>
  );
  const works = (name: string, list: DeskWork[]) =>
    !!list.length && (
      <div>
        <small>{name}</small>
        <ul>
          {list.slice(0, 3).map((w) => (
            <li key={w.id}>
              <a href={'#muharrir/' + w.id}>{w.title}</a>
              {w.note && <small>{w.note}</small>}
            </li>
          ))}
          {list.length > 3 && <li className="muted">+{list.length - 3}</li>}
        </ul>
      </div>
    );
  return (
    <section className="panel teacher-desk" aria-labelledby="teacher-desk-h">
      <h2 id="teacher-desk-h">
        {L('Ustoz ishlari', 'Teaching', 'Преподавание', 'home.teacher-desk.title')}
      </h2>
      {lost && !v ? (
        <p>{missing}</p>
      ) : !v ? (
        <div className="skeleton cx-skeleton" />
      ) : v.mfa ? (
        <div className="td-mfa">
          <p>
            {L(
              'Guruhlar, kurslar va sotuvni ko‘rish uchun ikki bosqichli kirishni yoqing.',
              'Turn on two-step sign-in to see groups, courses and sales.',
              'Включите двухэтапный вход, чтобы видеть группы, курсы и продажи.',
              'home.desk-mfa.text',
            )}
          </p>
          <Button asChild size="sm">
            <a href={'#' + settingsPath(data)}>
              {L('Profilga o‘tish', 'Open profile', 'Открыть профиль', 'home.desk-mfa.button')}
            </a>
          </Button>
        </div>
      ) : (
        <ul className="td-cards">
          {v.groups !== undefined &&
            card(
              'hisoblar',
              <UsersRound size={18} aria-hidden="true" />,
              L('Guruhlarim', 'My groups', 'Мои группы', 'home.desk-groups.title'),
              v.groups === null ? (
                missing
              ) : v.groups.length ? (
                <ul>
                  {v.groups.slice(0, 5).map((g) => (
                    <li key={g.id}>
                      <b>{g.id}</b>{' '}
                      {L('{n} kishi', '{n} people', '{n} чел.', 'home.desk-people.text', {
                        n: g.n,
                      })}
                    </li>
                  ))}
                  {v.groups.length > 5 && <li className="muted">+{v.groups.length - 5}</li>}
                </ul>
              ) : (
                <p className="muted">
                  {L(
                    'Guruh biriktirilmagan. Uni administrator biriktiradi.',
                    'No groups yet. The administrator assigns them.',
                    'Групп пока нет. Их назначает администратор.',
                    'home.desk-no-groups.empty',
                  )}
                </p>
              ),
            )}
          {(v.asks !== undefined || v.joins !== undefined) &&
            card(
              v.asks ? 'savollar' : v.joins ? 'hisoblar' : 'savollar',
              <MessageCircleQuestion size={18} aria-hidden="true" />,
              L(
                'Tekshirishni kutmoqda',
                'Waiting for you',
                'Ждут проверки',
                'home.desk-wait.title',
              ),
              <ul>
                {v.asks !== undefined && (
                  <li>
                    {v.asks === null ? (
                      missing
                    ) : (
                      <a href="#savollar">
                        {L(
                          'Dars savollari: {n}',
                          'Lesson questions: {n}',
                          'Вопросы по урокам: {n}',
                          'home.desk-asks.text',
                          { n: v.asks },
                        )}
                      </a>
                    )}
                  </li>
                )}
                {v.joins !== undefined && (
                  <li>
                    {v.joins === null ? (
                      missing
                    ) : (
                      <a href="#hisoblar">
                        {L(
                          'Guruhga so‘rovlar: {n}',
                          'Group requests: {n}',
                          'Заявки в группу: {n}',
                          'home.desk-joins.text',
                          { n: v.joins },
                        )}
                      </a>
                    )}
                  </li>
                )}
              </ul>,
            )}
          {v.works !== undefined &&
            card(
              'muharrir',
              <BookOpenText size={18} aria-hidden="true" />,
              L('Kurslarim', 'My courses', 'Мои курсы', 'home.desk-works.title'),
              v.works === null ? (
                missing
              ) : v.works.drafts.length + v.works.review.length + v.works.answers.length ? (
                <>
                  {works(
                    L('Ko‘rik javobi', 'Review answer', 'Ответ проверки', 'home.desk-answers.text'),
                    v.works.answers,
                  )}
                  {works(
                    L('Ko‘rikda', 'Under review', 'На проверке', 'home.desk-review.text'),
                    v.works.review,
                  )}
                  {works(
                    L('Qoralama', 'Drafts', 'Черновики', 'home.desk-drafts.text'),
                    v.works.drafts,
                  )}
                </>
              ) : (
                <p className="muted">
                  {v.works.live
                    ? L('Saytda: {n}', 'Published: {n}', 'На сайте: {n}', 'home.desk-live.text', {
                        n: v.works.live,
                      })
                    : L(
                        'Hali kurs yo‘q. Bo‘sh kurs yoki uch darsli andozadan boshlang.',
                        'No courses yet. Start blank or from the three-lesson template.',
                        'Курсов пока нет. Начните с пустого или с шаблона на три урока.',
                        'home.desk-no-works.empty',
                      )}
                </p>
              ),
            )}
          {v.sales !== undefined &&
            card(
              'daromad/savdo',
              <Banknote size={18} aria-hidden="true" />,
              L('Sotuvlarim', 'My sales', 'Мои продажи', 'home.desk-sales.title'),
              v.sales === null ? (
                missing
              ) : (
                <ul>
                  <li>
                    {L('Sotildi: {n}', 'Sold: {n}', 'Продано: {n}', 'home.desk-sold.text', {
                      n: v.sales.sold,
                    })}
                  </li>
                  <li>
                    {L('Ulushim: {s}', 'My share: {s}', 'Моя доля: {s}', 'home.desk-share.text', {
                      s: money(v.sales.share, lang),
                    })}
                  </li>
                  <li>
                    {L(
                      'Hozir yechish mumkin: {s}',
                      'Can be withdrawn now: {s}',
                      'Можно вывести: {s}',
                      'home.desk-free.text',
                      { s: money(v.sales.free, lang) },
                    )}
                  </li>
                </ul>
              ),
            )}
        </ul>
      )}
    </section>
  );
}
