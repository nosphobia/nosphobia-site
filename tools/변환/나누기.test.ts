// 이 파일의 원고 문장은 모두 임시 시험 자료다.
import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, test } from 'vitest';
import type { Block, Inline, ProtectedRef, ProtectedStore } from '../../src/공통/문서데이터.ts';
import type { ContentConfig, ParsedProject } from './구문.ts';
import { parseRecord } from './기록.ts';
import { splitProject } from './나누기.ts';
import { parseReel } from './릴.ts';
import { parseEvent } from './연출.ts';
import { readConfig } from './입력.ts';

let config: ContentConfig;
beforeAll(async () => {
  config = readConfig({ path: '설정.yaml', text: await readFile('content/설정.yaml', 'utf8') }).value!;
});

const filmHead = (over: Record<string, string> = {}) => {
  const fields: Record<string, string> = {
    문서번호: 'DOC-T6', 제목: '임시 시험 자료', 분류: '본국 안내', 등록일: '1987-03-02', 패턴: '본문형',
    보존: '전산+필름', 릴: 'R-0006', 프레임: '11-15', 전산입력: '11-15', 열람구간: '1-60', ...over,
  };
  return ['---', ...Object.entries(fields).filter(([, v]) => v !== '').map(([k, v]) => `${k}: ${v}`), '---'];
};
const filmDoc = (body: string[], over: Record<string, string> = {}) => [...filmHead(over), ...body].join('\n');
const digitalDoc = (body: string[]) => ['---', '문서번호: DOC-T7', '제목: 임시 시험 자료', '분류: 본국 안내',
  '등록일: 1987-03-02', '패턴: 본문형', '보존: 전산', '---', ...body].join('\n');
const reelDoc = (rest: string[]) => ['---', '릴: R-0006', '규격: 16mm', '총프레임: 100', '촬영일: 1987-04-11',
  '촬영자: 임시', '확인자: 임시', '---', ...rest].join('\n');

/** 경로 → 원고. 종류는 폴더 이름으로 정한다(분리기 시험이므로 파일 종류 판별은 변환.test.ts에서 본다). */
function project(files: Record<string, string>): ParsedProject {
  const p: ParsedProject = { config, records: [], reels: [], events: [] };
  for (const [path, text] of Object.entries(files)) {
    const file = { path, text };
    if (path.startsWith('릴/')) p.reels.push(parseReel(file).value!);
    else if (path.startsWith('연출/')) p.events.push(parseEvent(file).value!);
    else p.records.push(parseRecord(file, config).value!);
  }
  return p;
}
const split = (files: Record<string, string>, mode: 'publish' | 'preview' = 'preview') =>
  splitProject(project(files), mode);
const one = (text: string) => split({ '기록/임시.md': text });

/** 블록에서 source를 빼고 비교하기 위한 도우미. */
const bare = (blocks: Block[]) => blocks.map(({ source: _, ...rest }) => rest);
const notices = (blocks: Block[]) => blocks.flatMap((b) => (b.kind === 'notice' ? [b.text] : []));
const t = (text: string): Inline => ({ kind: 'text', text });
const partsOf = (block: Block): Inline[] => ('parts' in block ? block.parts : []);

describe('자동 사무적 표기', () => {
  test("'::: 필름만' 안의 글·메모는 컨테이너당 한 번 '[여백 기재 사항 전산 제외]'", () => {
    const { data } = one(filmDoc(['@프레임 11', '본문 임시', '', '::: 필름만', '여백 임시',
      '!메모 왼쪽위 | 메모 임시', ':::', '', '::: 필름만', '여백 임시 둘', ':::']));
    const record = data.records[0];
    expect(bare(record.digital)).toEqual([
      { kind: 'paragraph', parts: [t('본문 임시')] },
      { kind: 'notice', text: '[여백 기재 사항 전산 제외]' },
      { kind: 'notice', text: '[여백 기재 사항 전산 제외]' },
    ]);
    expect(bare(record.frames[0].blocks)).toEqual([
      { kind: 'paragraph', parts: [t('본문 임시')] },
      { kind: 'paragraph', parts: [t('여백 임시')] },
      { kind: 'memo', position: '왼쪽위', parts: [t('메모 임시')] },
      { kind: 'paragraph', parts: [t('여백 임시 둘')] },
    ]);
  });

  test('필름만 밖의 일반·음화 메모는 표기 없이 전산본에서 빠진다', () => {
    const { data } = one(filmDoc(['@프레임 11', '!메모 왼쪽위 | 일반 임시', '!메모 오른쪽아래 음화 | 음화 임시']));
    expect(data.records[0].digital).toEqual([]);
    const [memo, hidden] = data.records[0].frames[0].blocks;
    expect(memo.kind).toBe('memo');
    expect(hidden.kind).toBe('protected');
  });

  test("도판·통째 이미지 프레임은 '[도판 — 원본 필름 NNNN 참조]', 필름 면에는 그대로", () => {
    const { data } = one(filmDoc(['@프레임 12', '![임시 캡션](도판/임시.png)', '', '@프레임 13 이미지=도판/통째.png']));
    const record = data.records[0];
    expect(notices(record.digital)).toEqual(['[도판 — 원본 필름 0012 참조]', '[도판 — 원본 필름 0013 참조]']);
    expect(record.frames[0].blocks[0]).toMatchObject({ kind: 'image', src: '도판/임시.png', caption: '임시 캡션' });
    expect(record.frames[1].fullImage).toBe(true);
    expect(record.frames[1].blocks[0]).toMatchObject({ kind: 'image', src: '도판/통째.png', frame: 13 });
  });

  test("필름이 없는 '전산' 문서는 도판을 도판 블록으로 둔다", () => {
    const { data } = one(digitalDoc(['![임시 캡션](도판/임시.png)']));
    expect(bare(data.records[0].digital)).toEqual([{ kind: 'image', src: '도판/임시.png', caption: '임시 캡션' }]);
    expect(data.records[0].frames).toEqual([]);
  });

  test("결재란은 '[필적·날인 생략]'", () => {
    const { data } = one(filmDoc(['@프레임 11', '::: 결재란', '담당 | 과장', '임 | █', '87.5.26 | 87.5.27', ':::']));
    expect(bare(data.records[0].digital)).toEqual([{ kind: 'notice', text: '[필적·날인 생략]' }]);
    expect(data.records[0].frames[0].blocks[0]).toMatchObject({ kind: 'approval',
      columns: [{ label: '담당', stamp: [t('임')], date: '87.5.26' },
        { label: '과장', stamp: [{ kind: 'redaction', count: 1 }], date: '87.5.27' }] });
  });

  test("별첨은 전산본에 '[별첨 — 원본 필름 NNNN 참조]', 필름 면에는 상자 그대로", () => {
    const { data } = one(filmDoc(['@프레임 12', '::: 별첨', '[ 임시 별첨 ]', '임시 둘째 줄', ':::']));
    expect(bare(data.records[0].digital)).toEqual([{ kind: 'notice', text: '[별첨 — 원본 필름 0012 참조]' }]);
    expect(data.records[0].frames[0].blocks[0]).toMatchObject({ kind: 'attachment',
      parts: [t('[ 임시 별첨 ]\n임시 둘째 줄')] });
  });

  test("필름이 없는 '전산' 문서의 별첨은 '[별첨 — 본 전산본 미수록]'", () => {
    const { data } = one(digitalDoc(['::: 별첨', '임시', ':::']));
    expect(bare(data.records[0].digital)).toEqual([{ kind: 'notice', text: '[별첨 — 본 전산본 미수록]' }]);
  });

  test('가림·비침 가림은 전산본에 글자 수만큼 █, 필름 테이프 count도 같다', () => {
    const { data } = one(filmDoc(['@프레임 11', '{가림: 임시}와 {가림 비침=9: 임시}']));
    const record = data.records[0];
    expect(bare(record.digital)).toEqual([{ kind: 'paragraph', parts: [
      { kind: 'redaction', count: 2 }, t('와 '), { kind: 'redaction', count: 2 }] }]);
    const parts = partsOf(record.frames[0].blocks[0]);
    expect(parts[0]).toEqual({ kind: 'tape', count: 2 });
    expect(parts[2]).toMatchObject({ kind: 'tape', count: 2, brightness: 9 });
  });

  test('전산입력 뒤에만 빠진 프레임 → "이후는", 앞에도 빠지면 "그 외는", 다 들어가면 없음', () => {
    const body = ['@프레임 11', '하나 임시', '', '@프레임 12', '둘 임시', '', '@프레임 13', '셋 임시',
      '', '@프레임 14', '넷 임시'];
    const after = one(filmDoc(body, { 전산입력: '11-13' })).data.records[0].digital;
    expect(bare(after)).toEqual([
      { kind: 'paragraph', parts: [t('하나 임시')] }, { kind: 'paragraph', parts: [t('둘 임시')] },
      { kind: 'paragraph', parts: [t('셋 임시')] },
      { kind: 'notice', text: '※ 본 기록은 0011–0013만 전산 입력됨. 이후는 원본 필름 참조.' },
    ]);
    const before = one(filmDoc(body, { 전산입력: '12-15' })).data.records[0].digital;
    expect(notices(before)).toEqual(['※ 본 기록은 0012–0015만 전산 입력됨. 그 외는 원본 필름 참조.']);
    expect(JSON.stringify(before)).not.toContain('하나 임시');
    expect(notices(one(filmDoc(body)).data.records[0].digital)).toEqual([]);
  });

  test("'필름 전용'은 전산본 배열이 비어 있다", () => {
    const { data } = one(filmDoc(['@프레임 11', '본문 임시'], { 보존: '필름 전용', 전산입력: '' }));
    expect(data.records[0].digital).toEqual([]);
    expect(data.records[0].frames).toHaveLength(1);
  });

  test('전산만 블록은 전산에만 있다', () => {
    const { data } = one(filmDoc(['@프레임 11', '::: 전산만', '전산 임시', ':::']));
    expect(bare(data.records[0].digital)).toEqual([{ kind: 'paragraph', parts: [t('전산 임시')] }]);
    expect(data.records[0].frames[0].blocks).toEqual([]);
  });

  test('표지: 장 제목 "표지" + 작성 · 등록 연월 · 부제(없는 칸 생략) + 결재란 표기', () => {
    const full = one(filmDoc(['@프레임 11 표지', '# 임시 표제', '한자: 臨時', '부제: 임시 부제', '작성: 임시부',
      '', '::: 결재란', '담당', '임', '87.5.26', ':::'])).data.records[0];
    expect(full.digital[0]).toMatchObject({ kind: 'chapter', parts: [t('표지')], roman: null, frame: 11 });
    expect(bare(full.digital.slice(1))).toEqual([
      { kind: 'paragraph', parts: [t('임시부 · 1987. 3. · 임시 부제')] },
      { kind: 'notice', text: '[필적·날인 생략]' },
    ]);
    expect(JSON.stringify(full.digital)).not.toContain('임시 표제');
    expect(full.frames[0].cover).toEqual({ 한자: [t('臨時')], 부제: [t('임시 부제')], 작성: [t('임시부')] });
    const partial = one(filmDoc(['@프레임 11 표지', '# 임시 표제', '부제: 임시 부제'])).data.records[0];
    expect(bare(partial.digital.slice(1))).toEqual([{ kind: 'paragraph', parts: [t('1987. 3. · 임시 부제')] }]);
  });

  test('제목(#)은 전산본 어디에도 없다(필름 문서·전산 문서 모두), 필름 면에는 있다', () => {
    const film = one(filmDoc(['@프레임 11', '# 본문 제목임시', '본문 임시'])).data.records[0];
    expect(bare(film.digital)).toEqual([{ kind: 'paragraph', parts: [t('본문 임시')] }]);
    expect(film.frames[0].blocks[0]).toMatchObject({ kind: 'title', parts: [t('본문 제목임시')] });
    const digital = one(digitalDoc(['# 전산 제목임시', '본문 임시'])).data.records[0];
    expect(bare(digital.digital)).toEqual([{ kind: 'paragraph', parts: [t('본문 임시')] }]);
  });

  test('필름 문서의 장 제목에는 원본 프레임 번호가 붙는다', () => {
    const { data } = one(filmDoc(['@프레임 12', '## Ⅱ. 임시 장']));
    expect(data.records[0].digital[0]).toMatchObject({ kind: 'chapter', roman: 2, frame: 12 });
    expect(data.records[0].frames[0].blocks[0]).not.toHaveProperty('frame');
  });

  test('표 칸 안의 판 차이와 굵게 안의 검열은 각 판으로 풀린다', () => {
    const { data } = one(filmDoc(['@프레임 11', '| 가 | 나 |', '|---|---|',
      '| {전산: 전 | 필름: 필} | **굵 ██** |']));
    const digital = data.records[0].digital[0] as Extract<Block, { kind: 'table' }>;
    const film = data.records[0].frames[0].blocks[0] as Extract<Block, { kind: 'table' }>;
    expect(digital.rows[1]).toEqual([[t('전')], [{ kind: 'bold', parts: [t('굵 '), { kind: 'redaction', count: 2 }] }]]);
    expect(film.rows[1][0]).toEqual([t('필')]);
  });
});

/** 임시 입력 묶음: 막힌 테이프, 비침, 음화 메모, 미색인, 광도, 연출. */
const hiddenBundle = (brightness = '40 | 3') => ({
  '기록/임시.md': filmDoc(['@프레임 11', '앞 {가림: 막힘글자임시} 가운데 {가림 비침=4: 비침글자임시} 끝',
    '!메모 왼쪽아래 음화 | 음화글자임시']),
  '릴/임시.md': reelDoc(['## 색인', '1-10 | DOC-T9 | 검열', '11-15 | DOC-T6', '', '## 미색인 30',
    '미색인글자임시 {가림 비침=2: 미색인비침임시}', '!메모 오른쪽위 음화 | 미색인음화임시', '![임시](도판/미색인.png)',
    '', '## 가림판 아래 광도', brightness]),
  '연출/임시.md': ['---', '연출: 임시연출이름', '---', '계기: DOC-T6 끝까지 읽음', '연출:',
    '- 전산본 바꾸기: DOC-T6 | "가운데" → "임시바뀜"'].join('\n'),
});

describe('공개·보호 분리', () => {
  const ref = (key: string): ProtectedRef => ({ 보호: key });
  const lookup = (store: ProtectedStore, r: ProtectedRef | undefined) => (r ? store[r.보호] : undefined);

  test('비침·음화·미색인은 보호 자리와 보호값이 이어지고, 막힌 테이프 글자는 어디에도 없다', () => {
    const { data, protected: store } = split(hiddenBundle());
    const publicText = JSON.stringify(data);
    const storeText = JSON.stringify(store);
    for (const secret of ['비침글자임시', '음화글자임시', '미색인글자임시', '미색인비침임시', '미색인음화임시',
      '도판/미색인.png', '임시연출이름', '임시바뀜']) {
      expect(publicText).not.toContain(secret);
    }
    expect(publicText).not.toContain('막힘글자임시');
    expect(storeText).not.toContain('막힘글자임시');
    expect(data).not.toHaveProperty('events');

    const film = data.records[0].frames[0].blocks;
    const tape = partsOf(film[0])[3];
    expect(tape).toEqual({ kind: 'tape', count: 6, brightness: 4, width: 6, hidden: ref('p000001') });
    expect(store.p000001).toEqual({ kind: 'tape', text: '비침글자임시' });
    expect(film[1]).toEqual({ kind: 'protected', hidden: ref('p000002'), source: { file: '기록/임시.md', line: 15 } });
    expect(store.p000002).toEqual({ kind: 'negativeMemo', position: '왼쪽아래', parts: [t('음화글자임시')],
      source: { file: '기록/임시.md', line: 15 } });

    const frame30 = data.reels[0].frames.find((f) => f.number === 30)!;
    expect(Object.keys(frame30).sort()).toEqual(['hidden', 'number', 'status']);
    expect(frame30.status).toBe('미색인');
    const unindexed = lookup(store, frame30.hidden);
    expect(unindexed).toMatchObject({ kind: 'unindexed', reel: 'R-0006', frame: { number: 30 } });
    const inner = JSON.stringify(unindexed);
    expect(inner).toContain('미색인글자임시');
    expect(inner).toContain('도판/미색인.png');
    expect(inner).not.toContain('미색인비침임시'); // 미색인 안의 비침·음화도 따로 보호된다
    expect(Object.values(store)).toContainEqual({ kind: 'tape', text: '미색인비침임시' });
    expect(Object.values(store)).toContainEqual(expect.objectContaining({ kind: 'negativeMemo',
      parts: [t('미색인음화임시')] }));

    expect(Object.values(store)).toContainEqual({ kind: 'brightness', reel: 'R-0006', frame: 40, value: 3 });
    const event = Object.values(store).find((v) => v.kind === 'event');
    expect(event).toMatchObject({ kind: 'event', event: { id: '임시연출이름',
      actions: [{ replacement: { from: '가운데', to: '임시바뀜' } }] } });
    expect(Object.keys(store).every((k) => /^p\d{6}$/u.test(k))).toBe(true);
  });

  test('릴 상태: 검열 색인은 가림판(문서번호 없음), 색인은 문서번호, 나머지는 미색인', () => {
    const { data } = split(hiddenBundle());
    const reel = data.reels[0];
    expect(reel.frames).toHaveLength(100);
    expect(reel.frames[0]).toEqual({ number: 1, status: '가림판' });
    expect(reel.frames[10]).toEqual({ number: 11, status: '색인', documentId: 'DOC-T6' });
    expect(reel.frames[39]).toEqual({ number: 40, status: '미색인' });
    expect(JSON.stringify(data)).not.toContain('DOC-T9');
  });

  test('광도의 유무·값은 공개 릴에 영향을 주지 않는다', () => {
    const a = split(hiddenBundle('40 | 3'));
    const b = split(hiddenBundle('5 | 8'));
    const c = split(hiddenBundle(''));
    expect(b.data.reels).toEqual(a.data.reels);
    expect(c.data.reels).toEqual(a.data.reels);
    expect(Object.values(b.protected)).toContainEqual({ kind: 'brightness', reel: 'R-0006', frame: 5, value: 8 });
  });

  test('같은 입력은 같은 데이터·식별자, 열거 순서를 바꿔도 같다', () => {
    const first = split(hiddenBundle());
    expect(split(hiddenBundle())).toEqual(first);
    const files = { ...hiddenBundle(), '기록/가임시.md': filmDoc(['@프레임 20', '{가림 비침=1: 다른임시}'],
      { 문서번호: 'DOC-T5', 프레임: '20-20', 전산입력: '20-20' }) };
    const reversed = project(files);
    reversed.records.reverse();
    expect(splitProject(reversed, 'preview')).toEqual(splitProject(project(files), 'preview'));
    // '기록/가임시.md'가 파일 순서로 먼저이므로 그 비침이 첫 번호를 받는다.
    expect(splitProject(reversed, 'preview').protected.p000001).toEqual({ kind: 'tape', text: '다른임시' });
  });

  test('미색인 안의 보호 조각 수는 공개 번호를 밀지 않는다(공개 번호는 p000001부터 이어진다)', () => {
    const files = (tapes: number) => ({
      '기록/임시.md': filmDoc(['@프레임 11', '{가림 비침=1: 앞기록임시}']),
      '릴/가.md': reelDoc(['## 색인', '11-15 | DOC-T6', '', '## 미색인 30', '미색인글자임시',
        ...Array.from({ length: tapes }, (_, i) => `{가림 비침=1: 미색인비침${i}임시}`)]),
      '릴/나.md': reelDoc(['## 미색인 5', '다른미색인임시']).replace('릴: R-0006', '릴: R-0007'),
      // '마…'는 '릴/' 뒤에 오는 파일이다. 릴을 지난 뒤의 기록 번호도 숨은 조각 수에 따라 바뀌지 않아야 한다.
      '마기록/뒤.md': filmDoc(['@프레임 11', '{가림 비침=1: 뒤기록임시}'],
        { 문서번호: 'DOC-T5', 릴: 'R-0007', 프레임: '11-11', 전산입력: '11-11' }),
    });
    const many = split(files(3));
    const none = split(files(0));
    expect(many.data).toEqual(none.data);
    const publicRefs = [...JSON.stringify(many.data).matchAll(/"보호":"(p\d+)"/gu)].map((m) => m[1]).sort();
    expect(publicRefs).toEqual(['p000001', 'p000002', 'p000003', 'p000004']);
    expect(many.protected.p000004).toEqual({ kind: 'tape', text: '뒤기록임시' });
    expect(Object.keys(many.protected)).toHaveLength(4 + 3);
    expect(Object.values(many.protected)).toContainEqual({ kind: 'tape', text: '미색인비침2임시' });
  });

  test('공개 모드는 _예시와 초안을 두 출력에서 모두 뺀다', () => {
    const files = {
      '_예시/임시.md': filmDoc(['@프레임 11', '{가림 비침=1: 예시글자임시}']),
      '기록/초안.md': filmDoc(['@프레임 11', '{가림 비침=1: 초안글자임시}'], { 문서번호: 'DOC-T8', 상태: '초안' }),
      '기록/공개.md': digitalDoc(['공개글자임시']),
    };
    const published = split(files, 'publish');
    expect(published.data.records.map((r) => r.meta.id)).toEqual(['DOC-T7']);
    const all = JSON.stringify(published);
    expect(all).not.toContain('예시글자임시');
    expect(all).not.toContain('초안글자임시');
    expect(split(files, 'preview').data.records).toHaveLength(3);
  });
});

test('비치는 테이프의 글자 자리 폭은 영문·숫자 0.6em, 한글 1em으로 어림하고 글자는 넣지 않는다', () => {
  const { data } = one(filmDoc(['@프레임 11', '임시 {가림 비침=9: 2214} {가림 비침=3: 임시값} {가림 비침=1: 임시A12}']));
  const tapes = partsOf(data.records[0].frames[0].blocks[0]).filter((p) => p.kind === 'tape');
  expect(tapes.map((p) => (p.kind === 'tape' ? p.width : undefined))).toEqual([2.4, 3, 3.8]);
  const publicText = JSON.stringify(data);
  for (const secret of ['2214', '임시값', '임시A12']) expect(publicText).not.toContain(secret);
});
