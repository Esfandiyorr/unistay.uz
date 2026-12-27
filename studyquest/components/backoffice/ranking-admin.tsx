'use client';
import { useState } from 'react';
import { Save } from 'lucide-react';
import { Button } from '../ui/button';
import { useApp } from '../provider';
import { useAdminView, useL } from './common';
import type { RankingScope, RankingSetting } from '@/lib/ranking';

/* 🏆 Reytingda kim kimni ko'radi: har kim faqat o'z guruhini (standart) yoki umumiy reyting. Qoidani server har so'rovda
   tekshiradi (lib/server/ranking-scope.ts) — bu yerda faqat tanlov. */
export function RankingAdmin() {
  const { refresh } = useApp();
  const L = useL();
  const { data, error, busy, act } = useAdminView<RankingSetting>('rankingScope', 'rankingScope');
  const [pick, setPick] = useState<RankingScope | null>(null);
  if (error) return <p className="error-state">{error}</p>;
  if (!data) return <div className="skeleton h-48" />;
  const scope = pick || data.scope;
  const options: [RankingScope, string, string][] = [
    [
      'group',
      L('Faqat o‘z guruhi', 'Own group only', 'Только своя группа'),
      L(
        'Har kim faqat o‘z guruhidagilarning ismi, bali va o‘rnini ko‘radi (standart). O‘qituvchi — o‘z guruhlarini.',
        'Everyone sees names, points and places of their own group only (default). Teachers see their own groups.',
        'Каждый видит имена, баллы и места только своей группы (по умолчанию). Преподаватель — свои группы.',
      ),
    ],
    [
      'all',
      L('Umumiy reyting', 'Overall ranking', 'Общий рейтинг'),
      L(
        'Guruhi tasdiqlangan hamma foydalanuvchi barcha guruhlarni bitta ro‘yxatda ko‘radi, guruh bo‘yicha ham ajrata oladi.',
        'Everyone with an approved group sees all groups in one list and can filter it by group.',
        'Все с подтверждённой группой видят все группы в одном списке и могут выбрать отдельную группу.',
      ),
    ],
  ];
  const save = async () => {
    try {
      await act({ op: scope }, 'save', L('Saqlandi', 'Saved', 'Сохранено'));
      setPick(null);
      await refresh();
    } catch {
      // xabar useAdminView ichida chiqdi, tanlov joyida qoladi
    }
  };
  return (
    <section className="bo-card skin-admin" aria-labelledby="ranking-scope" data-scope={data.scope}>
      <h3 id="ranking-scope">
        {L('Reytingda kim ko‘rinadi', 'Who is shown in the ranking', 'Кто виден в рейтинге')}
      </h3>
      <fieldset className="skin-admin-modes">
        <legend className="skin-admin-legend">{L('Tanlang', 'Choose', 'Выберите')}</legend>
        {options.map(([key, name, hint]) => (
          <label key={key} className={'skin-admin-mode' + (scope === key ? ' on' : '')}>
            <input
              type="radio"
              name="ranking-scope"
              value={key}
              checked={scope === key}
              onChange={() => setPick(key)}
            />
            <span>
              <b>{name}</b>
              <small>{hint}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="row-actions">
        <Button size="sm" disabled={!!busy || scope === data.scope} onClick={() => void save()}>
          <Save size={15} /> {L('Saqlash', 'Save', 'Сохранить')}
        </Button>
      </div>
      <p className="bo-hint">
        {L(
          'Siz administrator sifatida doim hamma guruhni ko‘rasiz. Guruhi yo‘q odamga reyting ko‘rsatilmaydi. Profilida reytingdan yashiringan odam ikkala holatda ham ko‘rinmaydi.',
          'As an administrator you always see every group. People without a group do not see the ranking. Anyone hidden in their profile stays hidden either way.',
          'Как администратор вы всегда видите все группы. Тем, у кого нет группы, рейтинг не показывается. Скрывшие себя в профиле не видны в обоих случаях.',
        )}
      </p>
    </section>
  );
}
