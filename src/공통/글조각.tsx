import { Fragment } from 'react';
import type { Inline } from './문서데이터.ts';

// 글 조각: 굵게·가림·막힌 테이프. 문단 안의 \n은 <br/>로 유지한다.
// 보호 ref(hidden)의 식별자는 화면에 내지 않는다.
export function InlineText({ parts }: { parts: Inline[] }) {
  return <>{parts.map((part, i) => <Piece key={i} part={part} />)}</>;
}

function Piece({ part }: { part: Inline }) {
  if (part.kind === 'text') {
    const lines = part.text.split('\n');
    return <>{lines.map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>)}</>;
  }
  if (part.kind === 'bold') return <b><InlineText parts={part.parts} /></b>;
  return <span className="r">{'█'.repeat(part.count)}</span>;
}

