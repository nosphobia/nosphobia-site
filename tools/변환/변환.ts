import type {
  Diagnostic, ProtectedStore, SiteData, Source,
} from '../../src/공통/문서데이터.ts';
import type { ParsedProject, ParsedRecord, SourceBundle } from './구문.ts';
import { validateCensoredPublish, validateLinks, validateRecords, validateReels } from './검사.ts';
import { parseRecord } from './기록.ts';
import { isExample, isExcludedRecord, splitProject } from './나누기.ts';
import { contains, parseReel } from './릴.ts';
import { parseEvent } from './연출.ts';
import { classifyFrontMatter, readConfig, readFrontMatter } from './입력.ts';

export type EntrySummary = { kind: 'record' | 'reel' | 'event'; id: string; source: Source; valid: boolean };
export type CompileResult = {
  data: SiteData; protected: ProtectedStore; diagnostics: Diagnostic[]; canPublish: boolean;
  entries: EntrySummary[];
};

const error = (source: Source, code: string, message: string): Diagnostic =>
  ({ severity: '오류', code, source, message });
const byPath = (a: { path: string }, b: { path: string }) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/** 공개 모드: 공개될 기록의 관련·검열 없는 색인·연출이 빠지는 기록(초안)을 참조하면 오류. */
function excludedReferences(project: ParsedProject, excluded: ParsedRecord[]): Diagnostic[] {
  const published = new Set(project.records.map((r) => r.meta.id));
  const ids = new Set(excluded.map((r) => r.meta.id).filter((id) => !published.has(id)));
  const out: Diagnostic[] = [];
  for (const record of project.records) {
    for (const id of record.meta.related.filter((r) => ids.has(r))) {
      out.push(error(record.fields['관련']?.source ?? record.source, 'EXCLUDED_REFERENCE',
        `관련 문서가 공개에서 빠지는 문서(초안)입니다: ${id}`));
    }
  }
  for (const reel of project.reels) {
    for (const row of reel.index) {
      if (!row.censored && ids.has(row.documentId)) {
        out.push(error(row.source, 'EXCLUDED_REFERENCE',
          `릴 ${reel.meta.id}의 색인이 공개에서 빠지는 문서(초안)를 가리킵니다: ${row.documentId}`));
      }
    }
  }
  const excludedFrame = (n: number) =>
    excluded.some((r) => r.meta.frames && contains(r.meta.frames, n))
    && !project.records.some((r) => r.meta.frames && contains(r.meta.frames, n));
  for (const event of project.events) {
    for (const item of [...event.triggers, ...event.actions]) {
      const frame = 'frame' in item ? item.frame : undefined;
      if (item.documentId !== undefined && ids.has(item.documentId)) {
        out.push(error(item.source, 'EXCLUDED_REFERENCE',
          `연출이 공개에서 빠지는 문서(초안)를 참조합니다: ${item.documentId}`));
      } else if (frame !== undefined && excludedFrame(frame)) {
        out.push(error(item.source, 'EXCLUDED_REFERENCE',
          `연출이 공개에서 빠지는 문서(초안)의 프레임을 참조합니다: ${frame}`));
      }
    }
  }
  return out;
}

/** 입력 → 설정 → 원고 종류별 해석 → 범위·참조 검사 → 분리. */
export function compileProject(bundle: SourceBundle, mode: 'publish' | 'preview'): CompileResult {
  const config = readConfig(bundle.config);
  if (!config.value) {
    return { data: { records: [], reels: [] }, protected: {}, diagnostics: config.diagnostics,
      canPublish: false, entries: [] };
  }
  let diagnostics: Diagnostic[] = [];
  const project: ParsedProject = { config: config.value, records: [], reels: [], events: [] };
  const files = [...bundle.files].sort(byPath).filter((f) => mode === 'preview' || !isExample(f.path));
  for (const file of files) {
    const front = readFrontMatter(file);
    if (!front.value) { diagnostics.push(...front.diagnostics); continue; }
    const kind = classifyFrontMatter(front.value);
    if (kind === 'record') {
      const parsed = parseRecord(file, config.value);
      diagnostics.push(...parsed.diagnostics);
      if (parsed.value) project.records.push(parsed.value);
    } else if (kind === 'reel') {
      const parsed = parseReel(file);
      diagnostics.push(...parsed.diagnostics);
      if (parsed.value) project.reels.push(parsed.value);
    } else if (kind === 'event') {
      const parsed = parseEvent(file);
      diagnostics.push(...parsed.diagnostics);
      if (parsed.value) project.events.push(parsed.value);
    } else {
      diagnostics.push(error({ file: file.path, line: 1 }, 'UNKNOWN_FILE_KIND',
        "원고 종류를 알 수 없습니다: 문서 정보에 '문서번호'·'릴'·'연출' 중 하나를 적어야 합니다"));
    }
  }

  // 검사는 초안까지 포함해 참조가 풀리게 한 뒤, 공개 모드에서는 초안의 진단을 빼고 초안 참조를 막는다.
  const assets = new Set(bundle.assets);
  diagnostics.push(...validateRecords(project, (path) => assets.has(path)), ...validateReels(project),
    ...validateLinks(project));
  if (mode === 'publish') {
    const excluded = project.records.filter(isExcludedRecord);
    const excludedFiles = new Set(excluded.map((r) => r.source.file));
    project.records = project.records.filter((r) => !isExcludedRecord(r));
    diagnostics = diagnostics.filter((d) => !excludedFiles.has(d.source.file));
    diagnostics.push(...excludedReferences(project, excluded), ...validateCensoredPublish(project));
  }

  // 오류가 난 파일과, 그 파일 없이는 검사가 성립하지 않는 항목(릴 → 기록 → 연출)을 뺀다.
  const errorFiles = new Set(diagnostics.filter((d) => d.severity === '오류').map((d) => d.source.file));
  const reels = project.reels.filter((r) => !errorFiles.has(r.meta.source.file));
  const reelIds = new Set(reels.map((r) => r.meta.id));
  const records = project.records.filter((r) => !errorFiles.has(r.source.file)
    && (r.meta.reel === undefined || reelIds.has(r.meta.reel)));
  const recordIds = new Set(records.map((r) => r.meta.id));
  const events = project.events.filter((e) => !errorFiles.has(e.source.file)
    && [...e.triggers, ...e.actions].every((x) => x.documentId === undefined || recordIds.has(x.documentId)));

  const valid = new Set<object>([...records, ...reels, ...events]);
  const entries: EntrySummary[] = [
    ...project.records.map((r) => ({ kind: 'record' as const, id: r.meta.id, source: r.source, item: r })),
    ...project.reels.map((r) => ({ kind: 'reel' as const, id: r.meta.id, source: r.meta.source, item: r })),
    ...project.events.map((e) => ({ kind: 'event' as const, id: e.id, source: e.source, item: e })),
  ].sort((a, b) => byPath({ path: a.source.file }, { path: b.source.file }))
    .map(({ item, ...entry }) => ({ ...entry, valid: valid.has(item) }));

  const split = splitProject({ ...project, records, reels, events }, mode);
  return { ...split, diagnostics, canPublish: !diagnostics.some((d) => d.severity === '오류'), entries };
}
