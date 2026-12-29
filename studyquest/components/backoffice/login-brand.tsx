'use client';
import { useState } from 'react';
import { Pencil, RotateCcw, Upload } from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import {
  LOGIN_LOOKS,
  LOGIN_TEXT_MAX,
  LOGIN_TITLE_MAX,
  loginDesigns,
  loginWords,
  type LoginLogo,
  type LoginLook,
  type LoginTri,
  type LoginWords,
} from '@/lib/login-design';
import { WORDMARK, WORDMARK_DARK } from '@/lib/wordmark';
import { useL } from './common';
import { fit, Modal } from './illustration-admin';

/* 🏷 «Kirish oynasi rasmi» → «Logotip va yozuvlar»: kirish oynasining logotipi (och va to'q fon uchun) hamda har
   ko'rinishning sarlavhasi va izohi, uch tilda. Tekshiruv — serverda (lib/server/login-art.ts). */
type Kind = 'light' | 'dark';
export type SavedWords = Partial<Record<LoginLook, LoginWords>>;
type Post = (body: Record<string, unknown>, message: string) => Promise<boolean>;

export function useLookName() {
  const L = useL();
  return (x: LoginLook) =>
    x === 'asl' ? L('Asl ko‘rinish', 'Original', 'Исходный') : L(...loginDesigns[x]);
}

export function LoginBrand({
  look,
  words,
  logo,
  busy,
  post,
  upload,
  edit,
}: {
  look: LoginLook;
  words: SavedWords;
  logo: LoginLogo | null;
  busy: boolean;
  post: Post;
  upload: (kind: Kind, file: Blob) => Promise<boolean>;
  edit: (look: LoginLook) => void;
}) {
  const { lang } = useApp();
  const L = useL();
  const nameOf = useLookName();
  const [error, setError] = useState('');
  const shown = (part: 'title' | 'text') =>
    words[look]?.[part]?.[lang] || L(...loginWords[look][part]);
  const tiles: { kind: Kind; name: string; src: string; own: boolean; plate?: boolean }[] = [
    {
      kind: 'light',
      name: L('Och fonda', 'On a light background', 'На светлом фоне'),
      src: logo?.src || WORDMARK,
      own: !!logo,
    },
    {
      kind: 'dark',
      name: L('To‘q fonda', 'On a dark background', 'На тёмном фоне'),
      src: logo?.dark || logo?.src || WORDMARK_DARK,
      own: !!logo?.dark,
      plate: !!logo && !logo.dark,
    },
  ];
  return (
    <section className="lb-brand" aria-labelledby="lb-title">
      <h3 id="lb-title">{L('Logotip va yozuvlar', 'Logo and wording', 'Логотип и надписи')}</h3>
      <p className="bo-hint">
        {L(
          'Kirish oynasidagi logotip va yozuvlarni shu yerdan almashtirasiz. Logotip hamma ko‘rinishda bir xil, yozuvlar har ko‘rinishda alohida.',
          'Change the logo and the wording of the sign-in page here. The logo is shared by all looks, the wording is separate for each.',
          'Здесь меняются логотип и надписи окна входа. Логотип общий для всех вариантов, надписи у каждого свои.',
        )}
      </p>
      <div className="lb-grid">
        {tiles.map((x) => (
          <div key={x.kind} className="lb-tile" data-logo={x.kind}>
            <b>{x.name}</b>
            <span className={'lb-logo is-' + x.kind}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={x.plate ? 'la-plate' : undefined} src={x.src} alt="" />
            </span>
            <div className="ill-actions">
              {(x.kind === 'light' || logo) && (
                <label className="lb-pick" data-busy={busy || undefined}>
                  <Upload size={15} aria-hidden="true" />{' '}
                  {L('Logotipni almashtirish', 'Change the logo', 'Заменить логотип')}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/avif"
                    disabled={busy}
                    aria-label={
                      L('Logotipni almashtirish', 'Change the logo', 'Заменить логотип') +
                      ': ' +
                      x.name
                    }
                    onChange={async (e) => {
                      const input = e.currentTarget;
                      const file = input.files?.[0];
                      if (!file) return;
                      setError('');
                      try {
                        await upload(x.kind, await fit(file));
                      } catch (err) {
                        setError((err as Error).message);
                      }
                      input.value = '';
                    }}
                  />
                </label>
              )}
              {x.own && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    void post(
                      { op: 'logo-off', kind: x.kind },
                      L('Logotip qaytarildi', 'Logo restored', 'Логотип возвращён'),
                    )
                  }
                >
                  <RotateCcw size={15} />{' '}
                  {x.kind === 'light'
                    ? L('Sayt logotipiga qaytish', 'Use the site logo', 'Вернуть логотип сайта')
                    : L('Olib tashlash', 'Remove', 'Убрать')}
                </Button>
              )}
            </div>
          </div>
        ))}
        <div className="lb-tile">
          <b>
            {L('Yozuvlar', 'Wording', 'Надписи')} · {nameOf(look)}
          </b>
          <span className="lb-words">
            <strong>{shown('title')}</strong>
            <span>{shown('text')}</span>
          </span>
          <div className="ill-actions">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => edit(look)}>
              <Pencil size={15} />{' '}
              {L('Yozuvlarni o‘zgartirish', 'Edit the wording', 'Изменить надписи')}
            </Button>
          </div>
        </div>
      </div>
      {error && (
        <p className="bo-hint bo-bad" role="alert">
          {error}
        </p>
      )}
      <p className="bo-hint">
        {L(
          'Logotip: PNG yoki WebP, eni kamida 200 piksel, foni shaffof bo‘lgani yaxshi. To‘q fon uchun alohida logotip qo‘ymasangiz, u oq lavhada turadi.',
          'Logo: PNG or WebP, at least 200 px wide, a transparent background is best. Without a separate dark-background logo it sits on a white plate.',
          'Логотип: PNG или WebP, ширина от 200 пикселей, лучше с прозрачным фоном. Без отдельного логотипа для тёмного фона он стоит на белой плашке.',
        )}
      </p>
    </section>
  );
}

const LANGS = [
  ['uz', 'O‘zbekcha'],
  ['en', 'English'],
  ['ru', 'Русский'],
] as const;
const EMPTY: LoginTri = { uz: '', en: '', ru: '' };

export function WordsDialog({
  start,
  words,
  busy,
  post,
  onClose,
}: {
  start: LoginLook;
  words: SavedWords;
  busy: boolean;
  post: Post;
  onClose: () => void;
}) {
  const L = useL();
  const nameOf = useLookName();
  const [look, setLook] = useState(start);
  const [title, setTitle] = useState<LoginTri>(words[start]?.title || EMPTY);
  const [text, setText] = useState<LoginTri>(words[start]?.text || EMPTY);
  const save = async (t: LoginTri, x: LoginTri, message: string) => {
    if (await post({ op: 'words', look, title: t, text: x }, message)) onClose();
  };
  return (
    <Modal
      wide
      title={L('Kirish oynasi yozuvlari', 'Sign-in page wording', 'Надписи окна входа')}
      onClose={onClose}
    >
      <form
        className="ill-upload"
        onSubmit={(e) => {
          e.preventDefault();
          void save(title, text, L('Yozuvlar saqlandi', 'Wording saved', 'Надписи сохранены'));
        }}
      >
        <label>
          {L('Ko‘rinish', 'Look', 'Вариант')}
          <select
            className="input"
            value={look}
            onChange={(e) => {
              const next = e.target.value as LoginLook;
              setLook(next);
              setTitle(words[next]?.title || EMPTY);
              setText(words[next]?.text || EMPTY);
            }}
          >
            {LOGIN_LOOKS.map((x) => (
              <option key={x} value={x}>
                {nameOf(x)}
              </option>
            ))}
          </select>
        </label>
        <div className="lb-langs">
          {LANGS.map(([id, name], i) => (
            <fieldset key={id} lang={id}>
              <legend>{name}</legend>
              <label>
                {L('Sarlavha', 'Heading', 'Заголовок')}
                <input
                  className="input"
                  maxLength={LOGIN_TITLE_MAX}
                  placeholder={loginWords[look].title[i]}
                  value={title[id]}
                  onChange={(e) => setTitle({ ...title, [id]: e.target.value })}
                />
              </label>
              <label>
                {L('Izoh', 'Description', 'Подпись')}
                <textarea
                  className="input"
                  rows={3}
                  maxLength={LOGIN_TEXT_MAX}
                  placeholder={loginWords[look].text[i]}
                  value={text[id]}
                  onChange={(e) => setText({ ...text, [id]: e.target.value })}
                />
              </label>
            </fieldset>
          ))}
        </div>
        <p className="bo-hint">
          {L(
            'Bo‘sh qoldirilgan joyda och rangda ko‘rinib turgan tayyor yozuv chiqadi.',
            'An empty field shows the ready-made text you see in light grey.',
            'В пустом поле остаётся готовый текст, показанный бледным.',
          )}
        </p>
        <div className="row-actions">
          <Button size="sm" type="submit" disabled={busy}>
            {busy
              ? L('Saqlanmoqda…', 'Saving…', 'Сохраняется…')
              : L('Saqlash', 'Save', 'Сохранить')}
          </Button>
          {words[look] && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() =>
                void save(
                  EMPTY,
                  EMPTY,
                  L(
                    'Tayyor yozuvlar qaytdi',
                    'Ready-made text restored',
                    'Готовый текст возвращён',
                  ),
                )
              }
            >
              <RotateCcw size={15} />{' '}
              {L('Tayyor yozuvga qaytarish', 'Restore the original', 'Вернуть исходный текст')}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
