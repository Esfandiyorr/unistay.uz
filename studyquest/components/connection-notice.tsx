'use client';
import { useEffect, useState } from 'react';
import { useApp } from './provider';
import { put, syncNow, useOffline, useOfflineWords } from './offline/store';
import { tr } from '@/lib/points';
export function ConnectionNotice() {
  const { lang } = useApp(),
    { on, packs, waiting, error } = useOffline(),
    { W } = useOfflineWords(),
    [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  // 📥 24: internet bor, lekin telefondagi mashq hali yetib bormagan
  if (!offline)
    return on && error && waiting.some((o) => o.kind === 'test') ? (
      <div className="connection-notice" role="status">
        {put(W.unsent, { n: waiting.length })}
        <button type="button" onClick={() => void syncNow()}>
          {W.send}
        </button>
      </div>
    ) : null;
  return (
    <div className="connection-notice" role="status">
      {tr(
        lang,
        'Internet yo‘q. Yuklab olingan matnni o‘qishingiz mumkin. Shaxsiy qayd qoralamasi qurilmada saqlanadi; ballni yuborish uchun ulanish kerak.',
        'Offline. You can read downloaded text. Personal note drafts stay on this device; submitting scores requires a connection.',
        'Нет сети. Можно читать скачанный текст. Черновики заметок сохраняются на устройстве; для отправки баллов нужно подключение.',
        'status.offline-can-read-downloaded.text',
      )}
      {on && packs.some((p) => p.ver) && <a href="/offline.html">{W.title}</a>}
    </div>
  );
}
