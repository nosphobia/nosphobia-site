import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { defineConfig } from 'vite';
import type { InlineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createPreviewPlugin, resolvePreviewRoot } from './서버.ts';

const repoRoot = resolve(import.meta.dirname, '..', '..');

/** 로컬 미리보기 전용 설정. 사이트 설정(vite.config.ts)과 합치지 않는다. */
export function createPreviewConfig(sourceRoot: string): InlineConfig {
  return {
    root: import.meta.dirname,
    configFile: false,
    publicDir: false,
    plugins: [react(), createPreviewPlugin({ sourceRoot })],
    server: { host: '127.0.0.1', open: true, fs: { allow: [repoRoot, sourceRoot] } },
    // 빌드 출력은 dist/와 공유하지 않는다. 호출자가 NOSPHOBIA_PREVIEW_DIST로 TEMP 경로를 지정한다.
    build: { outDir: process.env.NOSPHOBIA_PREVIEW_DIST ?? join(tmpdir(), 'nosphobia-preview-dist'), emptyOutDir: true },
  };
}

export default defineConfig(async () =>
  createPreviewConfig(await resolvePreviewRoot(process.env.NOSPHOBIA_PREVIEW_ROOT)));
