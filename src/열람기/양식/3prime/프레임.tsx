import type { Frame, RecordData } from '../../../공통/문서데이터.ts';
import { FilmBlock } from './블록.tsx';
import { FilmCover } from './표지.tsx';
import './양식.css';

const pad4 = (n: number) => String(n).padStart(4, '0');

// 3′ 필름 양식의 종이 한 장. 미색인처럼 문서가 없으면 문서 정보·쪽번호를 넣지 않는다.
export function FilmFrame({ record, reelId, frame, assetUrls }:
  { record?: RecordData; reelId: string; frame: Frame; assetUrls: Record<string, string> }) {
  const first = record?.meta.frames?.[0];
  const coverAtFirst = record?.frames.some(f => f.number === first && f.kind === '표지') ?? false;
  const pageNumber = first === undefined ? null : frame.number - first + (coverAtFirst ? 0 : 1);
  return (
    <div className="mf-wrap">
      <div className="mf-frame" id={`frame-${frame.number}`} data-frame={frame.number}>
        <span className="f-mark tl">{reelId}</span>
        <span className="f-mark tr">{pad4(frame.number)}</span>
        {frame.kind === '표지' ? <FilmCover record={record} frame={frame} />
          : frame.fullImage ? <FullImage frame={frame} assetUrls={assetUrls} />
          : (
            <div className="paper">
              <span className="hole a" aria-hidden="true" />
              <span className="hole b" aria-hidden="true" />
              <span className="cls t">對外秘</span>
              {frame.blocks.map((block, index) => <FilmBlock key={index} block={block} assetUrls={assetUrls} />)}
              {pageNumber !== null && <div className="pno">- {pageNumber} -</div>}
              <span className="cls b">對外秘</span>
            </div>
          )}
        <span className="f-blip" />
        <span className="f-mark bl">▸ {pad4(frame.number)} · 24×</span>
      </div>
    </div>
  );
}

// 임시 필름 마크업: 프레임 통째 이미지. 구멍·對外秘·쪽번호를 겹쳐 조판하지 않는다.
function FullImage({ frame, assetUrls }: { frame: Frame; assetUrls: Record<string, string> }) {
  const image = frame.blocks.find(b => b.kind === 'image');
  return (
    <div className="paper full-image">
      {image?.kind === 'image' && <img src={assetUrls[image.src]} alt={image.caption || `원본 프레임 ${frame.number}`} />}
    </div>
  );
}
