// 사이트 전체가 쓰는 저장소 하나. 시험은 상태만들기()로 따로 만든다(window를 건드리지 않게).
import { 서버 } from './서버';
import { 상태만들기 } from './상태';

export const use관리국 = 상태만들기(서버);
