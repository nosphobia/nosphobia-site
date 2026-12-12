// 목록 페이지(대장형) — 원판 Set13-list(3-1 사상체 목록, 목록 ①+ 정돈판).
// 줄은 원판 견본(임시 원고: 식별 번호 · 분류 값 · 날짜). 3-1 밖의 목록은 머리만 두고 "아직 등록되지 않았습니다"(임시).
import { Fragment, type MouseEvent } from 'react';
import { 오늘글 } from '../공통/오늘';
import type { 메뉴항목 } from './메뉴/메뉴설정';
import { 자물쇠 } from './그림';

const 막기 = (e: MouseEvent) => e.preventDefault();
type 줄 = { 식별: string; 근원: [string, string]; 위해: string; 형태: [string, string]; 등록: string } | { 결번: string };
// 임시 원고(원판)
const 견본줄: 줄[] = [
  { 식별: 'SP-Ak-05-0343', 근원: ['SP', '거미'], 위해: 'Ak', 형태: ['05', '공간형'], 등록: '2001. 10. 30.' },
  { 식별: 'UN-UN-02-0342', 근원: ['UN', '미확인'], 위해: 'UN', 형태: ['02', '사물형'], 등록: '2001. 10. 12.' },
  { 식별: 'MT-Ni-06-0341', 근원: ['MT', '나방'], 위해: 'Ni', 형태: ['06', '무형'], 등록: '2001. 9. 21.' },
  { 결번: '0340' },
  { 식별: 'FG-Ag-01-0339', 근원: ['FG', '송곳'], 위해: 'Ag', 형태: ['01', '동물형'], 등록: '2001. 8. 3.' },
  { 식별: 'AH-Bh-04-0338', 근원: ['AH', '재'], 위해: 'Bh', 형태: ['04', '변화형'], 등록: '2001. 7. 19.' },
  { 결번: '0337' },
  { 식별: 'MS-Ka-03-0336', 근원: ['MS', '백야'], 위해: 'Ka', 형태: ['03', '이계형'], 등록: '2001. 6. 2.' },
  { 식별: 'EV-Ag-01-0335', 근원: ['EV', '허물'], 위해: 'Ag', 형태: ['01', '동물형'], 등록: '2001. 5. 27.' },
  { 식별: 'LB-Ni-02-0334', 근원: ['LB', '천칭'], 위해: 'Ni', 형태: ['02', '사물형'], 등록: '2001. 4. 11.' },
  { 식별: 'MT-Ak-06-0333', 근원: ['MT', '나방'], 위해: 'Ak', 형태: ['06', '무형'], 등록: '2001. 3. 8.' },
  { 식별: 'SP-Bh-05-0332', 근원: ['SP', '거미'], 위해: 'Bh', 형태: ['05', '공간형'], 등록: '2001. 2. 14.' },
];
const 열람식별 = 'MT-Ni-06-0341'; // 원판: 이 줄만 열람 · 펼침
const 작은글 = { font: '12px var(--font-sans)', color: 'var(--ink-muted)' };
const 코드 = ([c, 이름]: [string, string]) => <span className="코드"><span>{c}</span><span>{이름}</span></span>;

function 사상체대장() {
  return <>
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0', borderBottom: '1px solid var(--paper-line)', ...작은글 }}>
      <span style={{ fontWeight: 700, color: 'var(--ink)' }}>식별 번호</span>
      <span style={{ display: 'inline-flex', alignItems: 'flex-start' }}>
        {[['MT', '근원'], ['Ni', '위해'], ['06', '형태'], ['0341', '번호']].map(([c, 뜻], i) => <span key={뜻} style={{ display: 'contents' }}>
          {/* 원판은 따옴표 없는 style이라 하이픈의 padding이 빠진 채 그려진다 */}
          {i > 0 && <span style={{ color: 'var(--form-rule)' }}>-</span>}
          <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 1, minWidth: 26 }}>
            <span style={{ font: '500 13px var(--font-mono)', color: 'var(--ink)' }}>{c}</span><span style={{ font: '10px var(--font-sans)', color: 'var(--ink-muted)' }}>{뜻}</span>
          </span>
        </span>)}
      </span>
      <span>— <a href="#" onClick={막기} style={{ textDecorationColor: 'var(--form-rule)' }}><span className="인-고정폭" style={{ fontSize: '0.86em' }}>편람 2-1-1</span> 분류 체계</a></span>
      <span style={{ flexGrow: 1 }} />
      <span>권한 없는 사상체는 식별 번호와 분류 값만 표시됩니다 · <a href="#" onClick={막기}>특수 인가자 기본 안내</a></span>
    </div>
    <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 0', ...작은글 }}>
      {['근원', '위해', '형태', '상태'].map((이름) => <label key={이름} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>{이름}<span className="인-거르기">전체<span aria-hidden="true" style={{ fontSize: 8, color: 'var(--ink-muted)' }}>▼</span></span></label>)}
      <span style={{ flexGrow: 1 }} />
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>찾기<span className="인-거르기" style={{ width: 170, color: 'var(--form-rule)', justifyContent: 'flex-start' }}>식별 번호 또는 등록 번호</span></label>
    </div>
    <table className="인-대장">
      <thead><tr>{([['', 10], ['식별 번호 ▾', 158], ['이름', 104], ['근원', 96], ['위해', 44], ['형태 유형', 100], ['등록', 108], ['상태', 'auto']] as const).map(([글, 폭]) => <th key={글 || '펼침'} scope="col" style={{ width: 폭, textAlign: 글 === '상태' ? 'right' : 'left' }}>{글}</th>)}</tr></thead>
      <tbody>
        {견본줄.map((r) => {
          if ('결번' in r) return <tr key={r.결번} className="결번" aria-label={`결번 ${r.결번}`}><td /><td style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>{r.결번}</td><td colSpan={6}>결번</td></tr>;
          const 열람 = r.식별 === 열람식별, 선 = 열람 ? { borderBottomColor: 'var(--paper-row)' } : undefined, 글색 = 열람 ? 'var(--ink)' : 'var(--ink-muted)';
          return <Fragment key={r.식별}>
            <tr style={열람 ? { background: 'var(--paper-row)' } : undefined}>
              <td style={{ ...선, paddingRight: 0, fontSize: 9, color: 'var(--ink)' }}>{열람 ? '▼' : ''}</td>
              <td style={{ ...선, font: '500 14px var(--font-mono)', letterSpacing: 0.5 }}>{열람 ? <a href="#" onClick={막기}>{r.식별}</a> : r.식별}</td>
              <td style={{ ...선, font: `${열람 ? 700 : 400} 14px var(--font-serif)` }}>{열람 ? <a href="#" onClick={막기}>노스포비아</a> : <span style={{ color: 'var(--form-rule)' }}>—</span>}</td>
              <td style={{ ...선, font: '13px var(--font-sans)', color: 글색 }}>{코드(r.근원)}</td>
              <td style={{ ...선, font: '13px var(--font-mono)', color: 글색 }}>{r.위해}</td>
              <td style={{ ...선, font: '13px var(--font-sans)', color: 글색 }}>{코드(r.형태)}</td>
              <td style={{ ...선, font: '12px var(--font-mono)', color: 'var(--ink-muted)', whiteSpace: 'nowrap' }}>{r.등록}</td>
              <td style={{ ...선, textAlign: 'right' }}>{열람
                ? <span style={{ font: '700 12px var(--font-sans)', color: 'var(--ink)' }}>열람</span>
                : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap', ...작은글 }}><자물쇠 />권한 없음</span>}</td>
            </tr>
            {열람 && <tr style={{ background: 'var(--paper-row)' }}>
              <td style={{ borderBottom: '1px solid var(--form-rule)' }} />
              <td colSpan={7} style={{ padding: '0 10px 12px', height: 'auto', borderBottom: '1px solid var(--form-rule)' }}>
                <div style={{ display: 'flex', alignItems: 'center', paddingTop: 8, borderTop: '1px dotted var(--form-rule)', font: '13px var(--font-sans)' }}>
                  <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, paddingRight: 18 }}><span style={{ ...작은글, width: 30, flexShrink: 0 }}>표제</span><span style={{ font: '700 14px var(--font-serif)' }}>나방 (잠정) · Ni (잠정) · 취약</span></span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '0 18px', borderLeft: '1px solid var(--paper-line)' }}>
                    <span style={{ ...작은글, width: 30, flexShrink: 0 }}>문서</span>
                    {['개요', '변칙성', '탐사 지침', '통제 지침', '이력'].map((이름, i) => <span key={이름} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <span style={{ font: '11px var(--font-mono)', color: 'var(--ink-muted)' }}>{i + 1}</span>
                      {이름 === '통제 지침' ? <><span style={{ color: 'var(--ink-muted)' }}>{이름}</span><자물쇠 /></> : <a href="#" onClick={막기}>{이름}</a>}
                    </span>)}
                  </span>
                  <span style={{ flexGrow: 1 }} />
                  <span style={작은글}>이력 › 사건 기록 <a href="#" onClick={막기}>0341-1102</a></span>
                </div>
              </td>
            </tr>}
          </Fragment>;
        })}
      </tbody>
    </table>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, height: 40, borderTop: '1px solid var(--ink)', ...작은글 }}>
      <span><span className="인-고정폭" style={{ color: 'var(--ink)' }}>0343–0333</span> 표시</span><span style={{ color: 'var(--form-rule)' }}>·</span><span>목록 기준 <span className="인-고정폭">{오늘글('단말')}</span></span>
      <span style={{ flexGrow: 1 }} />
      <span>‹ 이전</span>
      {[1, 2, 3, 4].map((n) => <span key={n} className="인-고정폭" style={{ minWidth: 22, height: 22, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, ...(n === 1 ? { background: 'var(--intra-band)', color: 'var(--intra-band-ink)' } : { color: 'var(--ink)' }) }}>{n}</span>)}
      <span>다음 ›</span>
    </div>
  </>;
}

export function 목록({ 항목 }: { 항목: 메뉴항목 }) {
  const 사상체 = 항목.번호 === '3-1';
  return (
    <div className="인-목록">
      <div className="인-목록머리">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}><span style={{ font: '500 15px var(--font-mono)', color: 'var(--ink-muted)' }}>{항목.번호}</span><h1>{항목.이름}</h1></div>
          {사상체 && <span style={{ font: '13px var(--font-sans)', color: 'var(--ink-muted)' }}>등록 사상체 대장 · 등록 번호는 등록 순서로 매김</span>}
        </div>
        <span style={{ flexGrow: 1 }} />
        {사상체 && <div style={{ display: 'flex', alignItems: 'baseline', ...작은글, paddingBottom: 2 }}>
          {[['등록', '[n]'], ['열람 가능', '1'], ['권한 없음', '[n]']].map(([이름, 수], i) => <span key={이름} style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6, paddingLeft: 14, ...(i ? { borderLeft: '1px solid var(--form-rule)', marginLeft: 14 } : {}) }}>
            <span>{이름}</span><span style={{ font: '500 15px var(--font-mono)', color: 'var(--ink)' }}>{수}</span>
          </span>)}
        </div>}
      </div>
      {사상체 ? <사상체대장 /> : <p style={{ margin: '24px 0', font: '14px var(--font-sans)', color: 'var(--ink-muted)' }}>이 목록은 아직 등록되지 않았습니다.</p>}
    </div>
  );
}
