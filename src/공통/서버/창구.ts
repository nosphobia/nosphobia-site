// 서버와 닿는 모든 것은 이 창구를 거친다(기술 설계 9-1 7번). 9번에서 안쪽만 Supabase로 바꾼다.
import type { ProtectedValue } from '../문서데이터';

export type 세션 = { 이름: string; 접속시각: string };
export type 로그인결과 = { 성공: true; 세션: 세션 } | { 성공: false; 사유: '빈칸' };
export type 진행기록 = Record<string, string | number | boolean>;
export interface 서버창구 {
  로그인(이름: string, 비밀번호: string): Promise<로그인결과>;
  로그아웃(): Promise<void>;
  지금세션(): Promise<세션 | null>;
  진행기록읽기(): Promise<진행기록>;
  진행기록쓰기(바뀐것: 진행기록): Promise<void>;
  /** 진행 기록 '프레임 열람'(기술 설계 6-4): 처음 본 때만 남긴다 */
  프레임봄(릴: string, 번호: number): Promise<void>;
  본프레임(릴: string): Promise<number[]>;
  숨은조각(id: string): Promise<ProtectedValue | null>;
  연출계기(이름: string, 인자?: string): Promise<{ 일어난연출: string[] }>;
}
