import { describe, expect, it } from 'vitest';
import { 가짜서버, type 작은저장소 } from './서버/가짜';
import { 상태만들기 } from './상태';

const 메모리 = (): 작은저장소 => { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) }; };

describe('화면 흐름', () => {
  it('세션이 없으면 콘솔부터', async () => {
    const s = 상태만들기(가짜서버(메모리()));
    expect(s.getState().단계).toBe('확인중');
    await s.getState().시작();
    expect(s.getState().단계).toBe('콘솔');
  });
  it('로그인하면 바탕화면, 로그아웃하면 콘솔', async () => {
    const s = 상태만들기(가짜서버(메모리()));
    await s.getState().시작();
    await s.getState().로그인('홍길동', 'x');
    expect(s.getState().단계).toBe('바탕화면');
    expect(s.getState().세션?.이름).toBe('홍길동');
    await s.getState().로그아웃();
    expect(s.getState().단계).toBe('콘솔');
  });
  it('세션이 살아 있으면 바탕화면부터(새로 고침)', async () => {
    const 저장소 = 메모리();
    await 가짜서버(저장소).로그인('홍길동', 'x');
    const s = 상태만들기(가짜서버(저장소));
    await s.getState().시작();
    expect(s.getState().단계).toBe('바탕화면');
  });
  it('빈칸 로그인은 콘솔에 남는다', async () => {
    const s = 상태만들기(가짜서버(메모리()));
    await s.getState().시작();
    expect(await s.getState().로그인('', '')).toEqual({ 성공: false, 사유: '빈칸' });
    expect(s.getState().단계).toBe('콘솔');
  });
});
