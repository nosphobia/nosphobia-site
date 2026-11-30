import { expect, test } from 'vitest';
import { formatDiagnostic } from './진단.ts';
test('한글 경로와 정확한 줄을 문제 목록용 한 줄로 출력한다', () => {
  expect(formatDiagnostic({
    severity: '오류', code: 'UNCLOSED_INLINE',
    source: { file: 'content/기록/임시 문서.md', line: 24 },
    message: "'{가림'이 닫히지 않았습니다",
  })).toBe("content/기록/임시 문서.md:24 오류: '{가림'이 닫히지 않았습니다");
});
