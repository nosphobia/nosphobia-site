// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

async function put(root: string, path: string, text: string) {
  const full = join(root, path);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, text, 'utf8');
}

const record = (id: string, extra: string[], body: string[]) => ['---', `문서번호: ${id}`,
  '제목: 임시 시험 자료', '분류: 본국 안내', '등록일: 1987-03-02', '패턴: 본문형', ...extra, '---',
  ...body].join('\n');

/** 숨은 값마다 다른 표식을 넣은 작은 원고 묶음을 TEMP에 만든다. */
export async function createLeakFixture() {
  const root = await mkdtemp(join(tmpdir(), 'nosphobia-leak-'));
  await copyFile(join(repoRoot, 'content', '설정.yaml'), join(root, '설정.yaml'));
  await put(root, '기록/가.md', record('DOC-T1', [
    '보존: 전산+필름', '릴: R-0009', '프레임: 11-12', '전산입력: 11-12', '열람구간: 1-60', '관련: [DOC-T2]',
  ], [
    '@프레임 11',
    'PUBLIC_BEFORE_817260 {가림 비침=9: SECRET_TAPE_817261} {가림: DISCARD_BLOCKED_817266}',
    '',
    '::: 필름만',
    '!메모 오른쪽위 음화 | SECRET_NEGATIVE_817262',
    ':::',
    '',
    '@프레임 12',
    '임시 시험 자료 둘째 프레임',
  ]));
  await put(root, '기록/나.md', record('DOC-T2', ['보존: 전산'], ['임시 시험 자료 둘째 문서']));
  await put(root, '기록/초안.md', record('DOC-T3', ['보존: 전산', '상태: 초안'], ['EXCLUDED_DRAFT_817267']));
  await put(root, '_예시/예시.md', record('DOC-T4', ['보존: 전산'], ['EXCLUDED_EXAMPLE_817268']));
  await put(root, '릴/R-0009.md', ['---', '릴: R-0009', '규격: 16mm', '총프레임: 100', '촬영일: 1987-04-11',
    '촬영자: 임시', '확인자: 임시', '---', '## 색인', '11-12 | DOC-T1', '13-14 | DOC-T9 | 검열', '',
    '## 미색인 30', 'SECRET_UNINDEXED_817263', '![임시 시험 자료](도판/보호.svg)', '',
    '## 가림판 아래 광도', '13 | 3.14159265358979'].join('\n'));
  await put(root, '연출/임시.md', ['---', '연출: SECRET_EVENT_817264', '---', '계기: DOC-T1 끝까지 읽음', '',
    '연출:', '- 전산본 바꾸기: DOC-T1 | "PUBLIC_BEFORE_817260" → "SECRET_REPLACEMENT_817265"'].join('\n'));
  await put(root, '도판/보호.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><desc>SECRET_ASSET_817269</desc></svg>');
  return {
    root,
    publicMarker: 'PUBLIC_BEFORE_817260',
    forbidden: ['SECRET_TAPE_817261', 'SECRET_NEGATIVE_817262', 'SECRET_UNINDEXED_817263', 'SECRET_EVENT_817264',
      'SECRET_REPLACEMENT_817265', 'DISCARD_BLOCKED_817266', 'EXCLUDED_DRAFT_817267', 'EXCLUDED_EXAMPLE_817268',
      'SECRET_ASSET_817269', '3.14159265358979'],
  };
}

/** 원본 _예시 3개를 TEMP의 기록/·릴/·연출/로 옮기고 복사본의 상태: 초안 줄만 뺀다. 원본은 고치지 않는다. */
export async function createExampleFixture() {
  const root = await mkdtemp(join(tmpdir(), 'nosphobia-example-'));
  await copyFile(join(repoRoot, 'content', '설정.yaml'), join(root, '설정.yaml'));
  const source = join(repoRoot, 'content', '_예시');
  const copies: [string, string][] = [
    ['DOC-1-1 본국 개요.md', '기록/DOC-1-1 본국 개요.md'], ['R-0147.md', '릴/R-0147.md'],
    ['본국개요-변조.md', '연출/본국개요-변조.md'],
  ];
  for (const [from, to] of copies) {
    const text = (await readFile(join(source, from), 'utf8')).replace(/^상태: 초안\r?\n/m, '');
    await put(root, to, text);
  }
  return {
    root,
    forbidden: ['기록보존과', '이 부서는 왜 지웠나', '(내용은 기록 원고와 같은 기호로)', '본국개요-변조'],
  };
}
