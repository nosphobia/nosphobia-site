# design — Design System 복사본과 시안 원판

디자인 기준의 **원본은 Claude 앱의 「관리국 Design System」 아티팩트**다(첫 공개까지, 기술 설계 8절). 이 폴더는 구현용 복사본이다. 여기서 고치지 않는다 — 바꿔야 할 값은 `docs/작업_기록.md`에 적는다(AGENTS.md 4절 3번).

**마지막 복사: 2026-12-08** — Design System 판 `1796645736-a441`(12/7 화면 기준 FHD · 윈도 배율 반영판). 그 전 복사는 11/29 판 `1795935029-b04c`.

| 파일 | 내용 |
|---|---|
| `tokens.json` | 색 · 서체 · 간격 · 치수 토큰(단말 UI · 인트라넷 · 전산본 · 필름 면 · 화면 크기 포함) |
| `Design_System_README.md` | 브랜드 북 — 원칙 · 세 층 · 서체 표 · 부품 문법 · 화면 기준과 윈도 배율 · 바탕화면 · 인트라넷 머리 배너 · 문서(필름 면과 전산본) |
| `design-system.json` | Design System 설정(부품 목록 등) |
| `fonts/` | 갈무리 글꼴 5벌(woff2 — 갈무리11 · 11 굵게 · 14 · 9 · 모노11) + `Galmuri-OFL.txt`(사용 허락). 단말 UI(바탕화면 픽셀 층) 글꼴 |
| `components/<부품>/` | 부품 21종의 지침(`README.md`)과 미리보기(`preview.html`). 미리보기는 원판 마크업을 토큰 이름으로 바꾼 것 |
| `assets/` | 에셋 안내(PixelIcons · Cursors · Emblem의 README). 그림 파일 자체는 캔버스 자산이라 아직 못 옮김(아래) |
| `시안/` | 화면별 기준 시안 원판(`.dc.html`) — `시안/README.md` |

부품: 단말(OS) — Window · Taskbar · DesktopIcon · StartMenu · Notepad · TerminalInfo · AlertDialog · AlertDrawer · MemoBook / 인트라넷 — PortalHeader · PageHeader · MenuPanel · AccessDenied · RegisterList · DocumentPage / 문서 — FilmPage · Redaction · Cover / 콘솔 — ConsoleFrame · BootLog · ConsoleLogin.

- **콘솔 값은 아직 Design System에 반영되지 않았다**(콘솔 작동 시안 뒤 — `docs/콘솔_설계.md` 8절). ConsoleFrame · BootLog · ConsoleLogin 부품은 11/25 1판 그대로라 옛것이다. 그전까지 콘솔은 `docs/콘솔_설계.md`가 우선한다.
- **열람기 부품 · 토큰은 아직 Design System에 없다**(열람기 설계 10절). 그전까지 열람기 값은 `docs/열람기_작동_시안.md`와 `시안/열람기/` 원판을 따른다.
- **화면 기준**: FHD 1920 × 1080 기준 · HD 1280 × 720 최소 · 윈도 125 · 150% 배율 규칙은 `docs/화면기준_설계.md`와 `Design_System_README.md` '화면 기준과 윈도 배율' 절.
- **못 옮긴 것**: 픽셀 아이콘 · 커서 PNG · 휘장 그림처럼 캔버스에 자산(`/_blob/…`)으로 올린 그림 파일은 앱 세션의 도구로 내려받을 수 없어 아직 없다. 구현에서 필요해지면 작업 기록에 적고, 사용자가 캔버스에서 내보내거나 앱 세션이 다른 방법을 찾는다.
