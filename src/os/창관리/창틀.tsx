// 창 틀 — 원판 Tabs-base 58~103줄(제목 막대 5단 · 창 단추 · 메뉴 줄 · 본문 칸 · 상태 줄 · 빗금 · 잡는 자리).
// 픽셀 층 안이라 모든 px는 p(n), 글자는 글(역할, k).
import type { CSSProperties, PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { use관리국 } from '../../공통/저장소';
import type { 맞춤값 } from '../화면맞춤/화면맞춤층';
import { 계단, 글, 볼록, 색, 얕은오목, 오목, 창그림자 } from '../바탕화면/모양';
import { 픽셀그림 } from '../바탕화면/픽셀그림';
import { 수칙글 } from '../바탕화면/메모장';
import { 최대화자리, type 크기방향 } from './창동작';
import { 창정의들, type 창id } from './창정의';
import { 인트라넷창제목 } from '../../인트라넷/인트라넷';

type 속성 = { id: 창id; m: 맞춤값; 활성: boolean; z: number; 숨김?: boolean; 인트라넷: ReactNode; 열람기: ReactNode };

export function 창틀({ id, m, 활성, z, 숨김 = false, 인트라넷, 열람기 }: 속성) {
  const { p, k } = m;
  const w = use관리국((s) => s.창들[id])!;
  const 동작 = use관리국.getState();
  const 정의 = 창정의들[id];
  const 인트라넷위치 = use관리국((s) => s.인트라넷위치);
  const 열람릴 = use관리국((s) => s.열람대상?.릴);
  const 제목 = id === 'intranet' ? 인트라넷창제목(인트라넷위치) // 인트라넷은 지금 화면 이름
    : id === 'viewer' && 열람릴 ? `${정의.제목} — 릴 ${열람릴}` : 정의.제목;
  const R = w.최대화 ? 최대화자리(m.화면) : w;
  const 크기조절 = !!정의.최소 && !w.최대화;
  const 점 = (e: ReactPointerEvent) => ({ x: (e.clientX * m.dpr) / k, y: (e.clientY * m.dpr) / k });

  function 끌기시작(e: ReactPointerEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest('button') || w.최대화 || e.button !== 0) return;
    e.preventDefault();
    const 시작 = 점(e), dx = 시작.x - w.x, dy = 시작.y - w.y;
    따라가기(e, (q) => 동작.창옮기기(id, q.x - dx, q.y - dy));
  }
  function 크기시작(방향: 크기방향) {
    return (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation();
      동작.앞으로(id);
      const 시작 = 점(e), 처음 = { x: w.x, y: w.y, w: w.w, h: w.h };
      따라가기(e, (q) => 동작.창크기바꾸기(id, 방향, 처음, q.x - 시작.x, q.y - 시작.y));
    };
  }
  function 따라가기(e: ReactPointerEvent<HTMLElement>, 움직임: (q: { x: number; y: number }) => void) {
    const 대상 = e.currentTarget, 번호 = e.pointerId;
    대상.setPointerCapture(번호);
    const 이동 = (ev: PointerEvent) => 움직임({ x: (ev.clientX * m.dpr) / k, y: (ev.clientY * m.dpr) / k });
    const 끝 = () => { 대상.removeEventListener('pointermove', 이동); 대상.removeEventListener('pointerup', 끝); 대상.removeEventListener('pointercancel', 끝); };
    대상.addEventListener('pointermove', 이동);
    대상.addEventListener('pointerup', 끝);
    대상.addEventListener('pointercancel', 끝);
  }

  const 창단추: CSSProperties = { width: p(18), height: p(16), padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, background: 색.면, boxShadow: 볼록(p) };
  const 잡는자리 = (방향: 크기방향, s: CSSProperties, 커서: string) =>
    <span aria-hidden="true" onPointerDown={크기시작(방향)} style={{ position: 'absolute', zIndex: 3, cursor: 커서, ...s }} />;
  const 빗금 = 크기조절 && (
    <span aria-label="크기 조절" onPointerDown={크기시작('se')} style={{ width: p(14), height: p(18), flexShrink: 0, display: 'flex', alignItems: 'flex-end', justifyContent: 'flex-end', cursor: 'nwse-resize' }}>
      <픽셀그림 이름="빗금" k={k} />
    </span>
  );
  const 상태칸: CSSProperties = { padding: `0 ${p(8)}px`, height: p(18), display: 'flex', alignItems: 'center', boxShadow: 얕은오목(p) };
  const 메뉴줄 = (항목: string[]) => (
    <div style={{ height: p(22), display: 'flex', alignItems: 'center', gap: p(16), padding: `0 ${p(8)}px` }}>
      {항목.map((글자) => <span key={글자}><u>{글자[0]}</u>{글자.slice(1)}</span>)}
    </div>
  );
  const 본문칸: CSSProperties = { flexGrow: 1, minHeight: 0, margin: `0 ${p(1)}px`, background: 색.종이, boxShadow: 오목(p), padding: p(2) };

  return (
    <section aria-label={제목} onPointerDown={() => 활성 || 동작.앞으로(id)}
      style={{ position: 'absolute', left: p(R.x), top: p(R.y), width: p(R.w), height: p(R.h), zIndex: z, boxSizing: 'border-box', padding: p(4), display: 숨김 ? 'none' : 'flex', flexDirection: 'column', background: 색.면, boxShadow: `${볼록(p)}, ${창그림자(p)}` }}>
      {크기조절 && <>
        {잡는자리('n', { left: p(12), right: p(12), top: 0, height: p(4) }, 'ns-resize')}
        {잡는자리('s', { left: p(12), right: p(12), bottom: 0, height: p(4) }, 'ns-resize')}
        {잡는자리('w', { top: p(12), bottom: p(12), left: 0, width: p(4) }, 'ew-resize')}
        {잡는자리('e', { top: p(12), bottom: p(12), right: 0, width: p(4) }, 'ew-resize')}
        {잡는자리('nw', { left: 0, top: 0, width: p(12), height: p(4) }, 'nwse-resize')}
        {잡는자리('nw', { left: 0, top: 0, width: p(4), height: p(12) }, 'nwse-resize')}
        {잡는자리('ne', { right: 0, top: 0, width: p(12), height: p(4) }, 'nesw-resize')}
        {잡는자리('ne', { right: 0, top: 0, width: p(4), height: p(12) }, 'nesw-resize')}
        {잡는자리('sw', { left: 0, bottom: 0, width: p(12), height: p(4) }, 'nesw-resize')}
        {잡는자리('sw', { left: 0, bottom: 0, width: p(4), height: p(12) }, 'nesw-resize')}
        {잡는자리('se', { right: 0, bottom: 0, width: p(12), height: p(4) }, 'nwse-resize')}
        {잡는자리('se', { right: 0, bottom: 0, width: p(4), height: p(12) }, 'nwse-resize')}
      </>}
      <header onPointerDown={끌기시작} onDoubleClick={() => 동작.최대화바꾸기(id)}
        style={{ height: p(22), flexShrink: 0, position: 'relative', background: 계단('90deg', 활성), color: 색.막대글, display: 'flex', alignItems: 'center', gap: p(6), padding: `0 ${p(2)}px 0 ${p(4)}px`, cursor: 'inherit' }}>
        <픽셀그림 이름={정의.아이콘} k={k} />
        <span style={{ flexGrow: 1, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{제목}</span>
        {정의.종류 !== '경고' && <>
          <button type="button" aria-label="최소화" onClick={() => 동작.최소화(id)} style={창단추}><픽셀그림 이름="최소화" k={k} /></button>
          {정의.최소
            ? <button type="button" aria-label={w.최대화 ? '이전 크기로' : '최대화'} onClick={() => 동작.최대화바꾸기(id)} style={창단추}><픽셀그림 이름={w.최대화 ? '이전크기' : '최대화'} k={k} /></button>
            : <button type="button" aria-label="최대화" disabled style={창단추}><픽셀그림 이름="최대화흐림" k={k} /></button>}
        </>}
        <button type="button" aria-label="닫기" onClick={() => 동작.창닫기(id)} style={{ ...창단추, marginLeft: p(2) }}><픽셀그림 이름="닫기" k={k} /></button>
      </header>

      {정의.종류 === '글' && <>
        {메뉴줄(['파일', '편집', '서식', '보기', '도움말'])}
        <div style={{ ...본문칸, display: 'flex' }}>
          <div style={{ flexGrow: 1, padding: `${p(10)}px ${p(14)}px`, whiteSpace: 'pre', overflow: 'hidden', font: 글('본문', k, 24), color: 색.먹 }}>{수칙글}</div>
          <div aria-hidden="true" style={{ width: p(16), flexShrink: 0, display: 'flex', flexDirection: 'column', background: `repeating-conic-gradient(${색.면} 0 25%, ${색.종이} 0 50%) 0 0 / ${p(2)}px ${p(2)}px` }}>
            <span style={{ ...스크롤단추(p) }}><픽셀그림 이름="위로" k={k} /></span>
            <span style={{ ...스크롤단추(p), height: p(64) }} />
            <span style={{ flexGrow: 1 }} />
            <span style={{ ...스크롤단추(p) }}><픽셀그림 이름="아래로" k={k} /></span>
          </div>
        </div>
        <div style={{ height: p(22), display: 'flex', alignItems: 'center', gap: p(2), padding: `${p(2)}px ${p(2)}px 0`, color: 색.흐린글 }}>
          <span style={{ ...상태칸, flex: '1 0 auto' }}>줄 1, 칸 1</span>
          <span style={상태칸}>읽기 전용</span>
          <span style={상태칸}>작성자 관리국</span>
          {빗금}
        </div>
      </>}

      {/* 열람기 — 메뉴 줄 · 상태 줄 없이 기계만(원판 RW1) */}
      {id === 'viewer' && <div style={{ flexGrow: 1, minHeight: 0, position: 'relative', overflow: 'hidden' }}>{열람기}</div>}

      {정의.종류 === '프로그램' && id !== 'viewer' && <>
        {id !== 'intranet' && 메뉴줄(['파일', '보기', '도움말'])}
        {id === 'intranet'
          ? <div style={{ ...본문칸, position: 'relative', overflow: 'hidden' }}><div style={{ position: 'absolute', inset: p(2) }}>{인트라넷}</div></div>
          : <div style={{ ...본문칸, minHeight: undefined, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 색.그늘, font: 글('본문', k) }}>아직 디자인하지 않은 창</div>}
        <div style={{ height: p(22), display: 'flex', alignItems: 'center', padding: `${p(2)}px ${p(2)}px 0`, color: 색.흐린글 }}>
          <span style={{ ...상태칸, flexGrow: 1 }}>{정의.상태글}</span>
          {빗금}
        </div>
      </>}

      {정의.종류 === '경고' && <>
        <div style={{ flexGrow: 1, display: 'flex', gap: p(14), padding: `${p(18)}px ${p(16)}px ${p(8)}px` }}>
          <픽셀그림 이름="warn" 기본배수={2} k={k} />
          <p style={{ margin: 0, whiteSpace: 'pre-line', font: 글('본문', k, 24) }}>{정의.알림글}</p>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', padding: `0 0 ${p(12)}px` }}>
          <button type="button" onClick={() => 동작.창닫기(id)} style={{ height: p(26), minWidth: p(84), border: 0, background: 색.면, boxShadow: 볼록(p), outline: `${p(1)}px dotted ${색.먹}`, outlineOffset: -p(5), font: 'inherit', color: 색.먹 }}>확인</button>
        </div>
      </>}
    </section>
  );
}

const 스크롤단추 = (p: (n: number) => number): CSSProperties => ({ width: p(16), height: p(16), boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 색.면, boxShadow: 볼록(p) });
