export type Source = { file: string; line: number };
export type Diagnostic = {
  severity: '오류' | '경고'; code: string; source: Source; message: string;
};
export type Range = readonly [number, number];
export type ProtectedRef = { 보호: string };
export type MemoPosition = '왼쪽위' | '오른쪽위' | '왼쪽아래' | '오른쪽아래';
export type Inline =
  | { kind: 'text'; text: string }
  | { kind: 'bold'; parts: Inline[] }
  | { kind: 'redaction'; count: number }
  | { kind: 'tape'; count: number; brightness?: number; hidden?: ProtectedRef; width?: number };
export type Block<I = Inline> = { source: Source } & (
  | { kind: 'title' | 'subheading' | 'paragraph' | 'note'; parts: I[] }
  | { kind: 'chapter'; parts: I[]; roman: number | null; frame?: number }
  | { kind: 'item'; label: string; parts: I[] }
  | { kind: 'table'; rows: I[][][]; center?: boolean[] }
  | { kind: 'end' | 'deletion' }
  | { kind: 'image'; src: string; caption: string; frame?: number }
  | { kind: 'approval'; columns: { label: string; stamp: I[]; date: string }[] }
  | { kind: 'memo'; position: MemoPosition; parts: I[] }
  | { kind: 'attachment'; parts: I[] } // 별첨 자리(점선 상자). 줄바꿈은 글 조각의 줄바꿈 문자
  | { kind: 'notice'; text: string }
  | { kind: 'protected'; hidden: ProtectedRef }
);
export type RecordMeta = {
  id: string; title: string; category: string; registeredAt: string; pattern: string;
  status?: string; preservation: '전산' | '전산+필름' | '필름 전용';
  reel?: string; frames?: Range; transcribed?: Range; window?: Range; form?: string;
  start: { view: '프레임' | '필름'; frame: number } | null; related: string[];
};
export type Frame = {
  number: number; kind: '표지' | '본문' | '도판'; source: Source;
  fullImage?: true;
  blocks: Block[]; cover: Record<string, Inline[]>;
};
export type RecordData = {
  meta: RecordMeta; source: Source; digital: Block[]; frames: Frame[];
};
export type ReelData = {
  id: string; gauge: string; total: number; shotOn: string;
  operator: string; checker: string; source: Source;
  frames: { number: number; status: '색인' | '미색인' | '가림판';
    documentId?: string; hidden?: ProtectedRef }[];
};
export type EventRule = {
  id: string; once: boolean; source: Source;
  triggers: { join: '계기' | '그리고' | '그다음'; name: string; args: string;
    documentId?: string; frame?: number; source: Source }[];
  actions: { name: string; args: string; documentId?: string;
    replacement?: { from: string; to: string }; source: Source }[];
};
export type ProtectedValue =
  | { kind: 'tape'; text: string }
  | { kind: 'negativeMemo'; position: MemoPosition; parts: Inline[]; source: Source }
  | { kind: 'unindexed'; reel: string; frame: Frame }
  | { kind: 'brightness'; reel: string; frame: number; value: number }
  | { kind: 'event'; event: EventRule };
export type ProtectedStore = Record<string, ProtectedValue>;
export type SiteData = { records: RecordData[]; reels: ReelData[] };
