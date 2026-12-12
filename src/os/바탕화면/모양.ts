// 바탕화면 픽셀 층에서 여러 부품이 함께 쓰는 모양 — 원판 Tabs-base의 값.
// 색은 같은 값의 Design System 토큰(바탕화면 설계 10-3), px는 배율 단계에 맞춰 p(n)으로.
import { 글자, type 글자역할 } from '../화면맞춤/배율';

export const 색 = {
  먹: 'var(--os-outline)', // #2a2722
  밝은빛: 'var(--os-bevel-light)', // #f1ebdd
  그늘: 'var(--os-bevel-dark)', // #857c68
  종이: 'var(--paper)', // #fbf8f1
  면: 'var(--os-face)', // #d6cfbf
  바탕: 'var(--os-desktop)', // #e6dfcf
  옅은선: 'var(--paper-line)', // #e6dfcf (카드 안 가는 선)
  막대: 'var(--os-titlebar)', // #2b2925
  막대글: 'var(--os-titlebar-ink)', // #f3eee2
  흐린글: 'var(--ink-muted)', // #5c5546
  꺼진탭: 'var(--os-tab-off)', // #c6bea9
  옅은종이: 'var(--paper-shade)', // #ece6d8
  양식선: 'var(--form-rule)', // #b3aa95
};

type P = (n: number) => number;
const px = (n: number) => `${n}px`;

// 2px 입체 테두리 — 볼록(shadow-bevel-raised) · 오목(shadow-bevel-sunken)
export const 볼록 = (p: P) =>
  `inset ${px(-p(1))} ${px(-p(1))} 0 ${색.먹}, inset ${px(p(1))} ${px(p(1))} 0 ${색.밝은빛}, inset ${px(-p(2))} ${px(-p(2))} 0 ${색.그늘}, inset ${px(p(2))} ${px(p(2))} 0 ${색.종이}`;
export const 오목 = (p: P) =>
  `inset ${px(p(1))} ${px(p(1))} 0 ${색.그늘}, inset ${px(-p(1))} ${px(-p(1))} 0 ${색.종이}, inset ${px(p(2))} ${px(p(2))} 0 ${색.먹}, inset ${px(-p(2))} ${px(-p(2))} 0 ${색.밝은빛}`;
// 1px 오목(상태 줄 칸 · 알림 영역)
export const 얕은오목 = (p: P) => `inset ${px(p(1))} ${px(p(1))} 0 ${색.그늘}, inset ${px(-p(1))} ${px(-p(1))} 0 ${색.종이}`;
export const 창그림자 = (p: P) => `${px(p(3))} ${px(p(3))} 0 rgba(42,39,34,0.22)`; // shadow-os-window

// 5단 계단 제목 막대(바탕화면 설계 10-2) — 활성 · 비활성
export const 계단 = (방향: string, 켜짐: boolean) => 켜짐
  ? `linear-gradient(${방향}, var(--os-titlebar) 0 46%, var(--os-titlebar-2) 46% 62%, var(--os-titlebar-3) 62% 76%, var(--os-titlebar-4) 76% 88%, var(--os-titlebar-5) 88% 100%)`
  : `linear-gradient(${방향}, var(--os-titlebar-off-1) 0 46%, var(--os-titlebar-off-2) 46% 62%, var(--os-titlebar-off-3) 62% 76%, var(--os-titlebar-off-4) 76% 88%, var(--os-titlebar-off-5) 88% 100%)`;

const 대신글꼴: Record<string, string> = {
  Galmuri11: `'Nanum Gothic', sans-serif`, Galmuri14: `'Nanum Gothic', sans-serif`,
  Galmuri9: `'Nanum Gothic', sans-serif`, GalmuriMono11: `'Nanum Gothic Coding', monospace`,
};

// 갈무리 글자 — 원판의 Galmuri11 12px = ui, Galmuri14 15px = 본문, GalmuriMono11 12px = 숫자, Galmuri9 10px = 작은.
// 줄 = 100% 줄 높이(px). 배율 단계마다 정해진 서체 · 크기 짝으로 바뀐다(화면기준 설계 3절).
export function 글(역할: 글자역할, k: number, 줄?: number, 굵게 = false): string {
  const { 서체, 크기 } = 글자(역할, k);
  const 줄값 = 줄 === undefined ? '' : `/${Math.round(줄 * k)}px`;
  return `${굵게 ? '700 ' : ''}${크기}px${줄값} '${서체}', ${대신글꼴[서체]}`;
}
export const 서체만 = (역할: 글자역할, k: number) => { const { 서체 } = 글자(역할, k); return `'${서체}', ${대신글꼴[서체]}`; };
