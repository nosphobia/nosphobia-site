import { watch } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { formatDiagnostic } from './진단.ts';
import { repoRoot, runConversion } from './출력.ts';
import type { Diagnostic } from '../../src/공통/문서데이터.ts';

/** 저장소 안의 파일은 content/...처럼, 밖의 파일은 절대 경로로 보인다. */
function displayDiagnostic(d: Diagnostic, inputRoot: string) {
  const absolute = resolve(inputRoot, d.source.file);
  const rel = relative(repoRoot, absolute);
  const file = rel.startsWith('..') || isAbsolute(rel) ? absolute : rel.split('\\').join('/');
  return formatDiagnostic({ ...d, source: { ...d.source, file } });
}

type Paths = { inputRoot: string; outputRoot: string; 예시: boolean };

/** 한 번 변환하고 진단을 출력한다. 반환값은 종료 코드(0 정상, 1 오류). */
async function convertOnce({ inputRoot, outputRoot, 예시 }: Paths) {
  try {
    const result = await runConversion({ inputRoot, outputRoot, mode: 'publish', 예시 });
    for (const d of result.diagnostics) console.log(displayDiagnostic(d, inputRoot));
    if (!result.canPublish) {
      console.log('원고 오류로 공개 데이터를 만들지 않았습니다.');
      return 1;
    }
    console.log(`변환 완료: 문서 ${result.data.문서.length}개`);
    return 0;
  } catch (cause) {
    console.log(`원고를 읽거나 출력하지 못했습니다: ${cause instanceof Error ? cause.message : String(cause)}`);
    return 1;
  }
}

function watchInput(paths: Paths) {
  let running = false;
  let again = false;
  let timer: NodeJS.Timeout | undefined;
  const run = async () => {
    if (running) { again = true; return; }
    running = true;
    do {
      again = false;
      console.log('원고 검사 시작');
      await convertOnce(paths);
      console.log('원고 검사 완료');
    } while (again);
    running = false;
  };
  const watcher = watch(paths.inputRoot, { recursive: true }, (_event, name) => {
    // 출력 루트가 입력 안에 있어도 우리가 쓴 파일에는 반응하지 않는다.
    const out = name ? relative(paths.outputRoot, resolve(paths.inputRoot, String(name))) : '..';
    if (!out.startsWith('..') && !isAbsolute(out)) return;
    clearTimeout(timer);
    timer = setTimeout(() => { void run(); }, 100);
  });
  watcher.on('error', (e) => console.log(`원고 폴더 감시 오류: ${e.message}`));
  void run();
}

export async function main(argv: string[], env: NodeJS.ProcessEnv = process.env) {
  const flag = argv.indexOf('--input');
  const input = flag >= 0 ? argv[flag + 1] : undefined;
  if (flag >= 0 && !input) {
    console.log('--input 뒤에 입력 폴더 경로를 적어야 합니다.');
    return 1;
  }
  const paths = {
    inputRoot: resolve(input ?? env.NOSPHOBIA_SOURCE_ROOT ?? join(repoRoot, 'content')),
    outputRoot: resolve(env.NOSPHOBIA_OUTPUT_ROOT ?? join(repoRoot, '생성')),
    // --예시: 개발 화면용 — _예시/ 원고까지 넣는다(공개 빌드의 prebuild는 쓰지 않음)
    예시: argv.includes('--예시'),
  };
  if (argv.includes('--watch')) { watchInput(paths); return undefined; }
  return convertOnce(paths);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  void main(process.argv.slice(2)).then((code) => { if (code !== undefined) process.exitCode = code; });
}
