import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { siteData, assetUrls } from 'virtual:공개원고';
import { Transcript } from './인트라넷/전산본/전산본';
import 'virtual:토큰.css';
import './공통/글꼴.css';
import './공통/기본.css';

function App() {
  const [selected, setSelected] = useState(0);
  const records = siteData.records;
  const record = records[selected];
  return (
    <div className="임시화면">
      <p className="표시">임시 화면</p>
      {record === undefined ? <p>공개된 문서가 없습니다.</p> : <>
        <ul>
          {records.map((r, i) => (
            <li key={r.meta.id}>
              <button aria-pressed={i === selected} onClick={() => setSelected(i)}>{r.meta.id} {r.meta.title}</button>
            </li>
          ))}
        </ul>
        <Transcript record={record} assetUrls={assetUrls} />
      </>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
