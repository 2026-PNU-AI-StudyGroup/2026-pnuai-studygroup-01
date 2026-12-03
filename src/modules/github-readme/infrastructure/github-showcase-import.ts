import { createHash, randomUUID } from "node:crypto";

import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";

import { parseGithubRepo, type GithubRepo } from "@/modules/github-readme/domain/readme";
import { takeGithubQuota } from "@/modules/github-readme/infrastructure/github-rate-limit";
import { downloadGithubImage, fetchGithubReadme, type ReadmeFailure } from "@/modules/github-readme/infrastructure/github-readme-client";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import type { RasterImageType } from "@/modules/file/domain/upload-policy";
import { ArtifactManagementService, ArtifactRegistrationService, ShowcaseVideoService } from "@/modules/report/application/manage-reports";
import { PrismaArtifactRepository } from "@/modules/report/infrastructure/prisma-artifact-repository";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { objectStorageBucket, s3 } from "@/shared/infrastructure/object-storage/s3";

export const GITHUB_GALLERY_MAX = 10;

type TeamAccess = { thumbnailPath: string | null; imageCount: number };

/**
 * GitHub 를 부르기 전에 팀 권한을 먼저 본다. 남의 팀에 그림을 받아 두는 일이 없게 한다.
 * 조건은 결과물 저장의 authorizeTeam 과 같다(진행 중 주제, 확정된 팀, 학생은 수행 기간 안의 팀원,
 * 관리자는 언제나). 통과하지 못하면 null.
 */
export async function teamImportAccess(actor: CurrentActor, teamId: string, now: Date): Promise<TeamAccess | null> {
  const team = await prisma.projectTeam.findUnique({
    where: { id: teamId },
    select: {
      confirmedAt: true,
      project: { select: { thumbnailPath: true, status: true, program: { select: { executionStartsAt: true, executionEndsAt: true } } } },
      memberships: { where: { userId: actor.id, endedAt: null }, select: { id: true } },
      _count: { select: { artifacts: { where: { type: "IMAGE" } } } },
    },
  });
  if (!team || team.project.status !== "ACTIVE" || !team.confirmedAt) return null;
  if (actor.role !== "ADMIN") {
    const { executionStartsAt, executionEndsAt } = team.project.program;
    if (team.memberships.length === 0 || now < executionStartsAt || now > executionEndsAt) return null;
  }
  return { thumbnailPath: team.project.thumbnailPath, imageCount: team._count.artifacts };
}

/**
 * 서버가 받은 그림을 학생이 올린 것과 같은 READY 파일로 만든다. 붙이는 쪽(대표 이미지, 갤러리)이
 * 권한 확인과 ATTACHED 승격을 맡는다. 붙이지 못한 READY 파일은 정리 작업이 지운다.
 */
export async function storeGithubImage(
  actor: CurrentActor,
  input: { teamId: string; name: string; image: { bytes: Uint8Array; contentType: RasterImageType } },
  now: Date,
): Promise<{ fileId: string; sha256: string }> {
  const fileId = randomUUID();
  const objectKey = `teams/${input.teamId}/files/${fileId}`;
  const digest = createHash("sha256").update(input.image.bytes);
  const sha256 = digest.copy().digest("hex");
  await s3.send(new PutObjectCommand({
    Bucket: objectStorageBucket,
    Key: objectKey,
    Body: input.image.bytes,
    ContentType: input.image.contentType,
    ChecksumSHA256: digest.digest("base64"),
  }));
  const expiresAt = new Date(now.getTime() + 60 * 60 * 1000);
  try {
    await prisma.storedFile.create({
      data: {
        id: fileId,
        objectKey,
        uploadObjectKey: `staging/${input.teamId}/${fileId}`,
        projectTeamId: input.teamId,
        ownerId: actor.id,
        purpose: "ARTIFACT",
        consumer: "ARTIFACT",
        status: "READY",
        originalName: input.name.slice(0, 200),
        contentType: input.image.contentType,
        size: input.image.bytes.length,
        sha256,
        expiresAt,
        // 제약: cleanupAfter 는 expiresAt 보다 하루 이상 뒤
        cleanupAfter: new Date(expiresAt.getTime() + 24 * 60 * 60 * 1000),
        readyAt: now,
      },
    });
  } catch (error) {
    // DB 행이 없으면 정리 작업이 이 객체를 찾지 못한다. 직접 지우고 오류를 올린다.
    await s3.send(new DeleteObjectCommand({ Bucket: objectStorageBucket, Key: objectKey })).catch(() => undefined);
    throw error;
  }
  return { fileId, sha256 };
}

export type GithubShowcasePreview = {
  repoUrl: string;
  title: string;
  intro: string;
  imageUrls: string[];
  youtubeUrl: string | null;
  hasThumbnail: boolean;
  hasVideo: boolean;
  hasSourceCode: boolean;
};

export type GithubShowcasePreviewResult =
  | { ok: true; preview: GithubShowcasePreview }
  | { ok: false; reason: "FORBIDDEN" | "NO_REPO" | "RATE_LIMITED" | ReadmeFailure };

const repoUrlOf = (repo: GithubRepo) => `https://github.com/${repo.owner}/${repo.repo}`;

async function sourceCodeExists(teamId: string, repo: GithubRepo): Promise<boolean> {
  const links = await prisma.artifact.findMany({
    where: { projectTeamId: teamId, type: "SOURCE_CODE", externalUrl: { not: null } },
    select: { externalUrl: true },
  });
  return links.some(({ externalUrl }) => {
    const linked = externalUrl ? parseGithubRepo(externalUrl) : null;
    return linked?.owner === repo.owner && linked.repo === repo.repo;
  });
}

/** README 를 읽어 무엇을 어디에 채울지 보여 준다. 아무것도 저장하지 않는다. */
export async function previewGithubShowcase(
  actor: CurrentActor,
  input: { teamId: string; repoUrl: string },
  now = new Date(),
): Promise<GithubShowcasePreviewResult> {
  const repo = parseGithubRepo(input.repoUrl);
  if (!repo) return { ok: false, reason: "NO_REPO" };
  const access = await teamImportAccess(actor, input.teamId, now);
  if (!access) return { ok: false, reason: "FORBIDDEN" };
  if (!takeGithubQuota(actor.id)) return { ok: false, reason: "RATE_LIMITED" };
  const readme = await fetchGithubReadme(repo, { token: process.env.GITHUB_TOKEN || undefined, imageLimit: GITHUB_GALLERY_MAX });
  if (!readme.ok) return { ok: false, reason: readme.reason };
  const [video, hasSourceCode] = await Promise.all([
    prisma.artifact.count({ where: { projectTeamId: input.teamId, type: "PRESENTATION_VIDEO" } }),
    sourceCodeExists(input.teamId, repo),
  ]);
  return {
    ok: true,
    preview: {
      repoUrl: repoUrlOf(repo),
      title: readme.preview.title,
      intro: readme.preview.intro,
      imageUrls: readme.preview.imageUrls,
      youtubeUrl: readme.preview.youtubeUrl,
      hasThumbnail: Boolean(access.thumbnailPath),
      hasVideo: video > 0,
      hasSourceCode,
    },
  };
}

export type GithubShowcaseApplyInput = {
  teamId: string;
  repoUrl: string;
  /** null 이면 소개 글을 건드리지 않는다. */
  intro: string | null;
  /**
   * 그림은 주소가 아니라 README 그림 목록의 순번으로 받는다. 서버가 README 를 다시 읽어 주소를 찾으므로
   * 바깥에서 넣은 주소가 서버 요청으로 흘러들 길이 없다. null 이면 대표 이미지를 바꾸지 않는다.
   */
  thumbnailIndex: number | null;
  galleryIndexes: number[];
  /** README 의 유튜브 링크를 시연 영상으로 쓸지. */
  useVideo: boolean;
  addSourceCode: boolean;
};

export type GithubShowcaseApplyResult =
  | { ok: false; reason: "FORBIDDEN" | "NO_REPO" | "RATE_LIMITED" | ReadmeFailure }
  | {
    ok: true;
    intro: boolean;
    sourceCode: boolean;
    galleryAdded: number;
    galleryDuplicate: number;
    galleryFailed: number;
    thumbnail: "SET" | "FAILED" | null;
    video: "SET" | "FAILED" | null;
  };

/** 그림 주소에서 사진 제목을 만든다. 해시 같은 이름이면 순번 제목을 쓴다. */
function imageTitle(url: string, index: number): string {
  const name = decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "").replace(/\.[^.]+$/, "").trim();
  if (!name || /^[0-9a-f-]{16,}$/i.test(name)) return `README 사진 ${index + 1}`;
  return name.slice(0, 200);
}

/**
 * 고른 것만 저장한다. 부분마다 따로 시도해 하나가 실패해도 나머지는 남긴다.
 * 그림과 영상 주소는 서버가 README 에서 다시 찾는다. 갤러리는 같은 그림(sha256)이
 * 이미 붙어 있으면 건너뛰어 다시 가져와도 겹치지 않는다.
 */
export async function applyGithubShowcase(
  actor: CurrentActor,
  input: GithubShowcaseApplyInput,
  now = new Date(),
): Promise<GithubShowcaseApplyResult> {
  const repo = parseGithubRepo(input.repoUrl);
  if (!repo) return { ok: false, reason: "NO_REPO" };
  if (!await teamImportAccess(actor, input.teamId, now)) return { ok: false, reason: "FORBIDDEN" };
  // 미리 보기 뒤 README 가 바뀌었으면 순번은 새 목록 기준이다. 학생은 저장 뒤 결과를 화면에서 본다.
  if (!takeGithubQuota(actor.id)) return { ok: false, reason: "RATE_LIMITED" };
  const readme = await fetchGithubReadme(repo, { token: process.env.GITHUB_TOKEN || undefined, imageLimit: GITHUB_GALLERY_MAX });
  if (!readme.ok) return { ok: false, reason: readme.reason };
  const imageAt = (index: number) => readme.preview.imageUrls[index] ?? null;
  const writer = new PrismaArtifactRepository(prisma);
  const management = new ArtifactManagementService(writer);
  const registration = new ArtifactRegistrationService(writer);

  let intro = false;
  if (input.intro !== null) {
    try {
      await management.setShowcaseIntro(actor, { teamId: input.teamId, intro: input.intro }, now);
      intro = true;
    } catch { /* 결과에 false 로 남긴다 */ }
  }

  let sourceCode = false;
  if (input.addSourceCode && !await sourceCodeExists(input.teamId, repo)) {
    try {
      await registration.registerArtifact(actor, { teamId: input.teamId, type: "SOURCE_CODE", title: "소스 코드", externalUrl: repoUrlOf(repo) }, now);
      sourceCode = true;
    } catch { /* 결과에 false 로 남긴다 */ }
  }

  const attached = new Set((await prisma.storedFile.findMany({
    where: { projectTeamId: input.teamId, status: "ATTACHED" },
    select: { sha256: true },
  })).map(({ sha256 }) => sha256));
  let galleryAdded = 0;
  let galleryDuplicate = 0;
  let galleryFailed = 0;
  const galleryUrls = [...new Set(input.galleryIndexes)].map(imageAt).filter((url): url is string => url !== null);
  for (const [index, url] of galleryUrls.entries()) {
    try {
      const image = await downloadGithubImage(url);
      if (!image) {
        galleryFailed += 1;
        continue;
      }
      const sha256 = createHash("sha256").update(image.bytes).digest("hex");
      if (attached.has(sha256)) {
        galleryDuplicate += 1;
        continue;
      }
      const title = imageTitle(url, index);
      const stored = await storeGithubImage(actor, { teamId: input.teamId, name: title, image }, now);
      await registration.registerArtifact(actor, { teamId: input.teamId, type: "IMAGE", title, fileId: stored.fileId }, now);
      attached.add(stored.sha256);
      galleryAdded += 1;
    } catch {
      galleryFailed += 1;
    }
  }

  let thumbnail: "SET" | "FAILED" | null = null;
  const thumbnailUrl = input.thumbnailIndex === null ? null : imageAt(input.thumbnailIndex);
  if (input.thumbnailIndex !== null) {
    thumbnail = "FAILED";
    try {
      const image = thumbnailUrl ? await downloadGithubImage(thumbnailUrl) : null;
      if (image) {
        const stored = await storeGithubImage(actor, { teamId: input.teamId, name: `${repo.repo}-readme`, image }, now);
        await management.setThumbnail(actor, { teamId: input.teamId, fileId: stored.fileId }, now);
        thumbnail = "SET";
      }
    } catch { /* FAILED 로 남긴다 */ }
  }

  let video: "SET" | "FAILED" | null = null;
  const youtubeUrl = input.useVideo ? readme.preview.youtubeUrl : null;
  if (youtubeUrl !== null) {
    try {
      await new ShowcaseVideoService(writer).save(actor, { teamId: input.teamId, externalUrl: youtubeUrl }, now);
      video = "SET";
    } catch {
      video = "FAILED";
    }
  }

  return { ok: true, intro, sourceCode, galleryAdded, galleryDuplicate, galleryFailed, thumbnail, video };
}

/**
 * 프로젝트를 처음 올릴 때 README 를 한 번에 채운다. 가져오기 화면의 기본 선택과 같다.
 * 비어 있는 칸만 채우므로 학생이 이미 넣은 대표 이미지와 영상은 그대로 둔다.
 */
export async function importGithubShowcaseDefaults(
  actor: CurrentActor,
  input: { teamId: string; repoUrl: string },
  now = new Date(),
): Promise<GithubShowcaseApplyResult> {
  const preview = await previewGithubShowcase(actor, input, now);
  if (!preview.ok) return preview;
  const { imageUrls, intro, youtubeUrl, hasThumbnail, hasVideo, hasSourceCode } = preview.preview;
  return applyGithubShowcase(actor, {
    teamId: input.teamId,
    repoUrl: preview.preview.repoUrl,
    intro: intro.length > 0 ? intro : null,
    thumbnailIndex: !hasThumbnail && imageUrls.length > 0 ? 0 : null,
    galleryIndexes: imageUrls.map((_, index) => index),
    useVideo: Boolean(youtubeUrl) && !hasVideo,
    addSourceCode: !hasSourceCode,
  }, now);
}
