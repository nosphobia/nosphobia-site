// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { readSources } from '../변환/입력.ts';
import { compileProject } from '../변환/변환.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('원본 예시 3개를 미리보기로 변환하면 오류가 없고 양쪽 판과 변조 규칙이 보존된다', async () => {
  const result = compileProject(await readSources(join(repoRoot, 'content'), true), 'preview');
  expect(result.diagnostics.filter(d => d.severity === '오류')).toEqual([]);
  expect(result.entries.map(e => e.kind).sort()).toEqual(['event', 'record', 'reel']);
  expect(result.data.records).toHaveLength(1);
  expect(result.data.reels).toHaveLength(1);
  const record = result.data.records[0];
  const digital = JSON.stringify(record.digital);
  const film = JSON.stringify(record.frames);
  expect(digital).toContain('설립되었다');
  expect(digital).not.toContain('설치되었다');
  expect(film).toContain('설치되었다');
  expect(film).not.toContain('설립되었다');
  const events = Object.values(result.protected).flatMap(v => (v.kind === 'event' ? [v.event] : []));
  expect(events).toHaveLength(1);
  expect(events[0].id).toBe('본국개요-변조');
  expect(events[0].actions[0].replacement).toEqual({ from: '네 개', to: '세 개' });
  expect(JSON.stringify(result.data)).not.toContain('본국개요-변조');
  expect(JSON.stringify(result.data)).not.toContain('"세 개"');
});

test('일반 공개 변환은 예시와 초안을 제외하면서 해석 오류는 0이다', async () => {
  const result = compileProject(await readSources(join(repoRoot, 'content'), false), 'publish');
  expect(result.diagnostics).toEqual([]);
  expect(result.entries).toEqual([]);
  expect(result.data).toEqual({ records: [], reels: [] });
  expect(result.protected).toEqual({});
});
