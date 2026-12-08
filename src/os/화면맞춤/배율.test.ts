import { describe, expect, it } from 'vitest';
import { 글자, 그림배수, 논리화면, 배율단계, 작업단추폭, 화소 } from './배율';

describe('배율단계', () => {
  it.each([[1, 1], [0.9, 1], [1.1, 1], [1.125, 1], [1.25, 1.25], [1.3, 1.25], [1.5, 1.5], [1.75, 1.5], [2, 2], [2.4, 2], [2.6, 3], [3, 3]])(
    'dpr %s → %s', (dpr, k) => expect(배율단계(dpr)).toBe(k));
});
describe('화소', () => {
  it('0.5에서 올림', () => { expect(화소(2, 1.25)).toBe(3); expect(화소(22, 1.25)).toBe(28); expect(화소(40, 1.25)).toBe(50); });
  it('150%', () => { expect(화소(2, 1.5)).toBe(3); expect(화소(22, 1.5)).toBe(33); expect(화소(40, 1.5)).toBe(60); });
  it('음수도 같은 크기로', () => { expect(화소(-9, 1.5)).toBe(-14); expect(화소(-1, 1.5)).toBe(-2); });
});
describe('글자', () => {
  it('100%', () => { expect(글자('ui', 1)).toEqual({ 서체: 'Galmuri11', 크기: 12 }); expect(글자('본문', 1)).toEqual({ 서체: 'Galmuri14', 크기: 15 }); });
  it('125%', () => { expect(글자('ui', 1.25)).toEqual({ 서체: 'Galmuri14', 크기: 15 }); expect(글자('본문', 1.25)).toEqual({ 서체: 'Galmuri9', 크기: 20 }); expect(글자('작은', 1.25)).toEqual({ 서체: 'Galmuri11', 크기: 12 }); });
  it('150%', () => { expect(글자('ui', 1.5)).toEqual({ 서체: 'Galmuri9', 크기: 20 }); expect(글자('본문', 1.5)).toEqual({ 서체: 'Galmuri11', 크기: 24 }); expect(글자('작은', 1.5)).toEqual({ 서체: 'Galmuri14', 크기: 15 }); });
  it('200% 이상은 100%의 정수배', () => { expect(글자('숫자', 2)).toEqual({ 서체: 'GalmuriMono11', 크기: 24 }); expect(글자('ui', 3)).toEqual({ 서체: 'Galmuri11', 크기: 36 }); });
});
describe('그림배수', () => {
  it('16칸 아이콘(1배)', () => { expect([1, 1.25, 1.5, 2].map((k) => 그림배수(1, k))).toEqual([1, 1, 2, 2]); });
  it('바탕화면 아이콘(2배)', () => { expect([1, 1.25, 1.5, 2].map((k) => 그림배수(2, k))).toEqual([2, 3, 3, 4]); });
});
describe('작업단추폭', () => {
  it.each([[1, 150], [1.25, 188], [1.5, 248], [2, 300]])('k %s → %s', (k, w) => expect(작업단추폭(k)).toBe(w));
});
describe('논리화면', () => {
  it('FHD 100%', () => expect(논리화면(1920, 1080, 1, 1)).toEqual({ W: 1920, H: 1080 }));
  it('FHD 125% — CSS 1536 × 864', () => expect(논리화면(1536, 864, 1.25, 1.25)).toEqual({ W: 1536, H: 864 }));
  it('브라우저 확대 110% — 단계 1, 장치 화소 기준', () => expect(논리화면(1745, 900, 1.1, 1)).toEqual({ W: 1919, H: 990 }));
});
