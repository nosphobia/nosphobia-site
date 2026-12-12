// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { cp, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { readSources } from '../변환/입력.ts';
import { compileProject } from '../변환/변환.ts';
import type { PreviewSnapshot } from './서버.ts';
import { EventView, PreviewApp, SourcePanel } from './화면.tsx';

const snapshotOf = async (root: string, revision = 1): Promise<PreviewSnapshot> => {
  const bundle = await readSources(root, true);
  return { result: compileProject(bundle, 'preview'), assetUrls: {},
    sources: [bundle.config, ...bundle.files].map(({ path, text }) => ({ path, text })), revision };
};

// 임시 시험 자료: TEMP에 content를 복사해 오류 원고 하나를 더한다(경고는 메뉴에 원고 없는 페이지로 이미 있다).
const ERROR_FILE = '인트라넷/1-3_임시 오류.md';
const brokenSnapshot = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nosphobia-'));
  await cp('content', dir, { recursive: true });
  await writeFile(join(dir, ERROR_FILE), '# 1-3 임시 시험 자료\n\n@없는기호 임시 시험 자료\n', 'utf8');
  return snapshotOf(dir, 2);
};
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

describe('PreviewApp', () => {
  test('문서를 고르면 전산본은 문서 페이지 본문으로, 필름 면 칸은 2편 안내', async () => {
    const out = renderToStaticMarkup(<PreviewApp snapshot={await snapshotOf('content')} />);
    // 양식 예시 1-2 · lore 초안 사본 네 편 · 연출 하나
    expect(out.match(/class="preview-entry[ "]/g)).toHaveLength(6);
    for (const id of ['1-2', '2-1-3', '본국개요-변조']) expect(out).toContain(id);
    expect(out).toContain('<span class="preview-tag">임시</span>');
    // 첫 항목(1-2): 전산본 | 필름 면 안내
    expect(out).toContain('aria-label="문서 경로"');
    expect(out).toContain('필름 면은 쪽 배치(2편) 뒤에 보입니다.');
    expect(out).toContain('설립되었다');
    // 필름 쪽 글 · 검열 원문 · 작가 메모는 미리보기 화면에도 없다
    expect(out).not.toMatch(/설치되었다|기록보존과|이 부서는 왜 지웠나|폐지한다/u);
    // 숨은 내용 보기는 필름 면(2편)에서 쓰므로 아직 없다
    expect(out).not.toContain('숨은 내용 보기');
  });

  test('문서는 문서 이름 순으로 늘어선다', async () => {
    const out = renderToStaticMarkup(<PreviewApp snapshot={await snapshotOf('tools/시험/자료/lore초안')} />);
    const ids = [...out.matchAll(/<span class="preview-entry-id">([^<]+)<\/span>/gu)].map((m) => m[1]);
    expect(ids).toEqual(['2-1', '2-1-1', '2-1-2', '2-1-3']);
  });

  test('오류 · 경고를 집계하고, 오류 원고는 목록에 남으며 정상 문서의 전산본과 함께 보인다', async () => {
    const snapshot = await brokenSnapshot();
    const errors = snapshot.result.diagnostics.filter((d) => d.severity === '오류');
    const warnings = snapshot.result.diagnostics.filter((d) => d.severity === '경고');
    expect(errors.length).toBeGreaterThan(0);
    expect(warnings.length).toBeGreaterThan(0);
    const out = renderToStaticMarkup(<PreviewApp snapshot={snapshot} />);
    expect(out).toContain(`오류 ${errors.length}`);
    expect(out).toContain(`경고 ${warnings.length}`);
    expect(out).toMatch(/class="preview-entry invalid"/);
    for (const d of snapshot.result.diagnostics) expect(out).toContain(escape(d.message));
    expect(out).toContain('aria-label="문서 경로"');
  });

  test('진단의 원고 링크는 올바른 파일과 줄을 가리키고 원고 패널은 그 줄을 표시한다', async () => {
    const snapshot = await brokenSnapshot();
    const symbol = snapshot.result.diagnostics.find((d) => d.code === 'UNKNOWN_SYMBOL')!;
    expect(symbol.source).toEqual({ file: ERROR_FILE, line: 3 });
    const out = renderToStaticMarkup(<PreviewApp snapshot={snapshot} />);
    expect(out).toContain(`href="/__preview/open?file=${encodeURIComponent(ERROR_FILE)}&amp;line=3"`);
    expect(out).toContain(`data-file="${ERROR_FILE}" data-line="3"`);
    const source = snapshot.sources.find((s) => s.path === ERROR_FILE)!;
    const panel = renderToStaticMarkup(<SourcePanel source={source} line={3} onClose={() => {}} />);
    expect(panel).toMatch(/<div class="preview-src-line current" data-line="3"><span class="preview-src-no">3<\/span><span>@없는기호 임시 시험 자료<\/span><\/div>/u);
  });
});

describe('연출 화면', () => {
  test('계기 · 순서 · 부품과 검사 결과를 보여 주고 연출을 실행하지 않는다', async () => {
    const { result } = await snapshotOf('content');
    const entry = result.entries.find((e) => e.kind === 'event')!;
    const out = renderToStaticMarkup(<EventView entry={entry} result={result} />);
    expect(out).toContain('네 개 → 세 개');
    for (const word of ['계기', '그리고', '그다음', '끝까지 읽음', '#부서수', '표시등 깜빡임', '검사 통과']) {
      expect(out).toContain(word);
    }
  });
});
