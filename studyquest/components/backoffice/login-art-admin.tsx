'use client';
import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  Check,
  Eye,
  ImagePlus,
  Pencil,
  Repeat,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { useApp } from '../provider';
import { Button } from '../ui/button';
import { resetLoginScene } from '../login-scene';
import { LoginPreview } from '../login-preview';
import { openSiteImageEditor, SitePicture } from '../site-content';
import {
  loginDesigns,
  loginStickers,
  stickerPath,
  stickerLabels,
  loginArt,
  type LoginDesign,
  type LoginLogo,
  type LoginLook,
} from '@/lib/login-design';
import { useL } from './common';
import { fit, Modal } from './illustration-admin';
import { LoginBrand, WordsDialog, type SavedWords } from './login-brand';
import type { LoginLayout, LoginMode, LoginPicture } from '@/lib/login-art';

/* 🔑 «Kirish oynasi rasmi»: administrator bir nechta rasm qo'yadi, bittasini tanlaydi yoki rasmlar o'zi navbat bilan
   almashadi (har kuni, hafta, oy). Hamma tekshiruv serverda (lib/server/login-art.ts). */
type View = {
  design: LoginDesign | null;
  mode: LoginMode;
  shown: string;
  next: number;
  max: number;
  pictures: LoginPicture[];
  words: SavedWords;
  logo: LoginLogo | null;
};
type Edit = { item?: LoginPicture };

const day = (t: number) =>
  new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Asia/Tashkent',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(t);

export function LoginArtAdmin() {
  const { request, toast, standalone } = useApp();
  const L = useL();
  const [view, setView] = useState<View | null>(null);
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [wording, setWording] = useState<LoginLook | null>(null);
  const [look, setLook] = useState<LoginPicture | null>(null);
  const [removing, setRemoving] = useState<LoginPicture | null>(null);
  const send = useCallback(
    async (path: string, init?: RequestInit) => {
      const r = await request('/api/site/login-art' + path, init).catch(() => null);
      const v = (await r?.json().catch(() => null)) as (View & { error?: string }) | null;
      if (!r?.ok || !v?.pictures)
        throw new Error(
          v?.error ||
            L('Server javob bermadi.', 'The server did not respond.', 'Сервер не ответил.'),
        );
      return v;
    },
    [request, L],
  );
  const load = useCallback(async () => {
    try {
      setView(await send('?royxat=1'));
      setFailed('');
    } catch (e) {
      setFailed((e as Error).message);
    }
  }, [send]);
  useEffect(() => void load(), [load]);
  const change = async (path: string, init: RequestInit, message: string) => {
    setBusy(true);
    try {
      setView(await send(path, init));
      resetLoginScene();
      toast(message);
      return true;
    } catch (e) {
      toast((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const post = (body: Record<string, unknown>, message: string) =>
    change(
      '',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      message,
    );
  const nameOf = (x: LoginPicture) =>
    x.id === 'xona'
      ? L('O‘quv xonasi', 'Study room', 'Учебная комната')
      : x.id === 'tog-tongi'
        ? L('Tog‘ tongi', 'Mountain sunrise', 'Рассвет в горах')
        : x.id === 'bahor'
          ? L('Bahor va gumbazlar', 'Spring and domes', 'Весна и купола')
          : x.name;
  const modes: [LoginMode, string][] = [
    ['fixed', L('O‘zim tanlayman', 'I choose', 'Выбираю сам(а)')],
    ['day', L('Har kuni', 'Every day', 'Каждый день')],
    ['week', L('Har hafta', 'Every week', 'Каждую неделю')],
    ['month', L('Har oy', 'Every month', 'Каждый месяц')],
  ];
  if (failed)
    return (
      <section className="bo-card" role="alert">
        <p className="bo-hint bo-bad">{failed}</p>
        <Button size="sm" variant="outline" onClick={() => void load()}>
          {L('Qayta urinish', 'Try again', 'Повторить')}
        </Button>
      </section>
    );
  if (!view) return <div className="skeleton h-64" />;
  const own = view.pictures.filter((x) => !x.builtin).length;
  const inTurn = view.pictures.filter((x) => x.rotate).length;
  return (
    <section className="bo-card lar-admin" aria-labelledby="lar-h">
      {standalone && (
        <LoginBrand
          look={view.design || 'asl'}
          words={view.words}
          logo={view.logo}
          busy={busy}
          post={post}
          edit={setWording}
          upload={(kind, file) => {
            const form = new FormData();
            form.set('logo', kind);
            form.set('file', file, 'logotip');
            return change(
              '',
              { method: 'PUT', body: form },
              L('Logotip almashdi', 'Logo changed', 'Логотип заменён'),
            );
          }}
        />
      )}
      {wording && (
        <WordsDialog
          start={wording}
          words={view.words}
          busy={busy}
          post={post}
          onClose={() => setWording(null)}
        />
      )}
      {standalone && (
        <LoginLibrary
          words={view.words}
          logo={view.logo}
          editWords={setWording}
          current={view.design}
          busy={busy}
          apply={(design) =>
            post(
              { op: 'design', design },
              L('Dizayn saqlandi.', 'Design saved.', 'Дизайн сохранён.'),
            )
          }
        />
      )}
      <h3 id="lar-h">{L('Kirish oynasi rasmi', 'Sign-in page picture', 'Картинка окна входа')}</h3>
      <p className="bo-hint">
        {L(
          'Saytga kirish oynasida turadigan rasm. Bittasini o‘zingiz tanlang yoki rasmlar o‘zi navbat bilan almashib tursin.',
          'The picture on the sign-in page. Choose one yourself or let the pictures take turns.',
          'Картинка в окне входа. Выберите одну или пусть картинки сменяются по очереди.',
        )}
      </p>
      <div
        className="ill-tabs lar-modes"
        role="group"
        aria-label={L(
          'Rasm qachon almashadi',
          'When the picture changes',
          'Когда меняется картинка',
        )}
      >
        {modes.map(([m, name]) => (
          <button
            key={m}
            type="button"
            aria-pressed={view.mode === m}
            className={view.mode === m ? 'on' : ''}
            disabled={busy}
            onClick={() =>
              view.mode !== m &&
              void post({ op: 'mode', mode: m }, L('Saqlandi', 'Saved', 'Сохранено'))
            }
          >
            {name}
          </button>
        ))}
      </div>
      {view.mode !== 'fixed' && (
        <p className="lar-next" role="status">
          <CalendarClock size={16} aria-hidden="true" />{' '}
          {view.next
            ? L(
                `Navbatda ${inTurn} ta rasm. Keyingisi ${day(view.next)} kuni almashadi.`,
                `${inTurn} pictures take turns. The next change is on ${day(view.next)}.`,
                `В очереди картинок: ${inTurn}. Следующая смена — ${day(view.next)}.`,
              )
            : L(
                'Navbatda bitta rasm bor, shuning uchun almashmaydi. Yana birini «Navbatda» deb belgilang.',
                'Only one picture is in the queue, so nothing changes. Mark one more as “In turn”.',
                'В очереди одна картинка, смены не будет. Отметьте ещё одну «В очереди».',
              )}
        </p>
      )}
      <ul className="lar-list">
        {view.pictures.map((x) => {
          const name = nameOf(x);
          return (
            <li key={x.id} className={view.shown === x.id ? 'is-on' : ''} data-id={x.id}>
              <button
                type="button"
                className="lar-pic"
                aria-label={L(`Ko‘rish: ${name}`, `Preview: ${name}`, `Просмотр: ${name}`)}
                onClick={() => setLook(x)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.small || x.src} alt="" loading="lazy" decoding="async" />
                <Eye size={18} aria-hidden="true" />
              </button>
              <b>{name}</b>
              <p className="ill-meta">
                {view.shown === x.id && (
                  <span className="ill-badge is-active">
                    <Check size={12} aria-hidden="true" />{' '}
                    {view.design
                      ? L('Asl ko‘rinishda', 'Original layout', 'Исходный вид')
                      : L('Hozir ko‘rinmoqda', 'Showing now', 'Сейчас на сайте')}
                  </span>
                )}
                <span className="ill-badge">
                  {x.builtin
                    ? L('Tayyor rasm', 'Built-in', 'Готовая')
                    : x.layout === 'side'
                      ? L('O‘ng tomonda', 'On the right', 'Справа')
                      : L('Butun fon', 'Full background', 'Весь фон')}
                </span>
              </p>
              {view.mode !== 'fixed' && (
                <label className="bo-check">
                  <input
                    type="checkbox"
                    checked={x.rotate}
                    disabled={busy}
                    onChange={(e) =>
                      void post(
                        { op: 'rotate', id: x.id, on: e.target.checked },
                        L('Saqlandi', 'Saved', 'Сохранено'),
                      )
                    }
                  />{' '}
                  {L('Navbatda', 'In turn', 'В очереди')}
                </label>
              )}
              <div className="ill-actions">
                {(view.shown !== x.id || view.mode !== 'fixed') && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void post(
                        { op: 'show', id: x.id },
                        L('Rasm qo‘yildi', 'Picture set', 'Картинка установлена'),
                      )
                    }
                  >
                    <Repeat size={15} /> {L('Shu rasm tursin', 'Keep this one', 'Оставить эту')}
                  </Button>
                )}
                {!x.builtin && (
                  <>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      aria-label={L(`Tahrirlash: ${name}`, `Edit: ${name}`, `Изменить: ${name}`)}
                      onClick={() => setEdit({ item: x })}
                    >
                      <Pencil size={15} />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      aria-label={L(`O‘chirish: ${name}`, `Delete: ${name}`, `Удалить: ${name}`)}
                      onClick={() => setRemoving(x)}
                    >
                      <Trash2 size={15} />
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
        <li className="lar-new">
          <button type="button" disabled={busy || own >= view.max} onClick={() => setEdit({})}>
            <ImagePlus size={26} aria-hidden="true" />
            <b>{L('Yangi rasm yuklash', 'Upload a picture', 'Загрузить картинку')}</b>
            <small>
              {L(
                `Yotiq rasm, eni kamida 1000 piksel. ${own}/${view.max}`,
                `Landscape, at least 1000 px wide. ${own}/${view.max}`,
                `Горизонтальная, ширина от 1000 пикселей. ${own}/${view.max}`,
              )}
            </small>
          </button>
        </li>
      </ul>
      <p className="bo-hint">
        {L(
          'Rasm asl dizayndagi kirish oynasida ko‘rinadi. Foydalanuvchilar o‘zgarishni bir daqiqa ichida ko‘radi.',
          'The picture is used by the original design’s sign-in page. Users see changes within a minute.',
          'Картинка показывается в окне входа исходного дизайна. Изменения видны в течение минуты.',
        )}
      </p>
      {look && (
        <Modal
          wide
          title={L('Ko‘rish: ', 'Preview: ', 'Просмотр: ') + nameOf(look)}
          onClose={() => setLook(null)}
        >
          <Frames src={look.src} layout={look.layout} wall={look.wall} calm={look.calm} />
        </Modal>
      )}
      {edit && (
        <EditDialog
          item={edit.item}
          busy={busy}
          onClose={() => setEdit(null)}
          onSave={async (name, layout, file) => {
            const ok = edit.item
              ? await post(
                  { op: 'update', id: edit.item.id, name, layout },
                  L('Saqlandi', 'Saved', 'Сохранено'),
                )
              : await (async () => {
                  const form = new FormData();
                  form.set('name', name);
                  form.set('layout', layout);
                  form.set('file', file!, 'rasm');
                  return change(
                    '',
                    { method: 'PUT', body: form },
                    L(
                      'Rasm qo‘shildi. Ko‘rinishi uchun «Shu rasm tursin»ni bosing.',
                      'Picture added. Press “Keep this one” to show it.',
                      'Картинка добавлена. Чтобы показать её, нажмите «Оставить эту».',
                    ),
                  );
                })();
            if (ok) setEdit(null);
          }}
        />
      )}
      {removing && (
        <Modal
          title={L('Rasmni o‘chirish', 'Delete the picture', 'Удалить картинку')}
          onClose={() => setRemoving(null)}
        >
          <p>
            <b>{removing.name}</b>
          </p>
          {view.shown === removing.id && (
            <p className="bo-hint">
              {L(
                'Bu rasm hozir saytda ko‘rinmoqda. O‘chirilsa, o‘rniga boshqasi chiqadi.',
                'This picture is showing now. Another one will replace it.',
                'Эта картинка сейчас на сайте. Вместо неё появится другая.',
              )}
            </p>
          )}
          <div className="row-actions">
            <Button
              size="sm"
              className="ill-danger"
              disabled={busy}
              onClick={async () => {
                const x = removing;
                if (await post({ op: 'delete', id: x.id }, L('O‘chirildi', 'Deleted', 'Удалена')))
                  setRemoving(null);
              }}
            >
              <Trash2 size={15} /> {L('O‘chirish', 'Delete', 'Удалить')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setRemoving(null)}>
              {L('Bekor qilish', 'Cancel', 'Отмена')}
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function EditDialog({
  item,
  busy,
  onClose,
  onSave,
}: {
  item?: LoginPicture;
  busy: boolean;
  onClose: () => void;
  onSave: (name: string, layout: LoginLayout, file?: Blob) => Promise<void>;
}) {
  const L = useL();
  const [name, setName] = useState(item?.name || '');
  const [layout, setLayout] = useState<LoginLayout>(item?.layout || 'full');
  const [file, setFile] = useState<Blob | null>(null);
  const [src, setSrc] = useState(item?.src || '');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const layouts: [LoginLayout, string, string][] = [
    [
      'full',
      L('Butun fon', 'Full background', 'Весь фон'),
      L(
        'Chap tomoni bo‘sh va och rasm uchun',
        'For pictures with a light, empty left side',
        'Для картинок с пустой светлой левой частью',
      ),
    ],
    [
      'side',
      L('O‘ng tomonda', 'On the right', 'Справа'),
      L(
        'Istalgan rasm yoki surat uchun',
        'For any picture or photo',
        'Для любой картинки или фото',
      ),
    ],
  ];
  return (
    <Modal
      wide
      title={
        item
          ? L('Rasmni tahrirlash', 'Edit the picture', 'Изменить картинку')
          : L('Yangi rasm yuklash', 'Upload a picture', 'Загрузить картинку')
      }
      onClose={onClose}
    >
      <form
        className="ill-upload"
        onSubmit={(e) => {
          e.preventDefault();
          if (!item && !file)
            return setError(L('Rasm tanlang.', 'Choose a picture.', 'Выберите картинку.'));
          void onSave(name.trim(), layout, file || undefined);
        }}
      >
        {!item && (
          <label className="ill-file">
            <Upload size={18} aria-hidden="true" />{' '}
            {file
              ? L('Boshqa rasm tanlash', 'Choose another', 'Выбрать другую')
              : L('Rasm tanlash', 'Choose a picture', 'Выбрать картинку')}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              aria-label={L('Rasm fayli', 'Picture file', 'Файл картинки')}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setError('');
                try {
                  const b = await fit(f);
                  setFile(b);
                  if (!name) setName(f.name.replace(/\.[^.]+$/, '').slice(0, 80));
                } catch (x) {
                  setError((x as Error).message);
                }
              }}
            />
          </label>
        )}
        <label>
          {L('Nomi', 'Name', 'Название')}
          <input
            className="input"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <fieldset className="lar-layouts">
          <legend>{L('Qayerda tursin', 'Where it goes', 'Где разместить')}</legend>
          {layouts.map(([v, title, hint]) => (
            <label key={v}>
              <input
                type="radio"
                name="lar-layout"
                checked={layout === v}
                onChange={() => setLayout(v)}
              />
              <span>
                <b>{title}</b>
                <small>{hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {error && (
          <p className="bo-hint bo-bad" role="alert">
            {error}
          </p>
        )}
        {src && <Frames src={src} layout={layout} wall={item?.wall} calm={item?.calm} />}
        <div className="row-actions">
          <Button size="sm" type="submit" disabled={busy || !name.trim()}>
            {busy
              ? L('Saqlanmoqda…', 'Saving…', 'Сохраняется…')
              : L('Saqlash', 'Save', 'Сохранить')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

/** Kompyuter va telefondagi taxminiy ko'rinishi (kirish oynasi — sxema). */
function Frames({
  src,
  layout,
  wall = '#f4f1ee',
  calm = true,
}: {
  src: string;
  layout: LoginLayout;
  wall?: string;
  calm?: boolean;
}) {
  const L = useL();
  return (
    <div className="lar-frames" style={{ '--wall': wall } as React.CSSProperties}>
      {(
        [
          ['desktop', L('Kompyuterda', 'On a computer', 'На компьютере')],
          ['phone', L('Telefonda', 'On a phone', 'На телефоне')],
        ] as const
      ).map(([kind, text]) => (
        <figure key={kind}>
          <div className={'lar-frame is-' + kind} data-layout={layout} data-busy={!calm}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" />
            <span aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
          </div>
          <figcaption>{text}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function LoginLibrary({
  current,
  words,
  logo,
  editWords,
  busy,
  apply,
}: {
  words: SavedWords;
  logo: LoginLogo | null;
  editWords: (look: LoginLook) => void;
  current: LoginDesign | null;
  busy: boolean;
  apply: (design: LoginDesign | null) => Promise<boolean>;
}) {
  const L = useL();
  const [preview, setPreview] = useState<LoginDesign | null>(null);
  const [editing, setEditing] = useState<LoginDesign | null>(null);
  return (
    <section className="ld-library" data-se-ui aria-labelledby="ld-title">
      <h3 id="ld-title">{L('Kirish dizaynlari', 'Sign-in designs', 'Дизайны входа')}</h3>
      <div className="ld-current">
        <span>
          {L('Faol dizayn', 'Active design', 'Текущий дизайн')} ·{' '}
          <b>
            {current ? L(...loginDesigns[current]) : L('Asl ko‘rinish', 'Original', 'Исходный')}
          </b>
        </span>
        {current && (
          <Button variant="outline" disabled={busy} onClick={() => void apply(null)}>
            {L('Asl ko‘rinishga qaytish', 'Restore original', 'Вернуть исходный вид')}
          </Button>
        )}
      </div>
      <p className="bo-hint">
        {L(
          'Quyidagi fon rasmlari va ularning navbati asl ko‘rinish uchun saqlanadi.',
          'The original layout keeps its background pictures and rotation settings.',
          'В исходном виде сохраняются фоновые изображения и порядок их смены.',
        )}
      </p>
      <div className="ld-grid">
        {(Object.keys(loginDesigns) as LoginDesign[]).map((id) => {
          const name = L(...loginDesigns[id]);
          const active = current === id;
          const files = [
            { src: loginArt(id), label: L('Asosiy rasm', 'Main picture', 'Иллюстрация') },
            ...loginStickers[id].map((icon) => ({
              src: stickerPath(id, icon),
              label: L(...stickerLabels[icon]),
            })),
          ];
          return (
            <article key={id} data-login-design={id} className={active ? 'is-on' : ''}>
              <img
                className="ld-cover"
                width="480"
                height="300"
                alt=""
                loading="lazy"
                src={'/legacy/fayllar/auth-covers/' + id + '.webp'}
              />
              <h4>
                {name}{' '}
                {active && (
                  <span className="ill-badge is-active">
                    <Check size={14} />
                    {L('Tanlangan', 'Selected', 'Выбран')}
                  </span>
                )}
              </h4>
              <div className="ld-actions">
                <Button variant="outline" onClick={() => setPreview(id)}>
                  {L('Ko‘rib chiqish', 'Preview', 'Просмотр')}
                </Button>
                <Button disabled={busy || active} onClick={() => void apply(id)}>
                  {L('Qo‘llash', 'Apply', 'Применить')}
                </Button>
              </div>
              <button
                className="ld-edit"
                type="button"
                data-words
                disabled={busy}
                onClick={() => editWords(id)}
              >
                <Type size={15} />
                {L('Yozuvlarni o‘zgartirish', 'Edit the wording', 'Изменить надписи')}
              </button>
              <button
                className="ld-edit"
                type="button"
                aria-expanded={editing === id}
                onClick={() => setEditing(editing === id ? null : id)}
              >
                <Pencil size={15} />
                {files.length > 1
                  ? L('Rasm va emojilar', 'Picture and stickers', 'Картинка и стикеры')
                  : L('Rasmni almashtirish', 'Change picture', 'Заменить картинку')}
              </button>
              {editing === id && (
                <div className="ld-images">
                  {files.map(({ src, label }) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() =>
                        openSiteImageEditor(src, { label: name + ' · ' + label, shown: src })
                      }
                    >
                      <SitePicture imageKey={src} original={src} />
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
      {preview && (
        <LoginPreview
          design={preview}
          own={{ words: words[preview], logo: logo || undefined }}
          close={() => setPreview(null)}
        />
      )}
    </section>
  );
}
