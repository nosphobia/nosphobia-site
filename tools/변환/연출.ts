import type { Diagnostic, EventRule, Source } from '../../src/공통/문서데이터.ts';
import type { ParseResult, SourceFile } from './구문.ts';
import { readFrontMatter } from './입력.ts';
import { actionNames, triggerArguments, triggerNames } from './연출이름.ts';

type Trigger = EventRule['triggers'][number];
type Action = EventRule['actions'][number];

const error = (source: Source, code: string, message: string): Diagnostic =>
  ({ severity: '오류', code, source, message });

/** 계기 줄의 값('DOC-1-1 끝까지 읽음', '프레임 2335 봄')을 이름과 인자로 나눈다. */
export function parseTriggerValue(value: string, source: Source):
  ParseResult<Omit<Trigger, 'join' | 'source'>> {
  const words = value.trim().split(/\s+/u).filter((w) => w !== '');
  const documents: string[] = [];
  const frames: number[] = [];
  const nameWords: string[] = [];
  for (let i = 0; i < words.length; i++) {
    if (words[i].startsWith('DOC-')) documents.push(words[i]);
    else if (words[i] === '프레임' && /^\d+$/u.test(words[i + 1] ?? '')) {
      if (frames.length === 0) nameWords.push(words[i]); // 표지 낱말은 한 번만 이름에 남긴다
      frames.push(Number(words[++i]));
    } else nameWords.push(words[i]);
  }
  const name = nameWords.join(' ');
  const fail = (code: string, message: string) => ({ diagnostics: [error(source, code, message)] });

  if (frames.length >= 2) return fail('INVALID_TRIGGER_ARGUMENTS', `계기 인자가 맞지 않습니다: ${name}`);
  if (!(triggerNames as readonly string[]).includes(name)) {
    return fail('UNKNOWN_TRIGGER', `모르는 계기입니다: ${name}`);
  }
  if (name === '다른 연출이 끝남') {
    return fail('UNSUPPORTED_TRIGGER_FORM', `아직 지원하지 않는 계기 형식입니다: ${name}`);
  }
  const kind = triggerArguments[name as keyof typeof triggerArguments];
  const fits = kind === 'document'
    ? documents.length === 1 && frames.length === 0
    : documents.length === 0 && frames.length === 1;
  if (!fits) return fail('INVALID_TRIGGER_ARGUMENTS', `계기 인자가 맞지 않습니다: ${name}`);

  const parsed: Omit<Trigger, 'join' | 'source'> = { name, args: value.trim() };
  if (kind === 'document') parsed.documentId = documents[0];
  else parsed.frame = frames[0];
  return { value: parsed, diagnostics: [] };
}

const REPLACE = /^(DOC-\S+)\s*\|\s*"([^"]*)"\s*→\s*"([^"]*)"$/u;

function parseAction(name: string, args: string, source: Source): ParseResult<Action> {
  if (!(actionNames as readonly string[]).includes(name)) {
    return { diagnostics: [error(source, 'UNKNOWN_ACTION', `모르는 연출 부품입니다: ${name}`)] };
  }
  const action: Action = { name, args, source };
  if (name === '전산본 바꾸기') {
    const m = REPLACE.exec(args);
    if (!m) {
      return { diagnostics: [error(source, 'INVALID_REPLACEMENT',
        `'전산본 바꾸기'는 'DOC-번호 | "앞" → "뒤"' 형태여야 합니다: ${args}`)] };
    }
    action.documentId = m[1];
    action.replacement = { from: m[2], to: m[3] };
  } else {
    const doc = args.split(/\s+/u).find((w) => w.startsWith('DOC-'));
    if (doc) action.documentId = doc;
  }
  return { value: action, diagnostics: [] };
}

export function parseEvent(file: SourceFile): ParseResult<EventRule> {
  const front = readFrontMatter(file);
  if (!front.value) return { diagnostics: front.diagnostics };
  const { fields, body } = front.value;
  const diagnostics: Diagnostic[] = [];
  const src = (line: number): Source => ({ file: file.path, line });
  const fail = (line: number, code: string, message: string) =>
    diagnostics.push(error(src(line), code, message));

  const idField = fields['연출'];
  const id = typeof idField?.value === 'string' ? idField.value.trim() : '';
  if (id === '') fail(idField?.source.line ?? 1, 'MISSING_FIELD', "연출 정보에 '연출' 이름이 없습니다");

  let once = false;
  const onceField = fields['한번만'];
  if (onceField) {
    if (onceField.value === '예') once = true;
    else if (onceField.value !== '아니오') {
      fail(onceField.source.line, 'EVENT_ONCE_INVALID',
        `'한번만'은 '예' 또는 '아니오'여야 합니다: ${String(onceField.value ?? '')}`);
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
      if (kind === '계기' && triggers.length > 0) {
        fail(line, 'EVENT_DUPLICATE_TRIGGER_START', "'계기:'는 한 번만 쓸 수 있습니다");
        continue;
      }
      if (kind !== '계기' && triggers.length === 0) {
        fail(line, 'EVENT_JOIN_WITHOUT_TRIGGER', `'${kind}:' 앞에 '계기:'가 있어야 합니다`);
        continue;
      }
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
  if (!body.some((row) => /^\s*(?:계기|그리고|그다음):/u.test(row.text))) {
    fail(1, 'EVENT_NO_TRIGGER', "연출에 '계기:'가 없습니다");
  }
  if (actions.length === 0 && !inActions) fail(1, 'EVENT_NO_ACTION', "연출에 '연출:' 목록이 없습니다");

  return { value: { id, once, source: idField?.source ?? src(1), triggers, actions }, diagnostics };
}
