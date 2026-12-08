// 브라우저 창 크기와 devicePixelRatio를 구독한다. 창을 다른 모니터로 옮기거나
// 브라우저 확대(Ctrl +)로 dpr이 바뀌면 matchMedia change가 오고, 새 dpr로 다시 건다.
import { useSyncExternalStore } from 'react';

export type 창크기 = { 폭: number; 높이: number; dpr: number };

const 읽기 = (): 창크기 => ({ 폭: window.innerWidth, 높이: window.innerHeight, dpr: window.devicePixelRatio || 1 });
let 지금 = 읽기();

function 스냅샷(): 창크기 {
  const n = 읽기();
  if (n.폭 !== 지금.폭 || n.높이 !== 지금.높이 || n.dpr !== 지금.dpr) 지금 = n;
  return 지금;
}

function 구독(알림: () => void) {
  let mq: MediaQueryList | undefined;
  const 바뀜 = () => { 다시걸기(); 알림(); };
  function 다시걸기() {
    mq?.removeEventListener('change', 바뀜);
    mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    mq.addEventListener('change', 바뀜);
  }
  다시걸기();
  window.addEventListener('resize', 알림);
  return () => { mq?.removeEventListener('change', 바뀜); window.removeEventListener('resize', 알림); };
}

export function use창크기(): 창크기 {
  return useSyncExternalStore(구독, 스냅샷);
}
