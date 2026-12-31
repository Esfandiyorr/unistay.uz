import 'server-only';
import { createHash } from 'node:crypto';
import { marketRules, marketTerms } from '../../market-text';
import type { Say } from '../../passport-text';
import type { RulesDesk, RulesState, RulesText, TermsPage } from '../../market';
import { ANY } from '../../cms/types';
import type { Actor } from '../../types';
import { isChief, requireChief } from '../admin/duties';
import { editRecord } from '../admin/records';
import { ApiError, check } from '../auth';
import { currentLive } from '../cms/live';
import { decide } from '../commerce/core';
import { siteGet } from '../site-content';
import { transaction } from '../unistay/db';
import { requireModerator, sellersOpen } from './common';

/* 📜 Qoidalar tasdig'i: bosh administrator aynan qaysi matnni tasdiqlagani nazorat summasi bilan saqlanadi. Matn keyin
   «Dizayn va kontent»da o'zgarsa (uch tildan birida ham) summa mos kelmaydi va yangi e'lon nashr qilinmaydi — egasi
   yangi matnni o'qib, qayta tasdiqlaguncha. Saytda turgan e'lonlarga bu ta'sir qilmaydi. «market-sellers» moduli
   yoqilsa yoki yopilsa ham matn almashadi va tasdiq qayta so'raladi. */
const PATH = 'marketRules';
type Saved = { hash: string; at: number; by: string; v: number };

type Texts = Record<(typeof LANGS)[number], RulesText>;
const LANGS = ['uz', 'en', 'ru'] as const;
/** Har tilda saytda aynan qanday yozilgani; dizaynlardan birida boshqacha bo'lsa, u ham qo'shib ko'rsatiladi. */
async function textsOf(build: (L: Say) => RulesText): Promise<Texts> {
  const live = await currentLive();
  const read =
    (lang: (typeof LANGS)[number]): Say =>
    (uz, en, ru, key) => {
      const of = (d: string) => live.layers[d]?.texts[lang]?.[key];
      const base = of(ANY) ?? { uz, en, ru }[lang];
      const own = Object.keys(live.layers)
        .sort()
        .filter((d) => d !== ANY)
        .flatMap((d) => {
          const v = of(d);
          return typeof v === 'string' && v !== base ? [v] : [];
        });
      return [base, ...own].join(' / ');
    };
  return { uz: build(read('uz')), en: build(read('en')), ru: build(read('ru')) };
}
const rulesTexts = () => {
  const all = sellersOpen();
  return textsOf((L) => marketRules(L, all));
};
const hashOf = (t: Texts) =>
  createHash('sha256').update(JSON.stringify(t)).digest('hex').slice(0, 32);
const textHash = async () => hashOf(await rulesTexts());
/** Moderator bo'limi: uch tildagi matn va tasdiq holati. Tasdiqlash faqat bosh administratorda. */
export async function rulesDesk(a: Actor): Promise<RulesDesk> {
  await requireModerator(a);
  const [texts, saved, chief, terms, termsSaved] = await Promise.all([
    rulesTexts(),
    siteGet<Saved>(PATH),
    isChief(a),
    textsOf(marketTerms),
    siteGet<SavedTerms>(TERMS_PATH),
  ]);
  return {
    ...stateOf(hashOf(texts), saved),
    texts,
    chief,
    terms: { ...stateOf(hashOf(terms), termsSaved), texts: terms, blanks: hasBlanks(terms) },
  };
}
const stateOf = (hash: string, saved: Saved | null | undefined): RulesState => {
  const ok = !!saved?.hash && saved.hash === hash;
  return { hash, ok, at: saved?.at || null, changed: !!saved?.hash && !ok };
};
export async function rulesState(): Promise<RulesState> {
  const [hash, saved] = await Promise.all([textHash(), siteGet<Saved>(PATH)]);
  return stateOf(hash, saved);
}
export async function requireRules() {
  const s = await rulesState();
  if (!s.ok)
    throw new ApiError(
      409,
      'Marketplace qoidalari hali tasdiqlanmagan. Qoralama saqlanib turadi, keyinroq yuborasiz.',
      'RULES',
    );
  return s.hash;
}
export async function approveRules(a: Actor, hash: string, now = Date.now()) {
  await requireChief(a);
  check(
    hash === (await textHash()),
    409,
    'Qoidalar matni hozirgina o‘zgardi. Yangisini o‘qib, qayta tasdiqlang.',
  );
  await editRecord<Saved>(PATH, undefined, () => ({ hash, at: now, by: a.id, v: 0 }));
  await transaction((c) =>
    decide(c, { by: a.id, action: 'market.rules', target: 'market', data: { hash } }),
  );
}

/* 📦 [15] Tovar shartlari (yetkazib berish, nuqson, murojaat, qaytarish): qoidalardan alohida tasdiqlanadi va e'lon
   nashriga ta'sir qilmaydi. Tasdiqlangan matnning o'zi saqlanadi: xaridor doim oxirgi TASDIQLANGAN nusxani ko'radi,
   «Dizayn va kontent»dagi keyingi tahrir qayta tasdiqlanmaguncha qoralama bo'lib turadi. */
const TERMS_PATH = 'marketTerms';
type SavedTerms = Saved & { texts: Texts };
/** To'ldirilmagan joy: matndagi [ … ]. */
const hasBlanks = (t: Texts) =>
  /\[[^\]]*\]/.test(
    Object.values(t)
      .flatMap((x) => x.flatMap((r) => [r.title, ...r.points]))
      .join('\n'),
  );
export async function termsPage(): Promise<TermsPage> {
  const s = await siteGet<SavedTerms>(TERMS_PATH);
  return s?.texts ? { texts: s.texts, at: s.at } : null;
}
export async function approveTerms(a: Actor, hash: string, now = Date.now()) {
  await requireChief(a);
  const texts = await textsOf(marketTerms);
  check(
    hash === hashOf(texts),
    409,
    'Shartlar matni hozirgina o‘zgardi. Yangisini o‘qib, qayta tasdiqlang.',
  );
  check(!hasBlanks(texts), 400, 'Matnda to‘ldirilmagan [joy] bor. Avval uchala tilda to‘ldiring.');
  await editRecord<SavedTerms>(TERMS_PATH, undefined, () => ({
    hash,
    texts,
    at: now,
    by: a.id,
    v: 0,
  }));
  await transaction((c) =>
    decide(c, { by: a.id, action: 'market.terms', target: 'market', data: { hash } }),
  );
}
