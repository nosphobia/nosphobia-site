import { Fragment } from 'react';
import type { CSSProperties } from 'react';
import type { Block, Inline, MemoPosition } from '../../../공통/문서데이터.ts';

// 손글씨 메모 위치. 원판 401줄의 오른쪽아래(right:64px; bottom:150px)를 기준으로 반대편은 같은 여백.
// 미리보기의 음화 메모 오버레이도 이 값을 읽는다.
export const memoPositions: Record<MemoPosition, CSSProperties> = {
  오른쪽아래: { right: '64px', bottom: '150px' },
  왼쪽아래: { left: '64px', bottom: '150px' },
  오른쪽위: { right: '64px', top: '150px' },
  왼쪽위: { left: '64px', top: '150px' },
};

// 필름용 글 조각. 검열(█)과 테이프는 모두 .mk 가림으로 그리고, 숨은 원문은 담지 않는다.
export function FilmInline({ parts }: { parts: Inline[] }) {
  return <>{parts.map((part, i) => <Piece key={i} part={part} />)}</>;
}

function Piece({ part }: { part: Inline }) {
  if (part.kind === 'text') {
    const lines = part.text.split('\n');
    return <>{lines.map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>)}</>;
  }
  if (part.kind === 'bold') return <strong><FilmInline parts={part.parts} /></strong>;
  if (part.kind === 'tape' && part.brightness !== undefined) {
    // 비치는 테이프: RW1 원판의 .tp(아래 글자 .tu + 덮개 .tc). 아래 글자는 넣지 않고 자리 폭만 둔다.
    return (
      <span className="tp" aria-label="가림" data-protected={part.hidden?.보호}>
        <span className="tu" style={{ display: 'inline-block', width: `${part.width ?? part.count}em` }} />
        <span className="tc" />
      </span>
    );
  }
  return (
    <span className="mk" aria-label="가림"
      data-protected={part.kind === 'tape' ? part.hidden?.보호 : undefined}
      style={{ width: `${part.count}em` }} />
  );
}

const plain = (parts: Inline[]): string =>
  parts.map((p) => (p.kind === 'text' ? p.text : p.kind === 'bold' ? plain(p.parts) : '█')).join('');

// 도장: █ = 검열된 날인, 두 글자 이상 = 네모 도장, 한 글자 = 둥근 도장.
function Stamp({ stamp }: { stamp: Inline[] }) {
  if (stamp.length === 1 && stamp[0].kind === 'redaction') {
    return <span className="st-x" aria-label="날인 검열됨"><span className="st" aria-hidden="true">□</span></span>;
  }
  const length = Array.from(plain(stamp)).length;
  if (length === 0) return null;
  return <span className={length >= 2 ? 'st sq' : 'st'}><FilmInline parts={stamp} /></span>;
}

// 결재란(원판 243–252줄). 표지와 본문 프레임이 같이 쓴다.
export function ApprovalTable({ block }: { block: Extract<Block, { kind: 'approval' }> }) {
  return (
    <div className="gy">
      <table className="t-gy" aria-label="결재란"><tbody>
        <tr><th rowSpan={2} className="side">결<br />재</th>{block.columns.map((c, i) => <th key={i}>{c.label}</th>)}</tr>
        <tr>
          {block.columns.map((c, i) => (
            <td key={i}><span className="gc"><Stamp stamp={c.stamp} /><span className="gd">{c.date}</span></span></td>
          ))}
        </tr>
      </tbody></table>
    </div>
  );
}

const CHAPTER_DIGITS =['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
// 원고에 적힌 로마 숫자(1–12) → 第 一 章 … 第 十 二 章
const chapterMark = (roman: number) =>
  `第 ${roman <= 10 ? CHAPTER_DIGITS[roman] : `十 ${CHAPTER_DIGITS[roman - 10]}`} 章`;

export function FilmBlock({ block, assetUrls }: { block: Block; assetUrls: Record<string, string> }) {
  switch (block.kind) {
    case 'chapter':
      return (
        <h2 className="ch">
          {block.roman !== null && <small>{chapterMark(block.roman)}</small>}
          <FilmInline parts={block.parts} />
        </h2>
      );
    case 'subheading': return <div className="h2"><FilmInline parts={block.parts} /></div>;
    case 'paragraph': return <p className="ind"><FilmInline parts={block.parts} /></p>;
    case 'item': return <div className="li"><span>{block.label}</span><span><FilmInline parts={block.parts} /></span></div>;
    case 'table': {
      const [head, ...rows] = block.rows;
      // 가운데 정렬 칸(`:---:`): 첫 칸이면 원판의 번호 칸 .c, 그 밖은 원판처럼 가운데 정렬하고 줄을 꺾지 않는다.
      const cellProps = (i: number) => !block.center?.[i] ? {}
        : i === 0 ? { className: 'c' } : { style: { textAlign: 'center', whiteSpace: 'nowrap' } as CSSProperties };
      return (
        <table className="rt"><tbody>
          {head && <tr>{head.map((cell, i) => <th key={i} {...cellProps(i)}><FilmInline parts={cell} /></th>)}</tr>}
          {rows.map((row, r) => <tr key={r}>{row.map((cell, i) => <td key={i} {...cellProps(i)}><FilmInline parts={cell} /></td>)}</tr>)}
        </tbody></table>
      );
    }
    case 'note': return <div className="note"><span>※</span><span><FilmInline parts={block.parts} /></span></div>;
    case 'end': return <div className="end">끝.</div>;
    case 'memo': return <div className="pen" style={memoPositions[block.position]}><FilmInline parts={block.parts} /></div>;
    case 'image':
      // 임시 필름 마크업: 원판에 본문 도판이 없다.
      return (
        <figure className="image-block">
          <img src={assetUrls[block.src]} alt={block.caption} />
          {block.caption && <figcaption>{block.caption}</figcaption>}
        </figure>
      );
    case 'approval': return <ApprovalTable block={block} />;
    case 'deletion':
      // 임시 필름 마크업: 원판에 블록 단위 테이프가 없다. 아래 글자는 넣지 않는다.
      return <div className="deletion-block"><span className="mk" aria-label="가림" style={{ width: '100%' }} /></div>;
    // title은 표지가 그린다. protected(음화 메모)는 미리보기 오버레이가 그린다.
    default: return null;
  }
}
