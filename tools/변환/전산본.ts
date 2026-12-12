// 논리문서 → 전산본(12/12, 명세 3 · 4절). 전산본은 사이트에 그대로 들어가므로 숨은 원문이 남지 않게 만든다.
import type {
  ProtectedRef, ProtectedStore, ProtectedValue, 글조각, 목록항목, 전산본문서, 전산본블록,
} from '../../src/공통/문서데이터.ts';
import { 목록표지 } from '../../src/공통/목록표지.ts';
import type { BodyBlock, BodyListItem, RawInline } from './구문.ts';
import { 기록번호찾기 } from './기록번호.ts';
import { 글자만, 지침문서 } from './문서.ts';
import type { 논리문서 } from './문서.ts';

type Protect = (value: ProtectedValue) => ProtectedRef;

/**
 * 내용과 무관한 일련번호로 보호 자리를 만든다(옛 나누기.ts의 createProtector를 옮김). 공개 데이터에 자리가
 * 남는 것(now)이 호출 순서대로 먼저 번호를 받고, 보호값 안에만 있는 것(later)은 finish()에서 그 뒤 번호를 받는다.
 * 그래서 숨은 내용의 개수가 공개 번호를 밀지 않고, 공개 번호는 p000001부터 빈틈없이 이어진다.
 */
export function 보호만들기() {
  const store: ProtectedStore = {};
  let next = 1;
  const deferred: [ProtectedRef, ProtectedValue][] = [];
  const assign = (ref: ProtectedRef, value: ProtectedValue) => {
    ref.보호 = `p${String(next++).padStart(6, '0')}`;
    store[ref.보호] = value;
  };
  const now: Protect = (value) => { const ref = { 보호: '' }; assign(ref, value); return ref; };
  const later: Protect = (value) => { const ref = { 보호: '' }; deferred.push([ref, value]); return ref; };
  const finish = () => { for (const [ref, value] of deferred) assign(ref, value); };
  return { now, later, finish, store };
}

const 가나다 = Array.from('가나다라마바사아자차카타파하');
const 표기 = (글: string): 전산본블록 => ({ 종류: '표기', 글 });
const 입력끝 = '※ 본 기록은 일부만 전산 입력됨. 이후는 원본 필름 참조.';

/** 이어진 문자열 조각을 합친다. */
function 붙이기(out: 글조각[], part: 글조각) {
  const last = out.at(-1);
  if (typeof part === 'string' && typeof last === 'string') out[out.length - 1] = last + part;
  else if (part !== '') out.push(part);
}

/**
 * 1편 전산본. `protect`는 2편(필름 면의 비침 원문 등)에서 쓴다 — 전산본에는 숨은 원문이 들어가지 않는다.
 * `문서있음(이름)`: 편람 참조를 링크로 만들지(번호가 있는 문서일 때만).
 */
export function 전산본만들기(doc: 논리문서, protect: Protect, 문서있음: (이름: string) => boolean): 전산본문서 {
  void protect;
  const 머리 = {
    이름: doc.이름, 번호: doc.번호, 종류: doc.위치.종류, 경로: doc.묶음설명.경로,
    편람: doc.묶음설명.편람, 제목: doc.제목, 등록: doc.묶음설명.등록, 공개: doc.공개,
  };
  if (doc.공개 === '권한 없음') return { ...머리, 본문: [] };   // 본문이 사이트에 들어가지 않게

  // 각주: 정의는 문서 어디에 있어도 모은다(전산 입력 끝 뒤 포함). 번호는 첫 참조 순.
  const 정의 = new Map<string, RawInline[]>();
  const 정의모으기 = (blocks: BodyBlock[]) => {
    for (const b of blocks) {
      if (b.kind === 'footnoteDef' && !정의.has(b.label)) 정의.set(b.label, b.parts);
      if (b.kind === 'only' && b.channel === '전산') 정의모으기(b.blocks);
    }
  };
  정의모으기(doc.blocks);
  const 각주번호 = new Map<string, number>();

  /** 글 속 편람 참조 · 기록 번호를 링크로. 자기 자신을 가리키면 글로 둔다(기록 머리칸의 자기 번호 등). */
  const 글링크 = (text: string, out: 글조각[]) => {
    const 찾음: { index: number; length: number; 조각: 글조각 }[] = [];
    for (const m of text.matchAll(/편람 (\d+(?:-\d+)*)/gu)) {
      if (문서있음(m[1]) && m[1] !== doc.이름) 찾음.push({ index: m.index ?? 0, length: m[0].length, 조각: { 링크: m[1], 글: m[0] } });
    }
    for (const r of 기록번호찾기(text)) {
      const 이름 = `기록 ${r.일련번호}${r.하위 ? `-${r.하위}` : ''}`;
      if (r.맞음 && 이름 !== doc.이름) 찾음.push({ index: r.index, length: r.번호.length, 조각: { 링크: 이름, 글: r.번호 } });
    }
    찾음.sort((a, b) => a.index - b.index);
    let at = 0;
    for (const f of 찾음) {
      if (f.index < at) continue;
      붙이기(out, text.slice(at, f.index));
      out.push(f.조각);
      at = f.index + f.length;
    }
    붙이기(out, text.slice(at));
  };
  const 글 = (parts: RawInline[]): 글조각[] => {
    const out: 글조각[] = [];
    for (const p of parts) {
      switch (p.kind) {
        case 'text': 글링크(p.text, out); break;
        case 'bold': out.push({ 굵게: 글(p.parts) }); break;
        case 'redaction': case 'blocked': case 'translucent': out.push({ 검열: p.count }); break;   // 비침 원문은 2편 필름에서
        case 'variant': for (const x of 글(p.digital)) 붙이기(out, x); break;
        case 'mark': break;
        case 'footnote': {
          if (!각주번호.has(p.label)) 각주번호.set(p.label, 각주번호.size + 1);
          out.push({ 각주: 각주번호.get(p.label)! });
          break;
        }
      }
    }
    return out;
  };

  const 번호붙이기 = (n: number) => (doc.절번호 !== undefined ? `${doc.절번호}-${n}` : String(n));
  const 목록 = (items: BodyListItem[]): 목록항목[] => items.map((item, i) => ({
    표지: 목록표지(item.depth, i + 1), 글: 글(item.parts), ...(item.children.length > 0 ? { 아래: 목록(item.children) } : {}),
  }));
  const 조항 = (items: BodyListItem[]): { 번호: string; 글: 글조각[] }[] =>
    items.flatMap((item) => [{ 번호: item.marker.replace(/\.$/u, ''), 글: 글(item.parts) }, ...조항(item.children)]);
  const [해, 달] = doc.기준일.split('-');
  const 현재 = 해 && 달 ? `${해}. ${Number(달)}.` : '';

  let 소제목수 = 0, 표수 = 0;
  const 도판수 = { 사진: 0, 그림: 0 };
  let 소제목뒤 = false;

  const 블록 = (b: BodyBlock): 전산본블록[] => {
    switch (b.kind) {
      case 'title': case 'footnoteDef': case 'memo': case 'negativeMemo': case 'pageBreak': case 'transcribedEnd':
        return [];
      case 'heading':
        if (b.level === 3) return [{ 종류: '하위소제목', 글: 글(b.parts) }];
        소제목뒤 = true;
        소제목수++;
        return [{ 종류: '소제목', 번호: `${가나다[소제목수 - 1] ?? 소제목수}.`, 글: 글(b.parts) }];
      case 'paragraph': return [{ 종류: 소제목뒤 ? '문단' : '도입', 글: 글(b.parts) }];
      case 'list': return [{ 종류: '목록', 항목: 목록(b.items) }];
      case 'table': {
        const [머리줄 = [], ...줄] = b.rows;
        const 번호 = b.caption ? `〈표 ${번호붙이기(++표수)}〉 ${글자만(b.caption)}` : undefined;
        return [{ 종류: '표', 머리: 머리줄.map(글), 줄: 줄.map((row) => row.map(글)),
          ...(번호 ? { 번호 } : {}), ...(b.center ? { 가운데: b.center } : {}) }];
      }
      case 'note': return [{ 종류: '주석', 글: 글(b.parts) }];
      case 'quote': return [{ 종류: '발췌', 문단: b.paragraphs.map(글), ...(b.from ? { 출처: 글(b.from) } : {}) }];
      case 'box': return [{ 종류: b.box, 줄: b.lines.map(글) }];
      case 'history':
        return [{ 종류: '연혁', 줄: b.rows.map((r) => ({ ...(r.year ? { 해: 글(r.year) } : {}), 글: 글(r.parts) })), 현재 }];
      case 'guideline': {
        const [칸이름 = [], 값 = []] = b.table ?? [];   // 표는 첫 줄 = 칸 이름, 둘째 줄 = 값
        return [{ 종류: '지침', ...(b.title ? { 표제: 글(b.title) } : {}),
          머리칸: 칸이름.map((칸, i) => ({ 칸: 글자만(칸), 값: 글(값[i] ?? []) })), 조항: 조항(b.clauses) }];
      }
      case 'censorBlock': return [{ 종류: '검열', 줄: b.counts }];
      case 'image': return [{ 종류: '도판', 번호: `〈${b.figure} ${번호붙이기(++도판수[b.figure])}〉`, 설명: 글(b.caption) }];
      case 'approval': return [표기('[필적·날인 생략]')];
      case 'attachment': return [표기(doc.보존 === '전산' ? '[별첨 — 본 전산본 미수록]' : '[별첨 — 원본 필름 참조]')];
      case 'only':
        if (b.channel === '전산') return 블록들(b.blocks);
        return b.blocks.length > 0 ? [표기('[여백 기재 사항 전산 제외]')] : [];
      case 'end': return [{ 종류: '문단', 글: ['끝.'] }];
    }
  };
  const 블록들 = (blocks: BodyBlock[]): 전산본블록[] => blocks.flatMap(블록);

  const 끝 = doc.blocks.findIndex((b) => b.kind === 'transcribedEnd');
  const 보일블록 = 끝 < 0 ? doc.blocks : doc.blocks.slice(0, 끝);
  const 머리칸 = doc.머리칸.map((c) => ({ 칸: c.칸, 값: 글(c.값) }));
  const 본문: 전산본블록[] = [];

  if (지침문서(doc.위치)) {
    const 항목 = 보일블록.flatMap((b) => (b.kind === 'list' ? 조항(b.items) : []));
    본문.push({ 종류: '지침', 표제: [doc.제목], 머리칸, 조항: 항목 });
  } else {
    if (doc.표제) 본문.push({ 종류: '표제', 글: doc.표제 });
    if (머리칸.length > 0) 본문.push({ 종류: '머리칸', 칸: 머리칸 });
    if (doc.결재) 본문.push(표기('[필적·날인 생략]'));
    본문.push(...블록들(보일블록));
  }
  if (끝 >= 0) 본문.push(표기(입력끝));

  const 각주 = [...각주번호].map(([label, 번호]) => ({ 번호, 글: 글(정의.get(label) ?? []) }));
  if (각주.length > 0) 본문.push({ 종류: '각주', 항목: 각주.sort((a, b) => a.번호 - b.번호) });
  return { ...머리, 본문 };
}

/** 글조각의 글자만(검열은 █). */
const 조각글 = (parts: 글조각[]): string => parts.map((p): string => {
  if (typeof p === 'string') return p;
  if ('굵게' in p) return 조각글(p.굵게);
  if ('검열' in p) return '█'.repeat(p.검열);
  if ('링크' in p) return p.글;
  return '';
}).join('');

function 블록글(b: 전산본블록): string {
  switch (b.종류) {
    case '도입': case '문단': case '소제목': case '하위소제목': case '주석': return 조각글(b.글);
    case '목록': {
      const 항목글 = (items: 목록항목[]): string[] => items.flatMap((h) => [조각글(h.글), ...항목글(h.아래 ?? [])]);
      return 항목글(b.항목).join('\n');
    }
    case '표': return [b.머리, ...b.줄].map((row) => row.map(조각글).join(' ')).join('\n');
    case '발췌': return [...b.문단.map(조각글), ...(b.출처 ? [조각글(b.출처)] : [])].join('\n');
    case '보기': case '조문': return b.줄.map(조각글).join('\n');
    case '연혁': return b.줄.map((r) => `${r.해 ? 조각글(r.해) : ''} ${조각글(r.글)}`.trim()).join('\n');
    case '지침': return [...b.머리칸.map((c) => 조각글(c.값)), ...b.조항.map((c) => 조각글(c.글))].join('\n');
    case '각주': return b.항목.map((h) => 조각글(h.글)).join('\n');
    case '머리칸': return b.칸.map((c) => 조각글(c.값)).join('\n');
    case '도판': return 조각글(b.설명);
    case '표기': case '표제': return b.글;
    case '검열': case '원본쪽': return '';
  }
}

/** 전산본이 실제로 보여 줄 글만 평문으로. 연출의 '바꿀 문장' 검사에 쓴다(옛 검사.ts digitalText를 대신). */
export function 전산평문(doc: 논리문서): string {
  return 전산본만들기(doc, () => ({ 보호: '' }), () => false).본문.map(블록글).filter((t) => t !== '').join('\n');
}
