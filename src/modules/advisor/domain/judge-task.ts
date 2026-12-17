import type { ScoringPhase } from "./scoring-phase";

export type JudgeRubricStatus = { rubricId: string; title: string; gradingDueAt: Date; phase: ScoringPhase; totalTeams: number; completeTeams: number; filledCells: number };
export type JudgeTask =
  | { kind: "UPCOMING"; rubricId: string; title: string; dueAt: Date }
  | { kind: "SCORE"; rubricId: string; title: string; dueAt: Date; remaining: number; total: number }
  | { kind: "DONE_EARLY"; rubricId: string; title: string; dueAt: Date }
  | { kind: "MEETING"; rubricId: string; title: string }
  | { kind: "FINISHED" };

// 서울 달력 날짜 번호. 한국은 서머타임이 없어 9시간 더하면 된다
const seoulDay = (date: Date) => Math.floor((date.getTime() + 9 * 3_600_000) / 86_400_000);

// 정리 회의 중인 채점표보다 오늘 채점할 것이 먼저다. 어제 회의가 안 끝나도 오늘 시트로 갈 길이 있어야 한다
const rank = { SCORE: 0, DONE_EARLY: 1, MEETING: 2, UPCOMING: 3 } as const;

export function nextJudgeTask(rubrics: JudgeRubricStatus[], now: Date): JudgeTask {
  const tasks = rubrics
    // 팀이 없는 채점표는 할 일이 없다
    .filter((rubric) => rubric.totalTeams > 0 && (rubric.phase === "SCORING" || rubric.phase === "MEETING"))
    .sort((a, b) => a.gradingDueAt.getTime() - b.gradingDueAt.getTime())
    .map((rubric): Exclude<JudgeTask, { kind: "FINISHED" }> => {
      const base = { rubricId: rubric.rubricId, title: rubric.title, dueAt: rubric.gradingDueAt };
      if (rubric.phase === "MEETING") return { kind: "MEETING", rubricId: rubric.rubricId, title: rubric.title };
      // 내일 심사가 "N팀 남음"으로 보이지 않게 시작 전을 먼저 가른다
      if (rubric.filledCells === 0 && seoulDay(rubric.gradingDueAt) !== seoulDay(now)) return { kind: "UPCOMING", ...base };
      return rubric.completeTeams < rubric.totalTeams
        ? { kind: "SCORE", ...base, remaining: rubric.totalTeams - rubric.completeTeams, total: rubric.totalTeams }
        : { kind: "DONE_EARLY", ...base };
    });
  // 정렬은 안정적이라 같은 종류끼리는 마감이 가까운 것이 앞에 온다
  return tasks.sort((a, b) => rank[a.kind] - rank[b.kind])[0] ?? { kind: "FINISHED" };
}
