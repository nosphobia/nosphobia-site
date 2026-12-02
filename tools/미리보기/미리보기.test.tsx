import { cp, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { readSources } from '../변환/입력.ts';
import { compileProject } from '../변환/변환.ts';
import type { PreviewSnapshot } from './서버.ts';
import { EventView, PreviewApp, ReelDetail, ReelView, SourcePanel } from './화면.tsx';
import { HiddenContents } from './숨은내용.tsx';
import { hasOverflow } from './넘침.ts';

const exampleSnapshot = async (): Promise<PreviewSnapshot> => {
  const bundle = await readSources('content', true);
  return { result: compileProject(bundle, 'preview'), assetUrls: {},
    sources: [bundle.config, ...bundle.files].map(({ path, text }) => ({ path, text })), revision: 1 };
};

// 임시 시험 자료: TEMP에 예시를 복사해 오류 원고 하나와 경고 하나를 더한다.
const ERROR_FILE = '기록/임시 오류.md';
const brokenSnapshot = async (): Promise<PreviewSnapshot> => {
  const dir = await mkdtemp(join(tmpdir(), 'nosphobia-'));
  await cp('content', dir, { recursive: true });
  await writeFile(join(dir, ERROR_FILE), [
    '---', '문서번호: TMP-9', '제목: 임시 시험 자료', '분류: 임시', '등록일: 1987-03-02',
    '패턴: 본문형', '보존: 전산', '---', '', '@없는기호 임시 시험 자료', '',
  ].join('\n'), 'utf8');
  const doc = join(dir, '_예시', 'DOC-1-1 본국 개요.md');
  const text = await readFile(doc, 'utf8');
  await writeFile(doc, text.replace(/# 본국 개요(\r?\n)/u, '# 본국 개요$1임시칸: 임시 시험 자료$1'), 'utf8');
  const bundle = await readSources(dir, true);
  return { result: compileProject(bundle, 'preview'), assetUrls: {},
    sources: [bundle.config, ...bundle.files].map(({ path, text }) => ({ path, text })), revision: 2 };
};

describe('HiddenContents', () => {
  test('숨은 내용은 미리보기 오버레이를 켰을 때만 글자로 나타난다', async () => {
    const snapshot: PreviewSnapshot = { result: compileProject(await readSources('content', true), 'preview'),
      assetUrls: {}, sources: [], revision: 1 };
    const record = snapshot.result.data.records[0];
    const frame = record.frames.find(f => f.number === 2335)!;
    const off = renderToStaticMarkup(<HiddenContents frame={frame}
      store={snapshot.result.protected} visible={false} />);
    const on = renderToStaticMarkup(<HiddenContents frame={frame}
      store={snapshot.result.protected} visible={true} />);
    expect(off).not.toContain('기록보존과');
    expect(on).toContain('기록보존과');
    expect(on).toContain('이 부서는 왜 지웠나');
    expect(on).toContain('preview-hidden');
  });
});

describe('PreviewApp', () => {
  test('왼쪽 목록에 기록·릴·연출 3개와 임시·초안 표시가 나오고 기본 화면에 숨은 글자가 없다', async () => {
    const out = renderToStaticMarkup(<PreviewApp snapshot={await exampleSnapshot()} />);
    expect(out.match(/class="preview-entry[ "]/g)).toHaveLength(3);
    for (const id of ['DOC-1-1', 'R-0147', '본국개요-변조']) expect(out).toContain(id);
    expect(out).toContain('<span class="preview-tag">임시</span>');
    expect(out).toContain('<span class="preview-tag">초안</span>');
    // 첫 항목(DOC-1-1)의 양면: 전산본 | 필름 면
    expect(out).toContain('class="transcript"');
    expect(out).toContain('class="preview-film-column"');
    expect(out).toContain('설립되었다');
    expect(out).toContain('설치되었다');
    expect(out).toContain('숨은 내용 보기');
    expect(out).not.toContain('기록보존과');
    expect(out).not.toContain('이 부서는 왜 지웠나');
  });

  test('오류·경고를 집계하고, 오류 원고는 목록에 남으며 정상 문서의 양면 표시와 함께 보인다', async () => {
    const snapshot = await brokenSnapshot();
    const errors = snapshot.result.diagnostics.filter(d => d.severity === '오류');
    const warnings = snapshot.result.diagnostics.filter(d => d.severity === '경고');
    expect(errors.length).toBeGreaterThan(0);
    expect(warnings.length).toBeGreaterThan(0);
    const out = renderToStaticMarkup(<PreviewApp snapshot={snapshot} />);
    expect(out).toContain(`오류 ${errors.length}`);
    expect(out).toContain(`경고 ${warnings.length}`);
    expect(out).toContain('TMP-9');
    expect(out).toMatch(/class="preview-entry invalid"/);
    const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
    for (const d of snapshot.result.diagnostics) expect(out).toContain(escape(d.message));
    expect(out).toContain('class="transcript"');
    expect(out).toContain('class="mf-wrap"');
  });

  test('진단의 원고 링크는 올바른 파일과 줄을 가리키고 원고 패널은 그 줄을 표시한다', async () => {
    const snapshot = await brokenSnapshot();
    const symbol = snapshot.result.diagnostics.find(d => d.code === 'UNKNOWN_SYMBOL')!;
    expect(symbol.source).toEqual({ file: ERROR_FILE, line: 10 });
    const out = renderToStaticMarkup(<PreviewApp snapshot={snapshot} />);
    expect(out).toContain(`href="/__preview/open?file=${encodeURIComponent(ERROR_FILE)}&amp;line=10"`);
    expect(out).toContain(`data-file="${ERROR_FILE}" data-line="10"`);
    const source = snapshot.sources.find(s => s.path === ERROR_FILE)!;
    const panel = renderToStaticMarkup(<SourcePanel source={source} line={10} onClose={() => {}} />);
    expect(panel).toMatch(/<div class="preview-src-line current" data-line="10"><span class="preview-src-no">10<\/span><span>@없는기호 임시 시험 자료<\/span><\/div>/);
    expect(panel).toContain(`href="/__preview/open?file=${encodeURIComponent(ERROR_FILE)}&amp;line=10"`);
  });
});

describe('릴 화면', () => {
  test('색인·미색인·가림판을 색과 글자로 함께 구분한다', async () => {
    const { result } = await exampleSnapshot();
    const reel = result.data.reels[0];
    const out = renderToStaticMarkup(<ReelView reel={reel} store={result.protected} assetUrls={{}} visible={false} />);
    const count = (status: string) => (out.match(new RegExp(`data-status="${status}"`, 'g')) ?? []).length;
    expect(count('색인')).toBe(7);
    expect(count('가림판')).toBe(53);
    expect(count('미색인')).toBe(2340);
    expect(out).toContain('<span class="preview-reel-status">미</span>');
    expect(out).toContain('<span class="preview-reel-status">가</span>');
    expect(out).toContain('<span class="preview-reel-status">색</span>');
    expect(out).not.toContain('(내용은 기록 원고와 같은 기호로)');
  });

  test('미색인 내용과 가림판 아래 광도는 보호 저장소에서 읽고 값이 없으면 0이다', async () => {
    const { result } = await exampleSnapshot();
    const reel = result.data.reels[0];
    const detail = (number: number) => renderToStaticMarkup(
      <ReelDetail reel={reel} number={number} store={result.protected} assetUrls={{}} visible={false} />);
    const unindexed = detail(2345);
    expect(unindexed).toContain('(내용은 기록 원고와 같은 기호로)');
    expect(unindexed).toContain('class="mf-wrap"');
    expect(unindexed).toContain('class="preview-film-column"');
    expect(detail(2350)).toContain('가림판 아래 광도 3');
    expect(detail(2301)).toContain('가림판 아래 광도 0');
    expect(detail(2333)).toContain('DOC-1-1');
    // 공개 데이터의 릴에는 광도 값을 역으로 쓰지 않는다.
    expect(JSON.stringify(result.data.reels)).not.toContain('"value"');
  });
});

describe('연출 화면', () => {
  test('계기·순서·부품과 검사 결과를 보여 주고 연출을 실행하지 않는다', async () => {
    const { result } = await exampleSnapshot();
    const entry = result.entries.find(e => e.kind === 'event')!;
    const out = renderToStaticMarkup(<EventView entry={entry} result={result} />);
    expect(out).toContain('네 개 → 세 개');
    for (const word of ['계기', '그리고', '그다음', '끝까지 읽음', '표시등 깜빡임', '검사 통과']) {
      expect(out).toContain(word);
    }
  });
});

// 넘침 판정 논리만 가짜 치수로 확인한다. 실제 화면 넘침은 실브라우저에서 확인한다.
describe('hasOverflow', () => {
  type Box = { top: number; bottom: number; left: number; right: number };
  const box = (top: number, bottom: number, left = 0, right = 720): Box => ({ top, bottom, left, right });
  const fakePaper = (children: { rect: Box; position: string }[], scrollHeight = 1016) => {
    const styles = new Map<object, Record<string, string>>();
    const kids = children.map(c => {
      const el = { getBoundingClientRect: () => c.rect };
      styles.set(el, { position: c.position });
      return el;
    });
    const paper = {
      getBoundingClientRect: () => box(0, 1016), children: kids, scrollHeight, clientHeight: 1016,
      ownerDocument: { defaultView: { getComputedStyle: (el: object) => styles.get(el) } },
    };
    styles.set(paper, { position: 'relative', paddingBottom: '104px', borderBottomWidth: '0px' });
    return paper as unknown as HTMLElement;
  };

  test('본문이 내부 콘텐츠 하단 안이면 넘침이 아니다', () => {
    expect(hasOverflow(fakePaper([{ rect: box(96, 900), position: 'static' }]))).toBe(false);
  });
  test('scrollHeight가 그대로여도 마지막 본문 하단이 아래 여백을 침범하면 넘침이다', () => {
    expect(hasOverflow(fakePaper([{ rect: box(96, 400), position: 'static' },
      { rect: box(400, 950), position: 'static' }]))).toBe(true);
  });
  test('절대 배치 메모가 종이 경계 밖이면 넘침이고, 안이면 아니다', () => {
    expect(hasOverflow(fakePaper([{ rect: box(980, 1040, 500, 650), position: 'absolute' }]))).toBe(true);
    expect(hasOverflow(fakePaper([{ rect: box(150, 200, 500, 650), position: 'absolute' }]))).toBe(false);
  });
  test('scrollHeight가 높이를 넘으면 넘침이다', () => {
    expect(hasOverflow(fakePaper([], 1100))).toBe(true);
  });
});
