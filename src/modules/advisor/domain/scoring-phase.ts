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

export type StoredScore = { points: number; pointsAtDeadline: number | null; changedAfterDeadline: boolean };

export type ScoreWrite =
  | { action: "upsert"; data: StoredScore }
  | { action: "delete" }
  | { action: "noop" }
  | { action: "reject"; message: string };

export function nextScoreRecord(existing: StoredScore | null, points: number | null, phase: ScoringPhase): ScoreWrite {
  if (phase === "FINAL") return { action: "reject", message: "확정된 채점표입니다." };

  if (phase === "SCORING") {
    if (points === null) return existing ? { action: "delete" } : { action: "noop" };
    return { action: "upsert", data: { points, pointsAtDeadline: null, changedAfterDeadline: false } };
  }

  if (points === null) return { action: "reject", message: "마감 뒤에는 칸을 비울 수 없습니다." };
  // 처음 바꾸면 기존 값이, 이미 바꿨다면 처음 값이 마감 때 값이다(빈 칸이었으면 null)
  const atDeadline = existing?.changedAfterDeadline ? existing.pointsAtDeadline : (existing?.points ?? null);
  // 마감 때 값으로 되돌리면 바뀐 표시를 지운다
  if (atDeadline !== null && points === atDeadline) {
    return { action: "upsert", data: { points, pointsAtDeadline: null, changedAfterDeadline: false } };
  }
  return { action: "upsert", data: { points, pointsAtDeadline: atDeadline, changedAfterDeadline: true } };
}
