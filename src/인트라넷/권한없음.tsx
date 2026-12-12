// 권한 없음 — 원판 Set13-deny. 이름은 보이고, 필요한 인가와 교육 이수 해제 여부를 보인다(lore 메뉴트리 4절).
// '필요한 인가'는 원판 자리 글, 교육 이수로 열리는 항목의 문구와 아래 링크(같은 묶음의 바로 앞 열람 항목)는 임시.
import { use관리국 } from '../공통/저장소';
import { 오늘글 } from '../공통/오늘';
import { 메뉴설정, type 메뉴항목 } from './메뉴/메뉴설정';
import { 경로 } from './메뉴/이동';
import { 자물쇠 } from './그림';

// 받침에 따라 '로' · '으로'(ㄹ 받침은 '로')
const 로 = (말: string) => { const 끝 = 말.charCodeAt(말.length - 1) - 0xac00; return 끝 >= 0 && 끝 < 11172 && 끝 % 28 !== 0 && 끝 % 28 !== 8 ? '으로' : '로'; };

export function 권한없음({ 항목 }: { 항목: 메뉴항목 }) {
  const 이동 = use관리국((s) => s.이동);
  // 메뉴 밖 문서(사상체 문서 · 기록)는 형제가 없어 '첫 화면으로'
  const 길 = 경로(메뉴설정, 항목.번호);
  const 형제 = 길.length ? 길.at(-2)?.아래 ?? 메뉴설정 : [];
  const 앞 = 형제.slice(0, 형제.indexOf(항목)).reverse().find((m) => (m.공개 ?? '열람') === '열람' && m.페이지 !== '없음');
  return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 56 }}>
      <section aria-labelledby="인-거부제목" className="인-거부">
        <div className="인-거부머리">
          <자물쇠 크기={13} 색="#f3eee2" />
          <span id="인-거부제목" style={{ font: '700 14px var(--font-sans)', letterSpacing: 2 }}>열람 권한 없음</span>
          <span style={{ flexGrow: 1 }} />
          <span style={{ font: '12px var(--font-sans)', color: 'var(--intra-band-muted)' }}>열람 거부 · 기록됨</span>
        </div>
        <div style={{ padding: '20px 24px 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={{ font: '500 14px var(--font-mono)', color: 'var(--ink-muted)' }}>{항목.번호}</span>
            <span style={{ font: '700 22px var(--font-serif)', letterSpacing: 2 }}>{항목.이름}</span>
          </div>
          <p style={{ margin: 0, font: '15px/1.8 var(--font-serif)' }}>이 문서는 귀하의 인가로 열람할 수 없습니다. 열람 시도는 기록되었습니다.</p>
          <table>
            <tbody>
              <tr><th scope="row">귀하의 인가</th><td>특수 인가 <span className="인-고정폭">Level IG</span></td></tr>
              <tr><th scope="row">필요한 인가</th><td>[인가 표기]</td></tr>
              <tr><th scope="row">교육 이수 해제</th><td>{항목.해제 === '교육 이수' ? '가능 — 5 업무 관리의 교육 이수로 열 수 있습니다' : '해당 없음 — 교육 이수로 열 수 없는 문서입니다'}</td></tr>
            </tbody>
          </table>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 2, font: '12px var(--font-sans)', color: 'var(--ink-muted)' }}>
            <span>시도 <span className="인-고정폭">{오늘글('단말')}</span></span>
            <span style={{ flexGrow: 1 }} />
            <span style={{ fontSize: 13 }}><a href="#" onClick={(e) => { e.preventDefault(); 이동(앞 ? 앞.번호 : '홈'); }}>{앞 ? `${앞.번호} ${앞.이름}${로(앞.이름)}` : '첫 화면으로'}</a></span>
          </div>
        </div>
      </section>
    </div>
  );
}
