import { describe, expect, it } from 'vitest';
import { 기본자리 } from './창정의';
import { 맨앞, 앞으로, 작업단추누름, 창닫기, 창열기, 창옮기기, 창자리맞추기, 창크기바꾸기, 최대화바꾸기, 최대화자리, 최소화, type 창관리 } from './창동작';

const FHD = { W: 1920, H: 1080 }, HD = { W: 1280, H: 720 }, HD안쪽 = { W: 1280, H: 600 };
const 빈 = (): 창관리 => ({ 창들: {}, 순서: [], 작업단추: [] });

describe('기본 자리(바탕화면 설계 10-2)', () => {
  it('인트라넷 FHD 240 · 88 · 1440 × 864', () => expect(기본자리('intranet', FHD)).toEqual({ x: 240, y: 88, w: 1440, h: 864 }));
  it('인트라넷 HD 132 · 56 · 1064 × 568', () => expect(기본자리('intranet', HD)).toEqual({ x: 132, y: 56, w: 1064, h: 568 }));
  it('인트라넷 HD 안쪽 132 · 0 · 1064 × 560', () => expect(기본자리('intranet', HD안쪽)).toEqual({ x: 132, y: 0, w: 1064, h: 560 }));
  it('수칙 메모장 300 · 40 · 640 × min(640, H − 120)', () => { expect(기본자리('textfile', FHD)).toEqual({ x: 300, y: 40, w: 640, h: 640 }); expect(기본자리('textfile', HD안쪽).h).toBe(480); });
  it('경고 창 420 × 200 작업 표시줄 위 가운데', () => expect(기본자리('deny', FHD)).toEqual({ x: 750, y: 420, w: 420, h: 200 }));
});

describe('열기 · 닫기 · 순서', () => {
  it('열면 맨 앞 · 작업 단추에 들어감, 경고 창은 작업 단추 없음', () => {
    let s = 창열기(빈(), 'intranet', FHD);
    s = 창열기(s, 'deny', FHD);
    expect(맨앞(s)).toBe('deny');
    expect(s.작업단추).toEqual(['intranet']);
  });
  it('이미 열린 창을 다시 열면 앞으로만', () => {
    let s = 창열기(창열기(빈(), 'intranet', FHD), 'textfile', FHD);
    s = 창열기(s, 'intranet', FHD);
    expect(맨앞(s)).toBe('intranet');
    expect(s.작업단추).toEqual(['intranet', 'textfile']);
  });
  it('닫으면 순서 · 작업 단추에서 빠짐', () => {
    const s = 창닫기(창열기(빈(), 'intranet', FHD), 'intranet');
    expect(맨앞(s)).toBeUndefined(); expect(s.작업단추).toEqual([]);
  });
  it('작업 단추: 최소화된 창은 복원, 맨 앞은 최소화, 그 밖은 앞으로', () => {
    let s = 창열기(창열기(빈(), 'intranet', FHD), 'textfile', FHD);
    s = 작업단추누름(s, 'textfile'); expect(s.창들.textfile?.최소화).toBe(true); expect(맨앞(s)).toBe('intranet');
    s = 작업단추누름(s, 'textfile'); expect(s.창들.textfile?.최소화).toBe(false); expect(맨앞(s)).toBe('textfile');
    s = 작업단추누름(s, 'intranet'); expect(맨앞(s)).toBe('intranet');
  });
  it('앞으로', () => { const s = 앞으로(창열기(창열기(빈(), 'intranet', FHD), 'textfile', FHD), 'intranet'); expect(맨앞(s)).toBe('intranet'); });
  it('최소화한 창은 맨 앞 계산에서 빠짐', () => { const s = 최소화(창열기(빈(), 'intranet', FHD), 'intranet'); expect(맨앞(s)).toBeUndefined(); });
});

describe('최대화', () => {
  it('최대화 자리 = 0 · 0 · W × (H − 40)', () => expect(최대화자리(FHD)).toEqual({ x: 0, y: 0, w: 1920, h: 1040 }));
  it('경고 창은 최대화 안 됨', () => { const s = 최대화바꾸기(창열기(빈(), 'deny', FHD), 'deny'); expect(s.창들.deny?.최대화).toBe(false); });
  it('최대화한 창은 끌어도 그대로', () => {
    let s = 최대화바꾸기(창열기(빈(), 'intranet', FHD), 'intranet');
    s = 창옮기기(s, 'intranet', 10, 10, FHD);
    expect(s.창들.intranet).toMatchObject({ x: 240, y: 88, 최대화: true });
  });
});

describe('끌기 범위(가로 −200 ~ W − 100, 세로 0 ~ H − 60)', () => {
  it.each([[-500, -50, -200, 0], [5000, 5000, 1820, 1020], [100, 100, 100, 100]])('(%s, %s) → (%s, %s)', (x, y, ex, ey) => {
    const s = 창옮기기(창열기(빈(), 'textfile', FHD), 'textfile', x, y, FHD);
    expect(s.창들.textfile).toMatchObject({ x: ex, y: ey });
  });
});

describe('크기 조절', () => {
  const 시작 = { x: 240, y: 88, w: 1440, h: 864 };
  it('최소 크기 아래로 안 줆(동쪽)', () => {
    const s = 창크기바꾸기(창열기(빈(), 'intranet', FHD), 'intranet', 'e', 시작, -2000, 0, FHD);
    expect(s.창들.intranet?.w).toBe(1064);
  });
  it('서쪽으로 줄이면 오른쪽 끝은 그대로', () => {
    const s = 창크기바꾸기(창열기(빈(), 'intranet', FHD), 'intranet', 'w', 시작, 2000, 0, FHD);
    expect(s.창들.intranet).toMatchObject({ w: 1064, x: 240 + 1440 - 1064 });
  });
  it('늘릴 때는 작업 표시줄 위 화면 안', () => {
    const s = 창크기바꾸기(창열기(빈(), 'intranet', FHD), 'intranet', 'se', 시작, 5000, 5000, FHD);
    expect(s.창들.intranet).toMatchObject({ w: 1920 - 240, h: 1040 - 88 });
  });
  it('경고 창은 크기 고정', () => {
    const s = 창크기바꾸기(창열기(빈(), 'deny', FHD), 'deny', 'se', { x: 750, y: 420, w: 420, h: 200 }, 100, 100, FHD);
    expect(s.창들.deny).toMatchObject({ w: 420, h: 200 });
  });
});

describe('화면이 바뀔 때(배율 · 모니터)', () => {
  it('화면 밖으로 나간 창을 끌기 범위 안으로, 화면보다 큰 창은 화면 크기로(최소 크기 이상)', () => {
    let s = 창열기(빈(), 'intranet', FHD);
    s = 창자리맞추기(s, HD안쪽);
    expect(s.창들.intranet).toMatchObject({ w: 1280, h: 560 });
    expect(s.창들.intranet!.x).toBeLessThanOrEqual(1280 - 100);
    expect(s.창들.intranet!.y).toBeLessThanOrEqual(600 - 60);
  });
  it('화면이 줄면 들어갈 수 있는 창은 화면 안에 다 들어온다(닫기 단추 · 상태 줄이 보임)', () => {
    let s = 창열기(빈(), 'intranet', FHD); // 240 · 88 · 1440 × 864
    const 작은 = { W: 1300, H: 640 };
    s = 창자리맞추기(s, 작은);
    const w = s.창들.intranet!;
    expect(w.x).toBeGreaterThanOrEqual(0);
    expect(w.x + w.w).toBeLessThanOrEqual(작은.W);
    expect(w.y + w.h).toBeLessThanOrEqual(작은.H - 40);
  });
  it('노트북(FHD 150%) 브라우저 안쪽 1280 × 540: 인트라넷 창은 최소 높이보다 작아도 작업 표시줄 위에 다 들어온다', () => {
    const 노트북 = { W: 1280, H: 540 };
    expect(기본자리('intranet', 노트북)).toEqual({ x: 132, y: 0, w: 1064, h: 500 });
    const s = 창자리맞추기(창열기(빈(), 'intranet', FHD), 노트북);
    expect(s.창들.intranet).toMatchObject({ y: 0, h: 500 });
  });
});

describe('열람기 창 — 크기 고정 1080 × 728(기계 1072 × 698 + 창 틀), 낮은 화면이면 통째로 줄임', () => {
  it('FHD 가운데', () => expect(기본자리('viewer', FHD)).toEqual({ x: 420, y: 156, w: 1080, h: 728 }));
  it('노트북 1280 × 540: 작업 표시줄 위 높이 500에 맞춰 줄임', () => {
    const r = 기본자리('viewer', { W: 1280, H: 540 });
    expect(r).toEqual({ x: Math.round((1280 - r.w) / 2), y: 0, w: 8 + Math.round((1072 * 470) / 698), h: 500 });
  });
  it('화면이 바뀌면 크기를 다시 계산', () => {
    let s = 창열기(빈(), 'viewer', { W: 1280, H: 540 });
    s = 창자리맞추기(s, FHD);
    expect(s.창들.viewer).toMatchObject({ w: 1080, h: 728 });
  });
  it('크기 조절 · 최대화 없음', () => {
    const s = 창열기(빈(), 'viewer', FHD);
    expect(최대화바꾸기(s, 'viewer').창들.viewer?.최대화).toBe(false);
    expect(창크기바꾸기(s, 'viewer', 'se', s.창들.viewer!, 100, 100, FHD).창들.viewer).toMatchObject({ w: 1080, h: 728 });
  });
});
