// 열람기 동작 — design/시안/열람기/RW1.dc.html의 스크립트(class Component, 1114~1783줄)를 옮겼다.
// 원판과 맞춰 보기 쉽게 메서드 이름 · 순서 · 식은 RW1 그대로 두고, 바꾼 것만 표시한다:
//  ① 캔버스 실행기(DCLogic) 대신 작은 구독 장치(setState · forceUpdate → 화면에 알림)
//  ② 시안에 박혀 있던 열람 구간 · 기록 · 미색인 · 제목 · 평균 광도 → 릴 데이터(릴모양.ts)
//  ③ 동작 값 → 동작설정.ts, 순수 계산 → 카메라.ts · 광도.ts
//  ④ 처음 본 프레임 → 진행 기록(프레임봄), 열 때 이미 본 프레임(본프레임)은 기록 등을 깜빡이지 않음
//  ⑤ 밖에서 프레임으로 보내기(이동) — 같은 릴을 다시 열 때
/* eslint-disable @typescript-eslint/no-explicit-any */
import { 동작설정 as 설정 } from './동작설정';
import { 곡선, 이송시간, 칸자리, 칸찾기, 필름경계, 프레임경계, 프레임배율, type 판크기 } from './카메라';
import { 광도, 바늘한걸음, 바늘각도, 노출, 테이프덮개, 손잡이각도, type 측정종류 } from './광도';
import type { 릴 } from './릴모양';

type 카메라값 = { x: number; y: number; s: number };
type 모드 = 'a' | 'w' | 'x';
const 모드이름 = { a: '전체', w: '폭', x: '확대' } as const;

export type 열람기상태 = {
  view: 'f' | 'v'; lay: 'f' | 'v'; dec: boolean; i: number; d: number; cur: number | null;
  b: number; inv: boolean; mode: 모드; reel: number; reelD: number; moving: boolean; shut: boolean; recB: number; zs: number; meter: string;
};
export type 제어설정 = {
  줄이기: boolean;                       // 동작 줄이기(RW1 props.reduce)
  처음?: number;                         // 처음 열 프레임 번호(없으면 이 기록 첫 프레임)
  본프레임?: ReadonlySet<number>;         // 이미 본 프레임 번호 — 기록 등 깜빡임 없음
  프레임봄?: (번호: number) => void;      // 처음 본 프레임(가림판 제외)
};

export class 열람기제어 {
  // ── 릴에서
  N0: number; N: number; STEP = 설정.프레임.간격; PW = 설정.프레임.종이폭; PH = 설정.프레임.종이높이;
  REC0: number; REC1: number;
  rot: number[];
  DIM = { f: [설정.판독화면.프레임.폭, 설정.판독화면.프레임.높이], v: [설정.판독화면.필름.폭, 설정.판독화면.필름.높이] };
  vw: number; vh: number;
  cams: { f: 카메라값; v: 카메라값 | null }; cam: 카메라값;
  initTf: string; ndInit: string;
  state: 열람기상태;
  // ── RW1 그대로의 작업 값
  tw: { to: 카메라값 } | null = null; raf = 0; fol: { x: number; y: number } | null = null; zf: any = null;
  root: HTMLElement | null = null; vp: HTMLElement | null = null; wrap: HTMLElement | null = null; bez: HTMLElement | null = null; vfEl: HTMLElement | null = null;
  strip: HTMLElement | null = null; mk: HTMLElement | null = null; mapVp: HTMLElement | null = null; needle: HTMLElement | null = null; retEl: HTMLElement | null = null; rdEl: HTMLElement | null = null;
  kd: any = null; zd: any = null; pan: any = null; md: any = null;
  ret: { sx: number; sy: number } | null = null; edge: { dir: number; acc: number; t: number } | null = null; ov = 0; ovRaf = 0; ovT = 0; cool = 0;
  lay: 'f' | 'v' = 'f'; busy = false; seen: Record<number, boolean> = {}; regions: { k: number; x0: number; y0: number; x1: number; y1: number; type: string }[] = [];
  ptr: { sx: number; sy: number } | null = null;
  멈춤값 = false;
  nd = { p: 0, v: 0, t: 0, wob: false }; ndRaf = 0;
  mvT: any; shT1: any; shT2: any; ro: ResizeObserver | null = null; dead = false;
  // ── 구독(DCLogic 대신)
  private 듣는이 = new Set<() => void>(); private 판수 = 0;
  readonly 릴: 릴; readonly 설정값: 제어설정;
  private 줄이기: boolean;

  constructor(릴: 릴, 설정값: 제어설정) {
    this.릴 = 릴; this.설정값 = 설정값; this.줄이기 = 설정값.줄이기;
    const 번호들 = 릴.프레임.map((f) => f.번호);
    this.N0 = 릴.구간.처음; this.N = 릴.프레임.length;
    this.REC0 = 번호들.indexOf(릴.기록.처음); this.REC1 = 번호들.indexOf(릴.기록.끝);
    const rot: number[] = [];
    for (let k = 0; k < this.N; k++) rot.push((Math.random() < 0.5 ? -1 : 1) * (설정.기울기.최소 + Math.random() * 설정.기울기.폭));
    this.rot = rot;
    this.vw = this.DIM.f[0]; this.vh = this.DIM.f[1];
    for (const n of 설정값.본프레임 ?? []) { const k = 번호들.indexOf(n); if (k >= 0) this.seen[k] = true; }
    const 처음k = 설정값.처음 != null && 번호들.includes(설정값.처음) ? 번호들.indexOf(설정값.처음) : this.REC0;
    const start = 처음k, s = this.scaleFor('w'), b = this.boundsF(start, s);
    this.cams = { f: { x: b.x0, y: b.y0, s }, v: null };
    this.cam = this.cams.f;
    this.initTf = this.tf(this.cam);
    this.ndInit = this.ndTf(0);
    this.state = { view: 'f', lay: 'f', dec: false, i: start, d: start, cur: null, b: 설정.밝기.처음, inv: false, mode: 'w', reel: 0, reelD: 600, moving: false, shut: false, recB: 0, zs: 13, meter: '' };
    this.onWheel = this.onWheel.bind(this);
  }

  // ── 구독
  구독 = (f: () => void) => { this.듣는이.add(f); return () => { this.듣는이.delete(f); }; };
  판번호 = () => this.판수;
  private 알림() { this.판수++; this.듣는이.forEach((f) => f()); }
  setState(바뀜: Partial<열람기상태>, 다음?: () => void) { this.state = { ...this.state, ...바뀜 }; this.알림(); 다음?.(); }
  forceUpdate() { this.알림(); }
  get reduce() { return this.줄이기; }
  /** 바꾼 곳 ①: RW1은 props.reduce를 매번 읽는다 — 연 뒤 바뀌어도 따라감 */
  줄이기바꾸기(on: boolean) { if (on !== this.줄이기) { this.줄이기 = on; this.forceUpdate(); } }

  // ── 릴 데이터(바꾼 곳 ②)
  isMask(k: number) { return this.릴.프레임[k]?.종류 === '가림판'; }
  isNoIdx(k: number) { return this.릴.프레임[k]?.종류 === '미색인'; }
  제목(k: number) { return this.릴.프레임[k]?.제목 ?? ''; }

  // ── 연결
  attach(root: HTMLElement | null) {
    if (!root || root === this.root) return;
    this.dead = false;
    if (this.vp) this.vp.removeEventListener('wheel', this.onWheel);
    if (this.ro) this.ro.disconnect();
    this.root = root;
    this.vp = root.querySelector('.rw-vp');
    this.wrap = root.querySelector('.mf-wrap');
    this.bez = root.querySelector('.bez');
    this.vfEl = root.querySelector('.vf');
    this.strip = root.querySelector('.rw-strip');
    this.mk = root.querySelector('[data-rw-mk]');
    this.mapVp = root.querySelector('[data-rw-map]');
    this.needle = root.querySelector('[data-rw-needle]');
    this.retEl = root.querySelector('[data-rw-ret]');
    this.rdEl = root.querySelector('[data-rw-rd]');
    if (this.vp) {
      this.vp.addEventListener('wheel', this.onWheel, { passive: false });
      if (typeof ResizeObserver !== 'undefined') { this.ro = new ResizeObserver(() => this.remeasure()); this.ro.observe(this.vp); }
    }
    this.measureRegions();
    try { if (document.fonts && document.fonts.ready) void document.fonts.ready.then(() => { if (!this.dead) { this.measureRegions(); this.measure(); } }); } catch { /* 글꼴 대기 없음 */ }
    this.remeasure();
    this.markSeen(this.state.i);
  }
  detach() {
    this.dead = true; cancelAnimationFrame(this.raf); cancelAnimationFrame(this.ndRaf); cancelAnimationFrame(this.ovRaf);
    this.raf = 0; this.ndRaf = 0; this.ovRaf = 0; this.fol = null; this.zf = null; // 다시 붙을 때(StrictMode) 반복을 새로 시작하게
    clearTimeout(this.mvT); clearTimeout(this.shT1); clearTimeout(this.shT2);
    if (this.vp) this.vp.removeEventListener('wheel', this.onWheel);
    if (this.ro) this.ro.disconnect();
    this.root = null;
  }
  /** 창이 숨은(최소화) 동안 바늘 · 밀림 반복을 멈춘다(RW1에 없음 — 바탕화면 창). 돌아오면 다시 잰다 */
  멈춤(on: boolean) {
    if (on === this.멈춤값) return;
    this.멈춤값 = on;
    if (on) { cancelAnimationFrame(this.ndRaf); cancelAnimationFrame(this.ovRaf); this.ndRaf = 0; this.ovRaf = 0; this.ov = 0; }
    else this.measure();
  }
  remeasure() {
    const vp = this.vp; if (!vp || this.busy) return;
    const w = vp.clientWidth, h = vp.clientHeight;
    if (w && h && (w !== this.vw || h !== this.vh)) {
      this.vw = w; this.vh = h;
      if (!this.tw) {
        if (this.lay === 'f') this.cam.s = this.scaleFor(this.state.mode);
        this.clampCam();
      }
    }
    this.paint();
  }
  // ③ 테이프 · 막힌 가림 · 메모의 자리를 조판된 화면에서 알아냄 (종이 좌표, 프레임 기준)
  measureRegions() {
    if (!this.root) return;
    const out: typeof this.regions = [];
    const add = (el: Element, type: string) => {
      const fr = el.closest('.rw-fr'); if (!fr) return;
      const m = /\bf(\d+)\b/.exec(fr.className); if (!m) return;
      let x = 0, y = 0, e: HTMLElement | null = el as HTMLElement;
      while (e && e !== fr) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent as HTMLElement | null; }
      if (e !== fr) return;
      const h = el as HTMLElement;
      out.push({ k: +m[1], x0: x, y0: y, x1: x + h.offsetWidth, y1: y + h.offsetHeight, type });
    };
    this.root.querySelectorAll('.mf-wrap .mk, .mf-wrap .st-x').forEach((el) => add(el, 'block'));
    this.root.querySelectorAll('[data-rw-tape="see"]').forEach((el) => add(el, 'see'));
    this.root.querySelectorAll('[data-rw-memo]').forEach((el) => add(el, 'memo'));
    this.regions = out;
  }
  // 조준점: 프레임 보기에서는 마우스를 따라가고 화면을 벗어나면 가운데로 돌아감. 필름 보기에서는 마우스가 있을 때만
  placeRet(sx: number, sy: number, mode?: 'home') {
    const el = this.retEl; if (!el) return;
    el.style.transition = mode === 'home' ? 'transform .38s cubic-bezier(.2,.7,.3,1), opacity .25s' : 'opacity .25s';
    el.style.transform = 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px)';
  }
  showRet(on: boolean) { if (this.retEl) this.retEl.style.opacity = on ? '1' : '0'; }
  homeRet() { this.ret = null; this.placeRet(this.DIM.f[0] / 2, this.DIM.f[1] / 2, 'home'); }
  // ── 기하(카메라.ts)
  판(): 판크기 { return { 폭: this.vw, 높이: this.vh }; }
  scaleFor(m: 모드) { return 프레임배율(모드이름[m], { 폭: this.DIM.f[0], 높이: this.DIM.f[1] }); }
  boundsF(k: number, s: number) { return 프레임경계(k, s, this.판()); }
  cellXY(k: number) { return 칸자리(k); }
  boundsV(s: number) { return 필름경계(s, this.판()); }
  sRangeV() { return [설정.필름보기.최소, 설정.필름보기.최대]; }
  hitV(px: number, py: number) { const k = 칸찾기(px, py); return k != null && k < this.N ? k : null; }
  clampTo(k: number, c: 카메라값): 카메라값 {
    const b = this.lay === 'v' ? this.boundsV(c.s) : this.boundsF(k, c.s);
    return { x: Math.max(b.x0, Math.min(b.x1, c.x)), y: Math.max(b.y0, Math.min(b.y1, c.y)), s: c.s };
  }
  clampCam() { const c = this.clampTo(this.state.i, this.cam); this.cam.x = c.x; this.cam.y = c.y; }
  tf(c: 카메라값) {
    const tx = this.vw / 2 - c.x * c.s, ty = this.vh / 2 - c.y * c.s + (this.lay === 'f' ? this.ov : 0);
    return 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px) scale(' + c.s.toFixed(4) + ')';
  }
  paint() {
    const st = this.state, c = this.cam;
    if (this.strip) this.strip.style.transform = this.tf(c);
    if (this.lay === 'f') {
      // 화면 가운데에 걸린 프레임 → 계수기 · 상태 표시창 · 가림판 표시등
      const d = Math.max(0, Math.min(this.N - 1, Math.round((c.y - this.PH / 2) / this.STEP)));
      if (this.mk) {
        const b = this.boundsF(d, c.s);
        const f = b.y1 > b.y0 ? (c.y - b.y0) / (b.y1 - b.y0) : 0.5;
        this.mk.style.top = (Math.max(0, Math.min(1, f)) * 100).toFixed(2) + '%';
      }
      if (d !== st.d) this.setState({ d });
    } else {
      const b = this.boundsV(c.s);
      if (this.mk) {
        const f = b.y1 > b.y0 ? (c.y - b.y0) / (b.y1 - b.y0) : 0.5;
        this.mk.style.top = (Math.max(0, Math.min(1, f)) * 100).toFixed(2) + '%';
      }
      // 필름 맵: 지금 보이는 영역의 앰버 틀
      if (this.mapVp) {
        const hw = this.vw / (2 * c.s), hh = this.vh / (2 * c.s);
        let l = (c.x - hw - 120) * 21 / 1200, r = (c.x + hw - 120) * 21 / 1200, t = (c.y - hh - 420) * 18 / 1436, btm = (c.y + hh - 420) * 18 / 1436;
        l = Math.max(-3, l); r = Math.min(102, r); t = Math.max(-3, t); btm = Math.min(215, btm);
        const ms = this.mapVp.style;
        ms.left = l.toFixed(1) + 'px'; ms.top = t.toFixed(1) + 'px';
        ms.width = Math.max(4, r - l).toFixed(1) + 'px'; ms.height = Math.max(4, btm - t).toFixed(1) + 'px';
      }
      const zs = Math.round(c.s * 100);
      if (!this.busy && (Math.abs(zs - st.zs) >= 2 || (!this.zf && zs !== st.zs))) this.setState({ zs });
      if (this.ptr && !this.pan) this.hover();
    }
    this.measure();
  }
  ease(x: number) { return 곡선(x); }
  now() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
  stopMotion() { cancelAnimationFrame(this.raf); this.raf = 0; this.fol = null; this.zf = null; }
  // 정해진 시간 동안 곡선을 따라 이동(이송 · 배율). 움직이는 동안 흐림 2.5px
  tween(to: 카메라값, D: number, done?: () => void) {
    this.stopMotion(); clearTimeout(this.mvT);
    const cam = this.cam;
    if (!D) { this.tw = null; cam.x = to.x; cam.y = to.y; cam.s = to.s; this.paint(); if (this.state.moving && !this.busy) this.setState({ moving: false }); if (done) done(); return; }
    const from = { x: cam.x, y: cam.y, s: cam.s }, t0 = this.now();
    this.tw = { to };
    if (!this.state.moving) this.setState({ moving: true });
    this.mvT = setTimeout(() => { if (!this.busy) this.setState({ moving: false }); }, Math.round(D * 설정.흐림.걷힘));
    const step = () => {
      const k = Math.min(1, (this.now() - t0) / D), e = this.ease(k);
      cam.x = from.x + (to.x - from.x) * e; cam.y = from.y + (to.y - from.y) * e; cam.s = from.s + (to.s - from.s) * e;
      this.paint();
      if (k < 1) this.raf = requestAnimationFrame(step);
      else { this.raf = 0; this.tw = null; cam.x = to.x; cam.y = to.y; cam.s = to.s; this.paint(); if (done) done(); }
    };
    this.raf = requestAnimationFrame(step);
  }
  // 목표 지점을 부드럽게 따라감 (휠 읽기 · 필름 맵 누르기)
  followTo(x: number, y: number) {
    if (this.tw) return;
    const t = this.clampTo(this.state.i, { x, y, s: this.cam.s });
    this.zf = null; this.fol = { x: t.x, y: t.y };
    if (this.reduce) { this.cam.x = t.x; this.cam.y = t.y; this.fol = null; this.paint(); return; }
    if (this.raf) return;
    const step = () => {
      const f = this.fol; if (!f) { this.raf = 0; return; }
      const c = this.cam, ex = f.x - c.x, ey = f.y - c.y;
      if (Math.abs(ex) * c.s < 설정.휠.멈춤px && Math.abs(ey) * c.s < 설정.휠.멈춤px) { c.x = f.x; c.y = f.y; this.fol = null; this.raf = 0; this.paint(); return; }
      c.x += ex * 설정.휠.따라감; c.y += ey * 설정.휠.따라감;
      this.paint();
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  follow(dx: number, dy: number) {
    const base = this.fol || { x: this.cam.x, y: this.cam.y };
    this.followTo(base.x + dx / this.cam.s, base.y + dy / this.cam.s);
  }
  // 필름 보기 휠: 커서 아래 지점을 붙잡고 확대·축소 (프레임 단위로 붙잡지 않음)
  zoomV(factor: number, sx: number, sy: number) {
    if (this.tw) return;
    const c = this.cam, R = this.sRangeV();
    const curS = this.zf ? this.zf.s : c.s;
    const s2 = Math.max(R[0], Math.min(R[1], curS * factor));
    const px = c.x + (sx - this.vw / 2) / c.s, py = c.y + (sy - this.vh / 2) / c.s;
    this.fol = null; this.zf = { s: s2, px, py, sx, sy };
    const apply = (s: number) => {
      const z = this.zf; c.s = s;
      c.x = z.px - (z.sx - this.vw / 2) / s; c.y = z.py - (z.sy - this.vh / 2) / s;
      this.clampCam();
    };
    if (this.reduce) { apply(s2); this.zf = null; this.paint(); return; }
    if (this.raf) return;
    const step = () => {
      const z = this.zf; if (!z) { this.raf = 0; return; }
      const e = z.s - c.s;
      if (Math.abs(e) / z.s < 0.002) { apply(z.s); this.zf = null; this.raf = 0; this.paint(); return; }
      apply(c.s + e * 설정.필름보기.따라감); this.paint();
      this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  local(e: { clientX: number; clientY: number }) {
    const r = this.vp!.getBoundingClientRect(); const k = r.width ? this.vw / r.width : 1;
    return { sx: (e.clientX - r.left) * k, sy: (e.clientY - r.top) * k, k };
  }
  onWheel(e: WheelEvent) {
    e.preventDefault();
    if (this.busy) return;
    const u = e.deltaMode === 1 ? 36 : e.deltaMode === 2 ? this.vh : 1;
    let dx = e.deltaX * u, dy = e.deltaY * u;
    if (this.lay === 'v') {
      const p = this.local(e);
      this.zoomV(Math.exp(-dy * 설정.필름보기.휠), p.sx, p.sy);
      return;
    }
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    if (dy && this.edgePush(dy)) return;
    this.follow(dx, dy);
  }
  // 종이 맨 위(맨 아래)를 보고 있을 때 같은 방향으로 더 굴리면 이전(다음) 프레임으로 (11/28 사용자 요청)
  edgePush(dy: number) {
    const t = this.now(), E = 설정.가장자리;
    if (this.tw || this.busy || t < this.cool) return true;
    const c = this.cam, b = this.boundsF(this.state.i, c.s), ty = this.fol ? this.fol.y : c.y;
    const dir = dy > 0 ? 1 : -1;
    const at = dir < 0 ? ty <= b.y0 + 0.5 : ty >= b.y1 - 0.5;
    if (!at) { this.edge = null; return false; }
    if (!this.edge || this.edge.dir !== dir || t - this.edge.t > E.휠쉼ms) this.edge = { dir, acc: 0, t };
    this.edge.acc += Math.abs(dy); this.edge.t = t;
    const j = this.state.i + dir;
    if (j < 0 || j >= this.N) { this.nudge(dir, E.끝밀림); return true; }
    this.nudge(dir, Math.min(1, this.edge.acc / E.더굴림));
    if (this.edge.acc >= E.더굴림) { this.edge = null; this.cool = t + E.넘긴뒤쉼ms; this.go(j, dir < 0 ? 'bottom' : 'top'); }
    return true;
  }
  nudge(dir: number, f: number) {
    const E = 설정.가장자리;
    this.ov = -dir * E.밀림 * f; this.ovT = this.now(); this.paint();
    if (this.ovRaf) return;
    const step = () => {
      if (this.now() - this.ovT > E.밀림유지ms) {
        this.ov *= E.되돌림;
        if (Math.abs(this.ov) < 0.2) { this.ov = 0; this.paint(); this.ovRaf = 0; return; }
        this.paint();
      }
      this.ovRaf = requestAnimationFrame(step);
    };
    this.ovRaf = requestAnimationFrame(step);
  }
  keyScroll(dy: number) { if (this.edgePush(dy)) return; this.follow(0, dy); }
  hover() {
    const c = this.cam, p = this.ptr; if (!p) return;
    const k = this.hitV(c.x + (p.sx - this.vw / 2) / c.s, c.y + (p.sy - this.vh / 2) / c.s);
    if (k !== this.state.cur) this.setState({ cur: k });
  }
  // ── 프레임 이송
  go(j: number, land?: 'top' | 'bottom') {
    if (this.busy) return;
    j = Math.max(0, Math.min(this.N - 1, j));
    const i = this.state.i; if (j === i && !this.tw) return;
    const n = Math.abs(j - i);
    const D = this.reduce ? 0 : 이송시간(n);
    this.setState({ i: j, reel: this.state.reel + (j - i) * 설정.릴회전도, reelD: D });
    if (this.lay === 'v') {
      // 필름 보기의 ▲▼(제안): 앞뒤 프레임을 화면 가운데로
      const p = this.cellXY(j), s = this.cam.s;
      const to = this.clampTo(j, { x: p.x + 360, y: p.y + 508, s });
      this.setState({ cur: j });
      this.tween(to, D);
      return;
    }
    const s = this.tw ? this.tw.to.s : this.cam.s, b = this.boundsF(j, s);
    this.ov = 0;
    this.tween({ x: Math.max(b.x0, Math.min(b.x1, this.cam.x)), y: land === 'bottom' ? b.y1 : b.y0, s }, D, () => this.markSeen(this.state.i));
  }
  /** 바꾼 곳 ⑤: 밖에서 프레임 번호로 보냄(같은 릴을 다시 열 때). 필름 보기면 그 프레임의 프레임 보기로 */
  이동(번호: number) {
    const k = this.릴.프레임.findIndex((f) => f.번호 === 번호); if (k < 0) return;
    if (this.state.view === 'v') this.switchView('f', k); else this.go(k);
  }
  zoomTo(m: 모드) {
    if (m === this.state.mode || this.lay !== 'f' || this.busy) return;
    const s2 = this.scaleFor(m);
    const to = this.clampTo(this.state.i, { x: this.cam.x, y: this.tw ? this.tw.to.y : this.cam.y, s: s2 });
    this.setState({ mode: m });
    this.tween(to, this.reduce ? 0 : 설정.배율.전환ms);
  }
  markSeen(k: number) {
    if (this.isMask(k) || this.seen[k]) return;
    this.seen[k] = true;
    this.setState({ recB: this.state.recB === 1 ? 2 : 1 });
    this.설정값.프레임봄?.(this.릴.프레임[k].번호);
  }
  // ── 보기 전환 (11/27 저녁 사용자 요청)
  setLay(l: 'f' | 'v') {
    this.lay = l;
    if (this.wrap) this.wrap.classList.toggle('fv', l === 'v');
    this.setState({ lay: l });
  }
  setDec(on: boolean) {
    if (this.wrap) { void this.wrap.offsetWidth; this.wrap.classList.toggle('fvd', on); }
    this.setState({ dec: on });
  }
  applyDims(vw: number, off: number) {
    if (this.vp) this.vp.style.width = vw.toFixed(2) + 'px';
    if (this.bez) this.bez.style.width = (vw + 28).toFixed(2) + 'px';
    if (this.vfEl) this.vfEl.style.transform = off ? 'translateX(' + off.toFixed(2) + 'px)' : '';
  }
  animView(from: 카메라값, to: 카메라값, vw0: number, vw1: number, off0: number, off1: number, D: number, done?: () => void, prog?: (k: number) => void) {
    this.stopMotion();
    const t0 = this.now(), ls0 = Math.log(from.s), ls1 = Math.log(to.s);
    const flat = Math.abs(to.s - from.s) / from.s < 1e-3;
    const step = () => {
      const k = D ? Math.min(1, (this.now() - t0) / D) : 1, e = this.ease(k);
      const s = Math.exp(ls0 + (ls1 - ls0) * e);
      // 배율은 로그로, 위치는 1/배율에 비례해 → 화면의 한 점이 고정된 채 확대·축소되는 움직임
      const w = flat ? e : (1 / s - 1 / from.s) / (1 / to.s - 1 / from.s);
      this.vw = vw0 + (vw1 - vw0) * e;
      this.cam = { x: from.x + (to.x - from.x) * w, y: from.y + (to.y - from.y) * w, s };
      this.applyDims(this.vw, off0 + (off1 - off0) * e);
      this.paint();
      if (prog) prog(k);
      if (k < 1) this.raf = requestAnimationFrame(step);
      else { this.raf = 0; this.vw = vw1; if (done) done(); }
    };
    step();
  }
  switchView(v: 'f' | 'v', k?: number) {
    const st = this.state;
    if (this.busy || v === st.view) return;
    const R = this.reduce, D = R ? 0 : 설정.보기전환.ms, 밀림 = 설정.보기전환.기둥밀림;
    this.busy = true; this.stopMotion(); this.tw = null; this.ptr = null; this.pan = null; clearTimeout(this.mvT);
    if (st.moving) this.setState({ moving: false });
    const i = k == null ? st.i : k;
    this.ret = null; this.ov = 0; this.edge = null;
    if (v === 'v') this.showRet(false);
    const panel = () => {
      if (v === 'v') this.setState({ view: 'v', i, cur: null });
      else this.setState({ view: 'f', d: i, cur: null });
    };
    if (R) panel();
    else {
      this.setState({ shut: true });
      this.shT1 = setTimeout(() => { panel(); this.shT2 = setTimeout(() => this.setState({ shut: false }), 설정.셔터.멈춤ms); }, 설정.셔터.닫힘ms);
    }
    if (v === 'v') {
      const c = this.cam, p = this.cellXY(i);
      this.cams.f = { x: c.x, y: c.y, s: c.s };
      // 필름 배치에서 같은 프레임이 화면의 같은 자리에 오게 맞춘 출발점 → 배치를 바꿔도 화면은 그대로
      const from = { x: p.x + c.x, y: p.y + (c.y - i * this.STEP), s: c.s };
      this.setLay('v'); this.cam = from; this.paint();
      const vw0 = this.vw; this.vw = this.DIM.v[0];
      const s1 = this.cams.v ? this.cams.v.s : 설정.필름보기.최소;
      const to = this.clampTo(i, { x: p.x + 360, y: p.y + 508, s: s1 });
      this.vw = vw0;
      this.animView(from, to, vw0, this.DIM.v[0], 0, 밀림, D, () => {
        this.cams.v = this.cam;
        if (this.vfEl) this.vfEl.style.visibility = 'hidden';
        if (!this.state.dec) this.setDec(true);
        this.busy = false; this.paint();
      }, (q) => { if (q >= 설정.보기전환.필름바탕나타남 && !this.state.dec) this.setDec(true); });
    } else {
      this.cams.v = { x: this.cam.x, y: this.cam.y, s: this.cam.s };
      if (this.vfEl) this.vfEl.style.visibility = 'visible';
      // 돌아갈 프레임 보기 자리: 같은 프레임이면 보던 곳, 아니면 그 프레임 맨 위
      const vw0 = this.vw; this.vw = this.DIM.f[0];
      const cf = this.cams.f, s = this.scaleFor(st.mode), b = this.boundsF(i, s);
      const back = Math.round((cf.y - this.PH / 2) / this.STEP);
      const tF = back === i
        ? { x: Math.max(b.x0, Math.min(b.x1, cf.x)), y: Math.max(b.y0, Math.min(b.y1, cf.y)), s }
        : { x: Math.max(b.x0, Math.min(b.x1, cf.x)), y: b.y0, s };
      this.vw = vw0;
      const p = this.cellXY(i);
      const to = { x: p.x + tF.x, y: p.y + (tF.y - i * this.STEP), s: tF.s };
      this.setState({ i, reel: st.reel + (i - st.i) * 설정.릴회전도, reelD: 0 });
      this.setDec(false);
      this.animView({ x: this.cam.x, y: this.cam.y, s: this.cam.s }, to, vw0, this.DIM.f[0], 밀림, 0, D, () => {
        this.setLay('f');
        this.cam = { x: tF.x, y: tF.y, s: tF.s }; this.cams.f = this.cam;
        this.paint(); this.markSeen(i);
        this.homeRet(); this.showRet(true);
        this.busy = false; this.measure();
      });
    }
  }
  // ── ③ 광도계: 측정점 아래로 빠져나온 빛의 양 (RM0 규칙, 식은 광도.ts)
  measure() {
    const st = this.state, c = this.cam;
    let 종류: 측정종류 = '보통', v = 0, wob = false;
    if (this.lay === 'f') {
      const rx = this.ret ? this.ret.sx : this.vw / 2, ry = this.ret ? this.ret.sy : this.vh / 2;
      const px = c.x + (rx - this.vw / 2) / c.s, py = c.y + (ry - this.vh / 2 - this.ov) / c.s;
      const k = Math.floor(py / this.STEP), lx = px, ly = py - k * this.STEP;
      if (k < 0 || k >= this.N || ly < 0 || ly > this.PH || lx < 0 || lx > this.PW) 종류 = '종이밖';   // 종이 밖 필름 면: 어두움
      else if (this.isMask(k)) 종류 = '가림판';                                                        // 가림판: 막힘 (기본 A)
      else {
        const tol = 설정.광도.허용px / c.s;
        for (const r of this.regions) {
          if (r.k !== k || lx < r.x0 - tol || lx > r.x1 + tol || ly < r.y0 - tol || ly > r.y1 + tol) continue;
          if (r.type === 'block') { 종류 = '막힘'; break; }   // 막힌 테이프: 밝기와 상관없이 0
          if (r.type === 'see') { 종류 = '테이프'; break; }   // 비치는 테이프: 6쯤 꿈틀 → 9쯤 띠에 들어옴
          if (r.type === 'memo') 종류 = '메모';               // 음화 메모: 양화에서도 살짝 내려감
        }
      }
      ({ 값: v, 꿈틀: wob } = 광도(종류, st.b));
    } else {
      const k = st.cur;
      if (k == null) v = this.ptr ? 설정.광도.종이밖 : 0;
      else v = this.isMask(k) ? 0 : (this.릴.프레임[k].평균광도 ?? 설정.광도.필름평균);
    }
    this.setNeedle(v, wob);
  }
  ndTf(p: number) { return 'rotate(' + 바늘각도(p).toFixed(2) + 'deg)'; }
  setNeedle(t: number, wob: boolean) {
    const nd = this.nd;
    const label = (this.lay === 'f' ? '조준선 ' : '커서 ') + t.toFixed(1);
    if (label !== this.state.meter) this.setState({ meter: label });
    if (Math.abs(nd.t - t) < 1e-4 && nd.wob === wob && this.ndRaf) return;
    nd.t = t; nd.wob = wob;
    if (this.ndRaf || this.멈춤값) return;
    // 바늘은 무게가 있어 천천히 따라가고 살짝 넘쳤다 자리 잡는다
    const 그리기 = () => {
      if (this.needle) this.needle.style.transform = this.ndTf(nd.p);
      if (this.rdEl) this.rdEl.textContent = Math.max(0, Math.min(10, nd.p)).toFixed(1);
    };
    const step = () => {
      const now = this.now();
      const tgt = nd.t + (nd.wob ? Math.sin(now / 95) * 0.22 + Math.sin(now / 41) * 0.09 : 0);
      const 다음 = 바늘한걸음(nd, tgt); nd.p = 다음.p; nd.v = 다음.v;
      그리기();
      if (!nd.wob && Math.abs(tgt - nd.p) < 0.003 && Math.abs(nd.v) < 0.0006) { nd.p = tgt; 그리기(); this.ndRaf = 0; return; }
      this.ndRaf = requestAnimationFrame(step);
    };
    this.ndRaf = requestAnimationFrame(step);
  }
  knobAngle(e: { clientX: number; clientY: number }) { const c = this.kd.c; return Math.atan2(e.clientX - c.x, -(e.clientY - c.y)) * 180 / Math.PI; }
  setBright(v: number) { const b = Math.max(0, Math.min(100, Math.round(v))); if (b !== this.state.b) this.setState({ b }, () => this.measure()); }
  zoomAt(e: { currentTarget: EventTarget | null; clientX: number }) {
    const slot = (e.currentTarget as HTMLElement).querySelector('.slot2'); if (!slot) return;
    const r = slot.getBoundingClientRect(); if (!r.width) return;
    const f = (e.clientX - r.left) / r.width;
    this.zoomTo(f < 0.25 ? 'a' : f > 0.75 ? 'x' : 'w');
  }
  mapAt(e: { currentTarget: EventTarget | null; clientX: number; clientY: number }) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); if (!r.width) return;
    const mx = (e.clientX - r.left) * 99 / r.width, my = (e.clientY - r.top) * 212 / r.height;
    this.followTo(mx * 1200 / 21 + 120 + 300, my * 1436 / 18 + 420);
  }

  // ── 화면 값(RW1 renderVals). 필름 띠 안 프레임 · 바탕 · 맵 칸은 열람기.tsx가 릴에서 그린다(바꾼 곳 ②)
  renderVals(): Record<string, any> {
    const st = this.state, N0 = this.N0, V = st.view === 'v';
    const d = st.d;
    const thumb = (k: number) => {
      const m = this.isMask(k), f = this.릴.프레임[k];
      return {
        no: String(f.번호), paper: !m,
        cls: 'fr' + (m ? ' x' : '') + (k === st.i ? ' on' : ''),
        label: '프레임 ' + f.번호 + (m ? ' · 다른 기록 · 가림판' : this.isNoIdx(k) ? ' · 미색인' : ''),
        pick: () => this.go(k),
      };
    };
    const laneA: ReturnType<typeof thumb>[] = [], laneR: ReturnType<typeof thumb>[] = [], laneB: ReturnType<typeof thumb>[] = [];
    for (let k = 0; k < this.N; k++) (k < this.REC0 ? laneA : k <= this.REC1 ? laneR : laneB).push(thumb(k));
    const NEXT = { a: 'w', w: 'x', x: 'x' } as const, PREV = { a: 'a', w: 'a', x: 'w' } as const;
    // 밝기 0–10 → 화면 노출 0.48–1.39 (11/27 사용자 요청: 예전 0.60–1.30에서 양 끝을 약 30% 넓힘, 5.7 ≈ 1.0은 그대로)
    const bright = 노출(st.b).toFixed(3);
    const mv = '3'; // 가림판 M3 무광 차폐판(작동 시안 1절 결정)
    const cur = st.cur, sel = this.cellXY(st.i);
    const 문서 = (k: number) => this.릴.프레임[k]?.문서;
    const curTitle = cur == null ? '' : this.isMask(cur) ? '가림판 검열' : this.isNoIdx(cur) ? '미색인' : this.제목(cur) + (문서(cur) ? ' · ' + 문서(cur) : '');
    const tapeO = (!V && st.b > 설정.테이프덮개.시작) ? 테이프덮개(st.b).toFixed(3) : '1';
    const onR = !V;
    const 번호 = (k: number) => String(this.릴.프레임[k]?.번호 ?? N0 + k);
    return {
      initTf: this.initTf, ndInit: this.ndInit,
      machCls: V ? 'A E fvw' : 'A E',
      layCls: st.lay === 'v' ? 'lv' : 'lf',
      wrapCls: 'mf-wrap mv' + mv + (st.lay === 'v' ? ' fv' : '') + (st.dec ? ' fvd' : '') + (!V && st.inv ? ' inv' : ''),
      blurCls: st.moving ? 'rw-blur on' : 'rw-blur',
      bayCls: 'bay' + (V ? ' v' : '') + (st.shut ? ' shut-on' : '') + (this.reduce ? ' now' : ''),
      vpCur: this.pan ? 'grabbing' : 'none',
      retCls: 'rw-ret r3', // 조준점 R3 모서리 괄호(작동 시안 1절 결정)
      hovCls: (V && cur != null && !this.busy) ? 'rw-hov on' : 'rw-hov',
      hovX: (cur == null ? sel.x : this.cellXY(cur).x) + 'px', hovY: (cur == null ? sel.y : this.cellXY(cur).y) + 'px',
      vpLabel: V ? '판독 화면 — 필름 보기. 오른쪽 끌기 이동, 휠 확대, 두 번 눌러 프레임 보기' : '판독 화면 — 휠·↑↓ 위아래 읽기, ←→ 프레임 이송',
      pShadow: '0 0 .5px rgba(0,0,0,.55)', // 활자 번짐 켬(RW1 smudge 기본값)
      cf: V ? 'none' : (st.inv ? 'invert(1) ' : '') + 'brightness(' + bright + ')',
      tapeO,
      isF: !V, isV: V,
      dNo: 번호(d),
      dTitle: this.isMask(d) ? '가림판 검열' : this.제목(d),
      dState: this.isMask(d) ? '열람 제한' : this.isNoIdx(d) ? '색인 없음' : '전산 입력됨',
      cNo: cur == null ? '----' : 번호(cur), cTitle: curTitle,
      zTxt: (st.zs / 100).toFixed(2),
      ledNo: 번호(V ? (cur == null ? st.i : cur) : d),
      selX: sel.x + 'px', selY: sel.y + 'px',
      // 표시등
      lampL: 'l on' + (!V && st.b >= 설정.램프과열 ? ' flick' : ''),
      maskL: (V ? (cur != null && this.isMask(cur)) : this.isMask(d)) ? 'l on' : 'l',
      recL: 'l on' + (st.recB ? ' b' + st.recB : ''),
      // 광도계 측정점 표시등
      meterLabel: st.meter || '조준선',
      rGlow: onR ? '.35' : '0', rDot: onR ? '#ffb347' : '#4a3a26', rTxt: onR ? '#e7b56c' : '#7b6a52',
      cGlow: onR ? '0' : '.35', cDot: onR ? '#4a3a26' : '#ffb347', cTxt: onR ? '#7b6a52' : '#e7b56c',
      laneA, laneR, laneB,
      reelTf: 'rotate(' + st.reel + 'deg)', reelD: st.reelD + 'ms',
      laneY: 'translateY(' + (-(st.i * 45 + 20.5)) + 'px)',
      // 보기 키
      vkF: V ? 'k' : 'k on', vkV: V ? 'k on' : 'k', vkFP: V ? 'false' : 'true', vkVP: V ? 'true' : 'false',
      toFrame: () => this.switchView('f'), toFilm: () => this.switchView('v'),
      grab: (e: any) => { const r = e.currentTarget.closest && e.currentTarget.closest('[data-rw="RW1"]'); if (r) this.attach(r); },
      vpDown: (e: any) => {
        try { e.currentTarget.focus({ preventScroll: true }); } catch { /* 초점 실패 무시 */ }
        if (V && !this.busy && (e.button === 2 || e.button === 1)) {
          e.preventDefault();
          const p = this.local(e);
          this.stopMotion();
          this.pan = { sx: p.sx, sy: p.sy, x: this.cam.x, y: this.cam.y };
          try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
          this.forceUpdate();
        }
      },
      vpMove: (e: any) => {
        if (!this.vp || this.busy) return;
        const p = this.local(e);
        this.placeRet(p.sx, p.sy);
        if (!V) { this.ret = { sx: p.sx, sy: p.sy }; this.measure(); return; }
        this.showRet(true);
        this.ptr = { sx: p.sx, sy: p.sy };
        if (this.pan) {
          const c = this.cam;
          c.x = this.pan.x - (p.sx - this.pan.sx) / c.s; c.y = this.pan.y - (p.sy - this.pan.sy) / c.s;
          this.clampCam(); this.paint();
        } else this.hover();
        this.measure();
      },
      vpUp: (e: any) => { if (this.pan) { this.pan = null; try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* 무시 */ } this.forceUpdate(); } },
      vpLeave: () => {
        if (this.pan || this.busy) return;
        if (!V) { this.homeRet(); this.measure(); return; }
        this.ptr = null; this.showRet(false); this.setState({ cur: null }); this.measure();
      },
      vpDbl: (e: any) => {
        if (!V || this.busy) return;
        const p = this.local(e), c = this.cam;
        const k = this.hitV(c.x + (p.sx - this.vw / 2) / c.s, c.y + (p.sy - this.vh / 2) / c.s);
        if (k != null) { try { window.getSelection()?.removeAllRanges(); } catch { /* 무시 */ } this.switchView('f', k); }
      },
      vpCtx: (e: any) => { if (V) e.preventDefault(); },
      vpKey: (e: any) => {
        const k = e.key, 키 = 설정.휠.키px, 쪽 = this.vh * 설정.휠.쪽;
        if (k === 'ArrowLeft' || (V && k === 'ArrowUp')) { e.preventDefault(); this.go(st.i - 1); }
        else if (k === 'ArrowRight' || (V && k === 'ArrowDown')) { e.preventDefault(); this.go(st.i + 1); }
        else if (V && k === 'Enter') { e.preventDefault(); this.switchView('f', st.cur == null ? st.i : st.cur); }
        else if (V) return;
        else if (k === 'ArrowUp') { e.preventDefault(); this.keyScroll(-키); }
        else if (k === 'ArrowDown') { e.preventDefault(); this.keyScroll(키); }
        else if (k === 'PageUp') { e.preventDefault(); this.keyScroll(-쪽); }
        else if (k === 'PageDown' || k === ' ') { e.preventDefault(); this.keyScroll(쪽); }
        else if (k === 'Home') { e.preventDefault(); this.follow(0, -1e5); }
        else if (k === 'End') { e.preventDefault(); this.follow(0, 1e5); }
      },
      prev: () => this.go(st.i - 1), next: () => this.go(st.i + 1),
      // 필름 맵: 누르거나 끌면 그 자리로
      mapDown: (e: any) => { this.md = true; this.mapAt(e); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 무시 */ } },
      mapMove: (e: any) => { if (this.md) this.mapAt(e); },
      mapUp: (e: any) => { this.md = null; try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* 무시 */ } },
      // 양화 / 음화: 화면 반전 (광도계 값은 그대로)
      posC: st.inv ? 'k' : 'k on', negC: st.inv ? 'k on' : 'k',
      posP: st.inv ? 'false' : 'true', negP: st.inv ? 'true' : 'false',
      setPos: () => this.setState({ inv: false }), setNeg: () => this.setState({ inv: true }),
      // 밝기 손잡이: 0 = −135°, 10 = +135°. 그려 둔 바늘은 5.7(18.9°) 자리
      bTf: 'rotate(' + 손잡이각도(st.b).toFixed(1) + 'deg)',
      bLabel: (st.b / 10).toFixed(1),
      bDown: (e: any) => {
        const r = e.currentTarget.querySelector('svg').getBoundingClientRect();
        const sc = r.width / 136;
        this.kd = { c: { x: r.left + 68 * sc, y: r.top + 64 * sc }, a: 0, b0: st.b, acc: 0 };
        this.kd.a = this.knobAngle(e);
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
      },
      bMove: (e: any) => {
        if (!this.kd) return;
        const a = this.knobAngle(e);
        let dd = a - this.kd.a; if (dd > 180) dd -= 360; if (dd < -180) dd += 360;
        this.kd.a = a; this.kd.acc += dd;
        this.setBright(this.kd.b0 + this.kd.acc / 설정.밝기.손잡이도);
      },
      bUp: (e: any) => { this.kd = null; try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* 무시 */ } },
      bKey: (e: any) => {
        const k = e.key, 걸음 = 설정.밝기.키걸음;
        if (k === 'ArrowRight' || k === 'ArrowUp') { e.preventDefault(); this.setBright(st.b + 걸음); }
        else if (k === 'ArrowLeft' || k === 'ArrowDown') { e.preventDefault(); this.setBright(st.b - 걸음); }
        else if (k === 'Home') { e.preventDefault(); this.setBright(0); }
        else if (k === 'End') { e.preventDefault(); this.setBright(100); }
      },
      // 배율 밀대
      zName: 모드이름[st.mode],
      capL: st.mode === 'a' ? '0%' : st.mode === 'x' ? '100%' : '50%',
      zA: st.mode === 'a' ? 'zb on' : 'zb', zW: st.mode === 'w' ? 'zb on' : 'zb', zX: st.mode === 'x' ? 'zb on' : 'zb',
      zoomA: () => this.zoomTo('a'), zoomW: () => this.zoomTo('w'), zoomX: () => this.zoomTo('x'),
      zDown: (e: any) => { this.zd = true; this.zoomAt(e); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* 무시 */ } },
      zMove: (e: any) => { if (this.zd) this.zoomAt(e); },
      zUp: (e: any) => { this.zd = null; try { e.currentTarget.releasePointerCapture(e.pointerId); } catch { /* 무시 */ } },
      zKey: (e: any) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); this.zoomTo(NEXT[st.mode]); }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); this.zoomTo(PREV[st.mode]); }
      },
      // 바꾼 곳 ②: 시안에 박혀 있던 릴 번호 · 구간
      릴: this.릴.릴, 구간처음: String(this.릴.구간.처음), 구간끝: String(this.릴.구간.끝), 구간수: String(this.N),
    };
  }
}
