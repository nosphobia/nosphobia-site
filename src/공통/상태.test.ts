import { describe, expect, it, vi } from 'vitest';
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

describe('업무 메뉴 · 서랍(바탕화면 설계 10-2 서랍 동작)', () => {
  async function 바탕() {
    const s = 상태만들기(가짜서버(메모리()));
    await s.getState().시작(); await s.getState().로그인('홍', 'x');
    return s;
  }
  it('닫힌 탭을 누르면 그 탭으로 열린다', async () => {
    const s = await 바탕();
    s.getState().서랍탭('연락', false);
    expect(s.getState()).toMatchObject({ 서랍: '열림', 탭: '연락' });
  });
  it('열린 서랍에서 다른 탭은 내용만 바뀐다', async () => {
    const s = await 바탕();
    s.getState().서랍탭('알림', false); s.getState().서랍탭('연락', false);
    expect(s.getState()).toMatchObject({ 서랍: '열림', 탭: '연락' });
  });
  it('열린 서랍에서 같은 탭은 닫힌다 — 0.21초 들어감 뒤 닫힘', async () => {
    vi.useFakeTimers();
    try {
      const s = await 바탕();
      s.getState().서랍탭('알림', false); s.getState().서랍탭('알림', false);
      expect(s.getState().서랍).toBe('닫는중');
      vi.advanceTimersByTime(210);
      expect(s.getState().서랍).toBe('닫힘');
    } finally { vi.useRealTimers(); }
  });
  it('움직임 줄이기면 바로 닫힌다', async () => {
    const s = await 바탕();
    s.getState().서랍탭('알림', true); s.getState().서랍닫기(true);
    expect(s.getState().서랍).toBe('닫힘');
  });
  it('서랍 탭을 누르면 업무 메뉴가 닫힌다', async () => {
    const s = await 바탕();
    s.getState().메뉴바꾸기(); s.getState().하위바꾸기();
    expect(s.getState()).toMatchObject({ 메뉴: true, 하위: true });
    s.getState().서랍탭('알림', false);
    expect(s.getState()).toMatchObject({ 메뉴: false, 하위: false });
  });
  it('메뉴를 닫으면 하위 판도 닫힌다', async () => {
    const s = await 바탕();
    s.getState().메뉴바꾸기(); s.getState().하위바꾸기(); s.getState().메뉴바꾸기();
    expect(s.getState()).toMatchObject({ 메뉴: false, 하위: false });
  });
});

describe('인트라넷 위치 · 펼친 메뉴', () => {
  it('처음은 홈, 펼친 메뉴 없음', () => {
    const s = 상태만들기(가짜서버(메모리())).getState();
    expect(s.인트라넷위치).toBe('홈');
    expect(s.펼친메뉴).toBeNull();
  });
  it('이동하면 위치가 바뀌고 펼친 메뉴가 닫힌다', () => {
    const s = 상태만들기(가짜서버(메모리()));
    s.getState().메뉴펼치기('1');
    s.getState().이동('1-1');
    expect(s.getState().인트라넷위치).toBe('1-1');
    expect(s.getState().펼친메뉴).toBeNull();
  });
  it('같은 메뉴를 다시 펼치면 닫힌다', () => {
    const s = 상태만들기(가짜서버(메모리()));
    s.getState().메뉴펼치기('2');
    expect(s.getState().펼친메뉴).toBe('2');
    s.getState().메뉴펼치기('3');
    expect(s.getState().펼친메뉴).toBe('3');
    s.getState().메뉴펼치기('3');
    expect(s.getState().펼친메뉴).toBeNull();
  });
  it('번호 칸의 펼침만 번호는 그 번호가 든 맨 윗단계 판을 열기만 한다(2-3 → 2, 이미 열린 1은 그대로)', () => {
    const s = 상태만들기(가짜서버(메모리()));
    s.getState().메뉴열기('2-3');
    expect(s.getState().펼친메뉴).toBe('2');
    s.getState().메뉴열기('1');
    s.getState().메뉴열기('1');
    expect(s.getState().펼친메뉴).toBe('1');
  });
  it('인트라넷 창을 닫으면 다음엔 홈부터(실행 직후 = 홈)', () => {
    const s = 상태만들기(가짜서버(메모리()));
    s.getState().화면맞춤({ W: 1920, H: 1080 });
    s.getState().창열기('intranet');
    s.getState().이동('3-1');
    s.getState().창닫기('intranet');
    expect(s.getState().인트라넷위치).toBe('홈');
  });
  it('로그아웃하면 홈으로', async () => {
    const s = 상태만들기(가짜서버(메모리()));
    s.getState().이동('3-1');
    await s.getState().로그아웃();
    expect(s.getState().인트라넷위치).toBe('홈');
  });
});

describe('열람기 열기', () => {
  it('창을 열고 열람 대상을 기억한다. 다시 열면 창은 하나, 앞으로 오고 대상만 바뀐다', () => {
    const s = 상태만들기(가짜서버(메모리()));
    s.getState().화면맞춤({ W: 1920, H: 1080 });
    s.getState().열람기열기({ 릴: 'R-0147', 프레임: '2333' });
    expect(s.getState().창들.viewer?.열림).toBe(true);
    expect(s.getState().열람대상).toMatchObject({ 릴: 'R-0147', 프레임: '2333' });
    s.getState().창열기('intranet');
    s.getState().열람기열기({ 릴: 'R-0147', 프레임: '2336' });
    expect(s.getState().열람대상).toMatchObject({ 릴: 'R-0147', 프레임: '2336' });
    expect(s.getState().순서.at(-1)).toBe('viewer');
    expect(s.getState().작업단추.filter((x) => x === 'viewer')).toHaveLength(1);
  });
  it('최소화된 열람기도 다시 열면 보인다', () => {
    const s = 상태만들기(가짜서버(메모리()));
    s.getState().화면맞춤({ W: 1920, H: 1080 });
    s.getState().열람기열기({ 릴: 'R-0147', 프레임: '2333' });
    s.getState().최소화('viewer');
    s.getState().열람기열기({ 릴: 'R-0147', 프레임: '2333' });
    expect(s.getState().창들.viewer?.최소화).toBe(false);
  });
  it('열람기를 닫으면 열람 대상을 비운다', () => {
    const s = 상태만들기(가짜서버(메모리()));
    s.getState().화면맞춤({ W: 1920, H: 1080 });
    s.getState().열람기열기({ 릴: 'R-0147', 프레임: '2333' });
    s.getState().창닫기('viewer');
    expect(s.getState().열람대상).toBeNull();
  });
});
