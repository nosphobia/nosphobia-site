// Vite 가상 모듈 `virtual:토큰.css` — design/tokens.json이 바뀌면 다시 만든다.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { 토큰CSS } from './토큰CSS.ts';

const 가상 = 'virtual:토큰.css', 풀린 = '\0virtual:토큰.css';
export function tokensPlugin(): Plugin {
  const 파일 = resolve('design/tokens.json');
  return {
    name: '관리국-토큰',
    resolveId: (id) => (id === 가상 ? 풀린 : undefined),
    load(id) {
      if (id !== 풀린) return;
      this.addWatchFile(파일);
      return 토큰CSS(JSON.parse(readFileSync(파일, 'utf8')));
    },
  };
}
