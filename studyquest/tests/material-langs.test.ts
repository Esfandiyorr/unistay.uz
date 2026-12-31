import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LANG_TAGS, courseLangs, langTags, legacyTest, legacyText } from '@/lib/material-langs';

/* 🌐 27: kartadagi til belgisi haqiqiy material tili — interfeys tili emas. */
const html = (name: string) => readFileSync('public/legacy/' + name + '.html', 'utf8');

describe('material tillari', () => {
  it('til belgilari hamma joyda bitta ro‘yxatdan', () => {
    expect(LANG_TAGS.map(([, tag]) => tag)).toEqual(['UZ', 'EN', 'RU']);
    expect(langTags(['ru', 'uz'])).toBe('UZ, RU');
  });
  it('asosiy kurs: matn UZ va EN; testi yo‘q mavzuga test tili yozilmaydi', () => {
    for (const n of [1, 4, 15]) expect(legacyText('m' + n)).toEqual(['uz', 'en']);
    expect(legacyTest('m4')).toBeNull();
    expect(legacyTest('m5')).toBeNull();
    expect(legacyTest('m1')).toEqual(['uz', 'en']);
    // ro'yxat taqdimot fayliga mos: inglizcha savollar faylda bor
    expect(html('mavzu-1')).toContain('QEN');
  });
  it('restoran kursi faqat o‘zbekcha', () => {
    expect(legacyText('r1')).toEqual(['uz']);
    expect(legacyTest('r1')).toEqual(['uz']);
  });
  it('taqdimot fayllari bilan mos: 4 va 5-mavzuda inglizcha test yo‘q, qolganida bor', () => {
    for (let n = 1; n <= 15; n++)
      expect(
        /\bQEN\s*=\s*(window\.SQ_Q\?null:)?\[\s*\{/.test(html('mavzu-' + n)),
        'mavzu-' + n,
      ).toBe(legacyTest('m' + n) !== null);
  });
  it('kurs tili — hamma darsda umumiy til; almashtirilgan test va havolali video inglizcha bo‘lib qolmaydi', () => {
    const none = new Set<string>(),
      m = (n: number) => ({ id: 'm' + n, legacyFile: 'mavzu-' + n + '.html' });
    expect(courseLangs([m(1), m(4)], undefined, none, none)).toEqual({
      text: ['uz', 'en'],
      test: ['uz', 'en'],
    });
    expect(courseLangs([m(1), m(2)], undefined, new Set(['m2']), none).test).toEqual(['uz']);
    // havolaning tili noma'lum: video bor, lekin til yozilmaydi
    expect(courseLangs([m(1)], undefined, none, new Set(['m1'])).video).toEqual([]);
  });
  it('o‘qituvchi kursi: faqat o‘zi ko‘rsatgan til, qoralama dars hisobga olinmaydi', () => {
    const l = { id: 'x', parts: { video: false, quiz: true } },
      none = new Set<string>();
    expect(courseLangs([l], 'ru', none, none)).toEqual({ text: ['ru'], test: ['ru'] });
    expect(courseLangs([{ ...l, draft: true }], 'ru', none, none)).toEqual({});
  });
});
