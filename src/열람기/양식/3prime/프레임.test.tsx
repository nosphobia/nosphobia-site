import { readFile } from 'node:fs/promises';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { readSources } from '../../../../tools/변환/입력.ts';
import { compileProject } from '../../../../tools/변환/변환.ts';
import type { Block, Frame, Inline, RecordData } from '../../../공통/문서데이터.ts';
import { FilmFrame } from './프레임.tsx';
import { memoPositions } from './블록.tsx';

// 임시 시험 자료
const src = { file: '임시.md', line: 10 };
const t = (text: string): Inline => ({ kind: 'text', text });
const body = (blocks: Block[], number = 2335): Frame =>
  ({ number, kind: '본문', source: src, cover: {}, blocks });
const recordOf = (frames: Frame[], over: Partial<RecordData['meta']> = {}): RecordData => ({
  meta: { id: 'TMP-1', title: '임시 시험 자료', category: '본국 안내',
    registeredAt: '1987-03-02', pattern: '본문형', preservation: '전산+필름', reel: 'R-TMP',
    frames: [2333, 2339], transcribed: [2333, 2337], window: [2307, 2366], form: '3prime',
    start: { view: '프레임', frame: 2333 }, related: [], ...over },
  source: src, digital: [], frames,
});
const render = (frame: Frame, record?: RecordData, assetUrls: Record<string, string> = {}) =>
  renderToStaticMarkup(<FilmFrame record={record} reelId="R-TMP" frame={frame} assetUrls={assetUrls} />);

test('장 장식은 순서가 아니라 원고의 Ⅳ를 따른다', () => {
  const frame: Frame = { number: 2335, kind: '본문', source: { file: '임시.md', line: 10 },
    cover: {}, blocks: [{ kind: 'chapter', parts: [{ kind: 'text', text: 'Ⅳ. 임시 시험 자료' }],
      roman: 4, source: { file: '임시.md', line: 11 } }] };
  const record: RecordData = { meta: { id: 'TMP-1', title: '임시 시험 자료', category: '본국 안내',
    registeredAt: '1987-03-02', pattern: '본문형', preservation: '전산+필름', reel: 'R-TMP',
    frames: [2333, 2339], transcribed: [2333, 2337], window: [2307, 2366], form: '3prime',
    start: { view: '프레임', frame: 2333 }, related: [] }, source: frame.source, digital: [], frames: [frame] };
  const html = renderToStaticMarkup(<FilmFrame record={record} reelId="R-TMP" frame={frame} assetUrls={{}} />);
  expect(html).toContain('<h2 class="ch"><small>第 四 章</small>Ⅳ. 임시 시험 자료</h2>');
  expect(html).toContain('class="hole a"');
  expect(html).toContain('class="cls t"');
  expect(html).toContain('class="pno"');
  expect(html).not.toContain('filter:');
  for (const [roman, title, decoration] of [
    [11, 'Ⅺ. 임시 시험 자료', '第 十 一 章'],
    [12, 'Ⅻ. 임시 시험 자료', '第 十 二 章'],
  ] as const) {
    const higherFrame: Frame = { ...frame, blocks: [{ kind: 'chapter', roman,
      parts: [{ kind: 'text', text: title }], source: frame.source }] };
    const higherHtml = renderToStaticMarkup(
      <FilmFrame record={record} reelId="R-TMP" frame={higherFrame} assetUrls={{}} />);
    expect(higherHtml).toContain(`<h2 class="ch"><small>${decoration}</small>${title}</h2>`);
  }
});

describe('본문 프레임', () => {
  test('원판 본문 틀: 릴·프레임 표지, 구멍, 對外秘, 쪽번호', () => {
    const frame = body([], 2335);
    const html = render(frame, recordOf([frame]));
    expect(html).toBe(
      '<div class="mf-wrap"><div class="mf-frame" id="frame-2335" data-frame="2335">'
      + '<span class="f-mark tl">R-TMP</span><span class="f-mark tr">2335</span>'
      + '<div class="paper"><span class="hole a" aria-hidden="true"></span><span class="hole b" aria-hidden="true"></span>'
      + '<span class="cls t">對外秘</span><div class="pno">- 3 -</div><span class="cls b">對外秘</span></div>'
      + '<span class="f-blip"></span><span class="f-mark bl">▸ 2335 · 24×</span></div></div>');
  });

  test('장 번호가 없으면 small 장식이 없다', () => {
    const html = render(body([{ kind: 'chapter', parts: [t('임시 시험 자료')], roman: null, source: src }]));
    expect(html).toContain('<h2 class="ch">임시 시험 자료</h2>');
    expect(html).not.toContain('<small>');
  });

  test('소제목·문단·항목·표·주석·끝 표기는 원판 마크업을 쓴다', () => {
    const html = render(body([
      { kind: 'subheading', parts: [t('1. 임시')], source: src },
      { kind: 'paragraph', parts: [{ kind: 'bold', parts: [t('굵게')] }, t('가\n나')], source: src },
      { kind: 'item', label: '가.', parts: [t('항목')], source: src },
      { kind: 'table', rows: [[[t('머리1')], [t('머리2')]], [[t('칸1')], [t('칸2')]]], source: src },
      { kind: 'note', parts: [t('주석')], source: src },
      { kind: 'end', source: src },
    ]));
    expect(html).toContain('<div class="h2">1. 임시</div>');
    expect(html).toContain('<p class="ind"><strong>굵게</strong>가<br/>나</p>');
    expect(html).toContain('<div class="li"><span>가.</span><span>항목</span></div>');
    expect(html).toContain('<table class="rt"><tbody><tr><th style="width:calc(4em + 20px)">머리1</th><th>머리2</th></tr>'
      + '<tr><td>칸1</td><td>칸2</td></tr></tbody></table>');
    expect(html).toContain('<div class="note"><span>※</span><span>주석</span></div>');
    expect(html).toContain('<div class="end">끝.</div>');
  });

  test('검열·막힌 테이프는 count만큼 폭, 비치는 테이프는 RW1 .tp로 글자 자리 폭을 갖고 아래 글자를 담지 않는다', () => {
    const html = render(body([{ kind: 'paragraph', source: src, parts: [
      { kind: 'redaction', count: 2 },
      { kind: 'tape', count: 4 },
      { kind: 'tape', count: 3, brightness: 9, width: 2.6, hidden: { 보호: 'p000001' } },
    ] }]));
    expect(html).toContain('<span class="mk" aria-label="가림" style="width:2em"></span>');
    expect(html).toContain('<span class="mk" aria-label="가림" style="width:4em"></span>');
    expect(html).toContain('<span class="tp" aria-label="가림" data-protected="p000001">'
      + '<span class="tu" style="display:inline-block;width:2.6em"></span><span class="tc"></span></span>');
    expect(html).not.toContain('class="r"');
    expect(html).not.toContain('█');
  });

  test('네 일반 메모 위치는 원판 여백값을 한 곳에서 쓴다', () => {
    expect(memoPositions).toEqual({
      오른쪽아래: { right: '64px', bottom: '150px' },
      왼쪽아래: { left: '64px', bottom: '150px' },
      오른쪽위: { right: '64px', top: '150px' },
      왼쪽위: { left: '64px', top: '150px' },
    });
    const html = render(body([
      { kind: 'memo', position: '오른쪽아래', parts: [t('임시\n메모')], source: src },
      { kind: 'memo', position: '왼쪽위', parts: [t('임시')], source: src },
    ]));
    expect(html).toContain('<div class="pen" style="right:64px;bottom:150px">임시<br/>메모</div>');
    expect(html).toContain('<div class="pen" style="left:64px;top:150px">임시</div>');
  });

  test('보호 자리는 양식이 아무것도 그리지 않는다', () => {
    const plain = render(body([]));
    const html = render(body([{ kind: 'protected', hidden: { 보호: 'p000002' }, source: src }]));
    expect(html).toBe(plain);
  });

  test('본문 도판은 figure, 통째 이미지는 구멍·보안 표시·쪽번호 없이 종이 한 장', () => {
    const urls = { '도판/0034.png': '/a/0034.png', '도판/2340.png': '/a/2340.png' };
    const withFigure = body([{ kind: 'image', src: '도판/0034.png', caption: '임시 캡션', source: src }]);
    const figureHtml = render(withFigure, recordOf([withFigure]), urls);
    expect(figureHtml).toContain('<figure class="image-block"><img src="/a/0034.png" alt="임시 캡션"/>'
      + '<figcaption>임시 캡션</figcaption></figure>');
    expect(figureHtml).toContain('class="hole a"');

    const full: Frame = { number: 2336, kind: '도판', fullImage: true, source: src, cover: {},
      blocks: [{ kind: 'image', src: '도판/2340.png', caption: '', source: src }] };
    const fullHtml = render(full, recordOf([full]), urls);
    expect(fullHtml).toContain('<div class="paper full-image"><img src="/a/2340.png" alt="원본 프레임 2336"/></div>');
    expect(fullHtml).toContain('<span class="f-mark tl">R-TMP</span>');
    expect(fullHtml).toContain('<span class="f-blip"></span>');
    for (const absent of ['hole', 'cls', 'pno', 'figure']) expect(fullHtml).not.toContain(absent);
  });

  test('데이터 말소는 아래 글자 없는 임시 블록 테이프로 그린다', () => {
    const html = render(body([{ kind: 'deletion', source: src }]));
    expect(html).toContain('<span class="cls t">對外秘</span>'
      + '<div class="deletion-block"><span class="mk" aria-label="가림" style="width:100%"></span></div>');
  });

  test('본문 프레임의 결재란도 표지와 같은 .gy > table.t-gy 원판 마크업을 쓴다', () => {
    const html = render(body([{ kind: 'approval', source: src, columns: [
      { label: '담당', stamp: [{ kind: 'redaction', count: 1 }], date: '87.6.1' },
      { label: '국장', stamp: [t('局長')], date: '87.6.2' },
    ] }]));
    expect(html).toContain('<span class="cls t">對外秘</span><div class="gy"><table class="t-gy" aria-label="결재란"><tbody>'
      + '<tr><th rowSpan="2" class="side">결<br/>재</th><th>담당</th><th>국장</th></tr><tr>'
      + '<td><span class="gc"><span class="st-x" aria-label="날인 검열됨"><span class="st" aria-hidden="true">□</span></span>'
      + '<span class="gd">87.6.1</span></span></td>'
      + '<td><span class="gc"><span class="st sq">局長</span><span class="gd">87.6.2</span></span></td>'
      + '</tr></tbody></table></div>');
  });

  test('쪽번호는 문서 첫 프레임과 표지 유무를 따르고, 미색인에는 없다', () => {
    const cover: Frame = { number: 2333, kind: '표지', source: src, cover: {}, blocks: [] };
    const second = body([], 2334);
    expect(render(second, recordOf([cover, second]))).toContain('<div class="pno">- 1 -</div>');
    const first = body([], 2333);
    expect(render(first, recordOf([first]))).toContain('<div class="pno">- 1 -</div>');
    expect(render(second)).not.toContain('pno');
  });
});

describe('표지', () => {
  const approval: Block = { kind: 'approval', source: src, columns: [
    { label: '담당', stamp: [t('朴')], date: '87.5.26' },
    { label: '과장', stamp: [{ kind: 'redaction', count: 1 }], date: '87.5.27' },
    { label: '국장', stamp: [t('局長')], date: '87.5.28' },
  ] };

  test('표지 칸·결재 3행·검열 날인을 원판 순서로 그린다', () => {
    const frame: Frame = { number: 2333, kind: '표지', source: src,
      cover: { 한자: [t('臨時')], 부제: [t('임시 부제')], 작성: [t('임시 부서')] },
      blocks: [{ kind: 'title', parts: [t('임시 시험')], source: src }, approval] };
    const html = render(frame, recordOf([frame]));
    expect(html).toContain('<div class="paper cover"><span class="hole a" aria-hidden="true"></span>'
      + '<span class="hole b" aria-hidden="true"></span><div class="stamp-cls">對外秘</div><div class="gy">');
    expect(html).toContain('<table class="t-gy" aria-label="결재란"><tbody>'
      + '<tr><th rowSpan="2" class="side">결<br/>재</th><th>담당</th><th>과장</th><th>국장</th></tr><tr>'
      + '<td><span class="gc"><span class="st">朴</span><span class="gd">87.5.26</span></span></td>'
      + '<td><span class="gc"><span class="st-x" aria-label="날인 검열됨"><span class="st" aria-hidden="true">□</span></span>'
      + '<span class="gd">87.5.27</span></span></td>'
      + '<td><span class="gc"><span class="st sq">局長</span><span class="gd">87.5.28</span></span></td>'
      + '</tr></tbody></table>');
    expect(html).toContain('<svg class="crest" viewBox="0 0 64 64" fill="none" aria-hidden="true">');
    expect(html).toContain('</svg><h1>臨時</h1><div class="kr">임 시 시 험</div>'
      + '<div class="sub">― 임시 부제 ―</div><div class="yr">1987. 3.</div></div>');
    expect(html).toContain('<div class="bot"><div class="org">初像現象管理局</div><div class="dept">임 시 부 서</div>'
      + '<table class="meta" aria-label="문서 정보"><tbody><tr><th>문서번호</th><td>APMB-TMP-1</td></tr></tbody></table></div>'
      + '<span class="cls b">對外秘</span></div>');
    const order = ['stamp-cls', 'class="gy"', 'class="mid"', 'class="bot"', 'cls b'].map(s => html.indexOf(s));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html).not.toContain('pno');
    expect(html).not.toContain('cls t');
  });

  test('한자·결재란이 없으면 제목만 h1에 쓰고, 원판 임시 문구는 남지 않는다', () => {
    const frame: Frame = { number: 2333, kind: '표지', source: src, cover: {},
      blocks: [{ kind: 'title', parts: [t('다른 임시 문서')], source: src }] };
    const html = render(frame, recordOf([frame], { id: 'TMP-9', registeredAt: '1991-11-20' }));
    expect(html).toContain('<h1>다른 임시 문서</h1><div class="yr">1991. 11.</div>');
    // 문서번호 앞머리 APMB-는 양식이 붙이고, 원판의 임시 번호(DOC-1-1)는 남지 않는다.
    expect(html).toContain('<td>APMB-TMP-9</td>');
    for (const absent of ['class="kr"', 'class="sub"', 'class="gy"', 'class="dept"', 'class="copy"',
      'class="recv"', '本局槪要', '본 국 개 요', '기관 안내', '1987',
      '보 안 통 제 부', 'DOC-1-1', '보존기간', '영구', '배부', '접수']) {
      expect(html).not.toContain(absent);
    }
    // 기관명은 양식에 고정된 글자라 어느 표지에나 찍힌다.
    expect(html).toContain('<div class="bot"><div class="org">初像現象管理局</div><table class="meta"');
  });

  test('미색인 표지는 문서 정보를 만들어 넣지 않고 양식의 기관명만 찍는다', () => {
    const frame: Frame = { number: 2350, kind: '표지', source: src, cover: {}, blocks: [] };
    const html = render(frame);
    for (const absent of ['<h1>', 'class="yr"', 'class="meta"', 'class="dept"', 'pno']) expect(html).not.toContain(absent);
    expect(html).toContain('<div class="bot"><div class="org">初像現象管理局</div></div>');
    expect(html).toContain('<svg class="crest"');
  });

  test('표지의 일반 메모는 같은 .pen 마크업·위치로 cls b 앞에 그린다', () => {
    const frame: Frame = { number: 2333, kind: '표지', source: src, cover: {},
      blocks: [{ kind: 'memo', position: '왼쪽아래', parts: [t('임시\n메모')], source: src }] };
    const html = render(frame);
    expect(html).toContain('<div class="pen" style="left:64px;bottom:150px">임시<br/>메모</div>'
      + '<span class="cls b">對外秘</span></div>');
    expect(html).toContain('<div class="paper cover">');
  });
});

test('예시 원고의 필름 면은 필름 판을 쓰고 보호 내용을 담지 않는다', async () => {
  const result = compileProject(await readSources('content', true), 'preview');
  const record = result.data.records.find(r => r.meta.id === 'DOC-1-1')!;
  const html = record.frames.map(f => render(f, record)).join('');
  expect(html).toContain('설치되었다');
  expect(html).not.toContain('설립되었다');
  expect(html).not.toContain('기록보존과');
  expect(html).not.toContain('이 부서는 왜 지웠나');
  expect(html).toContain('<h2 class="ch"><small>第 二 章</small>Ⅱ. 조직</h2>');
  const frame2335 = render(record.frames.find(f => f.number === 2335)!, record);
  expect(frame2335).toContain('<div class="deletion-block"><span class="mk" aria-label="가림" style="width:100%"></span></div>');
});

describe('양식 CSS', () => {
  test('원판 부분은 F3mf에서 허용한 선언만 빼고 그대로 복사했다', async () => {
    const original = (await readFile('design/시안/원고변환/F3mf.dc.html', 'utf8')).replace(/\r\n/g, '\n').split('\n');
    const lines = (from: number, to: number) => original.slice(from - 1, to).join('\n');
    const cut = (text: string, piece: string) => {
      expect(text).toContain(piece);
      return text.replace(piece, '');
    };
    const wrap = cut(lines(95, 98), '\n--focus:.35px;');
    let paper = lines(121, 124);
    for (const piece of ['filter:blur(var(--focus)) contrast(1.06);', 'text-shadow:0 0 .5px rgba(0,0,0,.55);',
      'transform:rotate(-.35deg);']) paper = cut(paper, piece);
    paper = paper.replace('url(/_blob/0b250274e8f28c1ded252843877c60cb)', 'url(./자산/0b250274e8f28c1ded252843877c60cb.svg)');
    const expected = [wrap, lines(106, 110), paper, lines(131, 227)].join('\n');

    const css = (await readFile('src/열람기/양식/3prime/양식.css', 'utf8')).replace(/^﻿/, '').replace(/\r\n/g, '\n');
    const start = '/* ── 원판 부분 시작 ── */\n';
    const end = '\n/* ── 원판 부분 끝 ── */';
    expect(css.indexOf(start)).toBeGreaterThanOrEqual(0);
    const copied = css.slice(css.indexOf(start) + start.length, css.indexOf(end));
    expect(copied).toBe(expected);
    expect(copied).not.toContain('/_blob/');
    // 접합·임시 구역은 원판 부분 뒤에만 있다
    const rest = css.slice(css.indexOf(end) + end.length);
    expect(rest).toContain('.mf-wrap .mf-frame{position:relative;width:720px}');
    expect(rest).toContain('.mf-wrap .full-image > img{display:block;width:100%;height:100%;object-fit:contain}');
    expect(rest).toContain('.mf-wrap .deletion-block{margin:10px 0 12px}');
    expect(rest).toContain('.mf-wrap .deletion-block .mk{display:block;height:1.4em}');
    // 비치는 테이프 두 줄은 RW1 원판 774–775줄과 글자까지 같다(테이프 자체의 기울기는 양식 외형).
    const rw1 = (await readFile('design/시안/열람기/RW1.dc.html', 'utf8')).replace(/\r\n/g, '\n').split('\n');
    const tapeRules = rw1.slice(773, 775);
    expect(tapeRules[0]).toBe('.mf-wrap .tp{position:relative;display:inline-block}');
    for (const rule of tapeRules) expect(rest).toContain(rule);
    const withoutTape = tapeRules.reduce((s, rule) => s.replace(rule, ''), rest);
    expect(withoutTape).not.toMatch(/filter|text-shadow|transform|nth-child/);
  });

  test('종이 질감 SVG는 원판 자산과 같은 파일이다', async () => {
    for (const name of ['0b250274e8f28c1ded252843877c60cb.svg', '7be947db05f30332db5fc0c4825a0c25.svg']) {
      expect(await readFile(`src/열람기/양식/3prime/자산/${name}`)).toEqual(await readFile(`design/시안/자산/${name}`));
    }
  });
});

describe('표의 가운데 정렬 칸', () => {
  test('첫 칸은 원판 번호 칸 .c, 그 밖의 가운데 칸은 가운데 정렬·줄 꺾지 않음', () => {
    const frame: Frame = { number: 2336, kind: '본문', source: src, cover: {}, blocks: [{
      kind: 'table', center: [true, true, false], source: src,
      rows: [[[t('부호')], [t('구 분')], [t('관 할')]], [[t('GEO')], [t('지 역')], [t('임시')]]] }] };
    const html = render(frame);
    expect(html).toContain('<tr><th class="c">부호</th><th style="text-align:center;white-space:nowrap;width:calc(4em + 20px)">구 분</th><th>관 할</th></tr>');
    expect(html).toContain('<tr><td class="c">GEO</td><td style="text-align:center;white-space:nowrap">지 역</td><td>임시</td></tr>');
  });
});

describe('표 칸 폭', () => {
  const table = (center: boolean[] | undefined, ...rows: string[][]): Frame => body([{ kind: 'table', source: src,
    rows: rows.map((row) => row.map((cell) => [t(cell)])), ...(center ? { center } : {}) }]);

  test('가장 긴 칸을 뺀 칸은 두 번째로 긴 글이 한 줄에 드는 폭(+반 글자)을 머리 칸에 둔다', () => {
    const html = render(table([true, false, false], ['번호', '임 무', '세 부'],
      ['1', '가'.repeat(14), '나'.repeat(40)], ['2', '가'.repeat(10), '나'], ['3', '가'.repeat(12), '나']));
    // 번호 칸은 원판 .c 폭, 가장 긴 칸은 남는 폭이라 정하지 않는다.
    expect(html).toContain('<tr><th class="c">번호</th><th style="width:calc(12.5em + 20px)">임 무</th><th>세 부</th></tr>');
  });

  test('영문·숫자·공백은 0.6글자로 세고, 최소 4글자 폭을 둔다', () => {
    const html = render(table(undefined, ['머리', '본문'], ['AB 12', '나'.repeat(30)], ['가', '나']));
    expect(html).toContain('<th style="width:calc(4em + 20px)">머리</th>');
    // '가가 ABCDE' = 2 + 0.6 × 6 = 5.6글자(두 번째로 긴 글). 가장 긴 '가가가가가 AB'(6.8)는 꺾인다.
    const wide = render(table(undefined, ['머리', '본문'], ['가가 ABCDE', '나'.repeat(30)], ['가가가가가 AB', '나']));
    expect(wide).toContain('<th style="width:calc(6.1em + 20px)">머리</th>');
  });

  test('16글자를 넘는 칸은 폭을 정하지 않는다', () => {
    const html = render(table(undefined, ['머리', '본문'], ['가'.repeat(18), '나'.repeat(40)], ['가'.repeat(17), '나']));
    expect(html).toContain('<tr><th>머리</th><th>본문</th></tr>');
  });
});

test('별첨 자리는 원판 2337의 점선 상자 .fig에 줄마다 꺾어 적는다', () => {
  const html = render(body([{ kind: 'attachment', parts: [t('[ 임시 별첨 ]\n임시 둘째 줄')], source: src }]));
  expect(html).toContain('<div class="fig">[ 임시 별첨 ]<br/>임시 둘째 줄</div>');
});
