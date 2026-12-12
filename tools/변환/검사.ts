// 묶음 전체 검사(12/12, 명세 5절) — 문서 · 연출을 모두 읽은 뒤 문서 사이 참조와 원고 기호를 본다.
import { posix } from 'node:path';
import type { Diagnostic, Source, 메뉴항목, 연출규칙 } from '../../src/공통/문서데이터.ts';
import type { BodyBlock, BodyListItem, RawInline } from './구문.ts';
import { 기록번호찾기 } from './기록번호.ts';
import { 글자만 } from './문서.ts';
import type { 논리문서 } from './문서.ts';
import { 전산평문 } from './전산본.ts';

const 오류 = (source: Source, code: string, message: string): Diagnostic => ({ severity: '오류', code, source, message });
const 경고 = (source: Source, code: string, message: string): Diagnostic => ({ severity: '경고', code, source, message });

type 글줄 = { parts: RawInline[]; source: Source };

function* 항목줄(items: BodyListItem[]): Generator<글줄> {
  for (const it of items) { yield { parts: it.parts, source: it.source }; yield* 항목줄(it.children); }
}

/** 블록 속 인라인 글을 낸다. 필름도가 거짓이면 '::: 필름만' 안 · 메모 · 결재란은 건너뛴다(전산본에 없는 것). */
function* 글줄들(blocks: BodyBlock[], 필름도: boolean): Generator<글줄> {
  for (const b of blocks) {
    const at = (parts: RawInline[]): 글줄 => ({ parts, source: b.source });
    switch (b.kind) {
      case 'title': case 'heading': case 'paragraph': case 'note': case 'attachment': case 'footnoteDef':
        yield at(b.parts); break;
      case 'memo': case 'negativeMemo': if (필름도) yield at(b.parts); break;
      case 'list': yield* 항목줄(b.items); break;
      case 'table': for (const row of b.rows) for (const cell of row) yield at(cell); if (b.caption) yield at(b.caption); break;
      case 'quote': for (const p of b.paragraphs) yield at(p); if (b.from) yield at(b.from); break;
      case 'box': for (const l of b.lines) yield at(l); break;
      case 'history': for (const r of b.rows) { if (r.year) yield at(r.year); yield at(r.parts); } break;
      case 'guideline':
        if (b.title) yield at(b.title);
        for (const row of b.table ?? []) for (const cell of row) yield at(cell);
        yield* 항목줄(b.clauses); break;
      case 'image': yield at(b.caption); break;
      case 'approval': if (필름도) for (const c of b.columns) yield at(c.stamp); break;
      case 'only': if (필름도 || b.channel === '전산') yield* 글줄들(b.blocks, 필름도); break;
      default: break;
    }
  }
}

/** 블록을 차례로 낸다('::: 전산만'은 늘 열고, '::: 필름만'은 필름도일 때만). */
function* 블록들(blocks: BodyBlock[], 필름도: boolean): Generator<BodyBlock> {
  for (const b of blocks) {
    yield b;
    if (b.kind === 'only' && (필름도 || b.channel === '전산')) yield* 블록들(b.blocks, 필름도);
  }
}

/** 인라인 조각을 펼친다(굵게 안, 전산/필름 바뀜의 전산 쪽 — 필름도면 필름 쪽도). */
function* 조각들(parts: RawInline[], 필름도: boolean): Generator<RawInline> {
  for (const p of parts) {
    yield p;
    if (p.kind === 'bold') yield* 조각들(p.parts, 필름도);
    if (p.kind === 'variant') { yield* 조각들(p.digital, 필름도); if (필름도) yield* 조각들(p.film, 필름도); }
  }
}

/** 원고의 도판 경로를 입력 루트 기준 '도판/…' 경로로 정리한다. 도판 폴더 밖이면 null. */
function assetPath(src: string): string | null {
  if (src.includes('\\') || /^[a-z]+:/iu.test(src) || src.startsWith('/')) return null;
  const path = posix.normalize(src);
  return path.startsWith('도판/') && !path.split('/').includes('..') ? path : null;
}

const 가나다 = Array.from('가나다라마바사아자차카타파하');
/** 목록 표지의 순번: '3.' · '(3)' → 3, '다.' · '(다)' → 3. */
const 표지값 = (marker: string) => {
  const core = marker.replace(/[.()]/gu, '');
  return /^\d+$/u.test(core) ? Number(core) : 가나다.indexOf(core) + 1;
};

/** 필름 면에만 있는 기호 — '보존: 전산' 문서에서는 쓸 곳이 없다. */
const 필름기호이름: Partial<Record<BodyBlock['kind'], string>> = {
  memo: '!메모', negativeMemo: '!음화', approval: '::: 결재란', pageBreak: '@새쪽 · @프레임', transcribedEnd: '@전산 입력 끝',
};

export type 검사재료 = {
  문서들: 논리문서[]; 연출들: 연출규칙[]; 메뉴: 메뉴항목[];
  도판있음: (path: string) => boolean; mode: 'publish' | 'preview';
};

export function 묶음검사({ 문서들, 연출들, 메뉴, 도판있음, mode }: 검사재료): Diagnostic[] {
  const out: Diagnostic[] = [];
  const 문서표 = new Map<string, 논리문서>();
  const 표식표 = new Map<string, Set<string>>();
  const 칸자리 = (doc: 논리문서, key: string): Source => ({ file: doc.source.file, line: doc.칸줄[key] ?? 1 });

  for (const doc of 문서들) {
    if (문서표.has(doc.이름)) out.push(오류(doc.source, 'DUPLICATE_ID', `같은 문서 이름이 둘입니다: ${doc.이름}`));
    else 문서표.set(doc.이름, doc);
  }

  for (const doc of 문서들) {
    const 표식 = new Set<string>();
    if (!표식표.has(doc.이름)) 표식표.set(doc.이름, 표식);

    for (const 이름 of doc.관련) {
      if (!문서표.has(이름)) out.push(오류(칸자리(doc, '관련'), 'MISSING_RELATED', `관련 문서 ${이름}의 원고가 없습니다`));
    }

    // 기록 번호: 본문(필름 쪽 포함)과 머리칸 값. 자기 번호 칸은 도구가 만든 것이라 건너뛴다.
    const 번호글 = [...글줄들(doc.blocks, true),
      ...doc.머리칸.filter((c) => c.칸 !== '번호').map((c) => ({ parts: c.값, source: 칸자리(doc, c.칸) }))];
    for (const { parts, source } of 번호글) {
      for (const n of 기록번호찾기(글자만(parts))) {
        if (!n.맞음) { out.push(오류(source, 'RECORD_CHECK_DIGIT', `기록 번호 ${n.번호}의 검증 숫자가 틀립니다`)); continue; }
        const 대상 = 문서표.get(`기록 ${n.일련번호}${n.하위 ? `-${n.하위}` : ''}`);
        if (대상?.기록번호 && 대상.기록번호 !== n.번호) {
          out.push(경고(source, 'RECORD_PREFIX_DIFFERS', `기록 번호 ${n.번호}가 그 기록의 지금 번호 ${대상.기록번호}와 다릅니다`));
        }
      }
    }

    // 표식
    for (const { parts, source } of 글줄들(doc.blocks, true)) {
      for (const p of 조각들(parts, true)) {
        if (p.kind !== 'mark') continue;
        if (표식.has(p.name)) out.push(오류(source, 'MARK_DUPLICATE', `한 문서에 같은 표식이 둘입니다: #${p.name}`));
        표식.add(p.name);
      }
    }
    if (doc.열람구간 !== undefined && !표식.has(doc.열람구간)) {
      out.push(오류(칸자리(doc, '열람구간'), 'MARK_NOT_FOUND', `'열람구간'의 표식 #${doc.열람구간}이 본문에 없습니다`));
    }

    // 각주(전산본 기준 — '::: 필름만' 안은 전산본에 없다)
    const 정의 = new Map<string, Source>();
    for (const b of 블록들(doc.blocks, false)) {
      if (b.kind !== 'footnoteDef') continue;
      if (정의.has(b.label)) out.push(오류(b.source, 'FOOTNOTE_DUPLICATE', `같은 각주 [^${b.label}]의 풀이가 둘입니다`));
      else 정의.set(b.label, b.source);
    }
    const 쓴각주 = new Set<string>();
    for (const { parts, source } of 글줄들(doc.blocks, false)) {
      for (const p of 조각들(parts, false)) {
        if (p.kind !== 'footnote') continue;
        쓴각주.add(p.label);
        if (!정의.has(p.label)) out.push(오류(source, 'FOOTNOTE_UNDEFINED', `각주 [^${p.label}]의 풀이('[^${p.label}]: …')가 없습니다`));
      }
    }
    for (const [label, source] of 정의) {
      if (!쓴각주.has(label)) out.push(경고(source, 'FOOTNOTE_UNUSED', `각주 [^${label}]의 풀이를 본문에서 쓰지 않습니다`));
    }

    // 블록별 검사
    let 하위소제목 = false, 발췌 = false;
    const 번호검사 = (items: BodyListItem[]) => {
      let 앞 = 0;
      for (const it of items) {
        const v = 표지값(it.marker);
        if (v !== 앞 + 1) out.push(경고(it.source, 'LIST_NUMBER_GAP', `목록 번호 '${it.marker}'가 차례가 아닙니다(앞 번호 다음이어야 합니다)`));
        앞 = v;
        번호검사(it.children);
      }
    };
    for (const b of 블록들(doc.blocks, true)) {
      if (b.kind === 'list') 번호검사(b.items);
      if (b.kind === 'guideline') {
        번호검사(b.clauses);
        if ((b.table?.length ?? 0) > 2) {
          out.push(경고(b.source, 'GUIDELINE_TABLE_EXTRA', "'::: 지침' 표는 이름 줄과 값 줄 두 줄만 머리칸이 됩니다 — 셋째 줄부터는 보이지 않습니다"));
        }
      }
      if (b.kind === 'heading' && b.level === 3 && !하위소제목) {
        하위소제목 = true;
        out.push(경고(b.source, 'TEMPORARY_FORM', "하위 소제목('###')의 화면 모양은 아직 임시입니다"));
      }
      if (b.kind === 'quote' && !발췌) {
        발췌 = true;
        out.push(경고(b.source, 'TEMPORARY_FORM', "발췌('>')의 화면 모양은 아직 임시입니다"));
      }
      if (b.kind === 'image') {
        const path = assetPath(b.src);
        if (path === null) out.push(오류(b.source, 'MISSING_ASSET', `도판은 '도판/' 폴더 안의 파일이어야 합니다: ${b.src}`));
        else if (!도판있음(path)) out.push(오류(b.source, 'MISSING_ASSET', `도판 파일이 없습니다: ${b.src}`));
      }
    }

    if (doc.보존 === '전산') {
      const 필름기호 = (blocks: BodyBlock[]) => {
        for (const b of blocks) {
          if (b.kind === 'only') {
            if (b.channel === '필름') out.push(오류(b.source, 'DIGITAL_WITH_FILM', "'보존: 전산' 문서에는 필름 기호(::: 필름만)를 쓸 수 없습니다"));
            else 필름기호(b.blocks);
          } else if (필름기호이름[b.kind]) {
            out.push(오류(b.source, 'DIGITAL_WITH_FILM', `'보존: 전산' 문서에는 필름 기호(${필름기호이름[b.kind]})를 쓸 수 없습니다`));
          }
        }
      };
      필름기호(doc.blocks);
    }
  }

  for (const event of 연출들) {
    for (const item of [...event.triggers, ...event.actions]) {
      if (item.documentId === undefined) continue;
      const doc = 문서표.get(item.documentId);
      if (!doc) { out.push(오류(item.source, 'MISSING_EVENT_DOCUMENT', `연출 대상 문서가 없습니다: ${item.documentId}`)); continue; }
      if (doc.공개 === '비공개') {
        out.push(오류(item.source, 'EXCLUDED_REFERENCE', `연출이 비공개 문서(사이트에 넣지 않음)를 가리킵니다: ${doc.이름}`));
        continue;
      }
      if ('mark' in item && item.mark !== undefined && !표식표.get(doc.이름)?.has(item.mark)) {
        out.push(오류(item.source, 'MARK_NOT_FOUND', `문서 ${doc.이름}에 표식 #${item.mark}이 없습니다`));
      }
      const replacement = 'replacement' in item ? item.replacement : undefined;
      if (!replacement) continue;
      if (replacement.from === '') out.push(오류(item.source, 'EMPTY_REPLACEMENT_FROM', '바꿀 문장(앞)이 비어 있습니다'));
      else if (doc.공개 === '권한 없음') {
        out.push(오류(item.source, 'REPLACEMENT_LOCKED', `문서 ${doc.이름}은 권한 없음이라 전산본 본문이 사이트에 없어 바꿀 수 없습니다`));
      } else if (!전산평문(doc).includes(replacement.from)) {
        out.push(오류(item.source, 'REPLACEMENT_NOT_FOUND', `문서 ${doc.이름}의 전산본에 바꿀 문장이 없습니다: "${replacement.from}"`));
      }
    }
  }

  // 메뉴에 본문 페이지가 있는데 원고가 없음 — 쓰는 중에 알리는 것이라 미리보기에서만
  if (mode === 'preview') {
    const 편람 = new Set(문서들.filter((d) => d.위치.종류 === '편람').map((d) => d.번호));
    const 훑기 = (items: 메뉴항목[]) => {
      for (const m of items) {
        if (m.페이지 === '본문' && !편람.has(m.번호)) {
          out.push(경고({ file: '설정.yaml', line: 1 }, 'PAGE_MISSING', `메뉴 ${m.번호} ${m.이름}의 본문 원고가 아직 없습니다`));
        }
        훑기(m.아래 ?? []);
      }
    };
    훑기(메뉴);
  }
  return out;
}
