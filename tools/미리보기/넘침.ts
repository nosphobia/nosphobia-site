// 미리보기 전용 종이 넘침 측정. 판독 효과·배율은 적용하지 않고, 프레임을 자동으로 나누지 않는다.

const px = (value: string | undefined) => Number.parseFloat(value ?? '') || 0;
const TOLERANCE = 0.5;

/**
 * 종이(.paper) 안 본문이 내부 콘텐츠 하단을 넘거나 절대 배치 요소(메모·도판)가 종이 밖으로 나가면 true.
 * .paper가 overflow:hidden이라 아래 여백을 침범한 경우는 scrollHeight만으로 놓칠 수 있어 위치도 잰다.
 */
export function hasOverflow(paper: HTMLElement): boolean {
  const view = paper.ownerDocument.defaultView;
  if (!view) return false;
  if (paper.scrollHeight > paper.clientHeight + 1) return true;
  const style = view.getComputedStyle(paper);
  const edge = paper.getBoundingClientRect();
  const contentBottom = edge.bottom - px(style.borderBottomWidth) - px(style.paddingBottom);
  for (const child of Array.from(paper.children)) {
    const rect = child.getBoundingClientRect();
    const position = view.getComputedStyle(child).position;
    if (position === 'absolute' || position === 'fixed') {
      if (rect.top < edge.top - TOLERANCE || rect.left < edge.left - TOLERANCE
        || rect.right > edge.right + TOLERANCE || rect.bottom > edge.bottom + TOLERANCE) return true;
    } else if (rect.bottom > contentBottom + TOLERANCE) {
      return true;
    }
  }
  return false;
}

/** 글꼴 로딩 완료·그림 load·크기 변화 때마다 measure를 다시 부른다. 반환값은 정리 함수. */
export function watchPaper(paper: HTMLElement, measure: () => void): () => void {
  let alive = true;
  const run = () => { if (alive) measure(); };
  run();
  void paper.ownerDocument.fonts?.ready.then(run);
  const images = Array.from(paper.querySelectorAll('img'));
  for (const image of images) image.addEventListener('load', run);
  const observer = new ResizeObserver(run);
  observer.observe(paper);
  for (const child of Array.from(paper.children)) observer.observe(child);
  return () => {
    alive = false;
    observer.disconnect();
    for (const image of images) image.removeEventListener('load', run);
  };
}
