import { expect, test } from 'vitest';
import { 메뉴찾기, 설정읽기 } from './설정.ts';

const 설정 = `메뉴:
  - 번호: "2"
    이름: 직무 편람
    페이지: 없음
    아래:
      - { 번호: "2-1", 이름: 사상체 정의, 페이지: 본문 }
      - { 번호: "2-2", 이름: 인가 체계, 페이지: 본문, 공개: 권한 없음, 해제: 불가 }
`;

test('메뉴 트리를 읽고 번호로 찾는다(조상 포함)', () => {
  const r = 설정읽기({ path: '설정.yaml', text: 설정 });
  expect(r.diagnostics).toEqual([]);
  const found = 메뉴찾기(r.value!.메뉴, '2-2')!;
  expect(found.항목).toEqual({ 번호: '2-2', 이름: '인가 체계', 페이지: '본문', 공개: '권한 없음', 해제: '불가' });
  expect(found.조상.map((m) => m.번호)).toEqual(['2']);
});

test('모르는 공개 상태 · 페이지 값은 오류', () => {
  const r = 설정읽기({ path: '설정.yaml', text: '메뉴:\n  - { 번호: "1", 이름: 본국 안내, 페이지: 무엇 }\n' });
  expect(r.diagnostics.map((d) => d.code)).toEqual(['CONFIG_FIELD_INVALID']);
});

test('시험용 메뉴.yaml은 content/설정.yaml의 메뉴와 같다(화면은 그 메뉴를 공개 목록으로 받음)', async () => {
  const { readFile } = await import('node:fs/promises');
  const 읽기 = async (path: string) => 설정읽기({ path: '설정.yaml', text: await readFile(new URL(path, import.meta.url), 'utf8') });
  const 시험 = await 읽기('../시험/자료/메뉴.yaml');
  const 본 = await 읽기('../../content/설정.yaml');
  expect(시험.diagnostics).toEqual([]);
  expect(본.value!.메뉴).toEqual(시험.value!.메뉴);
});
