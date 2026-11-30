import { readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { normalizePath } from 'vite';
import type { Plugin } from 'vite';

const VIRTUAL_ID = 'virtual:공개원고';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

/** 사이트가 가져오는 가상 모듈. 공개 출력의 목록.json과 자산.json만 읽는다. */
export function publicDataPlugin(outputRoot: string): Plugin {
  const publicDir = resolve(outputRoot, '공개');
  return {
    name: 'nosphobia-public-data',
    resolveId(id) { return id === VIRTUAL_ID ? RESOLVED_ID : undefined; },
    load(id) {
      if (id !== RESOLVED_ID) return undefined;
      const listPath = join(publicDir, '목록.json');
      const manifestPath = join(publicDir, '자산.json');
      this.addWatchFile(listPath);
      this.addWatchFile(manifestPath);
      const data = JSON.parse(readFileSync(listPath, 'utf8')) as unknown;
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, string>;
      const imports = Object.entries(manifest).map(([key, file], index) => {
        const absolute = resolve(publicDir, file);
        const rel = relative(publicDir, absolute);
        if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
          throw new Error(`공개 자산 경로가 공개 출력 밖입니다: ${file}`);
        }
        return { key, name: `asset${index}`, path: normalizePath(absolute) + '?url' };
      });
      return imports.map((a) => `import ${a.name} from ${JSON.stringify(a.path)};`).join('\n')
        + `\nexport const siteData = ${JSON.stringify(data)};\nexport const assetUrls = {`
        + imports.map((a) => `${JSON.stringify(a.key)}:${a.name}`).join(',') + '};';
    },
  };
}
