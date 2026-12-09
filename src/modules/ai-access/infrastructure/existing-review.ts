import type { McpReviewPort } from "@/modules/ai-access/application/mcp-review";
import type { PrismaClient } from "@/generated/prisma/client";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { ReportDecisionService } from "@/modules/report/application/manage-reports";
import type { ApprovalDecision } from "@/modules/report/domain/report-policy";
import { PrismaReportDecisionRepository } from "@/modules/report/infrastructure/prisma-report-decision-repository";
import { DecideTopicApplicationService } from "@/modules/topic-application/application/decide-topic-application";
import { GetReceivedTopicApplicationService } from "@/modules/topic-application/application/get-received-topic-application";
import { ListReceivedTopicApplicationsService } from "@/modules/topic-application/application/list-received-topic-applications";
import type { ProfessorTopicApplicationStatus } from "@/modules/topic-application/application/topic-application-ports";
import { PrismaTopicApplicationDecisionRepository } from "@/modules/topic-application/infrastructure/prisma-topic-application-decision-repository";
import { PrismaTopicApplicationQueryRepository } from "@/modules/topic-application/infrastructure/prisma-topic-application-query-repository";

/** 교수 화면의 서버 액션과 같은 서비스를 같은 저장소로 부른다. */
export class ExistingReview implements McpReviewPort {
  constructor(private readonly client: PrismaClient) {}

  async listApplications(actor: CurrentActor, status?: ProfessorTopicApplicationStatus) {
    // shortcut: 최근 50건만 본다. 지원서가 더 많아지면 page 인자를 연다.
    return (await new ListReceivedTopicApplicationsService(new PrismaTopicApplicationQueryRepository(this.client)).execute(actor, 1, 50, status)).items;
  }

  getApplication(actor: CurrentActor, applicationId: string) {
    return new GetReceivedTopicApplicationService(new PrismaTopicApplicationQueryRepository(this.client)).execute(actor, applicationId);
  }

  async decideApplication(actor: CurrentActor, applicationId: string, accept: boolean, comment: string) {
    const service = new DecideTopicApplicationService(new PrismaTopicApplicationDecisionRepository(this.client));
    await (accept ? service.accept(actor, applicationId, comment) : service.reject(actor, applicationId, comment));
  }

  async aiEnabledTopicIds(topicIds: string[]) {
    if (topicIds.length === 0) return new Set<string>();
    const topics = await this.client.topic.findMany({
      where: { id: { in: topicIds }, program: { aiAccessEnabled: true } },
      select: { id: true },
    });
    return new Set(topics.map((topic) => topic.id));
  }

  decideReport(actor: CurrentActor, input: { reportVersionId: string; decision: ApprovalDecision; comment: string }) {
    return new ReportDecisionService(new PrismaReportDecisionRepository(this.client)).decide(actor, input);
  }
}
