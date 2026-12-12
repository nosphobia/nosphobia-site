// 문서 페이지 — 공개 목록의 문서를 그리고, 원고가 없는 메뉴 번호는 안내만. 원고 문장은 임시 시험 자료다.
// 사이트 저장소(창 · 세션)와 공개 목록 가상 모듈은 시험에서 대신한다.
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import type { 메뉴항목, 전산본문서 } from '../../공통/문서데이터';

vi.mock('../../공통/저장소', () => ({
  use관리국: (고르기: (s: object) => unknown) => 고르기({ 세션: null, 이동: () => {} }),
}));
vi.mock('../메뉴/메뉴설정', () => ({
  메뉴설정: [{ 번호: '2', 이름: '직무 편람', 페이지: '없음', 아래: [
    { 번호: '2-1', 이름: '사상체 정의', 페이지: '본문', 아래: [{ 번호: '2-1-4', 이름: '변칙 패턴', 페이지: '본문' }] }] }],
  공개문서: [],
}));
const { 문서페이지 } = await import('./문서페이지');

const 문서: 전산본문서 = {
  이름: '2-1-1', 번호: '2-1-1', 종류: '편람', 경로: [{ 이름: '직무 편람', 링크: false }, { 번호: '2-1-1', 이름: '근원', 링크: false }],
  편람: '臨時 · 제 1 판', 제목: '근원임시', 등록: '임시 등록', 공개: '열람', 본문: [{ 종류: '문단', 글: ['본문임시'] }],
};
const 항목 = (번호: string, 이름: string): 메뉴항목 => ({ 번호, 이름, 페이지: '본문' });

test('공개 목록의 문서를 열면 그 제목과 본문이 보인다', () => {
  const out = renderToStaticMarkup(<문서페이지 항목={항목('2-1-1', '근원')} 문서={문서} />);
  expect(out).toContain('근원임시');
  expect(out).toContain('본문임시');
  expect(out).not.toContain('아직 등록되지 않았습니다');
});

test('메뉴에 있으나 원고가 없는 번호는 경로와 안내만', () => {
  const out = renderToStaticMarkup(<문서페이지 항목={항목('2-1-4', '변칙 패턴')} />);
  expect(out).toContain('이 문서의 전산본은 아직 등록되지 않았습니다.');
  expect(out).toContain('2-1-4 변칙 패턴');
});

test('메뉴 밖 문서(기록 등)는 항목 없이 문서만으로 열리고 열람 기록 줄에 문서 번호', () => {
  const 기록 = { ...문서, 이름: '기록 1284', 번호: '0127-0036-1284', 종류: '기록' as const, 제목: '화재임시' };
  const out = renderToStaticMarkup(<문서페이지 문서={기록} />);
  expect(out).toContain('화재임시');
  expect(out).toContain('<span>0127-0036-1284</span>');
});
