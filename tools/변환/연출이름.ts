/** 연출 규칙에서 쓸 수 있는 이름. 출처: 기술 설계 6-2(12/12 — 프레임 대신 표식). */
export const triggerNames = [
  '문서 엶', '다시 엶', '끝까지 읽음', '절까지 읽음', '열람기 엶',
  '표식 봄', '필름 보기에서 표식 엶', '비침 확인', '음화로 봄', '다른 연출이 끝남',
] as const;

/** 계기가 요구하는 인자: 문서 이름 하나, 또는 문서 이름과 그 문서의 표식 하나. */
export const triggerArguments = {
  '문서 엶': 'document', '다시 엶': 'document', '끝까지 읽음': 'document',
  '절까지 읽음': 'document', '열람기 엶': 'document',
  '표식 봄': 'mark', '필름 보기에서 표식 엶': 'mark',
  '비침 확인': 'document', '음화로 봄': 'document',
} as const;

export const actionNames = [
  '전산본 바꾸기', '창 열기', '창 닫기', '창 여러 개 띄우기', '단말 상태 바꾸기',
  '톤 물듦', '소리', '표시등 깜빡임', '열람기 바늘', '열람기 출력 키',
  '문서 잠금 풀기', '숨은 층 열기', '단말 안내 창',
] as const;

/** 인자 맨 앞에 문서 이름을 적는 연출 부품(전산본 바꾸기는 따로 읽는다). */
export const documentActions: readonly string[] = ['창 열기', '창 닫기', '문서 잠금 풀기'];
