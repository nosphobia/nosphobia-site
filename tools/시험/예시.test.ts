// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { readSources } from '../변환/입력.ts';
import { compileProject } from '../변환/변환.ts';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('원본 예시를 미리보기로 변환하면 오류가 없고 전산 쪽 판과 변조 규칙이 보존된다', async () => {
  const result = compileProject(await readSources(join(repoRoot, 'content'), true), 'preview');
  expect(result.diagnostics.filter((d) => d.severity === '오류')).toEqual([]);
  expect(result.entries.map((e) => e.kind)).toEqual(['event', ...Array(5).fill('document')]);
  const doc = result.data.문서.find((d) => d.이름 === '1-2')!;
  expect([doc.이름, doc.제목, doc.편람, doc.등록]).toEqual(['1-2', '본국 개요', '本局案內 · 제 2 판', '『본국 안내』 제2판 · 2001. 2. 5. 등록']);
  expect(doc.본문.map((b) => b.종류)).toEqual(['도입', '소제목', '문단', '표기', '검열']);
  const digital = JSON.stringify(doc.본문);
  expect(digital).toContain('설립되었다');
  expect(digital).not.toMatch(/설치되었다|기록보존과|이 부서는 왜 지웠나|1975년|폐지한다/u);
  const events = Object.values(result.protected).flatMap((v) => (v.kind === 'event' ? [v.event] : []));
  expect(events).toHaveLength(1);
  expect(events[0].id).toBe('본국개요-변조');
  expect(events[0].triggers[1]).toMatchObject({ name: '표식 봄', documentId: '1-2', mark: '부서수' });
  expect(events[0].actions[0].replacement).toEqual({ from: '네 개', to: '세 개' });
  expect(JSON.stringify(result.data)).not.toMatch(/본국개요-변조|"세 개"/u);
});

test('일반 공개 변환은 예시와 초안을 제외하면서 해석 오류는 0이다', async () => {
  const result = compileProject(await readSources(join(repoRoot, 'content'), false), 'publish');
  expect(result.diagnostics).toEqual([]);
  expect(result.entries).toEqual([]);
  expect(result.data.문서).toEqual([]);
  expect(result.protected).toEqual({});
});
