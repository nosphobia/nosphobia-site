// 인트라넷 창 안 — 지금 위치를 화면찾기로 풀어 홈 · 하위 페이지(머리 배너 + 본문 · 목록 · 권한 없음)를 그린다.
// 창 안은 보통 CSS px(바탕화면의 배율 규칙 대상 아님 — 보통화소 안에 놓인다).
import { useLayoutEffect, useRef } from 'react';
import { use관리국 } from '../공통/저장소';
import { 공개문서, 메뉴설정 } from './메뉴/메뉴설정';
import { 화면찾기, type 인트라넷화면 } from './메뉴/이동';
import { 권한없음 } from './권한없음';
import { 문서페이지 } from './문서/문서페이지';
import { 머리배너 } from './머리배너';
import { 목록 } from './목록';
import { 홈 } from './홈';
import './인트라넷.css';

// 창 제목 막대 글 — '인트라넷 — 첫 화면' / '인트라넷 — 3-1 사상체 목록'(원판)
export function 인트라넷창제목(위치: string): string {
  const 화면 = 화면찾기(메뉴설정, 위치, 공개문서);
  if (화면.종류 === '홈') return '인트라넷 — 첫 화면';
  if (화면.종류 === '없는 번호') return `인트라넷 — ${화면.번호}`;
  if (화면.종류 === '문서') return `인트라넷 — ${화면.문서.이름} ${화면.문서.제목}`;
  return `인트라넷 — ${화면.항목.번호} ${화면.항목.이름}`;
}

function 본문(화면: Exclude<인트라넷화면, { 종류: '홈' }>) {
  switch (화면.종류) {
    case '목록': return <목록 항목={화면.항목} />;
    case '권한 없음': return <권한없음 항목={화면.항목} />;
    case '본문': return <문서페이지 항목={화면.항목} 문서={화면.문서} />;
    case '문서': return <문서페이지 문서={화면.문서} />;
    default: return <p style={{ margin: '56px 0 0', textAlign: 'center', font: '14px var(--font-sans)', color: 'var(--ink-muted)' }}>해당 번호의 문서가 없습니다.</p>;
  }
}

export function 인트라넷() {
  const { 인트라넷위치, 펼친메뉴, 메뉴펼치기 } = use관리국();
  const 화면 = 화면찾기(메뉴설정, 인트라넷위치, 공개문서);
  // 페이지를 옮기면 맨 위부터(머리가 붙어 있어 내린 채로 메뉴를 누르기 쉬움)
  const 스크롤 = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { 스크롤.current?.scrollTo(0, 0); }, [인트라넷위치]);
  return (
    <div className="인트라넷">
      <div className="인-스크롤" ref={스크롤}>
        {화면.종류 === '홈' ? <홈 /> : <>
          <머리배너 지금={인트라넷위치} />
          <div className="인-내용" style={{ flexGrow: 1, paddingBottom: 40 }}>
            {펼친메뉴 && <div aria-hidden="true" className="인-흐린막" onClick={() => 메뉴펼치기(null)} />}
            {본문(화면)}
          </div>
        </>}
      </div>
    </div>
  );
}
