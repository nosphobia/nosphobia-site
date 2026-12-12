// _묶음.yaml — 문서 묶음(편람 판 · 사상체 기록철 · 미분류 기록철)의 공통 정보(명세 2-2). 문서마다 반복하지 않는다.
import { isMap, isNode, isScalar } from 'yaml';
import type { YAMLMap } from 'yaml';
import type { Diagnostic, Source } from '../../src/공통/문서데이터.ts';
import type { ParseResult, SourceFile } from './구문.ts';
import { parseYaml } from './입력.ts';

/** 근원 약자 → 이름. 출처: lore `세계관/설정집.md` 근원 표 · `원고/인트라넷/2-1-1_근원.md`(12/8판). */
export const 근원이름: Record<string, string> = {
  MS: '백야', MT: '나방', SP: '거미', FG: '송곳', EV: '허물', AH: '재', LB: '천칭', UN: '미확인',
};
/** 형태 번호 → 이름. 출처: lore `원고/인트라넷/2-1-3_형태.md`(12/8판). */
export const 형태이름: Record<string, string> = {
  '01': '동물형', '02': '사물형', '03': '이계형', '04': '변화형', '05': '공간형', '06': '무형', UN: '미확인',
};
/** 위해 등급 약자. 출처: lore `원고/인트라넷/2-1-2_등급.md`. */
const 위해등급 = ['Bh', 'Ag', 'Ak', 'Ni', 'Ka', 'UN'];

export type 분류값 = { 값: string; 잠정: boolean };   // 값 'UN'이면 미확인
export type 편람묶음 = { 이름: string; 한자명: string; 판: number; 시행일: string; 등록일: string;
  릴?: string; 첫프레임?: number; 그밖: Record<string, unknown>; source: Source };
export type 사상체묶음 = { 등록번호: string; 근원: 분류값; 위해: 분류값; 통제: string; 형태: string;
  변칙패턴: string[]; 철: number; 편철시작: string; 보존기간: string; 등록일: string; 릴?: string; 첫프레임?: number; source: Source };
export type 미분류묶음 = { 철: number; 편철시작: string; 등록일: string; 릴?: string; 첫프레임?: number; source: Source };
export type 묶음모음 = { 편람: Map<'1' | '2', 편람묶음>; 사상체: Map<string, 사상체묶음>; 미분류?: 미분류묶음 };
/** 본 묶음과 `_예시/` 아래 묶음은 따로 둔다 — 예시가 본 값을 덮지 않게. */
export type 묶음들 = 묶음모음 & { 예시: 묶음모음 };

const 빈모음 = (): 묶음모음 => ({ 편람: new Map(), 사상체: new Map() });

/** 문서 하나가 볼 묶음: 예시 문서는 예시 묶음을 먼저, 없으면 본 묶음. */
export function 묶음고르기(묶음: 묶음들, 예시: boolean): 묶음모음 {
  if (!예시) return 묶음;
  return {
    편람: new Map([...묶음.편람, ...묶음.예시.편람]),
    사상체: new Map([...묶음.사상체, ...묶음.예시.사상체]),
    미분류: 묶음.예시.미분류 ?? 묶음.미분류,
  };
}

/** 날짜 칸은 '2001-02-05' 꼴만(문서에 보이는 '2001. 2. 5.' 꼴은 도구가 만든다). */
const 날짜 = (v: unknown) => {
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'string' ? v.trim() : undefined;
  return s && /^\d{4}-\d{2}-\d{2}$/u.test(s) ? s : undefined;
};

export function 묶음읽기(files: SourceFile[]): ParseResult<묶음들> {
  const 묶음: 묶음들 = { ...빈모음(), 예시: 빈모음() };
  const diagnostics: Diagnostic[] = [];
  for (const file of files) {
    const 예시 = file.path.startsWith('_예시/');
    const path = 예시 ? file.path.slice('_예시/'.length) : file.path;
    const 모음 = 예시 ? 묶음.예시 : 묶음;
    const text = (file.text.charCodeAt(0) === 0xfeff ? file.text.slice(1) : file.text).replace(/\r\n?/g, '\n');
    const parsed = parseYaml(text, file.path, 0);
    if (parsed.diagnostics.length > 0) { diagnostics.push(...parsed.diagnostics); continue; }
    const { doc, lineAt } = parsed;
    const at = (line: number): Source => ({ file: file.path, line });
    const err = (line: number, code: string, message: string) => diagnostics.push({ severity: '오류', code, source: at(line), message });
    if (!isMap(doc.contents)) { err(1, 'BUNDLE_VALUE_INVALID', '묶음 설정은 "키: 값" 형태여야 합니다'); continue; }

    /** 한 묶음(맵)의 칸 읽기 도우미. */
    const 칸읽기 = (map: YAMLMap, 이름: string, 기본줄: number) => {
      const pairOf = (key: string) => map.items.find((p) => isScalar(p.key) && String(p.key.value) === key);
      const lineOf = (key: string) => { const k = pairOf(key)?.key; return isNode(k) && k.range ? lineAt(k.range[0]) : 기본줄; };
      const value = (key: string) => { const v = pairOf(key)?.value; return isNode(v) ? v.toJSON() : undefined; };
      const 필수 = <T>(key: string, check: (v: unknown) => T | undefined): T | undefined => {
        const v = value(key);
        if (v === undefined || v === null || v === '') { err(기본줄, 'BUNDLE_CONFIG_MISSING', `'${이름}' 묶음에 '${key}' 칸이 없습니다`); return undefined; }
        const ok = check(v);
        if (ok === undefined) err(lineOf(key), 'BUNDLE_VALUE_INVALID', `'${이름}' 묶음의 '${key}' 값이 틀립니다: ${JSON.stringify(v)}`);
        return ok;
      };
      const 선택 = <T>(key: string, check: (v: unknown) => T | undefined): T | undefined => {
        const v = value(key);
        if (v === undefined || v === null) return undefined;
        const ok = check(v);
        if (ok === undefined) err(lineOf(key), 'BUNDLE_VALUE_INVALID', `'${이름}' 묶음의 '${key}' 값이 틀립니다: ${JSON.stringify(v)}`);
        return ok;
      };
      return { 필수, 선택, value, lineOf, keys: () => map.items.map((p) => (isScalar(p.key) ? String(p.key.value) : '')) };
    };
    const 글 = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v.trim() : typeof v === 'number' ? String(v) : undefined);
    const 수 = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : undefined);

    if (path === '인트라넷/_묶음.yaml') {
      for (const pair of doc.contents.items) {
        const 키 = isScalar(pair.key) ? String(pair.key.value) : '';
        const 줄 = isNode(pair.key) && pair.key.range ? lineAt(pair.key.range[0]) : 1;
        if (키 !== '1' && 키 !== '2') { err(줄, 'BUNDLE_VALUE_INVALID', `편람 묶음은 '1'(본국 안내)과 '2'(직무 편람)만 둡니다: '${키}'`); continue; }
        if (!isMap(pair.value)) { err(줄, 'BUNDLE_VALUE_INVALID', `'${키}' 묶음은 "키: 값" 묶음이어야 합니다`); continue; }
        const c = 칸읽기(pair.value, 키, 줄);
        const 이름 = c.필수('이름', 글), 한자명 = c.필수('한자명', 글), 판 = c.필수('판', 수);
        const 시행일 = c.필수('시행일', 날짜), 등록일 = c.필수('등록일', 날짜);
        const 릴 = c.선택('릴', 글), 첫프레임 = c.선택('첫 프레임', 수);
        const 그밖: Record<string, unknown> = {};
        for (const k of c.keys()) if (!['이름', '한자명', '판', '시행일', '등록일', '릴', '첫 프레임'].includes(k)) 그밖[k] = c.value(k);
        if (이름 && 한자명 && 판 !== undefined && 시행일 && 등록일) {
          모음.편람.set(키, { 이름, 한자명, 판, 시행일, 등록일, ...(릴 ? { 릴 } : {}), ...(첫프레임 !== undefined ? { 첫프레임 } : {}), 그밖, source: at(줄) });
        }
      }
      continue;
    }

    const 사상체폴더 = /^사상체\/(\d{4})_[^/]+\/_묶음\.yaml$/u.exec(path);
    if (사상체폴더) {
      const c = 칸읽기(doc.contents, 사상체폴더[1], 1);
      const 분류 = (허용: (값: string) => boolean) => (v: unknown) => {
        const m = typeof v === 'string' ? /^(\S+)(\s+잠정)?$/u.exec(v.trim()) : null;
        return m && 허용(m[1]) ? { 값: m[1], 잠정: Boolean(m[2]) } : undefined;
      };
      // 따옴표 없는 0127은 YAML이 숫자 127로 읽는다 — 네 자리로 되돌린다
      const 등록번호 = c.필수('등록 번호', (v) => {
        const s = typeof v === 'number' ? String(v).padStart(4, '0') : 글(v);
        return s && /^\d{4}$/u.test(s) ? s : undefined;
      });
      if (등록번호 && 등록번호 !== 사상체폴더[1]) {
        err(c.lineOf('등록 번호'), 'BUNDLE_VALUE_INVALID', `등록 번호 ${등록번호}가 폴더 이름의 번호 ${사상체폴더[1]}와 다릅니다`);
      }
      const 근원 = c.필수('근원', 분류((x) => x in 근원이름));
      const 위해 = c.필수('위해', 분류((x) => 위해등급.includes(x)));
      const 통제 = c.필수('통제', 글);
      const 형태 = c.필수('형태', (v) => { const s = 글(v); return s && s.padStart(2, '0') in 형태이름 ? (s === 'UN' ? s : s.padStart(2, '0')) : undefined; });
      const 변칙패턴 = c.value('변칙 패턴');
      if (!Array.isArray(변칙패턴) || !변칙패턴.every((x) => typeof x === 'string')) {
        if (변칙패턴 === undefined) err(1, 'BUNDLE_CONFIG_MISSING', `'${사상체폴더[1]}' 묶음에 '변칙 패턴' 칸이 없습니다`);
        else err(c.lineOf('변칙 패턴'), 'BUNDLE_VALUE_INVALID', `'변칙 패턴'은 글 목록이어야 합니다`);
      }
      const 철 = c.필수('철', 수), 편철시작 = c.필수('편철 시작', 날짜), 보존기간 = c.필수('보존 기간', 글), 등록일 = c.필수('등록일', 날짜);
      const 릴 = c.선택('릴', 글), 첫프레임 = c.선택('첫 프레임', 수);
      if (등록번호 === 사상체폴더[1] && 근원 && 위해 && 통제 && 형태 && Array.isArray(변칙패턴) && 철 !== undefined && 편철시작 && 보존기간 && 등록일) {
        모음.사상체.set(등록번호, { 등록번호, 근원, 위해, 통제, 형태, 변칙패턴: 변칙패턴 as string[], 철, 편철시작, 보존기간, 등록일,
          ...(릴 ? { 릴 } : {}), ...(첫프레임 !== undefined ? { 첫프레임 } : {}), source: at(1) });
      }
      continue;
    }

    if (path === '기록/_묶음.yaml') {
      const c = 칸읽기(doc.contents, '미분류', 1);
      const 철 = c.필수('철', 수), 편철시작 = c.필수('편철 시작', 날짜), 등록일 = c.필수('등록일', 날짜);
      const 릴 = c.선택('릴', 글), 첫프레임 = c.선택('첫 프레임', 수);
      if (철 !== undefined && 편철시작 && 등록일) {
        모음.미분류 = { 철, 편철시작, 등록일, ...(릴 ? { 릴 } : {}), ...(첫프레임 !== undefined ? { 첫프레임 } : {}), source: at(1) };
      }
      continue;
    }
    err(1, 'PATH_INVALID', "_묶음.yaml은 '인트라넷/' · '사상체/<등록 번호>_<이름>/' · '기록/'에만 둡니다");
  }
  return { value: 묶음, diagnostics };   // 틀린 묶음만 빠지고 나머지는 쓴다
}

/** 식별 번호 'MT-Ag-01-0127'. 잠정 여부는 번호에 나타나지 않는다(편람 2-1). */
export function 식별번호(s: 사상체묶음): string {
  return `${s.근원.값}-${s.위해.값}-${s.형태}-${s.등록번호}`;
}

/** 사상체 개요의 표제 한 줄 '나방(잠정) · Ag · 주의'. */
export function 표제(s: 사상체묶음): string {
  const 잠정 = (v: 분류값) => (v.잠정 ? '(잠정)' : '');
  return `${근원이름[s.근원.값]}${잠정(s.근원)} · ${s.위해.값}${잠정(s.위해)} · ${s.통제}`;
}
