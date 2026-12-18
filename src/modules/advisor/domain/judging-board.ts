import { judgeTotal } from "@/modules/advisor/domain/judge-total";

export type JudgingCell = { judgeId: string; total: number; original: number; adjusted: boolean };
export type JudgingRow = { teamId: string; cells: JudgingCell[]; average: number; rank: number };
export type JudgeStatus = { judgeId: string; savedAt: Date | null; submittedAt: Date | null; filled: number; totalCells: number };

/** 높은 값부터 순위. 같으면 같은 순위(1, 2, 2, 4). 입력 순서대로 돌려준다. */
export function rankDescending(values: number[]): number[] {
  return values.map((value) => 1 + values.filter((other) => other > value).length);
}

/** 관리자 총합표. 저장 안 한 위원은 0점으로 평균에 들어간다. */
export function summarizeJudging(input: {
  criteria: Array<{ id: string; maxPoints: number }>;
  teams: Array<{ teamId: string }>;
  judges: Array<{ id: string }>;
  evaluations: Array<{ judgeId: string; teamId: string; adjustedTotal: number | null; scores: Array<{ criterionId: string; points: number; updatedAt: Date }> }>;
  submissions: Array<{ judgeId: string; submittedAt: Date }>;
}): { rows: JudgingRow[]; judges: JudgeStatus[] } {
  const criterionIds = new Set(input.criteria.map((criterion) => criterion.id));
  const teamIds = new Set(input.teams.map((team) => team.teamId));
  const evaluationOf = new Map(input.evaluations.map((evaluation) => [`${evaluation.teamId}:${evaluation.judgeId}`, evaluation]));
  const scoresOf = (evaluation: (typeof input.evaluations)[number]) => evaluation.scores.filter((score) => criterionIds.has(score.criterionId));

  const rows = input.teams.map((team) => {
    const cells = input.judges.map((judge) => {
      const evaluation = evaluationOf.get(`${team.teamId}:${judge.id}`);
      const points = evaluation ? scoresOf(evaluation).map((score) => score.points) : [];
      const adjustedTotal = evaluation?.adjustedTotal ?? null;
      return { judgeId: judge.id, total: judgeTotal(points, adjustedTotal), original: judgeTotal(points, null), adjusted: adjustedTotal !== null };
    });
    const average = cells.length ? cells.reduce((sum, cell) => sum + cell.total, 0) / cells.length : 0;
    return { teamId: team.teamId, cells, average };
  });
  const ranks = rankDescending(rows.map((row) => row.average));

  const judges = input.judges.map((judge) => {
    const scores = input.evaluations
      .filter((evaluation) => evaluation.judgeId === judge.id && teamIds.has(evaluation.teamId))
      .flatMap(scoresOf);
    const savedAt = scores.reduce<Date | null>((latest, score) => (!latest || score.updatedAt > latest ? score.updatedAt : latest), null);
    const submittedAt = input.submissions.find((submission) => submission.judgeId === judge.id)?.submittedAt ?? null;
    return { judgeId: judge.id, savedAt, submittedAt, filled: scores.length, totalCells: input.teams.length * input.criteria.length };
  });

  return { rows: rows.map((row, index) => ({ ...row, rank: ranks[index] })), judges };
}
