// 본문 블록 해석(12/12, 명세 3절). 옛 기록.ts의 parseBody를 바탕으로 고쳤다 — 기록.ts는 작업 12에서 지운다.
import type { Diagnostic, MemoPosition, Source } from '../../src/공통/문서데이터.ts';
import type { BodyBlock, BodyListItem, RawInline } from './구문.ts';
import { parseInline, splitCells, splitTopLevel } from './인라인.ts';

type Row = { text: string; line: number };

const MEMO_POSITIONS: readonly string[] = ['왼쪽위', '오른쪽위', '왼쪽아래', '오른쪽아래'];
const 가나다 = '가나다라마바사아자차카타파하';
const LIST = new RegExp(`^\\s*(\\d{1,2}\\.|[${가나다}]\\.|\\(\\d{1,2}\\)|\\([${가나다}]\\))\\s+(.*)$`, 'u');
/** 두 자리 연도 날짜 줄('99. 3. 2. …')은 목록이 아니다(1999~2001년 문서에 흔함). */
const DATE_LINE = /^\s*\d{1,2}\.\s+\d{1,2}\.(?:\s|$)/u;
const isListLine = (text: string) => LIST.test(text) && !DATE_LINE.test(text);
const LIST_FORM = new RegExp(`^\\s*(?:\\d{1,2}|[${가나다}])\\)\\s`, 'u');
const TABLE_RULE = /^\|(\s*:?-+:?\s*\|)+$/u;
const CAPTION = /^표:\s*(.*)$/u;
const ROW_BOXES = ['결재란', '별첨', '보기', '조문', '연혁', '지침', '검열'] as const;

/** 표지 꼴로 정한 깊이: 1. → 0, 가. → 1, (1) → 2, (가) → 3. 들여쓰기는 보지 않는다. */
function depthOf(marker: string): number {
  const paren = marker.startsWith('(');
  const digit = /\d/u.test(marker);
  return (paren ? 2 : 0) + (digit ? 0 : 1);
}
const isContinuation = (text: string) => /^\s{2,}\S/u.test(text) && !isListLine(text) && !text.trim().startsWith(':::');

type Container =
  | { kind: 'blocks'; name: string; line: number; blocks: BodyBlock[] }
  | { kind: 'rows'; name: (typeof ROW_BOXES)[number]; line: number; rows: Row[] };

/** 본문 줄을 블록으로 나눈다. */
export function parseBody(body: Row[], file: string): { blocks: BodyBlock[]; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const blocks: BodyBlock[] = [];
  const stack: Container[] = [];
  let paragraph: { lines: string[]; source: Source } | undefined;
  let transcribedEnd = false;

  const src = (line: number): Source => ({ file, line });
  const fail = (line: number, code: string, message: string) =>
    diagnostics.push({ severity: '오류', code, source: src(line), message });
  const inline = (text: string, line: number): RawInline[] => {
    const result = parseInline(text, src(line));
    diagnostics.push(...result.diagnostics);
    return result.value ?? [];
  };
  /** 글자만 받는 자리(결재란 칸 이름·날짜). 기호가 있으면 오류를 내고 원문을 남기지 않는다. */
  const plain = (text: string, line: number, slot: string): string => {
    const result = parseInline(text, src(line));
    if (result.diagnostics.length > 0) { diagnostics.push(...result.diagnostics); return ''; }
    const parts = result.value ?? [];
    if (parts.length === 0) return '';
    if (parts.length === 1 && parts[0].kind === 'text') return parts[0].text;
    fail(line, 'SYMBOL_IN_PLAIN_SLOT', `이 자리에는 기호를 쓸 수 없습니다: ${slot}`);
    return '';
  };
  const target = (): BodyBlock[] => {
    const top = stack.at(-1);
    return top?.kind === 'blocks' ? top.blocks : blocks;
  };
  const flush = () => {
    if (!paragraph) return;
    const { lines, source } = paragraph;
    paragraph = undefined;
    target().push({ kind: 'paragraph', parts: inline(lines.join('\n'), source.line), source });
  };
  const push = (block: BodyBlock) => { flush(); target().push(block); };

  /** rows[k]부터 목록을 읽는다. 빈 줄은 건너뛰고, 목록 줄도 들여 쓴 이어지는 줄도 아닌 줄에서 멈춘다. */
  function readList(rows: Row[], k: number): { items: BodyListItem[]; next: number } {
    const items: BodyListItem[] = [];
    const texts = new Map<BodyListItem, string[]>();
    const path: BodyListItem[] = [];
    let previous = 0;
    let last: BodyListItem | undefined;
    let i = k;
    for (; i < rows.length; i++) {
      const { text, line } = rows[i];
      if (text.trim() === '') {
        let j = i + 1;
        while (j < rows.length && rows[j].text.trim() === '') j++;
        if (j < rows.length && (isListLine(rows[j].text) || isContinuation(rows[j].text))) { i = j - 1; continue; }
        break;
      }
      const m = isListLine(text) ? LIST.exec(text) : null;
      if (!m) {
        if (last && isContinuation(text)) { texts.get(last)!.push(text.trim()); continue; }
        break;
      }
      const depth = depthOf(m[1]);
      if (depth > previous + 1) {
        fail(line, 'LIST_DEPTH_SKIP', "목록 단계를 건너뛰었습니다 — '1.' 아래는 '가.', '가.' 아래는 '(1)', '(1)' 아래는 '(가)'입니다");
      }
      previous = depth;
      const item: BodyListItem = { depth, marker: m[1], parts: [], children: [], source: src(line) };
      texts.set(item, [m[2].trim()]);
      while (path.length > 0 && path.at(-1)!.depth >= depth) path.pop();
      (path.at(-1)?.children ?? items).push(item);
      path.push(item);
      last = item;
    }
    for (const [item, lines] of texts) item.parts = inline(lines.join('\n'), item.source.line);
    return { items, next: i };
  }

  const cells = (text: string, line: number): RawInline[][] => {
    const result = splitCells(text, src(line));
    diagnostics.push(...result.diagnostics);
    return (result.value ?? []).map((cell) => inline(cell, line));
  };
  const isTableAt = (rows: Row[], k: number) =>
    rows[k].text.trim().startsWith('|') && TABLE_RULE.test(rows[k + 1]?.text.trim() ?? '');

  /** rows[k]가 표 첫 줄이고 rows[k+1]이 구분선일 때 표를 읽는다. `:---:`는 가운데 정렬 칸이다. */
  function readTable(rows: Row[], k: number): { rows: RawInline[][][]; center?: boolean[]; next: number } {
    const header = cells(rows[k].text, rows[k].line);
    const table = [header];
    const rule = rows[k + 1].text.trim().slice(1, -1).split('|').map((c) => /^:-+:$/u.test(c.trim()));
    const center = rule.some(Boolean) ? header.map((_, i) => rule[i] ?? false) : undefined;
    let i = k + 2;
    for (; i < rows.length && rows[i].text.trim().startsWith('|'); i++) {
      const row = cells(rows[i].text, rows[i].line);
      if (row.length !== header.length) {
        fail(rows[i].line, 'TABLE_COLUMN_MISMATCH',
          `표의 칸 수가 첫 줄과 다릅니다(첫 줄 ${header.length}칸, 이 줄 ${row.length}칸)`);
      }
      table.push(row);
    }
    return { rows: table, ...(center ? { center } : {}), next: i };
  }

  function closeApproval(c: Extract<Container, { kind: 'rows' }>) {
    if (c.rows.length !== 3) {
      fail(c.line, 'APPROVAL_ROWS', `결재란은 칸 이름·도장·날짜 3줄이어야 합니다(지금 ${c.rows.length}줄)`);
      return;
    }
    const [labels, stamps, dates] = c.rows.map((r) => splitTopLevel(r.text.trim()));
    const width = labels.length;
    const bad = c.rows.filter((r, i) => [labels, stamps, dates][i].length !== width);
    for (const r of bad) {
      fail(r.line, 'APPROVAL_COLUMN_MISMATCH',
        `결재란의 칸 수가 첫 줄과 다릅니다(첫 줄 ${width}칸, 이 줄 ${splitTopLevel(r.text.trim()).length}칸)`);
    }
    if (bad.length > 0) return;
    push({ kind: 'approval', source: src(c.line), columns: labels.map((label, i) =>
      ({ label: plain(label, c.rows[0].line, '결재란 칸 이름'), stamp: inline(stamps[i], c.rows[1].line),
        date: plain(dates[i], c.rows[2].line, '결재란 날짜') })) });
  }

  function closeHistory(c: Extract<Container, { kind: 'rows' }>) {
    const rows: { year?: RawInline[]; parts: RawInline[] }[] = [];
    for (const r of c.rows) {
      const cols = splitTopLevel(r.text.trim());
      const year = cols[0] === '' ? undefined : inline(cols[0], r.line);
      const yearOk = year === undefined || (year.length === 1 &&
        ((year[0].kind === 'text' && /^\d{4}$/u.test(year[0].text)) || year[0].kind === 'blocked' || year[0].kind === 'redaction'));
      if (cols.length !== 2 || !yearOk) {
        fail(r.line, 'HISTORY_ROW', "연혁 줄은 '1975 | 내용' 또는 '| 내용'으로 적습니다 — 해는 네 자리 숫자나 '{검열: …}'");
        continue;
      }
      rows.push({ ...(year ? { year } : {}), parts: inline(cols[1], r.line) });
    }
    push({ kind: 'history', rows, source: src(c.line) });
  }

  function closeGuideline(c: Extract<Container, { kind: 'rows' }>) {
    const rows = c.rows;
    let i = 0;
    let title: RawInline[] | undefined;
    let table: RawInline[][][] | undefined;
    const clauses: BodyListItem[] = [];
    const heading = rows[0] && /^표제:\s*(.*)$/u.exec(rows[0].text.trim());
    if (heading) { title = inline(heading[1], rows[0].line); i = 1; }
    if (i < rows.length && isTableAt(rows, i)) { const t = readTable(rows, i); table = t.rows; i = t.next; }
    while (i < rows.length) {
      if (isListLine(rows[i].text)) { const l = readList(rows, i); clauses.push(...l.items); i = l.next; continue; }
      fail(rows[i].line, 'GUIDELINE_CONTENT', "'::: 지침' 안에는 '표제:' 줄 · 표 하나 · 목록만 쓸 수 있습니다");
      i++;
    }
    push({ kind: 'guideline', ...(title ? { title } : {}), ...(table ? { table } : {}), clauses, source: src(c.line) });
  }

  function closeRows(c: Extract<Container, { kind: 'rows' }>) {
    const source = src(c.line);
    switch (c.name) {
      case '결재란': closeApproval(c); return;
      case '별첨':
        push({ kind: 'attachment', parts: c.rows.length > 0 ? inline(c.rows.map((r) => r.text.trim()).join('\n'), c.rows[0].line) : [], source });
        return;
      case '보기': case '조문':
        push({ kind: 'box', box: c.name, lines: c.rows.map((r) => inline(r.text.trim(), r.line)), source });
        return;
      case '연혁': closeHistory(c); return;
      case '지침': closeGuideline(c); return;
      case '검열':   // 원문은 버리고 줄마다 글자 수만 남긴다
        push({ kind: 'censorBlock', counts: c.rows.map((r) => Array.from(r.text.trim()).length), source });
        return;
    }
  }

  function memo(text: string, line: number) {
    const bar = text.indexOf('|');
    const [position, ...rest] = bar < 0 ? [] : text.slice('!메모'.length, bar).trim().split(/\s+/u);
    if (!position || rest.length > 1 || (rest.length === 1 && rest[0] !== '음화')) {
      fail(line, 'MEMO_MALFORMED', "메모는 '!메모 위치 [음화] | 문구' 형태여야 합니다");
      return;
    }
    if (!MEMO_POSITIONS.includes(position)) {
      fail(line, 'UNKNOWN_MEMO_POSITION', `모르는 메모 위치입니다: ${position}`);
      return;
    }
    const parts = inline(text.slice(bar + 1).trim(), line);
    push({ kind: rest.length ? 'negativeMemo' : 'memo', position: position as MemoPosition, parts, source: src(line) });
  }

  /** '@' 줄: 쪽 나눔 · 전산 입력 끝. */
  function at(t: string, line: number) {
    if (t === '@새쪽') { push({ kind: 'pageBreak', source: src(line) }); return; }
    if (t === '@전산 입력 끝') {
      if (transcribedEnd) { flush(); fail(line, 'DUPLICATE_TRANSCRIBED_END', "'@전산 입력 끝'은 한 문서에 한 번만 씁니다"); return; }
      transcribedEnd = true;
      push({ kind: 'transcribedEnd', source: src(line) });
      return;
    }
    if (/^@프레임(?:\s|$)/u.test(t)) {
      flush();
      const m = /^@프레임\s+(\d+)(?:\s+(.*))?$/u.exec(t);
      if (!m) { fail(line, 'FRAME_MALFORMED', "'@프레임' 뒤에 프레임 번호가 필요합니다"); return; }
      const rest = (m[2] ?? '').trim();
      const image = /^이미지=(.+)$/u.exec(rest);
      if (rest === '표지') fail(line, 'OLD_SYMBOL', "'@프레임 … 표지'는 없어졌습니다 — 표지 · 앞부분은 도구가 만듭니다");
      else if (rest && !image) fail(line, 'UNSUPPORTED_FRAME_KIND', `아직 지원하지 않는 프레임 종류입니다: ${rest}`);
      else push({ kind: 'pageBreak', frame: Number(m[1]), ...(image ? { image: image[1].trim() } : {}), source: src(line) });
      return;
    }
    flush();
    fail(line, 'UNKNOWN_SYMBOL', `모르는 기호입니다: ${t.split(/\s/u)[0]}`);
  }

  for (let k = 0; k < body.length; k++) {
    const { line } = body[k];
    const t = body[k].text.trim();
    const top = stack.at(-1);

    if (t.startsWith('@') && stack.length > 0) {
      fail(line, 'FRAME_IN_CONTAINER', "':::' 안에서는 '@' 줄(쪽 나눔 · 전산 입력 끝)을 쓸 수 없습니다");
      continue;
    }
    if (top?.kind === 'rows') {
      if (t !== ':::') { if (t) top.rows.push(body[k]); continue; }
      stack.pop();
      closeRows(top);
      continue;
    }
    if (t === '') { flush(); continue; }
    if (t === ':::') {
      flush();
      if (stack.length === 0) fail(line, 'UNOPENED_CONTAINER', "여는 ':::' 없이 닫는 ':::'가 있습니다");
      else stack.pop();
      continue;
    }
    const container = /^:::\s*(.*)$/u.exec(t);
    if (container) {
      flush();
      const name = container[1].trim();
      if (name === '필름만' || name === '전산만') {
        const block = { kind: 'only' as const, channel: name === '필름만' ? '필름' as const : '전산' as const,
          blocks: [] as BodyBlock[], source: src(line) };
        target().push(block);
        stack.push({ kind: 'blocks', name, line, blocks: block.blocks });
      } else if ((ROW_BOXES as readonly string[]).includes(name)) {
        stack.push({ kind: 'rows', name: name as (typeof ROW_BOXES)[number], line, rows: [] });
      } else {
        fail(line, 'UNKNOWN_CONTAINER', `모르는 ':::' 종류입니다: ${name}`);
        stack.push({ kind: 'blocks', name, line, blocks: [] }); // 짝이 되는 ':::'까지의 내용은 버린다
      }
      continue;
    }
    const heading = /^(#+)\s+(.*)$/u.exec(t);
    if (heading) {
      const [, marks, text] = heading;
      const source = src(line);
      if (marks.length === 1) push({ kind: 'title', parts: inline(text, line), source });
      else if (marks.length <= 3) push({ kind: 'heading', level: marks.length as 2 | 3, parts: inline(text, line), source });
      else { flush(); fail(line, 'UNKNOWN_SYMBOL', `모르는 기호입니다: ${marks}`); }
      continue;
    }
    if (t.startsWith('@')) { at(t, line); continue; }
    if (/^!메모(?:\s|$)/u.test(t)) { flush(); memo(t, line); continue; }
    if (t.startsWith('![')) {
      flush();
      const image = /^!\[(.*)\]\((.+)\)$/u.exec(t);
      if (!image) { fail(line, 'IMAGE_MALFORMED', "도판은 '![사진: 설명](경로)' 형태여야 합니다"); continue; }
      const figure = /^(사진|그림):\s*(.*)$/u.exec(image[1].trim());
      if (!figure) { fail(line, 'OLD_SYMBOL', "도판 설명 앞에 '사진:' 또는 '그림:'을 적어야 합니다"); continue; }
      push({ kind: 'image', src: image[2].trim(), figure: figure[1] as '사진' | '그림',
        caption: inline(figure[2], line), source: src(line) });
      continue;
    }
    if (/^!\p{L}/u.test(t)) { flush(); fail(line, 'UNKNOWN_SYMBOL', `모르는 기호입니다: ${t.split(/\s/u)[0]}`); continue; }
    if (t === '[데이터 말소]') {
      flush();
      fail(line, 'OLD_SYMBOL', "'[데이터 말소]'는 없어졌습니다 — 여러 줄 검열은 '::: 검열' … ':::'");
      continue;
    }
    const footnote = /^\[\^([^\]\s]+)\]:\s*(.*)$/u.exec(t);
    if (footnote) { push({ kind: 'footnoteDef', label: footnote[1], parts: inline(footnote[2], line), source: src(line) }); continue; }
    if (t === '끝.') { push({ kind: 'end', source: src(line) }); continue; }
    if (t.startsWith('※ ')) { push({ kind: 'note', parts: inline(t.slice(2).trim(), line), source: src(line) }); continue; }
    if (CAPTION.test(t)) { flush(); fail(line, 'TABLE_CAPTION_ORPHAN', "'표:' 줄은 표 바로 아래에 붙여 씁니다"); continue; }
    if (LIST_FORM.test(body[k].text)) {
      flush();
      fail(line, 'LIST_MARKER_FORM', "목록은 '1.' '가.' '(1)' '(가)'로 적습니다 — '1)' '가)'는 화면이 붙이는 표지입니다");
      continue;
    }
    if (isListLine(body[k].text)) {
      flush();
      const list = readList(body, k);
      target().push({ kind: 'list', items: list.items, source: src(line) });
      k = list.next - 1;
      continue;
    }
    if (t.startsWith('>')) {
      flush();
      const paragraphs: string[][] = [[]];
      const quoteLines: Row[] = [];
      while (k < body.length && body[k].text.trim().startsWith('>')) { quoteLines.push(body[k]); k++; }
      k--;
      let from: RawInline[] | undefined;
      const lastText = quoteLines.at(-1)!.text.trim().replace(/^>\s?/u, '');
      const by = /^(?:—|--)\s*(.+)$/u.exec(lastText);
      if (by) { from = inline(by[1], quoteLines.at(-1)!.line); quoteLines.pop(); }
      const starts: number[] = [];   // 문단마다 첫 줄 번호(오류 위치)
      for (const q of quoteLines) {
        const text = q.text.trim().replace(/^>\s?/u, '').trim();
        if (text === '') { if (paragraphs.at(-1)!.length > 0) paragraphs.push([]); continue; }
        if (paragraphs.at(-1)!.length === 0) starts.push(q.line);
        paragraphs.at(-1)!.push(text);
      }
      if (paragraphs.at(-1)!.length === 0) paragraphs.pop();
      push({ kind: 'quote', paragraphs: paragraphs.map((p, i) => inline(p.join('\n'), starts[i])),
        ...(from ? { from } : {}), source: src(line) });
      continue;
    }
    if (isTableAt(body, k)) {
      flush();
      const table = readTable(body, k);
      k = table.next - 1;
      const caption = CAPTION.exec(body[k + 1]?.text.trim() ?? '');
      if (caption) k++;
      target().push({ kind: 'table', rows: table.rows, ...(table.center ? { center: table.center } : {}),
        ...(caption ? { caption: inline(caption[1], body[k].line) } : {}), source: src(line) });
      continue;
    }
    if (paragraph) paragraph.lines.push(t);
    else paragraph = { lines: [t], source: src(line) };
  }
  flush();
  for (const c of stack) fail(c.line, 'UNCLOSED_CONTAINER', `'::: ${c.name}'이 닫히지 않았습니다`);
  return { blocks, diagnostics };
}
