'use client';
import type { LoginDesign } from '@/lib/login-design';
import { useApp } from './provider';
import { part } from './part';
import type { EntryMode } from '@/lib/return-to';

/* 🔑 Kirish oynasi ikki xil: mustaqil (UZCLOUD) rejimda — login va parol (standalone-login.tsx), aks holda —
   avvalgi talaba/Google kirishi (legacy-auth.tsx). Faqat keraklisi yuklanadi. */
type LoginProps = { onClose?: () => void; preview?: LoginDesign; mode?: EntryMode };
export const StandaloneLogin = part<LoginProps>(() =>
  import('./standalone-login').then((m) => m.StandaloneLogin),
);
const LegacyAuthPanel = part<LoginProps>(() =>
  import('./legacy-auth').then((m) => m.LegacyAuthPanel),
);

/** Profil sahifasidan «Eski profilni ulash» bosilganda kirish oynasi shu qadamdan ochiladi */
export const GLINK_OPEN = 'sq-glink-open';

/** Kirish oynasi: mustaqil (UZCLOUD) rejimda — login va parol, aks holda — mavjud talaba/Google kirishi. */
export function AuthPanel(props: LoginProps) {
  const { standalone } = useApp();
  return standalone ? <StandaloneLogin {...props} /> : <LegacyAuthPanel {...props} />;
}
