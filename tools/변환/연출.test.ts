// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { readFile } from 'node:fs/promises';
import { describe, expect, test } from 'vitest';
import { parseEvent, parseTriggerValue } from './연출.ts';
import { actionNames, triggerNames } from './연출이름.ts';

const src = { file: '연출/임시.md', line: 5 };

test('예시의 결합 순서 · 표식 · 변조 전후 문장을 보존한다', async () => {
  const result = parseEvent({ path: '_예시/연출/본국개요-변조.md',
    text: await readFile('content/_예시/연출/본국개요-변조.md', 'utf8') });
  expect(result.diagnostics).toEqual([]);
  expect(result.value?.once).toBe(true);
  expect(result.value?.triggers.map((t) => t.join)).toEqual(['계기', '그리고', '그다음']);
  expect(result.value?.triggers[1]).toMatchObject({ name: '표식 봄', documentId: '1-2', mark: '부서수' });
  expect(result.value?.actions[0]).toMatchObject({ name: '전산본 바꾸기',
    documentId: '1-2', replacement: { from: '네 개', to: '세 개' } });
  expect(result.value?.actions[1]).toMatchObject({ name: '표시등 깜빡임', args: '기록' });
  expect(result.value?.actions[1]).not.toHaveProperty('documentId');
});

test('이름 목록은 기술 설계 6-2를 따른다(프레임 → 표식)', () => {
  expect(triggerNames).toHaveLength(10);
  expect(triggerNames).toContain('표식 봄');
  expect(triggerNames).toContain('필름 보기에서 표식 엶');
  expect(actionNames).toContain('표시등 깜빡임');
});

test('계기의 문서 이름 · 표식', () => {
  expect(parseTriggerValue('1-2 끝까지 읽음', src).value).toMatchObject({ name: '끝까지 읽음', documentId: '1-2' });
  expect(parseTriggerValue('1-2 #부서수 봄', src).value).toMatchObject({ name: '표식 봄', documentId: '1-2', mark: '부서수' });
  expect(parseTriggerValue('1-2 #부서수 필름 보기에서 엶', src).value).toMatchObject({ name: '필름 보기에서 표식 엶', mark: '부서수' });
  expect(parseTriggerValue('0341 개요 문서 엶', src).value).toMatchObject({ documentId: '0341 개요' });
  expect(parseTriggerValue('0341 탐사 지침 열람기 엶', src).value).toMatchObject({ documentId: '0341 탐사 지침', name: '열람기 엶' });
  expect(parseTriggerValue('기록 1284-02 다시 엶', src).value).toMatchObject({ documentId: '기록 1284-02' });
  expect(parseTriggerValue('4-2 216 문서 엶', src).value).toMatchObject({ documentId: '4-2 216' });
  expect(parseTriggerValue('2-1-1   끝까지   읽음', src).value).toMatchObject({ name: '끝까지 읽음', documentId: '2-1-1' });
});

test('옛 DOC · 프레임 N은 OLD_SYMBOL', () => {
  expect(parseTriggerValue('DOC-1-1 끝까지 읽음', src).diagnostics.map((d) => d.code)).toEqual(['OLD_SYMBOL']);
  expect(parseTriggerValue('프레임 2335 봄', src).diagnostics.map((d) => d.code)).toEqual(['OLD_SYMBOL']);
  expect(parseTriggerValue('필름 보기에서 프레임 2335 엶', src).diagnostics.map((d) => d.code)).toEqual(['OLD_SYMBOL']);
});

test.each([
  ['끝까지 읽음', 'INVALID_TRIGGER_ARGUMENTS', '계기 인자가 맞지 않습니다: 끝까지 읽음'],
  ['1-2 봄', 'UNKNOWN_TRIGGER', '모르는 계기입니다: 봄'],
  ['#부서수 봄', 'INVALID_TRIGGER_ARGUMENTS', '계기 인자가 맞지 않습니다: 표식 봄'],
  ['1-2 #부서수 끝까지 읽음', 'UNKNOWN_TRIGGER', '모르는 계기입니다: 끝까지 표식 읽음'],
  ['1-2 끝까지 읽음 어쩌면', 'UNKNOWN_TRIGGER', '모르는 계기입니다: 끝까지 읽음 어쩌면'],
  ['1-2 몰래 읽음', 'UNKNOWN_TRIGGER', '모르는 계기입니다: 몰래 읽음'],
  ['다른 연출이 끝남', 'UNSUPPORTED_TRIGGER_FORM', '아직 지원하지 않는 계기 형식입니다: 다른 연출이 끝남'],
])('지원하지 않거나 인자가 틀린 계기를 원본 줄에서 알린다: %s', (value, code, message) => {
  expect(parseTriggerValue(value, src).diagnostics).toEqual([{ severity: '오류', code, source: src, message }]);
});

describe('연출 원고의 잘못된 입력은 원본 줄을 가리킨다', () => {
  const file = (body: string[], front = ['연출: 임시', '한번만: 예']) =>
    ({ path: '연출/임시.md', text: ['---', ...front, '---', ...body].join('\n') });
  const codes = (body: string[], front?: string[]) =>
    parseEvent(file(body, front)).diagnostics.map((d) => [d.code, d.source.line]);

  test('계기 없이 시작한 그다음', () => {
    expect(codes(['그다음: 1-2 다시 엶', '연출:', '- 소리: 기록'])).toContainEqual(['EVENT_JOIN_WITHOUT_TRIGGER', 5]);
  });
  test('모르는 연출 부품', () => {
    expect(codes(['계기: 1-2 문서 엶', '연출:', '- 없는부품: x'])).toEqual([['UNKNOWN_ACTION', 7]]);
  });
  test('잘못된 따옴표·화살표 · 옛 DOC', () => {
    const base = ['계기: 1-2 문서 엶', '연출:'];
    expect(codes([...base, '- 전산본 바꾸기: 1-2 | 네 개 → 세 개'])).toEqual([['INVALID_REPLACEMENT', 7]]);
    expect(codes([...base, '- 전산본 바꾸기: 1-2 | "네 개" -> "세 개"'])).toEqual([['INVALID_REPLACEMENT', 7]]);
    expect(codes([...base, '- 전산본 바꾸기: DOC-1-1 | "네 개" → "세 개"'])).toEqual([['OLD_SYMBOL', 7]]);
  });
  test('한번만 값이 예·아니오가 아니면 그 줄에서 오류, 아니오·없음은 false', () => {
    const body = ['계기: 1-2 문서 엶', '연출:', '- 소리: 기록'];
    expect(codes(body, ['연출: 임시', '한번만: 어쩌면'])).toEqual([['EVENT_ONCE_INVALID', 3]]);
    expect(parseEvent(file(body, ['연출: 임시', '한번만: 아니오'])).value?.once).toBe(false);
    expect(parseEvent(file(body, ['연출: 임시'])).value?.once).toBe(false);
  });
  test('계기·연출 목록이 없으면 알린다', () => {
    expect(codes([]).map(([c]) => c)).toEqual(['EVENT_NO_TRIGGER', 'EVENT_NO_ACTION']);
  });
  test('창 열기 · 문서 잠금 풀기의 맨 앞 문서 이름만 구조화한다', () => {
    const r = parseEvent(file(['계기: 1-2 문서 엶', '연출:', '- 창 열기: 기록 1284 오른쪽  위', '- 단말 상태 바꾸기: 3']));
    expect(r.diagnostics).toEqual([]);
    expect(r.value?.actions[0]).toMatchObject({ args: '기록 1284 오른쪽  위', documentId: '기록 1284' });
    expect(r.value?.actions[1]).not.toHaveProperty('documentId');
  });
});
