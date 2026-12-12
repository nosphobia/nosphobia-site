import type {
  Block, Diagnostic, EventRule, Frame, MemoPosition, Range, RecordMeta, ReelData, Source,
} from '../../src/공통/문서데이터.ts';

export type SourceFile = { path: string; text: string };
export type SourceBundle = {
  root: string; config: SourceFile; files: SourceFile[];
  yaml: SourceFile[];   // 설정.yaml · _묶음.yaml(12/12)
  assets: string[];
};
export type ParseResult<T> = { value?: T; diagnostics: Diagnostic[] };

export type FrontMatter = {
  fields: Record<string, { value: unknown; source: Source }>;
  body: { text: string; line: number }[];
};
export type ContentConfig = {
  categories: string[]; menus: string[]; patterns: string[]; preservations: string[];
  forms: { default: string; names: string[] };
};

export type RawInline =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; parts: RawInline[] }
  | { kind: 'redaction'; count: number }
  | { kind: 'blocked'; count: number }      // {검열: 원문} — 원문은 버림(옛 {가림:})
  | { kind: 'translucent'; count: number; brightness: number; text: string }
  | { kind: 'variant'; digital: RawInline[]; film: RawInline[] }
  | { kind: 'mark'; name: string }          // {#이름} — 화면에 보이지 않는 표식(12/12)
  | { kind: 'footnote'; label: string };    // [^라벨] — 각주 자리(12/12)
export type RawBlock = Exclude<Block<RawInline>, { kind: 'protected' }> |
  { kind: 'only'; channel: '전산' | '필름'; blocks: RawBlock[]; source: Source } |
  { kind: 'negativeMemo'; position: MemoPosition; parts: RawInline[]; source: Source };
/** 새 본문 블록(12/12, 명세 3절). 옛 RawBlock은 작업 12에서 지운다. */
export type BodyListItem = { depth: number; marker: string; parts: RawInline[]; children: BodyListItem[]; source: Source };
export type BodyBlock = { source: Source } & (
  | { kind: 'title'; parts: RawInline[] }                       // #
  | { kind: 'heading'; level: 2 | 3; parts: RawInline[] }       // ## · ###
  | { kind: 'paragraph'; parts: RawInline[] }
  | { kind: 'list'; items: BodyListItem[] }
  | { kind: 'table'; rows: RawInline[][][]; center?: boolean[]; caption?: RawInline[] }
  | { kind: 'note'; parts: RawInline[] }                        // ※
  | { kind: 'quote'; paragraphs: RawInline[][]; from?: RawInline[] }
  | { kind: 'box'; box: '보기' | '조문'; lines: RawInline[][] }
  | { kind: 'history'; rows: { year?: RawInline[]; parts: RawInline[] }[] }   // 해는 네 자리 숫자나 {검열: …}
  | { kind: 'guideline'; title?: RawInline[]; table?: RawInline[][][]; clauses: BodyListItem[] }
  | { kind: 'censorBlock'; counts: number[] }                   // ::: 검열 — 원문은 버림
  | { kind: 'image'; src: string; figure: '사진' | '그림'; caption: RawInline[] }
  | { kind: 'approval'; columns: { label: string; stamp: RawInline[]; date: string }[] }
  | { kind: 'memo' | 'negativeMemo'; position: MemoPosition; parts: RawInline[] }
  | { kind: 'attachment'; parts: RawInline[] }
  | { kind: 'only'; channel: '전산' | '필름'; blocks: BodyBlock[] }
  | { kind: 'pageBreak'; frame?: number; image?: string }      // @새쪽 · @프레임 N [이미지=…]
  | { kind: 'transcribedEnd' }                                  // @전산 입력 끝
  | { kind: 'footnoteDef'; label: string; parts: RawInline[] }
  | { kind: 'end' }                                             // 끝.
);
export type RawFrame =Omit<Frame, 'blocks' | 'cover'> & {
  blocks: RawBlock[]; cover: Record<string, RawInline[]>;
};
export type ParsedRecord = {
  meta: RecordMeta; source: Source; frames: RawFrame[]; unframed: RawBlock[];
  fields: FrontMatter['fields'];
};
export type ParsedReel = {
  meta: Omit<ReelData, 'frames'>;
  index: { range: Range; documentId: string; censored: boolean; source: Source }[];
  unindexed: RawFrame[];
  brightness: { frame: number; value: number; source: Source }[];
};
export type ParsedProject = {
  config: ContentConfig; records: ParsedRecord[]; reels: ParsedReel[];
  events: EventRule[];
};
