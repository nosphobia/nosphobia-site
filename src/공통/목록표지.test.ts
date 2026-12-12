import { expect, test } from 'vitest';
import { 목록표지 } from './목록표지';

test('깊이마다 표지 꼴이 다르다 — 1) 가) (1) (가)', () => {
  expect(목록표지(0, 1)).toBe('1)');
  expect(목록표지(0, 12)).toBe('12)');
  expect(목록표지(1, 1)).toBe('가)');
  expect(목록표지(1, 3)).toBe('다)');
  expect(목록표지(2, 2)).toBe('(2)');
  expect(목록표지(3, 14)).toBe('(하)');
});

test('가나다 열넷을 넘거나 깊이 4 이상이면 숫자 꼴로 버틴다', () => {
  expect(목록표지(1, 15)).toBe('15)');
  expect(목록표지(4, 2)).toBe('2)');
});
