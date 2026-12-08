// 화면 상태는 저장소 하나(기술 설계 1절). 조각: 흐름(이 파일) · 창 관리 · 인트라넷.
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import type { 로그인결과, 서버창구, 세션 } from './서버/창구';

export type 흐름조각 = {
  단계: '확인중' | '콘솔' | '바탕화면';
  세션: 세션 | null;
  시작(): Promise<void>;
  로그인(이름: string, 비밀번호: string): Promise<로그인결과>;
  로그아웃(): Promise<void>;
};
export type 관리국상태 = 흐름조각;
export type 관리국저장소 = UseBoundStore<StoreApi<관리국상태>>;

export function 상태만들기(서버: 서버창구): 관리국저장소 {
  return create<관리국상태>()((set) => ({
    단계: '확인중',
    세션: null,
    async 시작() { const 세션 = await 서버.지금세션(); set({ 세션, 단계: 세션 ? '바탕화면' : '콘솔' }); },
    async 로그인(이름, 비밀번호) {
      const r = await 서버.로그인(이름, 비밀번호);
      if (r.성공) set({ 세션: r.세션, 단계: '바탕화면' });
      return r;
    },
    async 로그아웃() { await 서버.로그아웃(); set({ 세션: null, 단계: '콘솔' }); },
  }));
}
