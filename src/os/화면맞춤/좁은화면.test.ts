import { describe, expect, it } from 'vitest';
import { 좁은화면 } from './배율';

describe('HD 미만 안내(기술 설계 1-1)', () => {
  it('HD · 노트북 FHD 150%의 브라우저 안쪽(1280 × 약 550~600)은 그대로 연다', () => {
    expect(좁은화면(1280, 600)).toBe(false);
    expect(좁은화면(1280, 552)).toBe(false); // 북마크 줄까지 보이는 경우(추정)
    expect(좁은화면(1280, 540)).toBe(false);
  });
  it('폭 1280 · 높이 540보다 작으면 안내', () => {
    expect(좁은화면(1279, 900)).toBe(true);
    expect(좁은화면(1280, 539)).toBe(true);
  });
});
