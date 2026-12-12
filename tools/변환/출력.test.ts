// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { execFile } from 'node:child_process';
import { access, copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, test } from 'vitest';
import type { Block, Frame, RecordData } from '../../src/공통/문서데이터.ts';
import type { SourceBundle } from './구문.ts';
import type { CompileResult } from './변환.ts';
import { runConversion, writeOutputs } from './출력.ts';

const run = promisify(execFile);
const repo = resolve(import.meta.dirname, '..', '..');
const tmp = () => mkdtemp(join(tmpdir(), 'nosphobia-output-'));
const exists = (path: string) => access(path).then(() => true, () => false);
const at = { file: '임시.md', line: 1 };

test('오류 난 재변환은 이전 공개 출력과 도판을 남기지 않는다', async () => {
  const tempRoot = await mkdtemp(join(tmpdir(), 'nosphobia-output-'));
  const outputRoot = join(tempRoot, '생성');
  await mkdir(join(outputRoot, '공개', '도판'), { recursive: true });
  await writeFile(join(outputRoot, '공개', '목록.json'), '{"old":true}');
  await writeFile(join(outputRoot, '공개', '도판', 'old.svg'), '<svg/>');
  await expect(writeOutputs(
    { root: join(tempRoot, '입력'), config: { path: '설정.yaml', text: '' }, yaml: [], files: [], assets: [] },
    { data: { records: [], reels: [] }, protected: {}, entries: [], canPublish: false,
      diagnostics: [{ severity: '오류', code: 'UNKNOWN_SYMBOL',
        source: { file: '임시.md', line: 4 }, message: '모르는 기호입니다' }] },
    outputRoot,
  )).rejects.toThrow('원고 오류로 공개 데이터를 만들지 않았습니다');
  await expect(access(join(outputRoot, '공개', '목록.json'))).rejects.toThrow();
  await expect(access(join(outputRoot, '공개', '도판', 'old.svg'))).rejects.toThrow();
});

describe('도판 복사', () => {
  const image = (src: string): Block => ({ kind: 'image', src, caption: '임시', source: at });
  const frame = (blocks: Block[]): Frame => ({ number: 1, kind: '본문', source: at, blocks, cover: {} });
  const record = { meta: {}, source: at, digital: [image('도판/공개.svg')],
    frames: [frame([image('도판/필름.svg')])] } as unknown as RecordData;
  const names = ['공개', '필름', '미색인', '광도', '연출', '안씀'];

  test('공개 데이터가 참조한 그림만 공개로, 미색인 전용 그림은 보호로만 간다', async () => {
    const tempRoot = await tmp();
    const root = join(tempRoot, '입력');
    await mkdir(join(root, '도판'), { recursive: true });
    for (const name of names) await writeFile(join(root, '도판', `${name}.svg`), `<svg id="${name}"/>`);
    const bundle: SourceBundle = { root, config: { path: '설정.yaml', text: '' }, yaml: [], files: [],
      assets: names.map((n) => `도판/${n}.svg`) };
    const result: CompileResult = {
      data: { records: [record], reels: [] }, entries: [], diagnostics: [], canPublish: true,
      protected: { p000001: { kind: 'unindexed', reel: 'R-1', frame: frame([image('도판/미색인.svg')]) },
        p000002: { kind: 'brightness', reel: 'R-1', frame: 2, value: 3 } },
    };
    const out = join(tempRoot, '생성');
    await writeOutputs(bundle, result, out);
    expect((await readdir(join(out, '공개', '도판'))).sort()).toEqual(['공개.svg', '필름.svg']);
    expect(JSON.parse(await readFile(join(out, '공개', '자산.json'), 'utf8')))
      .toEqual({ '도판/공개.svg': '도판/공개.svg', '도판/필름.svg': '도판/필름.svg' });
    expect(await readdir(join(out, '보호', '도판'))).toEqual(['미색인.svg']);
    expect(JSON.parse(await readFile(join(out, '보호', '자산.json'), 'utf8')))
      .toEqual({ '도판/미색인.svg': '도판/미색인.svg' });
    expect(await readFile(join(out, '공개', '목록.json'), 'utf8')).not.toContain('미색인');
    expect(JSON.parse(await readFile(join(out, '보호', '조각.json'), 'utf8'))).toEqual(result.protected);
  });

  test('디스크에서 NFD로 읽힌 도판 이름도 NFC로 적은 원고와 같은 파일로 찾는다', async () => {
    const tempRoot = await tmp();
    const root = join(tempRoot, '입력');
    await mkdir(join(root, '도판'), { recursive: true });
    const nfd = '도판/공개.svg'.normalize('NFD');
    await mkdir(join(root, nfd, '..'), { recursive: true });
    await writeFile(join(root, nfd), '<svg/>');
    const result: CompileResult = { data: { records: [record], reels: [] }, protected: {},
      entries: [], diagnostics: [], canPublish: true };
    await writeOutputs({ root, config: { path: '설정.yaml', text: '' }, yaml: [], files: [],
      assets: [nfd] }, result, join(tempRoot, '생성'));
    expect(await exists(join(tempRoot, '생성', '공개', nfd))).toBe(true);
  });
});

describe('출력 루트 안전', () => {
  const bundle = (root: string): SourceBundle => ({ root, config: { path: '설정.yaml', text: '' }, yaml: [], files: [], assets: [] });
  const empty: CompileResult = { data: { records: [], reels: [] }, protected: {}, entries: [], diagnostics: [], canPublish: true };

  test('TEMP 밖이나 저장소의 다른 폴더는 지우지 않는다', async () => {
    await expect(writeOutputs(bundle('x'), empty, repo)).rejects.toThrow('출력 루트');
    await expect(writeOutputs(bundle('x'), empty, join(repo, 'src'))).rejects.toThrow('출력 루트');
  });

  test('출력이 입력 루트 안이나 위에 있으면 거부한다', async () => {
    const tempRoot = await tmp();
    await expect(writeOutputs(bundle(tempRoot), empty, join(tempRoot, '생성'))).rejects.toThrow('겹칩니다');
    await expect(writeOutputs(bundle(join(tempRoot, '생성', '공개')), empty, join(tempRoot, '생성')))
      .rejects.toThrow('겹칩니다');
  });
});

// 임시 원고 묶음. 설정은 저장소 content/의 것을 복사한다.
const manuscript = (id: string, status = '') => ['---', `문서번호: ${id}`, '제목: 임시 시험 자료', '분류: 본국 안내',
  '등록일: 1987-03-02', '패턴: 본문형', '보존: 전산+필름', '릴: R-0009', ...(status ? [`상태: ${status}`] : []),
  '프레임: 11-12', '전산입력: 11-12', '열람구간: 1-60', '---', '@프레임 11', '가 임시'].join('\n');
const reel = ['---', '릴: R-0009', '규격: 16mm', '총프레임: 100', '촬영일: 1987-04-11', '촬영자: 임시',
  '확인자: 임시', '---', '## 색인', '11-12 | DOC-T1'].join('\n');
const badRecord = () => manuscript('DOC-T1').replace('분류: 본국 안내', '분류: 없는 분류');

async function makeInput(files: Record<string, string>) {
  const tempRoot = await tmp();
  const input = join(tempRoot, '입력');
  await mkdir(join(input, '기록'), { recursive: true });
  await mkdir(join(input, '릴'), { recursive: true });
  await copyFile(join(repo, 'content', '설정.yaml'), join(input, '설정.yaml'));
  for (const [path, text] of Object.entries(files)) await writeFile(join(input, path), text);
  return { input, output: join(tempRoot, '생성') };
}
const goodFiles = (): Record<string, string> => ({ '기록/가.md': manuscript('DOC-T1'), '릴/R-0009.md': reel });
const listOf = async (output: string) =>
  JSON.parse(await readFile(join(output, '공개', '목록.json'), 'utf8')) as { records: { meta: { id: string } }[] };

describe('runConversion', () => {
  test('성공 뒤 초안 전환·문서 삭제를 하면 예전 공개 데이터가 남지 않는다', async () => {
    const { input, output } = await makeInput(goodFiles());
    const options = { inputRoot: input, outputRoot: output, mode: 'publish' as const };
    const first = await runConversion(options);
    expect(first.diagnostics).toEqual([]);
    expect((await listOf(output)).records.map((r) => r.meta.id)).toEqual(['DOC-T1']);

    await writeFile(join(input, '기록', '가.md'), manuscript('DOC-T1', '초안'));
    await writeFile(join(input, '릴', 'R-0009.md'), reel.replace('11-12 | DOC-T1', '11-12 | DOC-T1 | 검열'));
    expect((await runConversion(options)).canPublish).toBe(true);
    expect((await listOf(output)).records).toEqual([]);
    expect(await readFile(join(output, '공개', '목록.json'), 'utf8')).not.toContain('가 임시');

    await rm(join(input, '기록', '가.md'));
    expect((await runConversion(options)).canPublish).toBe(true);
    expect((await listOf(output)).records).toEqual([]);
  });

  test('오류가 생기면 이전 출력(공개·보호)을 지운다', async () => {
    const { input, output } = await makeInput(goodFiles());
    const options = { inputRoot: input, outputRoot: output, mode: 'publish' as const };
    await runConversion(options);
    await writeFile(join(input, '기록', '가.md'), badRecord());
    expect((await runConversion(options)).canPublish).toBe(false);
    expect(await exists(join(output, '공개'))).toBe(false);
    expect(await exists(join(output, '보호'))).toBe(false);
  });

  test('입력을 읽지 못하면 이전 공개 출력을 지우고 던진다', async () => {
    const { input, output } = await makeInput(goodFiles());
    const options = { inputRoot: input, outputRoot: output, mode: 'publish' as const };
    await runConversion(options);
    await rm(join(input, '설정.yaml'));
    await expect(runConversion(options)).rejects.toThrow();
    expect(await exists(join(output, '공개'))).toBe(false);
  });

  test('경고만 있으면 출력한다', async () => {
    const files = goodFiles();
    files['기록/가.md'] = files['기록/가.md'].replace('@프레임 11', '@프레임 11 표지\n모르는칸: 임시\n\n@프레임 12');
    const { input, output } = await makeInput(files);
    const result = await runConversion({ inputRoot: input, outputRoot: output, mode: 'publish' });
    expect(result.diagnostics.map((d) => d.severity)).toEqual(['경고']);
    expect((await listOf(output)).records).toHaveLength(1);
  });
});

describe('실패 뒤 출력 정리', () => {
  test('목록을 쓴 뒤 도판 경로 오류가 나면 반쯤 쓴 공개 출력을 남기지 않는다', async () => {
    const tempRoot = await tmp();
    const root = join(tempRoot, '입력');
    await mkdir(root, { recursive: true });
    const out = join(tempRoot, '생성');
    const escaping = { meta: {}, source: at, frames: [],
      digital: [{ kind: 'image', src: '도판/../../밖.svg', caption: '', source: at }] } as unknown as RecordData;
    await expect(writeOutputs({ root, config: { path: '설정.yaml', text: '' }, yaml: [], files: [],
      assets: ['도판/../../밖.svg'] },
    { data: { records: [escaping], reels: [] }, protected: {}, entries: [], diagnostics: [], canPublish: true },
    out)).rejects.toThrow('허용 범위');
    expect(await exists(join(out, '공개'))).toBe(false);
    expect(await exists(join(out, '보호'))).toBe(false);
  });

  test('설정이 깨져도 이전 공개 출력이 남지 않는다', async () => {
    const { input, output } = await makeInput(goodFiles());
    const options = { inputRoot: input, outputRoot: output, mode: 'publish' as const };
    await runConversion(options);
    await writeFile(join(input, '설정.yaml'), 'a: [');
    expect((await runConversion(options)).canPublish).toBe(false);
    expect(await exists(join(output, '공개', '목록.json'))).toBe(false);
  });

  test('미리보기 모드로는 공개 출력을 만들지 않는다', async () => {
    const { input, output } = await makeInput(goodFiles());
    await expect(runConversion({ inputRoot: input, outputRoot: output, mode: 'preview' }))
      .rejects.toThrow('미리보기');
    expect(await exists(join(output, '공개'))).toBe(false);
  });
});

describe('cli', () => {
  const script = join(repo, 'tools', '변환', 'cli.ts');
  const cli = (args: string[], env: Record<string, string>) =>
    run(process.execPath, [script, ...args], { env: { ...process.env, ...env }, encoding: 'utf8' })
      .then((r) => ({ code: 0, out: r.stdout }),
        (e: { code: number; stdout: string }) => ({ code: e.code, out: String(e.stdout) }));

  test('성공하면 종료 코드 0이고 명시한 입력 루트가 환경변수보다 우선한다', async () => {
    const { input, output } = await makeInput(goodFiles());
    const result = await cli(['--input', input],
      { NOSPHOBIA_OUTPUT_ROOT: output, NOSPHOBIA_SOURCE_ROOT: join(input, '없음') });
    expect(result.code).toBe(0);
    expect(result.out).toContain('변환 완료');
    expect((await listOf(output)).records).toHaveLength(1);
  });

  test('환경변수 입력 루트를 쓴다', async () => {
    const { input, output } = await makeInput(goodFiles());
    const result = await cli([], { NOSPHOBIA_OUTPUT_ROOT: output, NOSPHOBIA_SOURCE_ROOT: input });
    expect(result.code).toBe(0);
    expect((await listOf(output)).records).toHaveLength(1);
  });

  test('원고 오류면 종료 코드 1이고 줄 번호가 있는 오류를 출력하며 이전 출력을 지운다', async () => {
    const { input, output } = await makeInput(goodFiles());
    await cli(['--input', input], { NOSPHOBIA_OUTPUT_ROOT: output });
    await writeFile(join(input, '기록', '가.md'), badRecord());
    const result = await cli(['--input', input], { NOSPHOBIA_OUTPUT_ROOT: output });
    expect(result.code).toBe(1);
    expect(result.out).toMatch(/가\.md:\d+ 오류: /);
    expect(await exists(join(output, '공개'))).toBe(false);
  });

  test('입력을 읽지 못하면 한국어 오류와 종료 코드 1, 이전 출력 삭제', async () => {
    const { input, output } = await makeInput(goodFiles());
    await cli(['--input', input], { NOSPHOBIA_OUTPUT_ROOT: output });
    await rm(join(input, '설정.yaml'));
    const result = await cli(['--input', input], { NOSPHOBIA_OUTPUT_ROOT: output });
    expect(result.code).toBe(1);
    expect(result.out).toContain('원고를 읽거나 출력하지 못했습니다');
    expect(await exists(join(output, '공개'))).toBe(false);
  });

  test('다른 모듈에서 import해도 변환이 실행되지 않는다', async () => {
    const output = join(await tmp(), '생성');
    const code = `await import(${JSON.stringify(pathToFileURL(script).href)});console.log('imported')`;
    const r = await run(process.execPath, ['--input-type=module', '-e', code],
      { env: { ...process.env, NOSPHOBIA_OUTPUT_ROOT: output }, encoding: 'utf8' });
    expect(r.stdout.trim()).toBe('imported');
    expect(await exists(output)).toBe(false);
  });
});

describe('VS Code 문제 매처', () => {
  test('저장소 내부 상대 경로와 외부 절대 경로를 파일·줄로 읽는다', async () => {
    const tasks = JSON.parse(await readFile(join(repo, '.vscode', 'tasks.json'), 'utf8'));
    const [error, warning] = tasks.tasks[0].problemMatcher
      .map((m: { pattern: { regexp: string } }) => new RegExp(m.pattern.regexp));
    expect(error.exec('content/기록/임시 문서.md:24 오류: 임시 메시지')?.slice(1))
      .toEqual(['content/기록/임시 문서.md', '24', '임시 메시지']);
    expect(error.exec('E:\\Nosphobia-lore\\원고\\임시.md:24 오류: 임시 메시지')?.slice(1))
      .toEqual(['E:\\Nosphobia-lore\\원고\\임시.md', '24', '임시 메시지']);
    expect(warning.exec('content/기록/임시.md:3 경고: 임시')?.slice(1))
      .toEqual(['content/기록/임시.md', '3', '임시']);
    expect(error.test('content/기록/임시.md:3 경고: 임시')).toBe(false);
  });
});
