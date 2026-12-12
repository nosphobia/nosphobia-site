import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import type { Diagnostic } from '../../src/공통/문서데이터.ts';
import { 전산본본문 } from '../../src/인트라넷/문서/전산본본문.tsx';
import type { CompileResult, EntrySummary } from '../변환/변환.ts';
import type { PreviewSnapshot } from './서버.ts';
import './화면.css';

// 로컬 미리보기 화면(개발 도구). 원판 외형은 전산본본문만 가지며, 나머지는 단순한 회색 화면이다.
// 필름 면 · 숨은 내용 보기는 쪽 배치(2편) 뒤에 다시 붙는다.

type Source = { path: string; text: string };
type Focus = { file: string; line: number };

const KIND_LABEL: Record<EntrySummary['kind'], string> = { document: '문서', event: '연출' };
const KIND_ORDER: EntrySummary['kind'][] = ['document', 'event'];
const entryKey = (e: EntrySummary) => `${e.kind}:${e.id}:${e.source.file}`;
// 변환 도구(tools/변환/변환.ts isExample)와 같은 규칙. 그 모듈은 node 전용 입력 모듈을 끌고 와 직접 쓰지 않는다.
const isExampleFile = (file: string) => file.startsWith('_예시/');
/** 문서 이름 순: '1-2' < '1-10', '2-1' < '2-1-1'. */
const 이름순 = (a: EntrySummary, b: EntrySummary) => a.id.localeCompare(b.id, 'ko', { numeric: true });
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

function Tags({ entry }: { entry: EntrySummary }) {
  return <>
    {isExampleFile(entry.source.file) && <span className="preview-tag">임시</span>}
    {entry.초안 && <span className="preview-tag">초안</span>}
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

/** 문서 하나: 전산본(문서 페이지 본문 그대로) | 필름 면 자리. */
function DocumentView({ entry, result, onNavigate }: {
  entry: EntrySummary; result: CompileResult; onNavigate: (이름: string) => void;
}) {
  const diagnostics = result.diagnostics.filter((d) => d.source.file === entry.source.file);
  const 문서 = entry.valid ? result.data.문서.find((d) => d.이름 === entry.id) : undefined;
  if (!entry.valid || !문서) {
    return (
      <div className="preview-empty">
        <p>{entry.id}: {entry.valid ? '공개: 비공개 — 사이트에 넣지 않는 문서입니다(결번).' : '오류가 있어 변환되지 않았습니다.'}</p>
        <DiagnosticList list={diagnostics} />
      </div>
    );
  }
  return (
    <div className="preview-record">
      <div className="preview-record-head">
        <b>{문서.이름}</b> {문서.제목} <Tags entry={entry} />
        {문서.공개 !== '열람' && <span className="preview-tag">{문서.공개}</span>}
        <span className="preview-file">{entry.source.file}</span>
      </div>
      <div className="preview-sides">
        <div className="preview-transcript-column">
          <article className="문서"><전산본본문 문서={문서} 이동={onNavigate} /></article>
        </div>
        <div className="preview-film-column preview-film-note">필름 면은 쪽 배치(2편) 뒤에 보입니다.</div>
      </div>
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
      <p><b>연출 {entry.id}</b> <Tags entry={entry} /> <span className="preview-file">{entry.source.file}</span></p>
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
  const [focus, setFocus] = useState<Focus>();

  const 묶음 = (kind: EntrySummary['kind']) => {
    const list = result.entries.filter((e) => e.kind === kind);
    return kind === 'document' ? [...list].sort(이름순) : list;
  };
  const ordered = KIND_ORDER.flatMap(묶음);
  // 선택 문서가 사라지면 남은 첫 항목, 없으면 빈 상태.
  const selected = ordered.find((e) => entryKey(e) === selectedKey) ?? ordered[0];
  const source = focus && snapshot.sources.find((s) => s.path === focus.file);

  const pick = (d: Diagnostic) => {
    setFocus({ file: d.source.file, line: d.source.line });
    const owner = ordered.find((e) => e.source.file === d.source.file);
    if (owner) setSelectedKey(entryKey(owner));
  };
  const navigate = (이름: string) => {
    const target = ordered.find((e) => e.kind === 'document' && e.id === 이름);
    if (target) setSelectedKey(entryKey(target));
  };

  return (
    <div className="preview">
      <nav className="preview-list">
        {KIND_ORDER.map((kind) => (
          <section key={kind}>
            <h2>{KIND_LABEL[kind]}</h2>
            {묶음(kind).map((e) => (
              <button key={entryKey(e)} type="button" className={e.valid ? 'preview-entry' : 'preview-entry invalid'}
                aria-pressed={e === selected} onClick={() => setSelectedKey(entryKey(e))}>
                <span className="preview-entry-id">{e.id}</span>
                <Tags entry={e} />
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
        </div>
        {result.diagnostics.length > 0 && <DiagnosticList list={result.diagnostics} onPick={pick} />}
      </header>
      <main className="preview-main">
        {!selected ? <p className="preview-empty">원고가 없습니다.</p>
          : selected.kind === 'document' ? <DocumentView entry={selected} result={result} onNavigate={navigate} />
          : <EventView entry={selected} result={result} />}
      </main>
      {source && <SourcePanel source={source} line={focus?.line} onClose={() => setFocus(undefined)} />}
    </div>
  );
}
