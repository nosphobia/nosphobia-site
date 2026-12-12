import { describe, expect, it } from 'vitest';
import { 곡선, 이송시간, 칸자리, 칸찾기, 필름경계, 프레임경계, 프레임배율 } from './카메라';
import { 광도, 노출, 바늘각도, 바늘한걸음, 손잡이각도, 테이프덮개 } from './광도';

const 프레임판 = { 폭: 764, 높이: 596 };

describe('카메라 — RW1 scaleFor · boundsF · cellXY · hitV · boundsV (작동 시안 4절)', () => {
  it('배율: 폭 = (764 − 40) / 820, 전체 = min(폭, (596 − 24) / 1116), 확대 = 폭 × 1.44', () => {
    expect(프레임배율('폭', 프레임판)).toBeCloseTo(724 / 820, 6);
    expect(프레임배율('전체', 프레임판)).toBeCloseTo(572 / 1116, 6);
    expect(프레임배율('확대', 프레임판)).toBeCloseTo((724 / 820) * 1.44, 6);
  });
  it('배율 폭은 0.35 ~ 1.1로 묶임', () => {
    expect(프레임배율('폭', { 폭: 2000, 높이: 596 })).toBe(1.1);
    expect(프레임배율('폭', { 폭: 200, 높이: 596 })).toBe(0.35);
  });
  it('프레임 경계: 읽기 여백 위 40 · 아래 44 · 좌우 22, 종이가 화면보다 좁으면 가운데', () => {
    const s = 724 / 820, b = 프레임경계(1, s, 프레임판);
    const hh = 596 / (2 * s);
    expect(b.y0).toBeCloseTo(1156 - 40 + hh, 6);
    expect(b.y1).toBeCloseTo(1156 + 1016 + 44 - hh, 6);
    expect(b.x0).toBe(360); expect(b.x1).toBe(360);
  });
  it('프레임 경계: 확대면 좌우로 움직일 수 있음', () => {
    const s = (724 / 820) * 1.44, b = 프레임경계(0, s, 프레임판), hw = 764 / (2 * s);
    expect(b.x0).toBeCloseTo(-22 + hw, 6); expect(b.x1).toBeCloseTo(720 + 22 - hw, 6);
  });
  it('필름 보기 칸 자리: 띠 5 × 12, 띠 간격 1200, 칸 간격 1436', () => {
    expect(칸자리(0)).toEqual({ x: 120, y: 420 });
    expect(칸자리(13)).toEqual({ x: 1320, y: 1856 });
    expect(칸자리(59)).toEqual({ x: 4920, y: 420 + 11 * 1436 });
  });
  it('칸 찾기: 칸 안이면 번호, 칸 사이 · 띠 밖이면 없음', () => {
    expect(칸찾기(1330, 1866)).toBe(13);
    expect(칸찾기(100, 500)).toBeNull();
    expect(칸찾기(130, 420 + 1016 + 10)).toBeNull();
    expect(칸찾기(6100, 500)).toBeNull();
  });
  it('필름 경계: 판 전체(0 ~ 5760 × −1180 ~ 18072)에 여백 80, 판이 화면보다 좁으면 가운데', () => {
    const 판 = { 폭: 846, 높이: 596 };
    const a = 필름경계(0.13, 판), hh = 596 / (2 * 0.13);
    expect(a.x0).toBe(2880); expect(a.x1).toBe(2880);
    expect(a.y0).toBeCloseTo(-1260 + hh, 6); expect(a.y1).toBeCloseTo(18152 - hh, 6);
    const b = 필름경계(0.5, 판);
    expect(b.x0).toBeCloseTo(-80 + 846, 6); expect(b.x1).toBeCloseTo(5840 - 846, 6);
  });
  it('이송 시간: 0.6초 + 건너뛴 프레임마다 25ms(최대 +0.5초)', () => {
    expect(이송시간(1)).toBe(600); expect(이송시간(2)).toBe(625); expect(이송시간(30)).toBe(1100);
  });
  it('곡선 cubic-bezier(.6,.02,.25,1): 끝점과 가운데', () => {
    expect(곡선(0)).toBeCloseTo(0, 4); expect(곡선(1)).toBeCloseTo(1, 4);
    expect(곡선(0.5)).toBeGreaterThan(0.5);
  });
});

describe('광도 — RW1 measure · setNeedle · 밝기 (작동 시안 4절, 밝기는 0 ~ 100)', () => {
  it('밝기 → 화면 노출 0.48 + 0.91 × 밝기/10', () => {
    expect(노출(0)).toBeCloseTo(0.48, 6); expect(노출(57)).toBeCloseTo(0.99870, 4); expect(노출(100)).toBeCloseTo(1.39, 6);
  });
  it('보통 프레임 4 + 3 × 밝기/10, 종이 밖 0.6, 가림판 · 막힌 가림 0', () => {
    expect(광도('보통', 57)).toEqual({ 값: 4 + 1.71, 꿈틀: false });
    expect(광도('보통', 0).값).toBe(4); expect(광도('보통', 100).값).toBe(7);
    expect(광도('종이밖', 57).값).toBe(0.6);
    expect(광도('가림판', 100).값).toBe(0); expect(광도('막힘', 100).값).toBe(0);
  });
  it('비치는 테이프: 5.5 미만 0 → 9.0까지 0 → 3.4 꿈틀 → 9.0 이상 4 ~ 4.5', () => {
    expect(광도('테이프', 50)).toEqual({ 값: 0, 꿈틀: false });
    expect(광도('테이프', 72.5).값).toBeCloseTo(1.7, 6); expect(광도('테이프', 72.5).꿈틀).toBe(true);
    expect(광도('테이프', 95)).toEqual({ 값: 4.25, 꿈틀: false });
  });
  it('음화 메모: 보통 값 − 0.6', () => { expect(광도('메모', 57).값).toBeCloseTo(5.11, 6); });
  it('테이프 덮개 불투명도: 밝기 8.5까지 1 → 10에서 0.42', () => {
    expect(테이프덮개(85)).toBe(1); expect(테이프덮개(100)).toBeCloseTo(0.42, 6);
  });
  it('바늘 한 걸음: 속도 × 0.86 + (목표 − 위치) × 0.042', () => {
    const n = 바늘한걸음({ p: 0, v: 0 }, 5);
    expect(n.v).toBeCloseTo(0.21, 6); expect(n.p).toBeCloseTo(0.21, 6);
  });
  it('바늘 멈춤 핀 10.12에서 튕김(속도 × −0.3)', () => {
    const n = 바늘한걸음({ p: 10.1, v: 0.5 }, 10);
    expect(n.p).toBe(10.12); expect(n.v).toBeCloseTo(-(0.5 * 0.86 - 0.1 * 0.042) * 0.3, 6);
  });
  it('바늘 각도 0 = −47°(그림 보정 −5.64), 손잡이 0 = −135°(그림 바늘 5.7 자리 보정)', () => {
    expect(바늘각도(0)).toBeCloseTo(-52.64, 6); expect(바늘각도(10)).toBeCloseTo(41.36, 6);
    expect(손잡이각도(57)).toBeCloseTo(0, 6); expect(손잡이각도(0)).toBeCloseTo(-153.9, 6);
  });
});
