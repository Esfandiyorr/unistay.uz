import { beforeEach, describe, expect, it } from 'vitest';
import { learnerSees, rankingScopeOf } from '@/lib/ranking';
import { rankingScope, rankingSetting, setRankingScope } from '@/lib/server/ranking-scope';
import { journalAction } from '@/lib/admin/journal-text';
import type { Actor } from '@/lib/types';

/* 🏆 Reyting ko'rinishi: standart — faqat o'z guruhi; umumiy reytingni faqat administrator yoqadi; guruhi yo'q
   odamga ikkala holatda ham ro'yxat berilmaydi. */
const rows = [{ classId: 'SN-1' }, { classId: 'SN-2' }, { classId: '' }];
const actor = (role: string) => ({ id: 'x-' + role, uid: 'x', name: 'Sinov', role }) as Actor;

describe('reyting ko‘rinishi', () => {
  beforeEach(() => {
    process.env.STUDYQUEST_DEMO = 'true';
  });

  it('qoida: o‘z guruhi, umumiy va guruhsiz', () => {
    expect(rows.filter(learnerSees('SN-1', 'group'))).toEqual([rows[0]]);
    expect(rows.filter(learnerSees('SN-1', 'all'))).toEqual(rows);
    // guruhsiz odam guruhsiz qatorlarni ham ko'rmaydi
    expect(rows.filter(learnerSees('', 'group'))).toEqual([]);
    expect(rows.filter(learnerSees('', 'all'))).toEqual([]);
    // noma'lum yoki buzilgan qiymat — faqat o'z guruhi
    for (const v of [undefined, null, '', 'ALL', true, {}]) expect(rankingScopeOf(v)).toBe('group');
  });

  it('standart — o‘z guruhi; faqat administrator o‘zgartiradi va ortga qaytaradi', async () => {
    expect(await rankingScope()).toBe('group');
    for (const role of ['student', 'teacher'])
      await expect(setRankingScope(actor(role), { op: 'all' })).rejects.toMatchObject({
        status: 403,
      });
    await expect(setRankingScope(actor('admin'), { op: 'hamma' })).rejects.toThrow();
    await expect(setRankingScope(actor('admin'), { op: 'all', x: 1 })).rejects.toThrow();
    expect(await rankingScope()).toBe('group');
    expect(await setRankingScope(actor('admin'), { op: 'all' }, 1000)).toEqual({
      scope: 'all',
      at: 1000,
      by: 'Sinov',
    });
    expect(await rankingScope()).toBe('all');
    await setRankingScope(actor('admin'), { op: 'group' });
    expect((await rankingSetting()).scope).toBe('group');
  });

  it('o‘zgarishlar jurnalida tushunarli nom bilan chiqadi', () => {
    expect(journalAction('rankingScope:all')).toBe('Umumiy reyting yoqildi');
    expect(journalAction('rankingScope:group')).toContain('faqat o‘z guruhini');
  });
});
