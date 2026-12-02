import type { Block, Frame, Inline, RecordData } from '../../../공통/문서데이터.ts';
import { ApprovalTable, FilmBlock, FilmInline } from './블록.tsx';

type Approval = Extract<Block, { kind: 'approval' }>;

// 표지 아래쪽 기관명은 원고 칸이 아니라 양식에 고정한다(2026-12-02 사용자 결정).
// 임시: 한자 표기(初像/超常)는 세계관에서 확인할 때까지 RW1·F3mf 원판의 표기를 쓴다.
export const 기관명 = '初像現象管理局';

// 표지 문서번호 앞머리도 양식이 붙인다(원고의 문서 번호 DOC-1-1 → APMB-DOC-1-1, 2026-12-02 사용자 결정).
// 임시: 문서 번호 형식이 정해질 때까지 RW1·F3mf 원판의 표기를 쓴다.
export const 문서번호머리 = 'APMB-';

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
      <div className="bot">
        <div className="org">{기관명}</div>
        {writer && <div className="dept"><FilmInline parts={spaced(writer)} /></div>}
        {record && (
          <table className="meta" aria-label="문서 정보"><tbody>
            <tr><th>문서번호</th><td>{문서번호머리}{record.meta.id}</td></tr>
          </tbody></table>
        )}
      </div>
      {frame.blocks.filter((b) => b.kind === 'memo').map((b, i) => <FilmBlock key={i} block={b} assetUrls={{}} />)}
      <span className="cls b">對外秘</span>
    </div>
  );
}
