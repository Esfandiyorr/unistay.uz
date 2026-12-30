'use client';
import { useState } from 'react';
import { icons, groups, iconPath, iconUses, placementTitle } from '@/lib/skin-icons';
import { isIllustrated } from '@/lib/skins';
import type { Picked } from './media';
import { Button } from '../../ui/button';

export function SymbolPicker({ skin, select }: { skin: string; select: (x: Picked) => void }) {
  const [open, setOpen] = useState(false),
    [q, setQ] = useState(''),
    [cat, setCat] = useState('');
  if (!isIllustrated(skin)) return null;
  const list = icons.filter(
    (i) =>
      (!cat || i.group === cat) &&
      (i.label + ' ' + i.emoji).toLowerCase().includes(q.toLowerCase().trim()),
  );
  return (
    <div className="st-symbols">
      <Button variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Belgilarni yopish' : '64 ta tayyor emoji'}
      </Button>
      {open && (
        <>
          <div className="st-filters">
            <label className="ad-field">
              Emoji qidirish
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Masalan, kitob"
              />
            </label>
            <label className="ad-field">
              Toifa
              <select value={cat} onChange={(e) => setCat(e.target.value)}>
                <option value="">Barcha belgilar</option>
                {Object.entries(groups).map(([key, n]) => (
                  <option value={key} key={key}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="st-symbol-list">
            {list.map((i) => {
              const src = iconPath(skin, i.id),
                paths = iconUses(i.id);
              const use =
                paths.map((path) => placementTitle(path)).join(', ') ||
                (i.id === 'lamp' ? 'Zaxira' : 'Interfeys · ' + i.emoji);
              return (
                <button
                  type="button"
                  key={i.id}
                  title={use}
                  aria-label={i.label}
                  onClick={() => {
                    select({
                      id: src,
                      src,
                      small: src,
                      w: 0,
                      h: 0,
                      alt: {},
                      name: i.label,
                      builtin: true,
                    });
                    setOpen(false);
                  }}
                >
                  <img alt="" src={src} width="48" height="48" loading="lazy" decoding="async" />
                  {i.label}
                </button>
              );
            })}
            {!list.length && <p role="status">Belgi topilmadi.</p>}
          </div>
        </>
      )}
    </div>
  );
}
