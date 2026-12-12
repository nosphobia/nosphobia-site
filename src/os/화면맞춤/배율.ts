// 바탕화면 픽셀 층의 배율 규칙(화면기준 설계 3절, 기술 설계 1-1).
// 픽셀 층 안은 장치 화소 좌표다. 설계 값(100% px)은 화소(n, k)로 바꿔 그린다.
const 단계들 = [1, 1.25, 1.5, 2];

export function 배율단계(dpr: number): number {
  if (dpr > 2) return Math.max(2, Math.round(dpr));
  return 단계들.reduce((가, 나) => (Math.abs(나 - dpr) < Math.abs(가 - dpr) ? 나 : 가));
}

// 0.5에서 올림, 음수는 같은 크기로(그림자 −1px도 +1px과 같은 두께).
export const 화소 = (n: number, k: number): number => Math.sign(n) * Math.round(Math.abs(n) * k);

export type 글자역할 = 'ui' | '본문' | '숫자' | '작은';
type 짝 = { 서체: string; 크기: number };
const 글자표: Record<string, Record<글자역할, 짝>> = {
  '1': { ui: { 서체: 'Galmuri11', 크기: 12 }, 본문: { 서체: 'Galmuri14', 크기: 15 }, 숫자: { 서체: 'GalmuriMono11', 크기: 12 }, 작은: { 서체: 'Galmuri9', 크기: 10 } },
  '1.25': { ui: { 서체: 'Galmuri14', 크기: 15 }, 본문: { 서체: 'Galmuri9', 크기: 20 }, 숫자: { 서체: 'Galmuri14', 크기: 15 }, 작은: { 서체: 'Galmuri11', 크기: 12 } },
  '1.5': { ui: { 서체: 'Galmuri9', 크기: 20 }, 본문: { 서체: 'Galmuri11', 크기: 24 }, 숫자: { 서체: 'Galmuri9', 크기: 20 }, 작은: { 서체: 'Galmuri14', 크기: 15 } },
};
export function 글자(역할: 글자역할, k: number): 짝 {
  const 표 = 글자표[String(k)];
  if (표) return 표[역할];
  const 기본 = 글자표['1'][역할]; // 2 이상 정수 단계
  return { 서체: 기본.서체, 크기: 기본.크기 * k };
}

export const 그림배수 = (기본배수: number, k: number): number => Math.max(1, Math.round(기본배수 * k));

export function 작업단추폭(k: number): number {
  if (k === 1.5) return 248; // 큰 글자에서 '단말 이용 수칙.txt'가 잘리지 않게(바탕화면 설계 10-4)
  return 화소(150, k);
}

export type 화면 = { W: number; H: number };
export const 논리화면 = (폭: number, 높이: number, dpr: number, k: number): 화면 =>
  ({ W: Math.floor((폭 * dpr) / k), H: Math.floor((높이 * dpr) / k) });

// HD 미만 안내(기술 설계 1-1). 높이 540: HD 화면 · FHD 150% 노트북의 브라우저 안쪽(1280 × 약 550~600)도 열리게(12/13 디렉터 결정).
export const 최소폭 = 1280, 최소높이 = 540;
export const 좁은화면 = (폭: number, 높이: number) => 폭 < 최소폭 || 높이 < 최소높이;
