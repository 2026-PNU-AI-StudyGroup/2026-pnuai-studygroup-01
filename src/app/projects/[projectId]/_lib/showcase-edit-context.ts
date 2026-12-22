import { cache } from "react";

import { isFirstUpload } from "@/app/projects/[projectId]/_lib/first-upload";
import { canEditShowcase } from "@/app/projects/[projectId]/_lib/showcase-edit-rule";
import { loadTeamReportWorkspace } from "@/app/projects/[projectId]/_lib/team-workspace-data";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { parseGithubRepo } from "@/modules/github-readme/domain/readme";
import { TeamWorkspaceQueryService } from "@/modules/team/application/manage-team-workspace";
import { PrismaTeamWorkspaceQueryRepository } from "@/modules/team/infrastructure/prisma-team-workspace-query-repository";
import { prisma } from "@/shared/infrastructure/database/prisma";

type ReportWorkspace = Awaited<ReturnType<typeof loadTeamReportWorkspace>>["reportWorkspace"];
export type ShowcaseArtifact = ReportWorkspace["artifacts"][number];

/** 결과물 탭이 그리는 편집 부품에 넘기는 값. 공개 화면 편집도 같은 값을 쓴다. */
export function buildShowcaseEditData(reportWorkspace: ReportWorkspace) {
  const showcaseImages = reportWorkspace.artifacts
    .filter((artifact) => artifact.type === "IMAGE" && (artifact.fileId || artifact.externalUrl))
    .map((artifact) => ({
      id: artifact.id,
      title: artifact.title,
      src: artifact.externalUrl ?? `/api/files/${artifact.fileId}`,
    }));
  const showcaseVideo = reportWorkspace.artifacts.find((artifact) => artifact.type === "PRESENTATION_VIDEO");
  const githubArtifact = reportWorkspace.artifacts.find((artifact) => (
    artifact.type === "SOURCE_CODE" && artifact.externalUrl && parseGithubRepo(artifact.externalUrl)
  ));
  return {
    showcaseImages,
    showcaseVideo,
    githubUrl: githubArtifact?.externalUrl ?? undefined,
    githubArtifactId: githubArtifact?.id,
  };
}

export type ShowcaseEditContext = ReturnType<typeof buildShowcaseEditData> & {
  teamId: string;
  topicId: string;
  firstUpload: boolean;
  serviceUrl: string | null;
  thumbnailPath: string | null;
  intro: string;
  artifacts: ShowcaseArtifact[];
};

/** 공개 화면에서 편집을 켤 수 있으면 그 값을, 아니면 null. 권한은 결과물 탭과 같다. */
export const loadShowcaseEditContext = cache(async (topicId: string): Promise<ShowcaseEditContext | null> => {
  const actor = await getCurrentActor();
  if (!actor || actor.role === "ADVISOR") return null;
  // 작업 공간을 못 여는 사람에게 loadTeamReportWorkspace 는 404 를 던진다. 먼저 거른다.
  if (!await new TeamWorkspaceQueryService(new PrismaTeamWorkspaceQueryRepository(prisma)).canOpen(actor, topicId)) return null;
  const { workspace, reportWorkspace } = await loadTeamReportWorkspace(topicId);
  const canEdit = canEditShowcase({
    role: actor.role,
    status: workspace.status,
    canContribute: workspace.access.canContribute,
    executionStartsAt: workspace.schedule.executionStartsAt,
    executionEndsAt: workspace.schedule.executionEndsAt,
    now: new Date(),
  });
  if (!canEdit) return null;
  const serviceUrl = (await prisma.topic.findUnique({ where: { id: workspace.topicId }, select: { serviceUrl: true } }))?.serviceUrl ?? null;
  return {
    ...buildShowcaseEditData(reportWorkspace),
    teamId: workspace.id,
    topicId: workspace.topicId,
    firstUpload: isFirstUpload({
      isAdmin: actor.role === "ADMIN",
      canRegister: true,
      artifactCount: reportWorkspace.artifacts.length,
      showcaseIntro: reportWorkspace.showcaseIntro,
      thumbnailPath: reportWorkspace.thumbnailPath,
    }),
    serviceUrl,
    thumbnailPath: reportWorkspace.thumbnailPath ?? null,
    intro: reportWorkspace.showcaseIntro ?? workspace.topicDescription ?? "",
    artifacts: reportWorkspace.artifacts,
  };
});
