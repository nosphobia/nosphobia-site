// 업무 메뉴 — 원판 Tabs-base 165~173줄(바탕화면 설계 3절). 나옴 0.2초 · 하위 판 0.16초 steps(4).
// 부속 프로그램은 모두 '권한 없음' — 누르면 접근 거부 창.
import type { CSSProperties } from 'react';
import { use관리국 } from '../../공통/저장소';
import type { 창id } from '../창관리/창정의';
import type { 맞춤값 } from '../화면맞춤/화면맞춤층';
import { 계단, 볼록, 색, 글, 창그림자 } from './모양';
import { 픽셀그림 } from './픽셀그림';
import type { 그림이름 } from './픽셀그림자료';

const 부속 = ['계산기', '그림판', '녹음기', '외부 저장 장치', '외부 연결', '단말 설정'];

export function 업무메뉴({ m, 열기 }: { m: 맞춤값; 열기: (id: 창id) => void }) {
  const { p, k } = m;
  const 상태 = use관리국();
  if (!상태.메뉴) return null;
  const 판: CSSProperties = { padding: p(4), boxSizing: 'border-box', background: 색.면, boxShadow: `${볼록(p)}, ${창그림자(p)}` };
  const 항목모양: CSSProperties = { display: 'flex', alignItems: 'center', gap: p(10), width: '100%', height: p(30), padding: `0 ${p(10)}px`, boxSizing: 'border-box', border: 0, font: 글('ui', k), textAlign: 'left' };
  const 구분선 = <span aria-hidden="true" style={{ display: 'block', height: 0, margin: `${p(4)}px ${p(4)}px`, borderTop: `${p(1)}px solid ${색.그늘}`, borderBottom: `${p(1)}px solid ${색.종이}` }} />;
  const 항목 = (그림: 그림이름, 이름: string, 누름: () => void, 끝?: React.ReactNode) => (
    <button type="button" role="menuitem" className="mi" onClick={누름} style={항목모양}>
      <픽셀그림 이름={그림} k={k} /><span>{이름}</span>{끝}
    </button>
  );

  return <>
    <div role="menu" aria-label="업무" className="anim-up" style={{ ...판, position: 'absolute', left: p(4), bottom: p(41), width: p(260), display: 'flex', zIndex: 300 }}>
      <div aria-hidden="true" style={{ width: p(28), flexShrink: 0, background: 계단('0deg', true), display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', gap: p(8), paddingBottom: p(10), color: 색.막대글 }}>
        <span style={{ writingMode: 'vertical-rl', textOrientation: 'upright', font: 글('본문', k), letterSpacing: p(3) }}>초상현상관리국</span>
        <픽셀그림 이름="휘장16띠" k={k} />
      </div>
      <div style={{ flexGrow: 1, display: 'flex', flexDirection: 'column', padding: `${p(2)}px 0 ${p(2)}px ${p(2)}px` }}>
        {항목('intranet', '인트라넷', () => 열기('intranet'))}
        {항목('folder', '문서함', () => 열기('folder'))}
        {항목('notepad', '메모장', () => 열기('notepad'))}
        {구분선}
        {항목('terminal', '부속 프로그램', 상태.하위바꾸기, <span style={{ marginLeft: 'auto', display: 'flex' }}><픽셀그림 이름="하위화살" k={k} /></span>)}
        {항목('textfile', '단말 이용 안내', () => 열기('textfile'))}
        {구분선}
        {/* 단말 잠금 화면은 아직 정하지 않음(바탕화면 설계 9절) — 원판대로 메뉴만 닫는다 */}
        {항목('자물쇠', '단말 잠금', 상태.메뉴닫기)}
        {항목('terminal', '접속 종료', () => void 상태.로그아웃())}
      </div>
    </div>
    {상태.하위 && (
      <div role="menu" aria-label="부속 프로그램" className="anim-right" style={{ ...판, position: 'absolute', left: p(266), bottom: p(131), width: p(220), zIndex: 301 }}>
        {부속.map((이름) => (
          <button key={이름} type="button" role="menuitem" className="mi" onClick={() => 열기('deny')} style={{ ...항목모양, height: p(28) }}>
            <span style={{ flexGrow: 1, color: 색.흐린글 }}>{이름}</span>
            <픽셀그림 이름="자물쇠" k={k} />
            <span style={{ color: 색.흐린글 }}>권한 없음</span>
          </button>
        ))}
      </div>
    )}
  </>;
}
