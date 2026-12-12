// 광도계 · 밝기 — RW1 measure · setNeedle · renderVals의 식을 그대로 옮긴 순수 함수(RM0 규칙). 밝기 b는 0 ~ 100.
import { 동작설정 } from './동작설정';

const { 광도: L, 광도계: M, 밝기: B, 테이프덮개: T } = 동작설정;

export type 측정종류 = '종이밖' | '가림판' | '보통' | '막힘' | '테이프' | '메모';

/** 「밝기 → 화면 노출」 */
export const 노출 = (b: number) => B.노출최소 + (b / 100) * B.노출폭;

/** 측정점 아래 광도. 꿈틀 = 비치는 테이프가 판독 띠 아래에서 흔들리는 구간 */
export function 광도(종류: 측정종류, b: number): { 값: number; 꿈틀: boolean } {
  const 보통 = L.보통바닥 + (L.보통폭 * b) / 100;
  switch (종류) {
    case '종이밖': return { 값: L.종이밖, 꿈틀: false };
    case '가림판': case '막힘': return { 값: 0, 꿈틀: false };
    case '보통': return { 값: 보통, 꿈틀: false };
    case '메모': return { 값: 보통 - L.메모, 꿈틀: false };
    case '테이프':
      if (b < L.테이프시작) return { 값: 0, 꿈틀: false };
      if (b < L.테이프띠) return { 값: ((b - L.테이프시작) / (L.테이프띠 - L.테이프시작)) * L.테이프꿈틀최대, 꿈틀: true };
      return { 값: L.테이프띠값 + ((b - L.테이프띠) / (100 - L.테이프띠)) * L.테이프띠폭, 꿈틀: false };
  }
}

/** 「비치는 테이프」 덮개 불투명도 */
export const 테이프덮개 = (b: number) => (b > T.시작 ? 1 - ((b - T.시작) / (100 - T.시작)) * T.줄임 : 1);

/** 「바늘 무게」 한 화면 프레임 — 멈춤 핀에서 튕김 */
export function 바늘한걸음(n: { p: number; v: number }, 목표: number): { p: number; v: number } {
  let v = n.v * M.무게 + (목표 - n.p) * M.당김, p = n.p + v;
  if (p < M.핀[0]) { p = M.핀[0]; v = -v * M.튕김; }
  if (p > M.핀[1]) { p = M.핀[1]; v = -v * M.튕김; }
  return { p, v };
}

/** 바늘 회전각(그림 속 바늘이 그려진 자리만큼 보정) */
export const 바늘각도 = (p: number) => M.영도 + p * M.눈금도 + M.그림보정도;
/** 밝기 손잡이 회전각(그려 둔 바늘 5.7 자리만큼 보정) */
export const 손잡이각도 = (b: number) => B.손잡이영도 + b * B.손잡이도 - B.그림바늘도;
