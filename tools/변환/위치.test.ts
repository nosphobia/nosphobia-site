import { expect, test } from 'vitest';
import { 위치읽기 } from './위치.ts';

const ok = (p: string) => { const r = 위치읽기(p); expect(r.diagnostics).toEqual([]); return r.value; };
const code = (p: string) => 위치읽기(p).diagnostics.map((d) => d.code);

test('편람 원고: 메뉴 번호가 이름', () => {
  expect(ok('인트라넷/2-1-1_근원.md')).toEqual({ 파일: '문서', 종류: '편람', 이름: '2-1-1', 번호: '2-1-1', 맨위: '2', 예시: false });
  expect(ok('인트라넷/2-1_사상체정의.md')).toMatchObject({ 이름: '2-1', 맨위: '2' });
  expect(ok('인트라넷/1-5_설립 근거.md')).toMatchObject({ 이름: '1-5', 맨위: '1' });
});

test('사상체 문서: 등록 번호 + 문서 이름, 순번과 이름이 맞아야 함', () => {
  expect(ok('사상체/0127_나방/1_개요.md')).toEqual({ 파일: '문서', 종류: '사상체', 이름: '0127 개요',
    등록번호: '0127', 순번: 1, 문서이름: '개요', 예시: false });
  expect(ok('사상체/0341_노스포비아/3_탐사 지침.md')).toMatchObject({ 이름: '0341 탐사 지침', 순번: 3 });
  expect(code('사상체/0127_나방/2_개요.md')).toEqual(['PATH_INVALID']);
});

test('기록 · 후속 기록 · 게시판', () => {
  expect(ok('기록/1284_화재.md')).toEqual({ 파일: '문서', 종류: '기록', 이름: '기록 1284', 일련번호: '1284', 예시: false });
  expect(ok('기록/1284-02_화재 후속.md')).toMatchObject({ 이름: '기록 1284-02', 일련번호: '1284', 하위: '02' });
  expect(ok('게시판/4-2_상황 전파/216_발생.md')).toMatchObject({ 종류: '게시판', 이름: '4-2 216', 게시판: '4-2', 글번호: '216' });
});

test('묶음 설정 · 연출 · 릴 · 설정 · 예시', () => {
  expect(ok('인트라넷/_묶음.yaml')).toEqual({ 파일: '묶음', 폴더: '인트라넷', 예시: false });
  expect(ok('사상체/0127_나방/_묶음.yaml')).toEqual({ 파일: '묶음', 폴더: '사상체/0127_나방', 예시: false });
  expect(ok('연출/본국개요-변조.md')).toEqual({ 파일: '연출', 예시: false });
  expect(ok('릴/R-0147.md')).toEqual({ 파일: '릴', 예시: false });
  expect(ok('_예시/인트라넷/1-2_본국 개요.md')).toMatchObject({ 종류: '편람', 이름: '1-2', 예시: true });
});

test('모르는 자리 · 맨 위 번호가 1 · 2가 아님 · 옛 DOC 이름은 오류', () => {
  expect(code('인트라넷/3-1_목록.md')).toEqual(['PATH_INVALID']);
  expect(code('기록/DOC-1-1 본국 개요.md')).toEqual(['PATH_INVALID']);
  expect(code('DOC-1-1 본국 개요.md')).toEqual(['UNKNOWN_FILE_KIND']);
  expect(code('인트라넷/근원.md')).toEqual(['PATH_INVALID']);
});
