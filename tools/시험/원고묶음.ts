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

const 편람묶음 = ['1', '2'].map((n) =>
  `${n}:\n  이름: 임시 편람\n  한자명: 臨時便覽\n  판: 1\n  시행일: 2001-01-15\n  등록일: 2001-02-05\n`).join('');

/** 숨은 값마다 다른 표식을 넣은 작은 원고 묶음을 TEMP에 만든다. */
export async function createLeakFixture() {
  const root = await mkdtemp(join(tmpdir(), 'nosphobia-leak-'));
  await copyFile(join(repoRoot, 'content', '설정.yaml'), join(root, '설정.yaml'));
  await put(root, '인트라넷/_묶음.yaml', 편람묶음);
  await put(root, '기록/_묶음.yaml', '철: 1\n편철 시작: 1999-01-01\n등록일: 2001-01-12\n');
  await put(root, '인트라넷/1-2_공개.md', [
    '<!-- LEAK_COMMENT_7731 -->',
    '# 1-2 임시',
    'PUBLIC_BEFORE_817260 {검열 비침=9: SECRET_TAPE_817261} {검열: LEAK_CENSOR_7732}{#표식}',
    '',
    '::: 필름만',
    '!메모 오른쪽위 음화 | SECRET_NEGATIVE_817262',
    ':::',
    '',
    '::: 검열',
    'LEAK_BLOCK_7733',
    ':::',
    '![사진: 임시](도판/보호.svg)',
  ].join('\n'));
  await put(root, '인트라넷/1-4_잠김.md', '# 1-4 임시\nLEAK_LOCKED_7734');   // 메뉴 1-4는 권한 없음
  await put(root, '기록/1284_비공개.md',
    '---\n구분: 사건\n관련 사상체: 미정의\n인가: SC\n공개: 비공개\n---\n# 임시\nLEAK_PRIVATE_7735');
  await put(root, '인트라넷/1-5_초안.md', '---\n상태: 초안\n---\n# 1-5 임시\nEXCLUDED_DRAFT_817267');
  await put(root, '_예시/인트라넷/1-6_예시.md', '# 1-6 임시\nEXCLUDED_EXAMPLE_817268');
  await put(root, '릴/R-0009.md', '---\n릴: R-0009\n촬영일: 2000-04-11\n---\n## 미색인 30\nSECRET_UNINDEXED_817263');
  await put(root, '연출/임시.md', ['---', '연출: SECRET_EVENT_817264', '---', '계기: 1-2 끝까지 읽음',
    '그리고: 1-2 #표식 봄', '', '연출:', '- 전산본 바꾸기: 1-2 | "PUBLIC_BEFORE_817260" → "SECRET_REPLACEMENT_817265"'].join('\n'));
  await put(root, '도판/보호.svg',
    '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><desc>SECRET_ASSET_817269</desc></svg>');
  return {
    root,
    publicMarker: 'PUBLIC_BEFORE_817260',
    /** 공개 산출물 어디에도 없어야 하는 것. */
    forbidden: ['LEAK_COMMENT_7731', 'LEAK_CENSOR_7732', 'LEAK_BLOCK_7733', 'LEAK_LOCKED_7734', 'LEAK_PRIVATE_7735',
      'SECRET_TAPE_817261', 'SECRET_NEGATIVE_817262', 'SECRET_UNINDEXED_817263', 'SECRET_EVENT_817264',
      'SECRET_REPLACEMENT_817265', 'EXCLUDED_DRAFT_817267', 'EXCLUDED_EXAMPLE_817268', 'SECRET_ASSET_817269'],
    /** 보호 조각에도 없어야 하는 것(버리는 원문). 비침 원문 · 음화 메모는 2편이 필름 면에서 보호 조각으로 넣는다. */
    discarded: ['LEAK_COMMENT_7731', 'LEAK_CENSOR_7732', 'LEAK_BLOCK_7733', 'LEAK_LOCKED_7734', 'LEAK_PRIVATE_7735',
      'EXCLUDED_DRAFT_817267', 'EXCLUDED_EXAMPLE_817268'],
  };
}

/** 원본 _예시를 TEMP의 같은 자리(밑줄 폴더 밖)로 옮긴다. 원본은 고치지 않는다. */
export async function createExampleFixture() {
  const root = await mkdtemp(join(tmpdir(), 'nosphobia-example-'));
  await copyFile(join(repoRoot, 'content', '설정.yaml'), join(root, '설정.yaml'));
  const source = join(repoRoot, 'content', '_예시');
  for (const path of ['인트라넷/_묶음.yaml', '인트라넷/1-2_본국 개요.md', '연출/본국개요-변조.md', '릴/R-0147.md']) {
    await put(root, path, (await readFile(join(source, path), 'utf8')).replace(/^상태: 초안\r?\n/m, ''));
  }
  return {
    root,
    forbidden: ['기록보존과', '이 부서는 왜 지웠나', '1975년 3월', '폐지한다', '본국개요-변조', '설치되었다'],
  };
}
