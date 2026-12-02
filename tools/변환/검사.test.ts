// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import type { ContentConfig, ParsedProject } from './구문.ts';
import { digitalText, validateLinks, validateRecords, validateReels } from './검사.ts';
import { parseRecord } from './기록.ts';
import { readConfig } from './입력.ts';
import { parseReel } from './릴.ts';
import { parseEvent } from './연출.ts';

let config: ContentConfig;
beforeAll(async () => {
  config = readConfig({ path: '설정.yaml', text: await readFile('content/설정.yaml', 'utf8') }).value!;
});

const keys = ['문서번호', '제목', '분류', '등록일', '패턴', '보존', '릴', '프레임', '전산입력', '열람구간'];
const baseFields: Record<string, string> = {
  문서번호: 'TMP-2', 제목: '임시 시험 자료', 분류: '본국 안내', 등록일: '1987-03-02', 패턴: '본문형',
  보존: '전산+필름', 릴: 'R-0001', 프레임: '2333-2339', 전산입력: '2333-2337', 열람구간: '2307-2366',
};
const baseBody = ['@프레임 2333 표지', '# 임시 시험 자료', '', '@프레임 2334', '임시 본문'];
type Over = Record<string, string | null>;

/** null이면 그 칸을 뺀다. 기본에 없는 칸은 뒤에 붙인다. */
function doc(over: Over = {}, body = baseBody) {
  const merged = { ...baseFields, ...over };
  const order = [...keys, ...Object.keys(over).filter((k) => !keys.includes(k))];
  const lines = ['---', ...order.filter((k) => merged[k] != null).map((k) => `${k}: ${merged[k]}`), '---', ...body];
  return { text: lines.join('\n'), lines };
}
/** 줄 번호(1부터). 칸 이름은 `이름:`으로, 본문은 같은 줄 전체로 찾는다. */
const lineOf = (lines: string[], needle: string) => {
  const i = lines.findIndex((l) => l === needle || l.startsWith(`${needle}:`));
  if (i < 0) throw new Error(`시험 원고에 없는 줄: ${needle}`);
  return i + 1;
};

const reelHead = ['---', '릴: R-0001', '규격: 16mm', '총프레임: 2400', '촬영일: 1987-04-11',
  '촬영자: 임시', '확인자: 임시', '---'];
/** 색인 구역 첫 줄이 9번째, 첫 행이 10번째 줄이다. */
const reelText = (rows: string[], rest: string[] = []) => [...reelHead, '## 색인', ...rows, ...rest].join('\n');
const baseRows = ['2333-2339 | TMP-2'];

function build(records: string[], reels: string[]): ParsedProject {
  return {
    config,
    records: records.map((text, i) => parseRecord({ path: `기록/임시${i}.md`, text }, config).value!),
    reels: reels.map((text, i) => parseReel({ path: `릴/임시${i}.md`, text }).value!),
    events: [],
  };
}
const check = (records: string[], reels: string[], assetExists: (path: string) => boolean = () => true) => {
  const project = build(records, reels);
  return [...validateRecords(project, assetExists), ...validateReels(project)];
};
const one = (over: Over = {}, body = baseBody, rows = baseRows) =>
  check([doc(over, body).text], [reelText(rows)]);
const recordFile = '기록/임시0.md';
const reelFile = '릴/임시0.md';

describe('통과해야 하는 입력', () => {
  test('최소 필름 문서와 릴은 진단이 없다', () => {
    expect(one()).toEqual([]);
  });

  test('열람구간 2307-2366은 60개로 통과한다', () => {
    expect(one({ 열람구간: '2307-2366' })).toEqual([]);
  });

  test('전산 문서는 필름 칸을 요구하지 않는다', () => {
    const text = doc({ 보존: '전산', 릴: null, 프레임: null, 전산입력: null, 열람구간: null }, ['# 임시 시험 자료']).text;
    expect(check([text], [])).toEqual([]);
  });

  test('필름 전용 문서는 전산입력이 없어도 통과한다', () => {
    expect(one({ 보존: '필름 전용', 전산입력: null })).toEqual([]);
  });

  test('시작 프레임이 열람구간 안이면 통과한다', () => {
    expect(one({ 열람기: '{시작프레임: 2310}' })).toEqual([]);
  });

  test('예시 기록과 릴은 진단이 없다', async () => {
    const record = await readFile('content/_예시/DOC-1-1 본국 개요.md', 'utf8');
    const reel = await readFile('content/_예시/R-0147.md', 'utf8');
    expect(check([record], [reel])).toEqual([]);
  });

  test('검열 색인의 문서는 기록 파일이 없어도 된다', () => {
    expect(check([], [reelText(['2301-2332 | TMP-0 | 검열'])])).toEqual([]);
  });

  test('기록이 선언한 범위 안에 @프레임이 없는 번호가 있어도 오류가 아니다', () => {
    expect(one({}, ['@프레임 2333 표지', '# 임시'])).toEqual([]);
  });
});

describe('문서 정보 검사', () => {
  type Row = [string, Over, string, string | 'head', string];
  test.each<Row>([
    ['문서번호 누락', { 문서번호: null }, 'MISSING_FIELD', 'head', "'문서번호'"],
    ['제목 누락', { 제목: null }, 'MISSING_FIELD', 'head', "'제목'"],
    ['분류 누락', { 분류: null }, 'MISSING_FIELD', 'head', "'분류'"],
    ['등록일 누락', { 등록일: null }, 'MISSING_FIELD', 'head', "'등록일'"],
    ['패턴 누락', { 패턴: null }, 'MISSING_FIELD', 'head', "'패턴'"],
    ['보존 누락(필름 문서)', { 보존: null }, 'MISSING_FIELD', 'head', "'보존'"],
    ['릴 누락(필름 문서)', { 릴: null }, 'MISSING_FIELD', 'head', "'릴'"],
    ['프레임 누락(필름 문서)', { 프레임: null }, 'MISSING_FIELD', 'head', "'프레임'"],
    ['열람구간 누락(필름 문서)', { 열람구간: null }, 'MISSING_FIELD', 'head', "'열람구간'"],
    ['전산+필름의 전산입력 누락', { 전산입력: null }, 'MISSING_FIELD', 'head', "'전산입력'"],
    ['없는 분류', { 분류: '없는분류' }, 'UNKNOWN_VALUE', '분류', "'분류'"],
    ['없는 패턴', { 패턴: '없는패턴' }, 'UNKNOWN_VALUE', '패턴', "'패턴'"],
    ['없는 보존', { 보존: '없는보존' }, 'UNKNOWN_VALUE', '보존', "'보존'"],
    ['없는 양식', { 양식: '없는양식' }, 'UNKNOWN_VALUE', '양식', "'양식'"],
    ['필름 전용에 전산입력', { 보존: '필름 전용' }, 'FILM_ONLY_TRANSCRIBED', '전산입력', '전산본을 만들지 않으므로'],
    ['프레임 역전', { 프레임: '2339-2333' }, 'INVALID_RANGE', '프레임', '첫 번호가 끝 번호보다 큽니다'],
    ['릴 총프레임 초과', { 프레임: '2395-2401' }, 'FRAME_OUT_OF_RANGE', '프레임', '총프레임 2400'],
    ['열람구간 59개', { 열람구간: '2307-2365' }, 'WINDOW_NOT_60', '열람구간', '60프레임이어야'],
    ['열람구간 61개', { 열람구간: '2307-2367' }, 'WINDOW_NOT_60', '열람구간', '60프레임이어야'],
    ['전산입력이 문서 범위 밖', { 전산입력: '2333-2340' }, 'TRANSCRIBED_OUT_OF_RANGE', '전산입력', '밖입니다'],
    ['시작 프레임이 열람구간 밖', { 열람기: '{시작프레임: 2300}' }, 'START_OUT_OF_RANGE', '열람기', '열람구간'],
  ])('%s', (_name, over, code, where, fragment) => {
    const { lines } = doc(over);
    const line = where === 'head' ? 1 : lineOf(lines, where);
    const found = one(over).filter((d) => d.code === code);
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ severity: '오류', source: { file: recordFile, line } });
    expect(found[0].message).toContain(fragment);
  });

  test('메시지 전문', () => {
    expect(one({ 분류: '없는분류' }).filter((d) => d.code === 'UNKNOWN_VALUE')).toEqual([{
      severity: '오류', code: 'UNKNOWN_VALUE', source: { file: recordFile, line: 4 },
      message: "설정에 없는 '분류' 값입니다: 없는분류(쓸 수 있는 값: 사상체, 사건기록, 연구기록, 탐사지침, 직무 편람, 본국 안내, 공지)",
    }]);
    expect(one({ 제목: null })).toEqual([{
      severity: '오류', code: 'MISSING_FIELD', source: { file: recordFile, line: 1 },
      message: "문서 정보에 '제목' 칸이 없습니다",
    }]);
  });

  test('필름 전용 문서에서 전산입력 누락 오류는 나오지 않는다', () => {
    expect(one({ 보존: '필름 전용' }).map((d) => d.code)).toEqual(['FILM_ONLY_TRANSCRIBED']);
  });

  test('겹치는 문서번호는 뒤의 파일에서 오류다', () => {
    const a = doc().text;
    const b = doc({ 프레임: '2340-2345', 전산입력: '2340-2341' }).text;
    const found = check([a, b], [reelText(baseRows)]).filter((d) => d.code === 'DUPLICATE_ID');
    expect(found).toEqual([expect.objectContaining({ source: { file: '기록/임시1.md', line: 2 } })]);
    expect(found[0].message).toBe('문서번호가 겹칩니다: TMP-2');
  });

  test('같은 릴에서 프레임이 겹치는 문서는 뒤의 문서 프레임 줄에서 오류다', () => {
    const a = doc().text;
    const b = doc({ 문서번호: 'TMP-3', 프레임: '2339-2345', 전산입력: '2340-2341' });
    const found = check([a, b.text], [reelText([...baseRows, '2339-2345 | TMP-3'])])
      .filter((d) => d.code === 'OVERLAPPING_FRAME' && d.source.file === recordFile.replace('0', '1'));
    expect(found).toEqual([{ severity: '오류', code: 'OVERLAPPING_FRAME',
      source: { file: '기록/임시1.md', line: lineOf(b.lines, '프레임') },
      message: "'프레임' 2339-2345이(가) 문서 TMP-2의 2333-2339와 겹칩니다" }]);
  });
});

describe('@프레임 검사', () => {
  test.each([
    ['@프레임 2332', 2332],
    ['@프레임 2340', 2340],
  ])('%s은 기록의 프레임 범위 밖이면 그 줄에서 오류다', (marker, number) => {
    const body = ['@프레임 2333 표지', '# 임시', marker, '임시 본문'];
    const { lines } = doc({}, body);
    const found = one({}, body).filter((d) => d.code === 'FRAME_OUT_OF_RECORD_RANGE');
    expect(found).toEqual([{ severity: '오류', code: 'FRAME_OUT_OF_RECORD_RANGE',
      source: { file: recordFile, line: lineOf(lines, marker) },
      message: `@프레임 ${number}이(가) 문서의 '프레임' 2333-2339 밖입니다` }]);
  });

  test('@프레임 2335 다음 @프레임 2334는 뒤의 줄에서 오류다', () => {
    const body = ['@프레임 2335', '임시 본문', '@프레임 2334', '임시 본문'];
    const { lines } = doc({}, body);
    expect(one({}, body)).toEqual([{ severity: '오류', code: 'FRAME_REVERSED',
      source: { file: recordFile, line: lineOf(lines, '@프레임 2334') },
      message: '@프레임 2334이(가) 앞의 @프레임 2335보다 작습니다' }]);
  });

  test('같은 번호를 두 번 쓰면 뒤의 줄에서 오류다', () => {
    const body = ['@프레임 2334', '임시 본문', '@프레임 2334', '임시 본문'];
    const { lines } = doc({}, body);
    expect(one({}, body)).toEqual([expect.objectContaining({ code: 'OVERLAPPING_FRAME',
      source: { file: recordFile, line: lineOf(lines, '@프레임 2334') + 2 } })]);
  });

  test('필름 문서에서 첫 @프레임 앞의 블록은 블록마다 그 줄에서 오류다', () => {
    const body = ['# 앞 제목 임시', '', '앞 문단 임시', '', '@프레임 2333 표지', '# 임시'];
    const { lines } = doc({}, body);
    const message = '필름 문서의 본문은 @프레임 아래에 있어야 합니다';
    expect(one({}, body)).toEqual([
      { severity: '오류', code: 'BLOCK_OUTSIDE_FRAME', source: { file: recordFile, line: lineOf(lines, '# 앞 제목 임시') }, message },
      { severity: '오류', code: 'BLOCK_OUTSIDE_FRAME', source: { file: recordFile, line: lineOf(lines, '앞 문단 임시') }, message },
    ]);
  });

  test('전산 문서는 @프레임 없는 본문이 정상이다', () => {
    const over = { 보존: '전산', 릴: null, 프레임: null, 전산입력: null, 열람구간: null };
    expect(check([doc(over, ['# 임시 시험 자료', '임시 본문']).text], [])).toEqual([]);
  });
});

describe("'보존: 전산'과 필름 표기의 모순", () => {
  const digitalOnly = { 보존: '전산', 릴: null, 프레임: null, 전산입력: null, 열람구간: null };
  const message = "'보존: 전산' 문서에는 필름 칸(릴·프레임·열람구간·전산입력)이나 @프레임을 쓸 수 없습니다";
  test.each<[string, Over, string[]]>([
    ['필름 칸을 모두 가진 문서', { 보존: '전산' }, baseBody],
    ['@프레임만 있는 문서', digitalOnly, ['@프레임 2333', '임시 본문']],
    ['열람구간만 있는 문서', { ...digitalOnly, 열람구간: '2307-2366' }, ['# 임시 시험 자료']],
    ['전산입력만 있는 문서', { ...digitalOnly, 전산입력: '2333-2337' }, ['# 임시 시험 자료']],
  ])('%s는 보존 줄에서 오류다', (_name, over, body) => {
    const { text, lines } = doc(over, body);
    expect(check([text], [reelText(baseRows)]).filter((d) => d.code === 'DIGITAL_WITH_FILM')).toEqual([{
      severity: '오류', code: 'DIGITAL_WITH_FILM', source: { file: recordFile, line: lineOf(lines, '보존') }, message }]);
  });
});

describe('표지 프레임과 제목(#)', () => {
  const approval = ['::: 결재란', '담당 | 과장', '임 | █', '87.5.26 | 87.5.27', ':::'];
  test('표지에는 제목·표지 칸·결재란·메모와 그것을 담은 필름만·전산만을 쓸 수 있다', () => {
    const body = ['@프레임 2333 표지', '# 임시 시험 자료', '한자: 臨時', ...approval,
      '!메모 왼쪽위 | 임시', '!메모 오른쪽위 음화 | 임시',
      '::: 필름만', '!메모 왼쪽아래 | 임시', ':::', '::: 전산만', '!메모 오른쪽아래 | 임시', ':::',
      '@프레임 2334', '임시 본문'];
    expect(one({}, body)).toEqual([]);
  });

  test('표지의 그 밖의 블록은 블록마다 그 줄에서 오류다', () => {
    const body = ['@프레임 2333 표지', '# 임시 시험 자료', '표지 문단 임시', '', '## 표지 장 임시',
      '### 표지 소제목 임시', '가. 표지 항목 임시', '※ 표지 주석 임시', '끝.', '[데이터 말소]',
      '![임시](도판/임시.svg)', '| 가 | 나 |', '|---|---|', '| 다 | 라 |', '',
      '::: 필름만', '필름만 문단 임시', ':::', '@프레임 2334', '임시 본문'];
    const { lines } = doc({}, body);
    const found = one({}, body);
    expect(found.every((d) => d.code === 'COVER_FRAME_CONTENT' && d.severity === '오류'
      && d.message === '표지 프레임에는 제목·표지 칸·결재란·메모만 쓸 수 있습니다')).toBe(true);
    expect(found.map((d) => d.source.line)).toEqual(['표지 문단 임시', '## 표지 장 임시', '### 표지 소제목 임시',
      '가. 표지 항목 임시', '※ 표지 주석 임시', '끝.', '[데이터 말소]', '![임시](도판/임시.svg)', '| 가 | 나 |',
      '필름만 문단 임시'].map((l) => lineOf(lines, l)));
  });

  test('필름 문서의 표지가 아닌 프레임의 제목(#)은 그 줄에서 오류다', () => {
    const body = ['@프레임 2333 표지', '# 임시 시험 자료', '@프레임 2334', '# 본문 제목 임시', '임시 본문',
      '::: 전산만', '# 안쪽 제목 임시', ':::'];
    const { lines } = doc({}, body);
    const message = '제목(#)은 필름 문서의 표지 프레임에만 쓸 수 있습니다';
    expect(one({}, body)).toEqual([
      { severity: '오류', code: 'TITLE_OUTSIDE_COVER', source: { file: recordFile, line: lineOf(lines, '# 본문 제목 임시') }, message },
      { severity: '오류', code: 'TITLE_OUTSIDE_COVER', source: { file: recordFile, line: lineOf(lines, '# 안쪽 제목 임시') }, message },
    ]);
  });

  test("전산 문서의 제목(#)이 문서 정보의 '제목'과 다르면 경고다", () => {
    const over = { 보존: '전산', 릴: null, 프레임: null, 전산입력: null, 열람구간: null };
    const { text, lines } = doc(over, ['# 다른 제목 임시', '임시 본문']);
    expect(check([text], [])).toEqual([{ severity: '경고', code: 'TITLE_MISMATCH',
      source: { file: recordFile, line: lineOf(lines, '# 다른 제목 임시') },
      message: "제목(#) '다른 제목 임시'은(는) 화면에 나오지 않습니다. 머리글은 문서 정보의 '제목' '임시 시험 자료'을(를) 씁니다" }]);
  });
});

describe('릴 색인 검사', () => {
  test.each([
    ['색인 범위 역전', [...baseRows, '2339-2333 | TMP-9 | 검열'], 'INVALID_RANGE', 11],
    ['색인 범위 중복', [...baseRows, '2335-2340 | TMP-9 | 검열'], 'OVERLAPPING_FRAME', 11],
    ['색인이 총프레임 초과', [...baseRows, '2395-2401 | TMP-9 | 검열'], 'FRAME_OUT_OF_RANGE', 11],
  ])('%s은 뒤에서 충돌한 줄에서 오류다', (_name, rows, code, line) => {
    const found = one({}, baseBody, rows);
    expect(found).toEqual([expect.objectContaining({ code, severity: '오류', source: { file: reelFile, line } })]);
  });

  test('메시지 전문', () => {
    expect(one({}, baseBody, [...baseRows, '2335-2340 | TMP-9 | 검열'])[0].message)
      .toBe('색인 2335-2340이(가) 앞의 2333-2339와 겹칩니다');
  });

  test('색인과 기록의 범위가 다르면 기록의 프레임 칸 줄에서 오류다', () => {
    const { lines } = doc();
    expect(one({}, baseBody, ['2333-2338 | TMP-2'])).toEqual([{ severity: '오류', code: 'INDEX_MISMATCH',
      source: { file: recordFile, line: lineOf(lines, '프레임') },
      message: '릴 R-0001의 색인은 TMP-2를 2333-2338로 적었지만 기록은 R-0001 2333-2339입니다' }]);
  });

  test('색인에 적힌 검열 없는 문서의 기록이 없으면 색인 줄에서 오류다', () => {
    expect(check([], [reelText(['2333-2339 | TMP-8'])])).toEqual([{ severity: '오류', code: 'INDEX_MISMATCH',
      source: { file: reelFile, line: 10 }, message: '색인의 문서 TMP-8이(가) 없습니다' }]);
  });

  test('릴을 가진 기록이 그 릴의 색인에 없으면 오류다', () => {
    const { lines } = doc();
    expect(one({}, baseBody, ['2301-2332 | TMP-0 | 검열'])).toEqual([expect.objectContaining({
      code: 'INDEX_MISMATCH', source: { file: recordFile, line: lineOf(lines, '프레임') } })]);
  });

  test('미색인·광도 번호는 총프레임 안이어야 하고 색인 범위와 겹치지 않는다', () => {
    const reel = [...reelHead, '## 색인', '2333-2339 | TMP-2', '',
      '## 미색인 2401', '임시 본문', '', '## 미색인 2335', '임시 본문', '',
      '## 가림판 아래 광도', '2402 | 3', '2340 | 1', '2340 | 2'].join('\n');
    const found = check([doc().text], [reel]).map((d) => [d.code, d.source.line]);
    expect(found).toEqual([['FRAME_OUT_OF_RANGE', 12], ['OVERLAPPING_FRAME', 15],
      ['FRAME_OUT_OF_RANGE', 19], ['BRIGHTNESS_NOT_CENSORED', 20],
      ['OVERLAPPING_FRAME', 21], ['BRIGHTNESS_NOT_CENSORED', 21]]);
  });

  test('광도는 가림판(검열 색인) 프레임에만 적을 수 있다', () => {
    const reel = (row: string) => [...reelHead, '## 색인', '2333-2339 | TMP-2', '2346-2366 | TMP-8 | 검열', '',
      '## 미색인 2345', '임시 본문', '', '## 가림판 아래 광도', row].join('\n');
    expect(check([doc().text], [reel('2350 | 3')])).toEqual([]);
    for (const row of ['2340 | 3', '2345 | 3', '2335 | 3']) {
      expect(check([doc().text], [reel(row)])).toEqual([{ severity: '오류', code: 'BRIGHTNESS_NOT_CENSORED',
        source: { file: '릴/임시0.md', line: 17 },
        message: `광도는 가림판(검열 색인) 프레임에만 적을 수 있습니다: ${row.split(' ')[0]}` }]);
    }
  });

  test('릴번호가 겹치면 뒤의 릴에서 오류다', () => {
    expect(check([], [reelText([]), reelText([])])).toEqual([expect.objectContaining({
      code: 'DUPLICATE_ID', source: { file: '릴/임시1.md', line: 1 } })]);
  });
});

describe('릴 원고와 도판 검사', () => {
  test('기록의 릴 원고가 없으면 릴 칸 줄에서 오류다', () => {
    const { lines } = doc();
    expect(check([doc().text], [])).toEqual([{ severity: '오류', code: 'MISSING_REEL',
      source: { file: recordFile, line: lineOf(lines, '릴') },
      message: '릴 R-0001의 원고가 없어 범위를 검사할 수 없습니다' }]);
  });

  test('초안 기록의 릴 원고가 없으면 경고로만 알린다', () => {
    const { text, lines } = doc({ 상태: '초안' });
    expect(check([text], [])).toEqual([{ severity: '경고', code: 'MISSING_REEL',
      source: { file: recordFile, line: lineOf(lines, '릴') },
      message: '릴 R-0001의 원고가 없어 범위를 검사할 수 없습니다' }]);
  });
  test('릴 미색인 본문의 없는 도판도 그 줄에서 오류다', () => {
    const reel = reelText(baseRows, ['', '## 미색인 2345', '![임시 캡션](도판/없는.svg)']);
    expect(check([doc().text], [reel], () => false)).toEqual([{ severity: '오류', code: 'MISSING_ASSET',
      source: { file: reelFile, line: 13 }, message: '도판 파일이 없습니다: 도판/없는.svg' }]);
  });
});

describe('도판 검사', () => {
  const body = (src: string) => ['@프레임 2334', `![임시 캡션](${src})`];

  test('없는 파일은 도판 줄에서 오류이고 정리한 경로로 조회한다', () => {
    const exists = vi.fn(() => false);
    const { lines } = doc({}, body('도판/없는.svg'));
    expect(check([doc({}, body('도판/없는.svg')).text], [reelText(baseRows)], exists)).toEqual([{
      severity: '오류', code: 'MISSING_ASSET', source: { file: recordFile, line: lineOf(lines, '![임시 캡션](도판/없는.svg)') },
      message: '도판 파일이 없습니다: 도판/없는.svg' }]);
    expect(exists).toHaveBeenCalledWith('도판/없는.svg');
  });

  test('있는 파일은 통과한다', () => {
    const exists = (path: string) => path === '도판/있는.svg';
    expect(check([doc({}, body('도판/./있는.svg')).text], [reelText(baseRows)], exists)).toEqual([]);
  });

  test.each(['../밖.svg', '도판/../밖.svg', '/절대.svg', 'C:/밖.svg', '도판\\a.svg', '다른/a.svg'])(
    '도판 폴더 밖 경로 %s는 파일 조회 없이 오류다', (src) => {
      const exists = vi.fn(() => true);
      const found = check([doc({}, body(src)).text], [reelText(baseRows)], exists);
      expect(found).toEqual([expect.objectContaining({ code: 'MISSING_ASSET',
        message: `도판은 '도판/' 폴더 안의 파일이어야 합니다: ${src}` })]);
      expect(exists).not.toHaveBeenCalled();
    });

  test(':::로 감싼 도판과 통째 이미지도 검사한다', () => {
    const text = doc({}, ['@프레임 2333 이미지=도판/a.svg', '@프레임 2334', '::: 필름만', '![임시](도판/b.svg)', ':::']).text;
    const found = check([text], [reelText(baseRows)], () => false).map((d) => d.code);
    expect(found).toEqual(['MISSING_ASSET', 'MISSING_ASSET']);
  });
});

describe('연출·관련 문서 참조 검사', () => {
  const eventText = (action: string, trigger = '계기: DOC-2 끝까지 읽음') =>
    ['---', '연출: 임시', '---', trigger, '', '연출:', `- ${action}`].join('\n');
  const evFile = '연출/임시.md';
  const project = (records: string[], reels: string[], events: string[]): ParsedProject => ({
    ...build(records, reels),
    events: events.map((text) => parseEvent({ path: evFile, text }).value!),
  });
  const body = ['@프레임 2333 표지', '# 임시 시험 자료', '', '@프레임 2334', '임시 본문 가나다',
    '', '@프레임 2338', '임시 필름뒤쪽 문장'];
  const links = (events: string[], over: Over = {}, b = body, reels = [reelText(baseRows)]) =>
    validateLinks(project([doc({ 문서번호: 'DOC-2', ...over }, b).text], reels, events));

  test('바꿀 문장이 전산에 보이는 글에 있으면 통과한다', () => {
    expect(links([eventText('전산본 바꾸기: DOC-2 | "본문 가나" → "다른"')])).toEqual([]);
  });

  test('필름에만 있는 문장·전산입력 밖 프레임은 검색 성공이 아니다', () => {
    const b = [...body, '', '::: 필름만', '필름전용문장', ':::'];
    for (const from of ['필름뒤쪽', '필름전용문장']) {
      const found = links([eventText(`전산본 바꾸기: DOC-2 | "${from}" → "x"`)], {}, b);
      expect(found.map((d) => d.code)).toEqual(['REPLACEMENT_NOT_FOUND']);
      expect(found[0].source).toEqual({ file: evFile, line: 7 });
    }
  });

  test('제목(#)을 겨눈 바꿀 문장은 전산본에 없으므로 오류다', () => {
    const b = [...body, '', '@프레임 2335', '# 본문 제목임시'];
    for (const from of ['임시 시험 자료', '본문 제목임시']) {
      const found = links([eventText(`전산본 바꾸기: DOC-2 | "${from}" → "x"`)], {}, b);
      expect(found.map((d) => d.code)).toEqual(['REPLACEMENT_NOT_FOUND']);
    }
  });

  test('빈 바꿀 문장·없는 문서·없는 프레임·없는 관련 번호는 원본 줄에서 오류다', () => {
    const found = links([
      eventText('전산본 바꾸기: DOC-2 | "" → "x"'),
      eventText('전산본 바꾸기: DOC-9 | "가" → "x"'),
      eventText('소리: DOC-8 기록', '계기: DOC-7 문서 엶'),
      eventText('소리: 기록', '계기: 프레임 9999 봄'),
    ], { 관련: 'DOC-5' });
    expect(found.map((d) => [d.code, d.source.file, d.source.line])).toEqual([
      ['MISSING_RELATED', recordFile, 12],
      ['EMPTY_REPLACEMENT_FROM', evFile, 7],
      ['MISSING_EVENT_DOCUMENT', evFile, 7],
      ['MISSING_EVENT_DOCUMENT', evFile, 4],
      ['MISSING_EVENT_DOCUMENT', evFile, 7],
      ['MISSING_EVENT_FRAME', evFile, 4],
    ]);
  });

  test('연출 프레임은 필름 기록 범위나 릴의 미색인 프레임이면 유효하다', () => {
    const reel = reelText(baseRows, ['', '## 미색인 2345', '임시']);
    const ok = (n: number) => links([eventText('소리: 기록', `계기: 프레임 ${n} 봄`)], {}, body, [reel]);
    expect(ok(2339)).toEqual([]);
    expect(ok(2345)).toEqual([]);
    expect(ok(2340).map((d) => d.code)).toEqual(['MISSING_EVENT_FRAME']);
  });

  test('실제 예시: 네 개는 전산본에 있고, 세 개로 이미 바뀐 복사본은 오류다', async () => {
    const recordText = await readFile('content/_예시/DOC-1-1 본국 개요.md', 'utf8');
    const reelFileText = await readFile('content/_예시/R-0147.md', 'utf8').catch(() => null);
    const eventSrc = await readFile('content/_예시/본국개요-변조.md', 'utf8');
    const make = (text: string) => ({
      config,
      records: [parseRecord({ path: '_예시/DOC-1-1.md', text }, config).value!],
      reels: reelFileText ? [parseReel({ path: '_예시/R-0147.md', text: reelFileText }).value!] : [],
      events: [parseEvent({ path: '_예시/본국개요-변조.md', text: eventSrc }).value!],
    });
    expect(validateLinks(make(recordText))).toEqual([]);
    const changed = validateLinks(make(recordText.replace('네 개', '세 개')));
    expect(changed.map((d) => d.code)).toEqual(['REPLACEMENT_NOT_FOUND']);
  });
});

describe('digitalText', () => {
  const text = (over: Over, b: string[]) => digitalText(build([doc(over, b).text], [reelText(baseRows)]).records[0]);

  test('전산에 보이는 글만 남기고 숨은 글은 █로 바꾼다', () => {
    const b = ['@프레임 2333 표지', '# 제목 ██', '', '@프레임 2334',
      '앞 {전산: 가 | 필름: 나} 뒤 {가림 비침=4: 숨김} **굵게**', '둘째 줄',
      '', '::: 필름만', '필름글', ':::', '', '::: 전산만', '전산글', ':::',
      '', '!메모 왼쪽위 | 메모글', '!메모 오른쪽위 음화 | 음화글', '[데이터 말소]',
      '', '@프레임 2338', '밖의 글'];
    expect(text({}, b)).toBe('앞 가 뒤 ██ 굵게\n둘째 줄\n전산글'); // 제목은 머리글이 보여 주므로 뺀다
  });

  test('필름 전용은 빈 글이고, 전산 문서는 프레임 없는 본문을 쓴다', () => {
    expect(text({ 보존: '필름 전용', 전산입력: null }, body0())).toBe('');
    expect(text({ 보존: '전산', 릴: null, 프레임: null, 전산입력: null, 열람구간: null },
      ['# 전산 제목', '본문 하나', '', '※ 주'])).toBe('본문 하나\n주');
  });
  const body0 = () => ['@프레임 2333 표지', '# 임시'];
});
