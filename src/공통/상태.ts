// 화면 상태는 저장소 하나(기술 설계 1절). 조각: 흐름 · 창 관리 · 인트라넷.
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import type { 로그인결과, 서버창구, 세션 } from './서버/창구';
import type { 화면 } from '../os/화면맞춤/배율';
import type { 자리, 창id } from '../os/창관리/창정의';
import * as 창 from '../os/창관리/창동작';

export type 흐름조각 = {
  단계: '확인중' | '콘솔' | '바탕화면';
  세션: 세션 | null;
  시작(): Promise<void>;
  로그인(이름: string, 비밀번호: string): Promise<로그인결과>;
  로그아웃(): Promise<void>;
};

export type 창관리조각 = 창.창관리 & {
  화면: 화면 | null; // 논리 px — 화면 맞춤 층이 알려 줌
  화면맞춤(화면: 화면): void;
  첫접속확인(): Promise<void>;
  창열기(id: 창id): void;
  창닫기(id: 창id): void;
  앞으로(id: 창id): void;
  최소화(id: 창id): void;
  최대화바꾸기(id: 창id): void;
  작업단추누름(id: 창id): void;
  창옮기기(id: 창id, x: number, y: number): void;
  창크기바꾸기(id: 창id, 방향: 창.크기방향, 시작: 자리, dx: number, dy: number): void;
};

// 업무 메뉴 · 업무 서랍(원판 menu · sub · drawer · tab). 움직임줄임 = prefers-reduced-motion.
export type 메뉴서랍조각 = {
  메뉴: boolean; 하위: boolean;
  서랍: '닫힘' | '열림' | '닫는중'; 탭: '알림' | '연락';
  메뉴바꾸기(): void; 하위바꾸기(): void; 메뉴닫기(): void;
  서랍탭(탭: '알림' | '연락', 움직임줄임: boolean): void;
  서랍닫기(움직임줄임: boolean): void;
};

// 인트라넷 창 안 — 지금 위치(메뉴 번호 또는 '홈')와 펼친 머리 메뉴. 어떤 화면을 보일지는 이동.ts의 화면찾기가 정한다.
export type 인트라넷조각 = {
  인트라넷위치: string; 펼친메뉴: string | null;
  이동(번호: string): void; 메뉴펼치기(번호: string | null): void;
  메뉴열기(번호: string): void; // 번호 칸 — 그 번호가 든 맨 윗단계 판을 열기만(토글 아님)
};

// 열람기 — 지금 무엇을 여는지. 부를 때마다 새 값이라 같은 프레임을 다시 눌러도 열람기가 그 프레임으로 간다.
export type 열람대상 = { 릴: string; 프레임: string };
export type 열람기조각 = {
  열람대상: 열람대상 | null;
  열람기열기(대상: 열람대상): void;
};

export type 관리국상태 = 흐름조각 & 창관리조각 & 메뉴서랍조각 & 인트라넷조각 & 열람기조각;
export type 관리국저장소 = UseBoundStore<StoreApi<관리국상태>>;

const 빈창관리: 창.창관리 = { 창들: {}, 순서: [], 작업단추: [] };
const 처음메뉴서랍 = { 메뉴: false, 하위: false, 서랍: '닫힘' as const, 탭: '알림' as const };
const 처음인트라넷 = { 인트라넷위치: '홈', 펼친메뉴: null };
const 수칙열쇠 = '수칙열림';

export function 상태만들기(서버: 서버창구): 관리국저장소 {
  return create<관리국상태>()((set, get) => {
    // 창 동작은 지금 화면이 있어야 한다(바탕화면에서만 부름).
    const 화면 = () => get().화면 ?? { W: 1920, H: 1080 };
    // 창 관리 부분만 꺼내 넘기고 돌려받는다(다른 조각의 값이 섞여 덮어쓰지 않게).
    const 창부분 = (s: 창.창관리): 창.창관리 => ({ 창들: s.창들, 순서: s.순서, 작업단추: s.작업단추 });
    const 바꿈 = (f: (s: 창.창관리) => 창.창관리) => set((s) => 창부분(f(창부분(s))));
    let 닫기타이머: ReturnType<typeof setTimeout> | undefined;
    return {
      단계: '확인중',
      세션: null,
      async 시작() { const 세션 = await 서버.지금세션(); set({ 세션, 단계: 세션 ? '바탕화면' : '콘솔' }); },
      async 로그인(이름, 비밀번호) {
        const r = await 서버.로그인(이름, 비밀번호);
        if (r.성공) set({ 세션: r.세션, 단계: '바탕화면' });
        return r;
      },
      async 로그아웃() { await 서버.로그아웃(); set({ 세션: null, 단계: '콘솔', ...빈창관리, ...처음메뉴서랍, ...처음인트라넷 }); },

      ...처음인트라넷,
      이동: (번호) => set({ 인트라넷위치: 번호, 펼친메뉴: null }),
      메뉴펼치기: (번호) => set((s) => ({ 펼친메뉴: 번호 === null || s.펼친메뉴 === 번호 ? null : 번호 })),
      메뉴열기: (번호) => set({ 펼친메뉴: 번호.split('-')[0] }),

      ...처음메뉴서랍,
      메뉴바꾸기: () => set((s) => ({ 메뉴: !s.메뉴, 하위: false })),
      하위바꾸기: () => set((s) => ({ 하위: !s.하위 })),
      메뉴닫기: () => set({ 메뉴: false, 하위: false }),
      서랍탭(탭, 움직임줄임) {
        const s = get();
        if (s.서랍 === '열림' && s.탭 === 탭) { s.서랍닫기(움직임줄임); return; }
        clearTimeout(닫기타이머);
        set({ 서랍: '열림', 탭, 메뉴: false, 하위: false });
      },
      서랍닫기(움직임줄임) {
        if (움직임줄임) { set({ 서랍: '닫힘' }); return; }
        set({ 서랍: '닫는중' });
        clearTimeout(닫기타이머);
        닫기타이머 = setTimeout(() => set({ 서랍: '닫힘' }), 210); // 들어감 0.2초 steps(4) 뒤
      },

      ...빈창관리,
      화면: null,
      화면맞춤(새화면) {
        const 지금 = get().화면;
        if (지금 && 지금.W === 새화면.W && 지금.H === 새화면.H) return;
        set((s) => ({ ...창부분(창.창자리맞추기(창부분(s), 새화면)), 화면: 새화면 }));
      },
      async 첫접속확인() {
        // 처음 접속하면 단말 이용 수칙.txt가 저절로 열린다 — 계정당 한 번(바탕화면 설계 7절).
        const 기록 = await 서버.진행기록읽기();
        if (기록[수칙열쇠]) return;
        바꿈((s) => 창.창열기(s, 'textfile', 화면()));
        await 서버.진행기록쓰기({ [수칙열쇠]: true });
      },
      창열기: (id) => 바꿈((s) => 창.창열기(s, id, 화면())),
      창닫기(id) { 바꿈((s) => 창.창닫기(s, id)); if (id === 'intranet') set(처음인트라넷); if (id === 'viewer') set({ 열람대상: null }); }, // 다시 열면 홈부터
      열람대상: null,
      열람기열기(대상) { set({ 열람대상: { ...대상 } }); 바꿈((s) => 창.창열기(s, 'viewer', 화면())); },
      앞으로: (id) => 바꿈((s) => 창.앞으로(s, id)),
      최소화: (id) => 바꿈((s) => 창.최소화(s, id)),
      최대화바꾸기: (id) => 바꿈((s) => 창.최대화바꾸기(s, id)),
      작업단추누름: (id) => 바꿈((s) => 창.작업단추누름(s, id)),
      창옮기기: (id, x, y) => 바꿈((s) => 창.창옮기기(s, id, x, y, 화면())),
      창크기바꾸기: (id, 방향, 시작, dx, dy) => 바꿈((s) => 창.창크기바꾸기(s, id, 방향, 시작, dx, dy, 화면())),
    };
  });
}
