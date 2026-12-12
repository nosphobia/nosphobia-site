// 설정.yaml — 인트라넷 메뉴 트리(번호 · 이름 · 페이지 · 공개 상태). 편람 원고의 공개 상태도 여기서 정한다(명세 2-1).
import { isMap, isNode, isScalar, isSeq } from 'yaml';
import type { Node, YAMLMap } from 'yaml';
import type { Diagnostic, 메뉴항목 } from '../../src/공통/문서데이터.ts';
import type { ParseResult, SourceFile } from './구문.ts';
import { parseYaml } from './입력.ts';

export type 설정 = { 메뉴: 메뉴항목[] };

const 페이지값 = ['본문', '목록', '없음'] as const;
const 공개값 = ['열람', '권한 없음', '비공개'] as const;
const 해제값 = ['교육 이수', '불가'] as const;
const 칸들 = ['번호', '이름', '페이지', '공개', '해제', '읽기전용', '아래'];

export function 설정읽기(file: SourceFile): ParseResult<설정> {
  const text = (file.text.charCodeAt(0) === 0xfeff ? file.text.slice(1) : file.text).replace(/\r\n?/g, '\n');
  const { doc, lineAt, diagnostics } = parseYaml(text, file.path, 0);
  if (diagnostics.length > 0) return { diagnostics };
  const problems: Diagnostic[] = [];
  const bad = (node: Node | null | undefined, message: string) => problems.push({ severity: '오류', code: 'CONFIG_FIELD_INVALID',
    source: { file: file.path, line: node?.range ? lineAt(node.range[0]) : 1 }, message });
  if (!isMap(doc.contents) || !isSeq(doc.contents.get('메뉴', true))) {
    bad(isNode(doc.contents) ? doc.contents : null, "설정에는 '메뉴:' 목록이 있어야 합니다");
    return { diagnostics: problems };
  }

  const 항목읽기 = (node: unknown): 메뉴항목 | undefined => {
    if (!isMap(node)) { bad(isNode(node) ? node : null, '메뉴 항목은 "키: 값" 묶음이어야 합니다'); return undefined; }
    const map = node as YAMLMap;
    const keyNode = (key: string) => map.items.find((p) => isScalar(p.key) && p.key.value === key)?.key as Node | undefined;
    const value = (key: string) => { const v = map.get(key, true); return isNode(v) ? v.toJSON() : undefined; };
    for (const pair of map.items) {
      const key = isScalar(pair.key) ? String(pair.key.value) : '';
      if (!칸들.includes(key)) bad(pair.key as Node, `메뉴 항목에 모르는 칸이 있습니다: '${key}'`);
    }
    const 번호 = value('번호'), 이름 = value('이름'), 페이지 = value('페이지');
    const 번호글 = typeof 번호 === 'number' ? String(번호) : 번호;
    if (typeof 번호글 !== 'string' || !/^\d+(-\d+)*$/u.test(번호글)) { bad(keyNode('번호') ?? map, `메뉴 번호가 없거나 꼴이 틀립니다: '${번호 ?? ''}'`); return undefined; }
    if (typeof 이름 !== 'string' || 이름.trim() === '') { bad(keyNode('이름') ?? map, `메뉴 ${번호글}에 '이름'이 없습니다`); return undefined; }
    if (!페이지값.includes(페이지)) { bad(keyNode('페이지') ?? map, `메뉴 ${번호글}의 '페이지'는 ${페이지값.join(' · ')} 가운데 하나여야 합니다: '${페이지 ?? ''}'`); return undefined; }
    const 항목: 메뉴항목 = { 번호: 번호글, 이름, 페이지 };
    const 공개 = value('공개'), 해제 = value('해제'), 읽기전용 = value('읽기전용');
    if (공개 !== undefined) {
      if (공개값.includes(공개)) 항목.공개 = 공개; else bad(keyNode('공개'), `메뉴 ${번호글}의 '공개'는 ${공개값.join(' · ')} 가운데 하나여야 합니다: '${공개}'`);
    }
    if (해제 !== undefined) {
      if (해제값.includes(해제)) 항목.해제 = 해제; else bad(keyNode('해제'), `메뉴 ${번호글}의 '해제'는 ${해제값.join(' · ')} 가운데 하나여야 합니다: '${해제}'`);
    }
    if (읽기전용 !== undefined) {
      if (읽기전용 === '예' || 읽기전용 === true) 항목.읽기전용 = true; else bad(keyNode('읽기전용'), `메뉴 ${번호글}의 '읽기전용'은 '예'만 적습니다`);
    }
    const 아래 = map.get('아래', true);
    if (아래 !== undefined) {
      if (!isSeq(아래)) bad(keyNode('아래'), `메뉴 ${번호글}의 '아래'는 목록이어야 합니다`);
      else 항목.아래 = 아래.items.map(항목읽기).filter((m): m is 메뉴항목 => m !== undefined);
    }
    return 항목;
  };

  const 목록 = doc.contents.get('메뉴', true);
  const 메뉴 = (isSeq(목록) ? 목록.items : []).map(항목읽기).filter((m): m is 메뉴항목 => m !== undefined);
  if (problems.length > 0) return { diagnostics: problems };
  return { value: { 메뉴 }, diagnostics: [] };
}

/** 번호로 메뉴 항목을 찾는다. 조상은 맨 위부터. */
export function 메뉴찾기(메뉴: 메뉴항목[], 번호: string): { 항목: 메뉴항목; 조상: 메뉴항목[] } | undefined {
  for (const m of 메뉴) {
    if (m.번호 === 번호) return { 항목: m, 조상: [] };
    const 아래 = m.아래 ? 메뉴찾기(m.아래, 번호) : undefined;
    if (아래) return { 항목: 아래.항목, 조상: [m, ...아래.조상] };
  }
  return undefined;
}
