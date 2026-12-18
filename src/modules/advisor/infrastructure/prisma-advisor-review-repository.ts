import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { AdvisorAssignmentContext, AdvisorReviewRepository } from "@/modules/advisor/application/advisor-review";
import { scoringPhase } from "@/modules/advisor/domain/scoring-phase";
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

  // 잠근 뒤 단계를 다시 읽는다. 서비스가 읽은 뒤 마감되거나 확정된 경우를 막는다.
  private async lockScoring(transaction: Prisma.TransactionClient, teamId: string, rubricId: string) {
    await this.lockProgram(transaction, teamId);
    const [rubric, team] = await Promise.all([
      transaction.rubricDefinition.findUnique({ where: { id: rubricId }, select: { gradingDueAt: true, finalizedAt: true } }),
      transaction.projectTeam.findUnique({ where: { id: teamId }, select: { project: { select: { program: { select: { endsAt: true } } } } } }),
    ]);
    if (!rubric || !team) throw new AdvisorOperationError("채점표를 찾을 수 없습니다.");
    const phase = scoringPhase(rubric, team.project.program.endsAt, new Date());
    if (phase === "FINAL") throw new AdvisorOperationError("확정된 채점표입니다.");
    if (phase === "MEETING") throw new AdvisorOperationError("마감된 채점표입니다.");
  }

  private evaluationOf(transaction: Prisma.TransactionClient, input: { teamId: string; advisorId: string; rubricId: string }) {
    return transaction.advisorEvaluation.upsert({
      where: { projectTeamId_advisorId_rubricId: { projectTeamId: input.teamId, advisorId: input.advisorId, rubricId: input.rubricId } },
      create: { projectTeamId: input.teamId, advisorId: input.advisorId, rubricId: input.rubricId },
      update: {},
      select: { id: true },
    });
  }

  // points null 은 그 점수 행을 지운다(없으면 그대로)
  private async writeCell(transaction: Prisma.TransactionClient, evaluationId: string, criterionId: string, points: number | null) {
    if (points === null) {
      await transaction.advisorScore.deleteMany({ where: { evaluationId, criterionId } });
      return;
    }
    await transaction.advisorScore.upsert({
      where: { evaluationId_criterionId: { evaluationId, criterionId } },
      create: { evaluationId, criterionId, points },
      update: { points },
    });
  }

  async saveScores(input: { teamId: string; advisorId: string; rubricId: string; scores: Array<{ criterionId: string; points: number }> }) {
    await this.client.$transaction(async (transaction) => {
      await this.lockScoring(transaction, input.teamId, input.rubricId);
      const evaluation = await this.evaluationOf(transaction, input);
      for (const score of input.scores) await this.writeCell(transaction, evaluation.id, score.criterionId, score.points);
    });
    return true;
  }

  async saveSheet(input: {
    advisorId: string;
    rubricId: string;
    cells: Array<{ teamId: string; criterionId: string; points: number | null }>;
    notes: Array<{ teamId: string; note: string | null }>;
  }) {
    const teamIds = [...new Set([...input.cells, ...input.notes].map((entry) => entry.teamId))].sort();
    await this.client.$transaction(async (transaction) => {
      for (const teamId of teamIds) {
        await this.lockScoring(transaction, teamId, input.rubricId);
        const evaluation = await this.evaluationOf(transaction, { teamId, advisorId: input.advisorId, rubricId: input.rubricId });
        for (const cell of input.cells) if (cell.teamId === teamId) await this.writeCell(transaction, evaluation.id, cell.criterionId, cell.points);
        for (const entry of input.notes) {
          if (entry.teamId === teamId) await transaction.advisorEvaluation.update({ where: { id: evaluation.id }, data: { note: entry.note } });
        }
      }
    });
  }

  async addFeedback(input: { teamId: string; advisorId: string; body: string; createdAt: Date }) {
    const { teamId, ...feedback } = input;
    await this.client.advisorFeedback.create({ data: { ...feedback, projectTeamId: teamId } });
    return true;
  }
}
