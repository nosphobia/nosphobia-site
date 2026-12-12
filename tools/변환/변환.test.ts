// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, test } from 'vitest';
import type { SourceBundle } from './구문.ts';
import { readSources } from './입력.ts';
import { compileProject } from './변환.ts';

test('예시를 미리보기로 변환하고 가린 원문 · 연출은 공개에서 뺀다', async () => {
  const result = compileProject(await readSources('content', true), 'preview');
  expect(result.diagnostics.filter((d) => d.severity === '오류')).toEqual([]);
  // 양식 예시 1-2와 개발 화면용 lore 초안 사본 네 편(파일 경로 순)
  expect(result.entries.map((e) => [e.kind, e.id])).toEqual([['event', '본국개요-변조'], ['document', '1-2'],
    ['document', '2-1-1'], ['document', '2-1-2'], ['document', '2-1-3'], ['document', '2-1']]);
  expect(result.data.문서.map((d) => d.이름)).toEqual(['1-2', '2-1-1', '2-1-2', '2-1-3', '2-1']);
  const publicText = JSON.stringify(result.data);
  expect(publicText).toContain('설립되었다');
  expect(publicText).not.toMatch(/설치되었다|기록보존과|이 부서는 왜 지웠나|본국개요-변조|1975년|폐지한다/u);
  expect(Object.values(result.protected).some((v) => v.kind === 'event')).toBe(true);
});

test('공개 content/는 아직 발행 원고가 없어 문서 0개가 정상이다', async () => {
  const result = compileProject(await readSources('content', false), 'publish');
  expect(result.diagnostics).toEqual([]);
  expect(result.canPublish).toBe(true);
  expect(result.data.문서).toEqual([]);
  expect(result.data.메뉴.map((m) => m.번호)).toContain('2');
  expect(result.protected).toEqual({});
});

let configText: string;
beforeAll(async () => { configText = await readFile('content/설정.yaml', 'utf8'); });

const 편람묶음 = { path: '인트라넷/_묶음.yaml',
  text: '1:\n  이름: 임시\n  한자명: 臨時\n  판: 1\n  시행일: 2001-01-15\n  등록일: 2001-02-05\n2:\n  이름: 임시\n  한자명: 臨時\n  판: 1\n  시행일: 2001-01-15\n  등록일: 2001-02-05\n' };
const ROOT = 'E:\\임시 루트\\원고';
const bundle = (files: Record<string, string>): SourceBundle => {
  const config = { path: '설정.yaml', text: configText };
  return { root: ROOT, config, yaml: [config, 편람묶음],
    files: Object.entries(files).map(([path, text]) => ({ path, text })), assets: [] };
};
const 편람 = (번호: string, 본문: string, 머리: string[] = []) =>
  [...(머리.length ? ['---', ...머리, '---'] : []), `# ${번호} 임시`, 본문].join('\n');
const event = (doc: string) => ['---', '연출: 임시연출', '---', `계기: ${doc} 끝까지 읽음`, '연출:',
  `- 전산본 바꾸기: ${doc} | "임시" → "바뀜"`].join('\n');
const okFiles = () => ({
  '인트라넷/1-1_가.md': 편람('1-1', '가 임시'),
  '인트라넷/1-2_나.md': 편람('1-2', '나 임시'),
  '연출/임시.md': event('1-1'),
  '릴/R-0009.md': '---\n릴: R-0009\n---\n아무 글',   // 릴은 2편 — 지금은 읽지 않는다
});
const 오류만 = (r: ReturnType<typeof compileProject>) => r.diagnostics.filter((d) => d.severity === '오류');

describe('전체 변환', () => {
  test('정상 묶음: 오류 없음, 공개 가능, entries는 파일 순서, 릴은 건너뜀', () => {
    const result = compileProject(bundle(okFiles()), 'publish');
    expect(result.diagnostics).toEqual([]);
    expect(result.canPublish).toBe(true);
    expect(result.entries).toEqual([
      { kind: 'document', id: '1-1', source: { file: '인트라넷/1-1_가.md', line: 1 }, valid: true },
      { kind: 'document', id: '1-2', source: { file: '인트라넷/1-2_나.md', line: 1 }, valid: true },
      { kind: 'event', id: '임시연출', source: { file: '연출/임시.md', line: 2 }, valid: true },
    ].sort((a, b) => (a.source.file < b.source.file ? -1 : 1)));
    expect(result.data.문서.map((d) => d.이름)).toEqual(['1-1', '1-2']);
    expect(Object.values(result.protected).map((v) => v.kind)).toEqual(['event']);
  });

  test('사이트 데이터에는 진단·entries·절대 경로가 섞이지 않는다', () => {
    const result = compileProject(bundle(okFiles()), 'publish');
    expect(Object.keys(result.data).sort()).toEqual(['메뉴', '문서']);
    const text = JSON.stringify(result.data);
    expect(text).not.toMatch(/임시 루트|severity|valid|임시연출|바뀜/u);
  });

  test('파일 열거 순서를 바꿔도 결과가 같다', () => {
    const files = okFiles();
    const reversed = Object.fromEntries(Object.entries(files).reverse());
    expect(compileProject(bundle(reversed), 'preview')).toEqual(compileProject(bundle(files), 'preview'));
  });

  test('자리를 알 수 없는 원고는 1번 줄 오류', () => {
    const result = compileProject(bundle({ ...okFiles(), '모름/가.md': '임시' }), 'publish');
    expect(result.diagnostics).toEqual([expect.objectContaining({ severity: '오류', code: 'UNKNOWN_FILE_KIND',
      source: { file: '모름/가.md', line: 1 } })]);
    expect(result.canPublish).toBe(false);
    expect(result.data.문서).toHaveLength(2);
  });

  test('오류 난 문서와 그 문서에 기대는 연출은 빠지고 다른 문서는 남는다', () => {
    const files = { ...okFiles(), '인트라넷/1-1_가.md': 편람('1-1', '{검열 임시') };
    const result = compileProject(bundle(files), 'preview');
    expect(result.canPublish).toBe(false);
    expect(result.data.문서.map((d) => d.이름)).toEqual(['1-2']);
    expect(Object.values(result.protected).some((v) => v.kind === 'event')).toBe(false);
    expect(result.entries.map((e) => [e.id, e.valid])).toEqual([['임시연출', false], ['1-1', false], ['1-2', true]]);
  });

  test('전역 설정 오류는 전체를 무효로 한다', () => {
    const broken = { ...bundle(okFiles()), config: { path: '설정.yaml', text: '메뉴: 임시\n' } };
    const result = compileProject(broken, 'preview');
    expect(result.canPublish).toBe(false);
    expect(result.data).toEqual({ 메뉴: [], 문서: [] });
    expect(result.protected).toEqual({});
    expect(result.diagnostics.length).toBeGreaterThan(0);
  });

  test('경고는 공개 가능 여부를 바꾸지 않는다', () => {
    const files = { ...okFiles(), '인트라넷/1-1_가.md': 편람('1-1', '1. 가 임시\n3. 다') };
    const result = compileProject(bundle(files), 'publish');
    expect(result.diagnostics.map((d) => [d.code, d.severity])).toEqual([['LIST_NUMBER_GAP', '경고']]);
    expect(result.canPublish).toBe(true);
    expect(result.entries.every((e) => e.valid)).toBe(true);
  });

  test('공개 모드: _예시·초안은 빠지고, 그것을 참조하는 공개 연출은 오류', () => {
    const files = {
      ...okFiles(),
      '인트라넷/1-2_나.md': 편람('1-2', '초안비밀임시 {검열 비침=1: 초안비침임시}', ['상태: 초안']),
      '연출/임시.md': event('1-2'),
      '_예시/인트라넷/1-3_예시.md': 편람('1-3', '예시비밀임시'),
    };
    const result = compileProject(bundle(files), 'publish');
    const all = JSON.stringify({ data: result.data, protected: result.protected });
    expect(all).not.toMatch(/초안비밀임시|초안비침임시|예시비밀임시/u);
    expect(result.entries.map((e) => e.source.file)).toEqual(['연출/임시.md', '인트라넷/1-1_가.md']);
    expect(오류만(result).map((d) => [d.code, d.source.file, d.source.line]))
      .toEqual([['EXCLUDED_REFERENCE', '연출/임시.md', 4], ['EXCLUDED_REFERENCE', '연출/임시.md', 6]]);
    expect(result.canPublish).toBe(false);

    const preview = compileProject(bundle(files), 'preview');
    expect(오류만(preview)).toEqual([]);
    expect(preview.data.문서.map((d) => d.이름)).toEqual(['1-3', '1-1', '1-2']);
  });
});
