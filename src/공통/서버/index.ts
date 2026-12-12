import { 가짜서버 } from './가짜';
import type { 서버창구 } from './창구';
export type { 서버창구, 세션, 로그인결과, 진행기록 } from './창구';
export const 서버: 서버창구 = 가짜서버(window.localStorage);
