// 업무 서랍 — 원판 Tabs-base 105~164줄. 나옴 0.25초 · 들어감 0.2초 steps(4).
// 내용은 빈 자리(기술 설계 9-1 3번): 업무 알림 · 연락 내용과 건수는 아직 넣지 않는다. 안내 문구는 임시 원고.
import type { CSSProperties } from 'react';
import { use관리국 } from '../../공통/저장소';
import type { 맞춤값 } from '../화면맞춤/화면맞춤층';
import { 계단, 볼록, 색, 글 } from './모양';
import { 픽셀그림 } from './픽셀그림';
import { 움직임줄임 } from './작업표시줄';

type 탭 = '알림' | '연락';
const 탭글: Record<탭, { 이름: string; 그림: '업무알림' | '업무연락'; 빈글: string; 보관: string; 단추: string[] }> = {
  알림: { 이름: '업무 알림', 그림: '업무알림', 빈글: '업무 알림이 없습니다.', 보관: '알림은 30일 동안 보관됩니다.', 단추: ['모두 수신 확인', '알림함 열기'] },
  연락: { 이름: '업무 연락', 그림: '업무연락', 빈글: '받은 연락이 없습니다.', 보관: '연락은 관리국 서버에 보관됩니다.', 단추: ['업무 연락부 열기'] },
};

export function 서랍({ m }: { m: 맞춤값 }) {
  const { p, k } = m;
  const 상태 = use관리국();
  const 열림 = 상태.서랍 !== '닫힘';
  const 글탭 = 탭글[상태.탭];
  const 단추: CSSProperties = { height: p(26), padding: `0 ${p(10)}px`, border: 0, background: 색.면, boxShadow: 볼록(p), font: 'inherit', color: 색.먹 };
  const 기본단추: CSSProperties = { ...단추, outline: `${p(1)}px dotted ${색.먹}`, outlineOffset: -p(5) };

  // 손잡이 탭 — 닫혀 있으면 화면 오른쪽 위 12px, 열려 있으면 서랍 왼쪽 바깥 −34px
  const 탭들 = (
    <div style={{ position: 'absolute', ...(열림 ? { left: -p(34) } : { right: 0 }), top: p(12), width: p(34), display: 'flex', flexDirection: 'column', gap: p(4), zIndex: 10 }}>
      {(['알림', '연락'] as const).map((t) => {
        const 이탭 = 탭글[t], 닫기 = 열림 && 상태.탭 === t;
        return (
          <button key={t} type="button" title={이탭.이름} aria-label={`${이탭.이름} 서랍 ${닫기 ? '닫기' : '열기'}`} onClick={() => 상태.서랍탭(t, 움직임줄임())}
            style={{ position: 'relative', width: p(34), padding: `${p(8)}px 0`, boxSizing: 'border-box', border: 0, background: 열림 && 상태.탭 !== t ? 색.꺼진탭 : 색.면, boxShadow: `inset ${p(1)}px ${p(1)}px 0 ${색.종이}, inset 0 ${-p(1)}px 0 ${색.먹}, ${-p(1)}px 0 0 ${색.먹}, 0 ${-p(1)}px 0 ${색.먹}, ${-p(3)}px ${p(3)}px 0 rgba(0,0,0,.18)`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: p(8), font: 글('ui', k, undefined, true), color: 색.먹 }}>
            <span style={{ display: 'flex', flexDirection: 'column', gap: p(2) }}>
              {[0, 1, 2].map((i) => <span key={i} style={{ display: 'block', width: p(12), borderTop: `${p(1)}px solid ${색.그늘}`, borderBottom: `${p(1)}px solid ${색.종이}` }} />)}
            </span>
            <픽셀그림 이름={이탭.그림} k={k} />
            <픽셀그림 이름={열림 ? '열린탭화살' : '닫힌탭화살'} k={k} />
          </button>
        );
      })}
    </div>
  );

  if (!열림) return 탭들;
  return (
    <aside aria-label="업무 서랍" className={상태.서랍 === '닫는중' ? 'anim-out' : 'anim-in'}
      style={{ position: 'absolute', right: 0, top: 0, bottom: p(40), width: p(380), boxSizing: 'border-box', padding: p(4), display: 'flex', flexDirection: 'column', background: 색.면, boxShadow: `${볼록(p)}, ${-p(3)}px 0 0 rgba(42,39,34,.18)`, zIndex: 250 }}>
      {탭들}
      <header style={{ height: p(22), flexShrink: 0, position: 'relative', background: 계단('90deg', true), color: 색.막대글, display: 'flex', alignItems: 'center', gap: p(6), padding: `0 ${p(2)}px 0 ${p(4)}px` }}>
        <픽셀그림 이름={글탭.그림} k={k} />
        <b style={{ flexGrow: 1 }}>{글탭.이름}</b>
        <button type="button" aria-label="닫기" onClick={() => 상태.서랍닫기(움직임줄임())}
          style={{ width: p(18), height: p(16), padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, background: 색.면, boxShadow: 볼록(p), position: 'relative' }}>
          <픽셀그림 이름="닫기" k={k} />
        </button>
      </header>
      <div style={{ flexGrow: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: p(10), padding: `${p(12)}px ${p(8)}px ${p(8)}px` }}>
        <div style={{ color: 색.흐린글 }}>{글탭.빈글}</div>
      </div>
      <div style={{ padding: `0 ${p(8)}px`, color: 색.흐린글 }}>{글탭.보관}</div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: p(6), padding: `${p(8)}px ${p(6)}px ${p(5)}px` }}>
        {글탭.단추.map((이름, i) => <button key={이름} type="button" style={i === 글탭.단추.length - 1 ? 기본단추 : 단추}>{이름}</button>)}
      </div>
    </aside>
  );
}
