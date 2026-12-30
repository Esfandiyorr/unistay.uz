'use client';
import { useState, type ReactNode } from 'react';
import { iconPath, navIcons } from '@/lib/skin-icons';
import { useCmsBase, useCmsImage } from './cms/live';

export function SkinIcon({
  id,
  slot,
  children,
}: {
  id?: string;
  slot: string;
  children: ReactNode;
}) {
  const skin = useCmsBase(),
    image = useCmsImage(slot);
  const [failed, setFailed] = useState('');
  const src = image?.small || image?.src || iconPath(skin, id);
  if (!src || failed === src) return <>{children}</>;
  return (
    <span className="skin-symbol" data-cms-slot={slot} aria-hidden="true">
      <img
        alt=""
        src={src}
        width="32"
        height="32"
        decoding="async"
        onError={() => setFailed(src)}
      />
    </span>
  );
}
export function NavSymbol({ id, children }: { id: string; children: ReactNode }) {
  return (
    <SkinIcon id={navIcons[id]} slot={'visual.nav.' + id}>
      {children}
    </SkinIcon>
  );
}
