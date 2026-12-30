'use client';
import { useEffect, useRef, useState } from 'react';
import { History, Images, Monitor, RotateCcw, Save, Send, Smartphone, Upload } from 'lucide-react';
import { useApp } from '../../provider';
import { Button } from '../../ui/button';
import { Sheet, timeText, useSend } from '../../admin/kit';
import { iconPath, iconUses, placementTitle, visualIcons, symbolLabel } from '@/lib/skin-icons';
import { isIllustrated } from '@/lib/skins';
import { SymbolPicker } from './symbol-picker';
import { PreviewPanel, type LocalChange } from './preview';
import { visualSlot, slotOf } from '@/lib/cms/slots';
import {
  ANY,
  MEDIA_ID,
  itemId,
  type ImageValue,
  type ItemRef,
  type LiveImage,
  type MediaCat,
} from '@/lib/cms/types';
import type { MediaPage } from '@/lib/server/cms/media';
import { shownImage, useDesk, type Conflict } from '../desk';
import { DesignSelect, LANG_TITLE, LANGS, refTitle } from './bits';
import { CatInfo, MediaPicker, type Picked } from './media';
import { Cropped, Cropper, WHOLE, aspectOf, boxOf, renderFit, type Fit } from './crop';
import { ConflictNote, PastVersions, ResetAsk } from './text-form';

/* 🖼 Bitta rasm joyini boshqarish: almashtirish, kutubxonadan tanlash, yuklash, kesish, surish, tavsif, telefon va
   kompyuter ko'rinishi, asl rasmni tiklash. Studiyada ham, saytning o'zidagi muharrirda ham shu oyna. */
type Preview = { fit: 'cover' | 'contain'; phone: number; desktop: number };
const PREVIEW: Partial<Record<MediaCat, Preview>> = {
  logo: { fit: 'contain', phone: 3, desktop: 4 },
  banner: { fit: 'cover', phone: 16 / 7, desktop: 16 / 5 },
  background: { fit: 'cover', phone: 9 / 16, desktop: 16 / 9 },
  course: { fit: 'cover', phone: 16 / 9, desktop: 16 / 9 },
  topic: { fit: 'cover', phone: 3 / 2, desktop: 3 / 2 },
  boy: { fit: 'contain', phone: 4 / 3, desktop: 3 / 2 },
  girl: { fit: 'contain', phone: 4 / 3, desktop: 3 / 2 },
  home: { fit: 'contain', phone: 4 / 3, desktop: 3 / 2 },
};
const ICON: Preview = { fit: 'contain', phone: 1, desktop: 1 };

/** Natija berilgan ramkada qanday turishi (object-fit va markaziy nuqta bilan bir xil hisob). */
function Shot({ m, fit, box, how }: { m: Picked; fit: Fit; box: number; how: Preview['fit'] }) {
  const a = m.w ? aspectOf(m.w, m.h, fit) : 0;
  if (!a)
    // tayyor sayt rasmi: o'lchami noma'lum, brauzerning o'zi moslaydi
    return (
      <span className="st-shot" style={{ aspectRatio: String(box) }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={m.src}
          alt=""
          style={{ objectFit: how, objectPosition: `${fit.focus.x}% ${fit.focus.y}%` }}
        />
      </span>
    );
  const k = how === 'cover' ? Math.max(1, a / box) : Math.min(1, a / box),
    l = how === 'cover' ? Math.max(1, box / a) : Math.min(1, box / a);
  return (
    <span className="st-shot" style={{ aspectRatio: String(box) }}>
      <span
        className="st-crop-box"
        style={{
          width: k * 100 + '%',
          height: l * 100 + '%',
          left: -(k - 1) * fit.focus.x + '%',
          top: -(l - 1) * fit.focus.y + '%',
        }}
      >
        <Cropped src={m.src} w={m.w} h={m.h} fit={fit} />
      </span>
    </span>
  );
}

export type ImageChange = { ref: ItemRef; value: ImageValue | null; shown: LiveImage | null };
export function ImageSheet({
  slot: key,
  design: design0 = ANY,
  title,
  fallback,
  local,
  onApply,
  onClose,
}: {
  slot: string;
  design?: string;
  title?: string;
  /** joyda hozir ko'rinib turgan rasm (kodda belgilangan) */
  fallback?: string;
  /** muharrirda hali saqlanmagan qiymat */
  local?: ImageValue | null;
  /** muharrir: o'zgarish avval faqat shu oynada ko'rinadi */
  onApply?: (c: ImageChange) => void;
  onClose: () => void;
}) {
  const desk = useDesk();
  const send = useSend();
  const { toast } = useApp();
  const slot = slotOf(key)!;
  const [design, setDesign] = useState(design0);
  const [scope, setScope] = useState<'one' | 'related' | 'all'>('one');
  const [sample, setSample] = useState<LocalChange | null>(null);
  const skin = desk.themes?.themes.find((t) => t.id === design)?.spec.base || design;
  const path = '/visuals/' + key.split('.').slice(1).join('/');
  const semantic = visualIcons[path] || (key.startsWith('visual.symbol.') ? key.slice(14) : '');
  const related = semantic
    ? [...new Set([key, ...iconUses(semantic).map(visualSlot), 'visual.symbol.' + semantic])]
    : [key];
  const designs = [
    ...(desk.themes?.builtins || []),
    ...(desk.themes?.themes.filter((t) => t.status !== 'archived') || []),
  ];
  const targeted =
    design !== ANY &&
    !onApply &&
    (key.startsWith('visual.') ||
      key.startsWith('course.') ||
      key.startsWith('home.hero.') ||
      key.startsWith('cover.'));
  const [m, setM] = useState<Picked | null>(null);
  const [fit, setFit] = useState<Fit>(WHOLE);
  const [alt, setAlt] = useState<NonNullable<ImageValue['alt']>>({});
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState('');
  const [touched, setTouched] = useState(false);
  const [past, setPast] = useState(false);
  const [ask, setAsk] = useState(false);
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const s = shownImage(desk, key, design);
  const r: ItemRef = { kind: 'image', key, lang: '*', design };
  const from =
    local !== undefined && design === design0
      ? local
      : s.draft
        ? (s.draft.value as ImageValue | null)
        : s.live;
  const pic = PREVIEW[slot.cat] || ICON;
  const base = slot.src || fallback;
  const targets: ItemRef[] =
    !targeted || scope === 'one'
      ? [r]
      : scope === 'related'
        ? related.map((key) => ({ ...r, key }))
        : designs.map((t) => ({ ...r, design: t.id }));
  const placement = (target: ItemRef) => {
    const parts = target.key.split('.'),
      source = '/visuals/' + parts.slice(1).join('/');
    return (
      desk.designName(target.design) +
      ' · ' +
      refTitle(target).section +
      ' · ' +
      (parts[1] === 'symbol'
        ? symbolLabel(parts[2])
        : visualIcons[source]
          ? placementTitle(source)
          : refTitle(target).name)
    );
  };
  const close = () => {
    if (!touched || window.confirm('Saqlanmagan o‘zgarishni bekor qilasizmi?')) onClose();
  };
  useEffect(
    () => () => {
      if (sample?.shown?.src.startsWith('blob:')) URL.revokeObjectURL(sample.shown.src);
    },
    [sample],
  );
  useEffect(() => {
    // joydagi rasm: kutubxonadagi aslini topib, qirqilgan holatini tiklaymiz
    let on = true;
    setTouched(false);
    setScope('one');
    setConflicts([]);
    setFit({
      crop: from?.crop || null,
      turn: (from?.turn || 0) as Fit['turn'],
      focus: from?.focus || WHOLE.focus,
    });
    setAlt(from?.alt || {});
    if (!from) {
      setM(null);
      return;
    }
    if (!MEDIA_ID.test(from.media)) {
      setM({
        id: from.media,
        name: 'Sayt rasmi',
        src: from.media,
        small: from.media,
        w: 0,
        h: 0,
        alt: {},
        builtin: true,
      });
      return;
    }
    send<MediaPage>('/api/cms?view=media&id=' + from.media)
      .then((v) => on && setM(v.items[0] || null))
      .catch(() => {});
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, design, send]);
  const take = (x: Picked) => {
    setM(x);
    setAlt((a) => ({ ...x.alt, ...a }));
    // joyga mos nisbat bo'lsa — darhol shu nisbatda, o'rtasidan
    setFit({
      ...WHOLE,
      crop:
        slot.crop && x.w && Math.abs(x.w / x.h - slot.crop) > 0.02
          ? boxOf(x.w, x.h, slot.crop, 1, 0.5, 0.5)
          : null,
    });
    setTouched(true);
    setPick(false);
  };
  const upload = async (f: File) => {
    setBusy('upload');
    try {
      const x = await desk.upload(f, { cat: slot.cat });
      take(x.item);
      if (x.duplicate) toast(`Bu rasm kutubxonada bor edi: «${x.item.name}»`);
    } catch (e) {
      // yuklanmasa — joydagi eski rasm qoladi
      toast((e as Error).message + ' Eski rasm joyida qoldi.');
    } finally {
      setBusy('');
    }
  };
  const value = (): ImageValue => ({
    media: m!.id,
    ...(fit.crop ? { crop: fit.crop } : {}),
    ...(fit.turn ? { turn: fit.turn } : {}),
    ...(fit.focus.x !== 50 || fit.focus.y !== 50 ? { focus: fit.focus } : {}),
    alt: Object.fromEntries(Object.entries(alt).filter(([, v]) => v?.trim())),
  });
  const apply = async (preview = false) => {
    if (!m) return;
    setBusy('apply');
    try {
      const v = value();
      let src = m.src,
        w = m.w,
        h = m.h;
      if (fit.crop || fit.turn) {
        src = URL.createObjectURL(await renderFit(m.src, m.w, m.h, fit, 1600));
        const a = aspectOf(m.w, m.h, fit);
        w = 1600;
        h = Math.round(1600 / a);
      }
      const change: ImageChange = {
        ref: r,
        value: v,
        shown: {
          src,
          ...(w ? { w, h } : {}),
          ...(v.focus ? { focus: `${v.focus.x}% ${v.focus.y}%` } : {}),
          ...(v.alt ? { alt: v.alt } : {}),
        },
      };
      if (preview) {
        setSample({ ...r, value: v, shown: change.shown });
        return;
      }
      onApply!(change);
      onClose();
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy('');
    }
  };
  const save = async (then: 'draft' | 'publish', force = false) => {
    if (targets.length > 200) return toast('200 tadan ko‘p joy tanlandi. Kamroq joyni tanlang.');
    if (
      targets.length > 1 &&
      !window.confirm(
        targets.length + ' ta joy o‘zgaradi. Tasdiqlaysizmi?\n' + targets.map(placement).join('\n'),
      )
    )
      return;
    const changes = targets.map((t) => {
      const v = value();
      const targetSkin = designs.find((d) => d.id === t.design)?.spec.base;
      if (targetSkin && v.media.startsWith('/legacy/fayllar/emoji/')) {
        v.media = iconPath(targetSkin, v.media.split('/').pop()?.replace('.webp', '')) || v.media;
      }
      const item = desk.items.get(itemId(t));
      return {
        ...t,
        value: v,
        published: item?.v || 0,
        ...(force
          ? {
              expect:
                conflicts.find((c) => c.id === itemId(t))?.draft?.v ??
                desk.drafts.get(itemId(t))?.v ??
                0,
            }
          : {}),
      };
    });
    const out = await desk.saveDrafts(
      then,
      changes,
      then === 'draft' ? 'Qoralama saqlandi' : undefined,
    );
    if (!out) return;
    setConflicts(out.conflicts);
    if (out.conflicts.length) return void desk.reload();
    if (then === 'publish' && !(await desk.publish(then, targets.map(itemId)))) return;
    onClose();
  };
  const where = refTitle(r);
  const wait = !!busy || !!desk.busy;
  return (
    <Sheet title={title || slot.name} onClose={close} wide>
      <p className="st-where">
        <b>Qayerda ishlatiladi</b> · {desk.designName(design)} → {where.page} → {where.section} ·{' '}
        {key.startsWith('home.hero.') && isIllustrated(skin)
          ? skin === 'campus'
            ? '1248 × 624 px'
            : '880 × 880 px'
          : slot.size + ', ' + slot.ratio}
      </p>
      {(s.live?.src || base) && (
        <div className="st-preview-current">
          <img src={s.live?.small || s.live?.src || base} alt="Hozirgi rasm" />
          <b>Hozirgi rasm</b>
          {touched && <small role="status">Saqlanmagan o‘zgarish</small>}
        </div>
      )}
      {desk.can('image') && <SymbolPicker skin={skin} select={take} />}
      {slot.note && <p className="bo-hint">{slot.note}</p>}
      {desk.can('image') && (
        <div className="ad-actions">
          <Button disabled={wait} onClick={() => setPick(true)}>
            <Images size={16} />
            Kutubxonadan tanlash
          </Button>
          <Button variant="outline" disabled={wait} onClick={() => file.current?.click()}>
            <Upload size={16} />
            {busy === 'upload' ? 'Yuklanmoqda…' : 'Qurilmadan yuklash'}
          </Button>
          <input
            ref={file}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp,image/avif"
            aria-label="Yangi rasm fayli"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void upload(f);
            }}
          />
        </div>
      )}
      {m ? (
        <>
          {m.w > 0 ? (
            <Cropper
              key={m.id + design}
              src={m.src}
              w={m.w}
              h={m.h}
              ratio={slot.crop}
              fit={fit}
              onFit={(f) => {
                setFit(f);
                setTouched(true);
              }}
            />
          ) : (
            <p className="bo-hint">
              Bu saytning tayyor rasmi. Kesish uchun uni kutubxonaga yuklab oling.
            </p>
          )}
          <div className="st-shots">
            <figure>
              <figcaption>
                <Smartphone size={14} aria-hidden="true" /> Telefon
              </figcaption>
              <Shot m={m} fit={fit} box={pic.phone} how={pic.fit} />
            </figure>
            <figure>
              <figcaption>
                <Monitor size={14} aria-hidden="true" /> Kompyuter
              </figcaption>
              <Shot m={m} fit={fit} box={pic.desktop} how={pic.fit} />
            </figure>
            {slot.cat === 'logo' && (
              <figure className="is-dark">
                <figcaption>Qorong‘i fon</figcaption>
                <Shot m={m} fit={fit} box={pic.desktop} how={pic.fit} />
              </figure>
            )}
          </div>
          <details>
            <summary>Muqobil matn (rasm tavsifi)</summary>
            <div className="st-filters">
              {LANGS.map((l) => (
                <label className="ad-field" key={l}>
                  {LANG_TITLE[l]}
                  <input
                    value={alt[l] || ''}
                    maxLength={200}
                    onChange={(e) => {
                      setAlt({ ...alt, [l]: e.target.value });
                      setTouched(true);
                    }}
                  />
                </label>
              ))}
            </div>
          </details>
        </>
      ) : (
        <div className="st-now-img">
          {base ? (
            <>
              <small>Hozir saytning asl rasmi turibdi</small>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={base} alt="" />
            </>
          ) : (
            <p className="bo-hint">Bu joy hozir bo‘sh.</p>
          )}
          <CatInfo cat={slot.cat} />
        </div>
      )}
      {design0 === ANY ? <DesignSelect value={design} onChange={setDesign} /> : null}
      {targeted && (
        <fieldset className="st-scope">
          <legend>O‘zgarish doirasi</legend>
          <label>
            <input type="radio" checked={scope === 'one'} onChange={() => setScope('one')} />
            Faqat shu joy
          </label>
          {related.length > 1 && (
            <label>
              <input
                type="radio"
                checked={scope === 'related'}
                onChange={() => setScope('related')}
              />
              Ushbu dizayndagi barcha mos joylar
            </label>
          )}
          <label>
            <input type="radio" checked={scope === 'all'} onChange={() => setScope('all')} />
            Barcha dizaynlar · shu element
          </label>
          {targets.length > 1 && (
            <>
              <b>{targets.length} ta joy o‘zgaradi</b>
              <ul>
                {targets.map((t) => (
                  <li key={itemId(t)}>{placement(t)}</li>
                ))}
              </ul>
            </>
          )}
          <small>Kirish oynasi va kutubxonadagi asl fayl saqlanadi.</small>
        </fieldset>
      )}
      {m && targeted && (
        <Button disabled={wait} variant="outline" onClick={() => void apply(true)}>
          Oldindan ko‘rish
        </Button>
      )}
      {sample && (
        <Sheet wide title="Oldindan ko‘rish" onClose={() => setSample(null)}>
          <PreviewPanel
            fixedDesign
            design={design}
            initialHero={key.startsWith('home.hero.') ? key.split('.')[2] : undefined}
            hash={
              key.startsWith('cover.')
                ? '#course/' + key.split('.')[1]
                : key.startsWith('visual.quiz.')
                  ? '#quiz/entrepreneurship-check'
                  : key.startsWith('visual.cabinet.')
                    ? '#profile'
                    : key.startsWith('course.')
                      ? '#course/' + key.split('.')[1]
                      : key.startsWith('visual.courses.')
                        ? '#courses'
                        : '#home'
            }
            changes={[sample]}
          />
        </Sheet>
      )}
      {s.draft && !onApply && (
        <p className="st-note">
          Qoralama bor: {s.draft.n || 'administrator'}, {timeText(s.draft.at)}. Hali saytda
          ko‘rinmaydi.
        </p>
      )}
      {conflicts.length > 0 && (
        <ConflictNote
          list={conflicts}
          busy={wait}
          onForce={() => void save('draft', true)}
          onTake={onClose}
        />
      )}
      <div className="ad-actions">
        {onApply ? (
          <Button disabled={!m || !touched || wait} onClick={() => void apply()}>
            <Save size={16} />
            {busy === 'apply' ? 'Tayyorlanmoqda…' : 'Sahifada qo‘llash'}
          </Button>
        ) : (
          <>
            <Button
              disabled={!m || !touched || wait || !desk.can('image')}
              onClick={() => void save('draft')}
            >
              <Save size={16} />
              Qoralamani saqlash
            </Button>
            {desk.can('publish') && (
              <Button
                variant="secondary"
                disabled={wait || !(touched ? m : s.draft)}
                onClick={() =>
                  touched
                    ? void save('publish')
                    : void desk.publish('publish', [s.draft!.id]).then((ok) => ok && onClose())
                }
              >
                <Send size={16} />
                Nashr qilish
              </Button>
            )}
          </>
        )}
      </div>
      <div className="ad-actions st-more">
        <Button size="sm" variant="outline" onClick={() => setPast(true)}>
          <History size={15} />
          Oldingi versiyalar
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={wait || (!s.item && !s.draft && local === undefined)}
          onClick={() => {
            if (!onApply) return setAsk(true);
            onApply({ ref: r, value: null, shown: null });
            onClose();
          }}
        >
          <RotateCcw size={15} />
          Asl rasmni tiklash
        </Button>
        {s.draft && !onApply && (
          <Button
            size="sm"
            variant="ghost"
            disabled={wait}
            onClick={() =>
              void desk
                .act(
                  'drop',
                  { op: 'drop', ids: [{ id: s.draft!.id, v: s.draft!.v }] },
                  'Qoralama bekor qilindi',
                )
                .then((ok) => ok && onClose())
            }
          >
            Qoralamani bekor qilish
          </Button>
        )}
      </div>
      {pick && <MediaPicker cat={slot.cat} onPick={take} onClose={() => setPick(false)} />}
      {past && <PastVersions r={r} onClose={() => setPast(false)} onDone={onClose} />}
      {ask && <ResetAsk r={r} onClose={() => setAsk(false)} onDone={onClose} />}
    </Sheet>
  );
}
