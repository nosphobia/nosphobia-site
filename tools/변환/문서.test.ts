// 논리문서 조립 시험 — 원고 · 설정 값은 모두 임시 시험 자료다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import type { SourceBundle, SourceFile } from './구문.ts';
import { 문서조립 } from './문서.ts';
import { 묶음읽기 } from './묶음.ts';
import { 설정읽기 } from './설정.ts';
import { readSources } from './입력.ts';

const 자료 = join(import.meta.dirname, '..', '시험', '자료');
const 메뉴 = { path: '설정.yaml', text: readFileSync(join(자료, '메뉴.yaml'), 'utf8') };

function 맥락(bundle: Pick<SourceBundle, 'yaml'>) {
  const 설정 = 설정읽기(bundle.yaml.find((f) => f.path === '설정.yaml')!);
  const 묶음 = 묶음읽기(bundle.yaml.filter((f) => f.path.endsWith('_묶음.yaml')));
  expect([...설정.diagnostics, ...묶음.diagnostics]).toEqual([]);
  return { 설정: 설정.value!, 묶음: 묶음.value! };
}
const 편람묶음 = { path: '인트라넷/_묶음.yaml',
  text: '2:\n  이름: 직무 편람\n  한자명: 職務便覽\n  판: 3\n  시행일: 2001-01-15\n  등록일: 2001-02-05\n' };
const 나방묶음 = { path: '사상체/0127_나방/_묶음.yaml',
  text: '등록 번호: "0127"\n근원: MT 잠정\n위해: Ag\n통제: 주의\n형태: "01"\n변칙 패턴: [음향, 모방]\n철: 1\n편철 시작: 1997-11-20\n보존 기간: 영구\n등록일: 2001-01-12\n' };
const 작은맥락 = 맥락({ yaml: [메뉴, 편람묶음] });
const 사상체맥락 = 맥락({ yaml: [메뉴, 편람묶음, 나방묶음] });
const 조립 = (path: string, text: string, ctx = 사상체맥락) => 문서조립({ path, text } as SourceFile, ctx);

test('lore 초안 네 편이 오류 없이 논리문서가 된다', async () => {
  const bundle = await readSources(join(자료, 'lore초안'), false);
  const ctx = 맥락(bundle);
  expect(bundle.files).toHaveLength(4);
  for (const file of bundle.files) {
    const r = 문서조립(file, ctx);
    expect(r.diagnostics.filter((d) => d.severity === '오류'), file.path).toEqual([]);
  }
  const 근원 = 문서조립(bundle.files.find((f) => f.path.endsWith('2-1-1_근원.md'))!, ctx).value!;
  expect([근원.이름, 근원.제목, 근원.공개]).toEqual(['2-1-1', '근원', '열람']);
  expect(근원.묶음설명.경로).toEqual([
    { 이름: '직무 편람', 링크: false }, { 번호: '2-1', 이름: '사상체 정의', 링크: true },
    { 번호: '2-1-1', 이름: '근원', 링크: false }]);
  expect(근원.묶음설명.편람).toBe('職務便覽 · 제 3 판');
  expect(근원.묶음설명.등록).toBe('『직무 편람』 제3판 · 2001. 2. 5. 등록');
  expect([근원.등록일, 근원.기준일, 근원.보존]).toEqual(['2001-02-05', '2001-01-15', '전산+필름']);
  expect(근원.blocks[0]).toMatchObject({ kind: 'paragraph' });
  expect(근원.blocks.some((b) => b.kind === 'title')).toBe(false);
});

test('절번호 — 장 페이지는 0, 절 페이지는 마지막 수', async () => {
  const bundle = await readSources(join(자료, 'lore초안'), false);
  const ctx = 맥락(bundle);
  const 절 = (끝: string) => 문서조립(bundle.files.find((f) => f.path.endsWith(끝))!, ctx).value!.절번호;
  expect([절('2-1_사상체정의.md'), 절('2-1-1_근원.md'), 절('2-1-2_등급.md')]).toEqual(['0', '1', '2']);
});

test('제목 번호가 파일 이름과 다르면 오류', () => {
  const r = 조립('인트라넷/2-1-1_근원.md', '# 2-1-2 근원\n본문', 작은맥락);
  expect(r.diagnostics.map((d) => d.code)).toEqual(['TITLE_NUMBER_MISMATCH']);
  expect(조립('인트라넷/2-1-1_근원.md', '본문만', 작은맥락).diagnostics.map((d) => d.code)).toEqual(['TITLE_MISSING']);
});

test('편람 공개는 메뉴에서, 메뉴에 없으면 오류', () => {
  const r = 조립('인트라넷/1-4_지휘체계.md', '# 1-4 지휘 체계\n본문', 작은맥락);
  expect(r.diagnostics.map((d) => d.code)).toEqual(['BUNDLE_CONFIG_MISSING']);   // 1번 묶음이 없음
  const 맥락2 = 맥락({ yaml: [메뉴, { path: '인트라넷/_묶음.yaml', text: 편람묶음.text.replace(/^2:/u, '1:') + 편람묶음.text }] });
  expect(조립('인트라넷/1-4_지휘체계.md', '# 1-4 지휘 체계\n본문', 맥락2).value!.공개).toBe('권한 없음');
  expect(조립('인트라넷/2-9_없음.md', '# 2-9 없음\n본문', 작은맥락).diagnostics.map((d) => d.code)).toEqual(['MENU_MISSING']);
});

test('기록: 기록 번호 · 머리칸 · 결재 · 경로 · 제호', () => {
  const r = 조립('기록/1284_화재.md', '---\n구분: 사건\n관련 사상체: "0127"\n인가: SC\n일시: 1999. 3. 2. 14:30\n장소: 임시\n변칙 재해: 임시\n결재: 담당 99.3.3 | 과장 99.3.4\n---\n# 화재\n본문');
  expect(r.diagnostics).toEqual([]);
  const v = r.value!;
  expect(v.기록번호).toBe('0127-0036-1284');
  expect(v.머리칸.map((c) => c.칸)).toEqual(['번호', '일시', '장소', '관련 사상체', '변칙 재해']);
  expect(v.머리칸[3].값).toEqual([{ kind: 'text', text: 'MT-Ag-01-0127' }]);
  expect(v.결재).toEqual([{ 칸: '담당', 날짜: '99.3.3' }, { 칸: '과장', 날짜: '99.3.4' }]);
  expect([v.이름, v.제목, v.구분, v.절번호]).toEqual(['기록 1284', '화재', '사건', undefined]);
  expect(v.묶음설명).toEqual({ 편람: '事件記錄', 등록: '『사상체 기록철』 MT-Ag-01-0127 · 2001. 1. 12. 등록', 경로: [
    { 이름: '자료실', 링크: false }, { 번호: '3-2', 이름: '사건 기록', 링크: true },
    { 번호: '0127-0036-1284', 이름: '화재', 링크: false }] });
});

test('기록: 따옴표 없는 관련 사상체 0127도 등록 번호로 읽는다 · 필수 칸 · 없는 묶음', () => {
  const r = 조립('기록/1284_화재.md', '---\n구분: 연구\n관련 사상체: 0127\n인가: SC\n---\n# 1284 화재');
  expect(r.diagnostics).toEqual([]);
  expect(r.value!.기록번호).toBe('0127-0036-1284');
  expect(조립('기록/1284_화재.md', '# 화재').diagnostics.map((d) => d.code))
    .toEqual(['MISSING_FIELD', 'MISSING_FIELD', 'MISSING_FIELD']);
  expect(조립('기록/1284_화재.md', '---\n구분: 사건\n관련 사상체: "0341"\n인가: SC\n---\n# 화재').diagnostics.map((d) => d.code))
    .toEqual(['BUNDLE_CONFIG_MISSING']);
  expect(조립('기록/1284_화재.md', '---\n구분: 사건\n관련 사상체: 미정의\n인가: SC\n---\n# 화재').diagnostics.map((d) => d.code))
    .toEqual(['BUNDLE_CONFIG_MISSING']);
  expect(조립('기록/1284_화재.md', '---\n구분: 사건\n관련 사상체: "0127"\n인가: SC\n---\n# 1285 화재').diagnostics.map((d) => d.code))
    .toEqual(['TITLE_NUMBER_MISMATCH']);
});

test('사상체 개요: 표제 · 머리칸 · 경로 · 제호', () => {
  const r = 조립('사상체/0127_나방/1_개요.md', '(도입)\n\n## 기원\n미상');
  expect(r.diagnostics).toEqual([]);
  const v = r.value!;
  expect([v.이름, v.제목, v.절번호]).toEqual(['0127 개요', '개요', '1']);
  expect(v.표제).toBe('나방(잠정) · Ag · 주의');
  expect(v.머리칸).toEqual([
    { 칸: '식별 번호', 값: [{ kind: 'text', text: 'MT-Ag-01-0127' }] },
    { 칸: '형태', 값: [{ kind: 'text', text: '동물형' }] },
    { 칸: '변칙 패턴', 값: [{ kind: 'text', text: '음향, 모방' }] }]);
  expect(v.묶음설명).toEqual({ 편람: '記錄綴 · 제 1 철', 등록: '『사상체 기록철』 제1철 · 2001. 1. 12. 등록', 경로: [
    { 이름: '자료실', 링크: false }, { 번호: '3-1', 이름: '사상체 목록', 링크: true },
    { 이름: 'MT-Ag-01-0127', 링크: false }, { 이름: '개요', 링크: false }] });
  expect(조립('사상체/0127_나방/1_개요.md', '# 변칙성\n본문').diagnostics.map((d) => d.code)).toEqual(['TITLE_NUMBER_MISMATCH']);
});

test('지침 문서: 대상은 비우면 식별 번호, 목록 밖 블록은 오류', () => {
  const r = 조립('사상체/0127_나방/3_탐사 지침.md', '---\n인원: 2인 이상\n인가: TS\n---\n1. 첫 조항\n2. 둘째 조항');
  expect(r.diagnostics).toEqual([]);
  expect(r.value!.머리칸.map((c) => [c.칸, c.값])).toEqual([
    ['대상', [{ kind: 'text', text: 'MT-Ag-01-0127' }]], ['인원', [{ kind: 'text', text: '2인 이상' }]], ['인가', [{ kind: 'text', text: 'TS' }]]]);
  expect(조립('사상체/0127_나방/4_통제 지침.md', '1. 조항\n\n그냥 문단').diagnostics.map((d) => d.code)).toEqual(['GUIDELINE_CONTENT']);
});

test('게시판: 게시 부서 · 게시일, 전산 전용', () => {
  const r = 조립('게시판/4-2_상황전파/216_발령.md', '---\n게시 부서: 상황실\n게시일: 2001-03-02\n---\n# 216 발령\n본문');
  expect(r.diagnostics).toEqual([]);
  const v = r.value!;
  expect([v.이름, v.등록일, v.보존, v.기준일]).toEqual(['4-2 216', '2001-03-02', '전산', '2001-03-02']);
  expect(v.묶음설명).toEqual({ 편람: '', 등록: '상황실 · 2001. 3. 2. 게시', 경로: [
    { 이름: '게시판', 링크: false }, { 번호: '4-2', 이름: '상황 전파', 링크: true }, { 번호: '216', 이름: '발령', 링크: false }] });
});

test('옛 머리 칸 · 편람의 공개 칸은 오류', () => {
  const r = 조립('인트라넷/2-1-1_근원.md', '---\n문서번호: DOC-1\n공개: 비공개\n---\n# 2-1-1 근원', 작은맥락);
  expect(r.diagnostics.map((d) => d.code).sort()).toEqual(['FIELD_NOT_ALLOWED', 'OLD_SYMBOL']);
  expect(조립('인트라넷/2-1-1_근원.md', '---\n열람구간: 2333-2339\n---\n# 2-1-1 근원', 작은맥락).diagnostics.map((d) => d.code))
    .toEqual(['OLD_SYMBOL']);
  const ok = 조립('인트라넷/2-1-1_근원.md', '---\n열람구간: "#목격"\n상태: 초안\n보존: 전산\n관련: [기록 1284]\n---\n# 2-1-1 근원', 작은맥락);
  expect(ok.diagnostics).toEqual([]);
  expect([ok.value!.열람구간, ok.value!.상태, ok.value!.보존, ok.value!.관련]).toEqual(['목격', '초안', '전산', ['기록 1284']]);
});

test('머리 값의 #표식 · {검열}은 따옴표 없이 써도 읽고, 원문은 논리문서에 남지 않는다', () => {
  const r = 조립('기록/1284_화재.md', '---\n구분: 사건\n관련 사상체: "0127"\n인가: SC\n장소: {검열: 서울 중구}\n열람구간: #부서수\n---\n# 화재\n본문');
  expect(r.diagnostics).toEqual([]);
  expect(r.value!.열람구간).toBe('부서수');
  expect(r.value!.머리칸.find((c) => c.칸 === '장소')!.값).toEqual([{ kind: 'blocked', count: 5 }]);
  expect(r.value).not.toHaveProperty('fields');
  expect(JSON.stringify(r)).not.toContain('서울');
  const 지침 = 조립('사상체/0127_나방/3_탐사 지침.md', '---\n대상: {검열: 비밀 대상}\n---\n1. 조항');
  expect(지침.diagnostics).toEqual([]);
  expect(지침.value!.머리칸[0]).toEqual({ 칸: '대상', 값: [{ kind: 'blocked', count: 5 }] });
});

test('머리를 YAML로 읽지 못하면 따옴표 안내', () => {
  const r = 조립('기록/1284_화재.md', '---\n장소: 서울 {전산: 중구 | 필름: 종로구}\n---\n# 화재');
  expect(r.diagnostics.length).toBeGreaterThan(0);
  for (const d of r.diagnostics) expect(d.message).toContain('따옴표');
});

test('모르는 머리 칸은 오류 — 오타로 공개 범위가 바뀌지 않게', () => {
  expect(조립('사상체/0127_나방/2_변칙성.md', '---\n공 개: 권한 없음\n---\n본문').diagnostics.map((d) => d.code)).toEqual(['FIELD_UNKNOWN']);
  expect(조립('기록/1284_화재.md', '---\n구분: 사건\n관련 사상체: "0127"\n인가: SC\n인원: 2인\n---\n# 화재').diagnostics.map((d) => d.code))
    .toEqual(['FIELD_UNKNOWN']);
});

test('편람 2-4-x는 보통 문서 + ::: 지침 상자(원판 w5)', () => {
  const r = 조립('인트라넷/2-4-1_탐사지침.md', '# 2-4-1 탐사 지침\n도입\n## 목적\n글\n::: 지침\n표제: 표준 탐사 지침\n1. 조항\n:::', 작은맥락);
  expect(r.diagnostics).toEqual([]);
  expect(r.value!.머리칸).toEqual([]);
});
