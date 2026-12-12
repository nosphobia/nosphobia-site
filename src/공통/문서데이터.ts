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

// ── 12/12 v2: 전산본 데이터(원고 양식 개정). 뼈대의 견본모양.ts(전산본 초안)를 옮겨 넓혔다.
// 위의 옛 Inline · Block · RecordData · ReelData · SiteData · EventRule은 새 파이프라인 · 미리보기로 바꿀 때(계획 작업 12 · 13) 지운다.
export type 공개상태 = '열람' | '권한 없음' | '비공개';

/** 글 조각. 미상은 기호가 아니라 낱말이라 문자열로 온다(12/5). */
export type 글조각 =
  | string
  | { 굵게: 글조각[] }
  | { 검열: number }                    // 원문 글자 수(공백 포함) — 1em씩 막대
  | { 링크: string; 글: string }        // 링크 = 문서 이름('2-1-1', '기록 1284')
  | { 각주: number };                   // 위첨자 주) — 번호는 문서 안 순서
export type 표칸모양 = { 폭?: number; 꼴?: '부호' | '로마자' };
export type 목록항목 = { 표지: string; 글: 글조각[]; 아래?: 목록항목[] };
export type 전산본블록 =
  | { 종류: '도입'; 글: 글조각[] }
  | { 종류: '소제목'; 번호: string; 글: 글조각[] }
  | { 종류: '하위소제목'; 글: 글조각[] }        // 모양 임시(디자인 세션)
  | { 종류: '문단'; 글: 글조각[] }
  | { 종류: '목록'; 항목: 목록항목[] }
  | { 종류: '표'; 머리: 글조각[][]; 줄: 글조각[][][]; 번호?: string; 칸모양?: 표칸모양[]; 가운데?: boolean[] }
  | { 종류: '주석'; 글: 글조각[] }              // ※
  | { 종류: '발췌'; 문단: 글조각[][]; 출처?: 글조각[] }   // 모양 임시(디자인 세션)
  | { 종류: '보기'; 줄: 글조각[][] }
  | { 종류: '조문'; 줄: 글조각[][] }
  | { 종류: '연혁'; 줄: { 해?: 글조각[]; 글: 글조각[] }[]; 현재: string }   // 해는 검열될 수 있음(원판 w4). 해 없음 = 같은 해 덧붙은 일. 현재 = '2001. 1.' — 끝 줄 '2001. 1. 현재'
  | { 종류: '지침'; 표제?: 글조각[]; 머리칸: { 칸: string; 값: 글조각[] }[]; 조항: { 번호: string; 글: 글조각[] }[] }
  | { 종류: '검열'; 줄: number[] }                // ::: 검열 — 줄마다 원문 길이
  | { 종류: '도판'; 번호: string; 설명: 글조각[]; 프레임?: string }  // 프레임은 2편
  | { 종류: '표기'; 글: string }                 // 사무적 표기([필적·날인 생략] 등)
  | { 종류: '각주'; 항목: { 번호: number; 글: 글조각[] }[] }   // 절 끝
  | { 종류: '표제'; 글: string }                 // 사상체 개요의 표제 한 줄
  | { 종류: '머리칸'; 칸: { 칸: string; 값: 글조각[] }[] }
  | { 종류: '원본쪽'; 프레임: string };            // 2편
export type 경로칸 = { 번호?: string; 이름: string; 링크: boolean };
export type 전산본문서 = {
  이름: string;            // 문서 이름(가리킬 때) — '2-1-1', '0127 개요', '기록 1284', '4-2 216'
  번호: string;            // 경로 끝 · 열람 기록 줄에 쓰는 번호
  종류: '편람' | '사상체' | '기록' | '게시판';
  경로: 경로칸[];
  편람: string;            // 제호 윗줄 — '職務便覽 · 제 3 판', '記錄綴 · 제 1 철', '事件記錄'
  제목: string;
  등록: string;            // 제호 아랫줄 — '『직무 편람』 제3판 · 2001. 2. 5. 등록'
  공개: 공개상태;
  원본?: { 릴: string; 첫프레임: string; 입력구간?: string };   // 2편
  본문: 전산본블록[];
};
export type 메뉴항목 = {
  번호: string; 이름: string;
  공개?: 공개상태;          // 없으면 '열람'
  페이지: '본문' | '목록' | '없음';   // '없음' = 본문 없는 메뉴 이름(누르면 펼침만)
  해제?: '교육 이수' | '불가';        // 권한 없음 항목을 여는 길
  읽기전용?: true;          // 펼침 판에 '읽기 전용'
  아래?: 메뉴항목[];
};
export type 공개목록 = { 메뉴: 메뉴항목[]; 문서: 전산본문서[] };
