// 목록 깊이 → 화면 표지. 작가는 1. 가. (1) (가)로 쓰고, 양식은 깊이에 따라 아래 꼴로 보인다(12/12 사용자 — 첫판).
// 2001년 공문 순서(1. → 가. → (1) → (가))와 맞출지는 디자인 세션 확인 대상: 이 표만 고치면 된다.
const 가나다 = Array.from('가나다라마바사아자차카타파하');

export function 목록표지(깊이: number, 순번: number): string {
  const 글자 = 가나다[순번 - 1];
  switch (깊이) {
    case 0: return `${순번})`;
    case 1: return 글자 ? `${글자})` : `${순번})`;
    case 2: return `(${순번})`;
    case 3: return 글자 ? `(${글자})` : `(${순번})`;
    default: return `${순번})`;
  }
}
