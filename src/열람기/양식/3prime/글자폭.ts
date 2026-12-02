/**
 * 3′ 양식 활자로 쓴 글의 폭(em) 어림. 영문·숫자·공백(Courier Prime)은 0.6em,
 * 한글·한자 등 넓은 글자는 1em으로 센다. 변환 도구(비침 테이프 폭)와 표 칸 폭이 같이 쓴다.
 */
export function textWidth(text: string): number {
  const width = Array.from(text).reduce((sum, ch) => sum + (/[\u0000-ɏ -⁯]/u.test(ch) ? 0.6 : 1), 0);
  return Math.round(width * 100) / 100;
}
