// 바탕화면 픽셀 층의 "실제 화소 틀"(기술 설계 1-1).
// 틀을 장치 화소 크기로 그리고 scale(1/dpr)로 되돌려, 틀 안에서 1 CSS px = 실제 화소 1개가 되게 한다.
// 틀 안의 설계 값은 p(n) = 화소(n, k)로 바꿔 그린다.
import type { ReactNode } from 'react';
import { 논리화면, 배율단계, 화소, type 화면 } from './배율';
import { use창크기 } from './화면크기';

export type 맞춤값 = { k: number; dpr: number; 화면: 화면; p: (n: number) => number };

export const 최소폭 = 1280, 최소높이 = 600;

export function 화면맞춤층({ children }: { children: (맞춤: 맞춤값) => ReactNode }) {
  const { 폭, 높이, dpr } = use창크기();
  if (폭 < 최소폭 || 높이 < 최소높이) return <좁은화면안내 />;
  const k = 배율단계(dpr);
  const 맞춤: 맞춤값 = { k, dpr, 화면: 논리화면(폭, 높이, dpr, k), p: (n) => 화소(n, k) };
  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#050505' }}>
      <div
        className="원판틀 픽셀층"
        data-scale={Math.round(k * 100)}
        style={{
          position: 'absolute', left: 0, top: 0,
          width: Math.round(폭 * dpr), height: Math.round(높이 * dpr),
          transform: `scale(${1 / dpr})`, transformOrigin: '0 0',
          // 커서 자리 — 픽셀 커서 PNG(1 · 2 · 3배)가 들어오면 var만 바꾼다(design/README.md '못 옮긴 것').
          cursor: 'var(--커서-기본, default)',
        }}
      >
        {children(맞춤)}
      </div>
    </div>
  );
}

function 좁은화면안내() {
  // 임시 원고 — 문구 · 모양은 화면기준 작업이 정한다(기술 설계 1-1).
  return (
    <div style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', background: '#050505', color: '#d6cfbf', font: '14px/1.7 "Noto Sans KR", sans-serif', textAlign: 'center', padding: 24 }}>
      <p style={{ margin: 0 }}>[임시] 이 단말은 화면 폭 1280 × 높이 600 이상에서 열람할 수 있습니다.<br />브라우저 창을 키우거나 확대 배율을 줄여 주십시오.</p>
    </div>
  );
}
