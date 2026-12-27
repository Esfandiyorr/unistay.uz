'use client';
import { useState } from 'react';
import { HardDriveDownload, Send } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { Lost, Oops, Wait } from '../passport/common';
import { responseError } from '@/lib/outcome';
import { dayText } from '@/lib/points';
import { RemoveButton, SaveBox, usePackLine } from './save';
import { put, setHome, syncNow, useOffline, useOfflineWords } from './store';
import * as core from '../../public/offline-core.js';
import type { Op } from '../../public/offline-core.js';
import type { OfflineHome } from '@/lib/offline';

/* 📥 24: «Telefondagi darslar» (#telefonda): navbat, saqlangan nusxalar, saqlash mumkin bo'lgan darslar va kurs
   egasiga — ruxsat. */
export function OfflinePage() {
  const s = useOffline();
  const { L, W } = useOfflineWords();
  const line = usePackLine();
  const [open, setOpen] = useState<{ id: string; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    await syncNow();
    setBusy(false);
  };
  if (!core.supported())
    return (
      <p className="muted">
        {L(
          'Bu brauzer darsni telefonga saqlay olmaydi. Yangi brauzerda oching.',
          'This browser cannot save lessons. Please use a newer one.',
          'Этот браузер не умеет сохранять уроки. Откройте сайт в новом браузере.',
          'offline.old-browser.text',
        )}
      </p>
    );
  const tests = s.ops.filter((o) => o.kind === 'test').reverse();
  const free = (s.home?.lessons || []).filter((l) => !s.packs.some((p) => p.lesson === l.id));
  const courses = [...new Map(free.map((l) => [l.course, l.courseTitle]))];
  return (
    <div className="pp of">
      <header className="page-heading pp-head">
        <div>
          <h1>{W.title}</h1>
          <p>
            {L(
              'Darsni saqlang va internetsiz o‘qing. Mashq javoblari internet qaytganda serverga boradi.',
              'Save a lesson and read it offline. Exercise answers go to the server once you are back online.',
              'Сохраните урок и читайте без интернета. Ответы уйдут на сервер, когда появится связь.',
              'offline.page.about',
            )}
          </p>
        </div>
      </header>
      {(s.waiting.length > 0 || tests.length > 0) && (
        <section className="panel of-box" data-testid="offline-queue">
          <h2>{W.works}</h2>
          <p role="status">
            {s.waiting.length ? put(W.unsent, { n: s.waiting.length }) : W.allSent}
          </p>
          <Oops
            text={
              !s.error || !s.waiting.length
                ? ''
                : s.error === 'LOGIN' || s.error === 'OTHER_ACCOUNT'
                  ? W.login
                  : W.stillHere
            }
          />
          {s.waiting.length > 0 && (
            <Button disabled={busy} onClick={() => void send()}>
              <Send size={16} aria-hidden="true" />
              {W.send}
            </Button>
          )}
          {tests.length > 0 && (
            <ul>
              {tests.map((o) => (
                <Work key={o.id} o={o} />
              ))}
            </ul>
          )}
        </section>
      )}
      <section className="panel of-box" data-testid="offline-packs">
        <h2>
          {L('Saqlangan darslar', 'Saved lessons', 'Сохранённые уроки', 'offline.saved.title')}
        </h2>
        {!s.packs.length ? (
          <p className="muted">
            {L(
              'Hali dars saqlanmagan.',
              'No lessons saved yet.',
              'Пока нет сохранённых уроков.',
              'offline.saved.empty',
            )}
          </p>
        ) : (
          <ul>
            {s.packs.map((p) => {
              const load = s.loads[p.lesson];
              return (
                <li key={p.key}>
                  <span>
                    <b>{p.title}</b>
                    <small>
                      {p.ver
                        ? line(p.n, p.at, p.bytes)
                        : L(
                            'To‘liq yuklanmagan',
                            'Not fully downloaded',
                            'Загружен не полностью',
                            'offline.half.text',
                          )}
                    </small>
                    {p.ver && p.fresh && p.fresh !== p.ver && <small>{W.newVersion}</small>}
                    {load?.on && <progress value={load.got} max={load.total || 1} />}
                  </span>
                  <div className="of-actions">
                    {p.ver && (
                      <Button asChild>
                        <a href={'/offline.html#dars/' + p.lesson}>{W.read}</a>
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      onClick={() => setOpen({ id: p.lesson, title: p.title })}
                    >
                      {p.next
                        ? L('Davom ettirish', 'Continue', 'Продолжить', 'offline.continue.button')
                        : p.fresh && p.fresh !== p.ver
                          ? L('Yangilash', 'Update', 'Обновить', 'offline.update.button')
                          : L('Sozlash', 'Options', 'Настроить', 'offline.options.button')}
                    </Button>
                    <RemoveButton lesson={p.lesson} title={p.title} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      <section className="panel of-box" data-testid="offline-free">
        <h2>
          {L(
            'Saqlash mumkin bo‘lgan darslar',
            'Lessons you can save',
            'Уроки, которые можно сохранить',
            'offline.available.title',
          )}
        </h2>
        {!s.home ? (
          s.error ? (
            <Lost retry={() => void send()} />
          ) : (
            <Wait />
          )
        ) : !free.length ? (
          <p className="muted">
            {L(
              'Hozircha yo‘q. Faqat o‘zingizga ochiq, bepul va muallifi ruxsat bergan darslar saqlanadi.',
              'None right now. You can save only free lessons that are open to you and allowed by their author.',
              'Пока нет. Сохраняются только бесплатные уроки, которые вам открыты и разрешены автором.',
              'offline.available.empty',
            )}
          </p>
        ) : (
          courses.map(([id, title]) => (
            <div key={id}>
              <h3>{title}</h3>
              <ul>
                {free
                  .filter((l) => l.course === id)
                  .map((l) => (
                    <li key={l.id}>
                      <span>
                        <b>{l.title}</b>
                      </span>
                      <Button
                        variant="outline"
                        aria-label={
                          L(
                            'Telefonga saqlash',
                            'Save to device',
                            'Сохранить на устройство',
                            'offline.save-to-device.button',
                          ) +
                          ': ' +
                          l.title
                        }
                        onClick={() => setOpen(l)}
                      >
                        <HardDriveDownload size={16} aria-hidden="true" />
                        {L('Saqlash', 'Save', 'Сохранить', 'offline.save.button')}
                      </Button>
                    </li>
                  ))}
              </ul>
            </div>
          ))
        )}
      </section>
      {s.home?.manage && <Permits list={s.home.manage} />}
      <p className="muted">
        {L(
          'Pullik kurs va yakuniy imtihon faqat onlayn ochiladi. Dars yopilsa, internetsiz telefon buni darhol bilmaydi: nusxa keyingi ulanishda o‘chadi.',
          'Paid courses and the final exam are online only. If a lesson is closed, an offline device cannot know at once: the copy is removed at the next connection.',
          'Платные курсы и итоговый экзамен доступны только онлайн. Если урок закроют, устройство без интернета узнает об этом не сразу: копия удалится при следующем подключении.',
          'offline.limits.text',
        )}
      </p>
      {open && <SaveBox lesson={open.id} title={open.title} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Work({ o }: { o: Op }) {
  const { lang } = useApp();
  const { W } = useOfflineWords();
  const r = o.result || {};
  const why = {
    late: W.whyLate,
    attempts: W.whyAttempts,
    staff: W.whyStaff,
    version: W.whyVersion,
    closed: W.whyClosed,
  }[r.why as string];
  return (
    <li>
      <span>
        <b>{o.title}</b>
        <small>
          <i data-state={o.state}>{W[o.state]}</i> · {put(W.attempt, { n: o.attempt })} ·{' '}
          {dayText(new Date(o.at + 18_000_000).toISOString().slice(0, 10), lang)}
        </small>
        <small>
          {[
            r.total !== undefined && put(W.right, { right: r.right, total: r.total }),
            !!r.added && r.added > 0 && put(W.added, { n: r.added }),
            why,
          ]
            .filter(Boolean)
            .join(' ')}
        </small>
      </span>
    </li>
  );
}

/** Kurs egasi (o'qituvchi) yoki administrator: darslarni telefonga saqlashga ruxsat. */
function Permits({ list }: { list: NonNullable<OfflineHome['manage']> }) {
  const { request } = useApp();
  const { L } = useOfflineWords();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const change = async (course: string, allow: boolean) => {
    setBusy(course);
    setError('');
    try {
      const r = await request('/api/offline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'permit', course, allow }),
      });
      if (!r.ok) throw await responseError(r);
      setHome(await r.json());
      await syncNow();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  return (
    <section className="panel of-box" data-testid="offline-permits">
      <h2>
        {L(
          'Saqlashga ruxsat',
          'Permission to save',
          'Разрешение на сохранение',
          'offline.permits.title',
        )}
      </h2>
      <p className="muted">
        {L(
          'Belgilangan kursning darslarini o‘quvchilar telefoniga saqlay oladi. Belgini olib tashlasangiz, nusxalar keyingi ulanishda o‘chadi.',
          'Learners can save lessons of the ticked courses. If you untick one, copies are removed at the next connection.',
          'Уроки отмеченных курсов можно сохранять на устройство. Если снять отметку, копии удалятся при следующем подключении.',
          'offline.permits.text',
        )}
      </p>
      <Oops text={error} />
      <ul>
        {list.map((c) => (
          <li key={c.id}>
            <label>
              <input
                type="checkbox"
                checked={c.allowed && !c.paid}
                disabled={c.paid || !!busy}
                onChange={(e) => void change(c.id, e.target.checked)}
              />
              <span>
                <b>{c.title}</b>
                {c.paid && (
                  <small>
                    {L(
                      'Pullik kurs: faqat onlayn',
                      'Paid course: online only',
                      'Платный курс: только онлайн',
                      'offline.paid.text',
                    )}
                  </small>
                )}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}
