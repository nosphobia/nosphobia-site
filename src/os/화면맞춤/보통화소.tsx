// 픽셀 층(장치 화소) 안에 놓이는 칸을 다시 보통 CSS px 세계로 돌려놓는다(기술 설계 1-1 '창 안 내용은 되돌린다').
import type { ReactNode } from 'react';

export function 보통화소({ 폭, 높이, dpr, children }: { 폭: number; 높이: number; dpr: number; children: ReactNode }) {
  return (
    <div style={{ width: 폭, height: 높이, overflow: 'hidden', position: 'relative' }}>
      <div style={{ width: 폭 / dpr, height: 높이 / dpr, transform: `scale(${dpr})`, transformOrigin: '0 0', position: 'relative' }}>
        {children}
      </div>
    </div>
  );
}
