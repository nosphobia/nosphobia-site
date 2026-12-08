# ConsoleLogin

부팅이 끝난 같은 콘솔 화면 오른쪽 구획에서 이름과 비밀번호를 받는 로그인 패널이다.

- **배치**: 관리국 휘장(92px, `con-amber` 선화)과 '단말 접속'(`con-ui`)을 입력칸 **위 가운데**에 둔다.
- **입력칸**: 이름표는 칸 위에(`con-label`, `con-muted`), 칸은 `con-panel` 바탕 + `con-field-line` 테두리, 입력값은 `con-text-bright`. 포커스는 `con-amber` 1px 외곽선.
- **버튼**: '접속 요청' 한 개. 투명 바탕 + `con-amber` 테두리.
- **보조 링크**: 가입 · 계정 찾기. 가운데 정렬.
- **문구는 한국어**다(UI). 로그인 실패 같은 응답은 시스템 메시지이므로 영어 한 줄로 BootLog 형식을 따른다(예: `auth: credentials rejected`).
- 로그인 클릭은 소리가 켜지는 순간으로 쓸 수 있다(기획 제안).
