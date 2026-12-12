// 사이트 전체가 쓰는 저장소 하나. 시험은 상태만들기()로 따로 만든다(window를 건드리지 않게).
import { 서버 } from './서버';
import { 상태만들기 } from './상태';

export const use관리국 = 상태만들기(서버);

// 개발 모드에서만: 캡처 · 비교 도구가 상태를 맞출 수 있게(배포 빌드에는 없다).
if (import.meta.env.DEV) (window as unknown as { 관리국: typeof use관리국 }).관리국 = use관리국;
