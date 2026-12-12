import { describe, expect, it } from 'vitest';
import { 가짜서버, type 작은저장소 } from './가짜';

function 메모리(): 작은저장소 {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}
const 시계 = () => new Date('2026-12-08T10:15:00Z');

describe('가짜 서버', () => {
  it('이름이나 비밀번호가 비면 거절', async () => {
    const s = 가짜서버(메모리(), 시계);
    expect(await s.로그인('  ', 'a')).toEqual({ 성공: false, 사유: '빈칸' });
    expect(await s.로그인('홍', '')).toEqual({ 성공: false, 사유: '빈칸' });
  });
  it('로그인하면 세션이 남고, 같은 저장소로 다시 만들어도 이어진다(새로 고침)', async () => {
    const 저장소 = 메모리();
    const r = await 가짜서버(저장소, 시계).로그인('홍길동', 'x');
    expect(r).toEqual({ 성공: true, 세션: { 이름: '홍길동', 접속시각: '2026-12-08T10:15:00.000Z' } });
    expect(await 가짜서버(저장소, 시계).지금세션()).toEqual({ 이름: '홍길동', 접속시각: '2026-12-08T10:15:00.000Z' });
  });
  it('로그아웃하면 세션이 없다', async () => {
    const s = 가짜서버(메모리(), 시계);
    await s.로그인('홍길동', 'x');
    await s.로그아웃();
    expect(await s.지금세션()).toBeNull();
  });
  it('진행 기록은 합쳐 쓴다', async () => {
    const s = 가짜서버(메모리(), 시계);
    await s.진행기록쓰기({ 수칙읽음: true });
    await s.진행기록쓰기({ 열람수: 3 });
    expect(await s.진행기록읽기()).toEqual({ 수칙읽음: true, 열람수: 3 });
  });
  it('프레임 열람: 처음 본 때만 남고, 릴마다 따로 읽는다(기술 설계 6-4)', async () => {
    const 저장소 = 메모리();
    let 지금 = new Date('2026-12-08T10:15:00Z');
    const s = 가짜서버(저장소, () => 지금);
    expect(await s.본프레임('R-0147')).toEqual([]);
    await s.프레임봄('R-0147', 2333);
    지금 = new Date('2026-12-09T08:00:00Z');
    await s.프레임봄('R-0147', 2333);
    await s.프레임봄('R-0147', 2334);
    await s.프레임봄('R-0212', 417);
    expect(await 가짜서버(저장소, 시계).본프레임('R-0147')).toEqual([2333, 2334]);
    expect(await s.본프레임('R-0212')).toEqual([417]);
    expect(JSON.parse(저장소.getItem('관리국:프레임열람')!)['R-0147']['2333']).toBe('2026-12-08T10:15:00.000Z');
  });
  it('가짜에는 숨은 조각이 없고 연출도 일어나지 않는다', async () => {
    const s = 가짜서버(메모리(), 시계);
    expect(await s.숨은조각('보호-1')).toBeNull();
    expect(await s.연출계기('열람', '0417')).toEqual({ 일어난연출: [] });
  });
  it('저장소 값이 깨져 있으면 없는 것으로 본다', async () => {
    const 저장소 = 메모리();
    저장소.setItem('관리국:세션', '{깨짐');
    expect(await 가짜서버(저장소, 시계).지금세션()).toBeNull();
  });
});
