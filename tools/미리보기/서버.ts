import { access, readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, isAbsolute, relative, resolve } from 'node:path';
import type { Plugin } from 'vite';
import type { Block, Diagnostic } from '../../src/공통/문서데이터.ts';
import { readSources } from '../변환/입력.ts';
import { compileProject } from '../변환/변환.ts';
import type { CompileResult } from '../변환/변환.ts';

// 이 모듈은 로컬 미리보기 전용이다. 원고 원문(sources)이 브라우저로 가므로 사이트 설정에 등록하지 않는다.

export type PreviewSnapshot = {
  result: CompileResult;
  assetUrls: Record<string, string>;
  sources: { path: string; text: string }[];
  revision: number;
};

export const defaultLoreRoot = 'E:\\Nosphobia-lore\\원고';

/** 명시 경로 > lore > content. 명시했으면 없어도 그대로 돌려줘 화면에 진단으로 보인다. */
export async function choosePreviewRoot(
  explicitRoot: string | undefined,
  exists: (path: string) => Promise<boolean>,
  loreRoot: string,
  contentRoot: string,
): Promise<string> {
  if (explicitRoot) return explicitRoot;
  return (await exists(loreRoot)) ? loreRoot : contentRoot;
}

const pathExists = (path: string) => access(path).then(() => true, () => false);

export function resolvePreviewRoot(explicitRoot?: string): Promise<string> {
  const content = resolve(import.meta.dirname, '..', '..', 'content');
  return choosePreviewRoot(explicitRoot ? resolve(explicitRoot) : undefined, pathExists,
    defaultLoreRoot, content);
}

const emptyResult = (diagnostics: Diagnostic[]): CompileResult => ({
  data: { records: [], reels: [] }, protected: {}, diagnostics, canPublish: false, entries: [],
});
const failure = (file: string, code: string, message: string): CompileResult =>
  emptyResult([{ severity: '오류', code, source: { file, line: 1 }, message }]);

function imageSources(blocks: Block[], into: Set<string>) {
  for (const block of blocks) if (block.kind === 'image') into.add(block.src);
}

/** 현재 결과(공개 + 보호)가 참조하는 도판 경로. */
function referencedImages(result: CompileResult): Set<string> {
  const found = new Set<string>();
  for (const record of result.data.records) {
    imageSources(record.digital, found);
    for (const frame of record.frames) imageSources(frame.blocks, found);
  }
  for (const value of Object.values(result.protected)) {
    if (value.kind === 'unindexed') imageSources(value.frame.blocks, found);
  }
  return found;
}

const convertFailure = (root: string, cause: unknown) => failure(root, 'PREVIEW_CONVERT_FAILED',
  `원고를 변환하다 오류가 났습니다: ${cause instanceof Error ? cause.message : String(cause)}`);

/** 입력 루트를 읽어 미리보기 모드로 변환한다. 읽기 실패는 진단이 되고 던지지 않는다. */
export async function buildSnapshot(
  root: string, revision: number, compile: typeof compileProject = compileProject,
): Promise<PreviewSnapshot> {
  let bundle;
  try {
    bundle = await readSources(root, true);
  } catch (cause) {
    const code = (cause as NodeJS.ErrnoException).code;
    let result: CompileResult;
    if (!(await pathExists(root))) {
      result = failure(root, 'PREVIEW_INPUT_MISSING', `입력 폴더를 찾을 수 없습니다: ${root}`);
    } else if (code === 'ENOENT') {
      result = failure('설정.yaml', 'PREVIEW_CONFIG_MISSING', `입력 폴더에 설정.yaml이 없습니다: ${root}`);
    } else {
      const reason = cause instanceof Error ? cause.message : String(cause);
      result = failure(root, 'PREVIEW_READ_FAILED', `원고를 읽지 못했습니다: ${reason}`);
    }
    return { result, assetUrls: {}, sources: [], revision };
  }
  let result: CompileResult;
  const assetUrls: Record<string, string> = {};
  try {
    result = compile(bundle, 'preview');
    const available = new Set(bundle.assets);
    for (const src of referencedImages(result)) {
      if (available.has(src)) {
        assetUrls[src] = `/__preview/asset?key=${encodeURIComponent(src)}&rev=${revision}`;
      }
    }
  } catch (cause) {
    return { result: convertFailure(root, cause), assetUrls: {}, sources: [], revision };
  }
  const sources = [bundle.config, ...bundle.files].map(({ path, text }) => ({ path, text }));
  return { result, assetUrls, sources, revision };
}

/**
 * 저장이 연달아 와도 한 번에 하나만 읽고, 읽는 동안 새 저장이 있었으면 그 결과는 버리고 다시 읽는다.
 * 그래서 공개(publish)되는 것은 항상 마지막 상태의 snapshot이다.
 */
export function createPreviewController(options: {
  root: string;
  build?: (root: string, revision: number) => Promise<PreviewSnapshot>;
  onPublish?: (snapshot: PreviewSnapshot) => void;
}) {
  const build = options.build ?? buildSnapshot;
  let revision = 0;
  let current: PreviewSnapshot | undefined;
  let running: Promise<void> | undefined;
  let pending = false;

  const loop = async () => {
    do {
      pending = false;
      const next = ++revision;
      let snapshot: PreviewSnapshot;
      try {
        snapshot = await build(options.root, next);
      } catch (cause) {
        snapshot = { result: convertFailure(options.root, cause), assetUrls: {}, sources: [], revision: next };
      }
      if (pending) continue;
      current = snapshot;
      options.onPublish?.(snapshot);
    } while (pending);
  };
  /** 다시 읽기를 요청한다. 반환된 약속은 요청 시점 이후의 최신 snapshot이 나오면 끝난다. */
  const refresh = () => {
    pending = true;
    // 한 번의 실패가 감시 전체를 죽이지 않도록 refresh는 거절되지 않는다.
    if (!running) running = loop().catch(() => undefined).finally(() => { running = undefined; });
    return running;
  };
  const ready = () => (current ? Promise.resolve(current) : refresh().then(() => current!));
  return { refresh, ready, get snapshot() { return current; } };
}

const mimeTypes: Record<string, string> = {
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif',
};

function isInside(root: string, path: string) {
  const rel = relative(root, path);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

/** `vscode://file/<인코딩된 절대 경로>:<줄>`. 드라이브 문자(E:)는 인코딩하지 않는다. */
export function vscodeLink(absolutePath: string, line: number) {
  const parts = absolutePath.split('\\').join('/').split('/');
  const encoded = parts.map((p, i) => (i === 0 && /^[A-Za-z]:$/.test(p) ? p : encodeURIComponent(p)));
  return `vscode://file/${encoded.join('/')}:${line}`;
}

/** Vite 서버 중 미리보기가 쓰는 부분. 시험에서는 메모리 어댑터로 바꿔 쓴다. */
export type PreviewHost = {
  middlewares: { use: (handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void };
  watcher: {
    add: (path: string) => unknown;
    on: (event: string, handler: (path: string) => void) => unknown;
  };
  ws: { send: (payload: { type: 'custom'; event: string; data: unknown }) => void };
};

const json = (res: ServerResponse, status: number, body: unknown) => {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
};

export function attachPreview(host: PreviewHost, sourceRoot: string) {
  const root = resolve(sourceRoot);
  const controller = createPreviewController({
    root,
    onPublish: ({ revision }) => host.ws.send({ type: 'custom', event: '원고:갱신', data: { revision } }),
  });

  host.middlewares.use((req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (!url.pathname.startsWith('/__preview/')) { next(); return; }
    void (async () => {
      const snapshot = await controller.ready();
      if (url.pathname === '/__preview/data') { json(res, 200, snapshot); return; }
      if (url.pathname === '/__preview/asset') {
        const key = url.searchParams.get('key') ?? '';
        const file = resolve(root, key);
        if (!Object.hasOwn(snapshot.assetUrls, key) || !isInside(root, file)) {
          json(res, 404, { message: '현재 원고가 참조하는 도판이 아닙니다' });
          return;
        }
        try {
          const bytes = await readFile(file);
          res.statusCode = 200;
          res.setHeader('Content-Type', mimeTypes[extname(file).toLowerCase()] ?? 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-store');
          res.end(bytes);
        } catch {
          json(res, 404, { message: '도판 파일을 읽지 못했습니다' });
        }
        return;
      }
      if (url.pathname === '/__preview/open') {
        const file = url.searchParams.get('file') ?? '';
        const line = Number(url.searchParams.get('line'));
        const source = snapshot.sources.find((s) => s.path === file);
        const lineCount = source ? source.text.replace(/\r\n/g, '\n').split('\n').length : 0;
        if (!source || !Number.isInteger(line) || line < 1 || line > lineCount) {
          json(res, 404, { message: '현재 원고에 없는 파일이거나 줄입니다' });
          return;
        }
        json(res, 200, { url: vscodeLink(resolve(root, file), line) });
        return;
      }
      json(res, 404, { message: '알 수 없는 미리보기 주소입니다' });
    })().catch((cause) => json(res, 500, { message: String(cause) }));
  });

  const onChange = (path: string) => {
    if (isInside(root, resolve(path))) void controller.refresh();
  };
  host.watcher.add(root);
  for (const event of ['add', 'change', 'unlink', 'addDir', 'unlinkDir']) host.watcher.on(event, onChange);
  void controller.refresh();
  return controller;
}

/** 개발 서버(serve)에서만 켜진다. 사이트 설정(vite.config.ts)에는 등록하지 않는다. */
export function createPreviewPlugin(options: { sourceRoot: string }): Plugin {
  return {
    name: 'nosphobia-preview',
    apply: 'serve',
    configureServer(server) { attachPreview(server as unknown as PreviewHost, options.sourceRoot); },
  };
}
