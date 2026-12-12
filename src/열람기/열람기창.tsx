// 열람기 창 안 — 저장소의 열람 대상(릴 · 프레임)으로 릴을 찾아 열람기를 띄운다.
import { useSyncExternalStore } from 'react';
import { use관리국 } from '../공통/저장소';
import { 열람기 } from './열람기';
import { 릴찾기 as 견본릴찾기 } from './견본릴';
import { 견본면들 } from './견본면';
import type { 릴, 필름면그리기 } from './릴모양';

// 지금 필름 면은 견본(임시 원고 — RW1 시안 글)뿐이고 개발 화면에서만 쓴다. 공개 빌드에는 넣지 않는다
// (견본 글이 보호 문구와 겹쳐 누출 시험에 걸림). 2편이 실제 릴 · 면 그리기를 넘기면 바꾼다.
const 견본면: 필름면그리기 = import.meta.env.DEV ? (_릴, f, 꾸밈) => 견본면들[f.번호]?.(꾸밈) ?? null : () => null;
const 릴찾기 = (이름: string): 릴 | undefined => (import.meta.env.DEV ? 견본릴찾기(이름) : undefined);

const 줄이기질의 = '(prefers-reduced-motion: reduce)';
const 줄이기구독 = (f: () => void) => { const m = matchMedia(줄이기질의); m.addEventListener('change', f); return () => m.removeEventListener('change', f); };
const 줄이기 = () => matchMedia(줄이기질의).matches;

export function 열람기창() {
  const 대상 = use관리국((s) => s.열람대상);
  const 동작줄이기 = useSyncExternalStore(줄이기구독, 줄이기);
  const 릴 = 대상 && 릴찾기(대상.릴);
  if (!대상) return null;
  // 임시 문구 — 릴 데이터가 아직 없는 릴(2편 전)
  if (!릴) return <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: '#d6cfbf', color: '#5c564b', font: '14px/1.6 "Nanum Gothic", sans-serif' }}>[임시] 릴 {대상.릴}의 필름이 아직 등록되지 않았습니다.</div>;
  return <열람기 key={릴.릴} 릴={릴} 면={견본면} 처음={Number(대상.프레임)} 줄이기={동작줄이기} />;
}
