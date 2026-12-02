import { Fragment } from 'react';
import type { Block, Inline, RecordData } from '../../공통/문서데이터.ts';
import { InlineText } from '../../공통/글조각.tsx';
import './전산본.css';

const pad4 = (n: number) => String(n).padStart(4, '0');
const range = (r: readonly [number, number]) => `${pad4(r[0])}–${pad4(r[1])}`;
// 등록일 1987-03-02 → 1987. 03. 02.
const date = (s: string) => s.split('-').join('. ') + '.';

type Group = Block | { kind: 'items'; items: Extract<Block, { kind: 'item' }>[]; source: Block['source'] };

// 이어진 항목(item)은 한 문단에 <br/>로 묶는다.
function group(blocks: Block[]): Group[] {
  const out: Group[] = [];
  for (const b of blocks) {
    const last = out[out.length - 1];
    if (b.kind !== 'item') out.push(b);
    else if (last?.kind === 'items') last.items.push(b);
    else out.push({ kind: 'items', items: [b], source: b.source });
  }
  return out;
}

function Row({ cell, center }: { cell: Inline[][]; center?: boolean[] }) {
  return <>{cell.map((c, i) => (
    <td key={i} style={center?.[i] ? { textAlign: 'center' } : undefined}><InlineText parts={c} /></td>
  ))}</>;
}

function TranscriptBlock({ block, assetUrls }: { block: Group; assetUrls: Record<string, string> }) {
  switch (block.kind) {
    case 'chapter':
      return (
        <div className="h2">
          <span><InlineText parts={block.parts} /></span>
          {block.frame !== undefined && <a className="ft" href={`#frame-${block.frame}`}>원본 {pad4(block.frame)} ▸</a>}
        </div>
      );
    case 'subheading': return <h3 className="h3"><InlineText parts={block.parts} /></h3>;
    case 'paragraph': return <p className="p"><InlineText parts={block.parts} /></p>;
    case 'items':
      return (
        <p className="p">
          {block.items.map((it, i) => (
            <Fragment key={i}>{i > 0 && <br />}{it.label} <InlineText parts={it.parts} /></Fragment>
          ))}
        </p>
      );
    case 'note': return <p className="p">※ <InlineText parts={block.parts} /></p>;
    case 'notice': return <p className="mk">{block.text}</p>;
    case 'deletion': return <div className="erase">[데이터 말소]</div>;
    case 'table':
      return (
        <table className="tbl"><tbody>
          {block.rows.map((row, i) => <tr key={i}><Row cell={row} center={block.center} /></tr>)}
        </tbody></table>
      );
    case 'image':
      return (
        <figure className="fig">
          <img src={assetUrls[block.src] ?? block.src} alt={block.caption} />
          {block.caption && <figcaption>{block.caption}</figcaption>}
        </figure>
      );
    default: return null;
  }
}

export function Transcript({ record, assetUrls }: { record: RecordData; assetUrls: Record<string, string> }) {
  const { meta } = record;
  const film = meta.preservation !== '전산';
  return (
    <div className="transcript">
      <div className="doc">
        <div className="meta">
          <span>분류 {meta.category}</span>
          <span>문서 번호 {meta.id}</span>
          <span>최초 등록 {date(meta.registeredAt)}</span>
        </div>
        <h1 className="h1">{meta.title}</h1>
        <div className="band">
          <span className="tag">[전산본]</span>
          {film && meta.reel && meta.frames && <>
            <span className="sep">|</span>
            <span>원본 필름 보존 · 릴 {meta.reel} · 프레임 {range(meta.frames)}</span>
          </>}
          {film && meta.transcribed && <>
            <span className="sep">|</span>
            <span>전산 입력 {range(meta.transcribed)}</span>
          </>}
        </div>
        {group(record.digital).map((b, i) => <TranscriptBlock key={i} block={b} assetUrls={assetUrls} />)}
      </div>
    </div>
  );
}


