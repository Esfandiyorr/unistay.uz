'use client';
import { Check, X } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { LoadFail, timeText, useAdminData } from './kit';

/* 👥 Guruhga qo'shilish so'rovlari: administrator va uning yordamchisi uchun (#ishlar/guruhlar). «Hisoblar» sahifasi
   ochilmaydi — bu yerda faqat tasdiqlash yoki rad etish bor. */
type Row = {
  id: string;
  name: string;
  login: string | null;
  group: string;
  course: string;
  at: number;
};
export function GroupRequests() {
  const { data: app, toast } = useApp();
  const { data, error, busy, setBusy, load, send } = useAdminData<{ requests: Row[] }>(
    '/api/accounts?view=groupRequests',
  );
  if (!data)
    return error ? (
      <LoadFail detail={error.message} retry={load} busy={busy === 'load'} />
    ) : (
      <div className="skeleton h-40" />
    );
  const decide = async (r: Row, approve: boolean) => {
    setBusy(r.id);
    try {
      await send('/api/accounts', {
        action: 'groupRequest',
        userId: r.id,
        group: r.group,
        approve,
      });
      toast(approve ? `${r.name} — ${r.group} guruhiga qo‘shildi` : 'So‘rov rad etildi');
    } catch (e) {
      toast((e as Error).message);
    }
    await load();
  };
  if (!data.requests.length) return <p className="empty-state">Guruhga qo‘shilish so‘rovi yo‘q.</p>;
  return (
    <section className="bo-card">
      <p className="bo-hint">
        Bu foydalanuvchilar o‘zi guruh tanlagan. Darslar ularga allaqachon ochiq; tasdiqlansa, guruh
        ro‘yxati va reytingiga qo‘shiladi.
      </p>
      <ul className="session-list">
        {data.requests.map((r) => (
          <li key={r.id}>
            <div>
              <b>{r.name}</b>
              <small>
                {[
                  r.group,
                  r.login,
                  timeText(r.at),
                  r.course && (app?.courses.find((c) => c.id === r.course)?.title || r.course),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </div>
            <div className="row-actions">
              <Button size="sm" disabled={!!busy} onClick={() => void decide(r, true)}>
                <Check size={15} aria-hidden="true" /> Tasdiqlash
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!!busy}
                onClick={() => void decide(r, false)}
              >
                <X size={15} aria-hidden="true" /> Rad etish
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
