'use client';
import { useSyncExternalStore } from 'react';
import { MessageCircle, MessageCircleOff } from 'lucide-react';
import { useApp } from './provider';
import { tr } from '@/lib/points';

/* 🙈 Yordamchini (robotcha) har kim o'zi uchun yashiradi: oynasidagi «Ekrandan yashirish» yoki menyudagi «Yordamchi»
   tugmachasi. Tanlov shu brauzerda saqlanadi (menyu joyi va tungi rejim kabi), hisobga yozilmaydi. Hammadan olib
   tashlash — administratorda («Aloqa va jamoa → Robotcha»). Alohida fayl: menyu robotchaning butun kodini yuklamasin. */
const KEY = 'unistay-robotcha-yashirin';
const listeners = new Set<() => void>();
// brauzer xotirasi yopiq bo'lsa ham shu oynada ishlaydi
let local: boolean | null = null;
const read = () => {
  if (local !== null) return local;
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
const elsewhere = (e: StorageEvent) => {
  if (e.key !== KEY && e.key !== null) return;
  local = null;
  listeners.forEach((f) => f());
};
function subscribe(f: () => void) {
  if (!listeners.size) window.addEventListener('storage', elsewhere);
  listeners.add(f);
  return () => {
    listeners.delete(f);
    if (!listeners.size) window.removeEventListener('storage', elsewhere);
  };
}
export const useRobotHidden = () => useSyncExternalStore(subscribe, read, () => false);
export function setRobotHidden(hidden: boolean) {
  local = null;
  try {
    if (hidden) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    local = hidden;
  }
  listeners.forEach((f) => f());
}

/** Menyudagi tugmacha: «Tungi rejim» va «Menyu tepada» yonida, telefonda ☰ ichida, menyu tepada bo'lsa «Yana» ichida. */
export function RobotTool() {
  const { lang } = useApp();
  const hidden = useRobotHidden();
  const hint = hidden
    ? tr(
        lang,
        'Yordamchini ekranda ko‘rsatish',
        'Show the helper on the screen',
        'Показать помощника на экране',
        'menu.robot-show.hint',
      )
    : tr(
        lang,
        'Yordamchini ekrandan yashirish',
        'Hide the helper from the screen',
        'Убрать помощника с экрана',
        'menu.robot-hide.hint',
      );
  const Icon = hidden ? MessageCircleOff : MessageCircle;
  const name = tr(lang, 'Yordamchi', 'Helper', 'Помощник', 'menu.robot.label');
  return (
    <button
      type="button"
      className="side-tool robot-tool"
      aria-label={name}
      aria-pressed={!hidden}
      title={hint}
      onClick={() => setRobotHidden(!hidden)}
    >
      <Icon size={18} aria-hidden="true" />
      <span>{name}</span>
      <i className={'side-switch' + (hidden ? '' : ' on')} aria-hidden="true" />
    </button>
  );
}
