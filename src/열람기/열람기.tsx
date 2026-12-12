// 열람기 — 바탕화면 창 안의 기계(RW1). 틀 마크업은 열람기틀.tsx, 동작은 열람기제어.ts, 값은 동작설정.ts.
// 여기서는 릴 데이터로 필름 띠 안의 프레임 · 필름 보기 바탕 · 필름 맵 칸을 그린다(RW1 마크업과 같은 꼴).
import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { 칸자리 } from './카메라';
import { 동작설정 } from './동작설정';
import { 열람기제어 } from './열람기제어';
import { 열람기틀 } from './열람기틀';
import type { 릴, 릴프레임, 면꾸밈, 필름면그리기 } from './릴모양';
import './열람기.css';

const { 프레임: P, 필름보기: F } = 동작설정;

// 가림판 — RW1 .rw-mask 그대로(M1~M5 다섯 안을 모두 그리고 CSS가 M3만 보인다)
function 가림판면({ 릴, f }: { 릴: 릴; f: 릴프레임 }) {
  const 색인 = f.색인 ?? { 처음: f.번호, 끝: f.번호 };
  const 수 = 색인.끝 - 색인.처음 + 1, 자리 = f.번호 - 색인.처음;
  return (
    <div className="rw-mask" role="img" aria-label={`프레임 ${f.번호} · 가림판 검열 · 열람 제한`}>
      <div className="m1"><span>가림판 검열</span><em>열람 제한 프레임</em></div>
      <div className="m2">
        <div className="hd"><span>MR-16 · 가림판 작동</span><span>GP-{f.번호}</span></div>
        <div className="tt">열람 제한 프레임</div>
        <table><tbody>
          <tr><th>프레임</th><td>{f.번호}</td></tr>
          <tr><th>등록 기록</th><td><b className="bar"></b></td></tr>
          <tr><th>열람 범위</th><td>본 단말 해당 없음</td></tr>
          <tr><th>조치</th><td>가림판 자동 적용</td></tr>
        </tbody></table>
        <p>이 프레임은 릴 색인에 다른 기록으로 등록되어 있습니다.<br />가림판은 해제할 수 없습니다.</p>
      </div>
      <div className="m3"><span>가림판</span><b>{f.번호}</b><i>MASK · A</i></div>
      <div className="m4"><div className="cd">
        <div className="hd"><span>가림판 검열</span><span>릴 색인 {릴.릴}</span></div>
        <dl>
          <dt>프레임</dt><dd className="n">{f.번호}</dd>
          <dt>등록 기록</dt><dd><b className="bar"></b></dd>
          <dt>기록 범위</dt><dd className="n">{색인.처음} – {색인.끝}</dd>
          <dt></dt><dd className="cl">{Array.from({ length: 수 }, (_, i) => <i key={i} className={i === 자리 ? 'on' : undefined}></i>)}<span>{자리 + 1} / {수}</span></dd>
          <dt>열람</dt><dd>제한</dd>
        </dl>
        <div className="ft">릴 색인에 따라 열람기가 자동으로 가립니다.</div>
      </div></div>
      <div className="m5"><span className="rl">{릴.릴}</span><b>{f.번호}</b><div className="lb">가림판 검열 · 열람 제한 프레임</div></div>
    </div>
  );
}

// 필름 띠 안 프레임 하나 — RW1 .rw-fr 그대로. 자리는 CSS 변수(프레임 보기 --fy, 필름 보기 --vx · --vy)
function 프레임칸({ 릴, f, k, 면, 꾸밈 }: { 릴: 릴; f: 릴프레임; k: number; 면: 필름면그리기; 꾸밈: 면꾸밈 }) {
  const 칸 = 칸자리(k), 종이 = f.종류 !== '가림판';
  const 자리 = { '--fy': `${k * P.간격}px`, '--vx': `${칸.x}px`, '--vy': `${칸.y}px` } as CSSProperties;
  return (
    <div className={`${종이 ? 'mf-frame ' : ''}rw-fr f${k}`} style={자리}>
      <span className="fn">{f.번호}</span>
      {f.종류 === '미색인' && <span className="ntag">미색인</span>}
      <span className="f-mark tl">APMB-{릴.릴}</span><span className="f-mark tr">{f.번호}</span>
      {종이 ? 면(릴, f, 꾸밈) : <가림판면 릴={릴} f={f} />}
      {종이 && <span className="f-blip"></span>}
      <span className="f-mark bl">▸ {f.번호} · 24×</span>
    </div>
  );
}

// 필름 보기 바탕 — RW1 .fvbg(구간 머리글 · 필름 띠 · 이 기록 묶음 · 구간 밖)
function 필름바탕({ 릴 }: { 릴: 릴 }) {
  const N = 릴.프레임.length, 띠 = Math.ceil(N / F.칸수), 판높이 = F.위 + F.칸수 * F.칸간격;
  const 처음k = 릴.프레임.findIndex((f) => f.번호 === 릴.기록.처음), 끝k = 릴.프레임.findIndex((f) => f.번호 === 릴.기록.끝);
  const 묶음: { col: number; a: number; b: number }[] = [];
  for (let k = 처음k; k >= 0 && k <= 끝k; k++) {
    const col = Math.floor(k / F.칸수), 마지막 = 묶음.at(-1);
    if (마지막 && 마지막.col === col) 마지막.b = k; else 묶음.push({ col, a: k, b: k });
  }
  const 끝칸 = 칸자리(N - 1);
  return (
    <div className="fvbg" aria-hidden="true">
      <div className="seg-h" style={{ left: '0px', top: `${F.판위}px`, width: `${F.판폭}px` }}>열람 구간 <b>{릴.구간.처음}</b> – <b>{릴.구간.끝}</b> · {N}프레임<span>릴 {릴.릴}</span></div>
      {Array.from({ length: 띠 }, (_, c) => <div key={c} className="fs" style={{ left: `${c * F.띠간격}px`, height: `${판높이}px` }}></div>)}
      {묶음.map((m) => <span key={m.col} className="rg" style={{ left: `${m.col * F.띠간격}px`, top: `${칸자리(m.a).y - 150}px`, height: `${칸자리(m.b).y - 칸자리(m.a).y + P.종이높이 + 300}px` }}></span>)}
      <div className="seg-out top" style={{ left: '0px', top: `${-F.위}px`, width: '960px', height: `${F.위}px` }}><span>{릴.구간.처음 - 1} 이전<br />구간 밖</span></div>
      <div className="seg-out bot" style={{ left: `${끝칸.x - F.왼쪽}px`, top: `${끝칸.y + F.칸간격}px`, width: '960px', height: `${F.위}px` }}><span>{릴.구간.끝 + 1} 이후<br />구간 밖</span></div>
    </div>
  );
}

// 필름 맵 칸 — RW1 .fmap(띠마다 12칸 + 띠 첫 번호 끝 두 자리)
function 맵칸(릴: 릴): ReactNode {
  const 칸 = 릴.프레임.map((f, k) => {
    const col = Math.floor(k / F.칸수), row = k % F.칸수;
    const 종류 = f.종류 === '가림판' ? 'mask' : f.종류 === '미색인' ? 'noidx' : 'rec';
    const 셀 = <i key={`m${k}`} className={`m ${종류}`} style={{ left: `${col * 21}px`, top: `${row * 18}px`, width: '15px', height: '14px' }}></i>;
    const 끝 = row === F.칸수 - 1 || k === 릴.프레임.length - 1;
    return 끝 ? <Fragment key={k}>{셀}<span className="cl" style={{ left: `${col * 21}px`, width: '15px' }}>{String(릴.프레임[col * F.칸수].번호).slice(-2)}</span></Fragment> : 셀;
  });
  return <>{칸}</>;
}

const 프레임들 = memo(function 프레임들({ 릴, 면, 꾸밈들 }: { 릴: 릴; 면: 필름면그리기; 꾸밈들: 면꾸밈[] }) {
  return <>{릴.프레임.map((f, k) => <프레임칸 key={f.번호} 릴={릴} f={f} k={k} 면={면} 꾸밈={꾸밈들[k]} />)}</>;
});

export type 열람기속성 = {
  릴: 릴; 면: 필름면그리기; 처음?: number; 줄이기: boolean;
  요청?: object; // 열 때마다 새 값 — 같은 프레임을 다시 열어도(다른 곳을 읽던 중) 그리로 보낸다
  본프레임?: ReadonlySet<number>; 프레임봄?: (번호: number) => void;
  멈춤?: boolean; // 창이 숨은(최소화) 동안
};

/** 기계 1072 × 698을 받은 자리에 맞춰 통째로 줄인다(창이 화면보다 작을 때) */
export function 열람기({ 릴, 면, 처음, 줄이기, 요청, 본프레임, 프레임봄, 멈춤 = false }: 열람기속성) {
  const 제어 = useMemo(() => new 열람기제어(릴, { 줄이기, 처음, 본프레임, 프레임봄 }), [릴]); // eslint-disable-line react-hooks/exhaustive-deps
  useSyncExternalStore(제어.구독, 제어.판번호);
  const 판 = useRef<HTMLDivElement>(null), 자리 = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { 제어.attach(판.current); return () => 제어.detach(); }, [제어]);
  const 첫 = useRef(true);
  useEffect(() => { if (첫.current) { 첫.current = false; return; } if (처음 != null) 제어.이동(처음); }, [요청, 처음, 제어]);
  useEffect(() => { 제어.줄이기바꾸기(줄이기); }, [줄이기, 제어]);
  useEffect(() => { 제어.멈춤(멈춤); }, [멈춤, 제어]);
  const [축소, 축소바꾸기] = useState(1);
  useLayoutEffect(() => {
    const el = 자리.current; if (!el) return;
    const 재기 = () => 축소바꾸기(Math.min(1, el.clientWidth / 1072, el.clientHeight / 698));
    재기();
    const ro = new ResizeObserver(재기); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const v = 제어.renderVals();
  const 꾸밈들 = useMemo(() => 제어.rot.map((r) => ({ 기울기: `rotate(${r.toFixed(3)}deg)`, 글그림자: v.pShadow as string, 테이프불투명: '1' })), [제어, v.pShadow]);
  const 테이프 = v.tapeO as string;
  const 지금꾸밈 = useMemo(() => 꾸밈들.map((c) => ({ ...c, 테이프불투명: 테이프 })), [꾸밈들, 테이프]);
  v.프레임들 = <프레임들 릴={릴} 면={면} 꾸밈들={지금꾸밈} />;
  v.필름바탕 = useMemo(() => <필름바탕 릴={릴} />, [릴]);
  v.맵칸 = useMemo(() => 맵칸(릴), [릴]);

  return (
    <div ref={자리} style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div ref={판} className="rw-root" data-rw="RW1" style={축소 < 1 ? { transform: `scale(${축소})` } : undefined}>
        <열람기틀 v={v} />
      </div>
    </div>
  );
}
