'use client';
import { useState } from 'react';
import { Search } from 'lucide-react';
import { useApp } from '../../provider';
import { useSkin } from '../../skin';
import { useSiteContent } from '../../site-content';
import { Button } from '../../ui/button';
import { skinOf, isIllustrated } from '@/lib/skins';
import { coverArt, sectionArt } from '@/lib/illustrations';
import {
  HERO_KINDS,
  HERO_TITLE,
  heroSlot,
  coverSlot,
  courseSlot,
  visualSlot,
} from '@/lib/cms/slots';
import { icons, iconPath, placementTitle, visualIcons } from '@/lib/skin-icons';
import { useDesk } from '../desk';
import { DesignSelect } from './bits';
import { SlotGrid, type SlotRow } from './slots';
import { PreviewPanel } from './preview';
import { Sheet } from '../../admin/kit';
import { startEditor } from '../editor-switch';

const pages = {
  cabinet: 'Profil',
  quiz: 'Testlar',
  home: 'Bosh sahifa',
  nav: 'Menyu',
  courses: 'Kurslar',
  topics: 'Mavzular',
  symbol: 'Interfeys belgilari',
};
export function DesignPictures({ initial }: { initial: string }) {
  const desk = useDesk(),
    { data } = useApp();
  const [design, setDesign] = useState(initial),
    [area, setArea] = useState('home'),
    [q, setQ] = useState(''),
    [kind, setKind] = useState(''),
    [look, setLook] = useState(false);
  const base = desk.themes?.themes.find((t) => t.id === design)?.spec.base || design;
  const skin = skinOf(base),
    art = useSkin().view?.art?.items || [],
    content = useSiteContent();
  const rows: (SlotRow & { area: string; kind: string })[] = [];
  if (skin?.heroes.length)
    HERO_KINDS.forEach((h, i) => {
      const item = art.find(
        (a) => a.skin === base && a.kind === 'hero' && a.slot === h && a.builtin,
      );
      rows.push({
        key: heroSlot(h),
        title: HERO_TITLE[h] + ' rasmi',
        src: item?.thumb || skin.heroes[i],
        area: 'home',
        kind: 'Rasm',
        info:
          base === 'campus'
            ? '1248 × 624 px'
            : isIllustrated(base)
              ? '880 × 880 px'
              : '1200 × 900 px',
      });
    });
  for (const [path, id] of Object.entries(visualIcons)) {
    const group = path.split('/')[2];
    if (!isIllustrated(base) && group === 'nav') continue;
    const item = group === 'home' ? sectionArt(art, base, id) : null;
    const key = base === 'daftar' && item ? visualSlot('/visuals/daftar/' + id) : visualSlot(path);
    rows.push({
      key,
      title: placementTitle(path),
      src: content.images[path] || item?.thumb || iconPath(base, id),
      icon: icons.find((i) => i.id === id)?.emoji,
      area: group,
      kind: 'Belgi',
      info: group === 'nav' ? 'Menyu' : 'Belgi',
    });
  }
  for (const c of data?.courses || [])
    rows.push({
      key: courseSlot(c.id),
      title: c.title,
      area: 'courses',
      kind: 'Muqova',
      info: '1200 × 675 px',
    });
  for (const l of data?.lessons || []) {
    const cover = coverArt(art, base, l.courseId, l.id);
    rows.push({
      key: coverSlot(l.courseId, l.id),
      title: l.title,
      src:
        cover?.thumb ||
        content.images['/visuals/topics/' + l.id + '-cover'] ||
        skin?.covers[l.courseId + '/' + l.id],
      area: 'topics',
      kind: 'Muqova',
    });
  }
  for (const i of icons.filter((x) => x.id !== 'lamp'))
    rows.push({
      key: 'visual.symbol.' + i.id,
      title: i.label,
      src: iconPath(base, i.id),
      icon: i.emoji,
      area: 'symbol',
      kind: 'Belgi',
      info: 'Interfeysdagi ' + i.emoji,
    });
  const filtered = rows.filter(
    (r) =>
      (!area || r.area === area) &&
      (!kind || r.kind === kind) &&
      r.title.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const hash =
    area === 'cabinet'
      ? '#profile'
      : area === 'quiz'
        ? '#quiz/entrepreneurship-check'
        : area === 'topics'
          ? '#course/' + (data?.courses[0]?.id || 'tad-asoslari')
          : area === 'courses'
            ? '#courses'
            : '#home';
  return (
    <>
      <div className="st-filters">
        <DesignSelect value={design} onChange={setDesign} any={false} />
        <label className="ad-field">
          Sahifa
          <select
            value={area}
            onChange={(e) => {
              setArea(e.target.value);
              setKind('');
              setQ('');
            }}
          >
            <option value="">Barcha sahifalar</option>
            {Object.entries(pages).map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="ad-field">
          Toifa
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Hammasi</option>
            {['Rasm', 'Belgi', 'Muqova'].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label className="ad-field">
          Elementni qidiring
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Masalan, Kutubxona"
          />
        </label>
      </div>
      <div className="ad-actions">
        <Button variant="outline" onClick={() => setLook(true)}>
          Oldindan ko‘rish
        </Button>
        {desk.can('edit') && (
          <Button variant="secondary" onClick={() => startEditor({ design, hash })}>
            Sahifada tahrirlash
          </Button>
        )}
      </div>
      <p className="bo-hint" role="status">
        «{desk.designName(design)}» · {filtered.length} ta joy. Tahrirlash uchun rasmni tanlang.
        Kirish oynasi alohida boshqariladi.
      </p>
      {filtered.length ? (
        <SlotGrid key={design} design={design} rows={filtered} />
      ) : (
        <p className="empty-state">
          <Search size={18} /> Bunday element topilmadi. Sahifa yoki toifani o‘zgartiring.
        </p>
      )}
      {look && (
        <Sheet title="Oldindan ko‘rish" wide onClose={() => setLook(false)}>
          <PreviewPanel design={design} hash={hash} />
        </Sheet>
      )}
    </>
  );
}
