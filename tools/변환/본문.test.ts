// 본문 해석 시험 — 원고 문장은 모두 임시 시험 자료다.
import { describe, expect, test } from 'vitest';
import type { BodyBlock } from './구문.ts';
import { parseBody } from './본문.ts';

const lines = (text: string) => text.split('\n').map((t, i) => ({ text: t, line: i + 1 }));
const parse = (text: string) => parseBody(lines(text), 'f');
const err = (line: number, code: string, message: string) =>
  ({ severity: '오류', code, source: { file: 'f', line }, message });
const 글 = (parts: unknown) => JSON.stringify(parts);

describe('목록', () => {
  test('lore 2-1-3 꼴 — 빈 줄을 사이에 둔 4. 아래 가. 목록', () => {
    const r = parse('형태의 분류는 다음의 기준에 따른다.\n\n1. 첫째.\n2. 둘째.\n4. 넷째:\n\n   가. 공간형\n\n   나. 무형\n\n다음 문단');
    expect(r.diagnostics).toEqual([]);
    const list = r.blocks[1] as Extract<BodyBlock, { kind: 'list' }>;
    expect(list.items.map((i) => i.marker)).toEqual(['1.', '2.', '4.']);
    expect(list.items[2].children.map((c) => [c.marker, c.depth])).toEqual([['가.', 1], ['나.', 1]]);
    expect(r.blocks[2]).toMatchObject({ kind: 'paragraph' });
  });

  test('목록 줄 꼴 — 날짜 줄 · 가나다 밖 글자는 목록이 아님, (1) (가)는 아래 단계, 1) 가)는 오류', () => {
    const r = parse('1999. 3. 2. 화재가 발생했다.\n\n각. 이 줄은 문단\n\n1. 위\n   가. 아래\n      (1) 셋째\n         (가) 넷째');
    expect(r.diagnostics).toEqual([]);
    expect(r.blocks.map((b) => b.kind)).toEqual(['paragraph', 'paragraph', 'list']);
    const list = r.blocks[2] as Extract<BodyBlock, { kind: 'list' }>;
    const 셋째 = list.items[0].children[0].children[0];
    expect([셋째.marker, 셋째.depth, 셋째.children[0].marker, 셋째.children[0].depth]).toEqual(['(1)', 2, '(가)', 3]);
    expect(parse('1) 화면 표지 꼴\n가) 이것도').diagnostics.map((d) => d.code))
      .toEqual(['LIST_MARKER_FORM', 'LIST_MARKER_FORM']);
  });

  test('들여 쓴 이어지는 줄은 앞 항목에 붙고, 단계를 건너뛰면 오류', () => {
    const r = parse('1. 첫 줄\n   이어지는 줄\n2. 둘');
    expect(r.diagnostics).toEqual([]);
    const list = r.blocks[0] as Extract<BodyBlock, { kind: 'list' }>;
    expect(list.items[0].parts).toEqual([{ kind: 'text', text: '첫 줄\n이어지는 줄' }]);
    expect(parse('1. 위\n(1) 건너뜀').diagnostics.map((d) => [d.code, d.source.line])).toEqual([['LIST_DEPTH_SKIP', 2]]);
  });

  test('가.로 시작하는 목록도 된다', () => {
    const r = parse('가. 하나\n나. 둘');
    expect(r.diagnostics).toEqual([]);
    expect((r.blocks[0] as Extract<BodyBlock, { kind: 'list' }>).items.map((i) => i.depth)).toEqual([1, 1]);
  });
});

test('제목 단계', () => {
  const r = parse('# 2-1-1 근원\n## 유형\n### 백야\n#### 넷째');
  expect(r.blocks.map((b) => (b.kind === 'heading' ? `h${b.level}` : b.kind))).toEqual(['title', 'h2', 'h3']);
  expect(r.diagnostics.map((d) => d.code)).toEqual(['UNKNOWN_SYMBOL']);
});

describe('표', () => {
  test('표 번호 줄', () => {
    const r = parse('| 등급 | 명칭 |\n|---|---|\n| Bh | Brahmā |\n표: 위해 등급');
    expect(r.blocks).toHaveLength(1);
    expect(r.blocks[0]).toMatchObject({ kind: 'table', caption: [{ kind: 'text', text: '위해 등급' }] });
    expect(parse('표: 외톨이').diagnostics.map((d) => d.code)).toEqual(['TABLE_CAPTION_ORPHAN']);
  });

  test('구분선의 :---: 칸은 가운데, 없으면 center를 두지 않는다', () => {
    expect(parse('| 번호 | 임시 | 내용 |\n|:---:|:--:|---|\n| 1 | 가 | 임시 |').blocks[0])
      .toMatchObject({ kind: 'table', center: [true, true, false] });
    expect(parse('| 번호 | 내용 |\n|---|---:|\n| 1 | 임시 |').blocks[0]).not.toHaveProperty('center');
  });

  test('칸 수가 다르면 그 줄 오류', () => {
    expect(parse('| 가 | 나 |\n|---|---|\n| 임시 |').diagnostics)
      .toEqual([err(3, 'TABLE_COLUMN_MISMATCH', '표의 칸 수가 첫 줄과 다릅니다(첫 줄 2칸, 이 줄 1칸)')]);
  });
});

test('발췌와 출처', () => {
  const r = parse('> 첫 문단\n>\n> 둘째 문단\n> — 면담 기록');
  expect(r.blocks[0]).toMatchObject({ kind: 'quote', paragraphs: [[{ text: '첫 문단' }], [{ text: '둘째 문단' }]],
    from: [{ text: '면담 기록' }] });
});

test('::: 검열은 줄 길이만 남긴다', () => {
  const r = parse('::: 검열\n3. 기록보존과는 폐지한다\n\n둘째 줄\n:::');
  expect(r.blocks).toEqual([{ kind: 'censorBlock', counts: [14, 4], source: { file: 'f', line: 1 } }]);
  expect(JSON.stringify(r)).not.toContain('기록보존과');
});

describe('상자', () => {
  test('보기 · 조문 · 연혁 · 지침', () => {
    const r = parse([
      '::: 보기', 'MT-Ag-01-0127', ':::',
      '::: 연혁', '1975 | 본국 설치', '| 지침 제정', '{검열: 1979} | {검열: 무엇}', ':::',
      '::: 지침', '표제: 표준 탐사 지침', '| 대상 | 인원 |', '|---|---|', '| 미정의 괴이 | 2인 이상 |', '1. 첫 조항', '2. 둘째 조항', ':::',
      '::: 조문', '제○조(직무)', '① 첫째', ':::',
    ].join('\n'));
    expect(r.diagnostics).toEqual([]);
    expect(r.blocks.map((b) => b.kind)).toEqual(['box', 'history', 'guideline', 'box']);
    const 연혁 = r.blocks[1] as Extract<BodyBlock, { kind: 'history' }>;
    expect(연혁.rows.map((x) => (x.year ? 글(x.year) : null))).toEqual([
      글([{ kind: 'text', text: '1975' }]), null, 글([{ kind: 'blocked', count: 4 }])]);
    expect(JSON.stringify(연혁)).not.toContain('1979');
    const 지침 = r.blocks[2] as Extract<BodyBlock, { kind: 'guideline' }>;
    expect(지침.title).toEqual([{ kind: 'text', text: '표준 탐사 지침' }]);
    expect(지침.table).toHaveLength(2);
    expect(지침.clauses.map((c) => c.marker)).toEqual(['1.', '2.']);
    expect((r.blocks[3] as Extract<BodyBlock, { kind: 'box' }>).lines).toEqual([
      [{ kind: 'text', text: '제○조(직무)' }], [{ kind: 'text', text: '① 첫째' }]]);
  });

  test('연혁의 해 자리 · 지침 안의 문단은 오류', () => {
    expect(parse('::: 연혁\n75년 | 설치\n:::').diagnostics.map((d) => [d.code, d.source.line])).toEqual([['HISTORY_ROW', 2]]);
    expect(parse('::: 지침\n1. 조항\n그냥 문단\n:::').diagnostics.map((d) => [d.code, d.source.line])).toEqual([['GUIDELINE_CONTENT', 3]]);
  });
});

test('쪽 나눔 · 전산 입력 끝 · 각주 정의', () => {
  const r = parse('@새쪽\n@프레임 0449\n@프레임 0450 이미지=도판/a.png\n@전산 입력 끝\n[^1]: 각주 글');
  expect(r.diagnostics).toEqual([]);
  expect(r.blocks.map((b) => b.kind)).toEqual(['pageBreak', 'pageBreak', 'pageBreak', 'transcribedEnd', 'footnoteDef']);
  expect(r.blocks[1]).toMatchObject({ frame: 449 });
  expect(r.blocks[2]).toMatchObject({ frame: 450, image: '도판/a.png' });
  expect(r.blocks[4]).toMatchObject({ label: '1', parts: [{ kind: 'text', text: '각주 글' }] });
  expect(parse('@전산 입력 끝\n@전산 입력 끝').diagnostics.map((d) => d.code)).toEqual(['DUPLICATE_TRANSCRIBED_END']);
});

test('옛 기호는 OLD_SYMBOL', () => {
  const r = parse('[데이터 말소]\n@프레임 2333 표지\n![캡션](도판/a.png)');
  expect(r.diagnostics.map((d) => d.code)).toEqual(['OLD_SYMBOL', 'OLD_SYMBOL', 'OLD_SYMBOL']);
});

test('도판 앞말', () => {
  const r = parse('![사진: 현장](도판/a.png)\n![그림: 배치도](도판/b.png)');
  expect(r.diagnostics).toEqual([]);
  expect(r.blocks.map((b) => (b.kind === 'image' ? [b.figure, b.src, 글(b.caption)] : b.kind))).toEqual([
    ['사진', '도판/a.png', 글([{ kind: 'text', text: '현장' }])], ['그림', '도판/b.png', 글([{ kind: 'text', text: '배치도' }])]]);
});

describe('필름 쪽 기호(옛 기록.test에서 옮김)', () => {
  test('결재란은 열별 칸 이름 · 도장 · 날짜이고 █ 날인을 유지한다', () => {
    const r = parse('::: 결재란\n담당 | 과장 | 국장\n임 | █ | 局長\n99.5.26 | 99.5.27 | 99.5.28\n:::');
    expect(r.diagnostics).toEqual([]);
    expect(r.blocks).toEqual([{ kind: 'approval', source: { file: 'f', line: 1 }, columns: [
      { label: '담당', stamp: [{ kind: 'text', text: '임' }], date: '99.5.26' },
      { label: '과장', stamp: [{ kind: 'redaction', count: 1 }], date: '99.5.27' },
      { label: '국장', stamp: [{ kind: 'text', text: '局長' }], date: '99.5.28' }] }]);
  });

  test('별첨은 안쪽 줄을 줄바꿈으로 이어 한 상자에 담는다', () => {
    const r = parse('::: 별첨\n[ 임시 별첨 ]\n\n임시 █ 줄\n:::');
    expect(r.diagnostics).toEqual([]);
    expect(r.blocks).toEqual([{ kind: 'attachment', source: { file: 'f', line: 1 }, parts: [
      { kind: 'text', text: '[ 임시 별첨 ]\n임시 ' }, { kind: 'redaction', count: 1 }, { kind: 'text', text: ' 줄' }] }]);
  });

  test.each([['필름만', '필름'], ['전산만', '전산']] as const)('::: %s 컨테이너', (name, channel) => {
    const r = parse(`앞 문단\n::: ${name}\n임시 안쪽\n!메모 왼쪽위 | 임시\n:::\n뒤 문단`);
    expect(r.diagnostics).toEqual([]);
    expect(r.blocks.map((b) => b.kind)).toEqual(['paragraph', 'only', 'paragraph']);
    expect(r.blocks[1]).toMatchObject({ kind: 'only', channel, source: { line: 2 } });
    const only = r.blocks[1] as Extract<BodyBlock, { kind: 'only' }>;
    expect(only.blocks.map((b) => [b.kind, b.source.line])).toEqual([['paragraph', 3], ['memo', 4]]);
  });

  test('컨테이너는 겹칠 수 있고, 안의 @ 줄은 오류', () => {
    const r = parse('::: 필름만\n::: 결재란\n가 | 나\n█ | █\n1 | 2\n:::\n:::');
    expect(r.diagnostics).toEqual([]);
    const only = r.blocks[0] as Extract<BodyBlock, { kind: 'only' }>;
    expect(only.blocks[0].kind).toBe('approval');
    expect(parse('::: 필름만\n@새쪽\n:::').diagnostics)
      .toEqual([err(2, 'FRAME_IN_CONTAINER', "':::' 안에서는 '@' 줄(쪽 나눔 · 전산 입력 끝)을 쓸 수 없습니다")]);
  });

  test.each(['왼쪽위', '오른쪽위', '왼쪽아래', '오른쪽아래'] as const)('메모 위치 %s와 음화', (position) => {
    const r = parse(`!메모 ${position} | 임시 **굵게**\n!메모 ${position} 음화 | 임시`);
    expect(r.diagnostics).toEqual([]);
    expect(r.blocks).toEqual([
      { kind: 'memo', position, source: { file: 'f', line: 1 }, parts: [
        { kind: 'text', text: '임시 ' }, { kind: 'bold', parts: [{ kind: 'text', text: '굵게' }] }] },
      { kind: 'negativeMemo', position, source: { file: 'f', line: 2 }, parts: [{ kind: 'text', text: '임시' }] }]);
  });

  test.each([
    ['::: 필름만\n임시', 1, 'UNCLOSED_CONTAINER', "'::: 필름만'이 닫히지 않았습니다"],
    [':::', 1, 'UNOPENED_CONTAINER', "여는 ':::' 없이 닫는 ':::'가 있습니다"],
    ['::: 모름\n:::', 1, 'UNKNOWN_CONTAINER', "모르는 ':::' 종류입니다: 모름"],
    ['@모름 1', 1, 'UNKNOWN_SYMBOL', '모르는 기호입니다: @모름'],
    ['!메모 가운데 | 임시', 1, 'UNKNOWN_MEMO_POSITION', '모르는 메모 위치입니다: 가운데'],
    ['::: 결재란\n가 | 나\n█ | █\n:::', 1, 'APPROVAL_ROWS', '결재란은 칸 이름·도장·날짜 3줄이어야 합니다(지금 2줄)'],
    ['@프레임', 1, 'FRAME_MALFORMED', "'@프레임' 뒤에 프레임 번호가 필요합니다"],
    ['@프레임 2334 촬영기록표', 1, 'UNSUPPORTED_FRAME_KIND', '아직 지원하지 않는 프레임 종류입니다: 촬영기록표'],
  ])('%j → %i줄 %s', (text, line, code, message) => {
    expect(parse(text).diagnostics).toEqual([err(line, code, message)]);
  });

  test('결재란 칸 이름 자리의 기호는 오류이고 원문을 남기지 않는다', () => {
    const r = parse('::: 결재란\n{검열: 숨은임시} | 나\n█ | █\n1 | 2\n:::');
    expect(r.diagnostics).toEqual([err(2, 'SYMBOL_IN_PLAIN_SLOT', '이 자리에는 기호를 쓸 수 없습니다: 결재란 칸 이름')]);
    expect(JSON.stringify(r)).not.toContain('숨은임시');
  });
});

test('주석 · 끝 · 문단 줄바꿈', () => {
  const r = parse('첫 줄\n둘째 줄\n\n※ 임시 주석\n끝.');
  expect(r.diagnostics).toEqual([]);
  expect(r.blocks).toEqual([
    { kind: 'paragraph', source: { file: 'f', line: 1 }, parts: [{ kind: 'text', text: '첫 줄\n둘째 줄' }] },
    { kind: 'note', source: { file: 'f', line: 4 }, parts: [{ kind: 'text', text: '임시 주석' }] },
    { kind: 'end', source: { file: 'f', line: 5 } }]);
});

test('두 자리 연도 날짜 줄(99. 3. 2.)은 목록이 아니라 문단', () => {
  const r = parse('99. 3. 2. 화재가 발생했다.\n00. 1. 5. 복구했다.');
  expect(r.diagnostics).toEqual([]);
  expect(r.blocks).toEqual([{ kind: 'paragraph', source: { file: 'f', line: 1 },
    parts: [{ kind: 'text', text: '99. 3. 2. 화재가 발생했다.\n00. 1. 5. 복구했다.' }] }]);
});
