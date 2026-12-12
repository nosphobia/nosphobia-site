import type { Diagnostic, Source, 연출규칙 } from '../../src/공통/문서데이터.ts';
import type { ParseResult, SourceFile } from './구문.ts';
import { 머리읽기 } from './머리.ts';
import { actionNames, documentActions, triggerArguments, triggerNames } from './연출이름.ts';

type Trigger = 연출규칙['triggers'][number];
type Action = 연출규칙['actions'][number];

const error = (source: Source, code: string, message: string): Diagnostic =>
  ({ severity: '오류', code, source, message });

/** 문서 이름 꼴(명세 2-1) — 앞에서부터 이 순서로 맞춰 본다. */
const 문서이름꼴 = [
  /^기록 \d{4}(?:-\d{2})?(?=\s|$)/u,
  /^\d{4} (?:개요|변칙성|탐사 지침|통제 지침|이력)(?=\s|$)/u,
  /^\d+-\d+ \d+(?=\s|$)/u,          // 게시판 글 '4-2 216'
  /^\d+(?:-\d+)*(?=\s|$)/u,         // 편람 '2-1-1'
];

/** 글 맨 앞의 문서 이름과 나머지. */
export function 문서이름찾기(text: string): { 이름: string; 나머지: string } | undefined {
  for (const 꼴 of 문서이름꼴) {
    const m = 꼴.exec(text);
    if (m) return { 이름: m[0], 나머지: text.slice(m[0].length).trim() };
  }
  return undefined;
}

const OLD_DOC = "옛 문서 번호 'DOC-…'는 없어졌습니다 — 문서 이름('2-1-1' · '0127 개요' · '기록 1284' · '4-2 216')으로 적습니다";
const OLD_FRAME = "'프레임 N'은 없어졌습니다 — 표식으로 적습니다: '<문서 이름> #<표식> 봄'";

/** 계기 줄의 값('1-2 끝까지 읽음', '1-2 #부서수 봄')을 이름과 인자로 나눈다. */
export function parseTriggerValue(value: string, source: Source): ParseResult<Omit<Trigger, 'join' | 'source'>> {
  const args = value.trim().split(/\s+/u).filter((w) => w !== '').join(' ');
  const fail = (code: string, message: string) => ({ diagnostics: [error(source, code, message)] });
  if (/(?:^|\s)DOC-/u.test(args)) return fail('OLD_SYMBOL', OLD_DOC);
  if (/(?:^|\s)프레임 \d+/u.test(args)) return fail('OLD_SYMBOL', OLD_FRAME);

  const doc = 문서이름찾기(args);
  let rest = doc ? doc.나머지 : args;
  let mark: string | undefined;
  const marked = /^#(\S+)\s*(.*)$/u.exec(rest);
  if (marked) { mark = marked[1]; rest = marked[2]; }
  const words = rest.split(' ').filter((w) => w !== '');
  // 표식이 있으면 마지막 낱말 앞에 '표식'을 넣어 이름을 찾는다('봄' → '표식 봄')
  const name = mark !== undefined && words.length > 0 ? [...words.slice(0, -1), '표식', words.at(-1)!].join(' ') : words.join(' ');

  if (!(triggerNames as readonly string[]).includes(name)) return fail('UNKNOWN_TRIGGER', `모르는 계기입니다: ${name}`);
  if (name === '다른 연출이 끝남') return fail('UNSUPPORTED_TRIGGER_FORM', `아직 지원하지 않는 계기 형식입니다: ${name}`);
  const kind = triggerArguments[name as keyof typeof triggerArguments];
  const fits = doc !== undefined && (kind === 'mark') === (mark !== undefined);
  if (!fits) return fail('INVALID_TRIGGER_ARGUMENTS', `계기 인자가 맞지 않습니다: ${name}`);
  return { value: { name, args, documentId: doc!.이름, ...(mark !== undefined ? { mark } : {}) }, diagnostics: [] };
}

const REPLACE = /^(.+?)\s*\|\s*"([^"]*)"\s*→\s*"([^"]*)"$/u;

function parseAction(name: string, args: string, source: Source): ParseResult<Action> {
  if (!(actionNames as readonly string[]).includes(name)) {
    return { diagnostics: [error(source, 'UNKNOWN_ACTION', `모르는 연출 부품입니다: ${name}`)] };
  }
  if (/(?:^|\s)DOC-/u.test(args)) return { diagnostics: [error(source, 'OLD_SYMBOL', OLD_DOC)] };
  const action: Action = { name, args, source };
  if (name === '전산본 바꾸기') {
    const m = REPLACE.exec(args);
    const doc = m ? 문서이름찾기(m[1].trim()) : undefined;
    if (!m || !doc || doc.나머지 !== '') {
      return { diagnostics: [error(source, 'INVALID_REPLACEMENT',
        `'전산본 바꾸기'는 '<문서 이름> | "앞" → "뒤"' 형태여야 합니다: ${args}`)] };
    }
    action.documentId = doc.이름;
    action.replacement = { from: m[2], to: m[3] };
  } else if (documentActions.includes(name)) {
    const doc = 문서이름찾기(args);
    if (doc) action.documentId = doc.이름;
  }
  return { value: action, diagnostics: [] };
}

export function parseEvent(file: SourceFile): ParseResult<연출규칙> {
  const front = 머리읽기(file);
  if (!front.value) return { diagnostics: front.diagnostics };
  const { fields, body } = front.value;
  const diagnostics: Diagnostic[] = [];
  const src = (line: number): Source => ({ file: file.path, line });
  const fail = (line: number, code: string, message: string) => diagnostics.push(error(src(line), code, message));

  const idField = fields['연출'];
  const id = typeof idField?.value === 'string' ? idField.value.trim() : '';
  if (id === '') fail(idField?.source.line ?? 1, 'MISSING_FIELD', "연출 정보에 '연출' 이름이 없습니다");

  let once = false;
  const onceField = fields['한번만'];
  if (onceField) {
    if (onceField.value === '예') once = true;
    else if (onceField.value !== '아니오') {
      fail(onceField.source.line, 'EVENT_ONCE_INVALID', `'한번만'은 '예' 또는 '아니오'여야 합니다: ${String(onceField.value ?? '')}`);
    }
  }

  const triggers: Trigger[] = [];
  const actions: Action[] = [];
  let inActions = false;
  for (const { text, line } of body) {
    const t = text.trim();
    if (t === '') continue;
    const join = /^(계기|그리고|그다음):\s*(.*)$/u.exec(t);
    if (join) {
      if (inActions) { fail(line, 'EVENT_TRIGGER_AFTER_ACTION', '계기는 연출 목록보다 앞에 적어야 합니다'); continue; }
      const kind = join[1] as Trigger['join'];
      if (kind === '계기' && triggers.length > 0) { fail(line, 'EVENT_DUPLICATE_TRIGGER_START', "'계기:'는 한 번만 쓸 수 있습니다"); continue; }
      if (kind !== '계기' && triggers.length === 0) { fail(line, 'EVENT_JOIN_WITHOUT_TRIGGER', `'${kind}:' 앞에 '계기:'가 있어야 합니다`); continue; }
      const parsed = parseTriggerValue(join[2], src(line));
      diagnostics.push(...parsed.diagnostics);
      if (parsed.value) triggers.push({ join: kind, ...parsed.value, source: src(line) });
    } else if (t === '연출:') {
      if (inActions) fail(line, 'EVENT_DUPLICATE_ACTIONS', "'연출:'은 한 번만 쓸 수 있습니다");
      inActions = true;
    } else if (inActions) {
      const item = /^-\s+([^:]+?)\s*:\s*(.*)$/u.exec(t);
      if (!item) { fail(line, 'EVENT_ACTION_MALFORMED', `연출 부품 줄은 '- 이름: 인자' 형태여야 합니다: ${t}`); continue; }
      const parsed = parseAction(item[1], item[2].trim(), src(line));
      diagnostics.push(...parsed.diagnostics);
      if (parsed.value) actions.push(parsed.value);
    } else {
      fail(line, 'EVENT_LINE_UNKNOWN', `연출 원고에서 읽을 수 없는 줄입니다: ${t}`);
    }
  }
  if (!body.some((row) => /^\s*(?:계기|그리고|그다음):/u.test(row.text))) fail(1, 'EVENT_NO_TRIGGER', "연출에 '계기:'가 없습니다");
  if (actions.length === 0 && !inActions) fail(1, 'EVENT_NO_ACTION', "연출에 '연출:' 목록이 없습니다");

  return { value: { id, once, source: idField?.source ?? src(1), triggers, actions }, diagnostics };
}
