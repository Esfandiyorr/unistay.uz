import 'server-only';
import { z } from 'zod';
import type { Actor } from '../types';
import { rankingScopeOf, type RankingScope, type RankingSetting } from '../ranking';
import { administrator } from './auth';
import { siteGet, siteUpdate } from './site-content';

/* 🏆 Reyting ko'rinishi (lib/ranking.ts): site/ranking = {scope, at, by}. Sozlama har so'rovda o'qiladi — administrator
   «faqat o'z guruhi»ga qaytarsa, boshqa guruhlar shu zahoti yopiladi. O'qib bo'lmasa ham — faqat o'z guruhi. */
export async function rankingSetting(): Promise<RankingSetting> {
  const raw = await siteGet<Record<string, unknown>>('ranking');
  return {
    scope: rankingScopeOf(raw?.scope),
    at: Number(raw?.at) || 0,
    by: typeof raw?.by === 'string' ? raw.by : '',
  };
}
export const rankingScope = (): Promise<RankingScope> =>
  rankingSetting().then(
    (s) => s.scope,
    () => 'group' as const,
  );

const input = z.object({ op: z.enum(['group', 'all']) }).strict();

/** Administrator: hamma faqat o'z guruhini ko'rsin (group) yoki umumiy reyting (all). */
export async function setRankingScope(a: Actor, raw: unknown, now = Date.now()) {
  administrator(a);
  const { op } = input.parse(raw);
  await siteUpdate({
    ranking: { scope: op, at: now, by: (a.name || a.id).slice(0, 60) },
  });
  return rankingSetting();
}
