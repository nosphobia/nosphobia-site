// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, test } from 'vitest';
import type { ContentConfig } from './구문.ts';
import { parseRecord } from './기록.ts';
import { readConfig } from './입력.ts';

let config: ContentConfig;
beforeAll(async () => {
  config = readConfig({ path: '설정.yaml', text:
    await readFile('content/설정.yaml', 'utf8') }).value!;
});

/** 전산 문서: 머리말 8줄 뒤 본문이 9번째 줄부터 시작한다. */
const digitalDoc = (body: string[]) => [
  '---', '문서번호: TMP-1', '제목: 임시 시험 자료', '분류: 본국 안내',
  '등록일: 1987-03-02', '패턴: 본문형', '보존: 전산', '---', ...body,
].join('\n');
/** 필름 문서: 머리말 12줄 뒤 본문이 13번째 줄부터 시작한다. */
const filmDoc = (body: string[], extra: string[] = []) => [
  '---', '문서번호: TMP-2', '제목: 임시 시험 자료', '분류: 본국 안내',
  '등록일: 1987-03-02', '패턴: 본문형', '보존: 전산+필름', '릴: R-0001',
  '프레임: 2333-2339', '전산입력: 2333-2337', '열람구간: 2307-2366', ...extra, '---', ...body,
].join('\n');
const parse = (text: string) => parseRecord({ path: '기록/임시.md', text }, config);
const err = (line: number, code: string, message: string) =>
  ({ severity: '오류', code, source: { file: '기록/임시.md', line }, message });

const manuscript = [
  '---', '문서번호: TMP-1', '제목: 임시 시험 자료', '분류: 본국 안내',
  '등록일: 1987-03-02', '패턴: 본문형', '보존: 전산', '---',
  '# 임시 시험 자료', '', '## Ⅳ. 건너뛴 장', '### 1. 임시 항목',
  '첫 줄', '둘째 줄', '', '가. 임시 항목', '(2) 임시 항목',
  '| 이름 | 값 |', '|---|---|', '| 임시 | **굵게** |',
  '※ 임시 주석', '끝.',
].join('\n');

describe('parseRecord 본문', () => {
  test('본문 기호와 문단 안 줄바꿈·작가 번호를 보존한다', async () => {
    const config = readConfig({ path: '설정.yaml', text:
      await readFile('content/설정.yaml', 'utf8') }).value!;
    const result = parseRecord({ path: '기록/임시.md', text: manuscript }, config);
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.unframed.map(b => b.kind)).toEqual([
      'title', 'chapter', 'subheading', 'paragraph', 'item', 'item', 'table', 'note', 'end',
    ]);
    expect(result.value?.unframed[1]).toMatchObject({ roman: 4, source: { line: 11 } });
    expect(result.value?.unframed[3]).toMatchObject({ parts: [{ kind: 'text', text: '첫 줄\n둘째 줄' }] });
    expect(result.value?.unframed[5]).toMatchObject({ label: '(2)' });
  });
  test('제목·항목·표·주석의 내용과 줄', () => {
    const blocks = parse(manuscript).value!.unframed;
    expect(blocks[1]).toMatchObject({ parts: [{ kind: 'text', text: 'Ⅳ. 건너뛴 장' }] });
    expect(blocks[2]).toMatchObject({ parts: [{ kind: 'text', text: '1. 임시 항목' }], source: { line: 12 } });
    expect(blocks[3].source.line).toBe(13);
    expect(blocks[4]).toMatchObject({ label: '가.', parts: [{ kind: 'text', text: '임시 항목' }] });
    expect(blocks[6]).toEqual({ kind: 'table', source: { file: '기록/임시.md', line: 18 }, rows: [
      [[{ kind: 'text', text: '이름' }], [{ kind: 'text', text: '값' }]],
      [[{ kind: 'text', text: '임시' }], [{ kind: 'bold', parts: [{ kind: 'text', text: '굵게' }] }]],
    ] });
    expect(blocks[7]).toMatchObject({ parts: [{ kind: 'text', text: '임시 주석' }], source: { line: 21 } });
  });
  test.each([
    ...['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ', 'Ⅹ', 'Ⅺ', 'Ⅻ'].map((r, i) => [`${r}.`, i + 1]),
    ...['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'].map((r, i) => [`${r}.`, i + 1]),
    ['Ⅲ', 3],
  ])('장 번호 %s는 적힌 값 %i', (numeral, value) => {
    const result = parse(digitalDoc([`## ${numeral} 임시 장`]));
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.unframed[0]).toMatchObject({ kind: 'chapter', roman: value,
      parts: [{ kind: 'text', text: `${numeral} 임시 장` }] });
  });
  test('로마 숫자가 없는 장은 roman이 null이고 오류가 아니다', () => {
    const result = parse(digitalDoc(['## 번호 없는 장', '## IVa. 임시']));
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.unframed.map(b => b.kind === 'chapter' && b.roman)).toEqual([null, null]);
  });
  test('[데이터 말소]는 말소 블록, ████는 길이 4인 검열', () => {
    const result = parse(digitalDoc(['[데이터 말소]', '', '임시 ████ 임시']));
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.unframed).toEqual([
      { kind: 'deletion', source: { file: '기록/임시.md', line: 9 } },
      { kind: 'paragraph', source: { file: '기록/임시.md', line: 11 }, parts: [
        { kind: 'text', text: '임시 ' }, { kind: 'redaction', count: 4 }, { kind: 'text', text: ' 임시' }] },
    ]);
  });
  test('구분선이 없는 세로줄 줄은 문단이다', () => {
    const result = parse(digitalDoc(['| 임시 |']));
    expect(result.value?.unframed[0]).toMatchObject({ kind: 'paragraph' });
  });
  test('HTML처럼 생긴 줄은 원고 글로 유지한다', () => {
    expect(parse(digitalDoc(['<div>임시</div>'])).value?.unframed[0])
      .toMatchObject({ kind: 'paragraph', parts: [{ kind: 'text', text: '<div>임시</div>' }] });
  });
  test('BOM·CRLF가 있어도 원본 줄을 가리킨다', () => {
    const text = `﻿${digitalDoc(['', '임시 {가림: 임시'])}`.replace(/\n/g, '\r\n');
    expect(parse(text).diagnostics).toEqual([err(10, 'UNCLOSED_INLINE', "'{가림'이 닫히지 않았습니다")]);
  });
});

describe('parseRecord 프레임·전용 블록', () => {
  test('표지 칸은 본문 문단으로 섞이지 않는다', () => {
    const result = parse(filmDoc(['@프레임 2333 표지', '# 임시', '한자: 臨時', '부제: 임시', '작성: 임시']));
    expect(result.diagnostics).toEqual([]);
    const frame = result.value!.frames[0];
    expect(frame).toMatchObject({ number: 2333, kind: '표지', source: { line: 13 } });
    expect(frame.blocks.map(b => b.kind)).toEqual(['title']);
    expect(frame.cover).toEqual({
      한자: [{ kind: 'text', text: '臨時' }], 부제: [{ kind: 'text', text: '임시' }],
      작성: [{ kind: 'text', text: '임시' }],
    });
  });
  test('양식이 쓰지 않는 표지 칸은 그 줄의 경고이고 사용 칸에서 빠진다', () => {
    const result = parse(filmDoc(['@프레임 2333 표지', '작성자: 임시', '작성: 임시']));
    expect(result.diagnostics).toEqual([{ severity: '경고', code: 'UNKNOWN_COVER_FIELD',
      source: { file: '기록/임시.md', line: 14 },
      message: "양식 '3prime'이 쓰지 않는 표지 칸입니다: 작성자" }]);
    expect(result.value?.frames[0].cover).toEqual({ 작성: [{ kind: 'text', text: '임시' }] });
    expect(result.value?.frames[0].blocks).toEqual([]);
  });
  test('본문 프레임의 "칸: 값" 줄은 문단이다', () => {
    const result = parse(filmDoc(['@프레임 2334', '작성: 임시']));
    expect(result.value?.frames[0].blocks[0]).toMatchObject({ kind: 'paragraph' });
  });
  test('결재란은 열별 칸 이름·도장·날짜이고 █ 날인을 유지한다', () => {
    const result = parse(filmDoc(['@프레임 2333 표지', '::: 결재란', '담당 | 과장 | 국장',
      '임 | █ | 局長', '87.5.26 | 87.5.27 | 87.5.28', ':::']));
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.frames[0].blocks).toEqual([{ kind: 'approval',
      source: { file: '기록/임시.md', line: 14 }, columns: [
        { label: '담당', stamp: [{ kind: 'text', text: '임' }], date: '87.5.26' },
        { label: '과장', stamp: [{ kind: 'redaction', count: 1 }], date: '87.5.27' },
        { label: '국장', stamp: [{ kind: 'text', text: '局長' }], date: '87.5.28' },
      ] }]);
  });
  test('별첨은 안쪽 줄을 줄바꿈으로 이어 한 상자에 담고, 글 기호를 쓸 수 있다', () => {
    const result = parse(filmDoc(['@프레임 2334', '::: 별첨', '[ 임시 별첨 ]', '', '임시 █ 줄', ':::',
      '::: 별첨', ':::']));
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.frames[0].blocks).toEqual([
      { kind: 'attachment', source: { file: '기록/임시.md', line: 14 }, parts: [
        { kind: 'text', text: '[ 임시 별첨 ]\n임시 ' }, { kind: 'redaction', count: 1 }, { kind: 'text', text: ' 줄' }] },
      { kind: 'attachment', source: { file: '기록/임시.md', line: 19 }, parts: [] },
    ]);
  });
  test.each([['필름만', '필름'], ['전산만', '전산']] as const)('::: %s 컨테이너', (name, channel) => {
    const result = parse(filmDoc(['@프레임 2334', '앞 문단', `::: ${name}`, '임시 안쪽',
      '!메모 왼쪽위 | 임시', ':::', '뒤 문단']));
    expect(result.diagnostics).toEqual([]);
    const blocks = result.value!.frames[0].blocks;
    expect(blocks.map(b => b.kind)).toEqual(['paragraph', 'only', 'paragraph']);
    expect(blocks[1]).toMatchObject({ kind: 'only', channel, source: { line: 15 } });
    expect(blocks[1].kind === 'only' && blocks[1].blocks.map(b => [b.kind, b.source.line]))
      .toEqual([['paragraph', 16], ['memo', 17]]);
  });
  test('컨테이너는 겹칠 수 있다', () => {
    const result = parse(filmDoc(['@프레임 2333 표지', '::: 필름만', '::: 결재란', '가 | 나',
      '█ | █', '1 | 2', ':::', ':::']));
    expect(result.diagnostics).toEqual([]);
    const only = result.value!.frames[0].blocks[0];
    expect(only.kind === 'only' && only.blocks[0].kind).toBe('approval');
  });
  test.each(['왼쪽위', '오른쪽위', '왼쪽아래', '오른쪽아래'] as const)('메모 위치 %s와 음화', (position) => {
    const result = parse(filmDoc(['@프레임 2334', `!메모 ${position} | 임시 **굵게**`,
      `!메모 ${position} 음화 | 임시`]));
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.frames[0].blocks).toEqual([
      { kind: 'memo', position, source: { file: '기록/임시.md', line: 14 }, parts: [
        { kind: 'text', text: '임시 ' }, { kind: 'bold', parts: [{ kind: 'text', text: '굵게' }] }] },
      { kind: 'negativeMemo', position, source: { file: '기록/임시.md', line: 15 },
        parts: [{ kind: 'text', text: '임시' }] },
    ]);
  });
  test('본문 도판과 통째 이미지 프레임을 구분한다', async () => {
    const config = readConfig({ path: '설정.yaml', text:
      await readFile('content/설정.yaml', 'utf8') }).value!;
    const text = (await readFile('content/_예시/DOC-1-1 본국 개요.md', 'utf8'))
      .replace(/@프레임[\s\S]*$/u,
        '@프레임 2333\n![임시 도판](도판/a.svg)\n\n@프레임 2334 이미지=도판/a.svg\n');
    const result = parseRecord({ path: '기록/임시 도판.md', text }, config);
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.frames[0].fullImage).toBeUndefined();
    expect(result.value?.frames[0].blocks[0]).toMatchObject({ kind: 'image', caption: '임시 도판' });
    expect(result.value?.frames[1]).toMatchObject({ number: 2334, kind: '도판', fullImage: true,
      blocks: [{ kind: 'image', src: '도판/a.svg', caption: '', frame: 2334 }] });
    expect(result.value?.frames[1].blocks).toHaveLength(1);
  });
  test('통째 이미지 프레임에 본문을 섞으면 그 줄의 오류', () => {
    const result = parse(filmDoc(['@프레임 2340 이미지=도판/a.svg', '', '임시 문단']));
    expect(result.diagnostics).toEqual([err(15, 'FULL_IMAGE_FRAME_CONTENT',
      '통째 이미지 프레임에는 다른 본문을 넣을 수 없습니다')]);
  });
  test('예시 원고 DOC-1-1은 진단 없이 읽힌다', async () => {
    const text = await readFile('content/_예시/DOC-1-1 본국 개요.md', 'utf8');
    const result = parseRecord({ path: '_예시/DOC-1-1 본국 개요.md', text }, config);
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.frames.map(f => [f.number, f.kind])).toEqual([
      [2333, '표지'], [2334, '본문'], [2335, '본문']]);
    expect(result.value?.frames[2].blocks.map(b => b.kind))
      .toEqual(['chapter', 'paragraph', 'only', 'deletion']);
  });
});

describe('parseRecord 오류', () => {
  test.each([
    [['::: 필름만', '임시'], 9, 'UNCLOSED_CONTAINER', "'::: 필름만'이 닫히지 않았습니다"],
    [['::: 결재란', '가 | 나'], 9, 'UNCLOSED_CONTAINER', "'::: 결재란'이 닫히지 않았습니다"],
    [['::: 별첨', '임시'], 9, 'UNCLOSED_CONTAINER', "'::: 별첨'이 닫히지 않았습니다"],
    [['임시', '둘째 {가림: 임시', '셋째'], 10, 'UNCLOSED_INLINE', "'{가림'이 닫히지 않았습니다"],
    [['', '**임시'], 10, 'UNCLOSED_INLINE', "'**'이 닫히지 않았습니다"],
    [[':::'], 9, 'UNOPENED_CONTAINER', "여는 ':::' 없이 닫는 ':::'가 있습니다"],
    [['::: 모름', ':::'], 9, 'UNKNOWN_CONTAINER', "모르는 ':::' 종류입니다: 모름"],
    [['@모름 1'], 9, 'UNKNOWN_SYMBOL', '모르는 기호입니다: @모름'],
    [['#### 임시'], 9, 'UNKNOWN_SYMBOL', '모르는 기호입니다: ####'],
    [['!메모 가운데 | 임시'], 9, 'UNKNOWN_MEMO_POSITION', '모르는 메모 위치입니다: 가운데'],
    [['!메모 왼쪽위 임시'], 9, 'MEMO_MALFORMED', "메모는 '!메모 위치 [음화] | 문구' 형태여야 합니다"],
    [['![임시](도판/a.svg'], 9, 'IMAGE_MALFORMED', "도판은 '![캡션](경로)' 형태여야 합니다"],
    [['| 가 | 나 |', '|---|---|', '| 임시 |'], 11, 'TABLE_COLUMN_MISMATCH',
      '표의 칸 수가 첫 줄과 다릅니다(첫 줄 2칸, 이 줄 1칸)'],
    [['::: 결재란', '가 | 나', '█ | █', '1', ':::'], 12, 'APPROVAL_COLUMN_MISMATCH',
      '결재란의 칸 수가 첫 줄과 다릅니다(첫 줄 2칸, 이 줄 1칸)'],
    [['::: 결재란', '가 | 나', '█ | █', ':::'], 9, 'APPROVAL_ROWS',
      '결재란은 칸 이름·도장·날짜 3줄이어야 합니다(지금 2줄)'],
    [['@프레임'], 9, 'FRAME_MALFORMED', "'@프레임' 뒤에 프레임 번호가 필요합니다"],
  ])('%j → %i줄 %s', (body, line, code, message) => {
    expect(parse(digitalDoc(body)).diagnostics).toEqual([err(line, code, message)]);
  });
  test.each(['촬영기록표', '재촬영', '모름'])('@프레임 2334 %s는 지원하지 않는 종류', (kind) => {
    expect(parse(filmDoc([`@프레임 2334 ${kind}`])).diagnostics)
      .toEqual([err(13, 'UNSUPPORTED_FRAME_KIND', `아직 지원하지 않는 프레임 종류입니다: ${kind}`)]);
  });
  test.each([
    [['![{가림: 숨은임시} 사진](도판/a.svg)'], 9, '도판 캡션'],
    [['![**숨은임시**](도판/a.svg)'], 9, '도판 캡션'],
    [['::: 결재란', '{가림: 숨은임시} | 나', '█ | █', '1 | 2', ':::'], 10, '결재란 칸 이름'],
    [['::: 결재란', '가 | 나', '█ | █', '{전산: 숨은임시 | 필름: 숨은임시} | 2', ':::'], 12, '결재란 날짜'],
    [['::: 결재란', '가 | 나', '█ | █', '1 | 숨은임시██', ':::'], 12, '결재란 날짜'],
  ])('글자만 받는 자리의 기호 %j는 오류이고 원문을 남기지 않는다', (body, line, slot) => {
    const result = parse(digitalDoc(body));
    expect(result.diagnostics).toEqual([err(line, 'SYMBOL_IN_PLAIN_SLOT',
      `이 자리에는 기호를 쓸 수 없습니다: ${slot}`)]);
    expect(JSON.stringify(result.value)).not.toContain('숨은임시');
  });
  test('글자만 받는 자리의 안 닫힌 기호도 원문을 남기지 않는다', () => {
    const result = parse(digitalDoc(['![{가림: 숨은임시 사진](도판/a.svg)']));
    expect(result.diagnostics).toEqual([err(9, 'UNCLOSED_INLINE', "'{가림'이 닫히지 않았습니다")]);
    expect(JSON.stringify(result.value)).not.toContain('숨은임시');
  });
  test('컨테이너 안의 @프레임은 그 줄의 오류', () => {
    expect(parse(filmDoc(['@프레임 2334', '::: 필름만', '@프레임 2335', ':::'])).diagnostics)
      .toEqual([err(15, 'FRAME_IN_CONTAINER', "':::' 안에서는 @프레임을 쓸 수 없습니다")]);
  });
});

describe('parseRecord 문서 정보', () => {
  test('필름 지정 없는 글은 전산 보존, 프레임 없음, unframed 사용', () => {
    const text = digitalDoc(['임시']).replace('보존: 전산\n', '');
    const result = parse(text);
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.meta).toEqual({ id: 'TMP-1', title: '임시 시험 자료', category: '본국 안내',
      registeredAt: '1987-03-02', pattern: '본문형', preservation: '전산', start: null, related: [] });
    expect(result.value?.frames).toEqual([]);
    expect(result.value?.unframed).toHaveLength(1);
    expect(result.value?.source).toEqual({ file: '기록/임시.md', line: 1 });
    expect(result.value?.fields['제목'].source.line).toBe(3);
  });
  test('필름 문서의 범위·기본 양식·기본 시작 보기', () => {
    const result = parse(filmDoc(['@프레임 2333 표지'], ['상태: 초안', '관련: [DOC-1, DOC-2]']));
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.meta).toMatchObject({ preservation: '전산+필름', reel: 'R-0001', status: '초안',
      frames: [2333, 2339], transcribed: [2333, 2337], window: [2307, 2366], form: '3prime',
      start: { view: '프레임', frame: 2333 }, related: ['DOC-1', 'DOC-2'] });
  });
  test('관련은 하나만 적어도 목록이다', () => {
    expect(parse(filmDoc([], ['관련: DOC-1'])).value?.meta.related).toEqual(['DOC-1']);
  });
  test('열람기 매핑을 시작 보기로 읽는다', () => {
    const result = parse(filmDoc([], ['열람기: { 보기: 필름, 시작프레임: 2335 }']));
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.meta.start).toEqual({ view: '필름', frame: 2335 });
  });
  test('열람기의 생략한 값은 기본값을 쓴다', () => {
    expect(parse(filmDoc([], ['열람기: { 보기: 필름 }'])).value?.meta.start)
      .toEqual({ view: '필름', frame: 2333 });
    expect(parse(filmDoc([], ['열람기: { 시작프레임: 2336 }'])).value?.meta.start)
      .toEqual({ view: '프레임', frame: 2336 });
  });
  test.each([
    ['열람기: { 보기: 확대 }', 'VIEWER_VIEW_INVALID', "'열람기.보기'는 '프레임' 또는 '필름'이어야 합니다: 확대"],
    ['열람기: { 시작프레임: 23.5 }', 'VIEWER_FRAME_INVALID', "'열람기.시작프레임'은 정수여야 합니다: 23.5"],
    ['열람기: 필름', 'VIEWER_INVALID', "'열람기'는 '보기'·'시작프레임'을 가진 항목이어야 합니다"],
    ['열람기: { 시작 프레임: 1 }', 'VIEWER_KEY_UNKNOWN', "'열람기'에 모르는 칸이 있습니다: 시작 프레임"],
  ])('잘못된 열람기 %s', (line, code, message) => {
    expect(parse(filmDoc([], [line])).diagnostics).toEqual([err(12, code, message)]);
  });
  test.each([['프레임: 2333'], ['프레임: 2333~2339'], ['프레임: 앞-뒤']])('잘못된 범위 %s', (line) => {
    const text = filmDoc([]).replace('프레임: 2333-2339', line);
    expect(parse(text).diagnostics).toEqual([err(9, 'RANGE_INVALID',
      "'프레임'은 '2333-2339'처럼 첫 번호와 끝 번호로 적어야 합니다")]);
  });
  test('관련이 문서번호 목록이 아니면 오류', () => {
    expect(parse(filmDoc([], ['관련: [1, 2]'])).diagnostics)
      .toEqual([err(12, 'RELATED_INVALID', "'관련'은 문서번호 목록이어야 합니다")]);
  });
  test('필수 칸 누락은 여기서 오류를 내지 않고, 필름 문서의 보존 누락을 전산으로 가리지 않는다', () => {
    const text = filmDoc(['@프레임 2333']).replace('보존: 전산+필름\n', '').replace('제목: 임시 시험 자료\n', '');
    const result = parse(text);
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.meta.title).toBe('');
    expect(result.value?.meta.preservation).not.toBe('전산');
    expect(result.value?.fields['보존']).toBeUndefined();
  });
  test('프레임 지시자만 있어도 필름 문서로 본다', () => {
    const text = digitalDoc(['@프레임 2400']).replace('보존: 전산\n', '');
    const result = parse(text);
    expect(result.value?.meta).toMatchObject({ preservation: '전산+필름', form: '3prime',
      start: { view: '프레임', frame: 2400 } });
  });
  test('머리말이 없으면 입력 오류를 그대로 돌려준다', () => {
    const result = parse('# 임시');
    expect(result.value).toBeUndefined();
    expect(result.diagnostics[0].code).toBe('FRONT_MATTER_MISSING');
  });
});

describe('표의 가운데 정렬 칸', () => {
  test('구분선의 `:---:` 칸을 가운데 정렬로 표시하고, 없으면 center를 두지 않는다', () => {
    const centered = parse(digitalDoc(['| 번호 | 임시 | 내용 |', '|:---:|:--:|---|', '| 1 | 가 | 임시 |']));
    expect(centered.diagnostics).toEqual([]);
    expect(centered.value?.unframed[0]).toMatchObject({ kind: 'table', center: [true, true, false] });
    const plain = parse(digitalDoc(['| 번호 | 내용 |', '|---|---:|', '| 1 | 임시 |']));
    expect(plain.value?.unframed[0]).not.toHaveProperty('center');
  });
});
