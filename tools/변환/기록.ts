import type {
  Diagnostic, MemoPosition, Range, RecordMeta, Source,
} from '../../src/공통/문서데이터.ts';
import { filmForms } from '../../src/열람기/양식/목록.ts';
import type {
  ContentConfig, FrontMatter, ParseResult, ParsedRecord, RawBlock, RawFrame, RawInline, SourceFile,
} from './구문.ts';
import { parseInline, splitCells, splitTopLevel } from './인라인.ts';
import { readFrontMatter } from './입력.ts';

const MEMO_POSITIONS: readonly string[] = ['왼쪽위', '오른쪽위', '왼쪽아래', '오른쪽아래'];
const PRESERVATIONS: readonly string[] = ['전산', '전산+필름', '필름 전용'];
const UNICODE_ROMAN = Array.from('ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ');
const ASCII_ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const ITEM = /^([가나다라마바사아자차카타파하]\.|\(\d+\))\s+(.*)$/u;
const TABLE_RULE = /^\|(\s*:?-+:?\s*\|)+$/u;

/** '##' 제목 앞에 작가가 적은 로마 숫자(Ⅰ–Ⅻ 또는 I.–XII.)의 값. 없으면 null. */
function romanOf(title: string): number | null {
  const unicode = /^([Ⅰ-Ⅻ])\.?(?:\s|$)/u.exec(title);
  if (unicode) return UNICODE_ROMAN.indexOf(unicode[1]) + 1;
  const ascii = /^([IVX]+)\.(?:\s|$)/u.exec(title);
  const index = ascii ? ASCII_ROMAN.indexOf(ascii[1]) : -1;
  return index >= 0 ? index + 1 : null;
}

type Rows = { name: string; line: number; rows: { text: string; line: number }[] };
type Container =
  | { kind: 'blocks'; name: string; line: number; blocks: RawBlock[] }
  | ({ kind: 'approval' } & Rows)
  | ({ kind: 'attachment' } & Rows);

/** 본문 줄을 프레임·블록으로 나눈다. coverFields가 없으면(모르는 양식) 표지 칸을 거르지 않는다. */
export function parseBody(body: FrontMatter['body'], file: string, form: string) {
  const diagnostics: Diagnostic[] = [];
  const frames: RawFrame[] = [];
  const unframed: RawBlock[] = [];
  const stack: Container[] = [];
  const coverFields: readonly string[] | undefined =
    (filmForms as Record<string, { coverFields: readonly string[] }>)[form]?.coverFields;
  let frame: RawFrame | undefined;
  let paragraph: { lines: string[]; source: Source } | undefined;

  const src = (line: number): Source => ({ file, line });
  const fail = (line: number, code: string, message: string, severity: Diagnostic['severity'] = '오류') =>
    diagnostics.push({ severity, code, source: src(line), message });
  const inline = (text: string, line: number): RawInline[] => {
    const result = parseInline(text, src(line));
    diagnostics.push(...result.diagnostics);
    return result.value ?? [];
  };
  /** 글자만 받는 자리(도판 캡션, 결재란 칸 이름·날짜). 기호가 있으면 오류를 내고 원문을 남기지 않는다. */
  const plain = (text: string, line: number, slot: string): string => {
    const result = parseInline(text, src(line));
    if (result.diagnostics.length > 0) { diagnostics.push(...result.diagnostics); return ''; }
    const parts = result.value ?? [];
    if (parts.length === 0) return '';
    if (parts.length === 1 && parts[0].kind === 'text') return parts[0].text;
    fail(line, 'SYMBOL_IN_PLAIN_SLOT', `이 자리에는 기호를 쓸 수 없습니다: ${slot}`);
    return '';
  };
  const target =(): RawBlock[] => {
    const top = stack.at(-1);
    if (top?.kind === 'blocks') return top.blocks;
    return frame ? frame.blocks : unframed;
  };
  const flush = () => {
    if (!paragraph) return;
    const { lines, source } = paragraph;
    paragraph = undefined;
    target().push({ kind: 'paragraph', parts: inline(lines.join('\n'), source.line), source });
  };
  const push = (block: RawBlock) => { flush(); target().push(block); };

  function openFrame(text: string, line: number) {
    const m = /^@프레임\s+(\d+)(?:\s+(.*))?$/u.exec(text);
    if (!m) { fail(line, 'FRAME_MALFORMED', "'@프레임' 뒤에 프레임 번호가 필요합니다"); return; }
    const number = Number(m[1]);
    const rest = (m[2] ?? '').trim();
    const image = /^이미지=(.+)$/u.exec(rest);
    let kind: RawFrame['kind'] = '본문';
    if (rest === '표지') kind = '표지';
    else if (rest === '도판' || image) kind = '도판';
    else if (rest) fail(line, 'UNSUPPORTED_FRAME_KIND', `아직 지원하지 않는 프레임 종류입니다: ${rest}`);
    frame = { number, kind, source: src(line), blocks: [], cover: {} };
    if (image) {
      frame.fullImage = true;
      frame.blocks.push({ kind: 'image', src: image[1].trim(), caption: '', frame: number, source: src(line) });
    }
    frames.push(frame);
  }

  /** 별첨 자리: 안의 줄을 그대로 한 상자에 담는다(줄마다 줄바꿈). */
  function closeAttachment(c: Extract<Container, { kind: 'attachment' }>) {
    const parts = c.rows.length > 0 ? inline(c.rows.map((r) => r.text).join('\n'), c.rows[0].line) : [];
    push({ kind: 'attachment', parts, source: src(c.line) });
  }

  function closeApproval(c: Extract<Container, { kind: 'approval' }>) {
    if (c.rows.length !== 3) {
      fail(c.line, 'APPROVAL_ROWS', `결재란은 칸 이름·도장·날짜 3줄이어야 합니다(지금 ${c.rows.length}줄)`);
      return;
    }
    const [labels, stamps, dates] = c.rows.map((r) => splitTopLevel(r.text));
    const width = labels.length;
    const bad = c.rows.filter((r, i) => [labels, stamps, dates][i].length !== width);
    for (const r of bad) {
      fail(r.line, 'APPROVAL_COLUMN_MISMATCH',
        `결재란의 칸 수가 첫 줄과 다릅니다(첫 줄 ${width}칸, 이 줄 ${splitTopLevel(r.text).length}칸)`);
    }
    if (bad.length > 0) return;
    push({ kind: 'approval', source: src(c.line), columns: labels.map((label, i) =>
      ({ label: plain(label, c.rows[0].line, '결재란 칸 이름'), stamp: inline(stamps[i], c.rows[1].line),
        date: plain(dates[i], c.rows[2].line, '결재란 날짜') })) });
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
    push({ kind: rest.length ? 'negativeMemo' : 'memo', position: position as MemoPosition, parts,
      source: src(line) });
  }

  const cells = (text: string, line: number): RawInline[][] => {
    const result = splitCells(text, src(line));
    diagnostics.push(...result.diagnostics);
    return (result.value ?? []).map((cell) => inline(cell, line));
  };

  for (let k = 0; k < body.length; k++) {
    const { line } = body[k];
    const t = body[k].text.trim();
    const top = stack.at(-1);

    if (/^@프레임(?:\s|$)/u.test(t)) {
      if (stack.length > 0) { fail(line, 'FRAME_IN_CONTAINER', "':::' 안에서는 @프레임을 쓸 수 없습니다"); continue; }
      flush();
      openFrame(t, line);
      continue;
    }
    if (top?.kind === 'approval' || top?.kind === 'attachment') {
      if (t !== ':::') { if (t) top.rows.push({ text: t, line }); continue; }
      stack.pop();
      if (top.kind === 'approval') closeApproval(top); else closeAttachment(top);
      continue;
    }
    if (t === '') { flush(); continue; }
    if (frame?.fullImage) {
      fail(line, 'FULL_IMAGE_FRAME_CONTENT', '통째 이미지 프레임에는 다른 본문을 넣을 수 없습니다');
      continue;
    }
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
          blocks: [] as RawBlock[], source: src(line) };
        target().push(block);
        stack.push({ kind: 'blocks', name, line, blocks: block.blocks });
      } else if (name === '결재란' || name === '별첨') {
        stack.push({ kind: name === '결재란' ? 'approval' : 'attachment', name, line, rows: [] });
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
      else if (marks.length === 2) push({ kind: 'chapter', parts: inline(text, line), roman: romanOf(text), source });
      else if (marks.length === 3) push({ kind: 'subheading', parts: inline(text, line), source });
      else { flush(); fail(line, 'UNKNOWN_SYMBOL', `모르는 기호입니다: ${marks}`); }
      continue;
    }
    if (/^!메모(?:\s|$)/u.test(t)) { flush(); memo(t, line); continue; }
    if (t.startsWith('![')) {
      const image = /^!\[(.*)\]\((.+)\)$/u.exec(t);
      if (image) {
        push({ kind: 'image', src: image[2].trim(), caption: plain(image[1].trim(), line, '도판 캡션'),
          source: src(line) });
      }
      else { flush(); fail(line, 'IMAGE_MALFORMED', "도판은 '![캡션](경로)' 형태여야 합니다"); }
      continue;
    }
    if (/^(?:@\S|!\p{L})/u.test(t)) {
      flush();
      fail(line, 'UNKNOWN_SYMBOL', `모르는 기호입니다: ${t.split(/\s/u)[0]}`);
      continue;
    }
    if (t === '[데이터 말소]') { push({ kind: 'deletion', source: src(line) }); continue; }
    if (t === '끝.') { push({ kind: 'end', source: src(line) }); continue; }
    if (t.startsWith('※ ')) { push({ kind: 'note', parts: inline(t.slice(2).trim(), line), source: src(line) }); continue; }
    const cover = frame?.kind === '표지' && stack.length === 0 ? /^([^\s:|]+):\s*(.*)$/u.exec(t) : null;
    if (frame && cover) {
      flush();
      const [, key, value] = cover;
      if (coverFields && !coverFields.includes(key)) {
        fail(line, 'UNKNOWN_COVER_FIELD', `양식 '${form}'이 쓰지 않는 표지 칸입니다: ${key}`, '경고');
      } else {
        frame.cover[key] = inline(value, line);
      }
      continue;
    }
    const item = ITEM.exec(t);
    if (item) { push({ kind: 'item', label: item[1], parts: inline(item[2], line), source: src(line) }); continue; }
    if (t.startsWith('|') && TABLE_RULE.test(body[k + 1]?.text.trim() ?? '')) {
      flush();
      const header = cells(t, line);
      const rows = [header];
      k++; // 구분선. `:---:`는 가운데 정렬 칸이다.
      const rule = body[k].text.trim().slice(1, -1).split('|').map((c) => /^:-+:$/u.test(c.trim()));
      const center = rule.some(Boolean) ? header.map((_, i) => rule[i] ?? false) : undefined;
      while (k + 1 < body.length && body[k + 1].text.trim().startsWith('|')) {
        k++;
        const row = cells(body[k].text, body[k].line);
        if (row.length !== header.length) {
          fail(body[k].line, 'TABLE_COLUMN_MISMATCH',
            `표의 칸 수가 첫 줄과 다릅니다(첫 줄 ${header.length}칸, 이 줄 ${row.length}칸)`);
        }
        rows.push(row);
      }
      target().push({ kind: 'table', rows, ...(center ? { center } : {}), source: src(line) });
      continue;
    }
    if (paragraph) paragraph.lines.push(t);
    else paragraph = { lines: [t], source: src(line) };
  }
  flush();
  for (const c of stack) fail(c.line, 'UNCLOSED_CONTAINER', `'::: ${c.name}'이 닫히지 않았습니다`);
  return { frames, unframed, diagnostics };
}

/** 문서 정보 → RecordMeta. 필수 칸·설정 값 검사는 작업 4(validateRecords)가 fields로 한다. */
function parseMeta(fields: FrontMatter['fields'], frames: RawFrame[], form: string,
  diagnostics: Diagnostic[]): RecordMeta {
  const has = (key: string) => fields[key] !== undefined && fields[key].value != null;
  const value = (key: string) => fields[key]?.value;
  const fail = (key: string, code: string, message: string) =>
    diagnostics.push({ severity: '오류', code, source: fields[key].source, message });
  const text = (key: string) => {
    const v = value(key);
    return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
  };
  const range = (key: string): Range | undefined => {
    if (!has(key)) return undefined;
    const v = value(key);
    const m = typeof v === 'string' ? /^(\d+)\s*-\s*(\d+)$/u.exec(v.trim()) : null;
    if (!m) {
      fail(key, 'RANGE_INVALID', `'${key}'은 '2333-2339'처럼 첫 번호와 끝 번호로 적어야 합니다`);
      return undefined;
    }
    return [Number(m[1]), Number(m[2])];
  };

  // 필름 유무는 보존값보다 먼저 판단한다(필름 문서의 보존 누락을 '전산'으로 가리지 않음).
  const hasFilm = has('릴') || has('프레임') || frames.length > 0;
  const preservation = PRESERVATIONS.includes(text('보존'))
    ? text('보존') as RecordMeta['preservation'] : hasFilm ? '전산+필름' : '전산';
  const frameRange = range('프레임');
  const transcribed = range('전산입력');
  const window = range('열람구간');

  let start: RecordMeta['start'] = null;
  if (hasFilm || has('열람기')) {
    start = { view: '프레임', frame: frameRange?.[0] ?? frames[0]?.number ?? 0 };
    const viewer = value('열람기');
    if (viewer == null) {
      // 비우면 기본값
    } else if (typeof viewer !== 'object' || Array.isArray(viewer)) {
      fail('열람기', 'VIEWER_INVALID', "'열람기'는 '보기'·'시작프레임'을 가진 항목이어야 합니다");
    } else {
      const v = viewer as Record<string, unknown>;
      for (const key of Object.keys(v).filter((k) => k !== '보기' && k !== '시작프레임')) {
        fail('열람기', 'VIEWER_KEY_UNKNOWN', `'열람기'에 모르는 칸이 있습니다: ${key}`);
      }
      if ('보기' in v) {
        if (v.보기 === '프레임' || v.보기 === '필름') start.view = v.보기;
        else fail('열람기', 'VIEWER_VIEW_INVALID', `'열람기.보기'는 '프레임' 또는 '필름'이어야 합니다: ${String(v.보기)}`);
      }
      if ('시작프레임' in v) {
        if (Number.isInteger(v.시작프레임)) start.frame = v.시작프레임 as number;
        else fail('열람기', 'VIEWER_FRAME_INVALID', `'열람기.시작프레임'은 정수여야 합니다: ${String(v.시작프레임)}`);
      }
    }
  }

  let related: string[] = [];
  const rel = value('관련');
  if (typeof rel === 'string') related = [rel];
  else if (Array.isArray(rel) && rel.every((r) => typeof r === 'string')) related = rel as string[];
  else if (rel != null) fail('관련', 'RELATED_INVALID', "'관련'은 문서번호 목록이어야 합니다");

  const meta: RecordMeta = {
    id: text('문서번호'), title: text('제목'), category: text('분류'),
    registeredAt: text('등록일'), pattern: text('패턴'), preservation, start, related,
  };
  if (has('상태')) meta.status = text('상태');
  if (has('릴')) meta.reel = text('릴');
  if (frameRange) meta.frames = frameRange;
  if (transcribed) meta.transcribed = transcribed;
  if (window) meta.window = window;
  if (hasFilm || has('양식')) meta.form = form;
  return meta;
}

export function parseRecord(file: SourceFile, config: ContentConfig): ParseResult<ParsedRecord> {
  const front = readFrontMatter(file);
  if (!front.value) return { diagnostics: front.diagnostics };
  const { fields, body } = front.value;
  const named = fields['양식']?.value;
  const form = typeof named === 'string' && named !== '' ? named : config.forms.default;
  const parsed = parseBody(body, file.path, form);
  const diagnostics = [...parsed.diagnostics];
  const meta = parseMeta(fields, parsed.frames, form, diagnostics);
  return {
    value: { meta, source: { file: file.path, line: 1 }, frames: parsed.frames,
      unframed: parsed.unframed, fields },
    diagnostics,
  };
}
