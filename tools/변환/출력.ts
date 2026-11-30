import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Block, ProtectedStore, SiteData } from '../../src/공통/문서데이터.ts';
import type { SourceBundle } from './구문.ts';
import { readSources } from './입력.ts';
import { compileProject } from './변환.ts';
import type { CompileResult } from './변환.ts';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** 오류가 있어 공개 데이터를 만들지 않았다는 신호. 이전 출력은 이미 지워진 뒤다. */
export class OutputBlockedError extends Error {
  constructor() { super('원고 오류로 공개 데이터를 만들지 않았습니다'); }
}

const fold = (path: string) => (process.platform === 'win32' ? path.toLowerCase() : path);
const isInside = (parent: string, child: string) => {
  const rel = relative(fold(resolve(parent)), fold(resolve(child)));
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
};

/** 지울 수 있는 출력 루트인지 확인한다: 저장소의 생성/ 이거나 TEMP 아래의 다른 폴더여야 한다. */
function checkOutputRoot(outputRoot: string, inputRoot: string) {
  const root = resolve(outputRoot);
  const official = fold(root) === fold(join(repoRoot, '생성'));
  if (!official && !isInside(tmpdir(), root)) {
    throw new Error(`출력 루트를 쓸 수 없습니다(저장소의 생성/ 또는 TEMP 아래만 허용): ${root}`);
  }
  for (const dir of [join(root, '공개'), join(root, '보호')]) {
    // dir가 입력·저장소 루트와 같거나 그 상위이면 지우면 안 된다.
    const contains = [inputRoot, repoRoot].some((g) => fold(resolve(g)) === fold(dir) || isInside(dir, g));
    if (contains || isInside(inputRoot, dir)) {
      throw new Error(`출력 폴더가 입력 루트나 저장소 루트와 겹칩니다: ${dir}`);
    }
  }
  return root;
}

async function clearOutputs(root: string) {
  await rm(join(root, '공개'), { recursive: true, force: true });
  await rm(join(root, '보호'), { recursive: true, force: true });
}

const imagesOf = (blocks: Block[]) => blocks.flatMap((b) => (b.kind === 'image' ? [b.src] : []));
const publicImages = (data: SiteData) => data.records.flatMap((r) =>
  [...imagesOf(r.digital), ...r.frames.flatMap((f) => imagesOf(f.blocks))]);
const protectedImages = (store: ProtectedStore) => Object.values(store).flatMap((v) =>
  (v.kind === 'unindexed' ? imagesOf(v.frame.blocks) : []));

/** 논리 경로(도판/…)의 파일을 <dir>/도판/…으로 복사하고 논리 경로 → 출력 상대 경로 표를 돌려준다. */
async function copyAssets(bundle: SourceBundle, srcs: string[], dir: string) {
  const known = new Map(bundle.assets.map((a) => [a.normalize('NFC'), a]));
  const manifest: Record<string, string> = {};
  for (const src of [...new Set(srcs)].sort()) {
    const asset = known.get(src.normalize('NFC'));
    if (asset === undefined) continue;
    const from = resolve(bundle.root, asset);
    const to = resolve(dir, asset);
    if (!isInside(bundle.root, from) || !isInside(dir, to)) {
      throw new Error(`도판 경로가 허용 범위를 벗어납니다: ${src}`);
    }
    await mkdir(dirname(to), { recursive: true });
    await copyFile(from, to);
    manifest[src] = asset;
  }
  return manifest;
}

const writeJson = (path: string, value: unknown) => writeFile(path, JSON.stringify(value), 'utf8');

/** 공개·보호 출력을 매번 새로 만든다. 오류가 있으면 이전 출력을 지우고 던진다. */
export async function writeOutputs(bundle: SourceBundle, result: CompileResult, outputRoot: string) {
  const root = checkOutputRoot(outputRoot, bundle.root);
  await clearOutputs(root);
  if (!result.canPublish) throw new OutputBlockedError();
  try {
    const pub = join(root, '공개');
    const prot = join(root, '보호');
    await mkdir(pub, { recursive: true });
    await mkdir(prot, { recursive: true });
    await writeJson(join(pub, '목록.json'), result.data);
    await writeJson(join(pub, '자산.json'), await copyAssets(bundle, publicImages(result.data), pub));
    await writeJson(join(prot, '조각.json'), result.protected);
    await writeJson(join(prot, '자산.json'), await copyAssets(bundle, protectedImages(result.protected), prot));
  } catch (cause) {
    // 쓰다 만 출력이 남아 빌드에 쓰이지 않게 한다.
    await clearOutputs(root);
    throw cause;
  }
}

/** 입력을 읽고 변환해 출력한다. 입력 읽기 실패 때도 이전 공개 출력을 지우고 다시 던진다. */
export async function runConversion(options: {
  inputRoot: string; outputRoot: string; mode: 'publish' | 'preview';
}): Promise<CompileResult> {
  // 미리보기는 초안·예시를 포함하므로 사이트 빌드가 읽는 출력에 쓰면 안 된다.
  if (options.mode !== 'publish') {
    throw new Error('미리보기 모드는 공개 출력을 만들 수 없습니다(공개 변환은 publish만 가능)');
  }
  const root = checkOutputRoot(options.outputRoot, options.inputRoot);
  let bundle: SourceBundle;
  let result: CompileResult;
  try {
    bundle = await readSources(options.inputRoot, false);
    result = compileProject(bundle, options.mode);
  } catch (cause) {
    await clearOutputs(root);
    throw cause;
  }
  try {
    await writeOutputs(bundle, result, options.outputRoot);
  } catch (cause) {
    if (!(cause instanceof OutputBlockedError)) throw cause;
  }
  return result;
}
