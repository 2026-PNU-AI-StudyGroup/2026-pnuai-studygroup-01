export type ScoringPhase = "SCORING" | "MEETING" | "FINAL";

// 마감 시각과 같은 순간은 아직 채점 중이다(기존 now > gradingDueAt 기준)
export function scoringPhase(
  rubric: { gradingDueAt: Date; finalizedAt: Date | null },
  programEndsAt: Date,
  now: Date,
): ScoringPhase {
  if (rubric.finalizedAt || now > programEndsAt) return "FINAL";
  return now > rubric.gradingDueAt ? "MEETING" : "SCORING";
}

// 채점 중에는 심사위원을 겸하는 관리자도 다른 위원 점수를 못 본다
export function canSeeOtherJudges(phase: ScoringPhase, viewer: { isJudge: boolean; isAdmin: boolean }) {
  return phase !== "SCORING" || (viewer.isAdmin && !viewer.isJudge);
}
