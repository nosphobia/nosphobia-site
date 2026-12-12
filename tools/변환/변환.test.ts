// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, test } from 'vitest';
import type { SourceBundle } from './구문.ts';
import { readSources } from './입력.ts';
import { compileProject } from './변환.ts';

test('예시 3개를 미리보기로 변환하고 보호 문구는 공개에서 제거한다', async () => {
  const bundle = await readSources('content', true);
  const result = compileProject(bundle, 'preview');
  expect(result.diagnostics.filter(d => d.severity === '오류')).toEqual([]);
  expect(result.entries.map(e => e.kind).sort()).toEqual(['event', 'record', 'reel']);
  expect(result.data.records[0].meta.id).toBe('DOC-1-1');
  const publicText = JSON.stringify(result.data);
  expect(publicText).toContain('설립되었다');
  expect(publicText).toContain('설치되었다');
  expect(publicText).not.toContain('기록보존과');
  expect(publicText).not.toContain('이 부서는 왜 지웠나');
  expect(publicText).not.toContain('본국개요-변조');
  expect(Object.values(result.protected).some(v => v.kind === 'event')).toBe(true);
  expect(result.data.reels[0].frames.find(f => f.number === 2340)?.status).toBe('미색인');
  expect(Object.values(result.protected)).toContainEqual({ kind: 'brightness', reel: 'R-0147', frame: 2350, value: 3 });
});

test('예시 DOC-1-1의 전산본: 표지·장 제목 프레임 번호·도판 없는 범위 표기', async () => {
  const result = compileProject(await readSources('content', true), 'preview');
  const digital = result.data.records[0].digital;
  expect(digital[0]).toMatchObject({ kind: 'chapter', parts: [{ kind: 'text', text: '표지' }], frame: 2333 });
  expect(digital[1]).toMatchObject({ kind: 'paragraph', parts: [{ kind: 'text', text: '1987. 3.' }] });
  expect(digital.filter((b) => b.kind === 'chapter').map((b) => b.kind === 'chapter' && b.frame))
    .toEqual([2333, 2334, 2335]);
  expect(digital.at(-1)).toMatchObject({ kind: 'notice',
    text: '※ 본 기록은 2333–2337만 전산 입력됨. 이후는 원본 필름 참조.' });
  expect(result.entries.every((e) => e.valid)).toBe(true);
  expect(result.entries.map((e) => e.source.file)).toEqual(
    ['_예시/DOC-1-1 본국 개요.md', '_예시/R-0147.md', '_예시/본국개요-변조.md']);
});

test('공개 content/는 아직 발행 원고가 없어 문서 0개가 정상이다', async () => {
  const result = compileProject(await readSources('content', false), 'publish');
  expect(result.diagnostics).toEqual([]);
  expect(result.canPublish).toBe(true);
  expect(result.data).toEqual({ records: [], reels: [] });
  expect(result.protected).toEqual({});
});

let configText: string;
beforeAll(async () => { configText = await readFile('content/설정.yaml', 'utf8'); });

const ROOT = 'E:\\임시 루트\\원고';
const bundle = (files: Record<string, string>, assets: string[] = []): SourceBundle => ({
  root: ROOT, config: { path: '설정.yaml', text: configText }, yaml: [],
  files: Object.entries(files).map(([path, text]) => ({ path, text })), assets,
});
const record = (id: string, body: string[], extra: string[] = []) => ['---', `문서번호: ${id}`,
  '제목: 임시 시험 자료', '분류: 본국 안내', '등록일: 1987-03-02', '패턴: 본문형', '보존: 전산+필름',
  '릴: R-0009', ...extra, '열람구간: 1-60', '---', ...body].join('\n');
const reel = (rows: string[]) => ['---', '릴: R-0009', '규격: 16mm', '총프레임: 100', '촬영일: 1987-04-11',
  '촬영자: 임시', '확인자: 임시', '---', '## 색인', ...rows].join('\n');
const event = (doc: string) => ['---', '연출: 임시연출', '---', `계기: ${doc} 끝까지 읽음`, '연출:',
  `- 전산본 바꾸기: ${doc} | "임시" → "바뀜"`].join('\n');
const okFiles = () => ({
  '기록/가.md': record('DOC-T1', ['@프레임 11', '가 임시'], ['프레임: 11-12', '전산입력: 11-12']),
  '기록/나.md': record('DOC-T2', ['@프레임 21', '나 임시'], ['프레임: 21-22', '전산입력: 21-22']),
  '릴/R-0009.md': reel(['11-12 | DOC-T1', '21-22 | DOC-T2']),
  '연출/임시.md': event('DOC-T1'),
});

describe('전체 변환', () => {
  test('정상 묶음: 오류 없음, 공개 가능, entries는 파일 순서', () => {
    const result = compileProject(bundle(okFiles()), 'publish');
    expect(result.diagnostics).toEqual([]);
    expect(result.canPublish).toBe(true);
    expect(result.entries).toEqual([
      { kind: 'record', id: 'DOC-T1', source: { file: '기록/가.md', line: 1 }, valid: true },
      { kind: 'record', id: 'DOC-T2', source: { file: '기록/나.md', line: 1 }, valid: true },
      { kind: 'reel', id: 'R-0009', source: { file: '릴/R-0009.md', line: 1 }, valid: true },
      { kind: 'event', id: '임시연출', source: { file: '연출/임시.md', line: 2 }, valid: true },
    ]);
  });

  test('사이트 데이터에는 진단·entries·절대 경로가 섞이지 않는다', () => {
    const result = compileProject(bundle(okFiles()), 'publish');
    expect(Object.keys(result.data).sort()).toEqual(['records', 'reels']);
    const text = JSON.stringify(result.data);
    expect(text).not.toContain('임시 루트');
    expect(text).not.toContain('severity');
    expect(text).not.toContain('valid');
  });

  test('파일 열거 순서를 바꿔도 결과가 같다', () => {
    const files = okFiles();
    const reversed = Object.fromEntries(Object.entries(files).reverse());
    expect(compileProject(bundle(reversed), 'preview')).toEqual(compileProject(bundle(files), 'preview'));
  });

  test('종류를 알 수 없는 원고는 1번 줄 오류', () => {
    const result = compileProject(bundle({ ...okFiles(), '기록/모름.md': '---\n제목: 임시\n---\n' }), 'preview');
    expect(result.diagnostics).toEqual([expect.objectContaining({ severity: '오류', code: 'UNKNOWN_FILE_KIND',
      source: { file: '기록/모름.md', line: 1 } })]);
    expect(result.canPublish).toBe(false);
    expect(result.data.records).toHaveLength(2);
  });

  test('오류 난 문서와 그 문서에 기대는 연출은 빠지고 다른 문서는 남는다', () => {
    const files = { ...okFiles(), '기록/가.md': record('DOC-T1', ['@프레임 11', '{가림 임시'],
      ['프레임: 11-12', '전산입력: 11-12']) };
    const result = compileProject(bundle(files), 'preview');
    expect(result.canPublish).toBe(false);
    expect(result.data.records.map((r) => r.meta.id)).toEqual(['DOC-T2']);
    expect(result.data.reels).toHaveLength(1);
    expect(Object.values(result.protected).some((v) => v.kind === 'event')).toBe(false);
    expect(result.entries.map((e) => [e.id, e.valid])).toEqual(
      [['DOC-T1', false], ['DOC-T2', true], ['R-0009', true], ['임시연출', false]]);
  });

  test('오류 난 릴에 기대는 문서도 빠진다', () => {
    const files = { ...okFiles(), '릴/R-0009.md': reel(['11-12 | DOC-T1', '21-22 | DOC-T2', '엉터리 줄']) };
    const result = compileProject(bundle(files), 'preview');
    expect(result.data).toEqual({ records: [], reels: [] });
    expect(result.entries.every((e) => !e.valid)).toBe(true);
  });

  test('전역 설정 오류는 전체를 무효로 한다', () => {
    const broken = { ...bundle(okFiles()), config: { path: '설정.yaml', text: '자료실_분류: 임시\n' } };
    const result = compileProject(broken, 'preview');
    expect(result.canPublish).toBe(false);
    expect(result.data).toEqual({ records: [], reels: [] });
    expect(result.protected).toEqual({});
    expect(result.diagnostics.length).toBeGreaterThan(0);
  });

  test('경고는 공개 가능 여부를 바꾸지 않는다', () => {
    const files = { ...okFiles(), '기록/가.md': record('DOC-T1', ['@프레임 11 표지', '모르는칸: 임시', '',
      '@프레임 12', '가 임시'], ['프레임: 11-12', '전산입력: 11-12']) };
    const result = compileProject(bundle(files), 'publish');
    expect(result.diagnostics.map((d) => d.severity)).toEqual(['경고']);
    expect(result.canPublish).toBe(true);
    expect(result.entries.every((e) => e.valid)).toBe(true);
  });

  test('공개 모드: 검열 색인 뒤의 기록은 오류이고 공개 데이터에 없다(미리보기는 보여 준다)', () => {
    const files = {
      ...okFiles(),
      '기록/다.md': record('DOC-B', ['@프레임 3', '검열비밀임시'], ['프레임: 3-4', '전산입력: 3-4']),
      '릴/R-0009.md': reel(['11-12 | DOC-T1', '21-22 | DOC-T2', '3-4 | DOC-B | 검열']),
    };
    const result = compileProject(bundle(files), 'publish');
    expect(result.diagnostics).toEqual([{ severity: '오류', code: 'CENSORED_RECORD_PUBLISHED',
      source: { file: '기록/다.md', line: 9 },
      message: '기록 DOC-B는 릴 R-0009의 검열 색인 3-4 뒤에 있어 공개할 수 없습니다(검열을 풀거나 상태: 초안으로 두십시오)' }]);
    expect(result.canPublish).toBe(false);
    const all = JSON.stringify({ data: result.data, protected: result.protected });
    expect(all).not.toContain('DOC-B');
    expect(all).not.toContain('검열비밀임시');

    const preview = compileProject(bundle(files), 'preview');
    expect(preview.diagnostics.filter((d) => d.severity === '오류')).toEqual([]);
    expect(preview.data.records.map((r) => r.meta.id)).toContain('DOC-B');
  });

  test('공개 모드: _예시·초안은 빠지고, 그것을 참조하는 공개 연출·색인은 오류', () => {
    const files = {
      ...okFiles(),
      '기록/나.md': record('DOC-T2', ['@프레임 21', '초안비밀임시 {가림 비침=1: 초안비침임시}'],
        ['상태: 초안', '프레임: 21-22', '전산입력: 21-22']),
      '연출/임시.md': event('DOC-T2'),
      '_예시/예시.md': ['---', '문서번호: DOC-T3', '제목: 임시 시험 자료', '분류: 본국 안내',
        '등록일: 1987-03-02', '패턴: 본문형', '---', '예시비밀임시'].join('\n'),
    };
    const result = compileProject(bundle(files), 'publish');
    const all = JSON.stringify({ data: result.data, protected: result.protected });
    expect(all).not.toContain('초안비밀임시');
    expect(all).not.toContain('초안비침임시');
    expect(all).not.toContain('예시비밀임시');
    expect(result.entries.map((e) => e.source.file)).toEqual(['기록/가.md', '릴/R-0009.md', '연출/임시.md']);
    expect(result.diagnostics.filter((d) => d.code === 'EXCLUDED_REFERENCE').map((d) => d.source))
      .toEqual([{ file: '릴/R-0009.md', line: 11 }, { file: '연출/임시.md', line: 4 }, { file: '연출/임시.md', line: 6 }]);
    expect(result.canPublish).toBe(false);

    const related = { ...files, '기록/가.md': record('DOC-T1', ['@프레임 11', '가 임시'],
      ['프레임: 11-12', '전산입력: 11-12', '관련: [DOC-T2]']) };
    const relatedResult = compileProject(bundle(related), 'publish');
    expect(relatedResult.diagnostics.filter((d) => d.code === 'EXCLUDED_REFERENCE').map((d) => d.source))
      .toContainEqual({ file: '기록/가.md', line: 11 });
    expect(compileProject(bundle(related), 'preview').diagnostics.filter((d) => d.severity === '오류')).toEqual([]);

    const preview = compileProject(bundle(files), 'preview');
    expect(preview.diagnostics.filter((d) => d.severity === '오류')).toEqual([]);
    expect(preview.data.records.map((r) => r.meta.id)).toEqual(['DOC-T3', 'DOC-T1', 'DOC-T2']);
  });
});
