import type { ScoringPhase } from "./scoring-phase";

export type SheetCell = { judgeId: string; teamId: string; criterionId: string; points: number };
type SheetNote = { judgeId: string; teamId: string; note: string };

/** 심사위원 한 명의 시트. cells 와 notes 는 그 위원 것만 담는다. */
export type ScoringSheet = {
  rubric: { id: string; title: string; gradingDueAt: Date; finalizedAt: Date | null; programId: string; programName: string; programEndsAt: Date; criteria: Array<{ id: string; label: string; maxPoints: number }> };
  phase: ScoringPhase;
  teams: Array<{ teamId: string; topicId: string; number: number | null; name: string; projectTitle: string }>;
  cells: SheetCell[];
  notes: SheetNote[];
};
