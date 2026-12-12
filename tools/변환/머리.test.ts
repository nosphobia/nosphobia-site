import { expect, test } from 'vitest';
import { 머리읽기 } from './머리.ts';

const f = (text: string) => ({ path: '인트라넷/2-1_사상체정의.md', text });

test('머리가 없으면 본문 전체 — lore 초안처럼 메모로 시작해도 됨', () => {
  const r = 머리읽기(f('<!-- 초안. 에이전트 작성 -->\n\n# 2-1 사상체 정의\n\n본문'));
  expect(r.diagnostics).toEqual([]);
  expect(r.value!.fields).toEqual({});
  expect(r.value!.body.filter((l) => l.text !== '')).toEqual([
    { text: '# 2-1 사상체 정의', line: 3 }, { text: '본문', line: 5 }]);
});

test('여러 줄 메모도 지우고 줄 번호는 그대로', () => {
  const r = 머리읽기(f('# 제목\n<!-- 하나\n둘 -->남은 글\n끝'));
  expect(r.value!.body).toEqual([
    { text: '# 제목', line: 1 }, { text: '', line: 2 }, { text: '남은 글', line: 3 }, { text: '끝', line: 4 }]);
});

test('닫히지 않은 메모는 오류', () => {
  expect(머리읽기(f('# 제목\n<!-- 열림')).diagnostics.map((d) => [d.code, d.source.line]))
    .toEqual([['COMMENT_UNCLOSED', 2]]);
});

test('머리가 있으면 칸과 줄 번호, CRLF · BOM도 같음', () => {
  const r = 머리읽기(f('\uFEFF---\r\n상태: 초안\r\n관련: [2-1-1]\r\n---\r\n# 2-1 사상체 정의\r\n'));
  expect(r.value!.fields.상태).toEqual({ value: '초안', source: { file: '인트라넷/2-1_사상체정의.md', line: 2 } });
  expect(r.value!.fields.관련.value).toEqual(['2-1-1']);
  expect(r.value!.body[0]).toEqual({ text: '# 2-1 사상체 정의', line: 5 });
});

test('메모 안의 --- 는 머리가 아님', () => {
  expect(머리읽기(f('<!--\n---\n-->\n# 제목')).value!.fields).toEqual({});
});
