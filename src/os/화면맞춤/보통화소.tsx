// 픽셀 층(장치 화소) 안에 놓이는 칸을 다시 보통 CSS px 세계로 돌려놓는다(기술 설계 1-1 '창 안 내용은 되돌린다').
// 부모 칸을 가득 채우고, 자기 크기(장치 화소)를 재서 안쪽을 크기 ÷ dpr, scale(dpr)로 그린다.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export function 보통화소({ dpr, children }: { dpr: number; children: ReactNode }) {
  const 칸 = useRef<HTMLDivElement>(null);
  const [크기, 크기바꾸기] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const 대상 = 칸.current!;
    const 재기 = () => 크기바꾸기({ w: 대상.clientWidth, h: 대상.clientHeight });
    재기();
    const 관찰 = new ResizeObserver(재기);
    관찰.observe(대상);
    return () => 관찰.disconnect();
  }, []);
  return (
    <div ref={칸} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {크기 && (
        <div className="보통화소" style={{ position: 'absolute', left: 0, top: 0, width: 크기.w / dpr, height: 크기.h / dpr, transform: `scale(${dpr})`, transformOrigin: '0 0' }}>
          {children}
        </div>
      )}
    </div>
  );
}
