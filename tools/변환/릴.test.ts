// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { readFile } from 'node:fs/promises';
import { describe, expect, test } from 'vitest';
import { parseReel, reelFrameStatus } from './릴.ts';

const head = ['---', '릴: R-0001', '규격: 16mm', '총프레임: 2400', '촬영일: 1987-04-11',
  '촬영자: 임시', '확인자: 임시', '---'];
const reel = (body: string[], newline = '\n') =>
  parseReel({ path: '릴/임시.md', text: [...head, ...body].join(newline) });
const err = (line: number, code: string, message: string) =>
  ({ severity: '오류', code, source: { file: '릴/임시.md', line }, message });

test('예시 릴의 색인·미색인·광도를 각 원본 줄과 함께 읽는다', async () => {
  const text = await readFile('content/_예시/R-0147.md', 'utf8');
  const result = parseReel({ path: '_예시/R-0147.md', text });
  expect(result.diagnostics).toEqual([]);
  expect(result.value?.index.map(i => [i.range, i.documentId, i.censored]))
    .toEqual([[[2301, 2332], 'DOC-0-9', true], [[2333, 2339], 'DOC-1-1', false],
      [[2346, 2366], 'DOC-2-7', true]]);
  expect(result.value?.index.map(i => i.source.line)).toEqual([10, 11, 12]);
  expect(result.value?.unindexed[0].number).toBe(2345);
  expect(result.value?.unindexed[0].source.line).toBe(14);
  expect(result.value?.brightness[0]).toMatchObject({ frame: 2340, value: 3 });
  expect(result.value?.brightness[0].source.line).toBe(18);
  expect(result.value?.meta).toMatchObject({ id: 'R-0147', gauge: '16mm', total: 2400,
    shotOn: '1987-04-11', operator: '박○○', checker: '█' });
  expect([2332, 2333, 2340, 2345, 2346].map(n => reelFrameStatus(result.value!, n)))
    .toEqual(['가림판', '색인', '미색인', '미색인', '가림판']);
});

describe('릴 상태', () => {
  const body = ['## 색인', '2301-2332 | TMP-0 | 검열', '2333-2339 | TMP-1', '',
    '## 가림판 아래 광도', '2340 | 3'];
  const statuses = (value: NonNullable<ReturnType<typeof reel>['value']>) =>
    [2301, 2332, 2333, 2339, 2340, 2345, 2400].map((n) => reelFrameStatus(value, n));

  test('양 끝을 포함해 색인·가림판·미색인으로 나눈다', () => {
    expect(statuses(reel(body).value!)).toEqual(['가림판', '가림판', '색인', '색인', '미색인', '미색인', '미색인']);
  });

  test('광도 행의 유무·값이 상태를 바꾸지 않는다', () => {
    const base = statuses(reel(body).value!);
    expect(statuses(reel(body.slice(0, 3)).value!)).toEqual(base);
    expect(statuses(reel([...body.slice(0, 5), '2340 | 9', '2310 | 1']).value!)).toEqual(base);
  });
});

describe('릴 읽기', () => {
  test('미색인 구역 안의 장 제목은 구역을 끝내지 않고 줄 번호를 지킨다', () => {
    const result = reel(['## 미색인 2345', '## Ⅰ. 임시 장', '본문 임시', '', '## 가림판 아래 광도', '2340 | 3'], '\r\n');
    expect(result.diagnostics).toEqual([]);
    const frame = result.value!.unindexed[0];
    expect(frame).toMatchObject({ number: 2345, kind: '본문', cover: {} });
    expect(frame.blocks.map((b) => [b.kind, b.source.line])).toEqual([['chapter', 10], ['paragraph', 11]]);
    expect(result.value!.brightness[0].source.line).toBe(14);
  });

  test('광도는 소수도 숫자로 저장하고 음수·문자는 오류다', () => {
    const ok = reel(['## 가림판 아래 광도', '2340 | 3.14159265358979']);
    expect(ok.diagnostics).toEqual([]);
    expect(ok.value!.brightness[0].value).toBe(3.14159265358979);
    for (const bad of ['2340 | -1', '2340 | 1.', '2340 | .5', '2340 | abc', '2340 | 1e3']) {
      expect(reel(['## 가림판 아래 광도', bad]).diagnostics.map((d) => d.code))
        .toEqual(['BRIGHTNESS_ROW_MALFORMED']);
    }
  });

  test('BOM이 있어도 줄 번호가 맞다', () => {
    const result = parseReel({ path: '릴/임시.md', text: '﻿' + [...head, '## 색인', '1-2 | TMP-1'].join('\n') });
    expect(result.value!.index[0].source.line).toBe(10);
  });

  test.each([
    ['색인 줄 형식', ['## 색인', '2333-2339'], err(10, 'INDEX_ROW_MALFORMED',
      "색인 줄은 '2333-2339 | DOC-1-1' 또는 '2301-2332 | DOC-0-9 | 검열' 형태여야 합니다")],
    ['색인의 세 번째 칸', ['## 색인', '2333-2339 | TMP-1 | 임시'], err(10, 'INDEX_ROW_MALFORMED',
      "색인 줄은 '2333-2339 | DOC-1-1' 또는 '2301-2332 | DOC-0-9 | 검열' 형태여야 합니다")],
    ['광도 줄 형식', ['## 가림판 아래 광도', '2340'], err(10, 'BRIGHTNESS_ROW_MALFORMED',
      "광도 줄은 '2340 | 3' 형태여야 합니다")],
    ['구역 밖 내용', ['임시 글'], err(9, 'REEL_STRAY_TEXT', "구역('## 색인' 등) 밖에 내용이 있습니다")],
    ['번호 없는 미색인', ['## 미색인'], err(9, 'REEL_SECTION_MALFORMED',
      "미색인 구역은 '## 미색인 2345'처럼 프레임 번호를 붙여야 합니다")],
    ['미색인 안의 @프레임', ['## 미색인 2345', '@프레임 2345'], err(10, 'UNINDEXED_NESTED_FRAME',
      "미색인 구역 안에서는 '@프레임'을 쓸 수 없습니다")],
  ])('%s 오류', (_name, body, expected) => {
    expect(reel(body).diagnostics).toEqual([expected]);
  });

  test.each([
    ['총프레임 0', '총프레임: 0', err(4, 'TOTAL_INVALID', "'총프레임'은 1 이상의 정수여야 합니다: 0")],
    ['총프레임 소수', '총프레임: 1.5', err(4, 'TOTAL_INVALID', "'총프레임'은 1 이상의 정수여야 합니다: 1.5")],
    ['규격 누락', '규격:', err(1, 'MISSING_FIELD', "릴 정보에 '규격' 칸이 없습니다")],
  ])('릴 정보 %s', (_name, line, expected) => {
    const key = line.split(':')[0];
    const text = [...head].map((l) => (l.startsWith(`${key}:`) ? line : l)).join('\n');
    expect(parseReel({ path: '릴/임시.md', text }).diagnostics).toEqual([expected]);
  });
});
