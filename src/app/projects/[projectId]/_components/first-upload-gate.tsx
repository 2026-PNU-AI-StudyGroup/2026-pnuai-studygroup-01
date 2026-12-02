"use client";

import { useState, type ReactNode } from "react";

import { GithubShowcaseImport } from "@/app/projects/[projectId]/_components/github-showcase-import";

/**
 * 결과물이 빈 팀에게는 GitHub 링크 한 칸짜리 시작 단계만 보인다. "레포가 없어요" 를 누르면 편집 화면(children)으로 간다.
 * shortcut: 그 선택은 저장하지 않아 저장 없이 나간 학생은 다음에 한 번 더 누른다, 불편 신고가 있으면 기억 추가.
 */
export function FirstUploadGate({ teamId, allowSkip, children }: { teamId: string; allowSkip: boolean; children: ReactNode }) {
  const [skipped, setSkipped] = useState(false);
  if (skipped) return <>{children}</>;
  return <GithubShowcaseImport variant="start" teamId={teamId} onSkip={allowSkip ? () => setSkipped(true) : undefined} />;
}
