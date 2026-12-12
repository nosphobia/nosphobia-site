// 문서 페이지(DocumentPage) — 머리 배너 아래 680px 기둥에 전산본 한 편을 그린다. 원판 w1-section(일반 절) · w2-records(원본쪽 · 검열).
// 이번 범위: 문서 머리(경로 · 제호 · 원본 필름 띠) + 블록 여섯 + 열람자 표지 · 열람 기록 줄. 조문 발췌 · 연혁 · 지침 상자 · 각주 · 도판은 8b 결과와 함께.
import { Fragment, type MouseEvent, type ReactNode } from 'react';
import { use관리국 } from '../../공통/저장소';
import { 오늘글 } from '../../공통/오늘';
import { 메뉴설정, type 메뉴항목 } from '../메뉴/메뉴설정';
import { 경로 } from '../메뉴/이동';
import { 견본문서 } from './견본';
import type { 글조각, 전산본블록, 전산본문서 } from '../../공통/문서데이터';
import './문서페이지.css';

const 막기 = (e: MouseEvent) => e.preventDefault();

function 글({ 조각 }: { 조각: 글조각[] }) {
  const 이동 = use관리국((s) => s.이동);
  return <>{조각.map((c, i) => {
    if (typeof c === 'string') return <Fragment key={i}>{c}</Fragment>;
    if ('검열' in c) return <span key={i} className="문-검열" role="img" aria-label={`검열 ${c.검열}자`} style={{ width: `${c.검열}em` }} />;
    if ('굵게' in c) return <b key={i}><글 조각={c.굵게} /></b>;
    if ('각주' in c) return <sup key={i} className="문-각주표">주)</sup>;
    return <a key={i} href="#" onClick={(e) => { e.preventDefault(); 이동(c.링크); }}>{c.글}</a>;
  })}</>;
}

function 블록({ b }: { b: Exclude<전산본블록, { 종류: '소제목' | '원본쪽' }> }) {
  switch (b.종류) {
    case '도입': return <p className="문-도입"><글 조각={b.글} /></p>;
    case '문단': return <p><글 조각={b.글} /></p>;
    case '목록': return <>{b.항목.map((h, i) => <div key={i} className="문-항목"><span>{h.표지}</span><span><글 조각={h.글} /></span></div>)}</>;
    case '표': return <>
      <table className="문-표">
        <thead><tr>{b.머리.map((m, i) => <th key={i} style={b.칸모양?.[i]?.폭 ? { width: b.칸모양[i].폭 } : undefined}><글 조각={m} /></th>)}</tr></thead>
        <tbody>{b.줄.map((줄, r) => <tr key={r}>{줄.map((칸, i) => <td key={i} className={b.칸모양?.[i]?.꼴 === '부호' ? '부호' : undefined}><글 조각={칸} /></td>)}</tr>)}</tbody>
      </table>
      {b.번호 && <div className="문-표번호">{b.번호}</div>}
    </>;
  }
}

// 소제목은 뒤따르는 블록을 들여 쓴 칸(.in)으로 묶는다. 원본쪽은 기둥 폭의 구분선이라 칸 밖에 놓고, 뒤 블록은 새 칸에 이어 간다.
function 본문(블록들: 전산본블록[]) {
  const 나옴: ReactNode[] = [];
  let 칸: ReactNode[] | null = null;
  const 닫기 = () => { if (칸) { 나옴.push(<div key={나옴.length} className="문-안">{칸}</div>); 칸 = null; } };
  let 절안 = false;
  블록들.forEach((b, i) => {
    if (b.종류 === '소제목') {
      닫기(); 절안 = true;
      나옴.push(<h2 key={`h${i}`} className="문-소제목"><span>{b.번호}</span><span><글 조각={b.글} /></span></h2>);
    } else if (b.종류 === '원본쪽') {
      닫기();
      나옴.push(<div key={`f${i}`} className="문-원본쪽" role="separator"><a href="#" onClick={막기}>원본 {b.프레임} ▸</a></div>);
    } else if (절안) (칸 ??= []).push(<블록 key={i} b={b} />);
    else 나옴.push(<블록 key={i} b={b} />);
  });
  닫기();
  return 나옴;
}

// 바탕의 열람자 표지 — 원판은 800 폭 판에 20줄 × 5번. 창 안 바탕이 더 넓어 줄을 늘렸다.
function 열람자표지({ 글: 표지글 }: { 글: string }) {
  const 줄 = Array.from({ length: 8 }, () => `${표지글}　　　　`).join('');
  return <div className="문-표지" aria-hidden="true"><div>{Array.from({ length: 24 }, (_, i) => <Fragment key={i}>{i > 0 && <br />}{줄}</Fragment>)}</div></div>;
}

function 문서경로({ 경로: 칸들 }: { 경로: { 번호?: string; 이름: string; 링크: boolean }[] }) {
  const 이동 = use관리국((s) => s.이동);
  return (
    <nav className="문-경로" aria-label="문서 경로">
      {칸들.map((c, i) => {
        const 이름 = c.번호 ? `${c.번호} ${c.이름}` : c.이름;
        const 끝 = i === 칸들.length - 1;
        return <Fragment key={i}>
          {i > 0 && <span className="사이">›</span>}
          {끝 ? <span className="지금" aria-current="page">{이름}</span>
            : c.링크 && c.번호 ? <a href="#" onClick={(e) => { e.preventDefault(); 이동(c.번호!); }}>{이름}</a>
            : <span>{이름}</span>}
        </Fragment>;
      })}
    </nav>
  );
}

function 머리({ 문서 }: { 문서: 전산본문서 }) {
  const 원본 = 문서.원본;
  const 끝쪽 = 문서.본문.filter((b) => b.종류 === '원본쪽').at(-1);
  const 프레임 = 원본 && (원본.입력구간 ?? (끝쪽 ? `${원본.첫프레임}–${끝쪽.프레임}` : 원본.첫프레임));
  return <>
    <문서경로 경로={문서.경로} />
    <div className="문-제호">
      <div className="편람">{문서.편람}</div>
      <h1>{문서.제목}</h1>
      <div className="등록">{문서.등록}</div>
    </div>
    {원본 && <div className="문-원본띠">
      <b>[전산본]</b>
      <span className="사이">│</span>
      <span>원본 필름 릴 <span className="고정폭">{원본.릴}</span> · 프레임 <span className="고정폭">{프레임}</span></span>
      {/* 열람기는 9번 작업 — 지금은 누르면 아무것도 하지 않는다 */}
      <span className="오른"><a href="#" onClick={막기}>[원본 필름] 열람 ▸</a></span>
    </div>}
  </>;
}

// 견본이 없는 본문 페이지: 같은 기둥에 경로와 안내만(임시 문구).
const 메뉴경로 = (항목: 메뉴항목) => 경로(메뉴설정, 항목.번호).map((m, i, 줄) =>
  ({ 번호: i === 0 && 줄.length > 1 ? undefined : m.번호, 이름: m.이름, 링크: m.페이지 !== '없음' }));

export function 문서페이지({ 항목 }: { 항목: 메뉴항목 }) {
  const 세션 = use관리국((s) => s.세션);
  const 문서 = 견본문서[항목.번호];
  const 때 = 세션 ? new Date(세션.접속시각) : new Date();
  const 열람 = 오늘글('단말', 때);
  return <>
    <열람자표지 글={`APMB-WS-0417 · 특수 인가 · ${열람.replace(/^20██\. /, '')}`} />
    <article className="문서">
      {문서 ? <>
        <머리 문서={문서} />
        {본문(문서.본문)}
      </> : <>
        <문서경로 경로={메뉴경로(항목)} />
        <p className="문-없음">이 문서의 전산본은 아직 등록되지 않았습니다.</p>
      </>}
      <div className="문-기록">
        <b>열람 기록</b>
        <span>{항목.번호}</span>
        <span>단말 APMB-WS-0417 · 특수 인가 · {열람}</span>
      </div>
    </article>
  </>;
}
