'use client';
import { useState } from 'react';
import { Eye, Save } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { useSkin } from '../skin';
import { useL } from './common';
import { DEFAULT_SKIN, SKINS, skinName, skinNote } from '@/lib/skins';

/* 🎨 Administrator: dizaynlar modulini yopadi (standart), sinov guruhlariga yoki hammaga ochadi; kim foydalanishini
   (faqat faol Premium obunachi yoki hamma, Premiumsiz) va o'zi tanlamaganlarga qaysi dizayn ko'rsatilishini hal
   qiladi. Foydalanuvchi baribir boshqasini tanlashi yoki asl dizaynga qaytishi mumkin. Yopilsa — hamma darhol asl
   dizaynda, tanlovlar o'chirilmaydi. Server sozlamasi
   UNISTAY_MODULES=-skins bo'lsa — bu yerdan ochib bo'lmaydi. Dizayn rasmlari — «Rasmlar kutubxonasi»da
   (illustration-admin.tsx) yoki «Ko'rib chiqish» + «Tahrirlashni boshlash» bilan sahifaning o'zida. */
export function SkinAdmin({ compact = false }: { compact?: boolean }) {
  const [previewKey, setPreviewKey] = useState('daftar');
  const { request, toast, lang } = useApp();
  const L = useL();
  const { view, setPreview, reload } = useSkin();
  const config = view?.config;
  const [mode, setMode] = useState<'off' | 'pilot' | 'all' | null>(null);
  const [groups, setGroups] = useState<string | null>(null);
  const [access, setAccess] = useState<'premium' | 'all' | null>(null);
  const [standard, setStandard] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!view?.staff || !config) return null;
  const m = mode ?? config.mode;
  const g = groups ?? config.groups.join(', ');
  const who = access ?? config.access;
  const std = standard ?? config.default;
  const submit = async () => {
    if (
      std !== config.default &&
      !window.confirm(
        L(
          'Standartni o‘zgartirish avvalgi shaxsiy tanlovlardan ustun turadi. Tasdiqlaysizmi?',
          'This default overrides earlier selections. Continue?',
          'Новый вид заменит прошлый выбор. Продолжить?',
        ),
      )
    )
      return;
    setBusy(true);
    try {
      const r = await request('/api/skin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: m,
          expect: config.at,
          groups:
            m === 'pilot'
              ? g
                  .split(/[,;\n]/)
                  .map((x) => x.trim())
                  .filter(Boolean)
              : [],
          access: who,
          default: std,
        }),
      });
      const v = (await r.json().catch(() => null)) as { error?: string } | null;
      if (r.status === 409) reload();
      if (!r.ok) throw new Error(v?.error || L('Saqlanmadi', 'Not saved', 'Не сохранено'));
      reload();
      setMode(null);
      setGroups(null);
      setAccess(null);
      setStandard(null);
      toast(L('Saqlandi', 'Saved', 'Сохранено'));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const options: [typeof m, string, string][] = [
    [
      'off',
      L('Yopiq', 'Closed', 'Закрыто'),
      L(
        'Hamma asl dizaynda. Tanlovlar saqlanib qoladi.',
        'Everyone sees the original design. Choices are kept.',
        'У всех исходный дизайн. Выбор сохраняется.',
      ),
    ],
    [
      'pilot',
      L('Sinov guruhlari', 'Pilot groups', 'Пилотные группы'),
      L(
        'Faqat ko‘rsatilgan guruhlardagi foydalanuvchilar uchun.',
        'Only for users in these groups.',
        'Только для пользователей из этих групп.',
      ),
    ],
    [
      'all',
      L('Hammaga', 'Everyone', 'Всем'),
      L('Barcha guruhlar uchun.', 'For all groups.', 'Для всех групп.'),
    ],
  ];
  const accessOptions: [typeof who, string, string][] = [
    [
      'premium',
      L('Faqat Premium obunachilar', 'Premium subscribers only', 'Только подписчики Premium'),
      L(
        'Obunasizlar asl dizaynda qoladi, ularga reklama yoki qulflangan karta ko‘rinmaydi.',
        'Others keep the original design and see no ads or locked cards.',
        'Остальные остаются в исходном дизайне без рекламы и замков.',
      ),
    ],
    [
      'all',
      L('Hamma foydalanuvchilar', 'All users', 'Все пользователи'),
      L(
        'Premiumsiz ham: har bir foydalanuvchi dizaynni tanlay oladi.',
        'Without Premium too: every user can pick a design.',
        'И без Premium: выбрать дизайн может каждый.',
      ),
    ],
  ];
  return (
    <section className="bo-card skin-admin" aria-labelledby="skin-admin-title">
      <h3 id="skin-admin-title">{L('Dizaynlar', 'Designs', 'Дизайны')}</h3>
      <fieldset className="skin-admin-modes">
        <legend className="skin-admin-legend">{L('Holat', 'Status', 'Состояние')}</legend>
        {options.map(([key, name, hint]) => (
          <label key={key} className={'skin-admin-mode' + (m === key ? ' on' : '')}>
            <input
              type="radio"
              name="skin-mode"
              value={key}
              checked={m === key}
              onChange={() => setMode(key)}
            />
            <span>
              <b>{name}</b>
              <small>{hint}</small>
            </span>
          </label>
        ))}
      </fieldset>
      {m !== 'off' && (
        <>
          <fieldset className="skin-admin-modes">
            <legend className="skin-admin-legend">
              {L('Kim foydalanadi', 'Who can use them', 'Кто может пользоваться')}
            </legend>
            {accessOptions.map(([key, name, hint]) => (
              <label key={key} className={'skin-admin-mode' + (who === key ? ' on' : '')}>
                <input
                  type="radio"
                  name="skin-access"
                  value={key}
                  checked={who === key}
                  onChange={() => setAccess(key)}
                />
                <span>
                  <b>{name}</b>
                  <small>{hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <fieldset className="skin-admin-modes">
            <legend className="skin-admin-legend">
              {L('Standart dizayn', 'Default design', 'Дизайн по умолчанию')}
            </legend>
            {SKINS.filter((x) => x.status === 'active').map((x) => (
              <label key={x.key} className={'skin-admin-mode' + (std === x.key ? ' on' : '')}>
                <input
                  type="radio"
                  name="skin-default"
                  value={x.key}
                  checked={std === x.key}
                  onChange={() => setStandard(x.key)}
                />
                <span>
                  <b>{skinName(x, lang)}</b>
                  <small>
                    {x.key === DEFAULT_SKIN
                      ? L('Avvalgi ko‘rinish.', 'The usual look.', 'Привычный вид.')
                      : skinNote(x, lang)}
                  </small>
                </span>
              </label>
            ))}
            <small className="bo-hint">
              {L(
                'Standart dizayn o‘zgartirilib saqlansa, hamma shu dizaynni ko‘radi. Keyin har kim o‘zi boshqasini tanlashi yoki asl dizaynga qaytishi mumkin. O‘qituvchi va administratorga qo‘llanmaydi.',
                'When the default design is changed and saved, everyone sees it. After that anyone can pick another or return to the original. Not applied to teachers and administrators.',
                'После сохранения нового дизайна по умолчанию его видят все. Затем каждый может выбрать другой или вернуть исходный. К преподавателям и администраторам не применяется.',
              )}
            </small>
          </fieldset>
        </>
      )}
      {m === 'pilot' && (
        <label className="skin-admin-groups">
          {L('Guruhlar (vergul bilan)', 'Groups (comma separated)', 'Группы (через запятую)')}
          <input
            className="input"
            value={g}
            onChange={(e) => setGroups(e.target.value)}
            placeholder="AP-223, MB-101"
          />
        </label>
      )}
      {(mode !== null || groups !== null || access !== null || standard !== null) && (
        <p role="status">
          {L('Saqlanmagan o‘zgarishlar', 'Unsaved changes', 'Несохранённые изменения')} ·{' '}
          {m === 'pilot' ? g : options.find((o) => o[0] === m)?.[1]}{' '}
          {m !== 'off' && accessOptions.find((o) => o[0] === who)?.[1]}
        </p>
      )}
      <div className="row-actions">
        <Button size="sm" disabled={busy} onClick={() => void submit()}>
          <Save size={15} /> {L('Saqlash', 'Save', 'Сохранить')}
        </Button>
        {!compact && (
          <label className="ad-field">
            {L('Namuna', 'Sample', 'Образец')}
            <select value={previewKey} onChange={(e) => setPreviewKey(e.target.value)}>
              {SKINS.map((x) => (
                <option key={x.key} value={x.key}>
                  {skinName(x, lang)}
                </option>
              ))}
            </select>
          </label>
        )}
        {!compact && (
          <Button size="sm" variant="outline" onClick={() => setPreview(previewKey)}>
            <Eye size={15} />
            {L('Ko‘rib chiqish', 'Preview', 'Просмотр')}
          </Button>
        )}
      </div>
      {config.at > 0 && (
        <small className="bo-hint">
          {config.by} · {new Date(config.at).toLocaleString()}
        </small>
      )}
      <p className="bo-hint">
        {L(
          'Rasmlar kutubxonasida har bir dizayn uchun bosh rasm, bo‘lim va mavzu muqovalarini almashtiring.',
          'Change home, section and topic images in the picture library.',
          'Меняйте иллюстрации и обложки тем в библиотеке картинок.',
        )}
      </p>
    </section>
  );
}
