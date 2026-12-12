import { expect, test, vi } from 'vitest';
import { 열람기제어 } from './열람기제어';
import { 견본릴 } from './견본릴';

test('동작 줄이기를 연 뒤에 켜도 바로 반영된다(RW1은 props.reduce를 매번 읽음)', () => {
  const 제어 = new 열람기제어(견본릴, { 줄이기: false });
  expect(제어.reduce).toBe(false);
  let 알림 = 0; 제어.구독(() => { 알림++; });
  제어.줄이기바꾸기(true);
  expect(제어.reduce).toBe(true);
  expect(제어.renderVals().bayCls).toContain('now');
  expect(알림).toBeGreaterThan(0);
});

test('떼었다 다시 붙여도(StrictMode) 바늘이 목표로 움직인다', () => {
  const 대기: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => 대기.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const 판독화면 = { clientWidth: 764, clientHeight: 596, addEventListener() {}, removeEventListener() {} };
  const 뿌리 = { querySelector: (q: string) => (q === '.rw-vp' ? 판독화면 : null), querySelectorAll: () => [] } as unknown as HTMLElement;
  try {
    const 제어 = new 열람기제어(견본릴, { 줄이기: false });
    제어.attach(뿌리); 제어.detach();
    대기.length = 0;
    제어.attach(뿌리);
    for (let n = 0; n < 600 && 대기.length; n++) 대기.shift()!(0);
    expect(제어.nd.p).toBeCloseTo(5.71, 1); // 보통 종이, 처음 밝기 5.7 → 4 + 3 × 0.57
  } finally { vi.unstubAllGlobals(); }
});

test('창이 숨은(최소화) 동안 바늘 반복을 멈추고, 돌아오면 다시 움직인다', () => {
  const 대기: FrameRequestCallback[] = [];
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => 대기.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const 판독화면 = { clientWidth: 764, clientHeight: 596, addEventListener() {}, removeEventListener() {} };
  const 뿌리 = { querySelector: (q: string) => (q === '.rw-vp' ? 판독화면 : null), querySelectorAll: () => [] } as unknown as HTMLElement;
  try {
    const 제어 = new 열람기제어(견본릴, { 줄이기: false });
    제어.attach(뿌리);
    제어.멈춤(true);
    대기.length = 0;
    제어.setNeedle(1.5, true); // 비치는 테이프: 꿈틀 — 멈추지 않으면 끝없이 돈다
    expect(대기).toHaveLength(0);
    제어.멈춤(false);
    expect(대기.length).toBeGreaterThan(0);
  } finally { vi.unstubAllGlobals(); }
});
