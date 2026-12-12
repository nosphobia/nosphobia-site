// 창 관리 동작 — 원판 Tabs-base의 open · close · front · minimize · restore · maxToggle · topId ·
// 끌기(move/up) · 크기 조절(rs)을 순수 함수로 옮김. 좌표는 논리 px(100% 설계 값).
import type { 화면 } from '../화면맞춤/배율';
import { 기본자리, 작업표시줄높이, 창정의들, type 자리, type 창id } from './창정의';

export type 창 = 자리 & { 열림: boolean; 최소화: boolean; 최대화: boolean };
export type 창관리 = { 창들: Partial<Record<창id, 창>>; 순서: 창id[]; 작업단추: 창id[] };
export type 크기방향 = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const 빼고 = (목록: 창id[], id: 창id) => 목록.filter((o) => o !== id);
const 고침 = (s: 창관리, id: 창id, 바뀜: Partial<창>): 창관리 => ({ ...s, 창들: { ...s.창들, [id]: { ...s.창들[id]!, ...바뀜 } } });

export const 최대화자리 = ({ W, H }: 화면): 자리 => ({ x: 0, y: 0, w: W, h: H - 작업표시줄높이 });

export function 앞으로(s: 창관리, id: 창id): 창관리 {
  return { ...s, 순서: [...빼고(s.순서, id), id] };
}

export function 맨앞(s: 창관리): 창id | undefined {
  return s.순서.filter((o) => s.창들[o]?.열림 && !s.창들[o]?.최소화).at(-1);
}

export function 창열기(s: 창관리, id: 창id, 화면: 화면): 창관리 {
  const 지금 = s.창들[id];
  if (지금?.열림) return 지금.최소화 ? 복원(s, id) : 앞으로(s, id);
  const 정의 = 창정의들[id];
  return {
    창들: { ...s.창들, [id]: { ...기본자리(id, 화면), 열림: true, 최소화: false, 최대화: false } },
    순서: [...빼고(s.순서, id), id],
    작업단추: 정의.종류 === '경고' ? s.작업단추 : [...빼고(s.작업단추, id), id],
  };
}

export function 창닫기(s: 창관리, id: 창id): 창관리 {
  if (!s.창들[id]) return s;
  return { ...고침(s, id, { 열림: false }), 순서: 빼고(s.순서, id), 작업단추: 빼고(s.작업단추, id) };
}

export const 최소화 = (s: 창관리, id: 창id): 창관리 => 고침(s, id, { 최소화: true });
export const 복원 = (s: 창관리, id: 창id): 창관리 => 앞으로(고침(s, id, { 최소화: false }), id);

export function 최대화바꾸기(s: 창관리, id: 창id): 창관리 {
  const w = s.창들[id];
  if (!w || !창정의들[id].최소) return s; // 크기 고정 창은 최대화 없음
  return 앞으로(고침(s, id, { 최대화: !w.최대화 }), id);
}

// 작업 표시줄 단추: 최소화된 창은 다시 열고, 맨 앞 창은 최소화, 그 밖은 앞으로.
export function 작업단추누름(s: 창관리, id: 창id): 창관리 {
  const w = s.창들[id];
  if (!w?.열림) return s;
  if (w.최소화) return 복원(s, id);
  if (맨앞(s) === id) return 최소화(s, id);
  return 앞으로(s, id);
}

// 끌기 — 창 왼쪽 위가 갈 자리. 범위: 가로 −200 ~ W − 100, 세로 0 ~ H − 60.
export function 창옮기기(s: 창관리, id: 창id, x: number, y: number, { W, H }: 화면): 창관리 {
  const w = s.창들[id];
  if (!w || w.최대화) return s;
  return 고침(s, id, {
    x: Math.round(Math.max(-200, Math.min(W - 100, x))),
    y: Math.round(Math.max(0, Math.min(H - 60, y))),
  });
}

// 크기 조절 — 시작 자리에서 dx · dy만큼. 최소 크기 아래로 안 줄고, 늘릴 때는 작업 표시줄 위 화면 안.
export function 창크기바꾸기(s: 창관리, id: 창id, 방향: 크기방향, 시작: 자리, dx: number, dy: number, { W, H }: 화면): 창관리 {
  const w = s.창들[id], 최소 = 창정의들[id].최소;
  if (!w || w.최대화 || !최소) return s;
  let L = 시작.x, T = 시작.y, R = 시작.x + 시작.w, B = 시작.y + 시작.h;
  if (방향.includes('e')) R = Math.min(W, Math.max(시작.x + 최소.w, 시작.x + 시작.w + dx));
  if (방향.includes('s')) B = Math.min(H - 작업표시줄높이, Math.max(시작.y + 최소.h, 시작.y + 시작.h + dy));
  if (방향.includes('w')) L = Math.max(0, Math.min(R - 최소.w, 시작.x + dx));
  if (방향.includes('n')) T = Math.max(0, Math.min(B - 최소.h, 시작.y + dy));
  L = Math.round(L); T = Math.round(T); R = Math.round(R); B = Math.round(B);
  return 고침(s, id, { x: L, y: T, w: R - L, h: B - T });
}

// 화면이 바뀔 때(배율 · 모니터 · 창 크기) — 원판에 없는 동작. 화면보다 큰 창은 화면 크기로(폭은 최소 크기 이상,
// 높이는 작업 표시줄 위 화면이 최소 높이보다 낮으면 그 화면 높이까지 — 노트북 150%),
// 끌기 범위 밖으로 나간 창은 범위 안으로, 들어갈 수 있는 창은 화면 안에 다 들어오게.
export function 창자리맞추기(s: 창관리, 화면: 화면): 창관리 {
  const { W, H } = 화면;
  let 결과 = s;
  for (const id of Object.keys(s.창들) as 창id[]) {
    const w = s.창들[id]!, 최소 = 창정의들[id].최소 ?? { w: w.w, h: w.h }, 고정 = 창정의들[id].고정크기?.(화면);
    const 폭 = 고정 ? 고정.w : Math.max(최소.w, Math.min(w.w, W)), 높이 = 고정 ? 고정.h : Math.min(H - 작업표시줄높이, Math.max(최소.h, w.h));
    결과 = 고침(결과, id, {
      w: 폭, h: 높이,
      // 줄인 크기가 화면에 들어가면 창 전체가 보이게 당긴다(닫기 단추 · 상태 줄이 화면 밖에 남지 않게)
      x: Math.max(-200, Math.min(W - 100, w.x, W - 폭)),
      y: Math.max(0, Math.min(H - 60, w.y, H - 작업표시줄높이 - 높이)),
    });
  }
  return 결과;
}
