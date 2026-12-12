// 전산본 본문 — 문서 머리(경로 · 제호 · 원본 띠) + 본문 블록 + 각주. 저장소에 기대지 않아 미리보기도 그대로 쓴다.
// 원판: 문서양식 18차 전산본 기준판 w1(일반 절 · 각주) · w2(검열 · 쪽 경계 · 도판 · 표제의 예) · w3(조문 발췌) · w4(연혁) · w5(지침 상자),
// 19차 y1(표제 · 머리칸). 하위 소제목 · 발췌 · 주석은 원판이 없어 임시 모양(문서페이지.css의 '임시' 주석).
import { Fragment, type MouseEvent, type ReactNode } from 'react';
import type { 경로칸, 글조각, 목록항목, 전산본블록, 전산본문서 } from '../../공통/문서데이터';
import './문서페이지.css';

/** 원본 필름 정보가 아직 없을 때(쪽 배치 2편 전) 띠에 보이는 글 — 임시 안내, 이 한 줄만 고치면 된다. */
export const 원본없음안내 = '원본 필름 — 연결 전 (임시 안내: 쪽 배치 뒤에 릴 · 프레임이 채워집니다)';

type 이동함수 = (이름: string) => void;
type 원본열기함수 = (프레임: string) => void;
/** 원본 필름 링크 — 열람기를 그 프레임으로 연다. 원본열기가 없으면(미리보기 · 원본 없음) 누르기만 막는다. */
export const 원본링크 = (원본열기: 원본열기함수 | undefined, 프레임: string) => (e: MouseEvent) => { e.preventDefault(); 원본열기?.(프레임); };
const 링크 = (이동: 이동함수, 곳: string) => (e: MouseEvent) => { e.preventDefault(); 이동(곳); };

function 글({ 조각, 이동 }: { 조각: 글조각[]; 이동: 이동함수 }) {
  return <>{조각.map((c, i) => {
    if (typeof c === 'string') return <Fragment key={i}>{c}</Fragment>;
    if ('검열' in c) return <span key={i} className="문-검열" role="img" aria-label={`검열 ${c.검열}자`} style={{ width: `${c.검열}em` }} />;
    if ('굵게' in c) return <b key={i}><글 조각={c.굵게} 이동={이동} /></b>;
    if ('각주' in c) return <sup key={i} className="문-각주표"><a href={`#각주-${c.각주}`}>주)</a></sup>;
    return <a key={i} href="#" onClick={링크(이동, c.링크)}>{c.글}</a>;
  })}</>;
}

function 항목들({ 항목, 이동 }: { 항목: 목록항목[]; 이동: 이동함수 }): ReactNode {
  return <>{항목.map((h, i) => <Fragment key={i}>
    <div className="문-항목"><span>{h.표지}</span><span><글 조각={h.글} 이동={이동} /></span></div>
    {h.아래 && <div className="문-항목아래"><항목들 항목={h.아래} 이동={이동} /></div>}
  </Fragment>)}</>;
}

function 머리칸표({ 칸, 이동 }: { 칸: { 칸: string; 값: 글조각[] }[]; 이동: 이동함수 }) {
  return <table className="문-머리칸" aria-label="머리칸"><tbody>
    {칸.map((c, i) => <tr key={i}><th>{c.칸}</th><td><글 조각={c.값} 이동={이동} /></td></tr>)}
  </tbody></table>;
}

type 안블록 = Exclude<전산본블록, { 종류: '소제목' | '원본쪽' }>;
function 블록({ b, 이동, 원본열기 }: { b: 안블록; 이동: 이동함수; 원본열기?: 원본열기함수 }): ReactNode {
  const 글_ = (조각: 글조각[]) => <글 조각={조각} 이동={이동} />;
  switch (b.종류) {
    case '도입': return <p className="문-도입">{글_(b.글)}</p>;
    case '문단': return <p>{글_(b.글)}</p>;
    case '하위소제목': return <h3 className="문-하위소제목">{글_(b.글)}</h3>;
    case '주석': return <p className="문-주석">※ {글_(b.글)}</p>;
    case '목록': return <항목들 항목={b.항목} 이동={이동} />;
    case '표': return <>
      <table className="문-표">
        <thead><tr>{b.머리.map((m, i) => <th key={i} style={b.칸모양?.[i]?.폭 ? { width: b.칸모양[i].폭 } : undefined}>{글_(m)}</th>)}</tr></thead>
        <tbody>{b.줄.map((줄, r) => <tr key={r}>{줄.map((칸, i) => <td key={i}
          className={b.칸모양?.[i]?.꼴 === '부호' ? '부호' : undefined}
          style={b.가운데?.[i] ? { textAlign: 'center' } : undefined}>{글_(칸)}</td>)}</tr>)}</tbody>
      </table>
      {b.번호 && <div className="문-표번호">{b.번호}</div>}
    </>;
    case '발췌': return <blockquote className="문-발췌">
      {b.문단.map((p, i) => <p key={i}>{글_(p)}</p>)}
      {b.출처 && <div className="출처">— {글_(b.출처)}</div>}
    </blockquote>;
    case '보기': return <div className="문-보기">{b.줄.map((줄, i) => <div key={i}><span>{글_(줄)}</span></div>)}</div>;
    case '조문': return <div className="문-상자">{b.줄.map((줄, i) => <div key={i}>{글_(줄)}</div>)}</div>;
    case '연혁': return <div className="문-연혁">
      {b.줄.map((줄, i) => 줄.해
        ? <div key={i} className="줄"><div className="해">{글_(줄.해)}</div><div className="일">{글_(줄.글)}</div></div>
        : <div key={i} className="줄 덧"><div className="해" /><div className="일"><span className="덧글">{글_(줄.글)}</span></div></div>)}
      <div className="끝선" />
      <div className="끝">{b.현재} 현재</div>
    </div>;
    case '지침': return <div className="문-상자">
      {b.표제 && <div className="문-지침표제">{글_(b.표제)}</div>}
      {b.머리칸.length > 0 && <머리칸표 칸={b.머리칸} 이동={이동} />}
      <div className="문-조항">{b.조항.map((c, i) => <Fragment key={i}>
        <span className="번호">{c.번호}.</span><span className="글">{글_(c.글)}</span>
      </Fragment>)}</div>
    </div>;
    case '검열': return <div className="문-검열줄">{b.줄.map((n, i) =>
      <div key={i}><span role="img" aria-label={`검열 ${n}자`} style={{ width: `${n}em` }} /></div>)}</div>;
    case '도판': return <>
      <div className="문-도판">[도판 — {b.프레임 ? <a href="#" onClick={원본링크(원본열기, b.프레임)}>원본 필름 {b.프레임}</a> : '원본 필름'} 참조]</div>
      <div className="문-표번호">{b.번호} {글_(b.설명)}</div>
    </>;
    case '표기': return <p className="문-표기">{b.글}</p>;
    case '각주': return <div className="문-각주">{b.항목.map((h) =>
      <div key={h.번호} id={`각주-${h.번호}`}>주) {글_(h.글)}</div>)}</div>;
    case '표제': return <div className="문-보기 표제"><div><span>{b.글}</span></div></div>;
    case '머리칸': return <머리칸표 칸={b.칸} 이동={이동} />;
    default: { const 남음: never = b; return 남음; }
  }
}

// 소제목은 뒤따르는 블록을 들여 쓴 칸(.in)으로 묶는다. 원본쪽은 기둥 폭의 구분선이라 칸 밖에 놓고, 뒤 블록은 새 칸에 이어 간다.
// 각주는 절 끝(기둥 폭)이라 칸 밖에 둔다.
function 본문(블록들: 전산본블록[], 이동: 이동함수, 원본열기?: 원본열기함수) {
  const 나옴: ReactNode[] = [];
  let 칸: ReactNode[] | null = null;
  const 닫기 = () => { if (칸) { 나옴.push(<div key={나옴.length} className="문-안">{칸}</div>); 칸 = null; } };
  let 절안 = false;
  블록들.forEach((b, i) => {
    if (b.종류 === '소제목') {
      닫기(); 절안 = true;
      나옴.push(<h2 key={`h${i}`} className="문-소제목"><span>{b.번호}</span><span><글 조각={b.글} 이동={이동} /></span></h2>);
    } else if (b.종류 === '원본쪽') {
      닫기();
      나옴.push(<div key={`f${i}`} className="문-원본쪽" role="separator"><a href="#" onClick={원본링크(원본열기, b.프레임)}>원본 {b.프레임} ▸</a></div>);
    } else if (b.종류 === '각주') {
      닫기();
      나옴.push(<블록 key={i} b={b} 이동={이동} 원본열기={원본열기} />);
    } else if (절안) (칸 ??= []).push(<블록 key={i} b={b} 이동={이동} 원본열기={원본열기} />);
    else 나옴.push(<블록 key={i} b={b} 이동={이동} 원본열기={원본열기} />);
  });
  닫기();
  return 나옴;
}

export function 문서경로({ 경로, 이동 = () => {} }: { 경로: 경로칸[]; 이동?: 이동함수 }) {
  return (
    <nav className="문-경로" aria-label="문서 경로">
      {경로.map((c, i) => {
        const 이름 = c.번호 ? `${c.번호} ${c.이름}` : c.이름;
        const 끝 = i === 경로.length - 1;
        return <Fragment key={i}>
          {i > 0 && <span className="사이">›</span>}
          {끝 ? <span className="지금" aria-current="page">{이름}</span>
            : c.링크 && c.번호 ? <a href="#" onClick={링크(이동, c.번호)}>{이름}</a>
            : <span>{이름}</span>}
        </Fragment>;
      })}
    </nav>
  );
}

function 머리({ 문서, 이동, 원본열기 }: { 문서: 전산본문서; 이동: 이동함수; 원본열기?: 원본열기함수 }) {
  const 원본 = 문서.원본;
  const 끝쪽 = 문서.본문.filter((b) => b.종류 === '원본쪽').at(-1);
  const 프레임 = 원본 && (원본.입력구간 ?? (끝쪽 ? `${원본.첫프레임}–${끝쪽.프레임}` : 원본.첫프레임));
  return <>
    <문서경로 경로={문서.경로} 이동={이동} />
    <div className="문-제호">
      <div className="편람">{문서.편람}</div>
      <h1>{문서.제목}</h1>
      <div className="등록">{문서.등록}</div>
    </div>
    <div className="문-원본띠">
      <b>[전산본]</b>
      <span className="사이">│</span>
      {원본 ? <>
        <span>원본 필름 릴 <span className="고정폭">{원본.릴}</span> · 프레임 <span className="고정폭">{프레임}</span></span>
        <span className="오른"><a href="#" onClick={원본링크(원본열기, 원본.첫프레임)}>[원본 필름] 열람 ▸</a></span>
      </> : <span>{원본없음안내}</span>}
    </div>
  </>;
}

/** 원본열기: 원본 필름 링크를 누르면 부름(프레임 번호). 미리보기처럼 열람기가 없는 곳은 넘기지 않는다. */
export function 전산본본문({ 문서, 이동 = () => {}, 원본열기 }: { 문서: 전산본문서; 이동?: 이동함수; 원본열기?: 원본열기함수 }) {
  return <>
    <머리 문서={문서} 이동={이동} 원본열기={원본열기} />
    {본문(문서.본문, 이동, 원본열기)}
  </>;
}
