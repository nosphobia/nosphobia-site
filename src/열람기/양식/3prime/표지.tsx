import type { Block, Frame, Inline, RecordData } from '../../../공통/문서데이터.ts';
import { FilmInline } from './블록.tsx';

type Approval = Extract<Block, { kind: 'approval' }>;

// 등록일 1987-03-02 → 1987. 3.
function yearMonth(date: string) {
  const m = /^(\d{4})-(\d{1,2})/u.exec(date);
  return m ? `${m[1]}. ${Number(m[2])}.` : undefined;
}

// 원판처럼 글자 사이를 한 칸씩 띄운다(본 국 개 요). 기존 공백은 지운다.
function spaced(parts: Inline[]): Inline[] {
  return parts.map((p) =>
    p.kind === 'text' ? { kind: 'text', text: Array.from(p.text.replace(/\s/gu, '')).join(' ') }
      : p.kind === 'bold' ? { kind: 'bold', parts: spaced(p.parts) }
      : p);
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

function ApprovalTable({ block }: { block: Approval }) {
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

export function FilmCover({ record, frame }: { record?: RecordData; frame: Frame }) {
  const titleBlock = frame.blocks.find((b) => b.kind === 'title');
  const title: Inline[] | undefined = titleBlock?.kind === 'title' ? titleBlock.parts
    : record ? [{ kind: 'text', text: record.meta.title }] : undefined;
  const approval = frame.blocks.find((b): b is Approval => b.kind === 'approval');
  const { 한자: hanja, 부제: subtitle, 작성: writer } = frame.cover;
  const heading = hanja ?? title;
  const yr = record ? yearMonth(record.meta.registeredAt) : undefined;
  return (
    <div className="paper cover">
      <span className="hole a" aria-hidden="true" /><span className="hole b" aria-hidden="true" />
      <div className="stamp-cls">對外秘</div>
      {approval && <ApprovalTable block={approval} />}
      <div className="mid">
        <svg className="crest" viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="30" stroke="currentColor" strokeWidth="1.6"></circle>
          <circle cx="32" cy="32" r="26" stroke="currentColor" strokeWidth=".6"></circle>
          <path d="M32 2.5V6M32 58v3.5M2.5 32H6M58 32h3.5" stroke="currentColor" strokeWidth="1.2"></path>
          <polygon points="32,11 36,32 32,53 28,32" stroke="currentColor" strokeWidth="1.3"></polygon>
          <polygon points="11,32 32,36 53,32 32,28" stroke="currentColor" strokeWidth="1.3"></polygon>
          <polygon points="32,18 35,32 32,46 29,32" fill="currentColor" opacity=".35"></polygon>
          <polygon points="18,32 32,35 46,32 32,29" fill="currentColor" opacity=".35"></polygon>
          <circle cx="32" cy="32" r="2.6" fill="currentColor"></circle>
        </svg>
        {heading && <h1><FilmInline parts={heading} /></h1>}
        {hanja && title && <div className="kr"><FilmInline parts={spaced(title)} /></div>}
        {subtitle && <div className="sub">― <FilmInline parts={subtitle} /> ―</div>}
        {yr && <div className="yr">{yr}</div>}
      </div>
      {(writer || record) && (
        <div className="bot">
          {writer && <div className="dept"><FilmInline parts={spaced(writer)} /></div>}
          {record && (
            <table className="meta" aria-label="문서 정보"><tbody>
              <tr><th>문서번호</th><td>{record.meta.id}</td></tr>
            </tbody></table>
          )}
        </div>
      )}
      <span className="cls b">對外秘</span>
    </div>
  );
}
