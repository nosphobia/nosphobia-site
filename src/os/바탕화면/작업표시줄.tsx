// 작업 표시줄 — 원판 Tabs-base 174~186줄. 업무 버튼 · 열린 창 단추 · 알림 영역(업무 알림 · 업무 연락 · 열람 기록 표시 · 시각).
// 알림 건수 배지는 업무 알림 · 연락 내용을 넣을 때 함께 붙인다(지금은 내용이 빈 자리).
import type { CSSProperties } from 'react';
import { use관리국 } from '../../공통/저장소';
import { 오늘글, use지금 } from '../../공통/오늘';
import { 맨앞 } from '../창관리/창동작';
import { 창정의들 } from '../창관리/창정의';
import { 그림배수, 작업단추폭 } from '../화면맞춤/배율';
import type { 맞춤값 } from '../화면맞춤/화면맞춤층';
import { 볼록, 색, 서체만, 얕은오목, 오목 } from './모양';
import { 픽셀그림 } from './픽셀그림';

export const 움직임줄임 = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function 작업표시줄({ m }: { m: 맞춤값 }) {
  const { p, k } = m;
  const 상태 = use관리국();
  const 지금 = use지금();
  const 위 = 맨앞(상태);
  const 튀어나옴: CSSProperties = { background: 색.면, boxShadow: 볼록(p) };
  const 눌림: CSSProperties = { background: 색.종이, boxShadow: 오목(p) };
  const 칸막이: CSSProperties = { height: p(16), borderLeft: `${p(1)}px solid ${색.그늘}`, borderRight: `${p(1)}px solid ${색.종이}` };
  const 알림단추: CSSProperties = { position: 'relative', background: 'none', border: 0, padding: 0, display: 'flex' };
  const 배 = 그림배수(1, k);

  return (
    <footer style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: p(40), boxSizing: 'border-box', background: 색.면, borderTop: `${p(1)}px solid ${색.먹}`, boxShadow: `inset 0 ${p(1)}px 0 ${색.종이}`, display: 'flex', alignItems: 'center', gap: p(6), padding: `0 ${p(5)}px`, zIndex: 280 }}>
      <button type="button" aria-label="업무" title="업무" aria-haspopup="menu" onClick={상태.메뉴바꾸기}
        style={{ height: p(30), width: p(46), padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, ...(상태.메뉴 ? 눌림 : 튀어나옴) }}>
        <픽셀그림 이름="휘장16단추" k={k} />
      </button>
      <span aria-hidden="true" style={{ width: 0, height: p(26), borderLeft: `${p(1)}px solid ${색.그늘}`, borderRight: `${p(1)}px solid ${색.종이}`, margin: `0 ${p(2)}px` }} />
      {상태.작업단추.map((id) => {
        const 정의 = 창정의들[id], 앞 = id === 위;
        return (
          <button key={id} type="button" onClick={() => 상태.작업단추누름(id)}
            style={{ height: p(30), width: 작업단추폭(k), padding: `0 ${p(8)}px`, display: 'flex', alignItems: 'center', gap: p(6), border: 0, ...(앞 ? 눌림 : 튀어나옴), font: 'inherit', fontWeight: 앞 ? 700 : undefined, color: 색.먹, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden' }}>
            <픽셀그림 이름={정의.아이콘} k={k} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{정의.짧은이름}</span>
          </button>
        );
      })}
      <span style={{ flexGrow: 1 }} />
      <div style={{ height: p(30), display: 'flex', alignItems: 'center', gap: p(14), padding: `0 ${p(10)}px`, boxShadow: 얕은오목(p) }}>
        <button type="button" aria-label="업무 알림" title="업무 알림" onClick={() => 상태.서랍탭('알림', 움직임줄임())} style={알림단추}><픽셀그림 이름="업무알림" k={k} /></button>
        <button type="button" aria-label="업무 연락" title="업무 연락" onClick={() => 상태.서랍탭('연락', 움직임줄임())} style={알림단추}><픽셀그림 이름="업무연락" k={k} /></button>
        <span aria-hidden="true" style={칸막이} />
        <div role="status" aria-label="열람 기록 중" title="열람 기록 중 — 이 단말의 모든 열람은 기록됩니다" style={{ display: 'flex', alignItems: 'center', gap: p(6) }}>
          <span aria-hidden="true" style={{ position: 'relative', width: 10 * 배, height: 10 * 배, display: 'block' }}>
            <span style={{ position: 'absolute', inset: 0, opacity: 0.45 }}><픽셀그림 이름="고리" k={k} /></span>
            <span className="apmb-rec" style={{ position: 'absolute', left: 2 * 배, top: 2 * 배 }}><픽셀그림 이름="점" k={k} /></span>
          </span>
          <span>기록 중</span>
        </div>
        <span aria-hidden="true" style={칸막이} />
        <span style={{ fontFamily: 서체만('숫자', k) }}>{오늘글('시각', 지금)}</span>
      </div>
    </footer>
  );
}
