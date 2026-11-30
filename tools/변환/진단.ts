import type { Diagnostic } from '../../src/공통/문서데이터.ts';
export function formatDiagnostic(d: Diagnostic): string {
  return `${d.source.file}:${d.source.line} ${d.severity}: ${d.message}`;
}
