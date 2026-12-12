// 원고 머리 — 맨 위 `---` 문서 정보는 선택(명세 2-3). 작가 메모 `<!-- -->`는 먼저 지운다(줄 번호는 그대로).
import { isMap, isNode, isScalar } from 'yaml';
import type { Diagnostic, Source } from '../../src/공통/문서데이터.ts';
import type { ParseResult, SourceFile } from './구문.ts';
import { parseYaml } from './입력.ts';

export type 원고줄 = { text: string; line: number };
export type 머리 = { fields: Record<string, { value: unknown; source: Source }>; body: 원고줄[] };

const error = (source: Source, code: string, message: string): Diagnostic =>
  ({ severity: '오류', code, source, message });

/** BOM을 떼고 줄바꿈을 \n으로 맞춰 줄 번호를 붙인다. 끝의 빈 줄 하나는 버린다. */
export function 줄나누기(text: string): 원고줄[] {
  const plain = (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).replace(/\r\n?/g, '\n');
  const lines = plain.split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines.map((t, i) => ({ text: t, line: i + 1 }));
}

/** `<!--`부터 `-->`까지를 지운다. 같은 줄의 앞뒤 글은 남기고, 여러 줄이면 가운데 줄은 빈 줄이 된다. 지운 글은 어디에도 남지 않는다. */
export function 메모지우기(lines: 원고줄[], file: string): { lines: 원고줄[]; diagnostics: Diagnostic[] } {
  const out: 원고줄[] = [];
  let open: number | undefined;   // 메모가 열린 줄
  for (const { text, line } of lines) {
    let rest = text, kept = '';
    while (rest.length > 0) {
      if (open === undefined) {
        const at = rest.indexOf('<!--');
        if (at < 0) { kept += rest; rest = ''; break; }
        kept += rest.slice(0, at); rest = rest.slice(at + 4); open = line;
      } else {
        const at = rest.indexOf('-->');
        if (at < 0) { rest = ''; break; }
        rest = rest.slice(at + 3); open = undefined;
      }
    }
    out.push({ text: kept, line });
  }
  const diagnostics = open === undefined ? []
    : [error({ file, line: open }, 'COMMENT_UNCLOSED', "작가 메모 '<!--'가 '-->'로 닫히지 않았습니다")];
  return { lines: out, diagnostics };
}

export function 머리읽기(file: SourceFile): ParseResult<머리> {
  const 메모 = 메모지우기(줄나누기(file.text), file.path);
  if (메모.diagnostics.length > 0) return { diagnostics: 메모.diagnostics };
  const lines = 메모.lines;
  const first = lines.findIndex((l) => l.text.trim() !== '');
  if (first < 0 || lines[first].text.trimEnd() !== '---') {
    return { value: { fields: {}, body: lines }, diagnostics: [] };
  }
  const close = lines.findIndex((l, i) => i > first && l.text.trimEnd() === '---');
  if (close < 0) {
    return { diagnostics: [error({ file: file.path, line: lines[first].line }, 'FRONT_MATTER_UNCLOSED',
      '문서 정보(---)가 닫히지 않았습니다')] };
  }
  const startLine = lines[first].line;
  const { doc, lineAt, diagnostics } = parseYaml(
    lines.slice(first + 1, close).map((l) => l.text).join('\n'), file.path, startLine);
  if (diagnostics.length > 0) {
    // 머리 값에 본문 기호를 쓰다 YAML이 깨지는 일이 흔하다 — 고칠 길을 함께 알린다
    return { diagnostics: diagnostics.map((d) => (d.code === 'YAML_SYNTAX'
      ? { ...d, message: `${d.message} — 기호({…} · # · |)가 든 값은 따옴표로 감쌉니다: 장소: "{검열: …}"` } : d)) };
  }
  if (doc.contents !== null && !isMap(doc.contents)) {
    return { diagnostics: [error({ file: file.path, line: startLine + 1 }, 'FRONT_MATTER_NOT_MAP',
      '문서 정보는 "키: 값" 형태여야 합니다')] };
  }
  const fields: 머리['fields'] = {};
  if (isMap(doc.contents)) {
    for (const pair of doc.contents.items) {
      const key = String(isScalar(pair.key) ? pair.key.value : pair.key);
      const offset = isNode(pair.key) && pair.key.range ? pair.key.range[0] : 0;
      fields[key] = { value: isNode(pair.value) ? pair.value.toJSON() : null, source: { file: file.path, line: lineAt(offset) } };
    }
  }
  return { value: { fields, body: lines.slice(close + 1) }, diagnostics: [] };
}
