import type {
  Block, Frame, Inline, ProtectedRef, ProtectedStore, ProtectedValue, RecordData, ReelData, SiteData,
} from '../../src/공통/문서데이터.ts';
import { textWidth } from '../../src/열람기/양식/3prime/글자폭.ts';
import { digitalCoverFields } from '../../src/인트라넷/전산본/표지칸.ts';
import type { ParsedProject, ParsedRecord, ParsedReel, RawBlock, RawFrame, RawInline } from './구문.ts';
import { contains, reelFrameStatus } from './릴.ts';

type Protect = (value: ProtectedValue) => ProtectedRef;
type Masked = Extract<RawInline, { kind: 'redaction' | 'blocked' | 'translucent' }>;
/** 한 판(전산 또는 필름)으로 풀 때의 규칙: 판 차이에서 고를 쪽과 가린 글자의 공개 모양. */
type Side = { variant: 'digital' | 'film'; masked: (part: Masked) => Inline };

/** 공개 모드에서 빠지는 원고: '_예시/' 아래 파일과 '상태: 초안' 기록. */
export const isExample = (file: string) => file.startsWith('_예시/');
export const isExcludedRecord = (record: ParsedRecord) =>
  isExample(record.source.file) || record.meta.status === '초안';

/**
 * 내용과 무관한 일련번호로 보호 자리를 만든다. 공개 데이터에 자리가 남는 것(now)이 호출 순서대로 먼저
 * 번호를 받고, 보호값 안에만 있는 것(later)은 finish()에서 그 뒤 번호를 받는다. 그래서 숨은 내용의
 * 개수가 공개 번호를 밀지 않고, 공개 번호는 p000001부터 빈틈없이 이어진다.
 */
function createProtector(store: ProtectedStore) {
  let next = 1;
  const deferred: [ProtectedRef, ProtectedValue][] = [];
  const assign = (ref: ProtectedRef, value: ProtectedValue) => {
    ref.보호 = `p${String(next++).padStart(6, '0')}`;
    store[ref.보호] = value;
  };
  const now: Protect = (value) => { const ref = { 보호: '' }; assign(ref, value); return ref; };
  const later: Protect = (value) => { const ref = { 보호: '' }; deferred.push([ref, value]); return ref; };
  const finish = () => { for (const [ref, value] of deferred) assign(ref, value); };
  return { now, later, finish };
}

const pad = (n: number) => String(n).padStart(4, '0');
const text = (value: string): Inline => ({ kind: 'text', text: value });

/** 이웃한 글 조각은 하나로 합친다(판 차이를 풀면 글이 나뉘므로). */
function append(out: Inline[], part: Inline) {
  const last = out.at(-1);
  if (part.kind === 'text' && last?.kind === 'text') out[out.length - 1] = text(last.text + part.text);
  else out.push(part);
}

function inlines(parts: RawInline[], side: Side): Inline[] {
  const out: Inline[] = [];
  for (const part of parts) {
    if (part.kind === 'text') append(out, text(part.text));
    else if (part.kind === 'bold') out.push({ kind: 'bold', parts: inlines(part.parts, side) });
    else if (part.kind === 'variant') for (const p of inlines(part[side.variant], side)) append(out, p);
    else if (part.kind === 'mark' || part.kind === 'footnote') continue; // 12/12 새 기호 — 옛 파이프라인은 없앤다(작업 12에서 지움)
    else out.push(side.masked(part));
  }
  return out;
}

/** 전산본: 모든 가림은 글자 수만큼 █. 숨은 글자는 찾지 않는다. */
const digitalSide: Side = { variant: 'digital', masked: (part) => ({ kind: 'redaction', count: part.count }) };

/** 필름 면: 막힌 테이프는 길이만, 비침 테이프는 밝기·글자 자리 폭·보호 자리만 둔다. */
const filmSide = (protect: Protect): Side => ({
  variant: 'film',
  masked: (part) => {
    if (part.kind === 'redaction') return { kind: 'redaction', count: part.count };
    if (part.kind === 'blocked') return { kind: 'tape', count: part.count };
    // 비침 테이프는 실제 글자 폭에 앉는다(RW1). 폭은 화면에 보이는 정보라 넣고, 글자는 넣지 않는다.
    return { kind: 'tape', count: part.count, brightness: part.brightness, width: textWidth(part.text),
      hidden: protect({ kind: 'tape', text: part.text }) };
  },
});

/** 두 판에서 모양이 같은 블록. 판마다 다르게 다루는 블록이면 undefined. */
function commonBlock(block: RawBlock, side: Side): Block | undefined {
  const f = (parts: RawInline[]) => inlines(parts, side);
  const { source } = block;
  switch (block.kind) {
    case 'title': case 'subheading': case 'paragraph': case 'note':
      return { kind: block.kind, parts: f(block.parts), source };
    case 'chapter': return { kind: 'chapter', parts: f(block.parts), roman: block.roman, source };
    case 'item': return { kind: 'item', label: block.label, parts: f(block.parts), source };
    case 'table': return { kind: 'table', rows: block.rows.map((row) => row.map(f)),
      ...(block.center ? { center: block.center } : {}), source };
    case 'end': case 'deletion': return { kind: block.kind, source };
    case 'notice': return { kind: 'notice', text: block.text, source };
    default: return undefined;
  }
}

function filmBlocks(blocks: RawBlock[], protect: Protect): Block[] {
  const side = filmSide(protect);
  const out: Block[] = [];
  for (const block of blocks) {
    const { source } = block;
    if (block.kind === 'only') {
      if (block.channel === '필름') out.push(...filmBlocks(block.blocks, protect));
    } else if (block.kind === 'negativeMemo') {
      const value: ProtectedValue = { kind: 'negativeMemo', position: block.position,
        parts: inlines(block.parts, side), source };
      out.push({ kind: 'protected', hidden: protect(value), source });
    } else if (block.kind === 'memo') {
      out.push({ kind: 'memo', position: block.position, parts: inlines(block.parts, side), source });
    } else if (block.kind === 'attachment') {
      out.push({ kind: 'attachment', parts: inlines(block.parts, side), source });
    } else if (block.kind === 'image') {
      out.push({ ...block });
    } else if (block.kind === 'approval') {
      out.push({ kind: 'approval', source, columns: block.columns.map((c) =>
        ({ label: c.label, stamp: inlines(c.stamp, side), date: c.date })) });
    } else {
      const common = commonBlock(block, side);
      if (common) out.push(common);
    }
  }
  return out;
}

function filmFrame(frame: RawFrame, protect: Protect): Frame {
  const blocks = filmBlocks(frame.blocks, protect);
  const cover: Frame['cover'] = {};
  for (const [key, value] of Object.entries(frame.cover)) cover[key] = inlines(value, filmSide(protect));
  const out: Frame = { number: frame.number, kind: frame.kind, source: frame.source, blocks, cover };
  if (frame.fullImage) out.fullImage = true;
  return out;
}

/** 전산본 블록. frame이 있으면 필름 문서의 그 프레임에서 온 블록이다. */
function digitalBlocks(blocks: RawBlock[], frame?: number): Block[] {
  const out: Block[] = [];
  for (const block of blocks) {
    const { source } = block;
    if (block.kind === 'only') {
      if (block.channel === '전산') out.push(...digitalBlocks(block.blocks, frame));
      else if (block.blocks.length > 0) out.push({ kind: 'notice', text: '[여백 기재 사항 전산 제외]', source });
    } else if (block.kind === 'title' || block.kind === 'memo' || block.kind === 'negativeMemo') {
      // 제목은 화면 머리글이 보여 주고, 필름만 밖의 메모는 아무 표기 없이 빠진다.
    } else if (block.kind === 'image') {
      out.push(frame === undefined ? { ...block }
        : { kind: 'notice', text: `[도판 — 원본 필름 ${pad(frame)} 참조]`, source });
    } else if (block.kind === 'approval') {
      out.push({ kind: 'notice', text: '[필적·날인 생략]', source });
    } else if (block.kind === 'attachment') {
      out.push({ kind: 'notice', source,
        text: frame === undefined ? '[별첨 — 본 전산본 미수록]' : `[별첨 — 원본 필름 ${pad(frame)} 참조]` });
    } else {
      const common = commonBlock(block, digitalSide);
      if (common?.kind === 'chapter' && frame !== undefined) common.frame = frame;
      if (common) out.push(common);
    }
  }
  return out;
}

/** '1987-03-02' → '1987. 3.' */
function yearMonth(date: string): string | undefined {
  const m = /^(\d{4})-(\d{1,2})(?:-|$)/u.exec(date);
  return m ? `${m[1]}. ${Number(m[2])}.` : undefined;
}

/** 표지 프레임의 전산본: 장 제목 '표지', 작성 · 등록 연월 · 부제 한 줄, 결재란 표기. */
function coverTranscript(frame: RawFrame, record: ParsedRecord): Block[] {
  const { source } = frame;
  const out: Block[] = [{ kind: 'chapter', parts: [text('표지')], roman: null, frame: frame.number, source }];
  const [writer, subtitle] = digitalCoverFields;
  const date = yearMonth(record.meta.registeredAt);
  const pieces = [
    inlines(frame.cover[writer] ?? [], digitalSide),
    date ? [text(date)] : [],
    inlines(frame.cover[subtitle] ?? [], digitalSide),
  ].filter((p) => p.length > 0);
  if (pieces.length > 0) {
    const parts: Inline[] = [];
    pieces.forEach((piece, i) => {
      if (i > 0) append(parts, text(' · '));
      for (const p of piece) append(parts, p);
    });
    out.push({ kind: 'paragraph', parts, source });
  }
  if (frame.blocks.some((b) => b.kind === 'approval')) {
    out.push({ kind: 'notice', text: '[필적·날인 생략]', source });
  }
  return out;
}

function transcript(record: ParsedRecord): Block[] {
  const { preservation, frames, transcribed } = record.meta;
  if (preservation === '필름 전용') return [];
  if (preservation === '전산') return digitalBlocks(record.unframed);
  const out = record.frames
    .filter((f) => transcribed !== undefined && contains(transcribed, f.number))
    .flatMap((f) => (f.kind === '표지' ? coverTranscript(f, record) : digitalBlocks(f.blocks, f.number)));
  if (frames && transcribed && (frames[0] < transcribed[0] || frames[1] > transcribed[1])) {
    const rest = frames[0] < transcribed[0] ? '그 외는' : '이후는';
    out.push({ kind: 'notice', source: record.fields['전산입력']?.source ?? record.source,
      text: `※ 본 기록은 ${pad(transcribed[0])}–${pad(transcribed[1])}만 전산 입력됨. ${rest} 원본 필름 참조.` });
  }
  return out;
}

function splitRecord(record: ParsedRecord, protect: Protect): RecordData {
  return {
    meta: record.meta, source: record.source, digital: transcript(record),
    frames: record.frames.map((f) => filmFrame(f, protect)),
  };
}

/** 1부터 총프레임까지의 공개 상태. 미색인 내용과 광도는 보호 저장소에만 둔다(안쪽 번호는 later). */
function splitReel(reel: ParsedReel, protect: Protect, later: Protect): ReelData {
  const id = reel.meta.id;
  const hidden = new Map<number, ProtectedRef>();
  for (const frame of reel.unindexed) {
    if (reelFrameStatus(reel, frame.number) !== '미색인' || hidden.has(frame.number)) continue;
    hidden.set(frame.number, protect({ kind: 'unindexed', reel: id, frame: filmFrame(frame, later) }));
  }
  for (const row of reel.brightness) later({ kind: 'brightness', reel: id, frame: row.frame, value: row.value });

  const frames: ReelData['frames'] = Array.from({ length: reel.meta.total }, (_, i) => {
    const number = i + 1;
    const status = reelFrameStatus(reel, number);
    const entry: ReelData['frames'][number] = { number, status };
    // 가림판은 가려진 문서의 번호도 내보내지 않는다.
    if (status === '색인') entry.documentId = reel.index.find((row) => contains(row.range, number))!.documentId;
    const ref = hidden.get(number);
    if (ref) entry.hidden = ref;
    return entry;
  });
  return { ...reel.meta, frames };
}

const byFile = <T>(source: (item: T) => { file: string; line: number }) => (a: T, b: T) => {
  const x = source(a);
  const y = source(b);
  return x.file < y.file ? -1 : x.file > y.file ? 1 : x.line - y.line;
};

/**
 * 해석된 원고를 공개 데이터와 보호 저장소로 나눈다. 공개 데이터에 자리가 남는 보호 조각(기록의 비침·음화,
 * 릴의 미색인 자리)이 기록·릴을 함께 파일 경로 순·원고 순으로 먼저 번호를 받고, 나머지(미색인 안쪽,
 * 광도, 연출)가 그 뒤를 받는다.
 */
export function splitProject(project: ParsedProject, mode: 'publish' | 'preview'):
  { data: SiteData; protected: ProtectedStore } {
  const store: ProtectedStore = {};
  const { now, later, finish } = createProtector(store);
  const publish = mode === 'publish';
  const records = project.records.filter((r) => !publish || !isExcludedRecord(r))
    .sort(byFile((r) => r.source));
  const reels = project.reels.filter((r) => !publish || !isExample(r.meta.source.file))
    .sort(byFile((r) => r.meta.source));
  const events = project.events.filter((e) => !publish || !isExample(e.source.file))
    .sort(byFile((e) => e.source));

  const data: SiteData = { records: [], reels: [] };
  const work = [
    ...records.map((r) => ({ source: r.source, run: () => data.records.push(splitRecord(r, now)) })),
    ...reels.map((r) => ({ source: r.meta.source, run: () => data.reels.push(splitReel(r, now, later)) })),
  ].sort(byFile((w) => w.source)); // 정렬은 안정적이므로 기록끼리·릴끼리의 순서는 그대로다.
  for (const { run } of work) run();
  for (const event of events) later({ kind: 'event', event });
  finish();
  return { data, protected: store };
}
