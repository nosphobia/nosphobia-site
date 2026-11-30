// 이 파일의 원고 문장은 모두 임시 시험 자료다. 실제 lore 폴더는 건드리지 않는다.
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compileProject } from '../변환/변환.ts';
import { beforeAll, describe, expect, test } from 'vitest';
import { createServer } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  attachPreview, buildSnapshot, choosePreviewRoot, createPreviewController, createPreviewPlugin,
  vscodeLink,
} from './서버.ts';
import type { PreviewHost, PreviewSnapshot } from './서버.ts';
import { createPreviewConfig } from './vite.config.ts';

test('미리보기 입력 우선순위는 명시 경로, lore, content 순서다', async () => {
  const exists = async (path: string) => path.endsWith('원고');
  expect(await choosePreviewRoot('C:/임시', exists, 'E:/Nosphobia-lore/원고', 'content')).toBe('C:/임시');
  expect(await choosePreviewRoot(undefined, exists, 'E:/Nosphobia-lore/원고', 'content'))
    .toBe('E:/Nosphobia-lore/원고');
  expect(await choosePreviewRoot(undefined, async () => false, 'E:/Nosphobia-lore/원고', 'content'))
    .toBe('content');
});

let configText: string;
beforeAll(async () => { configText = await readFile('content/설정.yaml', 'utf8'); });

const record = (id: string, body: string[], extra: string[] = []) => ['---', `문서번호: ${id}`,
  '제목: 임시 시험 자료', '분류: 본국 안내', '등록일: 1987-03-02', '패턴: 본문형', '보존: 전산+필름',
  '릴: R-0009', ...extra, '열람구간: 1-60', '---', ...body].join('\n');
const reel = (rows: string[]) => ['---', '릴: R-0009', '규격: 16mm', '총프레임: 100', '촬영일: 1987-04-11',
  '촬영자: 임시', '확인자: 임시', '---', '## 색인', ...rows].join('\n');
const good = (id: string, first: number) => record(id, [`@프레임 ${first}`, '임시 본문'],
  [`프레임: ${first}-${first + 1}`, `전산입력: ${first}-${first + 1}`]);

async function write(root: string, files: Record<string, string>) {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text, 'utf8');
  }
}
async function tempRoot(files: Record<string, string>) {
  const root = await mkdtemp(join(tmpdir(), 'nosphobia-'));
  await write(root, { '설정.yaml': configText, ...files });
  return root;
}
const errorCount = (s: PreviewSnapshot) => s.result.diagnostics.filter((d) => d.severity === '오류').length;
const baseFiles = () => ({
  '기록/가.md': good('DOC-T1', 11), '기록/나.md': good('DOC-T2', 21),
  '릴/R-0009.md': reel(['11-12 | DOC-T1', '21-22 | DOC-T2']),
});
const withImage = () => ({
  ...baseFiles(),
  '기록/가.md': record('DOC-T1', ['@프레임 11', '![임시 사진](도판/a.svg)'], ['프레임: 11-12', '전산입력: 11-12']),
  '도판/a.svg': '<svg id="a"/>', '도판/b.svg': '<svg/>',
});

describe('snapshot 만들기', () => {
  test('정상 묶음은 예시를 포함해 읽고 revision을 그대로 담는다', async () => {
    const root = await tempRoot({ ...baseFiles(), '_예시/예.md': good('DOC-X', 31),
      '릴/R-0009.md': reel(['11-12 | DOC-T1', '21-22 | DOC-T2', '31-32 | DOC-X']) });
    const snap = await buildSnapshot(root, 3);
    expect(snap.revision).toBe(3);
    expect(snap.result.data.records.map((r) => r.meta.id)).toContain('DOC-X');
    expect(snap.sources.map((s) => s.path)).toContain('설정.yaml');
  });

  test('오류 문서가 있어도 정상 문서는 유지되고, 고치면 오류가 0이 된다', async () => {
    const root = await tempRoot({ ...baseFiles(), '기록/깨짐.md': '본문만 있다' });
    const broken = await buildSnapshot(root, 1);
    expect(errorCount(broken)).toBeGreaterThan(0);
    expect(broken.result.data.records.map((r) => r.meta.id)).toEqual(['DOC-T1', 'DOC-T2']);
    await write(root, {
      '기록/깨짐.md': good('DOC-T3', 41),
      '릴/R-0009.md': reel(['11-12 | DOC-T1', '21-22 | DOC-T2', '41-42 | DOC-T3']),
    });
    expect(errorCount(await buildSnapshot(root, 2))).toBe(0);
  });

  test('파일 삭제와 설정 변경이 반영된다', async () => {
    const root = await tempRoot(baseFiles());
    await rm(join(root, '기록/나.md'));
    await write(root, { '릴/R-0009.md': reel(['11-12 | DOC-T1']) });
    const removed = await buildSnapshot(root, 1);
    expect(removed.result.data.records.map((r) => r.meta.id)).toEqual(['DOC-T1']);
    expect(removed.sources.map((s) => s.path)).not.toContain('기록/나.md');
    await write(root, { '설정.yaml': configText.replace('3prime', '없는양식') });
    const changed = await buildSnapshot(root, 2);
    expect(changed.result.canPublish).toBe(false);
    expect(changed.result.data.records).toEqual([]);
  });

  test('도판은 현재 결과가 참조할 때만 주소가 생기고, 지우면 사라진다', async () => {
    const root = await tempRoot(withImage());
    const snap = await buildSnapshot(root, 5);
    expect(Object.keys(snap.assetUrls)).toEqual(['도판/a.svg']);
    expect(snap.assetUrls['도판/a.svg']).toContain('/__preview/asset?key=');
    await rm(join(root, '도판/a.svg'));
    expect(Object.keys((await buildSnapshot(root, 6)).assetUrls)).toEqual([]);
  });

  test('막힌 글자는 sources에만 있고 data·protected에는 없다', async () => {
    const root = await tempRoot({
      ...baseFiles(),
      '기록/가.md': record('DOC-T1', ['@프레임 11', '앞 {가림: 막힘글자임시} 뒤'], ['프레임: 11-12', '전산입력: 11-12']),
    });
    const snap = await buildSnapshot(root, 1);
    expect(snap.sources.find((s) => s.path === '기록/가.md')?.text).toContain('막힘글자임시');
    expect(JSON.stringify(snap.result.data)).not.toContain('막힘글자임시');
    expect(JSON.stringify(snap.result.protected)).not.toContain('막힘글자임시');
  });

  test('없는 입력 폴더와 설정 없음은 던지지 않고 진단으로 보인다', async () => {
    const missing = await buildSnapshot(join(tmpdir(), 'nosphobia-없는폴더-xyz'), 1);
    expect(missing.result.diagnostics[0]).toMatchObject({ severity: '오류', code: 'PREVIEW_INPUT_MISSING' });
    const empty = await mkdtemp(join(tmpdir(), 'nosphobia-'));
    const noConfig = await buildSnapshot(empty, 1);
    expect(noConfig.result.diagnostics[0]).toMatchObject({ code: 'PREVIEW_CONFIG_MISSING' });
    expect(noConfig.result.canPublish).toBe(false);
  });
});

describe('변환 중 예외', () => {
  test('변환이 던져도 진단 snapshot을 배포하고 다음 저장에서 계속 동작한다', async () => {
    const root = await tempRoot(baseFiles());
    const published: PreviewSnapshot[] = [];
    let fail = true;
    const controller = createPreviewController({
      root,
      build: (r, rev) => buildSnapshot(r, rev, (bundle, mode) => {
        if (fail) throw new Error('임시 시험 예외');
        return compileProject(bundle, mode);
      }),
      onPublish: (s) => published.push(s),
    });
    await controller.refresh();
    expect(published).toHaveLength(1);
    expect(published[0].result.diagnostics[0]).toMatchObject({ severity: '오류', code: 'PREVIEW_CONVERT_FAILED' });
    expect(published[0].result.data.records).toEqual([]);
    fail = false;
    await controller.refresh();
    expect(published).toHaveLength(2);
    expect(published[1].revision).toBeGreaterThan(published[0].revision);
    expect(errorCount(published[1])).toBe(0);
    // build 자체가 던져도 refresh는 거절되지 않는다.
    const throwing = createPreviewController({ root, build: async () => { throw new Error('임시'); }, onPublish: (s) => published.push(s) });
    await expect(throwing.refresh()).resolves.toBeUndefined();
    expect(published.at(-1)!.result.diagnostics[0].code).toBe('PREVIEW_CONVERT_FAILED');
  });
});

describe('연속 저장', () => {
  test('두 번 연속 저장하면 최신 revision만 배포한다', async () => {
    const published: number[] = [];
    const calls: number[] = [];
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const controller = createPreviewController({
      root: 'x',
      build: async (_root, revision) => {
        calls.push(revision);
        if (revision === 1) await gate;
        return {
          result: { data: { records: [], reels: [] }, protected: {}, diagnostics: [], canPublish: true, entries: [] },
          assetUrls: {}, sources: [], revision,
        };
      },
      onPublish: (s) => published.push(s.revision),
    });
    const first = controller.refresh();
    const second = controller.refresh();
    release();
    await Promise.all([first, second]);
    expect(calls).toEqual([1, 2]);
    expect(published).toEqual([2]);
    expect(controller.snapshot?.revision).toBe(2);
  });
});

function fakeHost() {
  const handlers: ((req: IncomingMessage, res: ServerResponse, next: () => void) => void)[] = [];
  const watchers: Record<string, (path: string) => void> = {};
  const sent: { event: string; data: unknown }[] = [];
  const added: string[] = [];
  const host: PreviewHost = {
    middlewares: { use: (h) => { handlers.push(h); } },
    watcher: { add: (p) => { added.push(p); }, on: (e, h) => { watchers[e] = h; } },
    ws: { send: (p) => { sent.push(p); } },
  };
  const request = (url: string) => new Promise<{ status: number; headers: Record<string, string>; body: Buffer; next: boolean }>((done) => {
    const headers: Record<string, string> = {};
    const res = {
      statusCode: 200,
      setHeader: (k: string, v: string) => { headers[k] = v; },
      end: (b: string | Buffer) => done({ status: res.statusCode, headers, body: Buffer.from(b), next: false }),
    } as unknown as ServerResponse;
    handlers[0]({ url } as IncomingMessage, res, () => done({ status: 0, headers, body: Buffer.alloc(0), next: true }));
  });
  return { host, watchers, sent, added, request };
}

describe('미들웨어와 감시', () => {
  test('data·asset·open 주소와 저장 감시', async () => {
    const root = await tempRoot(withImage());
    const fake = fakeHost();
    const controller = attachPreview(fake.host, root);
    expect(fake.added).toEqual([root]);

    expect((await fake.request('/다른')).next).toBe(true);
    const data = JSON.parse((await fake.request('/__preview/data')).body.toString()) as PreviewSnapshot;
    expect(data.result.data.records.length).toBe(2);
    expect(fake.sent.at(-1)).toEqual({ type: 'custom', event: '원고:갱신', data: { revision: data.revision } });

    const asset = await fake.request(data.assetUrls['도판/a.svg']);
    expect(asset.status).toBe(200);
    expect(asset.headers['Content-Type']).toBe('image/svg+xml');
    expect(asset.body.toString()).toBe('<svg id="a"/>');
    expect((await fake.request(`/__preview/asset?key=${encodeURIComponent('도판/b.svg')}`)).status).toBe(404);
    expect((await fake.request(`/__preview/asset?key=${encodeURIComponent('../설정.yaml')}`)).status).toBe(404);

    const open = JSON.parse((await fake.request(`/__preview/open?file=${encodeURIComponent('기록/가.md')}&line=3`)).body.toString());
    expect(open.url).toBe(vscodeLink(join(root, '기록', '가.md'), 3));
    expect(open.url.startsWith('vscode://file/')).toBe(true);
    expect((await fake.request(`/__preview/open?file=${encodeURIComponent('기록/없음.md')}&line=1`)).status).toBe(404);
    expect((await fake.request(`/__preview/open?file=${encodeURIComponent('기록/가.md')}&line=999`)).status).toBe(404);

    // 저장(삭제) → 감시 콜백 → 최신 snapshot과 갱신 알림. 루트 밖 변경은 무시한다.
    await rm(join(root, '기록/나.md'));
    await write(root, { '릴/R-0009.md': reel(['11-12 | DOC-T1']) });
    const before = fake.sent.length;
    fake.watchers.change(join(tmpdir(), '무관.md'));
    fake.watchers.unlink(join(root, '기록/나.md'));
    await controller.refresh();
    expect(fake.sent.length).toBeGreaterThan(before);
    const latest = controller.snapshot!;
    expect(latest.result.data.records.map((r) => r.meta.id)).toEqual(['DOC-T1']);
    expect((fake.sent.at(-1)!.data as { revision: number }).revision).toBe(latest.revision);
  });

  test('vscodeLink는 드라이브 문자를 두고 나머지를 인코딩한다', () => {
    expect(vscodeLink('E:\\원고 폴더\\가.md', 7))
      .toBe('vscode://file/E:/%EC%9B%90%EA%B3%A0%20%ED%8F%B4%EB%8D%94/%EA%B0%80.md:7');
  });
});

describe('Vite 설정 격리', () => {
  test('플러그인은 serve 전용이고 사이트 설정에는 등록되지 않는다', async () => {
    expect(createPreviewPlugin({ sourceRoot: 'x' }).apply).toBe('serve');
    const site = await readFile('vite.config.ts', 'utf8');
    expect(site).not.toMatch(/미리보기/);
    const config = createPreviewConfig('C:/입력');
    expect(config.server).toMatchObject({ host: '127.0.0.1', open: true });
    expect(config.server?.fs?.allow).toContain('C:/입력');
    expect(String(config.build?.outDir)).not.toMatch(/Nosphobia-site[\\/]dist$/);
    const own = await readFile('tools/미리보기/vite.config.ts', 'utf8');
    expect(own).not.toMatch(/from ['"]\.\.\/\.\.\/vite\.config/);
  });

  test('실제 Vite 서버(127.0.0.1)가 data를 제공하고 정상 종료된다', async () => {
    const root = await tempRoot(baseFiles());
    const config = createPreviewConfig(root);
    const server = await createServer({
      ...config, logLevel: 'silent',
      server: { ...config.server, open: false, port: 0, watch: null },
    });
    try {
      await server.listen();
      const address = server.httpServer!.address() as { address: string; port: number };
      expect(address.address).toBe('127.0.0.1');
      const response = await fetch(`http://127.0.0.1:${address.port}/__preview/data`);
      const data = await response.json() as PreviewSnapshot;
      expect(data.result.data.records.length).toBe(2);
    } finally {
      await server.close();
    }
  });
});
