import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { AdvisorAssignmentContext, AdvisorReviewRepository } from "@/modules/advisor/application/advisor-review";
import { nextScoreRecord, scoringPhase, type ScoringPhase } from "@/modules/advisor/domain/scoring-phase";
import { AdvisorOperationError } from "@/modules/advisor/application/manage-advisors";
import { judgedTopicWhere } from "@/modules/advisor/infrastructure/prisma-advisor-invitation-query";

// 프로젝트 팀에 이미 배정된 채점표(ProjectTeamRubricEvaluation)를 그대로 사용한다.
// 공통 채점표와 해당 분과 채점표는 팀 생성 시 함께 배정되므로 여기서 다시 계산하지 않는다.
export async function findTeamRubrics(client: PrismaClient, teamId: string) {
  const assigned = await client.projectTeamRubricEvaluation.findMany({
    where: { projectTeamId: teamId, rubric: { archivedAt: null, legacy: false } },
    orderBy: [{ rubric: { position: "asc" } }, { createdAt: "asc" }],
    select: {
      rubric: {
        select: {
          id: true,
          title: true,
          gradingDueAt: true,
          finalizedAt: true,
          criteria: { orderBy: { position: "asc" }, select: { id: true, label: true, maxPoints: true } },
        },
      },
    },
  });
  return assigned.map((evaluation) => evaluation.rubric);
}

export class PrismaAdvisorReviewRepository implements AdvisorReviewRepository {
  constructor(private readonly client: PrismaClient) {}

  async findAssignment(advisorId: string, topicId: string): Promise<AdvisorAssignmentContext | null> {
    const topic = await this.client.topic.findFirst({
      where: { id: topicId, ...judgedTopicWhere(advisorId) },
      select: { status: true, program: { select: { endsAt: true } }, projectTeam: { select: { id: true, confirmedAt: true } } },
    });
    if (!topic?.projectTeam) return null;
    return {
      teamId: topic.projectTeam.id,
      // 내부 채점과 집계표처럼 공개된 프로젝트의 확정된 팀만 채점한다. 의견은 팀을 꾸리는 중에도 남길 수 있다.
      scorable: topic.status === "ACTIVE" && topic.projectTeam.confirmedAt !== null,
      programEndsAt: topic.program.endsAt,
      rubrics: await findTeamRubrics(this.client, topic.projectTeam.id),
    };
  }

  // 내부 채점과 같은 잠금. 관리자가 항목을 고치는 순간과 겹쳐 새 항목이 빠진 채 저장되지 않게 한다.
  private async lockProgram(transaction: Prisma.TransactionClient, teamId: string) {
    await transaction.$queryRaw(Prisma.sql`
      SELECT "project_program"."id" FROM "project_program"
      JOIN "topic" ON "topic"."programId" = "project_program"."id"
      JOIN "project_team" ON "project_team"."projectId" = "topic"."id"
      WHERE "project_team"."id" = ${teamId}
      FOR UPDATE OF "project_program"
    `);
  }

  // 잠근 뒤 단계를 다시 읽는다. 서비스가 읽은 뒤 관리자가 확정한 경우를 막는다.
  private async lockedPhase(transaction: Prisma.TransactionClient, teamId: string, rubricId: string) {
    await this.lockProgram(transaction, teamId);
    const [rubric, team] = await Promise.all([
      transaction.rubricDefinition.findUnique({ where: { id: rubricId }, select: { gradingDueAt: true, finalizedAt: true } }),
      transaction.projectTeam.findUnique({ where: { id: teamId }, select: { project: { select: { program: { select: { endsAt: true } } } } } }),
    ]);
    if (!rubric || !team) throw new AdvisorOperationError("채점표를 찾을 수 없습니다.");
    const phase = scoringPhase(rubric, team.project.program.endsAt, new Date());
    if (phase === "FINAL") throw new AdvisorOperationError("확정된 채점표입니다.");
    return phase;
  }

  private evaluationOf(transaction: Prisma.TransactionClient, input: { teamId: string; advisorId: string; rubricId: string }) {
    return transaction.advisorEvaluation.upsert({
      where: { projectTeamId_advisorId_rubricId: { projectTeamId: input.teamId, advisorId: input.advisorId, rubricId: input.rubricId } },
      create: { projectTeamId: input.teamId, advisorId: input.advisorId, rubricId: input.rubricId },
      update: {},
      select: { id: true },
    });
  }

  // 기존 값을 읽어 단계별 기록 규칙(nextScoreRecord)을 적용한다. reject 는 오류로 던진다.
  private async writeCell(transaction: Prisma.TransactionClient, evaluationId: string, criterionId: string, points: number | null, phase: ScoringPhase) {
    const where = { evaluationId_criterionId: { evaluationId, criterionId } };
    const existing = await transaction.advisorScore.findUnique({
      where,
      select: { points: true, pointsAtDeadline: true, changedAfterDeadline: true },
    });
    const write = nextScoreRecord(existing, points, phase);
    if (write.action === "reject") throw new AdvisorOperationError(write.message);
    if (write.action === "delete") await transaction.advisorScore.delete({ where });
    else if (write.action === "upsert") {
      await transaction.advisorScore.upsert({ where, create: { evaluationId, criterionId, ...write.data }, update: write.data });
    }
  }

  async saveScores(input: { teamId: string; advisorId: string; rubricId: string; scores: Array<{ criterionId: string; points: number }>; phase: ScoringPhase }) {
    await this.client.$transaction(async (transaction) => {
      const phase = await this.lockedPhase(transaction, input.teamId, input.rubricId);
      const evaluation = await this.evaluationOf(transaction, input);
      for (const score of input.scores) await this.writeCell(transaction, evaluation.id, score.criterionId, score.points, phase);
    });
    return true;
  }

  async saveCell(input: { teamId: string; advisorId: string; rubricId: string; criterionId: string; points: number | null; phase: ScoringPhase }) {
    await this.client.$transaction(async (transaction) => {
      const phase = await this.lockedPhase(transaction, input.teamId, input.rubricId);
      const evaluation = await this.evaluationOf(transaction, input);
      await this.writeCell(transaction, evaluation.id, input.criterionId, input.points, phase);
    });
  }

  async saveNote(input: { teamId: string; advisorId: string; rubricId: string; note: string | null }) {
    await this.client.$transaction(async (transaction) => {
      await this.lockedPhase(transaction, input.teamId, input.rubricId);
      await transaction.advisorEvaluation.upsert({
        where: { projectTeamId_advisorId_rubricId: { projectTeamId: input.teamId, advisorId: input.advisorId, rubricId: input.rubricId } },
        create: { projectTeamId: input.teamId, advisorId: input.advisorId, rubricId: input.rubricId, note: input.note },
        update: { note: input.note },
      });
    });
  }

  async addFeedback(input: { teamId: string; advisorId: string; body: string; createdAt: Date }) {
    const { teamId, ...feedback } = input;
    await this.client.advisorFeedback.create({ data: { ...feedback, projectTeamId: teamId } });
    return true;
  }
}
