import type { McpShowcaseWriter } from "@/modules/ai-access/application/mcp-showcase";
import { parseGithubRepo } from "@/modules/github-readme/domain/readme";
import { importGithubThumbnail } from "@/modules/github-readme/infrastructure/github-thumbnail-import";
import { githubFailureMessage } from "@/modules/github-readme/ui/github-readme-messages";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import {
  ArtifactManagementService,
  ArtifactRegistrationService,
  ShowcaseVideoService,
} from "@/modules/report/application/manage-reports";
import { PrismaArtifactRepository } from "@/modules/report/infrastructure/prisma-artifact-repository";
import { TeamProjectInfoService } from "@/modules/team/application/manage-team-project-info";
import { PrismaTeamProjectInfoRepository } from "@/modules/team/infrastructure/prisma-team-project-info-repository";
import { prisma } from "@/shared/infrastructure/database/prisma";

// 웹 결과물 화면의 서버 액션이 부르는 서비스를 그대로 쓴다. 규칙이 두 군데로 갈라지지 않게.
export class ExistingShowcaseWriter implements McpShowcaseWriter {
  private readonly artifacts = new PrismaArtifactRepository(prisma);

  async setIntro(actor: CurrentActor, teamId: string, intro: string) {
    await new ArtifactManagementService(this.artifacts).setShowcaseIntro(actor, { teamId, intro });
  }

  async setVideo(actor: CurrentActor, teamId: string, url: string) {
    await new ShowcaseVideoService(this.artifacts).save(actor, { teamId, externalUrl: url });
  }

  async replaceGithub(actor: CurrentActor, teamId: string, url: string, oldArtifactIds: string[]) {
    if (!parseGithubRepo(url)) throw new Error("GitHub 저장소 주소(https://github.com/아이디/저장소)를 넣어 주세요.");
    // 새 링크를 먼저 달고 옛 링크를 지운다. 중간에 실패해도 링크가 하나도 없는 상태는 남지 않는다.
    await new ArtifactRegistrationService(this.artifacts).registerArtifact(actor, {
      teamId,
      type: "SOURCE_CODE",
      title: "GitHub 저장소",
      externalUrl: url,
    });
    const management = new ArtifactManagementService(this.artifacts);
    for (const artifactId of oldArtifactIds) await management.removeArtifact(actor, { artifactId, teamId });
    const thumbnail = await importGithubThumbnail(actor, { teamId, repoUrl: url, replace: false }).catch(() => null);
    return { thumbnailFilled: thumbnail === "FILLED" };
  }

  async setServiceUrl(actor: CurrentActor, teamId: string, url: string) {
    const service = new TeamProjectInfoService(new PrismaTeamProjectInfoRepository(prisma));
    const current = await service.getForEdit(actor, teamId);
    await service.update(actor, teamId, { title: current.title, description: current.description, serviceUrl: url });
  }

  async setThumbnailFile(actor: CurrentActor, teamId: string, uploadId: string) {
    await new ArtifactManagementService(this.artifacts).setThumbnail(actor, { teamId, fileId: uploadId });
  }

  async importThumbnail(actor: CurrentActor, teamId: string, repoUrl: string) {
    const result = await importGithubThumbnail(actor, { teamId, repoUrl, replace: true });
    if (result === "FILLED") return;
    if (result === "SKIPPED") throw new Error(githubFailureMessage("NO_IMAGE"));
    throw new Error(githubFailureMessage(result));
  }
}
