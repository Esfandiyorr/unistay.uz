'use client';
import { useEffect, useState } from 'react';
import { Download, HardDriveDownload, Pause, Play, Trash2 } from 'lucide-react';
import * as core from '../../public/offline-core.js';
import { Sheet } from '../admin/kit';
import { Button } from '../ui/button';
import { fileSize } from '../courses/parts';
import { Oops } from '../passport/common';
import { lookAgain, put, remove, start, useLoadError, useOffline, useOfflineWords } from './store';
import { dayText } from '@/lib/points';
import { useApp } from '../provider';
import type { Manifest, PartKind } from '@/lib/offline';

const isoDay = (at?: number) => (at ? new Date(at + 18_000_000).toISOString().slice(0, 10) : '');
/** «2-versiya · 27-dekabr · 45 KB» */
export function usePackLine() {
  const { lang } = useApp();
  const { W } = useOfflineWords();
  return (n?: number, at?: number, bytes?: number) =>
    [
      n && put(W.version, { n }),
      at && put(W.taken, { day: dayText(isoDay(at), lang) }),
      bytes && fileSize(bytes),
    ]
      .filter(Boolean)
      .join(' · ');
}

/** Dars sahifasidagi tugma: faqat egasi ruxsat bergan va shu odamga ochiq darsda ko'rinadi. */
export function OfflineButton({ lesson, title }: { lesson: string; title: string }) {
  const { on, home, packs } = useOffline();
  const { L } = useOfflineWords();
  const [open, setOpen] = useState(false);
  const listed = !!home?.lessons.some((l) => l.id === lesson);
  const missing = on && !!home && !listed;
  useEffect(() => {
    if (missing) lookAgain();
  }, [missing, lesson]);
  if (!on || !listed) return null;
  const saved = packs.some((p) => p.lesson === lesson && p.ver);
  const label = saved
    ? L('Telefonda', 'On device', 'На устройстве', 'offline.on-device.button')
    : L(
        'Telefonga saqlash',
        'Save to device',
        'Сохранить на устройство',
        'offline.save-to-device.button',
      );
  return (
    <>
      <Button
        variant="outline"
        className="reader-video-button of-open"
        title={label}
        aria-label={label}
        onClick={() => setOpen(true)}
      >
        <HardDriveDownload size={17} aria-hidden="true" />
        <span>{label}</span>
      </Button>
      {open && <SaveBox lesson={lesson} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}

export function SaveBox({
  lesson,
  title,
  onClose,
}: {
  lesson: string;
  title: string;
  onClose: () => void;
}) {
  const { packs, loads } = useOffline();
  const { L, W } = useOfflineWords();
  const errorText = useLoadError();
  const line = usePackLine();
  const pack = packs.find((p) => p.lesson === lesson);
  const load = loads[lesson];
  const [m, setM] = useState<Manifest | null>(null);
  const [error, setError] = useState('');
  const [again, setAgain] = useState(0);
  const [picked, setPicked] = useState<PartKind[] | null>(null);
  useEffect(() => {
    let live = true;
    setError('');
    core.manifest(lesson).then(
      (v) => live && setM(v),
      (e) => live && setError(e.code || 'NET'),
    );
    return () => {
      live = false;
    };
  }, [lesson, again]);
  const have = (['text', 'quiz', 'pics'] as PartKind[]).filter((p) =>
    m?.items.some((x) => x.part === p),
  );
  const parts = (picked || pack?.next?.parts || pack?.parts || have).filter((p) =>
    have.includes(p),
  );
  const total = m ? core.sizeOf(core.wanted(m, parts)) : 0;
  const name = {
    text: L('Matn', 'Text', 'Текст', 'offline.part-text.label'),
    pics: L('Rasmlar', 'Pictures', 'Картинки', 'offline.part-pics.label'),
    quiz: L(
      'Mashq ({n} ta savol)',
      'Exercise ({n} questions)',
      'Упражнение (вопросов: {n})',
      'offline.part-quiz.label',
      { n: m?.questions || 0 },
    ),
  };
  const half = !load?.on && !!pack?.next;
  const same =
    !!pack?.ver &&
    pack.ver === m?.ver &&
    parts.length === pack.parts?.length &&
    parts.every((p) => pack.parts!.includes(p));
  return (
    <Sheet
      title={L(
        'Telefonga saqlash',
        'Save to device',
        'Сохранить на устройство',
        'offline.save-to-device.title',
      )}
      closeLabel={L('Yopish', 'Close', 'Закрыть', 'offline.close.aria')}
      onClose={onClose}
    >
      <div className="of-save">
        <p>
          <b>{title}</b>
          {pack?.ver && <small>{line(pack.n, pack.at, pack.bytes)}</small>}
        </p>
        {error ? (
          <>
            <Oops text={errorText(error)} />
            <Button variant="outline" onClick={() => setAgain((n) => n + 1)}>
              {W.retry}
            </Button>
          </>
        ) : !m ? (
          <p className="muted" role="status">
            {L(
              'Hajmi aniqlanmoqda…',
              'Checking the size…',
              'Определяем размер…',
              'offline.size.text',
            )}
          </p>
        ) : (
          <>
            <fieldset disabled={!!load?.on}>
              <legend>
                {L(
                  'Nima saqlansin?',
                  'What should be saved?',
                  'Что сохранить?',
                  'offline.what-to-save.label',
                )}
              </legend>
              {have.map((p) => (
                <label key={p}>
                  <input
                    type="checkbox"
                    checked={parts.includes(p)}
                    disabled={p === 'text'}
                    onChange={(e) =>
                      setPicked(e.target.checked ? [...parts, p] : parts.filter((x) => x !== p))
                    }
                  />
                  <span>{name[p]}</span>
                  <small>{fileSize(core.sizeOf(core.wanted(m, [p])))}</small>
                </label>
              ))}
            </fieldset>
            <p className="muted">
              {put(W.version, { n: m.n })} ·{' '}
              {L(
                'jami {size}. Video, PDF va jonli qismlar onlayn qoladi.',
                '{size} in total. Video, PDF and interactive parts stay online.',
                'всего {size}. Видео, PDF и интерактив остаются онлайн.',
                'offline.total.text',
                { size: fileSize(total) },
              )}
            </p>
            {load?.on && (
              <div role="status">
                <progress value={load.got} max={load.total || 1} />
                <small>
                  {fileSize(load.got)} / {fileSize(load.total)}
                </small>
              </div>
            )}
            <Oops text={load?.on ? '' : errorText(load?.error)} />
            <div className="of-actions">
              {load?.on ? (
                <Button variant="outline" onClick={load.stop}>
                  <Pause size={16} aria-hidden="true" />
                  {L('To‘xtatib turish', 'Pause', 'Приостановить', 'offline.pause.button')}
                </Button>
              ) : same && !half ? (
                <Button asChild>
                  <a href={'/offline.html#dars/' + lesson}>
                    <Play size={16} aria-hidden="true" />
                    {L(
                      'Saqlangan nusxani ochish',
                      'Open the saved copy',
                      'Открыть сохранённую копию',
                      'offline.open-copy.button',
                    )}
                  </a>
                </Button>
              ) : (
                <Button onClick={() => void start(lesson, parts)}>
                  <Download size={16} aria-hidden="true" />
                  {half
                    ? L('Davom ettirish', 'Continue', 'Продолжить', 'offline.continue.button')
                    : pack?.ver
                      ? L('Yangilash', 'Update', 'Обновить', 'offline.update.button')
                      : L('Saqlash', 'Save', 'Сохранить', 'offline.save.button')}
                </Button>
              )}
              {pack && <RemoveButton lesson={lesson} title={title} />}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
export function RemoveButton({ lesson, title }: { lesson: string; title: string }) {
  const { L } = useOfflineWords();
  const text = L(
    'Qurilmadan olib tashlash',
    'Remove from device',
    'Удалить с устройства',
    'offline.remove.button',
  );
  return (
    <Button variant="ghost" aria-label={text + ': ' + title} onClick={() => void remove(lesson)}>
      <Trash2 size={16} aria-hidden="true" />
      {text}
    </Button>
  );
}
