# Cursors

단말(OS) 층의 픽셀 커서(12/06). `cursor-arrow` = 화살표(12 × 19칸을 2배, 기준점 0 0). `cursor-busy0`~`3` = 기다림 커서 네 프레임(16칸 × 2, 기준점 16 16) — 관리국 휘장이 도는 그림으로, 130ms마다 바꾼다. **인트라넷을 열 때만** 0.6초 쓰고, 다른 창은 바로 뜬다. 휘장 프레임은 임시 휘장에서 옮긴 것이라 새 심볼이 정해지면 바꾼다.

CSS: `cursor: url(<cursor-arrow>) 0 0, default` · `cursor: url(<cursor-busyN>) 16 16, wait`.
