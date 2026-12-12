// 논리문서 조립(12/12, 명세 2절) — 위치 · 묶음 설정 · 머리 · 본문을 합쳐, 전산본 · 필름 쪽이 함께 쓰는 문서 하나로 만든다.
import type { Diagnostic, Source, 경로칸, 공개상태 } from '../../src/공통/문서데이터.ts';
import type { BodyBlock, ParseResult, RawInline, SourceFile } from './구문.ts';
import { 기록번호만들기, 인가숫자 } from './기록번호.ts';
import { parseInline } from './인라인.ts';
import { 머리읽기, 줄나누기 } from './머리.ts';
import { 묶음고르기, 식별번호, 표제, 형태이름 } from './묶음.ts';
import type { 묶음들, 사상체묶음 } from './묶음.ts';
import { parseBody } from './본문.ts';
import { 메뉴찾기 } from './설정.ts';
import type { 설정 } from './설정.ts';
import { 위치읽기 } from './위치.ts';
import type { 위치 } from './위치.ts';

export type 논리문서 = {
  위치: Extract<위치, { 파일: '문서' }>; source: Source;   // 머리 원문(fields)은 담지 않는다 — 가린 원문이 남지 않게
  칸줄: Record<string, number>;   // 머리 칸 이름 → 줄 번호(검사 진단 위치)
  이름: string; 번호: string; 제목: string;
  상태?: '초안'; 공개: 공개상태; 등록일: string; 보존: '전산' | '전산+필름';
  관련: string[]; 편철일?: string; 열람구간?: string;
  기록번호?: string; 구분?: '사건' | '연구';
  표제?: string; 머리칸: { 칸: string; 값: RawInline[] }[];
  결재?: { 칸: string; 날짜: string }[];
  묶음설명: { 편람: string; 등록: string; 경로: 경로칸[] };   // 전산본 제호 · 경로 재료
  절번호?: string;          // 표 · 도판 번호의 앞 수. 기록 · 게시판은 없음
  기준일: string;           // 'YYYY-MM-DD' — 편람은 묶음 시행일, 그 밖은 등록일. 연혁 끝 '… 현재'에 씀
  blocks: BodyBlock[];
};

/** 없어진 옛 머리 칸 → 대신 쓰는 것. */
const 옛칸: Record<string, string> = {
  문서번호: "파일 위치와 '#' 줄로 정합니다", 제목: "'#' 줄로 적습니다", 분류: '파일 위치로 정합니다',
  패턴: '지우면 됩니다', 릴: '묶음 설정(_묶음.yaml)에 적습니다', 프레임: '묶음 설정(_묶음.yaml)에 적습니다',
  전산입력: "본문의 '@전산 입력 끝' 줄로 적습니다", 양식: '지우면 됩니다',
};
const 공개값: readonly string[] = ['열람', '권한 없음', '비공개'];
const 엄함: Record<공개상태, number> = { 열람: 0, '권한 없음': 1, 비공개: 2 };
const 더엄한 = (a: 공개상태, b: 공개상태): 공개상태 => (엄함[a] >= 엄함[b] ? a : b);
/** 머리에 쓸 수 있는 칸(명세 2-3). 그 밖의 칸은 오타일 수 있어 오류 — 공개 범위가 조용히 바뀌지 않게. */
const 공통칸 = ['상태', '공개', '등록일', '보존', '관련', '편철일', '열람구간', '열람기'];
const 종류칸 = {
  기록: ['구분', '관련 사상체', '인가', '일시', '기간', '장소', '변칙 재해', '담당', '결재'],
  지침: ['대상', '인원', '인가', '목표 상태', '담당'],
  게시판: ['게시 부서', '게시일', '구분', '관련 기록'],
};

/** '2001-02-05' → '2001. 2. 5.' */
export function 날짜글(날짜: string): string {
  const [y, m, d] = 날짜.split('-');
  return `${y}. ${Number(m)}. ${Number(d)}.`;
}

/** 조각의 글자만(검열은 █로). 원문이 남지 않게 조각에서 만든다 — 제목 줄 · 표 번호 · 머리칸 이름. */
export function 글자만(parts: RawInline[]): string {
  return parts.map((p) => {
    switch (p.kind) {
      case 'text': return p.text;
      case 'bold': return 글자만(p.parts);
      case 'redaction': case 'blocked': case 'translucent': return '█'.repeat(p.count);
      case 'variant': return 글자만(p.digital);
      case 'mark': case 'footnote': return '';
    }
  }).join('');
}

/** 본문 전체가 지침인 문서: 사상체 탐사 · 통제 지침. 편람 2-4-x는 원판 w5처럼 보통 문서 + '::: 지침' 상자. */
export function 지침문서(위치: 논리문서['위치']): boolean {
  return 위치.종류 === '사상체' && (위치.순번 === 3 || 위치.순번 === 4);
}

export function 문서조립(file: SourceFile, ctx: { 설정: 설정; 묶음: 묶음들 }): ParseResult<논리문서> {
  const 자리 = 위치읽기(file.path);
  if (!자리.value) return { diagnostics: 자리.diagnostics };
  if (자리.value.파일 !== '문서') {
    return { diagnostics: [{ severity: '오류', code: 'PATH_INVALID', source: { file: file.path, line: 1 }, message: '문서 원고 자리가 아닙니다' }] };
  }
  const 위치 = 자리.value;
  const 읽음 = 머리읽기(file);
  if (!읽음.value) return { diagnostics: 읽음.diagnostics };
  const { fields, body } = 읽음.value;
  const diagnostics: Diagnostic[] = [];
  const 문서줄: Source = { file: file.path, line: body.find((l) => l.text.trim() !== '')?.line ?? 1 };
  const fail = (source: Source, code: string, message: string) => diagnostics.push({ severity: '오류', code, source, message });

  // 칸 읽기 도우미
  const 원문 = 줄나누기(file.text);
  const at = (key: string) => fields[key]?.source ?? 문서줄;
  /** YAML이 '#표식'을 주석으로, '{검열: …}'을 맵으로 읽은 칸은 그 줄의 원문에서 값을 되살린다. */
  const 줄값 = (key: string): string | undefined => {
    const line = fields[key] ? 원문[fields[key].source.line - 1]?.text : undefined;
    const m = line === undefined ? null : /^\s*([^:]+?)\s*:\s*(.*?)\s*$/u.exec(line);
    return m && m[1] === key && m[2] !== '' ? m[2] : undefined;
  };
  const text = (key: string): string | undefined => {
    const v = fields[key]?.value;
    if (typeof v === 'string') return v.trim();
    if (typeof v === 'number') return String(v);
    return v === null || (typeof v === 'object' && !Array.isArray(v)) ? 줄값(key) : undefined;
  };
  const has = (key: string) => fields[key] !== undefined && (Array.isArray(fields[key].value) || (text(key) ?? '') !== '');
  const required = (key: string): string | undefined => {
    if (!has(key)) { fail(문서줄, 'MISSING_FIELD', `머리('---')에 '${key}' 칸이 있어야 합니다`); return undefined; }
    return text(key);
  };
  // 값은 메시지에 옮기지 않는다 — 가린 원문이 진단으로 새지 않게
  const invalid = (key: string, 바른꼴: string) => fail(at(key), 'FIELD_VALUE_INVALID', `'${key}' 값이 틀립니다 — ${바른꼴}`);
  const 날짜칸 = (key: string): string | undefined => {
    if (!has(key)) return undefined;
    const v = text(key);
    if (v && /^\d{4}-\d{2}-\d{2}$/u.test(v)) return v;
    invalid(key, "'2001-02-05' 꼴");
    return undefined;
  };
  const 칸값 = (key: string): RawInline[] | undefined => {
    const v = text(key);
    if (v === undefined) return undefined;
    const r = parseInline(v, at(key));
    diagnostics.push(...r.diagnostics);
    return r.value ?? [];
  };
  const 글칸 = (s: string): RawInline[] => [{ kind: 'text', text: s }];

  // 옛 칸 · 모르는 칸
  for (const [key, 대신] of Object.entries(옛칸)) {
    if (fields[key] !== undefined) fail(at(key), 'OLD_SYMBOL', `'${key}' 칸은 없어졌습니다 — ${대신}`);
  }
  const 쓸칸 = [...공통칸, ...(위치.종류 === '기록' ? 종류칸.기록 : 위치.종류 === '게시판' ? 종류칸.게시판 : 지침문서(위치) ? 종류칸.지침 : [])];
  for (const key of Object.keys(fields)) {
    if (!쓸칸.includes(key) && !(key in 옛칸)) fail(at(key), 'FIELD_UNKNOWN', `모르는 머리 칸입니다: '${key}' — 쓸 수 있는 칸: ${쓸칸.join(' · ')}`);
  }
  let 열람구간: string | undefined;
  if (has('열람구간')) {
    const m = /^#(\S+)$/u.exec(text('열람구간') ?? '');
    if (m) 열람구간 = m[1];
    else fail(at('열람구간'), 'OLD_SYMBOL', "'열람구간'은 프레임 범위가 아니라 본문의 표식으로 적습니다 — '#표식'");
  }

  // 본문과 제목
  const parsed = parseBody(body, file.path);
  diagnostics.push(...parsed.diagnostics);
  let blocks = parsed.blocks;
  const 첫 = blocks[0]?.kind === 'title' ? blocks[0] : undefined;
  if (첫) blocks = blocks.slice(1);
  for (const b of blocks) if (b.kind === 'title') fail(b.source, 'TITLE_DUPLICATE', "'#' 제목 줄은 문서 맨 위에 한 번만 씁니다");
  const 제목줄 = 첫 ? 글자만(첫.parts).trim() : undefined;
  const 제목번호 = 제목줄 === undefined ? undefined : /^(\d[\d-]*)\s+(.+)$/u.exec(제목줄);
  const 번호틀림 = (message: string) => fail(첫?.source ?? 문서줄, 'TITLE_NUMBER_MISMATCH', message);
  let 제목 = 제목줄 ?? '';
  if (위치.종류 === '사상체') {
    if (제목줄 !== undefined && 제목줄 !== 위치.문서이름 && 제목줄 !== 위치.이름) {
      번호틀림(`사상체 문서의 '#' 줄은 문서 이름 '${위치.문서이름}'이어야 합니다(비워도 됩니다): ${제목줄}`);
    }
    제목 = 위치.문서이름;
  } else if (제목줄 === undefined) {
    fail(문서줄, 'TITLE_MISSING', "문서 맨 위에 '# 제목' 줄이 있어야 합니다");
  } else if (위치.종류 === '편람') {
    if (!제목번호 || 제목번호[1] !== 위치.번호) 번호틀림(`편람 제목 줄은 '# ${위치.번호} 제목' 꼴이어야 합니다(파일 이름의 번호와 같게): ${제목줄}`);
    if (제목번호) 제목 = 제목번호[2];
  } else if (제목번호) {
    const 맞는번호 = 위치.종류 === '게시판' ? [위치.글번호] : [`${위치.일련번호}${위치.하위 ? `-${위치.하위}` : ''}`];
    if (!맞는번호.includes(제목번호[1])) 번호틀림(`제목 줄의 번호 ${제목번호[1]}가 파일 이름의 번호 ${맞는번호[0]}와 다릅니다`);
    제목 = 제목번호[2];
  }

  // 공통 칸
  let 상태: '초안' | undefined;
  if (has('상태')) { if (text('상태') === '초안') 상태 = '초안'; else invalid('상태', "'초안'만 적습니다"); }
  let 공개: 공개상태 = '열람';
  let 보존: '전산' | '전산+필름' = 위치.종류 === '게시판' ? '전산' : '전산+필름';
  if (has('보존')) { if (text('보존') === '전산') 보존 = '전산'; else invalid('보존', "'전산'만 적습니다(필름이 있으면 비웁니다)"); }
  let 관련: string[] = [];
  if (has('관련')) {
    const v = fields['관련'].value;
    if (typeof v === 'string') 관련 = [v.trim()];
    else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) 관련 = v.map((x: string) => x.trim());
    else invalid('관련', '문서 이름 목록');
  }
  const 편철일 = 날짜칸('편철일');
  const 머리등록일 = 날짜칸('등록일');
  const 모음 = 묶음고르기(ctx.묶음, 위치.예시);
  const 묶음없음 = (message: string) => fail(문서줄, 'BUNDLE_CONFIG_MISSING', message);
  const 메뉴이름 = (번호: string, 기본: string) => 메뉴찾기(ctx.설정.메뉴, 번호)?.항목.이름 ?? 기본;
  /** 메뉴 번호까지의 길에서 가장 엄한 공개 상태 — 윗 메뉴가 잠기거나 숨으면 아래 문서도(화면 이동과 같은 규칙). */
  const 길공개 = (번호: string): 공개상태 => {
    const m = 메뉴찾기(ctx.설정.메뉴, 번호);
    return m ? [...m.조상, m.항목].reduce<공개상태>((p, x) => 더엄한(p, x.공개 ?? '열람'), '열람') : '열람';
  };
  let 목록메뉴: string | undefined;   // 편람 밖 문서가 매인 목록 메뉴(자료실 · 게시판)
  const 지침 = 지침문서(위치);

  let 번호 = '', 등록일 = 머리등록일 ?? '', 기준일 = '';
  let 기록번호: string | undefined, 구분: '사건' | '연구' | undefined, 표제글: string | undefined, 절번호: string | undefined;
  let 결재: { 칸: string; 날짜: string }[] | undefined;
  const 머리칸: 논리문서['머리칸'] = [];
  const 묶음설명: 논리문서['묶음설명'] = { 편람: '', 등록: '', 경로: [] };
  const 있으면칸 = (keys: string[]) => { for (const k of keys) { const v = 칸값(k); if (v) 머리칸.push({ 칸: k, 값: v }); } };

  switch (위치.종류) {
    case '편람': {
      번호 = 위치.번호;
      const 메뉴 = 메뉴찾기(ctx.설정.메뉴, 위치.번호);
      if (!메뉴) fail(문서줄, 'MENU_MISSING', `설정.yaml 메뉴에 ${위치.번호}가 없습니다`);
      if (fields['공개'] !== undefined) fail(at('공개'), 'FIELD_NOT_ALLOWED', '편람 페이지의 공개 상태는 설정.yaml 메뉴에서 정합니다');
      공개 = 메뉴 ? 길공개(위치.번호) : '열람';
      절번호 = 메뉴?.항목.아래?.some((m) => m.페이지 === '본문') ? '0' : 위치.번호.split('-').at(-1);
      const 편 = 모음.편람.get(위치.맨위);
      if (!편) 묶음없음(`인트라넷/_묶음.yaml에 '${위치.맨위}' 묶음이 없습니다`);
      등록일 ||= 편?.등록일 ?? '';
      기준일 = 편?.시행일 ?? 등록일;
      if (편) 묶음설명.편람 = `${편.한자명} · 제 ${편.판} 판`;
      if (편) 묶음설명.등록 = `『${편.이름}』 제${편.판}판 · ${날짜글(등록일)} 등록`;
      묶음설명.경로 = 메뉴
        ? [...메뉴.조상.map((m): 경로칸 => (m.번호.includes('-') ? { 번호: m.번호, 이름: m.이름, 링크: m.페이지 === '본문' } : { 이름: m.이름, 링크: false })),
          { 번호: 위치.번호, 이름: 메뉴.항목.이름, 링크: false }]
        : [{ 번호: 위치.번호, 이름: 제목, 링크: false }];
      break;
    }
    case '사상체': {
      const s = 모음.사상체.get(위치.등록번호);
      if (!s) 묶음없음(`사상체/${위치.등록번호}_…/_묶음.yaml이 없습니다`);
      const 식별 = s ? 식별번호(s) : 위치.등록번호;
      번호 = 식별;
      절번호 = String(위치.순번);
      등록일 ||= s?.등록일 ?? '';
      기준일 = 등록일;
      if (s) 묶음설명.편람 = `記錄綴 · 제 ${s.철} 철`;
      if (s) 묶음설명.등록 = `『사상체 기록철』 제${s.철}철 · ${날짜글(등록일)} 등록`;
      목록메뉴 = '3-1';
      묶음설명.경로 = [{ 이름: 메뉴이름('3', '자료실'), 링크: false }, { 번호: '3-1', 이름: 메뉴이름('3-1', '사상체 목록'), 링크: true },
        { 이름: 식별, 링크: false }, { 이름: 위치.문서이름, 링크: false }];
      if (위치.순번 === 1 && s) {
        표제글 = 표제(s);
        머리칸.push({ 칸: '식별 번호', 값: 글칸(식별) }, { 칸: '형태', 값: 글칸(형태이름[s.형태]) },
          { 칸: '변칙 패턴', 값: 글칸(s.변칙패턴.join(', ')) });
      }
      if (지침) {
        머리칸.push({ 칸: '대상', 값: 칸값('대상') ?? 글칸(식별) });
        있으면칸(위치.순번 === 3 ? ['인원', '인가'] : ['목표 상태', '담당', '인가']);
      }
      break;
    }
    case '기록': {
      const 구분글 = required('구분');
      if (구분글 !== undefined) { if (구분글 === '사건' || 구분글 === '연구') 구분 = 구분글; else invalid('구분', "'사건' 또는 '연구'"); }
      // 따옴표 없는 0127은 YAML이 숫자 127로 읽는다 — 네 자리로 되돌린다
      const 관련값 = fields['관련 사상체']?.value;
      const 관련글 = typeof 관련값 === 'number' ? String(관련값).padStart(4, '0') : required('관련 사상체');
      let 관련사상체: string | undefined;
      if (관련글 !== undefined) { if (관련글 === '미정의' || /^\d{4}$/u.test(관련글)) 관련사상체 = 관련글; else invalid('관련 사상체', "등록 번호 네 자리 또는 '미정의'"); }
      const 인가 = required('인가');
      const 인가값 = 인가 !== undefined && 인가 in 인가숫자 ? 인가 as keyof typeof 인가숫자 : undefined;
      if (인가 !== undefined && !인가값) invalid('인가', Object.keys(인가숫자).join(' · '));

      let s: 사상체묶음 | undefined;
      let 철설명 = '';
      let 묶음등록일: string | undefined;
      if (관련사상체 === '미정의') {
        if (!모음.미분류) 묶음없음("관련 사상체가 '미정의'인 기록은 기록/_묶음.yaml(미분류 기록철)이 있어야 합니다");
        else { 철설명 = `『미분류 기록철』 제${모음.미분류.철}철`; 묶음등록일 = 모음.미분류.등록일; }
      } else if (관련사상체) {
        s = 모음.사상체.get(관련사상체);
        if (!s) 묶음없음(`관련 사상체 ${관련사상체}의 묶음 설정(사상체/${관련사상체}_…/_묶음.yaml)이 없습니다`);
        else { 철설명 = `『사상체 기록철』 ${식별번호(s)}`; 묶음등록일 = s.등록일; }
      }
      if (관련사상체 && 인가값) {
        기록번호 = 기록번호만들기({ 사상체: 관련사상체 === '미정의' ? '0000' : 관련사상체, 인가: 인가값,
          일련번호: 위치.일련번호, ...(위치.하위 ? { 하위: 위치.하위 } : {}) });
      }
      번호 = 기록번호 ?? 위치.일련번호;
      등록일 ||= 묶음등록일 ?? '';
      기준일 = 등록일;
      묶음설명.편람 = 구분 === '연구' ? '硏究記錄' : '事件記錄';
      if (철설명) 묶음설명.등록 = `${철설명} · ${날짜글(등록일)} 등록`;
      const 목록번호 = 구분 === '연구' ? '3-3' : '3-2';
      목록메뉴 = 목록번호;
      묶음설명.경로 = [{ 이름: 메뉴이름('3', '자료실'), 링크: false },
        { 번호: 목록번호, 이름: 메뉴이름(목록번호, 구분 === '연구' ? '연구 기록' : '사건 기록'), 링크: true },
        { 번호, 이름: 제목, 링크: false }];

      const 관련칸 = 글칸(관련사상체 === '미정의' ? '미정의' : s ? 식별번호(s) : 관련사상체 ?? '');
      머리칸.push({ 칸: '번호', 값: 글칸(번호) });
      if (구분 === '연구') { 있으면칸(['기간']); 머리칸.push({ 칸: '관련 사상체', 값: 관련칸 }); 있으면칸(['담당']); }
      else { 있으면칸(['일시', '장소']); 머리칸.push({ 칸: '관련 사상체', 값: 관련칸 }); 있으면칸(['변칙 재해']); }

      if (has('결재')) {
        const 칸들 = (text('결재') ?? '').split('|').map((x) => /^(.+?)\s+(\S+)$/u.exec(x.trim()));
        if (칸들.every((m) => m)) 결재 = 칸들.map((m) => ({ 칸: m![1], 날짜: m![2] }));
        else invalid('결재', "'담당 99.3.3 | 과장 99.3.4' 꼴");
      }
      break;
    }
    case '게시판': {
      번호 = 위치.글번호;
      목록메뉴 = 위치.게시판;
      const 부서 = required('게시 부서');
      if (!has('게시일')) required('게시일');
      const 게시일 = 날짜칸('게시일');
      등록일 ||= 게시일 ?? '';
      기준일 = 등록일;
      if (부서 && 게시일) 묶음설명.등록 = `${부서} · ${날짜글(게시일)} 게시`;
      묶음설명.경로 = [{ 이름: 메뉴이름('4', '게시판'), 링크: false }, { 번호: 위치.게시판, 이름: 메뉴이름(위치.게시판, 위치.게시판), 링크: true },
        { 번호: 위치.글번호, 이름: 제목, 링크: false }];
      break;
    }
  }

  if (위치.종류 !== '편람' && has('공개')) {
    const v = text('공개');
    if (v && 공개값.includes(v)) 공개 = v as 공개상태; else invalid('공개', 공개값.join(' · '));
  }
  if (목록메뉴) 공개 = 더엄한(공개, 길공개(목록메뉴));
  if (지침) {
    for (const b of blocks) {
      if (b.kind !== 'list' && b.kind !== 'pageBreak' && b.kind !== 'transcribedEnd') {
        fail(b.source, 'GUIDELINE_CONTENT', "지침 문서의 본문은 조항 목록만 씁니다 — 대상 · 인원 같은 머리칸은 머리('---')에 적습니다");
      }
    }
  }

  return {
    value: {
      위치, source: { file: file.path, line: 1 }, 칸줄: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.source.line])),
      이름: 위치.이름, 번호, 제목,
      ...(상태 ? { 상태 } : {}), 공개, 등록일, 보존, 관련,
      ...(편철일 ? { 편철일 } : {}), ...(열람구간 ? { 열람구간 } : {}),
      ...(기록번호 ? { 기록번호 } : {}), ...(구분 ? { 구분 } : {}),
      ...(표제글 ? { 표제: 표제글 } : {}), 머리칸, ...(결재 ? { 결재 } : {}),
      묶음설명, ...(절번호 !== undefined ? { 절번호 } : {}), 기준일, blocks,
    },
    diagnostics,
  };
}
