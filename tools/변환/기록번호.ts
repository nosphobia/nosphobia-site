// tools/변환/기록번호.ts — 기록 번호 세 묶음(세계관 기준 · 명세 2-4).
export const 인가숫자 = { KA: 1, TS: 2, SC: 3, RS: 4, CF: 5 } as const;

export function 검증숫자(일련번호: string): number {
  const s = Array.from(일련번호).reduce((sum, d, i) => sum + Number(d) * (i + 2), 0);
  return (11 - (s % 11)) % 10;
}

export function 기록번호만들기(a: { 사상체: string; 인가: keyof typeof 인가숫자; 일련번호: string; 하위?: string }): string {
  return `${a.사상체}-00${인가숫자[a.인가]}${검증숫자(a.일련번호)}-${a.일련번호}${a.하위 ? `-${a.하위}` : ''}`;
}

const 꼴 = /(?<![\d-])(\d{4})-00([1-5])(\d)-(\d{4})(?:-(\d{2}))?(?![\d-])/gu;

export function 기록번호찾기(text: string) {
  return Array.from(text.matchAll(꼴), (m) => ({
    번호: m[0], 일련번호: m[4], ...(m[5] ? { 하위: m[5] } : {}),
    맞음: Number(m[3]) === 검증숫자(m[4]), index: m.index ?? 0,
  }));
}
