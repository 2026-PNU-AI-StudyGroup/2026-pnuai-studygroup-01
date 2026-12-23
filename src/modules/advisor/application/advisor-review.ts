import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { AdvisorOperationError } from "@/modules/advisor/application/manage-advisors";
import { scoringPhase } from "@/modules/advisor/domain/scoring-phase";

export { AdvisorOperationError };

export const ADVISOR_FEEDBACK_MAX_LENGTH = 4000;
export const ADVISOR_NOTE_MAX_LENGTH = 500;

export type AdvisorAssignmentContext = {
  teamId: string;
  /** 공개된 프로젝트의 확정된 팀인지. 아니면 채점은 막고 의견만 받는다. */
  scorable: boolean;
  programEndsAt: Date;
  /** 이 위원이 최종 제출한 채점표. 제출하면 더 저장할 수 없다. */
  submittedRubricIds: string[];
  rubrics: Array<{ id: string; gradingDueAt: Date; finalizedAt: Date | null; criteria: Array<{ id: string; maxPoints: number }> }>;
};

/** 최종 제출 판단에 쓰는 위원 한 명의 채점표 상태. complete 는 맡은 모든 팀의 모든 항목이 저장됐는지. */
export type SheetProgress = { gradingDueAt: Date; finalizedAt: Date | null; programEndsAt: Date; complete: boolean; submitted: boolean };

/** 제출할 수 있는지. 서비스와 저장소(잠근 뒤)가 같은 기준으로 본다. */
export function assertSubmittable(progress: SheetProgress | null, now: Date): asserts progress is SheetProgress {
  if (!progress) throw new AdvisorOperationError("채점표를 찾을 수 없습니다.");
  const phase = scoringPhase(progress, progress.programEndsAt, now);
  if (phase === "FINAL") throw new AdvisorOperationError("확정된 채점표입니다.");
  if (phase === "MEETING") throw new AdvisorOperationError("마감된 채점표입니다.");
  if (!progress.submitted && !progress.complete) throw new AdvisorOperationError("모든 항목을 입력하고 저장한 뒤 제출할 수 있습니다.");
}

export interface AdvisorReviewRepository {
  findAssignment(advisorId: string, topicId: string): Promise<AdvisorAssignmentContext | null>;
  saveScores(input: { teamId: string; advisorId: string; rubricId: string; scores: Array<{ criterionId: string; points: number }> }): Promise<boolean>;
  saveSheet(input: {
    advisorId: string;
    rubricId: string;
    cells: Array<{ teamId: string; criterionId: string; points: number | null }>;
    notes: Array<{ teamId: string; note: string | null }>;
  }): Promise<void>;
  findSheetProgress(advisorId: string, rubricId: string): Promise<SheetProgress | null>;
  /** 잠근 뒤 assertSubmittable 로 다시 확인하고 제출 기록을 남긴다. 이미 있으면 그대로 둔다. */
  submitSheet(input: { advisorId: string; rubricId: string }): Promise<void>;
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

  // 채점 가능 여부와 채점표를 확인한다. 채점은 마감 전(SCORING)에만 받는다.
  private async scorableRubric(actor: CurrentActor, topicId: string, rubricId: string, now: Date) {
    const assignment = await this.assignmentOf(actor, topicId);
    if (!assignment.scorable) throw new AdvisorOperationError("팀이 확정된 공개 프로젝트만 채점할 수 있습니다.");
    if (assignment.rubrics.length === 0) throw new AdvisorOperationError("채점표가 준비되지 않았습니다.");
    const rubric = assignment.rubrics.find((candidate) => candidate.id === rubricId);
    if (!rubric) throw new AdvisorOperationError("채점표를 찾을 수 없습니다.");
    const phase = scoringPhase(rubric, assignment.programEndsAt, now);
    if (phase === "FINAL") throw new AdvisorOperationError("확정된 채점표입니다.");
    if (phase === "MEETING") throw new AdvisorOperationError("마감된 채점표입니다.");
    if (assignment.submittedRubricIds.includes(rubricId)) throw new AdvisorOperationError("제출한 채점표입니다.");
    return { assignment, rubric };
  }

  // 항목 존재, 정수, 배점 범위 검사. 폼 저장과 시트 저장이 함께 쓴다.
  private checkPoints(rubric: { criteria: Array<{ id: string; maxPoints: number }> }, criterionId: string, points: number) {
    const max = rubric.criteria.find((criterion) => criterion.id === criterionId)?.maxPoints;
    if (max === undefined) throw new AdvisorOperationError("채점 항목을 확인해 주세요.");
    if (!Number.isSafeInteger(points) || points < 0 || points > max) {
      throw new AdvisorOperationError("점수는 0부터 항목 배점까지만 입력할 수 있습니다.");
    }
  }

  async saveScores(
    actor: CurrentActor,
    input: { topicId: string; rubricId: string; scores: Array<{ criterionId: string; points: number }> },
    now = new Date(),
  ) {
    const { assignment, rubric } = await this.scorableRubric(actor, input.topicId, input.rubricId, now);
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
    });
    if (!saved) throw new AdvisorOperationError("점수를 저장하지 못했습니다.");
  }

  // 시트의 바뀐 칸을 한 번에 저장한다. 하나라도 잘못되면 아무것도 저장하지 않는다. points null 은 칸 비우기.
  async saveSheet(
    actor: CurrentActor,
    input: {
      rubricId: string;
      cells: Array<{ topicId: string; criterionId: string; points: number | null }>;
      notes: Array<{ topicId: string; note: string }>;
    },
    now = new Date(),
  ) {
    const teamOf = new Map<string, string>();
    const rubricOf = new Map<string, Awaited<ReturnType<AdvisorReviewService["scorableRubric"]>>["rubric"]>();
    for (const topicId of new Set([...input.cells, ...input.notes].map((entry) => entry.topicId))) {
      const { assignment, rubric } = await this.scorableRubric(actor, topicId, input.rubricId, now);
      teamOf.set(topicId, assignment.teamId);
      rubricOf.set(topicId, rubric);
    }
    const cells = input.cells.map((cell) => {
      // 칸 비우기(null)는 항목이 있는지만 확인한다
      this.checkPoints(rubricOf.get(cell.topicId)!, cell.criterionId, cell.points ?? 0);
      return { teamId: teamOf.get(cell.topicId)!, criterionId: cell.criterionId, points: cell.points };
    });
    const notes = input.notes.map((entry) => {
      const note = entry.note.trim();
      if (note.length > ADVISOR_NOTE_MAX_LENGTH) throw new AdvisorOperationError("메모는 500자까지 쓸 수 있습니다.");
      return { teamId: teamOf.get(entry.topicId)!, note: note || null };
    });
    await this.repository.saveSheet({ advisorId: actor.id, rubricId: input.rubricId, cells, notes });
  }

  // 최종 제출. 이미 제출했으면 그대로 성공한다.
  async submitSheet(actor: CurrentActor, input: { rubricId: string }, now = new Date()) {
    const progress = await this.repository.findSheetProgress(actor.id, input.rubricId);
    assertSubmittable(progress, now);
    if (progress.submitted) return;
    await this.repository.submitSheet({ advisorId: actor.id, rubricId: input.rubricId });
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
