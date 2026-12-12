// 단말이 '오늘'을 보여 주는 모든 자리는 이 부품에서 받는다(기술 설계 1-3).
// 원고 속 날짜(작성일 · 등록일 · 사건 일시)는 원고를 따르고 이 부품을 쓰지 않는다.
import { useSyncExternalStore } from 'react';

export type 오늘꼴 = '단말' | '단말날짜' | '한글' | '시각';
const 가린연도 = '20██';
const 두자리 = (n: number) => String(n).padStart(2, '0');

export function 오늘글(꼴: 오늘꼴, 때: Date = new Date()): string {
  const 월 = 때.getMonth() + 1, 일 = 때.getDate();
  const 시각 = `${두자리(때.getHours())}:${두자리(때.getMinutes())}`;
  switch (꼴) {
    case '단말': return `${가린연도}. ${월}. ${일}. ${시각}`;
    case '단말날짜': return `${가린연도}. ${월}. ${일}.`;
    case '한글': return `${가린연도}년 ${월}월 ${일}일`;
    case '시각': return 시각;
  }
}

// 한 화면 안의 모든 '오늘' 자리가 같은 값을 받도록 시계는 하나만 둔다.
let 지금 = new Date();
const 듣는이 = new Set<() => void>();
let 타이머: ReturnType<typeof setTimeout> | undefined;
function 다음분까지() {
  타이머 = setTimeout(() => { 지금 = new Date(); 듣는이.forEach((f) => f()); 다음분까지(); },
    60_000 - (Date.now() % 60_000));
}
function 구독(f: () => void) {
  듣는이.add(f);
  if (타이머 === undefined) { 지금 = new Date(); 다음분까지(); }
  return () => { 듣는이.delete(f); if (듣는이.size === 0) { clearTimeout(타이머); 타이머 = undefined; } };
}
export function use지금(): Date {
  return useSyncExternalStore(구독, () => 지금);
}
