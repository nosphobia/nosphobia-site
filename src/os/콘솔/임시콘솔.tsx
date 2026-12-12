// 임시 콘솔 — 콘솔 외형 · 굴절 · 소리는 작동 시안 확정 뒤(기술 설계 1-2, 9-1 '뺄 것').
// 지금은 전원 켜기 → 이름 · 비밀번호 → 넘어감만 진짜다. 문구는 모두 임시 원고.
import { useState, type FormEvent } from 'react';
import { use관리국 } from '../../공통/저장소';

export function 임시콘솔() {
  const 로그인 = use관리국((s) => s.로그인);
  const [켜짐, 켜기] = useState(false);
  const [이름, 이름바꾸기] = useState('');
  const [비밀번호, 비밀번호바꾸기] = useState('');
  const [알림, 알림바꾸기] = useState('');

  async function 접속(e: FormEvent) {
    e.preventDefault();
    const r = await 로그인(이름, 비밀번호);
    if (!r.성공) 알림바꾸기('이름과 비밀번호를 입력하십시오.');
  }

  return (
    <div className="임시콘솔">
      <p className="임시콘솔-표시">임시 화면 — 콘솔은 작동 시안 확정 뒤</p>
      {!켜짐 ? (
        <button type="button" onClick={() => 켜기(true)}>전원 켜기</button>
      ) : (
        <form onSubmit={접속}>
          <label>이름 <input value={이름} onChange={(e) => 이름바꾸기(e.target.value)} autoFocus /></label>
          <label>비밀번호 <input type="password" value={비밀번호} onChange={(e) => 비밀번호바꾸기(e.target.value)} /></label>
          <button type="submit">접속</button>
          <p role="alert">{알림}</p>
        </form>
      )}
    </div>
  );
}
