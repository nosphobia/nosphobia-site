// 픽셀 그림 — 16칸 격자 그림을 정수배로(shape-rendering: crispEdges).
// 배수는 그림배수(기본배수, k): 16칸 아이콘 1배, 바탕화면 아이콘 2배(화면기준 설계 3절).
import type { CSSProperties } from 'react';
import { 그림배수 } from '../화면맞춤/배율';
import { 픽셀그림자료, type 그림이름 } from './픽셀그림자료';

export function 픽셀그림({ 이름, 기본배수 = 1, k, style }: { 이름: 그림이름; 기본배수?: number; k: number; style?: CSSProperties }) {
  const 그림 = 픽셀그림자료[이름], 배 = 그림배수(기본배수, k);
  return (
    <svg aria-hidden="true" width={그림.w * 배} height={그림.h * 배} viewBox={`0 0 ${그림.w} ${그림.h}`}
      shapeRendering="crispEdges" style={{ flexShrink: 0, display: 'block', ...style }}
      dangerouslySetInnerHTML={{ __html: 그림.속 }} />
  );
}
