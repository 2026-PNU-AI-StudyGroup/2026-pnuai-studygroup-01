import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { AdvisorOperationError } from "@/modules/advisor/application/manage-advisors";
import { scoringPhase, type ScoringPhase } from "@/modules/advisor/domain/scoring-phase";

export { AdvisorOperationError };

export const ADVISOR_FEEDBACK_MAX_LENGTH = 4000;
export const ADVISOR_NOTE_MAX_LENGTH = 500;

export type AdvisorAssignmentContext = {
  teamId: string;
  /** 공개된 프로젝트의 확정된 팀인지. 아니면 채점은 막고 의견만 받는다. */
  scorable: boolean;
  programEndsAt: Date;
  rubrics: Array<{ id: string; gradingDueAt: Date; finalizedAt: Date | null; criteria: Array<{ id: string; maxPoints: number }> }>;
};

export interface AdvisorReviewRepository {
  findAssignment(advisorId: string, topicId: string): Promise<AdvisorAssignmentContext | null>;
  saveScores(input: { teamId: string; advisorId: string; rubricId: string; scores: Array<{ criterionId: string; points: number }>; phase: ScoringPhase }): Promise<boolean>;
  saveCell(input: { teamId: string; advisorId: string; rubricId: string; criterionId: string; points: number | null; phase: ScoringPhase }): Promise<void>;
  saveNote(input: { teamId: string; advisorId: string; rubricId: string; note: string | null }): Promise<void>;
  addFeedback(input: { teamId: string; advisorId: string; body: string; createdAt: Date }): Promise<boolean>;
}

export class AdvisorReviewService {
  constructor(private readonly repository: AdvisorReviewRepository) {}

  private async assignmentOf(actor: CurrentActor, topicId: string) {
    // 교수, 관리자도 심사위원으로 지정되면 같은 길로 채점한다. 심사하는 프로그램인지는 저장소가 거른다.
    const assignment = await this.repository.findAssignment(actor.id, topicId);
    if (!assignment) throw new AdvisorOperationError("심사하는 프로그램의 프로젝트가 아닙니다.");
    return assignment;
  }

  // 채점 가능 여부와 채점표를 확인하고, 마감 뒤 확정 전까지는 수정을 받는 단계(phase)를 돌려준다.
  private async scorableRubric(actor: CurrentActor, topicId: string, rubricId: string, now: Date) {
    const assignment = await this.assignmentOf(actor, topicId);
    if (!assignment.scorable) throw new AdvisorOperationError("팀이 확정된 공개 프로젝트만 채점할 수 있습니다.");
    if (assignment.rubrics.length === 0) throw new AdvisorOperationError("채점표가 준비되지 않았습니다.");
    const rubric = assignment.rubrics.find((candidate) => candidate.id === rubricId);
    if (!rubric) throw new AdvisorOperationError("채점표를 찾을 수 없습니다.");
    const phase = scoringPhase(rubric, assignment.programEndsAt, now);
    if (phase === "FINAL") throw new AdvisorOperationError("확정된 채점표입니다.");
    return { assignment, rubric, phase };
  }

  // 항목 존재, 정수, 배점 범위 검사. 폼 저장과 칸 저장이 함께 쓴다.
  private checkPoints(rubric: { criteria: Array<{ id: string; maxPoints: number }> }, criterionId: string, points: number) {
    const max = rubric.criteria.find((criterion) => criterion.id === criterionId)?.maxPoints;
    if (max === undefined) throw new AdvisorOperationError("채점 항목을 확인해 주세요.");
    if (!Number.isSafeInteger(points) || points < 0 || points > max) {
      throw new AdvisorOperationError("점수는 0부터 항목 배점까지만 입력할 수 있습니다.");
    }
  }

  // 채점은 확정 전까지 받는다. 마감 뒤에는 정리 회의 수정으로 기록된다.
  async saveScores(
    actor: CurrentActor,
    input: { topicId: string; rubricId: string; scores: Array<{ criterionId: string; points: number }> },
    now = new Date(),
  ) {
    const { assignment, rubric, phase } = await this.scorableRubric(actor, input.topicId, input.rubricId, now);
    const submitted = new Set<string>();
    for (const score of input.scores) {
      this.checkPoints(rubric, score.criterionId, score.points);
      submitted.add(score.criterionId);
    }
    if (submitted.size !== rubric.criteria.length) throw new AdvisorOperationError("모든 항목의 점수를 입력해 주세요.");

    const saved = await this.repository.saveScores({
      teamId: assignment.teamId,
      advisorId: actor.id,
      rubricId: rubric.id,
      scores: input.scores,
      phase,
    });
    if (!saved) throw new AdvisorOperationError("점수를 저장하지 못했습니다.");
  }

  // 시트에서 칸 하나만 저장한다. null 은 칸 비우기.
  async saveCell(
    actor: CurrentActor,
    input: { topicId: string; rubricId: string; criterionId: string; points: number | null },
    now = new Date(),
  ) {
    const { assignment, rubric, phase } = await this.scorableRubric(actor, input.topicId, input.rubricId, now);
    // 칸 비우기(null)는 항목이 있는지만 확인한다
    this.checkPoints(rubric, input.criterionId, input.points ?? 0);
    await this.repository.saveCell({
      teamId: assignment.teamId,
      advisorId: actor.id,
      rubricId: rubric.id,
      criterionId: input.criterionId,
      points: input.points,
      phase,
    });
  }

  async saveNote(actor: CurrentActor, input: { topicId: string; rubricId: string; note: string }, now = new Date()) {
    const { assignment, rubric } = await this.scorableRubric(actor, input.topicId, input.rubricId, now);
    const note = input.note.trim();
    if (note.length > ADVISOR_NOTE_MAX_LENGTH) throw new AdvisorOperationError("메모는 500자까지 쓸 수 있습니다.");
    await this.repository.saveNote({ teamId: assignment.teamId, advisorId: actor.id, rubricId: rubric.id, note: note || null });
  }

  async addFeedback(actor: CurrentActor, input: { topicId: string; body: string }, now = new Date()) {
    const assignment = await this.assignmentOf(actor, input.topicId);
    if (now > assignment.programEndsAt) throw new AdvisorOperationError("프로그램이 종료되어 더 이상 작성할 수 없습니다.");
    const body = input.body.trim();
    if (body.length < 1 || body.length > ADVISOR_FEEDBACK_MAX_LENGTH) throw new AdvisorOperationError("피드백 내용을 확인해 주세요.");
    const saved = await this.repository.addFeedback({ teamId: assignment.teamId, advisorId: actor.id, body, createdAt: now });
    if (!saved) throw new AdvisorOperationError("피드백을 저장하지 못했습니다.");
  }
}
