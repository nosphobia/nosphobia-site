import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { publicDataPlugin } from './tools/사이트/공개모듈.ts';
import { tokensPlugin } from './tools/토큰/플러그인.ts';

const outputRoot = resolve(process.env.NOSPHOBIA_OUTPUT_ROOT ?? '생성');
export default defineConfig({
  plugins: [react(), publicDataPlugin(outputRoot), tokensPlugin()],
  publicDir: false,
  build: { sourcemap: true, outDir: process.env.NOSPHOBIA_DIST_ROOT ?? 'dist' },
});
