import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import type { Diagnostic, Frame, ProtectedStore, RecordData, ReelData } from '../../src/공통/문서데이터.ts';
import { Transcript } from '../../src/인트라넷/전산본/전산본.tsx';
import { FilmFrame } from '../../src/열람기/양식/3prime/프레임.tsx';
import type { CompileResult, EntrySummary } from '../변환/변환.ts';
import type { PreviewSnapshot } from './서버.ts';
import { HiddenContents } from './숨은내용.tsx';
import { hasOverflow, watchPaper } from './넘침.ts';
import './화면.css';

// 로컬 미리보기 화면(개발 도구). 원판 외형은 Transcript·FilmFrame만 가지며, 나머지는 단순한 회색 화면이다.

type Source = { path: string; text: string };
type Focus = { file: string; line: number };

const KIND_LABEL: Record<EntrySummary['kind'], string> = { record: '기록', reel: '릴', event: '연출' };
const KIND_ORDER: EntrySummary['kind'][] = ['record', 'reel', 'event'];
const entryKey = (e: EntrySummary) => `${e.kind}:${e.id}:${e.source.file}`;
// 변환 도구(tools/변환/나누기.ts isExample)와 같은 규칙. 그 모듈은 node 전용 입력 모듈을 끌고 와 직접 쓰지 않는다.
const isExampleFile = (file: string) => file.startsWith('_예시/');
const pad4 = (n: number) => String(n).padStart(4, '0');
const openHref = (file: string, line: number) =>
  `/__preview/open?file=${encodeURIComponent(file)}&line=${line}`;

/** 서버에 VS Code 링크를 물어 이동한다. */
function openInEditor(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  void fetch(event.currentTarget.href).then(async (res) => {
    const body = await res.json() as { url?: string; message?: string };
    if (body.url) window.location.href = body.url;
    else window.alert(body.message ?? '원고를 열지 못했습니다');
  });
}

const count = (list: Diagnostic[], severity: Diagnostic['severity']) =>
  list.filter((d) => d.severity === severity).length;

function Counts({ list }: { list: Diagnostic[] }) {
  const errors = count(list, '오류');
  const warnings = count(list, '경고');
  return <>
    {errors > 0 && <span className="preview-count error">오류 {errors}</span>}
    {warnings > 0 && <span className="preview-count warning">경고 {warnings}</span>}
  </>;
}

function findRecord(result: CompileResult, entry: EntrySummary): RecordData | undefined {
  return result.data.records.find((r) => r.meta.id === entry.id && r.source.file === entry.source.file);
}

function Tags({ file, record }: { file: string; record?: RecordData }) {
  return <>
    {isExampleFile(file) && <span className="preview-tag">임시</span>}
    {record?.meta.status === '초안' && <span className="preview-tag">초안</span>}
  </>;
}

function DiagnosticList({ list, onPick }: { list: Diagnostic[]; onPick?: (d: Diagnostic) => void }) {
  return (
    <ul className="preview-diagnostics">
      {list.map((d, i) => (
        <li key={i} className={d.severity === '오류' ? 'error' : 'warning'}>
          <button type="button" data-file={d.source.file} data-line={d.source.line} onClick={() => onPick?.(d)}>
            [{d.severity}] {d.source.file}:{d.source.line} {d.message} <span className="preview-code">{d.code}</span>
          </button>
          <a href={openHref(d.source.file, d.source.line)} onClick={openInEditor}>VS Code</a>
        </li>
      ))}
    </ul>
  );
}

export function SourcePanel({ source, line, onClose }: { source: Source; line?: number; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.querySelector(`[data-line="${line}"]`)?.scrollIntoView({ block: 'center' });
  }, [source, line]);
  const lines = source.text.replace(/^﻿/u, '').split(/\r?\n/u);
  return (
    <aside className="preview-source" ref={panel}>
      <div className="preview-source-head">
        <span>{source.path}</span>
        {line !== undefined && <a href={openHref(source.path, line)} onClick={openInEditor}>VS Code에서 {line}줄 열기</a>}
        <button type="button" onClick={onClose}>닫기</button>
      </div>
      {lines.map((text, i) => (
        <div key={i} className={line === i + 1 ? 'preview-src-line current' : 'preview-src-line'} data-line={i + 1}>
          <span className="preview-src-no">{i + 1}</span><span>{text}</span>
        </div>
      ))}
    </aside>
  );
}

/** 종이 한 장 + 보호 오버레이 + 넘침 배지. 배지는 종이 밖 래퍼에 붙어 원판 마크업을 바꾸지 않는다. */
function PaperFrame({ record, reelId, frame, assetUrls, store, visible }: {
  record?: RecordData; reelId: string; frame: Frame; assetUrls: Record<string, string>;
  store: ProtectedStore; visible: boolean;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const paper = wrapper.current?.querySelector<HTMLElement>('.paper');
    if (!paper) return undefined;
    return watchPaper(paper, () => setOverflow(hasOverflow(paper)));
  }, [frame, assetUrls]);
  return (
    <div className="preview-frame" ref={wrapper}>
      <FilmFrame record={record} reelId={reelId} frame={frame} assetUrls={assetUrls} />
      <HiddenContents frame={frame} store={store} visible={visible} />
      {overflow && <span className="preview-overflow">넘침</span>}
    </div>
  );
}

function RecordView({ entry, snapshot, visible }: { entry: EntrySummary; snapshot: PreviewSnapshot; visible: boolean }) {
  const { result, assetUrls } = snapshot;
  const record = findRecord(result, entry);
  if (!record) {
    return (
      <div className="preview-empty">
        <p>{entry.id}: 오류가 있어 변환되지 않았습니다.</p>
        <DiagnosticList list={result.diagnostics.filter((d) => d.source.file === entry.source.file)} />
      </div>
    );
  }
  const frames = [...record.frames].sort((a, b) => a.number - b.number);
  return (
    <div className="preview-record">
      <div className="preview-record-head">
        <b>{record.meta.id}</b> {record.meta.title} <Tags file={entry.source.file} record={record} />
        <span className="preview-file">{entry.source.file}</span>
      </div>
      <div className="preview-sides">
        <div className="preview-transcript-column">
          <Transcript record={record} assetUrls={assetUrls} />
        </div>
        {frames.length > 0 && record.meta.reel ? (
          <div className="preview-film-column">
            <div className="preview-film-stack">
              {frames.map((frame) => (
                <PaperFrame key={frame.number} record={record} reelId={record.meta.reel!} frame={frame}
                  assetUrls={assetUrls} store={result.protected} visible={visible} />
              ))}
            </div>
          </div>
        ) : <div className="preview-empty">필름 면이 없습니다.</div>}
      </div>
    </div>
  );
}

const STATUS_SHORT = { 색인: '색', 미색인: '미', 가림판: '가' } as const;

function brightnessOf(store: ProtectedStore, reel: string, frame: number): number | undefined {
  for (const value of Object.values(store)) {
    if (value.kind === 'brightness' && value.reel === reel && value.frame === frame) return value.value;
  }
  return undefined;
}

export function ReelDetail({ reel, number, store, assetUrls, visible }: {
  reel: ReelData; number: number; store: ProtectedStore; assetUrls: Record<string, string>; visible: boolean;
}) {
  const row = reel.frames.find((f) => f.number === number);
  if (!row) return <div className="preview-empty">프레임 {pad4(number)}이 릴에 없습니다.</div>;
  const hidden = row.hidden ? store[row.hidden.보호] : undefined;
  const brightness = brightnessOf(store, reel.id, number);
  return (
    <div className="preview-reel-detail">
      <p><b>프레임 {pad4(number)}</b> · {row.status}{row.documentId && <> · 문서 {row.documentId}</>}</p>
      {(row.status === '가림판' || brightness !== undefined) && <p>가림판 아래 광도 {brightness ?? 0}</p>}
      {hidden?.kind === 'unindexed' && (
        <div className="preview-film-column">
          <PaperFrame reelId={reel.id} frame={hidden.frame} assetUrls={assetUrls} store={store} visible={visible} />
        </div>
      )}
      {row.status === '미색인' && hidden?.kind !== 'unindexed' && <p>미색인 내용이 없습니다.</p>}
    </div>
  );
}

export function ReelView({ reel, store, assetUrls, visible }: {
  reel: ReelData; store: ProtectedStore; assetUrls: Record<string, string>; visible: boolean;
}) {
  const [selected, setSelected] = useState<number>();
  const totals = { 색인: 0, 미색인: 0, 가림판: 0 };
  for (const f of reel.frames) totals[f.status]++;
  return (
    <div className="preview-reel">
      <p>
        <b>릴 {reel.id}</b> · {reel.gauge} · 총 {reel.total}프레임 · 촬영 {reel.shotOn}
        {(Object.keys(totals) as (keyof typeof totals)[]).map((s) => (
          <span key={s} className="preview-legend" data-legend={s}>{s} {totals[s]}</span>
        ))}
        <span className="preview-legend-note">● 보호 내용 있음</span>
      </p>
      <div className="preview-reel-grid">
        {reel.frames.map((f) => {
          const secret = f.hidden !== undefined || brightnessOf(store, reel.id, f.number) !== undefined;
          return (
            <button key={f.number} type="button" className="preview-reel-cell" data-status={f.status}
              aria-pressed={selected === f.number} title={`${pad4(f.number)} ${f.status}${f.documentId ? ` ${f.documentId}` : ''}`}
              onClick={() => setSelected(f.number)}>
              {pad4(f.number)}<span className="preview-reel-status">{STATUS_SHORT[f.status]}</span>{secret && '●'}
            </button>
          );
        })}
      </div>
      {selected === undefined ? <p className="preview-empty">프레임을 고르면 상태와 보호 내용이 보입니다.</p>
        : <ReelDetail reel={reel} number={selected} store={store} assetUrls={assetUrls} visible={visible} />}
    </div>
  );
}

/** 연출 규칙과 검사 결과만 보여 준다. 실행하지 않는다. */
export function EventView({ entry, result }: { entry: EntrySummary; result: CompileResult }) {
  const found = Object.values(result.protected).find((v) =>
    v.kind === 'event' && v.event.id === entry.id && v.event.source.file === entry.source.file);
  const event = found?.kind === 'event' ? found.event : undefined;
  const diagnostics = result.diagnostics.filter((d) => d.source.file === entry.source.file);
  return (
    <div className="preview-event">
      <p><b>연출 {entry.id}</b> <Tags file={entry.source.file} /> <span className="preview-file">{entry.source.file}</span></p>
      <p className="preview-note">미리보기는 연출을 실행하지 않습니다.</p>
      <h3>검사</h3>
      {entry.valid && diagnostics.length === 0 ? <p>검사 통과</p>
        : <>{entry.valid ? <p>검사 통과(경고 있음)</p> : <p>검사 실패</p>}<DiagnosticList list={diagnostics} /></>}
      {event && <>
        <p>한 번만: {event.once ? '예' : '아니오'}</p>
        <h3>계기</h3>
        <ol>
          {event.triggers.map((t, i) => <li key={i}><b>{t.join}</b>: {t.args} <span className="preview-code">({t.name})</span></li>)}
        </ol>
        <h3>연출 부품</h3>
        <ol>
          {event.actions.map((a, i) => (
            <li key={i}>
              <b>{a.name}</b>: {a.args}
              {a.replacement && <div className="preview-replace">{a.replacement.from} → {a.replacement.to}</div>}
            </li>
          ))}
        </ol>
      </>}
    </div>
  );
}

export function PreviewApp({ snapshot }: { snapshot: PreviewSnapshot }) {
  const { result } = snapshot;
  const [selectedKey, setSelectedKey] = useState<string>();
  const [visible, setVisible] = useState(false);
  const [focus, setFocus] = useState<Focus>();

  const ordered = KIND_ORDER.flatMap((kind) => result.entries.filter((e) => e.kind === kind));
  // 선택 문서가 사라지면 남은 첫 항목, 없으면 빈 상태.
  const selected = ordered.find((e) => entryKey(e) === selectedKey) ?? ordered[0];
  const source = focus && snapshot.sources.find((s) => s.path === focus.file);

  const pick = (d: Diagnostic) => {
    setFocus({ file: d.source.file, line: d.source.line });
    const owner = ordered.find((e) => e.source.file === d.source.file);
    if (owner) setSelectedKey(entryKey(owner));
  };

  return (
    <div className="preview">
      <nav className="preview-list">
        {KIND_ORDER.map((kind) => (
          <section key={kind}>
            <h2>{KIND_LABEL[kind]}</h2>
            {ordered.filter((e) => e.kind === kind).map((e) => (
              <button key={entryKey(e)} type="button" className={e.valid ? 'preview-entry' : 'preview-entry invalid'}
                aria-pressed={e === selected} onClick={() => setSelectedKey(entryKey(e))}>
                <span className="preview-entry-id">{e.id}</span>
                <Tags file={e.source.file} record={e.kind === 'record' ? findRecord(result, e) : undefined} />
                <Counts list={result.diagnostics.filter((d) => d.source.file === e.source.file)} />
              </button>
            ))}
          </section>
        ))}
      </nav>
      <header className="preview-top">
        <div className="preview-top-row">
          <span>원고 미리보기 · 갱신 {snapshot.revision}</span>
          <span className="preview-total">오류 {count(result.diagnostics, '오류')} · 경고 {count(result.diagnostics, '경고')}</span>
          <label><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} /> 숨은 내용 보기</label>
        </div>
        {result.diagnostics.length > 0 && <DiagnosticList list={result.diagnostics} onPick={pick} />}
      </header>
      <main className="preview-main">
        {!selected ? <p className="preview-empty">원고가 없습니다.</p>
          : selected.kind === 'record' ? <RecordView entry={selected} snapshot={snapshot} visible={visible} />
          : selected.kind === 'reel' ? <ReelEntry entry={selected} snapshot={snapshot} visible={visible} />
          : <EventView entry={selected} result={result} />}
      </main>
      {source && <SourcePanel source={source} line={focus?.line} onClose={() => setFocus(undefined)} />}
    </div>
  );
}

function ReelEntry({ entry, snapshot, visible }: { entry: EntrySummary; snapshot: PreviewSnapshot; visible: boolean }) {
  const { result, assetUrls } = snapshot;
  const reel = result.data.reels.find((r) => r.id === entry.id && r.source.file === entry.source.file);
  if (!reel) {
    return (
      <div className="preview-empty">
        <p>릴 {entry.id}: 오류가 있어 변환되지 않았습니다.</p>
        <DiagnosticList list={result.diagnostics.filter((d) => d.source.file === entry.source.file)} />
      </div>
    );
  }
  return <ReelView key={entryKey(entry)} reel={reel} store={result.protected} assetUrls={assetUrls} visible={visible} />;
}
