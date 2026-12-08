// 화면 캡처 도구 — 설치된 Chrome으로 기술 설계 1-1의 시험 화면들을 한 번에 찍는다.
// 쓰는 법: npm run 캡처 -- --나갈곳 <폴더> [--주소 http://localhost:5173] [--준비 "<페이지에서 돌릴 JS 식>"] [--화면 FHD,125] [--세션 없음]
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright-core';

const 화면들 = [
  { 이름: 'FHD', 폭: 1920, 높이: 1080, 배율: 1 },
  { 이름: 'FHD안쪽', 폭: 1920, 높이: 950, 배율: 1 },
  { 이름: 'HD', 폭: 1280, 높이: 720, 배율: 1 },
  { 이름: 'HD안쪽', 폭: 1280, 높이: 600, 배율: 1 },
  { 이름: '125', 폭: 1536, 높이: 864, 배율: 1.25 },
  { 이름: '150', 폭: 1280, 높이: 720, 배율: 1.5 },
];

const { values: 인자 } = parseArgs({
  options: {
    나갈곳: { type: 'string' }, 주소: { type: 'string', default: 'http://localhost:5173/' },
    준비: { type: 'string' }, 화면: { type: 'string' }, 세션: { type: 'string', default: '있음' },
  },
});
if (!인자.나갈곳) { console.error('--나갈곳 <폴더>를 주십시오.'); process.exit(1); }
const 나갈곳 = resolve(인자.나갈곳);
mkdirSync(나갈곳, { recursive: true });
const 고른 = 인자.화면 ? 화면들.filter((h) => 인자.화면!.split(',').includes(h.이름)) : 화면들;

let 브라우저;
// --hide-scrollbars(Playwright 기본)를 빼야 실제 브라우저처럼 스크롤 막대가 자리를 차지한다
try { 브라우저 = await chromium.launch({ channel: 'chrome', ignoreDefaultArgs: ['--hide-scrollbars'] }); }
catch { console.error('Chrome을 찾지 못했습니다.'); process.exit(1); }

for (const h of 고른) {
  const 맥락 = await 브라우저.newContext({ viewport: { width: h.폭, height: h.높이 }, deviceScaleFactor: h.배율 });
  const 쪽 = await 맥락.newPage();
  const 오류: string[] = [];
  쪽.on('pageerror', (e) => 오류.push(String(e)));
  await 쪽.goto(인자.주소!);
  if (인자.세션 === '있음') {
    // 견본 세션 — 콘솔을 건너뛰고 바탕화면부터 찍는다
    await 쪽.evaluate(() => localStorage.setItem('관리국:세션', JSON.stringify({ 이름: '[이용자 이름]', 접속시각: new Date(2026, 11, 8, 3, 42).toISOString() })));
    await 쪽.reload();
  }
  await 쪽.waitForLoadState('networkidle');
  if (인자.준비) await 쪽.evaluate(`(async () => { ${인자.준비} })()`);
  await 쪽.evaluate(() => document.fonts.ready);
  await 쪽.waitForTimeout(400);
  const 파일 = join(나갈곳, `${h.이름}.png`);
  await 쪽.screenshot({ path: 파일 });
  console.log(`${h.이름} ${h.폭}×${h.높이} @${h.배율} → ${파일}${오류.length ? `  오류: ${오류.join(' | ')}` : ''}`);
  await 맥락.close();
}
await 브라우저.close();
