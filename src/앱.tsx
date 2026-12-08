// 화면 흐름: 콘솔(임시) → 바탕화면(기술 설계 9-1 1번). 로그인이 살아 있으면 바탕화면부터.
import { useEffect } from 'react';
import { use관리국 } from './공통/저장소';
import { 임시콘솔 } from './os/콘솔/임시콘솔';
import { 화면맞춤층 } from './os/화면맞춤/화면맞춤층';

export function 앱() {
  const 단계 = use관리국((s) => s.단계);
  const 시작 = use관리국((s) => s.시작);
  useEffect(() => { void 시작(); }, [시작]);

  if (단계 === '확인중') return null;
  if (단계 === '콘솔') return <임시콘솔 />;
  return (
    <화면맞춤층>
      {(m) => (
        <div style={{ width: m.화면.W * m.k, height: m.화면.H * m.k, background: '#e6dfcf', borderRadius: m.p(10), font: `${m.p(12)}px Galmuri11`, padding: m.p(20), boxSizing: 'border-box' }}>
          빈 바탕화면 · k={m.k} · 화면 {m.화면.W} × {m.화면.H}
        </div>
      )}
    </화면맞춤층>
  );
}
