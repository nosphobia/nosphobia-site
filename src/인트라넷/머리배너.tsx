// 하위 페이지 머리 — 원판 Set13-doc: 종이색 6px 틈 · 먹띠(제호 · 메뉴 다섯 · 번호 칸) · 정보 띠.
// 스크롤해도 위에 남는다(sticky). 단말 번호는 원판 값(임시 원고).
import { useState } from 'react';
import { use관리국 } from '../공통/저장소';
import { 오늘글 } from '../공통/오늘';
import { 공개문서, 메뉴설정 } from './메뉴/메뉴설정';
import { 화면찾기 } from './메뉴/이동';
import { 휘장 } from './그림';
import { 메뉴줄 } from './펼침판';

export function 머리배너({ 지금 }: { 지금: string }) {
  const { 세션, 이동, 메뉴열기 } = use관리국();
  const [입력, 입력바꾸기] = useState('');
  const [없는번호, 없는번호바꾸기] = useState(false);
  function 번호로가기() {
    const 화면 = 화면찾기(메뉴설정, 입력, 공개문서);
    if (화면.종류 === '없는 번호') { 없는번호바꾸기(true); return; }
    없는번호바꾸기(false); 입력바꾸기('');
    if (화면.종류 === '펼침만') 메뉴열기(화면.항목.번호);
    else 이동(화면.종류 === '홈' ? '홈' : 화면.종류 === '문서' ? 화면.문서.이름 : 화면.항목.번호);
  }
  return (
    <div className="인-머리">
      <div aria-hidden="true" className="인-틈" />
      <div className="인-띠">
        <div style={{ alignSelf: 'center', display: 'flex' }}>
          <button type="button" className="인-제호" onClick={() => 이동('홈')}><휘장 크기={24} 색="#f3eee2" 굵은선={4} /><span>초상현상관리국 인트라넷</span></button>
        </div>
        {/* 직무 편람 판은 창 안에 들어오게 왼쪽으로 당긴다(원판 −214px) */}
        <메뉴줄 설정={메뉴설정} 지금={지금} 판자리={(m) => ({ left: m.번호 === '2' ? -214 : 0 })} />
        <span style={{ flexGrow: 1 }} />
        <form className="인-번호칸" onSubmit={(e) => { e.preventDefault(); 번호로가기(); }}>
          <label htmlFor="인-번호">번호</label>
          <input id="인-번호" value={입력} onChange={(e) => { 입력바꾸기(e.target.value); 없는번호바꾸기(false); }} autoComplete="off" spellCheck={false} />
          <button type="submit" className="인-볼록">이동</button>
          {없는번호 && <span role="status" className="인-없는번호">해당 번호의 문서가 없습니다.</span>}
        </form>
      </div>
      <div className="인-정보띠">
        <span>특수 인가자용 열람본 · 이 화면의 열람은 기록됩니다</span>
        <span style={{ flexGrow: 1 }} />
        <span>특수 인가</span><span className="인-가는선">|</span>
        <span>단말 <span className="인-고정폭" style={{ color: 'var(--ink)' }}>APMB-WS-0417</span></span><span className="인-가는선">|</span>
        <span>접속 <span className="인-고정폭" style={{ color: 'var(--ink)' }}>{세션 ? 오늘글('단말', new Date(세션.접속시각)) : ''}</span></span>
      </div>
    </div>
  );
}
