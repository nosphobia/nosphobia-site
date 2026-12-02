import { useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Block, Frame, Inline, ProtectedStore } from '../../src/공통/문서데이터.ts';
import { memoPositions } from '../../src/열람기/양식/3prime/블록.tsx';
import { watchPaper } from './넘침.ts';

// 미리보기 전용 보호 내용 오버레이. 기본 양식에는 store를 넘기지 않고, 프레임 위에 절대 배치로 겹친다.
// 부모(.preview-frame)는 position:relative이고 크기가 종이와 같다.

function tapeIds(parts: Inline[], into: string[]) {
  for (const part of parts) {
    if (part.kind === 'tape' && part.hidden) into.push(part.hidden.보호);
    else if (part.kind === 'bold') tapeIds(part.parts, into);
  }
}

function blockParts(block: Block): Inline[][] {
  switch (block.kind) {
    case 'title': case 'subheading': case 'paragraph': case 'note': case 'chapter': case 'item': case 'memo':
    case 'attachment':
      return [block.parts];
    case 'table': return block.rows.flat();
    case 'approval': return block.columns.map((c) => c.stamp);
    default: return [];
  }
}

const plain = (parts: Inline[]): string =>
  parts.map((p) => (p.kind === 'text' ? p.text : p.kind === 'bold' ? plain(p.parts) : '█'.repeat(p.count))).join('');

export function HiddenContents({ frame, store, visible }: { frame: Frame; store: ProtectedStore; visible: boolean }) {
  const layer = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<Record<string, CSSProperties>>({});

  const ids: string[] = [];
  for (const block of frame.blocks) for (const parts of blockParts(block)) tapeIds(parts, ids);
  for (const parts of Object.values(frame.cover)) tapeIds(parts, ids);
  const tapes = ids.flatMap((id) => {
    const value = store[id];
    return value?.kind === 'tape' ? [{ id, text: value.text }] : [];
  });
  const memos = frame.blocks.flatMap((block) => {
    if (block.kind !== 'protected') return [];
    const value = store[block.hidden.보호];
    return value?.kind === 'negativeMemo' ? [{ id: block.hidden.보호, value }] : [];
  });
  const empty = tapes.length === 0 && memos.length === 0;

  // 비침 글자는 같은 data-protected 자리의 테이프 위에 놓는다.
  useLayoutEffect(() => {
    const element = layer.current;
    const host = element?.parentElement;
    const paper = host?.querySelector<HTMLElement>('.paper');
    if (!visible || !element || !host || !paper) return undefined;
    return watchPaper(paper, () => {
      const origin = element.getBoundingClientRect();
      const next: Record<string, CSSProperties> = {};
      for (const mark of Array.from(host.querySelectorAll<HTMLElement>('[data-protected]'))) {
        const r = mark.getBoundingClientRect();
        next[mark.dataset.protected!] = { left: r.left - origin.left, top: r.top - origin.top,
          minWidth: r.width, height: r.height };
      }
      setBoxes(next);
    });
  }, [visible, frame, empty]);

  if (!visible || empty) return null;
  return (
    <div ref={layer} className="preview-hidden-layer" aria-label="숨은 내용">
      {tapes.map(({ id, text }) => (
        <span key={id} className="preview-hidden preview-hidden-tape" style={boxes[id]}>{text}</span>
      ))}
      {memos.map(({ id, value }) => (
        <div key={id} className="preview-hidden preview-hidden-memo" style={memoPositions[value.position]}>
          {plain(value.parts)}
        </div>
      ))}
    </div>
  );
}
