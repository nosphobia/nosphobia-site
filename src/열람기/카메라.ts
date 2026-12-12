// 판독 화면 기하 — RW1 scaleFor · boundsF · cellXY · boundsV · hitV · ease를 그대로 옮긴 순수 함수.
// 좌표는 종이 좌표(프레임 k의 위 = k × 1156). k는 열람 구간 안 몇째 프레임(0부터).
import { 동작설정, type 배율모드 } from './동작설정';

export type 판크기 = { 폭: number; 높이: number };
export type 경계 = { x0: number; x1: number; y0: number; y1: number };

const { 프레임, 읽기여백, 배율, 필름보기, 이송 } = 동작설정;

/** RW1 scaleFor — 늘 프레임 보기 판독 화면 크기(764 × 596)로 계산한다 */
export function 프레임배율(모드: 배율모드, 판: 판크기): number {
  const sW = Math.max(배율.최소, Math.min(배율.최대, (판.폭 - 배율.폭여백) / 배율.폭기준));
  const sA = Math.max(배율.전체최소, Math.min(sW, (판.높이 - 배율.전체여백) / 배율.전체기준));
  return 모드 === '전체' ? sA : 모드 === '확대' ? sW * 배율.확대 : sW;
}

/** RW1 boundsF — 프레임 k를 읽는 동안 화면 가운데가 갈 수 있는 범위 */
export function 프레임경계(k: number, s: number, 판: 판크기): 경계 {
  const top = k * 프레임.간격, hh = 판.높이 / (2 * s), hw = 판.폭 / (2 * s);
  const MT = 읽기여백.위, MB = 읽기여백.아래, MX = 읽기여백.좌우, PH = 프레임.종이높이, PW = 프레임.종이폭;
  let y0, y1, x0, x1;
  if (PH + MT + MB <= 2 * hh) { y0 = y1 = top + (PH + MB - MT) / 2; }
  else { y0 = top - MT + hh; y1 = top + PH + MB - hh; }
  if (PW + 2 * MX <= 2 * hw) { x0 = x1 = PW / 2; }
  else { x0 = -MX + hw; x1 = PW + MX - hw; }
  return { x0, x1, y0, y1 };
}

/** RW1 cellXY — 필름 보기에서 k째 칸의 왼쪽 위 */
export const 칸자리 = (k: number) => ({
  x: 필름보기.왼쪽 + Math.floor(k / 필름보기.칸수) * 필름보기.띠간격,
  y: 필름보기.위 + (k % 필름보기.칸수) * 필름보기.칸간격,
});

/** RW1 boundsV */
export function 필름경계(s: number, 판: 판크기): 경계 {
  const hw = 판.폭 / (2 * s), hh = 판.높이 / (2 * s), M = 필름보기.여백;
  const X0 = 0, X1 = 필름보기.판폭, Y0 = 필름보기.판위, Y1 = 필름보기.판아래;
  let x0, x1, y0, y1;
  if (X1 - X0 + 2 * M <= 2 * hw) x0 = x1 = (X0 + X1) / 2; else { x0 = X0 - M + hw; x1 = X1 + M - hw; }
  if (Y1 - Y0 + 2 * M <= 2 * hh) y0 = y1 = (Y0 + Y1) / 2; else { y0 = Y0 - M + hh; y1 = Y1 + M - hh; }
  return { x0, x1, y0, y1 };
}

/** RW1 hitV — 필름 보기 판 좌표 아래의 칸 번호(없으면 null) */
export function 칸찾기(px: number, py: number): number | null {
  const { 띠간격, 칸간격, 왼쪽, 위, 띠수, 칸수 } = 필름보기, { 종이폭, 종이높이 } = 프레임;
  const col = Math.floor(px / 띠간격); if (col < 0 || col > 띠수 - 1) return null;
  const lx = px - col * 띠간격 - 왼쪽; if (lx < 0 || lx > 종이폭) return null;
  const row = Math.floor((py - 위) / 칸간격); if (row < 0 || row > 칸수 - 1) return null;
  const ly = py - 위 - row * 칸간격; if (ly < 0 || ly > 종이높이) return null;
  return col * 칸수 + row;
}

/** 「이송 시간」 n = 옮기는 프레임 수 */
export const 이송시간 = (n: number) => 이송.기본ms + Math.min(이송.최대더함ms, Math.max(0, n - 1) * 이송.건너뜀ms);

/** RW1 ease — cubic-bezier(.6,.02,.25,1) 이분법 */
export function 곡선(x: number): number {
  const [x1, y1, x2, y2] = 동작설정.곡선;
  const bx = (t: number) => 3 * x1 * t * (1 - t) * (1 - t) + 3 * x2 * t * t * (1 - t) + t * t * t;
  const by = (t: number) => 3 * y1 * t * (1 - t) * (1 - t) + 3 * y2 * t * t * (1 - t) + t * t * t;
  let lo = 0, hi = 1, t = x;
  for (let n = 0; n < 24; n++) { t = (lo + hi) / 2; if (bx(t) < x) lo = t; else hi = t; }
  return by(t);
}
