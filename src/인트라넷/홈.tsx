// 홈 화면 — 원판 Set13-home(★ 12/6). 오른쪽 위 줄 · 휘장 · 제목 · 이중선 먹띠 메뉴 · 오늘의 업무 · 2단 지면 · 바닥 줄.
// 게시판 · 자료실 칸의 글과 번호, 배정 임무 · 통보 건수는 원판의 임시 원고다. 직전 접속은 기록이 생기면 채운다.
import type { MouseEvent } from 'react';
import { use관리국 } from '../공통/저장소';
import { 오늘글, use지금 } from '../공통/오늘';
import { 메뉴설정 } from './메뉴/메뉴설정';
import { 휘장, 자물쇠 } from './그림';
import { 메뉴줄 } from './펼침판';

const 요일 = ['일', '월', '화', '수', '목', '금', '토'];
const 막기 = (e: MouseEvent) => e.preventDefault(); // 견본 글의 링크는 아직 갈 곳이 없다

// 임시 원고(원판)
const 게시판글 = [
  { 구분: '상황 전파', 제목: '사건 발생 알림 — 기록 0343-1131', 새: true, 날: '12. 4.' },
  { 구분: '공지사항', 제목: '단말 정기 점검 안내', 날: '12. 3.' },
  { 구분: '인사 발령', 제목: '현장 작전부 발령(12. 1. 자)', 날: '12. 1.' },
  { 구분: '공지사항', 제목: '편람 2-3-2 보고 절차 개정 알림', 날: '11. 28.' },
];
const 최근등록 = [
  { 분류: '사건 기록', 번호: '0343-1131', 새: true, 날: '12. 4.', 제목: '[제목]' },
  { 분류: '연구 기록', 번호: 'UN-0047', 새: true, 날: '12. 3.', 제목: '[제목]' },
  { 분류: '사건 기록', 번호: '0339-1128', 날: '11. 21.', 제목: '[제목]' },
  { 분류: '사상체', 번호: 'SP-Ak-05-0343', 날: '10. 30.', 제목: '—' },
];
const 칸글 = { font: "12px var(--font-sans)", color: 'var(--ink-muted)' };

export function 홈() {
  const { 세션, 펼친메뉴, 메뉴펼치기 } = use관리국();
  const 지금 = use지금();
  return (
    <div className="인-홈">
      <div className="인-홈위줄">
        <span style={{ color: 'var(--ink)' }}>{세션?.이름}</span><span>특수 인가</span><span className="인-가는선">|</span>
        <span>단말 <span className="인-고정폭" style={{ color: 'var(--ink)' }}>APMB-WS-0417</span></span><span className="인-가는선">|</span>
        <span>접속 <span className="인-고정폭" style={{ color: 'var(--ink)' }}>{세션 ? 오늘글('단말', new Date(세션.접속시각)) : ''}</span></span>
      </div>
      <div className="인-홈제목">
        <휘장 크기={64} 색="#2a2722" 굵은선={3} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="큰">초상현상관리국 인트라넷</span>
          <span className="부제">특수 인가자용 열람본 · 무단 반출 금지</span>
        </div>
      </div>
      {/* 홈의 펼침 판은 띠 기준 가운데 아래 — 한 줄 판은 원판(자료실) calc(50% − 300px), 칸 넷 판은 가운데 */}
      <div className="인-홈띠"><메뉴줄 설정={메뉴설정} 지금="홈" 판자리={(m) => (m.번호 === '2' ? { left: '50%', transform: 'translateX(-50%)' } : { left: 'calc(50% - 300px)' })} /></div>
      <div className="인-내용" style={{ flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
        {펼친메뉴 && <div aria-hidden="true" className="인-흐린막" onClick={() => 메뉴펼치기(null)} />}
        <div className="인-오늘">
          <span style={{ fontWeight: 700, letterSpacing: 1 }}>오늘의 업무</span>
          <span aria-hidden="true" className="인-세로선" />
          <span className="인-흐림">{오늘글('한글', 지금)} {요일[지금.getDay()]}요일 · 직전 접속 <span className="인-고정폭">—</span></span>
          <span style={{ flexGrow: 1 }} />
          <span>배정 임무 <b><a href="#" onClick={막기}>1건</a></b></span>
          <span aria-hidden="true" className="인-세로선" />
          <span>확인할 통보 <b><a href="#" onClick={막기}>2건</a></b></span>
          <span aria-hidden="true" className="인-세로선" />
          <span className="인-흐림">업무 연락 0건</span>
        </div>
        <div className="인-지면">
          <section style={{ paddingRight: 26, minWidth: 0 }}>
            <div className="인-칸머리"><span className="제목">게시판</span><span style={칸글}>새 글 1</span><span style={{ flexGrow: 1 }} /><span style={{ font: '13px var(--font-sans)' }}><a href="#" onClick={막기}>전체 보기 ›</a></span></div>
            <div style={{ padding: '12px 0 10px', borderBottom: '1px solid var(--form-rule)' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', ...칸글, marginBottom: 4 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', height: 17, padding: '0 5px', background: 'var(--ink)', color: 'var(--intra-band-ink)', font: '500 11px var(--font-sans)' }}>고정</span>
                <span style={{ color: 'var(--ink)', fontWeight: 500 }}>공지사항</span><span>·</span><span>본국</span>
              </div>
              <h2 style={{ margin: '0 0 4px', font: '700 21px/1.45 var(--font-serif)' }}><a href="#" onClick={막기}>특수 인가자 기본 안내</a></h2>
              <p style={{ margin: 0, font: '14px/1.8 var(--font-serif)', color: 'var(--ink-muted)' }}>특수 인가 계정으로 처음 접속한 인원은 이 안내를 먼저 열람한다. [자리 글 — 원고에서 채움]</p>
            </div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {게시판글.map((g) => (
                <li key={g.제목} style={{ display: 'flex', gap: 12, alignItems: 'baseline', padding: '7px 0', borderBottom: '1px solid var(--paper-line)' }}>
                  <span style={{ flexShrink: 0, width: 56, ...칸글 }}>{g.구분}</span>
                  <span style={{ flexGrow: 1, font: '14px/1.5 var(--font-sans)' }}><a href="#" onClick={막기}>{g.제목}</a></span>
                  {g.새 && <span className="인-새">새</span>}
                  <span className="인-고정폭" style={{ flexShrink: 0, width: 44, textAlign: 'right', fontSize: 12, color: 'var(--ink-muted)' }}>{g.날}</span>
                </li>
              ))}
            </ul>
          </section>
          <section style={{ paddingLeft: 26, borderLeft: '1px solid var(--form-rule)', minWidth: 0 }}>
            <div className="인-칸머리"><span className="제목">자료실 · 최근 등록</span><span style={칸글}>새 기록 2</span><span style={{ flexGrow: 1 }} /><span style={{ font: '13px var(--font-sans)' }}><a href="#" onClick={(e) => { 막기(e); 메뉴펼치기('3'); }}>자료실 ›</a></span></div>
            <ul style={{ listStyle: 'none', margin: '4px 0 0', padding: 0 }}>
              {최근등록.map((r) => (
                <li key={r.번호} style={{ display: 'grid', gridTemplateColumns: '64px 1fr auto', columnGap: 10, rowGap: 2, alignItems: 'baseline', padding: '7px 0', borderBottom: '1px solid var(--paper-line)' }}>
                  <span style={칸글}>{r.분류}</span>
                  <span className="인-고정폭" style={{ font: '500 13px var(--font-mono)' }}>{r.번호}</span>
                  <span style={{ display: 'flex', gap: 8, alignItems: 'baseline', justifyContent: 'flex-end' }}>
                    {r.새 && <span className="인-새">새</span>}
                    <span className="인-고정폭" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{r.날}</span>
                  </span>
                  <span />
                  <span style={{ font: '13px var(--font-sans)', color: 'var(--ink-muted)' }}>{r.제목}</span>
                  <span style={{ textAlign: 'right' }}><span className="인-잠김"><자물쇠 />권한 없음</span></span>
                </li>
              ))}
            </ul>
          </section>
        </div>
        <div className="인-바닥줄">
          <span className="인-새">새</span>
          <span>= 직전 접속(<span className="인-고정폭">—</span>) 뒤에 올라온 것</span>
          <span style={{ flexGrow: 1 }} />
          <span>운영 · 단말 관리 담당</span>
        </div>
      </div>
    </div>
  );
}
