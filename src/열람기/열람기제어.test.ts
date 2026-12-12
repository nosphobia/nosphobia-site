import { expect, test } from 'vitest';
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
