import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { resolvePreviewRoot } from './서버.ts';
import { createPreviewConfig } from './vite.config.ts';

export async function main(argv: string[]) {
  const flag = argv.indexOf('--input');
  const input = flag >= 0 ? argv[flag + 1] : undefined;
  if (flag >= 0 && !input) {
    console.log('--input 뒤에 원고 폴더 경로를 적어야 합니다');
    return 1;
  }
  const root = await resolvePreviewRoot(input);
  console.log(`미리보기 입력: ${root}`);
  const server = await createServer(createPreviewConfig(root));
  await server.listen();
  server.printUrls();
  return undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  void main(process.argv.slice(2)).then((code) => { if (code !== undefined) process.exitCode = code; });
}
