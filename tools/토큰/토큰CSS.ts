// design/tokens.json을 CSS 변수 한 덩어리로 바꾼다(기술 설계 9-1 4번 — 손으로 옮겨 적지 않음).
// 색 몇 개는 테마별 값({ normal, infected })이다. 감염 테마는 보류(Design System '임시·보류')라 정상 값만 쓴다.
type 값토큰 = { name: string; value: string | { normal: string; infected?: string } };
type 짜임 = { name: string; fontSize: string; lineHeight: number | string; fontWeight: number; letterSpacing?: string; family?: string };
export type 토큰파일 = {
  color: { tokens: 값토큰[] }; spacing: { tokens: 값토큰[] }; radius: { tokens: 값토큰[] };
  shadow: { tokens: 값토큰[] }; size: { tokens: 값토큰[] };
  type: { families: Record<string, string>; groups: { family: string; styles: 짜임[] }[] };
};

// 값이 {다른-토큰}이면 그 변수를 가리킨다.
const 참조풀기 = (값: string) => 값.replace(/[{]([\w-]+)[}]/g, 'var(--$1)');

export function 토큰CSS(t: 토큰파일): string {
  const 줄: string[] = [];
  for (const 묶음 of [t.color, t.spacing, t.radius, t.shadow, t.size])
    for (const { name, value } of 묶음.tokens) 줄.push(`--${name}:${참조풀기(typeof value === 'string' ? value : value.normal)};`);
  for (const [키, 값] of Object.entries(t.type.families)) 줄.push(`--font-${키}:${값};`);
  for (const 묶음 of t.type.groups)
    for (const s of 묶음.styles) {
      줄.push(`--type-${s.name}:${s.fontWeight} ${s.fontSize}/${s.lineHeight} var(--font-${s.family ?? 묶음.family});`);
      줄.push(`--type-${s.name}-ls:${s.letterSpacing ?? 'normal'};`);
    }
  return `:root{${줄.join('')}}\n`;
}
