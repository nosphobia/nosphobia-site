// 브라우저 안 가짜 서버. 계정 없이 이름 · 비밀번호가 있으면 들여보낸다.
import type { 서버창구, 세션, 진행기록 } from './창구';

export type 작은저장소 = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const 세션열쇠 = '관리국:세션', 기록열쇠 = '관리국:진행기록';

function 읽기<T>(저장소: 작은저장소, 열쇠: string): T | null {
  const 값 = 저장소.getItem(열쇠);
  if (값 === null) return null;
  try { return JSON.parse(값) as T; } catch { return null; }
}

export function 가짜서버(저장소: 작은저장소, 시계: () => Date = () => new Date()): 서버창구 {
  return {
    async 로그인(이름, 비밀번호) {
      if (이름.trim() === '' || 비밀번호 === '') return { 성공: false, 사유: '빈칸' };
      const 세션: 세션 = { 이름: 이름.trim(), 접속시각: 시계().toISOString() };
      저장소.setItem(세션열쇠, JSON.stringify(세션));
      return { 성공: true, 세션 };
    },
    async 로그아웃() { 저장소.removeItem(세션열쇠); },
    async 지금세션() { return 읽기<세션>(저장소, 세션열쇠); },
    async 진행기록읽기() { return 읽기<진행기록>(저장소, 기록열쇠) ?? {}; },
    async 진행기록쓰기(바뀐것) {
      const 지금 = 읽기<진행기록>(저장소, 기록열쇠) ?? {};
      저장소.setItem(기록열쇠, JSON.stringify({ ...지금, ...바뀐것 }));
    },
    async 숨은조각() { return null; },
    async 연출계기() { return { 일어난연출: [] }; },
  };
}
