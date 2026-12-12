// 바탕화면 — 원판 Tabs-base 23~57줄(바탕 · 워터마크 · 단말 정보 · 아이콘 열)과 창들.
// 작업 표시줄 · 업무 메뉴 · 서랍은 따로(작업표시줄.tsx · 업무메뉴.tsx · 서랍.tsx) 만들어 여기서 놓는다.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { use관리국 } from '../../공통/저장소';
import { 오늘글 } from '../../공통/오늘';
import { 맨앞 } from '../창관리/창동작';
import { 작업표시줄높이, 창정의들, type 창id } from '../창관리/창정의';
import { 창틀 } from '../창관리/창틀';
import { 그림배수 } from '../화면맞춤/배율';
import type { 맞춤값 } from '../화면맞춤/화면맞춤층';
import { 글, 색, 서체만 } from './모양';
import { 픽셀그림 } from './픽셀그림';
import { 서랍 } from './서랍';
import { 업무메뉴 } from './업무메뉴';
import { 작업표시줄 } from './작업표시줄';
import './바탕화면.css';

const 아이콘들: { id: Exclude<창id, 'deny' | 'viewer'>; 이름: string[] }[] = [
  { id: 'intranet', 이름: ['인트라넷'] }, { id: 'terminal', 이름: ['내 단말'] }, { id: 'folder', 이름: ['문서함'] },
  { id: 'trash', 이름: ['휴지통'] }, { id: 'notepad', 이름: ['메모장'] }, { id: 'textfile', 이름: ['단말 이용', '수칙.txt'] },
];

// 창을 연다 — 인트라넷만 0.6초 기다림 커서(4프레임 130ms)를 보이고 연다(바탕화면 설계 10-1).
export function use창열기() {
  const [기다림, 기다림바꾸기] = useState<number | null>(null);
  const 타이머 = useRef<{ 프레임?: number; 끝?: number }>({});
  useEffect(() => () => { clearInterval(타이머.current.프레임); clearTimeout(타이머.current.끝); }, []);
  function 열기(id: 창id) {
    const { 창들, 창열기 } = use관리국.getState();
    const ms = 창정의들[id].기다림ms;
    if (!ms || 창들[id]?.열림) { 창열기(id); return; }
    clearInterval(타이머.current.프레임); clearTimeout(타이머.current.끝);
    기다림바꾸기(0);
    타이머.current.프레임 = window.setInterval(() => 기다림바꾸기((f) => ((f ?? 0) + 1) % 4), 130);
    타이머.current.끝 = window.setTimeout(() => { clearInterval(타이머.current.프레임); 기다림바꾸기(null); 창열기(id); }, ms);
  }
  return { 기다림, 열기 };
}

export function 바탕화면({ m, 인트라넷, 열람기 }: { m: 맞춤값; 인트라넷: ReactNode; 열람기: ReactNode }) {
  const { p, k } = m;
  const 상태 = use관리국();
  const { 기다림, 열기: 창열기 } = use창열기();
  const 열기 = (id: 창id) => { 상태.메뉴닫기(); 창열기(id); }; // 원판 open — 업무 메뉴를 닫고 연다
  const [고른, 고르기] = useState<창id | null>(null);

  useEffect(() => { 상태.화면맞춤(m.화면); }, [m.화면.W, m.화면.H]); // eslint-disable-line react-hooks/exhaustive-deps
  const 화면있음 = 상태.화면 !== null;
  useEffect(() => { if (화면있음) void use관리국.getState().첫접속확인(); }, [화면있음]);

  // 최소화한 창도 그려 두고 숨긴다 — 창 안 상태(열람기의 읽던 자리 등)가 복원 뒤에도 남게
  const 열린창 = 상태.순서.filter((id) => 상태.창들[id]?.열림);
  const 위 = 맨앞(상태);
  const 접속 = 상태.세션 ? 오늘글('단말', new Date(상태.세션.접속시각)) : '';
  const 숫자체 = { fontFamily: 서체만('숫자', k) };
  const 아이콘폭 = 16 * 그림배수(2, k);

  return (
    <div data-기다림={기다림 ?? undefined} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', borderRadius: p(10), background: 색.바탕, font: 글('ui', k), color: 색.먹, userSelect: 'none' }}>
      <div aria-hidden="true" onPointerDown={() => 고르기(null)} style={{ position: 'absolute', inset: 0, zIndex: 0 }} />
      <div aria-hidden="true" style={{ pointerEvents: 'none', position: 'absolute', left: 0, right: 0, top: 0, bottom: p(40), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: p(22) }}>
        <픽셀그림 이름="휘장32" 기본배수={7} k={k} style={{ opacity: 0.1 }} />
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: p(8), color: 색.그늘 }}>
          <span style={{ font: 글('본문', k), letterSpacing: p(8) }}>초상현상관리국</span>
          <span style={{ font: 글('ui', k), letterSpacing: p(3) }}>격리 단말</span>
        </div>
      </div>
      <section aria-label="단말 정보" style={{ position: 'absolute', right: p(20), bottom: p(54), display: 'grid', gridTemplateColumns: 'repeat(5, auto)', columnGap: p(7), rowGap: p(3), font: 글('ui', k, 16), color: 색.흐린글 }}>
        {/* 단말 번호 · 인가 · 정책 문구는 임시 원고 */}
        <span style={숫자체}>APMB-WS-0417</span><span aria-hidden="true">·</span><span>{상태.세션?.이름}</span><span aria-hidden="true">·</span><span>특수 인가자</span>
        <span>접속 <span style={숫자체}>{접속}</span></span><span aria-hidden="true">·</span><span>격리 정책 적용</span><span aria-hidden="true">·</span><span>외부 통신 차단</span>
        <span style={{ gridColumn: '1 / span 5' }}>열람 기록 중</span>
      </section>
      {/* 아이콘 열 — 원판은 한 줄 세로 열. 화면이 낮아(노트북 150%) 작업 표시줄에 닿으면 다음 열로 넘긴다(원판에 없는 동작) */}
      <nav aria-label="바탕화면 아이콘" style={{ position: 'absolute', left: p(16), top: p(20), maxHeight: p(m.화면.H - 작업표시줄높이 - 20), display: 'grid', gridAutoFlow: 'column', gridTemplateRows: `repeat(auto-fill, ${p(76)}px)`, gridAutoColumns: `${p(96)}px`, rowGap: p(8), columnGap: p(8), justifyItems: 'center', textAlign: 'center', zIndex: 2 }}>
        {아이콘들.map(({ id, 이름 }) => {
          const 골라짐 = 고른 === id;
          return (
            <button key={id} type="button" onClick={() => { 고르기(id); 상태.메뉴닫기(); }} onDoubleClick={() => { 고르기(id); 열기(id); }}
              style={{ background: 'none', border: 0, padding: 0, height: p(76), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-start', gap: p(5), font: 'inherit', color: 'inherit' }}>
              <span style={{ position: 'relative', display: 'block', width: 아이콘폭, height: 아이콘폭 }}>
                <픽셀그림 이름={id} 기본배수={2} k={k} />
                {골라짐 && <span style={{ position: 'absolute', inset: 0, background: `repeating-conic-gradient(${색.막대} 0 25%, transparent 0 50%) 0 0 / ${p(2)}px ${p(2)}px`, opacity: 0.55 }} />}
              </span>
              <가운데이름 줄들={이름} 세로={p(1)} 가로={p(3)} style={{ lineHeight: `${p(15)}px`, background: 골라짐 ? 색.막대 : 'transparent', color: 골라짐 ? 색.막대글 : 색.먹, outline: 골라짐 ? `${p(1)}px dotted ${색.막대글}` : 'none', outlineOffset: -p(1) }} />
            </button>
          );
        })}
      </nav>
      {열린창.map((id, i) => (
        <창틀 key={id} id={id} m={m} 활성={id === 위} z={10 + i} 숨김={!!상태.창들[id]?.최소화} 인트라넷={인트라넷} 열람기={열람기} />
      ))}
      <서랍 m={m} />
      <업무메뉴 m={m} 열기={열기} />
      <작업표시줄 m={m} />
    </div>
  );
}

// 가운데 정렬 이름 칸 — 반 픽셀 번짐을 막는다(바탕화면 설계 10-2). 원판의 손 보정과 같은 규칙:
// 칸 폭(가장 긴 줄)이 홀수면 칸 오른쪽에 1px, 각 줄은 (칸 폭 − 줄 폭)이 홀수면 그 줄 오른쪽에 1px.
// 글꼴이 늦게 들어와 폭이 바뀌어도 다시 잰다(ResizeObserver).
function 가운데이름({ 줄들, 세로, 가로, style }: { 줄들: string[]; 세로: number; 가로: number; style: React.CSSProperties }) {
  const 줄칸 = useRef<(HTMLSpanElement | null)[]>([]);
  const [폭들, 폭바꾸기] = useState<number[]>([]);
  useLayoutEffect(() => {
    const 재기 = () => 폭바꾸기(줄칸.current.map((칸) => 칸?.offsetWidth ?? 0));
    const 관찰 = new ResizeObserver(재기);
    줄칸.current.forEach((칸) => 칸 && 관찰.observe(칸));
    return () => 관찰.disconnect();
  }, [줄들.join('|')]);
  const 칸폭 = Math.max(0, ...폭들);
  return (
    <span style={{ display: 'inline-block', ...style, padding: `${세로}px ${가로 + (칸폭 % 2)}px ${세로}px ${가로}px` }}>
      {줄들.map((줄, i) => (
        <span key={i} style={{ display: 'block', paddingRight: 폭들[i] === undefined ? 0 : (칸폭 - 폭들[i]) % 2 }}>
          <span ref={(칸) => { 줄칸.current[i] = 칸; }} style={{ display: 'inline-block' }}>{줄}</span>
        </span>
      ))}
    </span>
  );
}
