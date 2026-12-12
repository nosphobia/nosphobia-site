// 인트라넷 창 안의 선 그림 — 원판 Set13의 SVG 그대로(창 안은 픽셀 그림이 아니라 선 그림).
export function 휘장({ 크기, 색, 굵은선 }: { 크기: number; 색: string; 굵은선: number }) {
  return (
    <svg role="img" aria-label="관리국 휘장(임시)" width={크기} height={크기} viewBox="0 0 96 96" style={{ flexShrink: 0, display: 'block' }}>
      <circle cx="48" cy="48" r="44" fill="none" stroke={색} strokeWidth={굵은선} />
      <circle cx="48" cy="48" r="37" fill="none" stroke={색} strokeWidth="1.5" />
      <path d="M48 17 L79 48 L48 79 L17 48 Z" fill="none" stroke={색} strokeWidth={굵은선} />
      <path d="M48 29 L67 48 L48 67 L29 48 Z" fill="none" stroke={색} strokeWidth="1.5" />
    </svg>
  );
}

export function 꺾쇠({ 위로, 색 }: { 위로: boolean; 색: string }) {
  return (
    <svg aria-hidden="true" width="8" height="8" viewBox="0 0 8 8" style={{ flexShrink: 0, display: 'block' }}>
      <path d={위로 ? 'M1 5.5 L4 2.5 L7 5.5' : 'M1 2.5 L4 5.5 L7 2.5'} fill="none" stroke={색} strokeWidth="1.3" />
    </svg>
  );
}

export function 자물쇠({ 크기 = 10, 색 = '#5c5546' }: { 크기?: number; 색?: string }) {
  return (
    <svg aria-hidden="true" width={크기} height={크기} viewBox="0 0 12 12" style={{ flexShrink: 0, display: 'block' }}>
      <rect x="2" y="5.5" width="8" height="5.5" fill="none" stroke={색} strokeWidth="1.2" />
      <path d="M4 5.5 V4 a2 2 0 0 1 4 0 V5.5" fill="none" stroke={색} strokeWidth="1.2" />
    </svg>
  );
}
