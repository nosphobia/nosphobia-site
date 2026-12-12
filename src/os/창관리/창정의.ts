// 단말 프로그램 창 정의 — 원판 Tabs-base defs()를 옮김. 글 · 번호는 모두 임시 원고.
import type { 화면 } from '../화면맞춤/배율';

export type 창id = 'intranet' | 'terminal' | 'folder' | 'trash' | 'notepad' | 'textfile' | 'deny' | 'viewer';
export type 자리 = { x: number; y: number; w: number; h: number };
export type 창정의 = {
  제목: string; 짧은이름: string;
  종류: '프로그램' | '글' | '경고'; // 원판 place · text · dialog
  아이콘: Exclude<창id, 'deny' | 'viewer'> | 'warn';
  최소?: { w: number; h: number }; // 없으면 크기 고정(경고 창)
  고정크기?: (화면: 화면) => { w: number; h: number }; // 화면에 따라 정해지는 고정 크기(열람기)
  기다림ms: number;
  상태글?: string; 접수번호?: string; 알림글?: string;
};

export const 작업표시줄높이 = 40;

// 열람기 — 기계(RW1 .mc) 1072 × 698 + 창 틀(테두리 4 · 제목 막대 22) = 1080 × 728.
// 화면에 들어가지 않으면 기계를 통째로 줄인다(원판에 없는 동작 — 노트북 150%).
export const 열람기기계 = { w: 1072, h: 698 }, 열람기틀 = { 가로: 8, 세로: 30 };
export function 열람기크기({ W, H }: 화면) {
  const 축소 = Math.min(1, (W - 열람기틀.가로) / 열람기기계.w, (H - 작업표시줄높이 - 열람기틀.세로) / 열람기기계.h);
  return { w: 열람기틀.가로 + Math.round(열람기기계.w * 축소), h: 열람기틀.세로 + Math.round(열람기기계.h * 축소) };
}

export const 창정의들: Record<창id, 창정의> = {
  intranet: { 제목: '인트라넷', 짧은이름: '인트라넷', 종류: '프로그램', 아이콘: 'intranet', 최소: { w: 1064, h: 560 }, 기다림ms: 600, 상태글: '인트라넷 · 연결됨', 접수번호: '0417-0032' },
  terminal: { 제목: '내 단말', 짧은이름: '내 단말', 종류: '프로그램', 아이콘: 'terminal', 최소: { w: 360, h: 240 }, 기다림ms: 0, 상태글: '격리 단말 APMB-WS-0417', 접수번호: '0417-0033' },
  folder: { 제목: '문서함', 짧은이름: '문서함', 종류: '프로그램', 아이콘: 'folder', 최소: { w: 360, h: 240 }, 기다림ms: 0, 상태글: '0개 항목', 접수번호: '0417-0034' },
  trash: { 제목: '휴지통', 짧은이름: '휴지통', 종류: '프로그램', 아이콘: 'trash', 최소: { w: 360, h: 240 }, 기다림ms: 0, 상태글: '0개 항목', 접수번호: '0417-0035' },
  notepad: { 제목: '메모장', 짧은이름: '메모장', 종류: '경고', 아이콘: 'notepad', 기다림ms: 0, 알림글: '이 단말의 저장 공간은 아직 할당되지\n않았습니다. 할당 후 메모를 작성하고\n저장할 수 있습니다.' },
  textfile: { 제목: '단말 이용 수칙.txt — 메모장', 짧은이름: '단말 이용 수칙.txt', 종류: '글', 아이콘: 'textfile', 최소: { w: 360, h: 240 }, 기다림ms: 0, 접수번호: '0417-0031' },
  // 아이콘은 임시(Design System에 열람기 픽셀 아이콘 없음). 제목의 릴 번호는 창 틀이 붙인다.
  viewer: { 제목: '원본 필름 열람기', 짧은이름: '열람기', 종류: '프로그램', 아이콘: 'terminal', 고정크기: 열람기크기, 기다림ms: 0 },
  deny: { 제목: '접근 거부', 짧은이름: '접근 거부', 종류: '경고', 아이콘: 'warn', 기다림ms: 0, 알림글: '이 프로그램을 실행할 권한이 없습니다.\n격리 단말에서는 관리국 시스템만\n실행됩니다.' },
};

const 팔배수 = (v: number) => Math.round(v / 8) * 8;

// 처음 창 자리 — 화면 크기에서 계산(바탕화면 설계 10-2 '기본 창 자리').
export function 기본자리(id: 창id, { W, H }: 화면): 자리 {
  const A = H - 작업표시줄높이;
  switch (id) {
    case 'intranet': {
      const w = Math.min(W, Math.max(1064, 팔배수(W * 0.75))), h = Math.min(A, Math.max(560, 팔배수(A * 0.83)));
      return { x: Math.max(132, Math.round((W - w) / 2)), y: Math.max(0, Math.round((A - h) / 2)), w, h };
    }
    case 'textfile': return { x: 300, y: 40, w: 640, h: Math.min(640, A - 80) };
    case 'notepad': case 'deny': return { x: Math.round((W - 420) / 2), y: Math.round((A - 200) / 2), w: 420, h: 200 };
    case 'terminal': return { x: 200, y: 80, w: 540, h: 380 };
    case 'folder': return { x: 240, y: 110, w: 540, h: 380 };
    case 'trash': return { x: 280, y: 140, w: 540, h: 380 };
    case 'viewer': { const { w, h } = 열람기크기({ W, H }); return { x: Math.max(0, Math.round((W - w) / 2)), y: Math.max(0, Math.round((A - h) / 2)), w, h }; }
  }
}
