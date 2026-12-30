/* 🪪 Ro'yxatdan o'tishda login taklifi: «Ali Vali o'g'li» → ali.vali.ogli. Odam uni o'zgartirishi mumkin. */
const CYR: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'j',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'x',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sh',
  ъ: '',
  ы: 'i',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  ў: 'o',
  қ: 'q',
  ғ: 'g',
  ҳ: 'h',
};
const plain = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[а-яёўқғҳ]/g, (c) => CYR[c] ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f'‘’ʻʼ`]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '');
/** Bo'sh yoki juda qisqa ism bo'lsa — '' (taklif yo'q). */
export function suggestLogin(first: string, last: string, extra = ''): string {
  const v = [plain(first), plain(last)].filter(Boolean).join('.').slice(0, 40).replace(/\.+$/, '');
  return v.length >= 3 ? v + extra : '';
}
/** Server qoidasi bilan bir xil (lib/server/unistay/signup.ts LOGIN_RULE). */
export const loginOk = (v: string) => /^[a-z0-9._@-]{3,120}$/.test(v.trim().toLowerCase());
