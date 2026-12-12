import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LineCounter, isMap, isNode, isScalar, parseDocument } from 'yaml';
import type { YAMLMap } from 'yaml';
import type { Diagnostic, Source } from '../../src/공통/문서데이터.ts';
import { filmForms } from '../../src/열람기/양식/목록.ts';
import type {
  ContentConfig, FrontMatter, ParseResult, SourceBundle, SourceFile,
} from './구문.ts';

const stripBom = (text: string) => (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
const error = (source: Source, code: string, message: string): Diagnostic =>
  ({ severity: '오류', code, source, message });

/** YAML 문서를 읽고, 키마다 원본 줄(lineOffset을 더한 값)을 돌려준다. */
export function parseYaml(text: string, file: string, lineOffset: number) {
  const lineCounter = new LineCounter();
  const doc = parseDocument(text, { lineCounter });
  const lineAt = (offset: number) => lineCounter.linePos(offset).line + lineOffset;
  const diagnostics: Diagnostic[] = doc.errors.map((e) => error(
    { file, line: (e.linePos?.[0].line ?? 1) + lineOffset },
    e.code === 'DUPLICATE_KEY' ? 'YAML_DUPLICATE_KEY' : 'YAML_SYNTAX',
    e.code === 'DUPLICATE_KEY'
      ? `같은 키가 두 번 적혔습니다: ${e.message.split('\n')[0]}`
      : `YAML을 읽을 수 없습니다: ${e.message.split('\n')[0]}`,
  ));
  return { doc, lineAt, diagnostics };
}

export function readFrontMatter(file: SourceFile): ParseResult<FrontMatter> {
  const lines = stripBom(file.text).replace(/\r\n/g, '\n').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  if (lines[0]?.trimEnd() !== '---') {
    return { diagnostics: [error({ file: file.path, line: 1 }, 'FRONT_MATTER_MISSING',
      '문서 정보(---로 둘러싼 머리말)가 없습니다')] };
  }
  const close = lines.findIndex((l, i) => i > 0 && l.trimEnd() === '---');
  if (close < 0) {
    return { diagnostics: [error({ file: file.path, line: 1 }, 'FRONT_MATTER_UNCLOSED',
      '문서 정보가 닫히지 않았습니다')] };
  }
  const { doc, lineAt, diagnostics } = parseYaml(lines.slice(1, close).join('\n'), file.path, 1);
  if (diagnostics.length > 0) return { diagnostics };
  if (!isMap(doc.contents)) {
    return { diagnostics: [error({ file: file.path, line: 2 }, 'FRONT_MATTER_NOT_MAP',
      '문서 정보는 "키: 값" 형태여야 합니다')] };
  }
  const fields: FrontMatter['fields'] = {};
  for (const pair of doc.contents.items) {
    const key = String(isScalar(pair.key) ? pair.key.value : pair.key);
    const offset = isNode(pair.key) && pair.key.range ? pair.key.range[0] : 0;
    fields[key] = {
      value: isNode(pair.value) ? pair.value.toJSON() : null,
      source: { file: file.path, line: lineAt(offset) },
    };
  }
  const body = lines.slice(close + 1).map((text, i) => ({ text, line: close + 2 + i }));
  return { value: { fields, body }, diagnostics: [] };
}

/** 문서 정보로 파일 종류를 구별한다. 연출은 문서번호·릴과 함께 쓸 수 없고, 필름 기록은 '릴' 칸도 가진다. */
export function classifyFrontMatter(fm: FrontMatter): 'record' | 'reel' | 'event' | 'unknown' {
  const has = (key: string) => key in fm.fields;
  if (has('연출')) return has('문서번호') || has('릴') ? 'unknown' : 'event';
  if (has('문서번호')) return 'record';
  return has('릴') ? 'reel' : 'unknown';
}

const stringList = (value: unknown): string[] | undefined =>
  Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === 'string')
    ? (value as string[]) : undefined;

export function readConfig(file: SourceFile): ParseResult<ContentConfig> {
  const { doc, lineAt, diagnostics } = parseYaml(
    stripBom(file.text).replace(/\r\n/g, '\n'), file.path, 0);
  if (diagnostics.length > 0) return { diagnostics };
  if (!isMap(doc.contents)) {
    return { diagnostics: [error({ file: file.path, line: 1 }, 'CONFIG_FIELD_INVALID',
      '설정은 "키: 값" 형태여야 합니다')] };
  }
  const top = doc.contents;
  const lineOf = (map: YAMLMap, key: string, fallback: number) => {
    const pair = map.items.find((p) => isScalar(p.key) && p.key.value === key);
    return isNode(pair?.key) && pair.key.range ? lineAt(pair.key.range[0]) : fallback;
  };
  const jsonOf = (node: unknown) => (isNode(node) ? node.toJSON() : undefined);
  const problems: Diagnostic[] = [];
  const list = (key: string) => {
    const value = stringList(jsonOf(top.get(key, true)));
    if (!value) {
      problems.push(error({ file: file.path, line: lineOf(top, key, 1) }, 'CONFIG_FIELD_INVALID',
        `'${key}'은(는) 비어 있지 않은 문자열 목록이어야 합니다`));
    }
    return value ?? [];
  };
  const categories = list('자료실_분류');
  const menus = list('포털_메뉴');
  const patterns = list('문서_패턴');
  const preservations = list('보존_형태');

  const formsNode = top.get('필름_양식', true);
  let forms = { default: '', names: [] as string[] };
  if (!isMap(formsNode)) {
    problems.push(error({ file: file.path, line: lineOf(top, '필름_양식', 1) }, 'CONFIG_FIELD_INVALID',
      "'필름_양식'은 기본·목록을 가진 항목이어야 합니다"));
  } else {
    const formsLine = lineOf(top, '필름_양식', 1);
    const def = jsonOf(formsNode.get('기본', true));
    const names = stringList(jsonOf(formsNode.get('목록', true)));
    if (typeof def !== 'string') {
      problems.push(error({ file: file.path, line: lineOf(formsNode, '기본', formsLine) },
        'CONFIG_FIELD_INVALID', "'필름_양식.기본'은 문자열이어야 합니다"));
    }
    if (!names) {
      problems.push(error({ file: file.path, line: lineOf(formsNode, '목록', formsLine) },
        'CONFIG_FIELD_INVALID', "'필름_양식.목록'은 비어 있지 않은 문자열 목록이어야 합니다"));
    }
    if (typeof def === 'string' && names) {
      forms = { default: def, names };
      const implemented = Object.keys(filmForms);
      const same = names.length === implemented.length
        && names.every((n) => implemented.includes(n))
        && implemented.every((n) => names.includes(n));
      if (!same) {
        problems.push(error({ file: file.path, line: lineOf(formsNode, '목록', formsLine) },
          'FORM_REGISTRY_MISMATCH',
          `설정의 양식 목록(${names.join(', ')})이 구현된 양식(${implemented.join(', ')})과 다릅니다`));
      }
      if (!names.includes(def)) {
        problems.push(error({ file: file.path, line: lineOf(formsNode, '기본', formsLine) },
          'FORM_DEFAULT_UNKNOWN', `기본 양식 '${def}'이(가) 양식 목록에 없습니다`));
      }
    }
  }
  if (problems.length > 0) return { diagnostics: problems };
  return { value: { categories, menus, patterns, preservations, forms }, diagnostics: [] };
}

async function walk(dir: string, rel: string, includeExamples: boolean,
  out: { files: string[]; yaml: string[]; assets: string[] }, inAssets: boolean) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const path = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (!includeExamples && entry.name === '_예시') continue;
      await walk(join(dir, entry.name), path, includeExamples, out, inAssets || path === '도판');
    } else if (inAssets) {
      out.assets.push(path);
    } else if (entry.name.endsWith('.md') && entry.name !== 'README.md') {
      out.files.push(path);
    } else if (entry.name === '_묶음.yaml' || path === '설정.yaml') {
      out.yaml.push(path);
    }
  }
}

/** 입력 루트의 원고(.md), 설정 · 묶음 설정(.yaml), 도판 파일 목록을 읽는다. assets는 루트 기준 경로('도판/…')다. */
export async function readSources(root: string, includeExamples: boolean): Promise<SourceBundle> {
  const out = { files: [] as string[], yaml: [] as string[], assets: [] as string[] };
  await walk(root, '', includeExamples, out, false);
  const byPath = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const files = await Promise.all(out.files.sort(byPath).map(
    async (path) => ({ path, text: await readFile(join(root, path), 'utf8') })));
  const yaml = await Promise.all(out.yaml.sort(byPath).map(
    async (path) => ({ path, text: await readFile(join(root, path), 'utf8') })));
  const config = { path: '설정.yaml', text: await readFile(join(root, '설정.yaml'), 'utf8') };
  return { root, config, files, yaml, assets: out.assets.sort(byPath) };
}
