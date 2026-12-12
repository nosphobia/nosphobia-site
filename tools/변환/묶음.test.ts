// tools/변환/묶음.test.ts — 값은 임시
import { expect, test } from 'vitest';
import { 묶음고르기, 묶음읽기, 식별번호, 표제 } from './묶음.ts';

const yaml = (path: string, text: string) => ({ path, text });

test('편람 묶음 — 맨위 번호별', () => {
  const r = 묶음읽기([yaml('인트라넷/_묶음.yaml',
    '2:\n  이름: 직무 편람\n  한자명: 職務便覽\n  판: 3\n  시행일: 2001-01-15\n  등록일: 2001-02-05\n  릴: R-0212\n  첫 프레임: 401\n')]);
  expect(r.diagnostics).toEqual([]);
  expect(r.value!.편람.get('2')).toMatchObject({ 이름: '직무 편람', 판: 3, 등록일: '2001-02-05', 릴: 'R-0212', 첫프레임: 401 });
});

test('사상체 묶음 — 식별 번호와 표제, 잠정 표시', () => {
  const r = 묶음읽기([yaml('사상체/0127_나방/_묶음.yaml',
    '등록 번호: "0127"\n근원: MT 잠정\n위해: Ag\n통제: 주의\n형태: "01"\n변칙 패턴: []\n철: 1\n편철 시작: 1997-11-20\n보존 기간: 영구\n등록일: 2001-01-12\n')]);
  expect(r.diagnostics).toEqual([]);
  const s = r.value!.사상체.get('0127')!;
  expect(식별번호(s)).toBe('MT-Ag-01-0127');
  expect(표제(s)).toBe('나방(잠정) · Ag · 주의');
});

test('폴더 이름의 등록 번호와 설정이 다르면 · 모르는 근원이면 오류', () => {
  const r = 묶음읽기([yaml('사상체/0127_나방/_묶음.yaml',
    '등록 번호: "0128"\n근원: XX\n위해: Ag\n통제: 주의\n형태: "01"\n변칙 패턴: []\n철: 1\n편철 시작: 1997-11-20\n보존 기간: 영구\n등록일: 2001-01-12\n')]);
  expect(r.diagnostics.map((d) => d.code).sort()).toEqual(['BUNDLE_VALUE_INVALID', 'BUNDLE_VALUE_INVALID']);
});

test('필수 칸이 비면 BUNDLE_CONFIG_MISSING', () => {
  const r = 묶음읽기([yaml('인트라넷/_묶음.yaml', '2:\n  이름: 직무 편람\n')]);
  expect(r.diagnostics.every((d) => d.code === 'BUNDLE_CONFIG_MISSING')).toBe(true);
  expect(r.diagnostics.map((d) => d.message)).toContain("'2' 묶음에 '판' 칸이 없습니다");
});

test('예시 묶음은 따로 두고, 예시 문서만 그것을 먼저 본다', () => {
  const 편람 = (판: number) => `2:\n  이름: 직무 편람\n  한자명: 職務便覽\n  판: ${판}\n  시행일: 2001-01-15\n  등록일: 2001-02-05\n`;
  const r = 묶음읽기([yaml('인트라넷/_묶음.yaml', 편람(3)), yaml('_예시/인트라넷/_묶음.yaml', 편람(9))]);
  expect(r.diagnostics).toEqual([]);
  expect(묶음고르기(r.value!, false).편람.get('2')!.판).toBe(3);
  expect(묶음고르기(r.value!, true).편람.get('2')!.판).toBe(9);
});

test('모르는 자리의 _묶음.yaml은 오류', () => {
  expect(묶음읽기([yaml('게시판/_묶음.yaml', '철: 1\n')]).diagnostics.map((d) => d.code)).toEqual(['PATH_INVALID']);
});

test('따옴표 없이 적은 등록 번호 0127 · 형태 01도 읽는다(YAML은 숫자로 읽음)', () => {
  const r = 묶음읽기([yaml('사상체/0127_나방/_묶음.yaml',
    '등록 번호: 0127\n근원: MT\n위해: Ag\n통제: 주의\n형태: 01\n변칙 패턴: []\n철: 1\n편철 시작: 1997-11-20\n보존 기간: 영구\n등록일: 2001-01-12\n')]);
  expect(r.diagnostics).toEqual([]);
  expect(식별번호(r.value!.사상체.get('0127')!)).toBe('MT-Ag-01-0127');
});

test('묶음 날짜가 2001-02-05 꼴이 아니면 오류(문서 꼴 2001. 2. 5.는 받지 않음)', () => {
  const r = 묶음읽기([yaml('인트라넷/_묶음.yaml',
    '2:\n  이름: 직무 편람\n  한자명: 職務便覽\n  판: 3\n  시행일: 2001-01-15\n  등록일: 2001. 2. 5.\n')]);
  expect(r.diagnostics.map((d) => d.code)).toEqual(['BUNDLE_VALUE_INVALID']);
});
