import type { Diagnostic, Source } from '../../src/공통/문서데이터.ts';
import type { ParseResult, RawInline } from './구문.ts';

const isSpace = (c: string | undefined) => c !== undefined && /\s/u.test(c);

/** 여는 '{'에 짝이 되는 '}'의 위치. 없으면 -1. */
function matchBrace(cs: string[], open: number, to: number): number {
  let depth = 0;
  for (let i = open; i < to; i++) {
    if (cs[i] === '{') depth++;
    else if (cs[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/**
 * 글 조각 해석. 글자 단위(Array.from)로 왼쪽부터 읽으며 '**'·'{'·'█'·'[^'를 나눈다.
 * 여러 줄 글이면 진단은 여는 기호가 있는 줄을 가리킨다.
 */
export function parseInline(text: string, source: Source): ParseResult<RawInline[]> {
  const cs = Array.from(text);
  const diagnostics: Diagnostic[] = [];
  const lineAt = (pos: number) => {
    let line = source.line;
    for (let i = 0; i < pos; i++) if (cs[i] === '\n') line++;
    return line;
  };
  const fail = (pos: number, code: string, message: string) => diagnostics.push(
    { severity: '오류', code, source: { file: source.file, line: lineAt(pos) }, message });
  const str = (from: number, to: number) => cs.slice(from, to).join('');

  /** [from, to) 구간을 읽는다. inBold면 닫는 '**'에서 멈춘다. */
  function seq(from: number, to: number, inBold: boolean) {
    const parts: RawInline[] = [];
    let buffer = '';
    const flush = () => { if (buffer) parts.push({ kind: 'text', text: buffer }); buffer = ''; };
    let i = from;
    while (i < to) {
      const c = cs[i];
      if (c === '*' && cs[i + 1] === '*' && i + 1 < to) {
        flush();
        if (inBold) return { parts, next: i + 2, closed: true };
        const inner = seq(i + 2, to, true);
        if (!inner.closed) fail(i, 'UNCLOSED_INLINE', "'**'이 닫히지 않았습니다");
        parts.push({ kind: 'bold', parts: inner.parts });
        i = inner.next;
      } else if (c === '[' && cs[i + 1] === '^' && closeBracket(i + 2, to) > i + 2) {
        flush();
        const end = closeBracket(i + 2, to);
        parts.push({ kind: 'footnote', label: str(i + 2, end) });
        i = end + 1;
      } else if (c === '█') {
        flush();
        let j = i;
        while (j < to && cs[j] === '█') j++;
        parts.push({ kind: 'redaction', count: j - i });
        i = j;
      } else if (c === '{') {
        flush();
        const close = matchBrace(cs, i, to);
        const colon = cs.indexOf(':', i);
        if (close < 0) {
          // 알림 한 줄에 들어가도록 기호 이름은 첫 공백·줄바꿈에서 자른다.
          const head = colon >= 0 && colon < to ? str(i + 1, colon).trim().split(/\s/u)[0] : '';
          fail(i, 'UNCLOSED_INLINE', `'{${head}'이 닫히지 않았습니다`);
          i = to;
          break;
        }
        const piece = brace(i, close, colon >= 0 && colon < close ? colon : -1);
        if (piece) parts.push(piece);
        i = close + 1;
      } else {
        buffer += c;
        i++;
      }
    }
    flush();
    return { parts, next: to, closed: false };
  }

  /** 각주 '[^라벨]'의 닫는 ']' — 같은 줄 안에서 찾고, 라벨에 공백 · 괄호가 있으면 각주가 아니다. 없으면 -1. */
  function closeBracket(from: number, to: number): number {
    for (let j = from; j < to; j++) {
      if (cs[j] === ']') return j;
      if (cs[j] === '\n' || cs[j] === '[' || isSpace(cs[j])) return -1;
    }
    return -1;
  }

  /** '{'(open)…'}'(close) 하나를 해석한다. colon은 첫 ':'의 위치(없으면 -1). */
  function brace(open: number, close: number, colon: number): RawInline | undefined {
    const head = (colon < 0 ? str(open + 1, close) : str(open + 1, colon)).trim();
    const body = colon < 0 ? '' : str(colon + 1, close).trim();
    if (colon < 0 && head.startsWith('#')) {
      const name = head.slice(1).trim();
      if (!name) { fail(open, 'MARK_MALFORMED', "표식 이름이 비었습니다: '{#이름}'으로 적습니다"); return undefined; }
      return { kind: 'mark', name };
    }
    if (colon >= 0 && head === '전산') return variant(open, colon + 1, close);
    if (colon >= 0 && head === '검열') return { kind: 'blocked', count: Array.from(body).length };
    if (colon >= 0 && head === '가림') {
      fail(open, 'OLD_SYMBOL', "'{가림: …}'은 '{검열: …}'로 바뀌었습니다");
      return { kind: 'blocked', count: Array.from(body).length };
    }
    if (colon >= 0 && /^가림\s+비침=/u.test(head)) {
      fail(open, 'OLD_SYMBOL', "'{가림 비침=…}'은 '{검열 비침=…}'로 바뀌었습니다");
      return { kind: 'blocked', count: Array.from(body).length };
    }
    const translucent = colon >= 0 ? /^검열\s+비침=(.*)$/u.exec(head) : null;
    if (translucent) {
      const raw = translucent[1];
      const brightness = Number(raw);
      if (raw.trim() === '' || !Number.isFinite(brightness) || brightness < 0) {
        fail(open, 'INVALID_BRIGHTNESS', `비침 밝기는 0 이상의 숫자여야 합니다: '${raw}'`);
        return undefined;
      }
      return { kind: 'translucent', count: Array.from(body).length, brightness, text: body };
    }
    fail(open, 'UNKNOWN_SYMBOL', `모르는 기호입니다: {${head}}`);
    return undefined;
  }

  /** '{전산: A | 필름: B}' — 최상위의 '| 필름:'에서만 나눈다. */
  function variant(open: number, from: number, close: number): RawInline | undefined {
    let depth = 0;
    let bar = -1;
    let filmStart = -1;
    for (let i = from; i < close && bar < 0; i++) {
      if (cs[i] === '{') depth++;
      else if (cs[i] === '}') depth--;
      else if (cs[i] === '|' && depth === 0) {
        let j = i + 1;
        while (isSpace(cs[j])) j++;
        if (str(j, j + 3) === '필름:') { bar = i; filmStart = j + 3; }
      }
    }
    if (bar < 0) {
      fail(open, 'VARIANT_MALFORMED', "판 차이는 '{전산: … | 필름: …}' 형태여야 합니다");
      return undefined;
    }
    const trimmed = (a: number, b: number) => {
      while (a < b && isSpace(cs[a])) a++;
      while (b > a && isSpace(cs[b - 1])) b--;
      return seq(a, b, false).parts;
    };
    return { kind: 'variant', digital: trimmed(from, bar), film: trimmed(filmStart, close) };
  }

  const { parts } = seq(0, cs.length, false);
  return { value: parts, diagnostics };
}

/** 세로줄로 칸을 나눈다. '{…}' 안의 세로줄은 나누지 않는다. 앞뒤 공백은 지운다. */
export function splitTopLevel(text: string): string[] {
  const cells: string[] = [];
  let depth = 0;
  let current = '';
  for (const c of Array.from(text)) {
    if (c === '{') depth++;
    else if (c === '}' && depth > 0) depth--;
    if (c === '|' && depth === 0) { cells.push(current.trim()); current = ''; } else current += c;
  }
  cells.push(current.trim());
  return cells;
}

/** 표의 한 줄 '| 칸 | 칸 |'을 칸 문자열로 나눈다. */
export function splitCells(text: string, source: Source): ParseResult<string[]> {
  const line = text.trim();
  if (line.length < 2 || !line.startsWith('|') || !line.endsWith('|')) {
    return { diagnostics: [{ severity: '오류', code: 'TABLE_ROW_MALFORMED', source,
      message: "표의 줄은 '|'로 시작하고 '|'로 끝나야 합니다" }] };
  }
  return { value: splitTopLevel(line.slice(1, -1)), diagnostics: [] };
}
