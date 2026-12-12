import { mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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
    // 도판: 1편 전산본에는 그림이 없어 빈 표(2편에서 다시 복사한다)
    await writeJson(join(pub, '자산.json'), {});
    await writeJson(join(prot, '조각.json'), result.protected);
  } catch (cause) {
    // 쓰다 만 출력이 남아 빌드에 쓰이지 않게 한다.
    await clearOutputs(root);
    throw cause;
  }
}

/** 입력을 읽고 변환해 출력한다. 입력 읽기 실패 때도 이전 공개 출력을 지우고 다시 던진다. */
export async function runConversion(options: {
  inputRoot: string; outputRoot: string; mode: 'publish' | 'preview';
  예시?: boolean;   // 개발 화면: _예시/까지(초안은 여전히 뺌). 공개 빌드(prebuild)는 쓰지 않는다
}): Promise<CompileResult> {
  // 미리보기는 초안·예시를 포함하므로 사이트 빌드가 읽는 출력에 쓰면 안 된다.
  if (options.mode !== 'publish') {
    throw new Error('미리보기 모드는 공개 출력을 만들 수 없습니다(공개 변환은 publish만 가능)');
  }
  const root = checkOutputRoot(options.outputRoot, options.inputRoot);
  let bundle: SourceBundle;
  let result: CompileResult;
  try {
    bundle = await readSources(options.inputRoot, options.예시 ?? false);
    result = compileProject(bundle, options.mode, { 예시: options.예시 ?? false });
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
