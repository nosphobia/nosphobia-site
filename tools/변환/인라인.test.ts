// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { describe, expect, test } from 'vitest';
import { parseInline, splitCells } from './인라인.ts';

describe('parseInline', () => {
  test('판 차이·굵게·검열·비침을 서로 구분한다', () => {
    const result = parseInline('**임시 █** {전산: 앞 | 필름: 뒤} {검열 비침=9: 숨김}',
      { file: '기록/임시.md', line: 12 });
    expect(result.diagnostics).toEqual([]);
    expect(result.value).toEqual([
      { kind: 'bold', parts: [{ kind: 'text', text: '임시 ' }, { kind: 'redaction', count: 1 }] },
      { kind: 'text', text: ' ' },
      { kind: 'variant', digital: [{ kind: 'text', text: '앞' }], film: [{ kind: 'text', text: '뒤' }] },
      { kind: 'text', text: ' ' },
      { kind: 'translucent', count: 2, brightness: 9, text: '숨김' },
    ]);
  });
  test('막힌 테이프의 아래 글자는 해석 직후 버린다', () => {
    expect(parseInline('{검열: 지워질임시글}', { file: '임시.md', line: 8 }).value)
      .toEqual([{ kind: 'blocked', count: 6 }]);
  });
  test.each([
    ['{검열: 임시', 'UNCLOSED_INLINE', "'{검열'이 닫히지 않았습니다"],
    ['{미지원: 임시}', 'UNKNOWN_SYMBOL', '모르는 기호입니다: {미지원}'],
  ])('잘못된 인라인 %s', (text, code, message) => {
    expect(parseInline(text, { file: '임시.md', line: 24 }).diagnostics)
      .toContainEqual({ severity: '오류', code, source: { file: '임시.md', line: 24 }, message });
  });

  test('이어진 █는 길이를 가진 검열 하나가 된다', () => {
    expect(parseInline('가████나', { file: '임시.md', line: 1 }).value).toEqual([
      { kind: 'text', text: '가' }, { kind: 'redaction', count: 4 }, { kind: 'text', text: '나' },
    ]);
  });
  test('판 차이 안에도 같은 기호를 해석하고, 안쪽 세로줄로 나누지 않는다', () => {
    const result = parseInline('{전산: **굵게 █** | 필름: {검열: 임시|글}}', { file: '임시.md', line: 1 });
    expect(result.diagnostics).toEqual([]);
    expect(result.value).toEqual([{ kind: 'variant',
      digital: [{ kind: 'bold', parts: [{ kind: 'text', text: '굵게 ' }, { kind: 'redaction', count: 1 }] }],
      film: [{ kind: 'blocked', count: 4 }] }]);
  });
  test('여러 줄 글에서는 여는 기호가 있는 줄을 가리킨다', () => {
    const result = parseInline('첫 줄\n둘째 **임시\n셋째', { file: '임시.md', line: 30 });
    expect(result.diagnostics).toEqual([{ severity: '오류', code: 'UNCLOSED_INLINE',
      source: { file: '임시.md', line: 31 }, message: "'**'이 닫히지 않았습니다" }]);
  });
  test('닫히지 않은 { 알림의 기호 이름은 한 줄이다(첫 공백·줄바꿈에서 자른다)', () => {
    const result = parseInline('둘째 {검열\n셋째 줄: 임시\n넷째', { file: '임시.md', line: 40 });
    expect(result.diagnostics).toEqual([{ severity: '오류', code: 'UNCLOSED_INLINE',
      source: { file: '임시.md', line: 40 }, message: "'{검열'이 닫히지 않았습니다" }]);
    expect(result.diagnostics[0].message).not.toContain('\n');
  });
  test.each([
    ['{검열 비침=-1: 임시}', '-1'],
    ['{검열 비침=밝게: 임시}', '밝게'],
    ['{검열 비침=: 임시}', ''],
  ])('잘못된 밝기 %s', (text, value) => {
    expect(parseInline(text, { file: '임시.md', line: 2 }).diagnostics).toEqual([{ severity: '오류',
      code: 'INVALID_BRIGHTNESS', source: { file: '임시.md', line: 2 },
      message: `비침 밝기는 0 이상의 숫자여야 합니다: '${value}'` }]);
  });
  test('필름 쪽이 없는 판 차이는 오류다', () => {
    expect(parseInline('{전산: 임시}', { file: '임시.md', line: 3 }).diagnostics).toEqual([{
      severity: '오류', code: 'VARIANT_MALFORMED', source: { file: '임시.md', line: 3 },
      message: "판 차이는 '{전산: … | 필름: …}' 형태여야 합니다" }]);
  });
  test('HTML처럼 생긴 글은 그대로 글이다', () => {
    expect(parseInline('<b>임시</b> 끝}', { file: '임시.md', line: 1 }).value)
      .toEqual([{ kind: 'text', text: '<b>임시</b> 끝}' }]);
  });
});

describe('splitCells', () => {
  test('표 안의 판 차이 세로줄을 칸 구분자로 쓰지 않는다', () => {
    expect(splitCells('| **임시** | {전산: 앞 | 필름: 뒤} |',
      { file: '임시.md', line: 15 }).value)
      .toEqual(['**임시**', '{전산: 앞 | 필름: 뒤}']);
  });
  test('세로줄로 시작하고 끝나지 않으면 오류다', () => {
    expect(splitCells('| 임시 | 임시', { file: '임시.md', line: 4 }).diagnostics).toEqual([{
      severity: '오류', code: 'TABLE_ROW_MALFORMED', source: { file: '임시.md', line: 4 },
      message: "표의 줄은 '|'로 시작하고 '|'로 끝나야 합니다" }]);
  });
});

describe('parseInline — 12/12 새 기호', () => {
  const src = { file: '임시.md', line: 1 };
  test('{검열: 원문}은 글자 수만 남고 원문은 어디에도 없다', () => {
    const r = parseInline('본국은 {검열: 1975년 3월}에', src);
    expect(r.value).toEqual([{ kind: 'text', text: '본국은 ' }, { kind: 'blocked', count: 8 }, { kind: 'text', text: '에' }]);
    expect(JSON.stringify(r)).not.toContain('1975');
  });

  test('{검열 비침=9: 원문}', () => {
    expect(parseInline('{검열 비침=9: 기록보존과}', src).value)
      .toEqual([{ kind: 'translucent', count: 5, brightness: 9, text: '기록보존과' }]);
  });

  test('옛 {가림…}은 바꿀 기호를 알려 주는 오류, 원문은 버림', () => {
    const r = parseInline('{가림: 비밀} {가림 비침=3: 글}', src);
    expect(r.diagnostics.map((d) => [d.code, d.message])).toEqual([
      ['OLD_SYMBOL', "'{가림: …}'은 '{검열: …}'로 바뀌었습니다"],
      ['OLD_SYMBOL', "'{가림 비침=…}'은 '{검열 비침=…}'로 바뀌었습니다"]]);
    expect(JSON.stringify(r.value)).not.toContain('비밀');
  });

  test('표식과 각주 표시', () => {
    expect(parseInline('네 개의 부서{#부서수}로 이루어진다[^1].', src).value).toEqual([
      { kind: 'text', text: '네 개의 부서' }, { kind: 'mark', name: '부서수' },
      { kind: 'text', text: '로 이루어진다' }, { kind: 'footnote', label: '1' }, { kind: 'text', text: '.' }]);
  });

  test('빈 표식 이름은 오류', () => {
    expect(parseInline('{#}', src).diagnostics.map((d) => d.code)).toEqual(['MARK_MALFORMED']);
  });

  test('짝 없는 [^ 는 보통 글자', () => {
    expect(parseInline('값[^ 열림', src).value).toEqual([{ kind: 'text', text: '값[^ 열림' }]);
  });
});
