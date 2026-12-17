import type { ScoringSheet } from "../infrastructure/prisma-scoring-sheet-query";

export type SummaryRow = {
  teamId: string;
  totals: Array<{ judgeId: string; total: number | null; filled: number; originalTotal: number | null }>;
  average: number | null;
  gap: number | null;
  gapLarge: boolean;
};

// 모든 항목을 채운 위원만 합계에 넣는다. 평균 정렬은 화면에서 하므로 teams 순서를 그대로 둔다
export function summarizeSheet(sheet: Pick<ScoringSheet, "rubric" | "teams" | "judges" | "cells">): SummaryRow[] {
  const criterionIds = new Set(sheet.rubric.criteria.map((criterion) => criterion.id));
  const maxSum = sheet.rubric.criteria.reduce((sum, criterion) => sum + criterion.maxPoints, 0);

  return sheet.teams.map((team) => {
    const totals = sheet.judges.map((judge) => {
      const cells = sheet.cells.filter((cell) => cell.teamId === team.teamId && cell.judgeId === judge.id && criterionIds.has(cell.criterionId));
      const sum = cells.reduce((acc, cell) => acc + cell.points, 0);
      // 마감 뒤 채운 빈 칸은 원래 0 점으로 센다
      const original = cells.reduce((acc, cell) => acc + (cell.changedAfterDeadline ? (cell.pointsAtDeadline ?? 0) : cell.points), 0);
      return {
        judgeId: judge.id,
        total: criterionIds.size > 0 && cells.length === criterionIds.size ? sum : null,
        filled: cells.length,
        originalTotal: cells.some((cell) => cell.changedAfterDeadline) ? original : null,
      };
    });
    const done = totals.flatMap((entry) => (entry.total === null ? [] : [entry.total]));
    const gap = done.length >= 2 ? Math.max(...done) - Math.min(...done) : null;
    return {
      teamId: team.teamId,
      totals,
      average: done.length ? done.reduce((sum, total) => sum + total, 0) / done.length : null,
      gap,
      gapLarge: gap !== null && gap >= maxSum * 0.2,
    };
  });
}
