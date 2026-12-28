"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  applyGithubShowcase,
  GITHUB_GALLERY_MAX,
  previewGithubShowcase,
  type GithubShowcasePreview,
} from "@/modules/github-readme/infrastructure/github-showcase-import";
import { githubFailureMessage, README_FAILURE_MESSAGES } from "@/modules/github-readme/ui/github-readme-messages";
import { getCurrentOperationalActor } from "@/modules/identity/infrastructure/operational-actor";
import { SHOWCASE_INTRO_MAX_LENGTH } from "@/modules/report/domain/report-policy";

export type GithubShowcasePreviewState =
  | { status: "success"; preview: GithubShowcasePreview }
  | { status: "error"; message: string; reason?: "NO_README" | "NOT_FOUND" | "GITHUB_LIMIT" };

export type GithubShowcaseApplyState = { status: "success" | "error"; message: string };

const FORBIDDEN_MESSAGE = "이 프로젝트의 결과물을 올릴 권한이 없습니다.";

/** README 를 읽어 무엇을 채울지 돌려준다. 저장하지 않는다. */
export async function previewGithubShowcaseAction(teamId: string, repoUrl: string): Promise<GithubShowcasePreviewState> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  const parsed = z.object({ teamId: z.string().uuid(), repoUrl: z.string().trim().max(2048) }).safeParse({ teamId, repoUrl });
  if (!parsed.success) return { status: "error", message: README_FAILURE_MESSAGES.NO_REPO };
  try {
    const result = await previewGithubShowcase(actor, parsed.data);
    if (result.ok) return { status: "success", preview: result.preview };
    // 시작 단계가 "링크만 저장" 을 내밀 수 있게 사유를 함께 준다. 비공개 repository는 NOT_FOUND 로 온다.
    if (result.reason === "NO_README" || result.reason === "NOT_FOUND" || result.reason === "GITHUB_LIMIT") return { status: "error", message: githubFailureMessage(result.reason), reason: result.reason };
    return { status: "error", message: result.reason === "FORBIDDEN" ? FORBIDDEN_MESSAGE : githubFailureMessage(result.reason) };
  } catch (error) {
    console.error("previewGithubShowcaseAction failed", error);
    return { status: "error", message: README_FAILURE_MESSAGES.UNAVAILABLE };
  }
}

const applySchema = z.object({
  teamId: z.string().uuid(),
  repoUrl: z.string().trim().max(2048),
  intro: z.string().max(SHOWCASE_INTRO_MAX_LENGTH).nullable(),
  thumbnailIndex: z.number().int().min(0).max(GITHUB_GALLERY_MAX - 1).nullable(),
  galleryIndexes: z.array(z.number().int().min(0).max(GITHUB_GALLERY_MAX - 1)).max(GITHUB_GALLERY_MAX),
  useVideo: z.boolean(),
  addSourceCode: z.boolean(),
});

/** 고른 것만 저장하고 무엇이 됐는지 한 문장으로 알린다. */
export async function applyGithubShowcaseAction(input: z.input<typeof applySchema>): Promise<GithubShowcaseApplyState> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  const parsed = applySchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "가져올 내용을 다시 확인해 주세요." };
  try {
    const result = await applyGithubShowcase(actor, parsed.data);
    if (!result.ok) return { status: "error", message: result.reason === "FORBIDDEN" ? FORBIDDEN_MESSAGE : githubFailureMessage(result.reason) };
    revalidatePath("/projects", "layout");
    const done = [
      result.intro ? "소개 글" : null,
      result.thumbnail === "SET" ? "대표 이미지" : null,
      result.galleryAdded ? `사진 ${result.galleryAdded}장` : null,
      result.video === "SET" ? "시연 영상" : null,
      result.sourceCode ? "소스 코드 링크" : null,
    ].filter(Boolean);
    const problems = [
      result.galleryDuplicate ? `이미 있는 사진 ${result.galleryDuplicate}장은 건너뜀` : null,
      result.galleryFailed ? `사진 ${result.galleryFailed}장은 받지 못함` : null,
      result.thumbnail === "FAILED" ? "대표 이미지는 받지 못함" : null,
      result.video === "FAILED" ? "영상 링크는 유튜브 주소가 아니라 넣지 못함" : null,
    ].filter(Boolean);
    const message = [done.length ? `${done.join(", ")}을 저장했습니다.` : "저장한 항목이 없습니다.", problems.join(", ")].filter(Boolean).join(" ");
    return { status: done.length ? "success" : "error", message };
  } catch (error) {
    console.error("applyGithubShowcaseAction failed", error);
    return { status: "error", message: README_FAILURE_MESSAGES.UNAVAILABLE };
  }
}
