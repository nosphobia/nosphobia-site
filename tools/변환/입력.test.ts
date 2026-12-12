import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { readSources } from './입력.ts';
import { 설정읽기 } from './설정.ts';

describe('readSources', () => {
  async function makeTree() {
    const root = await mkdtemp(join(tmpdir(), 'nosphobia-'));
    const put = async (rel: string, text = '임시 시험 자료') => {
      const full = join(root, rel);
      await mkdir(join(full, '..'), { recursive: true });
      await writeFile(full, text);
    };
    await put('설정.yaml', 'a: 1');
    await put('기록/하위 폴더/임시 문서.md');
    await put('기록/README.md');
    await put('기록/.gitkeep', '');
    await put('릴/R 1.md');
    await put('연출/e.md');
    await put('도판/그림 1.png');
    await put('도판/하위/그림2.svg');
    await put('도판/.gitkeep', '');
    await put('_예시/예시.md');
    return root;
  }
  test('공백·한글 경로의 원고를 발견하고 README·점 파일·도판을 제외한다', async () => {
    const root = await makeTree();
    const bundle = await readSources(root, false);
    expect(bundle.files.map((f) => f.path)).toEqual([
      '기록/하위 폴더/임시 문서.md', '릴/R 1.md', '연출/e.md',
    ]);
    expect(bundle.files[0].text).toBe('임시 시험 자료');
    expect(bundle.config).toEqual({ path: '설정.yaml', text: 'a: 1' });
    expect(bundle.assets).toEqual(['도판/그림 1.png', '도판/하위/그림2.svg']);
    expect(bundle.root).toBe(root);
  });
  test('미리보기는 _예시를 포함한다', async () => {
    const root = await makeTree();
    const bundle = await readSources(root, true);
    expect(bundle.files.map((f) => f.path)).toContain('_예시/예시.md');
  });
  test('저장소 content의 설정은 오류 없이 읽히고 README는 원고가 아니다', async () => {
    const bundle = await readSources(join(process.cwd(), 'content'), true);
    expect(설정읽기(bundle.config).diagnostics).toEqual([]);
    expect(bundle.files.some((f) => f.path.endsWith('README.md'))).toBe(false);
    expect(bundle.files.length).toBeGreaterThan(0);
    await expect(readSources(join(process.cwd(), 'content'), false)).resolves.toMatchObject({
      files: [],
    });
  });
});

test('readSources는 설정.yaml과 _묶음.yaml을 yaml로 모은다', async () => {
  const root = await mkdtemp(join(tmpdir(), 'nosphobia-src-'));
  await mkdir(join(root, '인트라넷'), { recursive: true });
  await writeFile(join(root, '설정.yaml'), '메뉴: []\n');
  await writeFile(join(root, '인트라넷', '_묶음.yaml'), '2: {}\n');
  await writeFile(join(root, '인트라넷', '2-1_사상체정의.md'), '# 2-1 사상체 정의\n');
  const bundle = await readSources(root, false);
  expect(bundle.yaml.map((f) => f.path)).toEqual(['설정.yaml', '인트라넷/_묶음.yaml']);
  expect(bundle.files.map((f) => f.path)).toEqual(['인트라넷/2-1_사상체정의.md']);
});
