import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { LineCounter, parseDocument } from 'yaml';
import type { Diagnostic, Source } from '../../src/공통/문서데이터.ts';
import type { SourceBundle } from './구문.ts';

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
