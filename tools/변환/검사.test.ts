// 묶음 전체 검사 시험 — 원고 · 설정 값은 모두 임시 시험 자료다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import type { SourceBundle } from './구문.ts';
import { compileProject } from './변환.ts';

const repo = join(import.meta.dirname, '..', '..');
const 설정 = { path: '설정.yaml', text: readFileSync(join(repo, 'content', '설정.yaml'), 'utf8') };
const 편람 = (n: string) => `${n}:\n  이름: 임시 편람\n  한자명: 臨時便覽\n  판: 2\n  시행일: 2001-01-15\n  등록일: 2001-02-05\n`;
const 묶음 = [
  { path: '인트라넷/_묶음.yaml', text: 편람('1') + 편람('2') },
  { path: '사상체/0127_나방/_묶음.yaml', text: '등록 번호: "0127"\n근원: MT\n위해: Ag\n통제: 주의\n형태: "01"\n변칙 패턴: []\n철: 1\n편철 시작: 1997-11-20\n보존 기간: 영구\n등록일: 2001-01-12\n' },
  { path: '기록/_묶음.yaml', text: '철: 1\n편철 시작: 1999-01-01\n등록일: 2001-01-12\n' },
];
/** 작은 원고 묶음을 돌린다. 미리보기의 PAGE_MISSING(메뉴에 원고 없는 페이지) 경고는 따로 시험하므로 뺀다. */
function 돌리기(files: Record<string, string>, mode: 'publish' | 'preview' = 'preview', assets: string[] = [], 쪽없음도 = false) {
  const bundle: SourceBundle = { root: 'E:\\임시', config: 설정, yaml: [설정, ...묶음],
    files: Object.entries(files).map(([path, text]) => ({ path, text })), assets };
  const r = compileProject(bundle, mode);
  return 쪽없음도 ? r : { ...r, diagnostics: r.diagnostics.filter((d) => d.code !== 'PAGE_MISSING') };
}
const 코드줄 = (r: ReturnType<typeof 돌리기>) => r.diagnostics.map((d) => [d.code, d.source.file, d.source.line]);
const 기록 = (머리: string[] = [], 본문 = '본문') => ['---', '구분: 사건', '관련 사상체: "0127"', '인가: SC', ...머리, '---', '# 화재', 본문].join('\n');

test('같은 문서 이름 둘은 DUPLICATE_ID', () => {
  const r = 돌리기({ '기록/1284_가.md': 기록(), '기록/1284_나.md': 기록() });
  expect(코드줄(r)).toContainEqual(['DUPLICATE_ID', '기록/1284_나.md', 1]);
});

test('관련 문서가 없으면 MISSING_RELATED, 공개 모드에서 초안을 가리키면 EXCLUDED_REFERENCE', () => {
  const r = 돌리기({ '기록/1284_가.md': 기록(['관련: [기록 9999]']) });
  expect(코드줄(r)).toEqual([['MISSING_RELATED', '기록/1284_가.md', 5]]);
  const files = { '기록/1284_가.md': 기록(['관련: [기록 1285]']), '기록/1285_나.md': 기록(['상태: 초안']) };
  expect(코드줄(돌리기(files, 'publish'))).toEqual([['EXCLUDED_REFERENCE', '기록/1284_가.md', 5]]);
  expect(돌리기(files, 'preview').diagnostics).toEqual([]);
});

describe('기록 번호', () => {
  test('본문의 틀린 기록 번호는 그 줄을 가리키는 오류', () => {
    const r = 돌리기({ '인트라넷/2-1_정의.md': '# 2-1 정의\n\n근거 0127-0035-1284.' });
    expect(r.diagnostics.map((d) => [d.code, d.source.line])).toContainEqual(['RECORD_CHECK_DIGIT', 3]);
  });
  test('머리칸 값의 틀린 기록 번호도 그 칸 줄', () => {
    const r = 돌리기({ '기록/1285_가.md': 기록(['장소: 0127-0035-1284 현장']) });
    expect(코드줄(r)).toEqual([['RECORD_CHECK_DIGIT', '기록/1285_가.md', 5]]);
  });
  test('있는 기록인데 앞 두 묶음이 지금 번호와 다르면 경고, 없는 기록은 괜찮다', () => {
    const r = 돌리기({ '기록/1284_가.md': 기록(), '인트라넷/2-1_정의.md': '# 2-1 정의\n근거 0000-0016-1284, 0127-0031-1285.' });
    expect(r.diagnostics.map((d) => [d.code, d.severity, d.source.line])).toEqual([['RECORD_PREFIX_DIFFERS', '경고', 2]]);
  });
});

describe('표식', () => {
  test('한 문서에 같은 표식 둘은 MARK_DUPLICATE', () => {
    const r = 돌리기({ '인트라넷/2-1_정의.md': '# 2-1 정의\n가{#표}\n\n나{#표}' });
    expect(r.diagnostics.map((d) => [d.code, d.source.line])).toEqual([['MARK_DUPLICATE', 4]]);
  });
  test('연출 · 열람구간이 없는 표식을 가리키면 MARK_NOT_FOUND', () => {
    const r = 돌리기({
      '인트라넷/2-1_정의.md': '---\n열람구간: "#없음"\n---\n# 2-1 정의\n가{#있음}',
      '연출/가.md': '---\n연출: 가\n---\n계기: 2-1 #있음 봄\n그리고: 2-1 #모름 봄\n연출:\n- 소리: 기록',
    });
    expect(코드줄(r)).toEqual([['MARK_NOT_FOUND', '연출/가.md', 5], ['MARK_NOT_FOUND', '인트라넷/2-1_정의.md', 2]].sort());
  });
});

test('각주: 정의 없는 참조 · 쓰지 않은 정의(경고) · 같은 라벨 정의 둘, 필름만 안 정의는 전산본에 없음', () => {
  const r = 돌리기({ '인트라넷/2-1_정의.md': '# 2-1 정의\n가[^1] 나[^2] 다[^3]\n[^1]: 하나\n[^1]: 또\n[^4]: 넷\n::: 필름만\n[^3]: 필름 쪽\n:::' });
  expect(r.diagnostics.map((d) => [d.code, d.severity, d.source.line])).toEqual([
    ['FOOTNOTE_UNDEFINED', '오류', 2], ['FOOTNOTE_UNDEFINED', '오류', 2], ['FOOTNOTE_DUPLICATE', '오류', 4], ['FOOTNOTE_UNUSED', '경고', 5]]);
});

test('목록 번호가 비면 경고', () => {
  const r = 돌리기({ '인트라넷/2-1_정의.md': '# 2-1 정의\n1. 가\n2. 나\n4. 라' });
  expect(r.diagnostics.map((d) => [d.code, d.severity])).toContainEqual(['LIST_NUMBER_GAP', '경고']);
  const 아래 = 돌리기({ '인트라넷/2-1_정의.md': '# 2-1 정의\n1. 가\n   가. 하나\n   다. 셋' });
  expect(아래.diagnostics.map((d) => [d.code, d.source.line])).toEqual([['LIST_NUMBER_GAP', 4]]);
  expect(돌리기({ '인트라넷/2-1_정의.md': '# 2-1 정의\n1. 가\n   가. 하나\n2. 나' }).diagnostics).toEqual([]);
});

test('하위 소제목 · 발췌는 임시 모양 경고(문서마다 종류별로 한 번)', () => {
  const r = 돌리기({ '인트라넷/2-1_정의.md': '# 2-1 정의\n## 가\n### 하위\n> 발췌\n\n### 또\n\n> 또' });
  expect(r.diagnostics.filter((d) => d.code === 'TEMPORARY_FORM').map((d) => [d.severity, d.source.line])).toEqual([['경고', 3], ['경고', 4]]);
});

test('보존: 전산 문서의 필름 기호는 그 줄 오류(게시판도 전산)', () => {
  const r = 돌리기({ '인트라넷/2-1_정의.md': '---\n보존: 전산\n---\n# 2-1 정의\n본문\n@새쪽\n둘째' });
  expect(r.diagnostics.map((d) => [d.code, d.source.line])).toContainEqual(['DIGITAL_WITH_FILM', 6]);
  const 게시 = 돌리기({ '게시판/4-2_상황전파/216_발령.md': '---\n게시 부서: 상황실\n게시일: 2001-03-02\n---\n# 발령\n::: 필름만\n!메모 왼쪽위 | 임시\n:::' });
  expect(게시.diagnostics.map((d) => [d.code, d.source.line])).toEqual([['DIGITAL_WITH_FILM', 6]]);
});

test('도판 파일이 없거나 도판 폴더 밖이면 MISSING_ASSET', () => {
  const r = 돌리기({ '인트라넷/2-1_정의.md': '# 2-1 정의\n![사진: 가](도판/있음.png)\n![사진: 나](도판/없음.png)\n![그림: 다](../밖.png)' }, 'preview', ['도판/있음.png']);
  expect(r.diagnostics.map((d) => [d.code, d.source.line])).toEqual([['MISSING_ASSET', 3], ['MISSING_ASSET', 4]]);
});

test('연출이 없는 문서 · 전산본에 없는 문장을 가리키면 오류', () => {
  const r = 돌리기({
    '인트라넷/2-1_정의.md': '# 2-1 정의\n본국은 {검열: 네 개}의 부서',
    '연출/가.md': '---\n연출: 가\n---\n계기: 2-2 문서 엶\n연출:\n- 전산본 바꾸기: 2-1 | "네 개" → "세 개"',
  });
  expect(코드줄(r)).toEqual([['MISSING_EVENT_DOCUMENT', '연출/가.md', 4], ['REPLACEMENT_NOT_FOUND', '연출/가.md', 6]]);
});

test('연출이 비공개 문서를 가리키면 EXCLUDED_REFERENCE, 권한 없음 문서의 전산본은 바꿀 수 없다(최종 검토)', () => {
  const r = 돌리기({
    '기록/1284_가.md': 기록(['공개: 비공개']),
    '인트라넷/1-4_지휘.md': '# 1-4 지휘 체계\n네 개 임시',
    '연출/가.md': '---\n연출: 가\n---\n계기: 기록 1284 끝까지 읽음\n연출:\n- 전산본 바꾸기: 1-4 | "네 개" → "세 개"',
  });
  expect(코드줄(r)).toEqual([['EXCLUDED_REFERENCE', '연출/가.md', 4], ['REPLACEMENT_LOCKED', '연출/가.md', 6]]);
});

test('::: 지침 표의 셋째 줄부터는 머리칸이 되지 않아 경고', () => {
  const r = 돌리기({ '인트라넷/2-4-1_탐사.md': '# 2-4-1 탐사 지침\n::: 지침\n| 대상 | 인원 |\n|---|---|\n| 가 | 2 |\n| 나 | 3 |\n1. 조항\n:::' });
  expect(r.diagnostics.map((d) => [d.code, d.severity, d.source.line])).toEqual([['GUIDELINE_TABLE_EXTRA', '경고', 2]]);
});

test('메뉴에 본문 페이지가 있는데 원고가 없으면 미리보기에서만 PAGE_MISSING 경고', () => {
  const r = 돌리기({}, 'preview', [], true);
  expect(r.diagnostics.length).toBeGreaterThan(0);
  expect(r.diagnostics.every((d) => d.code === 'PAGE_MISSING' && d.severity === '경고')).toBe(true);
  expect(r.diagnostics.map((d) => d.message)).toContainEqual(expect.stringContaining('2-1-1'));
  expect(돌리기({}, 'publish', [], true).diagnostics).toEqual([]);
});

test('비공개 문서는 공개 목록에 없고, 권한 없음은 본문이 비어 있다', () => {
  const r = 돌리기({
    '기록/1284_비공개.md': 기록(['공개: 비공개'], '비공개본문임시'),
    '인트라넷/1-4_지휘.md': '# 1-4 지휘 체계\n잠긴본문임시',
    '인트라넷/1-1_개요.md': '# 1-1 개요\n열린본문임시',
  }, 'publish');
  expect(r.diagnostics).toEqual([]);
  expect(r.data.문서.map((d) => [d.이름, d.공개, d.본문.length])).toEqual([['1-1', '열람', 1], ['1-4', '권한 없음', 0]]);
  const text = JSON.stringify(r.data);
  expect(text).not.toMatch(/비공개본문임시|잠긴본문임시/u);
  expect(text).toContain('열린본문임시');
  expect(r.data.메뉴.length).toBeGreaterThan(0);
});
