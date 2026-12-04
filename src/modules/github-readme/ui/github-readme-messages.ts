import type { GithubThumbnailResult } from "@/modules/github-readme/infrastructure/github-thumbnail-import";
import { githubLimitWaitMinutes, type ReadmeFailure } from "@/modules/github-readme/infrastructure/github-readme-client";

export const README_FAILURE_MESSAGES: Record<ReadmeFailure | "NO_REPO" | "RATE_LIMITED", string> = {
  NO_REPO: "GitHub repository 주소를 확인해 주세요. 예: https://github.com/아이디/repository",
  NOT_FOUND: "repository를 열 수 없어요. 공개 repository인지 확인하거나 칸을 직접 채워 주세요.",
  NO_README: "README 가 없어요. 칸을 직접 채워 주세요.",
  UNAVAILABLE: "GitHub 응답이 늦어요. 잠시 뒤 다시 눌러 주세요.",
  GITHUB_LIMIT: "GitHub 요청 한도를 다 썼어요. 잠시 뒤 다시 눌러 주세요.",
  RATE_LIMITED: "GitHub 가져오기를 너무 자주 눌렀어요. 10분 뒤 다시 시도해 주세요.",
};

export const GITHUB_THUMBNAIL_MESSAGES: Record<Exclude<GithubThumbnailResult, "FILLED" | "SKIPPED">, string> = {
  ...README_FAILURE_MESSAGES,
  FORBIDDEN: "이 프로젝트의 대표 이미지를 바꿀 권한이 없습니다.",
  NO_IMAGE: "README 에서 쓸 수 있는 그림을 찾지 못했어요. 대표 이미지를 직접 올려 주세요.",
};

/** 실패 안내. 한도 초과는 다시 누를 수 있을 때까지 남은 분을 함께 알린다. */
export function githubFailureMessage(reason: keyof typeof GITHUB_THUMBNAIL_MESSAGES): string {
  if (reason === "GITHUB_LIMIT") return `GitHub 요청 한도를 다 썼어요. ${githubLimitWaitMinutes()}분 뒤 다시 눌러 주세요. 링크만 먼저 저장해 두어도 됩니다.`;
  return GITHUB_THUMBNAIL_MESSAGES[reason];
}
