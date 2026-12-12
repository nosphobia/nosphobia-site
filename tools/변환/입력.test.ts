import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { classifyFrontMatter, readConfig, readFrontMatter, readSources } from './입력.ts';

const 설정 = (forms: string) =>
  `자료실_분류: [사상체]\n포털_메뉴: [본국 안내]\n문서_패턴: [본문형]\n보존_형태: [전산]\n필름_양식:\n${forms}`;

describe('readFrontMatter', () => {
  test('BOM·CRLF를 정규화해도 본문의 원본 줄 번호가 유지된다', () => {
    const result = readFrontMatter({ path: '기록/임시 문서.md',
      text: '\uFEFF---\r\n문서번호: TMP-1\r\n제목: 임시\r\n---\r\n\r\n# 임시\r\n' });
    expect(result.diagnostics).toEqual([]);
    expect(result.value?.body[1]).toEqual({ text: '# 임시', line: 6 });
    expect(result.value?.fields['제목'].source.line).toBe(3);
    expect(result.value?.fields['제목'].source.file).toBe('기록/임시 문서.md');
  });
  test('YAML 날짜는 문자열로 유지한다', () => {
    const result = readFrontMatter({ path: 'a.md', text: '---\n등록일: 1987-04-11\n---\n' });
    expect(result.value?.fields['등록일'].value).toBe('1987-04-11');
  });
  test('잘못된 YAML은 실제 줄을 가리킨다', () => {
    const result = readFrontMatter({ path: 'a.md', text: '---\n문서번호: A\n제목: [닫히지 않음\n---\n본문\n' });
    expect(result.value).toBeUndefined();
    expect(result.diagnostics[0]).toMatchObject({ severity: '오류', source: { file: 'a.md', line: 3 } });
  });
  test('중복 YAML 키는 오류다', () => {
    const result = readFrontMatter({ path: 'a.md', text: '---\n제목: 가\n제목: 나\n---\n' });
    expect(result.diagnostics).toContainEqual(expect.objectContaining({
      severity: '오류', source: { file: 'a.md', line: 3 },
    }));
  });
  test('닫히지 않은 문서 정보는 여는 --- 줄을 가리킨다', () => {
    const result = readFrontMatter({ path: 'a.md', text: '\uFEFF---\n문서번호: A\n본문\n' });
    expect(result.diagnostics).toEqual([expect.objectContaining({
      code: 'FRONT_MATTER_UNCLOSED', source: { file: 'a.md', line: 1 },
    })]);
  });
  test('문서 정보가 없으면 오류다', () => {
    const result = readFrontMatter({ path: 'a.md', text: '# 제목\n' });
    expect(result.diagnostics[0]).toMatchObject({ code: 'FRONT_MATTER_MISSING', source: { file: 'a.md', line: 1 } });
  });
  test('본문의 --- 줄은 문서 정보 안으로 읽지 않는다', () => {
    const result = readFrontMatter({ path: 'a.md', text: '---\n연출: X\n---\n연출: 본문\n---\n' });
    expect(result.value?.fields['연출'].value).toBe('X');
    expect(result.value?.body).toEqual([
      { text: '연출: 본문', line: 4 }, { text: '---', line: 5 },
    ]);
  });
  test('파일 종류를 문서번호·릴·연출로 구별한다', () => {
    const kind = (text: string) => classifyFrontMatter(readFrontMatter({ path: 'a.md', text }).value!);
    expect(kind('---\n문서번호: A\n---\n')).toBe('record');
    expect(kind('---\n릴: R-1\n---\n')).toBe('reel');
    expect(kind('---\n연출: X\n---\n')).toBe('event');
    expect(kind('---\n제목: X\n---\n')).toBe('unknown');
    expect(kind('---\n문서번호: A\n릴: R\n---\n')).toBe('record'); // 필름 기록은 '릴' 칸도 가진다
    expect(kind('---\n연출: X\n문서번호: A\n---\n')).toBe('unknown');
    expect(kind('---\n연출: X\n릴: R\n---\n')).toBe('unknown');
  });
});

describe('readConfig', () => {
  test('설정과 구현 양식 목록은 순서와 무관하게 집합으로 일치해야 한다', () => {
    const result = readConfig({ path: '설정.yaml', text:
      '자료실_분류: [사상체]\n포털_메뉴: [본국 안내]\n문서_패턴: [본문형]\n보존_형태: [전산]\n필름_양식:\n  기본: other\n  목록: [other]\n' });
    expect(result.diagnostics).toContainEqual(expect.objectContaining({
      code: 'FORM_REGISTRY_MISMATCH', source: { file: '설정.yaml', line: 7 },
    }));
  });
  test('올바른 설정을 읽는다', () => {
    const result = readConfig({ path: '설정.yaml', text: '\uFEFF' + 설정('  기본: 3prime\n  목록: [3prime]\n') });
    expect(result.diagnostics).toEqual([]);
    expect(result.value).toEqual({
      categories: ['사상체'], menus: ['본국 안내'], patterns: ['본문형'], preservations: ['전산'],
      forms: { default: '3prime', names: ['3prime'] },
    });
  });
  test('기본 양식이 목록에 없으면 오류다', () => {
    const result = readConfig({ path: '설정.yaml', text: 설정('  기본: x\n  목록: [3prime]\n') });
    expect(result.diagnostics).toContainEqual(expect.objectContaining({
      code: 'FORM_DEFAULT_UNKNOWN', source: { file: '설정.yaml', line: 6 },
    }));
  });
  test('필수 칸이 빠지면 오류다', () => {
    const result = readConfig({ path: '설정.yaml', text: '자료실_분류: [사상체]\n' });
    expect(result.diagnostics.map((d) => d.code)).toContain('CONFIG_FIELD_INVALID');
    expect(result.value).toBeUndefined();
  });
  test('중복 키와 잘못된 YAML을 보고한다', () => {
    const dup = readConfig({ path: '설정.yaml', text: '자료실_분류: [a]\n자료실_분류: [b]\n' });
    expect(dup.diagnostics[0]).toMatchObject({ source: { file: '설정.yaml', line: 2 } });
    const bad = readConfig({ path: '설정.yaml', text: '자료실_분류: [a\n' });
    expect(bad.diagnostics[0].severity).toBe('오류');
  });
});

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
  test('저장소 content의 설정은 구현 양식 목록과 일치하고 README는 원고가 아니다', async () => {
    const bundle = await readSources(join(process.cwd(), 'content'), true);
    expect(readConfig(bundle.config).diagnostics).toEqual([]);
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
