import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import type { InlineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { tokensPlugin } from '../토큰/플러그인.ts';
import { createPreviewPlugin, resolvePreviewRoot } from './서버.ts';

const repoRoot = resolve(import.meta.dirname, '..', '..');

/** 로컬 미리보기 전용 설정. 사이트 설정(vite.config.ts)과 합치지 않는다. */
export function createPreviewConfig(sourceRoot: string): InlineConfig {
  return {
    root: import.meta.dirname,
    configFile: false,
    publicDir: false,
    plugins: [react(), tokensPlugin(), createPreviewPlugin({ sourceRoot })],
    server: { host: '127.0.0.1', open: true, fs: { allow: [repoRoot, sourceRoot] } },
  };
}

export default defineConfig(async () =>
  createPreviewConfig(await resolvePreviewRoot(process.env.NOSPHOBIA_PREVIEW_ROOT)));
