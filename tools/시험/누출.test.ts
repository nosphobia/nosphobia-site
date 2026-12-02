// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import type { ProtectedStore, SiteData } from '../../src/공통/문서데이터.ts';
import { runConversion } from '../변환/출력.ts';
import { listFiles, scanDist } from './누출검사.ts';
import { createExampleFixture, createLeakFixture } from './원고묶음.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('소스맵과 확장자 없는 중첩 파일도 검사한다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nosphobia-scan-'));
  await mkdir(join(root, 'nested'), { recursive: true });
  await writeFile(join(root, 'nested', 'app.js.map'),
    JSON.stringify({ sourcesContent: ['SECRET_MAP_817263'] }));
  await writeFile(join(root, 'nested', 'opaque'), Buffer.from('SECRET_RAW_817264'));
  expect((await scanDist(root, ['SECRET_MAP_817263', 'SECRET_RAW_817264']))
    .map(hit => hit.marker).sort()).toEqual(['SECRET_MAP_817263', 'SECRET_RAW_817264']);
});

test('중첩 .js 파일과 UTF-8이 아닌 바이트로 둘러싸인 이진 파일도 검사한다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nosphobia-scan-'));
  await mkdir(join(root, 'a', 'b'), { recursive: true });
  await writeFile(join(root, 'a', 'b', 'chunk.js'), 'var x="SECRET_JS_817270";');
  await writeFile(join(root, 'a', 'blob.bin'), Buffer.concat([
    Buffer.from([0xff, 0xfe, 0x00, 0x80]), Buffer.from('SECRET_BIN_817271'), Buffer.from([0xc3, 0x28, 0x00])]));
  const hits = await scanDist(root, ['SECRET_JS_817270', 'SECRET_BIN_817271']);
  expect(hits.map(h => h.marker).sort()).toEqual(['SECRET_BIN_817271', 'SECRET_JS_817270']);
});

test('JSON·JS의 유니코드 이스케이프 안의 표식도 찾고, 없으면 빈 결과다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nosphobia-scan-'));
  await writeFile(join(root, 'data'), '{"a":"\\uae30\\ub85d\\ubcf4\\uc874\\uacfc","b":"\\x41BC"}');
  const hits = await scanDist(root, ['기록보존과', 'ABC', '없는표식']);
  expect(hits.map(h => h.marker).sort()).toEqual(['ABC', '기록보존과']);
  expect(hits.every(h => h.file.endsWith('data'))).toBe(true);
});

/** 실제 `npm run build`(prebuild 변환 + typecheck + vite build)를 TEMP 출력으로 실행한다. */
async function buildSite(inputRoot: string) {
  const outputRoot = await mkdtemp(join(tmpdir(), 'nosphobia-build-'));
  const generatedRoot = join(outputRoot, '생성');
  const distRoot = join(outputRoot, 'dist');
  const npmCli = process.env.npm_execpath;
  expect(npmCli).toBeTruthy();
  try {
    execFileSync(process.execPath, [npmCli!, 'run', 'build'], {
      cwd: repoRoot, encoding: 'utf8', stdio: 'pipe',
      env: { ...process.env, NODE_ENV: 'production', NOSPHOBIA_SOURCE_ROOT: inputRoot,
        NOSPHOBIA_OUTPUT_ROOT: generatedRoot, NOSPHOBIA_DIST_ROOT: distRoot },
    });
  } catch (cause) {
    const out = cause as { stdout?: string; stderr?: string };
    throw new Error(`빌드 실패\n${out.stdout ?? ''}\n${out.stderr ?? ''}`);
  }
  return { generatedRoot, distRoot };
}

test('실제 사이트 산출물 전체와 소스맵에서 모든 보호 표식을 제거한다', async () => {
  const fixture = await createLeakFixture();
  const { generatedRoot, distRoot } = await buildSite(fixture.root);
  const protectedText = await readFile(join(generatedRoot, '보호', '조각.json'), 'utf8');
  expect(protectedText).toContain('SECRET_TAPE_817261');
  expect(protectedText).toContain('SECRET_NEGATIVE_817262');
  expect(protectedText).toContain('SECRET_UNINDEXED_817263');
  expect(protectedText).toContain('SECRET_EVENT_817264');
  expect(protectedText).toContain('SECRET_REPLACEMENT_817265');
  expect(protectedText).toContain('3.14159265358979');
  expect(protectedText).not.toContain('DISCARD_BLOCKED_817266');
  expect(protectedText).not.toContain('EXCLUDED_');
  const protectedAssets = await listFiles(join(generatedRoot, '보호', '도판'));
  expect(protectedAssets.length).toBe(1);
  expect(await readFile(protectedAssets[0], 'utf8')).toContain('SECRET_ASSET_817269');
  const publicText = await readFile(join(generatedRoot, '공개', '목록.json'), 'utf8');
  expect(publicText).toContain(fixture.publicMarker);
  const store = JSON.parse(protectedText) as ProtectedStore;
  expect(Object.values(store)).toContainEqual(
    { kind: 'brightness', reel: 'R-0009', frame: 13, value: 3.14159265358979 });
  expect(JSON.stringify(JSON.parse(publicText) as SiteData)).not.toContain('3.14159265358979');
  expect(publicText).not.toContain('"kind":"brightness"');
  expect(await scanDist(join(generatedRoot, '공개'), fixture.forbidden)).toEqual([]);
  const discardOrExcluded = ['DISCARD_BLOCKED_817266', 'EXCLUDED_DRAFT_817267', 'EXCLUDED_EXAMPLE_817268'];
  expect(await scanDist(join(generatedRoot, '보호'), discardOrExcluded)).toEqual([]);
  const files = await listFiles(distRoot);
  expect(files.some(file => file.endsWith('.map'))).toBe(true);
  expect(files.some(file => file.endsWith('index.html'))).toBe(true);
  expect((await scanDist(distRoot, [fixture.publicMarker])).length).toBeGreaterThan(0);
  expect(await scanDist(distRoot, fixture.forbidden)).toEqual([]);
}, 180_000);

test('원본 예시를 복사한 묶음의 실제 빌드에도 보호 문구가 없다', async () => {
  const fixture = await createExampleFixture();
  const { generatedRoot, distRoot } = await buildSite(fixture.root);
  const store = JSON.parse(await readFile(join(generatedRoot, '보호', '조각.json'), 'utf8')) as ProtectedStore;
  const kinds = Object.values(store).map(v => v.kind);
  for (const kind of ['tape', 'negativeMemo', 'unindexed', 'brightness', 'event'] as const) {
    expect(kinds).toContain(kind);
  }
  expect(Object.values(store)).toContainEqual({ kind: 'brightness', reel: 'R-0147', frame: 2350, value: 3 });
  const publicText = await readFile(join(generatedRoot, '공개', '목록.json'), 'utf8');
  const site = JSON.parse(publicText) as SiteData;
  expect(site.records.map(r => r.meta.id)).toEqual(['DOC-1-1']);
  expect(publicText).not.toContain('"kind":"brightness"');
  expect(publicText).not.toContain('"kind":"event"');
  const files = await listFiles(distRoot);
  expect(files.some(file => file.endsWith('.map'))).toBe(true);
  expect(files.some(file => file.endsWith('index.html'))).toBe(true);
  expect((await scanDist(distRoot, ['DOC-1-1', '본국 개요'])).length).toBeGreaterThan(0);
  expect(await scanDist(distRoot, fixture.forbidden)).toEqual([]);
}, 180_000);

test('원본 _예시는 공개 변환 입력으로는 계속 빠진다', async () => {
  const outputRoot = await mkdtemp(join(tmpdir(), 'nosphobia-build-'));
  const result = await runConversion({ inputRoot: join(repoRoot, 'content'),
    outputRoot: join(outputRoot, '생성'), mode: 'publish' });
  expect(result.canPublish).toBe(true);
  expect(result.data).toEqual({ records: [], reels: [] });
  expect(result.protected).toEqual({});
});
