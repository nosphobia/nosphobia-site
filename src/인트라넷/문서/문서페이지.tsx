// 문서 페이지(DocumentPage) — 머리 배너 아래 680px 기둥에 전산본 한 편을 그린다. 원판 w1-section(일반 절) · w2-records(원본쪽 · 검열).
// 여기는 바깥(열람자 표지 · 문서 찾기 · 열람 기록 줄)이고, 문서 머리와 본문 블록은 전산본본문.tsx가 그린다.
import { Fragment } from 'react';
import { use관리국 } from '../../공통/저장소';
import { 오늘글 } from '../../공통/오늘';
import type { 전산본문서 } from '../../공통/문서데이터';
import { 메뉴설정, type 메뉴항목 } from '../메뉴/메뉴설정';
import { 경로 } from '../메뉴/이동';
import { 문서경로, 전산본본문 } from './전산본본문';
import './문서페이지.css';

// 바탕의 열람자 표지 — 원판은 800 폭 판에 20줄 × 5번. 창 안 바탕이 더 넓어 줄을 늘렸다.
function 열람자표지({ 글: 표지글 }: { 글: string }) {
  const 줄 = Array.from({ length: 8 }, () => `${표지글}　　　　`).join('');
  return <div className="문-표지" aria-hidden="true"><div>{Array.from({ length: 24 }, (_, i) => <Fragment key={i}>{i > 0 && <br />}{줄}</Fragment>)}</div></div>;
}

// 원고가 없는 본문 페이지: 같은 기둥에 경로와 안내만(임시 문구).
const 메뉴경로 = (항목: 메뉴항목) => 경로(메뉴설정, 항목.번호).map((m, i, 줄) =>
  ({ 번호: i === 0 && 줄.length > 1 ? undefined : m.번호, 이름: m.이름, 링크: m.페이지 !== '없음' }));

/** 메뉴의 본문 페이지는 항목(+ 원고가 있으면 문서), 메뉴 밖 문서(기록 등)는 문서만. */
export function 문서페이지({ 항목, 문서 }: { 항목: 메뉴항목; 문서?: 전산본문서 } | { 항목?: undefined; 문서: 전산본문서 }) {
  const 세션 = use관리국((s) => s.세션);
  const 이동 = use관리국((s) => s.이동);
  const 열람기열기 = use관리국((s) => s.열람기열기);
  const 때 = 세션 ? new Date(세션.접속시각) : new Date();
  const 열람 = 오늘글('단말', 때);
  return <>
    <열람자표지 글={`APMB-WS-0417 · 특수 인가 · ${열람.replace(/^20██\. /, '')}`} />
    <article className="문서">
      {문서 ? <>
        <전산본본문 문서={문서} 이동={이동} 원본열기={문서.원본 ? (프레임) => 열람기열기({ 릴: 문서.원본!.릴, 프레임 }) : undefined} />
      </> : 항목 && <>
        <문서경로 경로={메뉴경로(항목)} 이동={이동} />
        <p className="문-없음">이 문서의 전산본은 아직 등록되지 않았습니다.</p>
      </>}
      <div className="문-기록">
        <b>열람 기록</b>
        <span>{문서?.번호 ?? 항목?.번호}</span>
        <span>단말 APMB-WS-0417 · 특수 인가 · {열람}</span>
      </div>
    </article>
  </>;
}
