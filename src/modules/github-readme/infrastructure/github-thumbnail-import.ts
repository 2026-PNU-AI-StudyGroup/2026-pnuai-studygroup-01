import { parseGithubRepo } from "@/modules/github-readme/domain/readme";
import { takeGithubQuota } from "@/modules/github-readme/infrastructure/github-rate-limit";
import { downloadGithubImage, fetchGithubReadme, type ReadmeFailure } from "@/modules/github-readme/infrastructure/github-readme-client";
import { storeGithubImage, teamImportAccess } from "@/modules/github-readme/infrastructure/github-showcase-import";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { ArtifactManagementService } from "@/modules/report/application/manage-reports";
import { PrismaArtifactRepository } from "@/modules/report/infrastructure/prisma-artifact-repository";
import { prisma } from "@/shared/infrastructure/database/prisma";

export type GithubThumbnailResult = "FILLED" | "SKIPPED" | "FORBIDDEN" | "NO_REPO" | "NO_IMAGE" | "RATE_LIMITED" | ReadmeFailure;

/**
 * README 첫 그림을 프로젝트 대표 이미지로 넣는다.
 *
 * replace 가 false 면 빈 칸만 채운다. 대표 이미지가 있거나 쇼케이스 사진을 하나라도 올린
 * 팀은 건너뛴다. 학생이 직접 넣은 그림을 덮지 않기 위해서다.
 *
 * 받은 그림은 학생이 올린 것과 같은 READY 파일로 만든 뒤 기존 setThumbnail 로 붙인다.
 * 권한, ATTACHED 승격, 이전 대표 이미지 정리를 그쪽이 맡는다. 붙이기에 실패한 READY 파일은
 * 정리 작업이 지운다.
 */
export async function importGithubThumbnail(
  actor: CurrentActor,
  input: { teamId: string; repoUrl: string; replace: boolean },
  now = new Date(),
): Promise<GithubThumbnailResult> {
  const repo = parseGithubRepo(input.repoUrl);
  if (!repo) return "NO_REPO";

  // 남의 팀에 그림을 받아 두는 일이 없게 GitHub 를 부르기 전에 먼저 막는다.
  const access = await teamImportAccess(actor, input.teamId, now);
  if (!access) return "FORBIDDEN";
  if (!input.replace && (access.thumbnailPath || access.imageCount > 0)) return "SKIPPED";

  if (!takeGithubQuota(actor.id)) return "RATE_LIMITED";
  const readme = await fetchGithubReadme(repo, { token: process.env.GITHUB_TOKEN || undefined });
  if (!readme.ok) return readme.reason;
  let image: Awaited<ReturnType<typeof downloadGithubImage>> = null;
  for (const url of readme.preview.imageUrls) {
    image = await downloadGithubImage(url);
    if (image) break;
  }
  if (!image) return "NO_IMAGE";

  const { fileId } = await storeGithubImage(actor, { teamId: input.teamId, name: `${repo.repo}-readme`, image }, now);
  if (!input.replace) {
    // 가져오는 사이 학생이 직접 올렸을 수 있다. 붙이기 직전에 빈 칸인지 다시 본다.
    const latest = await prisma.projectTeam.findUnique({
      where: { id: input.teamId },
      select: {
        project: { select: { thumbnailPath: true } },
        _count: { select: { artifacts: { where: { type: "IMAGE" } } } },
      },
    });
    if (!latest || latest.project.thumbnailPath || latest._count.artifacts > 0) {
      // 행을 지우면 DB 트리거가 객체 삭제를 예약한다.
      await prisma.storedFile.delete({ where: { id: fileId } });
      return "SKIPPED";
    }
  }
  await new ArtifactManagementService(new PrismaArtifactRepository(prisma)).setThumbnail(actor, { teamId: input.teamId, fileId }, now);
  return "FILLED";
}
