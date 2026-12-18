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
  /** 이 위원이 최종 제출한 시각. 없으면 null. */
  submittedAt: Date | null;
};

/** 맡은 모든 팀의 모든 항목이 저장됐는지. 팀이나 항목이 없으면 제출할 것이 없어 false. */
export function isSheetComplete(sheet: Pick<ScoringSheet, "teams" | "cells"> & { rubric: Pick<ScoringSheet["rubric"], "criteria"> }): boolean {
  const saved = new Set(sheet.cells.map((cell) => `${cell.teamId}:${cell.criterionId}`));
  return sheet.teams.length > 0 && sheet.rubric.criteria.length > 0
    && sheet.teams.every((team) => sheet.rubric.criteria.every((criterion) => saved.has(`${team.teamId}:${criterion.id}`)));
}
