// 먹띠 메뉴 칸과 펼침 판 — 원판 Set13-home-open3(한 줄 목록) · Set13-doc-open2(직무 편람 칸 넷).
// 메뉴 글은 메뉴설정에서 그린다. 펼침은 1~4만, 5는 바로 이동(인트라넷 설계 1절).
import type { CSSProperties } from 'react';
import { use관리국 } from '../공통/저장소';
import type { 메뉴항목 } from './메뉴/메뉴설정';
import { 보이는항목 } from './메뉴/이동';
import { 꺾쇠, 자물쇠 } from './그림';

function 판항목({ m, 지금, 작은, 넷째 }: { m: 메뉴항목; 지금: string; 작은?: boolean; 넷째?: boolean }) {
  const 이동 = use관리국((s) => s.이동);
  const 잠김 = m.공개 === '권한 없음', 묶음 = m.페이지 === '없음';
  const 이름무게 = 넷째 ? 400 : 500;
  return (
    <button type="button" className={`항목${작은 ? ' 작은' : ''}${넷째 ? ' 넷째' : ''}${m.번호 === 지금 ? ' 지금' : ''}`}
      onClick={() => !묶음 && 이동(m.번호)} style={묶음 ? { cursor: 'default' } : undefined}>
      <span className="번호">{m.번호}</span>
      <span style={잠김 ? { color: 'var(--ink-muted)' } : { fontWeight: m.번호 === 지금 ? 700 : 이름무게 }}>{m.이름}</span>
      {잠김 && <span className="딱지"><자물쇠 />권한 없음</span>}
      {m.읽기전용 && <span className="딱지">읽기 전용</span>}
      {m.번호 === 지금 && <span aria-hidden="true" className="네모" />}
    </button>
  );
}

export function 펼침판({ 묶음, 지금, style }: { 묶음: 메뉴항목; 지금: string; style?: CSSProperties }) {
  const 아래 = 묶음.아래 ?? [];
  const 칸으로 = 아래.some((m) => m.아래?.length || m.페이지 === '없음'); // 직무 편람처럼 둘째 단계마다 한 칸
  return (
    <div role="menu" className="인-판" style={style}>
      {칸으로 ? (
        <div className="칸들">
          {아래.map((칸) => (
            <div key={칸.번호} className="칸">
              <div className="칸머리">
                <button type="button" className={`항목${칸.번호 === 지금 ? ' 지금' : ''}`} onClick={() => 칸.페이지 !== '없음' && use관리국.getState().이동(칸.번호)} style={칸.페이지 === '없음' ? { cursor: 'default' } : undefined}>
                  <span className="번호">{칸.번호}</span>
                  <span style={{ fontWeight: 700, color: 칸.페이지 === '없음' ? 'var(--ink-muted)' : undefined }}>{칸.이름}</span>
                  {칸.번호 === 지금 && <span aria-hidden="true" className="네모" />}
                </button>
              </div>
              {칸.아래?.length
                ? 칸.아래.map((m) => <span key={m.번호} style={{ display: 'contents' }}>
                    <판항목 m={m} 지금={지금} 작은 />
                    {m.아래?.map((n) => <판항목 key={n.번호} m={n} 지금={지금} 작은 넷째 />)}
                  </span>)
                : <div className="풀이">하위 페이지 없음</div>}
              {칸.페이지 === '없음' && <div className="풀이" style={{ padding: '6px 10px 0' }}>묶음 이름 — 본문 없음</div>}
            </div>
          ))}
        </div>
      ) : (
        <div className="줄목록">{아래.map((m) => <판항목 key={m.번호} m={m} 지금={지금} />)}</div>
      )}
    </div>
  );
}

// 먹띠의 메뉴 칸들. 지금 메뉴 = 종이색 + 굵게 + 인주 3px 윗선, 펼친 메뉴 = 종이색 + 위로 꺾쇠.
export function 메뉴줄({ 설정, 지금, 판자리 }: { 설정: 메뉴항목[]; 지금: string; 판자리: (m: 메뉴항목) => CSSProperties }) {
  const { 펼친메뉴, 메뉴펼치기, 이동 } = use관리국();
  const 지금메뉴 = 지금 === '홈' ? null : 지금.split('-')[0];
  return (
    <nav aria-label="인트라넷 메뉴" className="인-메뉴줄">
      {보이는항목(설정).map((m) => { /* 비공개는 메뉴 줄 · 펼침 판에 나오지 않는다 */
        const 펼침 = 펼친메뉴 === m.번호, 이곳 = 지금메뉴 === m.번호, 펼칠수있음 = !!m.아래?.length;
        return (
          <div key={m.번호} className={`인-탭${펼침 ? ' 켜짐' : ''}${이곳 ? ' 지금' : ''}`}>
            <button type="button" aria-expanded={펼칠수있음 ? 펼침 : undefined} onClick={() => (펼칠수있음 ? 메뉴펼치기(m.번호) : 이동(m.번호))}>
              <span className="번호">{m.번호}</span>
              <span className="이름">{m.이름}</span>
              {펼칠수있음 && <꺾쇠 위로={펼침} 색={펼침 ? '#2a2722' : 이곳 ? '#5c5546' : '#b9b1a0'} />}
              {이곳 && <span aria-hidden="true" className="인주선" />}
            </button>
            {펼침 && <펼침판 묶음={m} 지금={지금} style={판자리(m)} />}
          </div>
        );
      })}
    </nav>
  );
}
