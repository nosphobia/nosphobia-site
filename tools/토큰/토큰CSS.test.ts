import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { 토큰CSS } from './토큰CSS.ts';

const 토큰 = JSON.parse(readFileSync('design/tokens.json', 'utf8'));
const css = 토큰CSS(토큰);

describe('토큰CSS', () => {
  it(':root 한 덩어리', () => { expect(css.startsWith(':root{')).toBe(true); expect(css.trim().endsWith('}')).toBe(true); });
  it('색', () => { expect(css).toContain('--con-bg:#14110c;'); });
  it('테마별 색은 정상 테마 값', () => { expect(css).toContain('--os-titlebar:#2b2925;'); expect(css).toContain('--paper:#fbf8f1;'); expect(css).not.toContain('[object Object]'); });
  it('다른 토큰을 가리키는 값은 그 변수로', () => { expect(css).toContain('--intra-band:var(--os-titlebar);'); expect(css).toContain('--os-titlebar-off-1:var(--os-bevel-dark);'); expect(css).not.toMatch(/:[{]/); });
  it('치수', () => { expect(css).toContain('--size-titlebar:22px;'); expect(css).toContain('--size-screen-min-w:1280px;'); });
  it('그림자', () => { expect(css).toMatch(/--shadow-bevel-raised:inset [^;]+;/); });
  it('서체', () => { expect(css).toContain('--font-ui:"Galmuri11", "Nanum Gothic", sans-serif;'); });
  it('글자 짜임은 그 묶음의 서체를 쓴다', () => { expect(css).toMatch(/--type-con-title:700 40px\/1 var\(--font-mono\);/); expect(css).toContain('--type-con-title-ls:10px;'); });
  it('짜임에 서체가 따로 있으면 그것을 쓴다', () => { expect(css).toMatch(/--type-os-body:\d+ 15px\/[\w.]+ var\(--font-ui-body\);/); });
  it('모든 토큰 이름이 하나씩만 나온다', () => {
    const 이름들 = [...css.matchAll(/(--[\w-]+):/g)].map((m) => m[1]);
    expect(new Set(이름들).size).toBe(이름들.length);
  });
});
