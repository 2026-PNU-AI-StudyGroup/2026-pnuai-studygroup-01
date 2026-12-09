import type { AnnouncementDraft, McpAdminPort } from "@/modules/ai-access/application/mcp-admin";
import { saveAnnouncementDraft } from "@/modules/ai-access/infrastructure/announcement-drafts";
import type { PrismaClient } from "@/generated/prisma/client";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { PrismaProjectProgramRepository } from "@/modules/project-program/infrastructure/prisma-project-program-repository";
import { ProjectVotingService } from "@/modules/project-voting/application/manage-project-voting";
import { PrismaProjectVotingRepository } from "@/modules/project-voting/infrastructure/prisma-project-voting-repository";
import { TopicApprovalService } from "@/modules/topic-approval/application/manage-topic-approvals";
import { PrismaTopicApprovalRepository } from "@/modules/topic-approval/infrastructure/prisma-topic-approval-repository";

/** 프로젝트 승인, 득표현황 화면과 같은 서비스를 같은 저장소로 부른다. */
export class ExistingAdmin implements McpAdminPort {
  constructor(private readonly client: PrismaClient) {}

  private approvals() {
    return new TopicApprovalService(new PrismaTopicApprovalRepository(this.client), new PrismaProjectProgramRepository(this.client));
  }

  async aiEnabledProgramIds(programIds: string[]) {
    if (programIds.length === 0) return new Set<string>();
    const programs = await this.client.projectProgram.findMany({ where: { id: { in: programIds }, aiAccessEnabled: true }, select: { id: true } });
    return new Set(programs.map((program) => program.id));
  }

  async listApprovals(actor: CurrentActor, status?: "PENDING" | "APPROVED" | "REJECTED") {
    // shortcut: 최근 50건만 본다. 더 많아지면 page 인자를 연다.
    return (await this.approvals().list(actor, 1, 50, status ? { status } : {})).items;
  }

  decideApproval(actor: CurrentActor, input: { requestId: string; decision: "APPROVE" | "REJECT"; reviewComment: string }) {
    // 서비스는 역할과 id 만 본다.
    return this.approvals().decide({ ...actor, name: "", email: "", image: null }, input);
  }

  voteResults(actor: CurrentActor, programId: string) {
    return new ProjectVotingService(new PrismaProjectVotingRepository(this.client)).getResults(actor, programId);
  }

  saveDraft(actor: CurrentActor, draft: AnnouncementDraft) {
    return saveAnnouncementDraft(actor.id, draft);
  }
}
