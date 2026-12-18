/** 위원 합계. 관리자가 고친 값이 있으면 그것, 없으면 항목 점수의 합. */
export function judgeTotal(points: number[], adjustedTotal: number | null): number {
  return adjustedTotal ?? points.reduce((sum, point) => sum + point, 0);
}
