import { describe, expect, it } from 'vitest';
import {
  entryMode,
  isEntry,
  isProductHash,
  readReturn,
  RETURN_TTL,
  safeReturn,
} from '../lib/return-to';
import { loginOk, suggestLogin } from '../lib/login-suggest';

describe('🔙 kirgandan keyin qaytish manzili', () => {
  it('faqat ruxsat etilgan ichki bo‘limlar', () => {
    for (const v of [
      'course/restoran',
      '#services/xizmat/slides',
      'lesson/m3',
      'library/read/k_1',
      'sinov/k_abc',
      'arena/live',
    ])
      expect(safeReturn(v)).toBe(v.replace('#', ''));
  });
  it('tashqi, boshqaruv, kalitli va buzuq manzillar rad etiladi', () => {
    for (const v of [
      '',
      'home',
      'login',
      'royxat',
      'admin/moliya',
      'teacher',
      'havola/tiklash/abc',
      'https://yomon.example/x',
      '//yomon.example',
      'course//yomon.example',
      'javascript:alert(1)',
      'course/../admin',
      'course/x?u=//yomon.example',
      'course/x#y',
      'lesson/m1\nadmin',
      'course/' + 'a'.repeat(300),
      null,
      5,
      { to: 'course/x' },
    ])
      expect(safeReturn(v), String(v)).toBe('');
  });
  it('ikki soatdan eski yoki buzuq yozuv unutiladi', () => {
    const at = 1_000_000_000_000;
    const raw = JSON.stringify({ to: 'course/restoran', at });
    expect(readReturn(raw, at + 60_000)).toBe('course/restoran');
    expect(readReturn(raw, at + RETURN_TTL + 1)).toBe('');
    expect(readReturn(raw, at - 3600_000)).toBe('');
    expect(readReturn('{"to":"admin","at":' + at + '}', at)).toBe('');
    expect(readReturn('buzuq', at)).toBe('');
    expect(readReturn(null, at)).toBe('');
  });
  it('kirish va ro‘yxatdan o‘tish manzillari, mahsulot sahifalari', () => {
    expect(isEntry('#login') && isEntry('royxat')).toBe(true);
    expect(isEntry('course/login')).toBe(false);
    expect(entryMode('#royxat')).toBe('signup');
    expect(entryMode('login')).toBe('login');
    expect(isProductHash('course/restoran') && isProductHash('services/xizmat/slides')).toBe(true);
    expect(isProductHash('lesson/m1') || isProductHash('course/x/xabar')).toBe(false);
  });
});
describe('🪪 login taklifi', () => {
  it('lotin va kirill ismdan, server qoidasiga mos', () => {
    expect(suggestLogin('Sinov', 'O‘ktamov')).toBe('sinov.oktamov');
    expect(suggestLogin('Шаҳзод', 'Ғаниев')).toBe('shahzod.ganiev');
    expect(suggestLogin(' Anna-Mariya ', "D'Test")).toBe('anna.mariya.dtest');
    expect(suggestLogin('A', '')).toBe('');
    for (const v of [
      suggestLogin('Sinov', 'O‘ktamov', '42'),
      suggestLogin('Jamshidbek'.repeat(4), 'Uzunfamiliya'.repeat(4), '77'),
    ])
      expect(loginOk(v), v).toBe(true);
    expect(loginOk('ab')).toBe(false);
    expect(loginOk('иван')).toBe(false);
  });
});
