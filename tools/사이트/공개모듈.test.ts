// 이 파일의 데이터는 모두 임시 시험 자료다.
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { publicDataPlugin } from './공개모듈.ts';

type Hooks = { resolveId(id: string): string | undefined; load(this: object, id: string): string | undefined };
const ctx = { addWatchFile() {} };
const load = (root: string) => {
  const plugin = publicDataPlugin(root) as unknown as Hooks;
  const id = plugin.resolveId('virtual:공개원고') as string;
  return () => plugin.load.call(ctx, id);
};
async function publicOutput(manifest: Record<string, string>) {
  const root = join(await mkdtemp(join(tmpdir(), 'nosphobia-site-')), '생성');
  await mkdir(join(root, '공개', '도판'), { recursive: true });
  await mkdir(join(root, '보호'), { recursive: true });
  await writeFile(join(root, '공개', '목록.json'), JSON.stringify({ records: [], reels: [] }));
  await writeFile(join(root, '공개', '자산.json'), JSON.stringify(manifest));
  await writeFile(join(root, '보호', '조각.json'), '{"p000001":{"kind":"tape","text":"보호문구"}}');
  return root;
}

describe('publicDataPlugin', () => {
  test('가상 모듈만 처리한다', () => {
    const plugin = publicDataPlugin('x') as unknown as Hooks;
    expect(plugin.resolveId('react')).toBeUndefined();
    expect(plugin.load.call(ctx, 'react')).toBeUndefined();
  });

  test('공개 데이터와 그림마다 ?url import를 만들고 보호 파일은 읽지 않는다', async () => {
    const root = await publicOutput({ '도판/가.svg': '도판/가.svg', '도판/나.svg': '도판/나.svg' });
    const code = load(root)() as string;
    expect(code).toContain('export const siteData = {"records":[],"reels":[]};');
    expect(code).toMatch(/import asset0 from ".*공개\/도판\/가\.svg\?url";/);
    expect(code).toContain('"도판/가.svg":asset0,"도판/나.svg":asset1');
    expect(code).not.toContain('보호');
    expect(code).not.toContain('\\');
  });

  test('자산 경로가 공개 출력 밖이면 거부한다', async () => {
    const root = await publicOutput({ '도판/가.svg': '../보호/조각.json' });
    expect(load(root)).toThrow('공개 출력 밖');
  });
});
