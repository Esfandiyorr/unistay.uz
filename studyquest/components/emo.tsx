import { SkinIcon } from './skin-icon';
import { iconFor } from '@/lib/skin-icons';
import { daftarIcon, leadingEmoji } from '@/lib/daftar-icons';

/* 🖋 Bezak emojisi: asl dizaynda — o'sha emoji, Daftar'da — bir xil chiziqli ikonka (app/daftar-icons.css).
   Faqat dastur yozgan bezaklar uchun; foydalanuvchi yozgan matnga ishlatilmaydi. */
export function Emo({ e }: { e: string }) {
  const icon = daftarIcon(e);
  const id = iconFor(e);
  const fallback = !icon ? (
    <>{e}</>
  ) : (
    <span className="emo" data-icon={icon} aria-hidden="true">
      {e}
    </span>
  );
  return id ? (
    <SkinIcon id={id} slot={'visual.symbol.' + id}>
      {fallback}
    </SkinIcon>
  ) : (
    fallback
  );
}

/** Dastur matni boshidagi bezak emojisi: «🎯 Jami qolgan» → <Emo e="🎯" /> Jami qolgan. */
export function EmoText({ text }: { text: string }) {
  const m = leadingEmoji(text);
  if (!m || !daftarIcon(m[0])) return <>{text}</>;
  return (
    <>
      <Emo e={m[0]} /> {m[1]}
    </>
  );
}
