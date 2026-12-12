// 원고 묶음 → 공개 목록 · 보호 조각(12/12, 명세 5절). 설정 → 묶음 설정 → 원고 자리별 해석 → 묶음 전체 검사 → 전산본.
import type { Diagnostic, ProtectedStore, Source, 공개목록, 메뉴항목, 연출규칙 } from '../../src/공통/문서데이터.ts';
import type { SourceBundle } from './구문.ts';
import { 묶음검사 } from './검사.ts';
import { 묶음읽기 } from './묶음.ts';
import { 문서조립 } from './문서.ts';
import type { 논리문서 } from './문서.ts';
import { 설정읽기 } from './설정.ts';
import { parseEvent } from './연출.ts';
import { 위치읽기 } from './위치.ts';
import { 보호만들기, 전산본만들기 } from './전산본.ts';

export type EntrySummary = { kind: 'document' | 'event'; id: string; source: Source; valid: boolean; 초안?: true };
export type CompileResult = {
  data: 공개목록; protected: ProtectedStore; diagnostics: Diagnostic[]; canPublish: boolean;
  entries: EntrySummary[];
};

const error = (source: Source, code: string, message: string): Diagnostic =>
  ({ severity: '오류', code, source, message });
const 앞뒤 = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const isExample = (path: string) => path.startsWith('_예시/');
/** 비공개 메뉴 항목은 이름까지 빼고 내보낸다(화면은 없는 번호와 같은 반응). */
const 공개메뉴 = (메뉴: 메뉴항목[]): 메뉴항목[] => 메뉴.filter((m) => m.공개 !== '비공개')
  .map((m) => (m.아래 ? { ...m, 아래: 공개메뉴(m.아래) } : m));

/** `예시`: 공개 모드에서도 `_예시/`를 넣는다(개발 화면 `npm run dev`). 초안은 그대로 뺀다. */
export function compileProject(bundle: SourceBundle, mode: 'publish' | 'preview', { 예시 = false } = {}): CompileResult {
  const 설정 = 설정읽기(bundle.config);
  if (!설정.value) {
    return { data: { 메뉴: [], 문서: [] }, protected: {}, diagnostics: 설정.diagnostics, canPublish: false, entries: [] };
  }
  const 쓸 = (path: string) => mode === 'preview' || 예시 || !isExample(path);
  const 묶음 = 묶음읽기(bundle.yaml.filter((f) => f.path.endsWith('_묶음.yaml') && 쓸(f.path))
    .sort((a, b) => 앞뒤(a.path, b.path)));
  let diagnostics: Diagnostic[] = [...묶음.diagnostics];

  // 원고 자리별 해석. 릴은 2편에서 읽는다.
  const 문서들: 논리문서[] = [];
  const 연출들: 연출규칙[] = [];
  for (const file of [...bundle.files].sort((a, b) => 앞뒤(a.path, b.path)).filter((f) => 쓸(f.path))) {
    const 자리 = 위치읽기(file.path);
    if (!자리.value) { diagnostics.push(...자리.diagnostics); continue; }
    if (자리.value.파일 === '문서') {
      const r = 문서조립(file, { 설정: 설정.value, 묶음: 묶음.value! });
      diagnostics.push(...r.diagnostics);
      if (r.value) 문서들.push(r.value);
    } else if (자리.value.파일 === '연출') {
      const r = parseEvent(file);
      diagnostics.push(...r.diagnostics);
      if (r.value) 연출들.push(r.value);
    } else if (자리.value.파일 !== '릴') {
      diagnostics.push(error({ file: file.path, line: 1 }, 'UNKNOWN_FILE_KIND', '원고(.md)를 둘 수 없는 자리입니다'));
    }
  }

  // 검사는 초안까지 넣어 참조가 풀리게 한 뒤, 공개 모드에서는 초안의 진단을 빼고 초안 참조를 막는다.
  const assets = new Set(bundle.assets);
  diagnostics.push(...묶음검사({ 문서들, 연출들, 메뉴: 설정.value.메뉴, 도판있음: (p) => assets.has(p), mode }));
  let 남은문서 = 문서들;
  if (mode === 'publish') {
    const 초안 = 문서들.filter((d) => d.상태 === '초안');
    const 초안파일 = new Set(초안.map((d) => d.source.file));
    남은문서 = 문서들.filter((d) => d.상태 !== '초안');
    diagnostics = diagnostics.filter((d) => !초안파일.has(d.source.file));
    const 남은이름 = new Set(남은문서.map((d) => d.이름));
    const 빠진 = new Set(초안.map((d) => d.이름).filter((n) => !남은이름.has(n)));
    for (const doc of 남은문서) {
      for (const 이름 of doc.관련.filter((n) => 빠진.has(n))) {
        diagnostics.push(error({ file: doc.source.file, line: doc.칸줄['관련'] ?? 1 }, 'EXCLUDED_REFERENCE',
          `관련 문서가 공개에서 빠지는 문서(초안)입니다: ${이름}`));
      }
    }
    for (const event of 연출들) {
      for (const item of [...event.triggers, ...event.actions]) {
        if (item.documentId !== undefined && 빠진.has(item.documentId)) {
          diagnostics.push(error(item.source, 'EXCLUDED_REFERENCE', `연출이 공개에서 빠지는 문서(초안)를 참조합니다: ${item.documentId}`));
        }
      }
    }
  }
  diagnostics = diagnostics.map((d, i) => [d, i] as const)
    .sort(([a, i], [b, j]) => 앞뒤(a.source.file, b.source.file) || a.source.line - b.source.line || i - j)
    .map(([d]) => d);

  // 오류가 난 파일과, 그 문서 없이는 성립하지 않는 연출을 뺀다.
  const errorFiles = new Set(diagnostics.filter((d) => d.severity === '오류').map((d) => d.source.file));
  const 성한문서 = 남은문서.filter((d) => !errorFiles.has(d.source.file));
  const 성한이름 = new Set(성한문서.map((d) => d.이름));
  const 성한연출 = 연출들.filter((e) => !errorFiles.has(e.source.file)
    && [...e.triggers, ...e.actions].every((x) => x.documentId === undefined || 성한이름.has(x.documentId)));

  // 비공개는 결번 — 문서도 메뉴 항목도 사이트에 넣지 않는다(화면은 없는 번호와 같은 반응).
  const 보호 = 보호만들기();
  const 공개문서 = 성한문서.filter((d) => d.공개 !== '비공개');
  const 공개이름 = new Set(공개문서.map((d) => d.이름));
  const 문서 = 공개문서.map((d) => 전산본만들기(d, 보호.now, (n) => 공개이름.has(n)));
  for (const event of 성한연출) 보호.later({ kind: 'event', event });
  보호.finish();

  const valid = new Set<object>([...성한문서, ...성한연출]);
  const entries: EntrySummary[] = [
    ...남은문서.map((d) => ({ kind: 'document' as const, id: d.이름, source: d.source, ...(d.상태 ? { 초안: true as const } : {}), item: d as object })),
    ...연출들.map((e) => ({ kind: 'event' as const, id: e.id, source: e.source, item: e as object })),
  ].sort((a, b) => 앞뒤(a.source.file, b.source.file))
    .map(({ item, ...entry }) => ({ ...entry, valid: valid.has(item) }));

  return {
    data: { 메뉴: 공개메뉴(설정.value.메뉴), 문서 }, protected: 보호.store, diagnostics,
    canPublish: !diagnostics.some((d) => d.severity === '오류'), entries,
  };
}
