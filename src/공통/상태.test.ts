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

describe('창 관리 조각', () => {
  const FHD = { W: 1920, H: 1080 };
  async function 바탕까지(저장소 = 메모리()) {
    const s = 상태만들기(가짜서버(저장소));
    await s.getState().시작();
    await s.getState().로그인('홍길동', 'x');
    s.getState().화면맞춤(FHD);
    return s;
  }
  it('첫 접속에는 수칙 메모장이 저절로 열린다', async () => {
    const s = await 바탕까지();
    await s.getState().첫접속확인();
    expect(s.getState().창들.textfile?.열림).toBe(true);
  });
  it('다시 접속하면 열지 않는다(계정당 처음 한 번)', async () => {
    const 저장소 = 메모리();
    await (await 바탕까지(저장소)).getState().첫접속확인();
    const s2 = await 바탕까지(저장소);
    await s2.getState().첫접속확인();
    expect(s2.getState().창들.textfile).toBeUndefined();
  });
  it('창 동작은 지금 화면을 쓴다', async () => {
    const s = await 바탕까지();
    s.getState().창열기('intranet');
    expect(s.getState().창들.intranet).toMatchObject({ x: 240, y: 88, w: 1440, h: 864 });
    s.getState().창옮기기('intranet', 5000, 5000);
    expect(s.getState().창들.intranet).toMatchObject({ x: 1820, y: 1020 });
  });
  it('화면이 줄면 창을 화면 안으로', async () => {
    const s = await 바탕까지();
    s.getState().창열기('intranet');
    s.getState().화면맞춤({ W: 1280, H: 600 });
    expect(s.getState().창들.intranet).toMatchObject({ w: 1280, h: 560 });
  });
  it('화면맞춤한 화면이 남고 창 동작이 그 화면을 쓴다', async () => {
    const s = await 바탕까지();
    s.getState().화면맞춤({ W: 1280, H: 600 });
    expect(s.getState().화면).toEqual({ W: 1280, H: 600 });
    s.getState().창열기('intranet');
    expect(s.getState().창들.intranet).toMatchObject({ x: 132, y: 0, w: 1064, h: 560 });
  });
  it('로그아웃하면 창이 모두 닫힌다', async () => {
    const s = await 바탕까지();
    s.getState().창열기('intranet');
    await s.getState().로그아웃();
    expect(s.getState().순서).toEqual([]);
    expect(s.getState().창들).toEqual({});
  });
});
