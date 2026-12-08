// 화면 흐름: 콘솔(임시) → 바탕화면(기술 설계 9-1 1번). 로그인이 살아 있으면 바탕화면부터.
import { useEffect } from 'react';
import { use관리국 } from './공통/저장소';
import { 임시콘솔 } from './os/콘솔/임시콘솔';
import { 화면맞춤층 } from './os/화면맞춤/화면맞춤층';
import { 보통화소 } from './os/화면맞춤/보통화소';
import { 바탕화면 } from './os/바탕화면/바탕화면';

export function 앱() {
  const 단계 = use관리국((s) => s.단계);
  const 시작 = use관리국((s) => s.시작);
  useEffect(() => { void 시작(); }, [시작]);

  if (단계 === '확인중') return null;
  if (단계 === '콘솔') return <임시콘솔 />;
  return (
    <화면맞춤층>
      {(m) => (
        <바탕화면 m={m} 인트라넷={
          <보통화소 dpr={m.dpr}>
            <div style={{ padding: 16, font: '14px "Noto Sans KR", sans-serif', color: '#5c5546' }}>인트라넷 화면 자리(다음 작업)</div>
          </보통화소>
        } />
      )}
    </화면맞춤층>
  );
}
