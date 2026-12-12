// tools/변환/위치.ts — 원고 파일의 자리(lore 원고/와 content/가 같은 구성)에서 문서 종류 · 이름을 읽는다(명세 2-1).
import type { Diagnostic } from '../../src/공통/문서데이터.ts';

export const 사상체문서 = ['개요', '변칙성', '탐사 지침', '통제 지침', '이력'] as const;
export type 위치 =
  | { 파일: '문서'; 종류: '편람'; 이름: string; 번호: string; 맨위: '1' | '2'; 예시: boolean }
  | { 파일: '문서'; 종류: '사상체'; 이름: string; 등록번호: string; 순번: 1 | 2 | 3 | 4 | 5; 문서이름: string; 예시: boolean }
  | { 파일: '문서'; 종류: '기록'; 이름: string; 일련번호: string; 하위?: string; 예시: boolean }
  | { 파일: '문서'; 종류: '게시판'; 이름: string; 게시판: string; 글번호: string; 예시: boolean }
  | { 파일: '묶음'; 폴더: string; 예시: boolean }
  | { 파일: '연출' | '릴' | '설정'; 예시: boolean };

const 오류 = (file: string, code: string, message: string): Diagnostic =>
  ({ severity: '오류', code, source: { file, line: 1 }, message });

export function 위치읽기(path: string): { value?: 위치; diagnostics: Diagnostic[] } {
  const 예시 = path.startsWith('_예시/');
  const p = 예시 ? path.slice('_예시/'.length) : path;
  const ok = (value: 위치) => ({ value, diagnostics: [] });
  const bad = (message: string) => ({ diagnostics: [오류(path, 'PATH_INVALID', message)] });
  const [top] = p.split('/');

  if (p === '설정.yaml') return ok({ 파일: '설정', 예시 });
  if (p.endsWith('/_묶음.yaml')) return ok({ 파일: '묶음', 폴더: p.slice(0, -'/_묶음.yaml'.length), 예시 });
  if (top === '연출' && p.endsWith('.md')) return ok({ 파일: '연출', 예시 });
  if (top === '릴' && p.endsWith('.md')) return ok({ 파일: '릴', 예시 });

  if (top === '인트라넷') {
    const m = /^인트라넷\/(\d+(?:-\d+)*)_[^/]+\.md$/u.exec(p);
    if (!m) return bad("편람 원고는 '인트라넷/<메뉴 번호>_<이름>.md'여야 합니다");
    const 맨위 = m[1].split('-')[0];
    if (맨위 !== '1' && 맨위 !== '2') return bad(`편람 원고의 메뉴 번호는 1(본국 안내)이나 2(직무 편람)로 시작해야 합니다: ${m[1]}`);
    return ok({ 파일: '문서', 종류: '편람', 이름: m[1], 번호: m[1], 맨위, 예시 });
  }
  if (top === '사상체') {
    const m = /^사상체\/(\d{4})_[^/]+\/([1-5])_([^/]+)\.md$/u.exec(p);
    if (!m) return bad("사상체 문서는 '사상체/<등록 번호>_<이름>/<1~5>_<문서 이름>.md'여야 합니다");
    const 순번 = Number(m[2]) as 1 | 2 | 3 | 4 | 5;
    if (사상체문서[순번 - 1] !== m[3]) {
      return bad(`사상체 문서 ${순번}번은 '${사상체문서[순번 - 1]}'이어야 합니다: ${m[3]}`);
    }
    return ok({ 파일: '문서', 종류: '사상체', 이름: `${m[1]} ${m[3]}`, 등록번호: m[1], 순번, 문서이름: m[3], 예시 });
  }
  if (top === '기록') {
    const m = /^기록\/(\d{4})(?:-(\d{2}))?_[^/]+\.md$/u.exec(p);
    if (!m) return bad("기록 원고는 '기록/<일련번호 네 자리>_<제목>.md'(후속은 '-02')여야 합니다");
    return ok({ 파일: '문서', 종류: '기록', 이름: `기록 ${m[1]}${m[2] ? `-${m[2]}` : ''}`,
      일련번호: m[1], ...(m[2] ? { 하위: m[2] } : {}), 예시 });
  }
  if (top === '게시판') {
    const m = /^게시판\/(4-\d+)_[^/]+\/(\d+)_[^/]+\.md$/u.exec(p);
    if (!m) return bad("게시판 글은 '게시판/<메뉴 번호>_<게시판>/<글 번호>_<제목>.md'여야 합니다");
    return ok({ 파일: '문서', 종류: '게시판', 이름: `${m[1]} ${m[2]}`, 게시판: m[1], 글번호: m[2], 예시 });
  }
  return { diagnostics: [오류(path, 'UNKNOWN_FILE_KIND',
    "원고 자리를 알 수 없습니다: 인트라넷/ · 사상체/ · 기록/ · 게시판/ · 연출/ · 릴/ 아래에 두어야 합니다")] };
}
