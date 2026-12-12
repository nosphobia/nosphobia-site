import { expect, test } from 'vitest';
import { 견본릴, 릴찾기 } from './견본릴';

test('견본 릴(임시 — RW1): 열람 구간 2307–2366 60프레임, 이 기록 2333–2339, 미색인 2345, 나머지 가림판', () => {
  const r = 견본릴;
  expect(r.프레임).toHaveLength(60);
  expect(r.프레임[0].번호).toBe(2307); expect(r.프레임.at(-1)!.번호).toBe(2366);
  expect(r.프레임.filter((f) => f.종류 === '면').map((f) => f.번호)).toEqual([2333, 2334, 2335, 2336, 2337, 2338, 2339]);
  expect(r.프레임.find((f) => f.번호 === 2345)?.종류).toBe('미색인');
  expect(r.프레임.filter((f) => f.종류 === '가림판')).toHaveLength(52);
  expect(r.기록).toEqual({ 처음: 2333, 끝: 2339 });
  expect(r.프레임.find((f) => f.번호 === 2313)?.색인).toEqual({ 처음: 2313, 끝: 2321 });
});
test('릴찾기: 아는 릴만', () => {
  expect(릴찾기('R-0147')).toBe(견본릴);
  expect(릴찾기('R-9999')).toBeUndefined();
});
