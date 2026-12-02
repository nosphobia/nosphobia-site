import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { readSources } from '../../../tools/변환/입력.ts';
import { compileProject } from '../../../tools/변환/변환.ts';
import type { Block, RecordData } from '../../공통/문서데이터.ts';
import { Transcript } from './전산본.tsx';

const src = { file: '임시 시험 자료', line: 1 };
const make = (digital: Block[], over: Partial<RecordData['meta']> = {}): RecordData => ({
  meta: { id: 'TMP-1', title: '임시 시험 자료', category: '임시', registeredAt: '1987-03-02', pattern: '본문형',
    preservation: '전산', start: null, related: [], ...over },
  source: src, digital, frames: [],
});
const t = (text: string) => ({ kind: 'text' as const, text });
const html = (digital: Block[], over = {}) =>
  renderToStaticMarkup(<Transcript record={make(digital, over)} assetUrls={{}} />);

describe('Transcript', () => {
  test('전산본은 판 차이와 사무적 표기만 보여 준다', async () => {
    const result = compileProject(await readSources('content', true), 'preview');
    const record = result.data.records.find(r => r.meta.id === 'DOC-1-1')!;
    const out = renderToStaticMarkup(<Transcript record={record} assetUrls={{}} />);
    expect(out).toContain('class="doc"');
    expect(out).toContain('설립되었다');
    expect(out).not.toContain('설치되었다');
    expect(out).toContain('[여백 기재 사항 전산 제외]');
    expect(out).toContain('[데이터 말소]');
    expect(out).not.toContain('기록보존과');
    expect(out).not.toContain('이 부서는 왜 지웠나');
    expect(out).toContain('href="#frame-2334"');
    expect(out).toContain('원본 2334 ▸');
    expect(out).toContain('원본 필름 보존 · 릴 R-0147 · 프레임 2333–2339');
    expect(out).toContain('전산 입력 2333–2337');
    expect(out).toContain('최초 등록 1987. 03. 02.');
    expect(out).toContain('<span class="r">██████</span>');
    // 표지 제목은 문서 머리와 중복되지 않는다
    expect(out.match(/본국 개요/g)).toHaveLength(1);
  });

  test('문단 안 줄바꿈은 <br/>로 유지된다', () => {
    expect(html([{ kind: 'paragraph', parts: [t('가\n나')], source: src }])).toContain('가<br/>나');
  });

  test('굵게·표·항목 번호', () => {
    const out = html([
      { kind: 'paragraph', parts: [{ kind: 'bold', parts: [t('강조')] }], source: src },
      { kind: 'table', rows: [[[t('칸1')], [t('칸2')]]], source: src },
      { kind: 'item', label: '가.', parts: [t('하나')], source: src },
      { kind: 'item', label: '나.', parts: [t('둘')], source: src },
    ]);
    expect(out).toContain('<b>강조</b>');
    expect(out).toContain('<td>칸1</td>');
    expect(out).toContain('가. 하나<br/>나. 둘');
  });

  test('표지 메타 행과 결재 생략, 주석 기호', () => {
    const out = html([
      { kind: 'chapter', parts: [t('표지')], roman: null, frame: 7, source: src },
      { kind: 'paragraph', parts: [t('작성 · 1987. 3. · 부제')], source: src },
      { kind: 'notice', text: '[필적·날인 생략]', source: src },
      { kind: 'note', parts: [t('주석')], source: src },
    ]);
    expect(out).toContain('작성 · 1987. 3. · 부제');
    expect(out).toContain('<p class="mk">[필적·날인 생략]</p>');
    // 작가 주석은 시스템 알림(.mk)이 아니라 일반 본문(.p)이다.
    expect(out).toContain('<p class="p">※ 주석</p>');
    expect(out).not.toContain('<p class="mk">※');
  });

  test('전산 전용 문서에는 필름 안내가 없다', () => {
    expect(html([])).not.toContain('원본 필름 보존');
  });

  test('필름 전용 문서는 실제 변환을 거쳐도 전산본문이 없다', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nosphobia-'));
    await cp('content', dir, { recursive: true });
    const file = join(dir, '_예시', 'DOC-1-1 본국 개요.md');
    const text = (await readFile(file, 'utf8'))
      .replace('보존: 전산+필름', '보존: 필름 전용').replace(/^전산입력:.*\r?\n/m, '');
    expect(text).toContain('필름 전용');
    await writeFile(file, text);
    await rm(join(dir, '_예시', '본국개요-변조.md')); // 전산본이 없는 문서를 바꾸려는 예시는 제외
    const result = compileProject(await readSources(dir, true), 'preview');
    expect(result.diagnostics.filter(d => d.severity === '오류')).toEqual([]);
    const record = result.data.records.find(r => r.meta.id === 'DOC-1-1')!;
    expect(record.meta.preservation).toBe('필름 전용');
    expect(record.frames.length).toBeGreaterThan(0); // 필름쪽 본문은 있다
    const out = renderToStaticMarkup(<Transcript record={record} assetUrls={{}} />);
    expect(out).toContain('class="doc"');
    for (const body of ['본국은', '설립', '설치', '네 개의 부서']) expect(out).not.toContain(body);
    expect(out).not.toContain('class="p"');
    expect(out).not.toContain('class="h2"');
  });
  test('HTML처럼 생긴 글은 이스케이프되고 보호 식별자는 노출되지 않는다', () => {
    const out = html([{ kind: 'paragraph', source: src, parts: [
      t('<script>x</script>'), { kind: 'tape', count: 3, hidden: { 보호: 'p000001' } }] }]);
    expect(out).not.toContain('<script>');
    expect(out).toContain('&lt;script&gt;');
    expect(out).not.toContain('p000001');
    expect(out).toContain('███');
  });
});




test('가운데 정렬 칸은 전산본 표에서도 가운데 정렬한다', () => {
  const out = html([{ kind: 'table', center: [true, false], source: src,
    rows: [[[t('번호')], [t('임시')]], [[t('1')], [t('임시 내용')]]] }]);
  expect(out).toContain('<td style="text-align:center">번호</td><td>임시</td>');
});
