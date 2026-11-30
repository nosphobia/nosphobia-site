import type { Diagnostic, Range, ReelData, Source } from '../../src/공통/문서데이터.ts';
import type { ParseResult, ParsedReel, RawFrame, SourceFile } from './구문.ts';
import { parseBody } from './기록.ts';
import { readFrontMatter } from './입력.ts';

/** 범위 계산의 공통 규칙: 양 끝을 포함한다. */
export const contains = ([start, end]: Range, n: number) => start <= n && n <= end;
export const frameCount = ([start, end]: Range) => end - start + 1;

export function reelFrameStatus(reel: ParsedReel, number: number): ReelData['frames'][number]['status'] {
  const entry = reel.index.find((row) => contains(row.range, number));
  return entry === undefined ? '미색인' : entry.censored ? '가림판' : '색인';
}

type Section =
  | { kind: 'index' | 'brightness' | 'skip' }
  | { kind: 'unindexed'; number: number; source: Source; lines: { text: string; line: number }[] };

export function parseReel(file: SourceFile): ParseResult<ParsedReel> {
  const front = readFrontMatter(file);
  if (!front.value) return { diagnostics: front.diagnostics };
  const { fields, body } = front.value;
  const diagnostics: Diagnostic[] = [];
  const src = (line: number): Source => ({ file: file.path, line });
  const fail = (line: number, code: string, message: string) =>
    diagnostics.push({ severity: '오류', code, source: src(line), message });

  const text = (key: string): string => {
    const v = fields[key]?.value;
    if (v == null || v === '') { fail(1, 'MISSING_FIELD', `릴 정보에 '${key}' 칸이 없습니다`); return ''; }
    return String(v);
  };
  const id = text('릴');
  const gauge = text('규격');
  const shotOn = text('촬영일');
  const operator = text('촬영자');
  const checker = text('확인자');
  let total = 0;
  const rawTotal = fields['총프레임'];
  if (rawTotal === undefined || rawTotal.value == null) {
    fail(1, 'MISSING_FIELD', "릴 정보에 '총프레임' 칸이 없습니다");
  } else if (typeof rawTotal.value === 'number' && Number.isInteger(rawTotal.value) && rawTotal.value > 0) {
    total = rawTotal.value;
  } else {
    fail(rawTotal.source.line, 'TOTAL_INVALID',
      `'총프레임'은 1 이상의 정수여야 합니다: ${String(rawTotal.value)}`);
  }

  const index: ParsedReel['index'] = [];
  const unindexed: RawFrame[] = [];
  const brightness: ParsedReel['brightness'] = [];
  let section: Section | undefined;
  const closeSection = () => {
    if (section?.kind !== 'unindexed') return;
    const parsed = parseBody(section.lines, file.path, '');
    diagnostics.push(...parsed.diagnostics);
    for (const f of parsed.frames) {
      fail(f.source.line, 'UNINDEXED_NESTED_FRAME', "미색인 구역 안에서는 '@프레임'을 쓸 수 없습니다");
    }
    unindexed.push({ number: section.number, kind: '본문', source: section.source,
      blocks: parsed.unframed, cover: {} });
  };

  for (const row of body) {
    const t = row.text.trim();
    const unindexedHead = /^##\s+미색인\s+(\d+)$/u.exec(t);
    if (t === '## 색인' || t === '## 가림판 아래 광도') {
      closeSection();
      section = { kind: t === '## 색인' ? 'index' : 'brightness' };
    } else if (unindexedHead) {
      closeSection();
      section = { kind: 'unindexed', number: Number(unindexedHead[1]), source: src(row.line), lines: [] };
    } else if (/^##\s+미색인(?:\s|$)/u.test(t)) {
      closeSection();
      section = { kind: 'skip' };
      fail(row.line, 'REEL_SECTION_MALFORMED', "미색인 구역은 '## 미색인 2345'처럼 프레임 번호를 붙여야 합니다");
    } else if (section?.kind === 'unindexed') {
      section.lines.push(row);
    } else if (t === '') {
      continue;
    } else if (section === undefined) {
      fail(row.line, 'REEL_STRAY_TEXT', "구역('## 색인' 등) 밖에 내용이 있습니다");
    } else if (section.kind === 'index') {
      const cols = t.split('|').map((c) => c.trim());
      const range = /^(\d+)\s*-\s*(\d+)$/u.exec(cols[0]);
      const censored = cols.length === 3 && cols[2] === '검열';
      if (!range || !cols[1] || cols.length < 2 || cols.length > 3 || (cols.length === 3 && !censored)) {
        fail(row.line, 'INDEX_ROW_MALFORMED',
          "색인 줄은 '2333-2339 | DOC-1-1' 또는 '2301-2332 | DOC-0-9 | 검열' 형태여야 합니다");
      } else {
        index.push({ range: [Number(range[1]), Number(range[2])], documentId: cols[1], censored,
          source: src(row.line) });
      }
    } else if (section.kind === 'brightness') {
      const m = /^(\d+)\s*\|\s*(\d+(?:\.\d+)?)$/u.exec(t);
      if (m) brightness.push({ frame: Number(m[1]), value: Number(m[2]), source: src(row.line) });
      else fail(row.line, 'BRIGHTNESS_ROW_MALFORMED', "광도 줄은 '2340 | 3' 형태여야 합니다");
    }
  }
  closeSection();

  return {
    value: { meta: { id, gauge, total, shotOn, operator, checker, source: src(1) }, index, unindexed, brightness },
    diagnostics,
  };
}
