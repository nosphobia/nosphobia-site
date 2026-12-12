import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { PreviewSnapshot } from './서버.ts';
import { PreviewApp } from './화면.tsx';
import 'virtual:토큰.css';
import '../../src/공통/글꼴.css';
import '../../src/공통/기본.css';

function Root() {
  const [snapshot, setSnapshot] = useState<PreviewSnapshot>();
  const [failure, setFailure] = useState<string>();

  useEffect(() => {
    let disposed = false;
    let shown = 0;
    // 늦게 도착한 이전 응답이 더 새 revision을 덮지 않도록 revision이 커질 때만 바꾼다.
    const load = async () => {
      try {
        const res = await fetch('/__preview/data', { cache: 'no-store' });
        const next = await res.json() as PreviewSnapshot;
        if (disposed || next.revision <= shown) return;
        shown = next.revision;
        setSnapshot(next);
        setFailure(undefined);
      } catch (cause) {
        if (!disposed) setFailure(String(cause));
      }
    };
    const onUpdate = (data: { revision: number }) => { if (data.revision > shown) void load(); };
    void load();
    import.meta.hot?.on('원고:갱신', onUpdate);
    return () => {
      disposed = true;
      import.meta.hot?.off('원고:갱신', onUpdate);
    };
  }, []);

  if (failure && !snapshot) return <p>미리보기 데이터를 받지 못했습니다: {failure}</p>;
  if (!snapshot) return <p>원고를 읽는 중…</p>;
  return <PreviewApp snapshot={snapshot} />;
}

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>);
