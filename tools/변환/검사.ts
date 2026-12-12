import { posix } from 'node:path';
import type { Diagnostic, Range, Source } from '../../src/공통/문서데이터.ts';
import type { ParsedProject, ParsedRecord, RawBlock, RawInline } from './구문.ts';
import { contains, frameCount } from './릴.ts';

const BLOCK = '█';

const inlineText = (parts: RawInline[]): string => parts.map((p): string => {
  switch (p.kind) {
    case 'text': return p.text;
    case 'bold': return inlineText(p.parts);
    case 'variant': return inlineText(p.digital);
    case 'mark': case 'footnote': return ''; // 12/12 새 기호 — 옛 파이프라인은 없앤다(작업 12에서 이 파일을 다시 씀)
    default: return BLOCK.repeat(p.count); // 검열·막힌 테이프·비침: 숨은 글자는 찾지 않는다
  }
}).join('');

function blockText(block: RawBlock): string {
  switch (block.kind) {
    case 'subheading': case 'paragraph': case 'note': case 'chapter':
      return inlineText(block.parts);
    case 'item': return `${block.label} ${inlineText(block.parts)}`;
    case 'table': return block.rows.map((row) => row.map(inlineText).join(' ')).join('\n');
    case 'only': return block.channel === '전산' ? blocksText(block.blocks) : '';
    default: return ''; // 제목(머리글이 보여 줌)·메모(음화 포함)·삭제·도판·결재란·끝
  }
}
const blocksText = (blocks: RawBlock[]): string =>
  blocks.map(blockText).filter((t) => t !== '').join('\n');

/** 전산본이 실제로 보여 줄 글만 평문으로 만든다. 연출의 '바꿀 문장' 검색에 쓴다. */
export function digitalText(record: ParsedRecord): string {
  const { preservation, transcribed } = record.meta;
  if (preservation === '필름 전용') return '';
  if (preservation === '전산') return blocksText(record.unframed);
  return blocksText(record.frames
    .filter((f) => transcribed !== undefined && contains(transcribed, f.number))
    .flatMap((f) => f.blocks));
}

/** 전체 묶음을 읽은 뒤 하는 문서 간 참조 검사: 관련 문서, 연출의 문서·프레임·바꿀 문장. */
export function validateLinks(project: ParsedProject): Diagnostic[] {
  const out: Diagnostic[] = [];
  const recordOf = (id: string) => project.records.find((r) => r.meta.id === id);

  for (const record of project.records) {
    for (const id of record.meta.related) {
      if (!recordOf(id)) {
        out.push(error(record.fields['관련']?.source ?? record.source, 'MISSING_RELATED',
          `관련 문서 ${id}의 원고가 없습니다`));
      }
    }
  }

  const frameExists = (n: number) =>
    project.records.some((r) => r.meta.frames && contains(r.meta.frames, n))
    || project.reels.some((reel) => reel.unindexed.some((f) => f.number === n));
  for (const event of project.events) {
    for (const trigger of event.triggers) {
      if (trigger.documentId !== undefined && !recordOf(trigger.documentId)) {
        out.push(error(trigger.source, 'MISSING_EVENT_DOCUMENT',
          `연출 대상 문서가 없습니다: ${trigger.documentId}`));
      }
      if (trigger.frame !== undefined && !frameExists(trigger.frame)) {
        out.push(error(trigger.source, 'MISSING_EVENT_FRAME',
          `없는 연출 대상 프레임입니다: ${trigger.frame}`));
      }
    }
    for (const action of event.actions) {
      const record = action.documentId === undefined ? undefined : recordOf(action.documentId);
      if (action.documentId !== undefined && !record) {
        out.push(error(action.source, 'MISSING_EVENT_DOCUMENT',
          `연출 대상 문서가 없습니다: ${action.documentId}`));
      }
      const { replacement } = action;
      if (!replacement || !record) continue;
      if (replacement.from === '') {
        out.push(error(action.source, 'EMPTY_REPLACEMENT_FROM', '바꿀 문장(앞)이 비어 있습니다'));
      } else if (!digitalText(record).includes(replacement.from)) {
        out.push(error(action.source, 'REPLACEMENT_NOT_FOUND',
          `문서 ${record.meta.id}의 전산본에 바꿀 문장이 없습니다: "${replacement.from}"`));
      }
    }
  }
  return out;
}

const error = (source: Source, code: string, message: string): Diagnostic =>
  ({ severity: '오류', code, source, message });
const intersects = (a: Range, b: Range) => a[0] <= b[1] && b[0] <= a[1];
const inverted = ([start, end]: Range) => start > end;
const show = ([start, end]: Range) => `${start}-${end}`;

/** 원고의 도판 경로를 입력 루트 기준 '도판/…' 경로로 정리한다. 도판 폴더 밖이면 null. */
function assetPath(src: string): string | null {
  if (src.includes('\\') || /^[a-z]+:/iu.test(src) || src.startsWith('/')) return null;
  const path = posix.normalize(src);
  return path.startsWith('도판/') && !path.split('/').includes('..') ? path : null;
}

/** ':::' 필름만·전산만을 풀어 안쪽 블록까지 차례로 낸다. */
function* leaves(blocks: RawBlock[]): Generator<Exclude<RawBlock, { kind: 'only' }>> {
  for (const block of blocks) {
    if (block.kind === 'only') yield* leaves(block.blocks);
    else yield block;
  }
}
const COVER_BLOCKS: readonly string[] = ['title', 'approval', 'memo', 'negativeMemo'];

function* images(blocks: RawBlock[]): Generator<Extract<RawBlock, { kind: 'image' }>> {
  for (const block of blocks) {
    if (block.kind === 'image') yield block;
    else if (block.kind === 'only') yield* images(block.blocks);
  }
}

export function validateRecords(project: ParsedProject, assetExists: (path: string) => boolean): Diagnostic[] {
  const { config } = project;
  const out: Diagnostic[] = [];
  const checkAssets = (blocks: RawBlock[]) => {
    for (const block of images(blocks)) {
      const path = assetPath(block.src);
      if (path === null) {
        out.push(error(block.source, 'MISSING_ASSET', `도판은 '도판/' 폴더 안의 파일이어야 합니다: ${block.src}`));
      } else if (!assetExists(path)) {
        out.push(error(block.source, 'MISSING_ASSET', `도판 파일이 없습니다: ${block.src}`));
      }
    }
  };
  const seenIds = new Set<string>();
  const earlier: ParsedRecord[] = [];

  for (const record of project.records) {
    const { fields, meta } = record;
    const present = (key: string) => fields[key] !== undefined && fields[key].value != null && fields[key].value !== '';
    const value = (key: string) => (present(key) ? String(fields[key].value) : '');
    const at = (key: string): Source => fields[key]?.source ?? record.source;
    const missing = (key: string) =>
      out.push(error(record.source, 'MISSING_FIELD', `문서 정보에 '${key}' 칸이 없습니다`));
    const unknown = (key: string, allowed: readonly string[]) => {
      if (present(key) && !allowed.includes(value(key))) {
        out.push(error(at(key), 'UNKNOWN_VALUE',
          `설정에 없는 '${key}' 값입니다: ${value(key)}(쓸 수 있는 값: ${allowed.join(', ')})`));
      }
    };

    if (present('문서번호')) {
      if (seenIds.has(value('문서번호'))) {
        out.push(error(at('문서번호'), 'DUPLICATE_ID', `문서번호가 겹칩니다: ${value('문서번호')}`));
      }
      seenIds.add(value('문서번호'));
    }
    for (const key of ['문서번호', '제목', '분류', '등록일', '패턴']) if (!present(key)) missing(key);
    unknown('분류', [...config.categories, ...config.menus]);
    unknown('패턴', config.patterns);
    unknown('보존', config.preservations);
    unknown('양식', config.forms.names);

    const preservation = value('보존');
    const film = present('릴') || present('프레임') || record.frames.length > 0
      || preservation === '전산+필름' || preservation === '필름 전용';
    if (film) {
      for (const key of ['보존', '릴', '프레임', '열람구간']) if (!present(key)) missing(key);
      for (const block of record.unframed) {
        out.push(error(block.source, 'BLOCK_OUTSIDE_FRAME', '필름 문서의 본문은 @프레임 아래에 있어야 합니다'));
      }
      if (preservation === '전산+필름' && !present('전산입력')) missing('전산입력');
      if (preservation === '필름 전용' && present('전산입력')) {
        out.push(error(at('전산입력'), 'FILM_ONLY_TRANSCRIBED',
          "'필름 전용' 문서는 전산본을 만들지 않으므로 '전산입력'을 쓸 수 없습니다"));
      }
      // 표지는 제목·표지 칸·결재란·메모만 그리고, 제목은 표지만 그린다. 나머지는 말없이 빠지므로 막는다.
      for (const frame of record.frames) {
        for (const block of leaves(frame.blocks)) {
          if (frame.kind === '표지' && !COVER_BLOCKS.includes(block.kind)) {
            out.push(error(block.source, 'COVER_FRAME_CONTENT', '표지 프레임에는 제목·표지 칸·결재란·메모만 쓸 수 있습니다'));
          } else if (frame.kind !== '표지' && block.kind === 'title') {
            out.push(error(block.source, 'TITLE_OUTSIDE_COVER', '제목(#)은 필름 문서의 표지 프레임에만 쓸 수 있습니다'));
          }
        }
      }
    } else if (present('제목')) {
      // 전산 문서의 제목(#)은 보이지 않는다(머리글은 문서 정보의 '제목').
      for (const block of leaves(record.unframed)) {
        if (block.kind === 'title' && inlineText(block.parts) !== value('제목')) {
          out.push({ severity: '경고', code: 'TITLE_MISMATCH', source: block.source,
            message: `제목(#) '${inlineText(block.parts)}'은(는) 화면에 나오지 않습니다. 머리글은 문서 정보의 '제목' '${value('제목')}'을(를) 씁니다` });
        }
      }
    }
    // '보존: 전산'이면 필름 면을 만들지 않아 프레임 내용이 빠진다.
    if (preservation === '전산'
      && (['릴', '프레임', '열람구간', '전산입력'].some((key) => present(key)) || record.frames.length > 0)) {
      out.push(error(at('보존'), 'DIGITAL_WITH_FILM',
        "'보존: 전산' 문서에는 필름 칸(릴·프레임·열람구간·전산입력)이나 @프레임을 쓸 수 없습니다"));
    }

    // 범위 칸: 역전이면 그 칸의 다른 검사는 건너뛴다.
    const range = (key: string, given: Range | undefined): Range | undefined => {
      if (!given) return undefined;
      if (inverted(given)) {
        out.push(error(at(key), 'INVALID_RANGE', `'${key}'의 첫 번호가 끝 번호보다 큽니다: ${show(given)}`));
        return undefined;
      }
      return given;
    };
    const frames = range('프레임', meta.frames);
    const transcribed = range('전산입력', meta.transcribed);
    const window = range('열람구간', meta.window);

    if (window && frameCount(window) !== 60) {
      out.push(error(at('열람구간'), 'WINDOW_NOT_60',
        `열람구간은 60프레임이어야 합니다(지금 ${frameCount(window)}프레임: ${show(window)})`));
    }
    if (frames && transcribed && !(contains(frames, transcribed[0]) && contains(frames, transcribed[1]))) {
      out.push(error(at('전산입력'), 'TRANSCRIBED_OUT_OF_RANGE',
        `'전산입력' ${show(transcribed)}이(가) 문서의 '프레임' ${show(frames)} 밖입니다`));
    }
    if (window && fields['열람기'] && meta.start && !contains(window, meta.start.frame)) {
      out.push(error(at('열람기'), 'START_OUT_OF_RANGE',
        `시작 프레임 ${meta.start.frame}이(가) 열람구간 ${show(window)} 밖입니다`));
    }

    const reel = project.reels.find((r) => r.meta.id === meta.reel);
    if (meta.reel !== undefined && !reel) {
      // 초안은 릴 원고보다 먼저 쓸 수 있으므로 경고로만 알린다(공개 빌드에서는 초안이 빠진다).
      const message = `릴 ${meta.reel}의 원고가 없어 범위를 검사할 수 없습니다`;
      out.push(meta.status === '초안'
        ? { severity: '경고', code: 'MISSING_REEL', source: at('릴'), message }
        : error(at('릴'), 'MISSING_REEL', message));
    }
    if (reel && reel.meta.total > 0) {
      for (const [key, r] of [['프레임', frames], ['열람구간', window]] as const) {
        if (r && !(r[0] >= 1 && r[1] <= reel.meta.total)) {
          out.push(error(at(key), 'FRAME_OUT_OF_RANGE',
            `'${key}' ${show(r)}이(가) 릴 ${reel.meta.id}의 총프레임 ${reel.meta.total}을(를) 벗어납니다`));
        }
      }
    }
    if (frames && meta.reel !== undefined) {
      const other = earlier.find((e) => e.meta.reel === meta.reel && e.meta.frames
        && !inverted(e.meta.frames) && intersects(e.meta.frames, frames));
      if (other) {
        out.push(error(at('프레임'), 'OVERLAPPING_FRAME',
          `'프레임' ${show(frames)}이(가) 문서 ${other.meta.id}의 ${show(other.meta.frames!)}와 겹칩니다`));
      }
    }

    let previous: number | undefined;
    for (const frame of record.frames) {
      if (frames && !contains(frames, frame.number)) {
        out.push(error(frame.source, 'FRAME_OUT_OF_RECORD_RANGE',
          `@프레임 ${frame.number}이(가) 문서의 '프레임' ${show(frames)} 밖입니다`));
      }
      if (previous !== undefined && frame.number < previous) {
        out.push(error(frame.source, 'FRAME_REVERSED',
          `@프레임 ${frame.number}이(가) 앞의 @프레임 ${previous}보다 작습니다`));
      } else if (previous === frame.number) {
        out.push(error(frame.source, 'OVERLAPPING_FRAME', `@프레임 ${frame.number}이(가) 두 번 나옵니다`));
      }
      previous = frame.number;
    }

    checkAssets([...record.unframed, ...record.frames.flatMap((f) => f.blocks)]);
    earlier.push(record);
  }
  for (const reel of project.reels) checkAssets(reel.unindexed.flatMap((f) => f.blocks));
  return out;
}

/**
 * 공개 모드 전용: 검열 색인 뒤에 있는 기록(같은 릴에서 범위가 겹치거나 같은 문서번호)은 공개하면
 * 가림판이 가린 내용이 드러나므로 오류다. 미리보기는 보호 화면을 그리도록 이 검사를 하지 않는다.
 */
export function validateCensoredPublish(project: ParsedProject): Diagnostic[] {
  const out: Diagnostic[] = [];
  for (const record of project.records) {
    const { id, reel: reelId, frames } = record.meta;
    for (const reel of project.reels.filter((r) => r.meta.id === reelId)) {
      const row = reel.index.find((r) => r.censored && !inverted(r.range)
        && (r.documentId === id || (frames !== undefined && !inverted(frames) && intersects(r.range, frames))));
      if (row) {
        out.push(error(record.fields['프레임']?.source ?? record.source, 'CENSORED_RECORD_PUBLISHED',
          `기록 ${id}는 릴 ${reel.meta.id}의 검열 색인 ${show(row.range)} 뒤에 있어 공개할 수 없습니다(검열을 풀거나 상태: 초안으로 두십시오)`));
      }
    }
  }
  return out;
}

export function validateReels(project: ParsedProject): Diagnostic[] {
  const out: Diagnostic[] = [];
  const seenIds = new Set<string>();

  for (const reel of project.reels) {
    const { id, total } = reel.meta;
    if (seenIds.has(id)) out.push(error(reel.meta.source, 'DUPLICATE_ID', `릴번호가 겹칩니다: ${id}`));
    seenIds.add(id);

    const outside = (n: number) => total > 0 && !(n >= 1 && n <= total);
    const valid: typeof reel.index = [];
    for (const row of reel.index) {
      if (inverted(row.range)) {
        out.push(error(row.source, 'INVALID_RANGE', `색인의 첫 번호가 끝 번호보다 큽니다: ${show(row.range)}`));
        continue;
      }
      if (outside(row.range[0]) || outside(row.range[1])) {
        out.push(error(row.source, 'FRAME_OUT_OF_RANGE',
          `색인 ${show(row.range)}이(가) 릴 ${id}의 총프레임 ${total}을(를) 벗어납니다`));
      }
      const other = valid.find((v) => intersects(v.range, row.range));
      if (other) {
        out.push(error(row.source, 'OVERLAPPING_FRAME',
          `색인 ${show(row.range)}이(가) 앞의 ${show(other.range)}와 겹칩니다`));
      }
      valid.push(row);
    }

    const seenNumbers = new Map<string, Set<number>>([['미색인', new Set()], ['광도', new Set()]]);
    const numbered = [
      ...reel.unindexed.map((f) => ({ kind: '미색인', number: f.number, source: f.source })),
      ...reel.brightness.map((b) => ({ kind: '광도', number: b.frame, source: b.source })),
    ];
    for (const { kind, number, source } of numbered) {
      if (outside(number)) {
        out.push(error(source, 'FRAME_OUT_OF_RANGE',
          `${kind} 프레임 ${number}이(가) 릴 ${id}의 총프레임 ${total}을(를) 벗어납니다`));
      }
      const seen = seenNumbers.get(kind)!;
      if (seen.has(number)) {
        out.push(error(source, 'OVERLAPPING_FRAME', `${kind} 프레임 ${number}이(가) 두 번 나옵니다`));
      }
      seen.add(number);
      if (kind === '미색인' && valid.some((v) => contains(v.range, number))) {
        out.push(error(source, 'OVERLAPPING_FRAME', `미색인 프레임 ${number}이(가) 색인 범위 안에 있습니다`));
      }
      // 광도는 가림판 아래에만 있다(기술 설계 4-4).
      if (kind === '광도' && !outside(number) && !valid.some((v) => v.censored && contains(v.range, number))) {
        out.push(error(source, 'BRIGHTNESS_NOT_CENSORED',
          `광도는 가림판(검열 색인) 프레임에만 적을 수 있습니다: ${number}`));
      }
    }

    for (const row of reel.index) {
      if (row.censored) continue; // 가려진 문서의 표지이므로 기록 파일을 요구하지 않는다.
      const record = project.records.find((r) => r.meta.id === row.documentId);
      if (!record) {
        out.push(error(row.source, 'INDEX_MISMATCH', `색인의 문서 ${row.documentId}이(가) 없습니다`));
      } else if (record.meta.reel !== id || !record.meta.frames
        || record.meta.frames[0] !== row.range[0] || record.meta.frames[1] !== row.range[1]) {
        const own = record.meta.frames ? `${record.meta.reel} ${show(record.meta.frames)}` : '프레임 없음';
        out.push(error(record.fields['프레임']?.source ?? record.source, 'INDEX_MISMATCH',
          `릴 ${id}의 색인은 ${row.documentId}를 ${show(row.range)}로 적었지만 기록은 ${own}입니다`));
      }
    }
    for (const record of project.records) {
      if (record.meta.reel === id && !reel.index.some((row) => row.documentId === record.meta.id)) {
        out.push(error(record.fields['프레임']?.source ?? record.source, 'INDEX_MISMATCH',
          `릴 ${id}의 색인에 ${record.meta.id}이(가) 없습니다`));
      }
    }
  }
  return out;
}
