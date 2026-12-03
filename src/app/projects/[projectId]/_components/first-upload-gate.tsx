"use client";

import { useState, type ReactNode } from "react";

import { GithubShowcaseImport } from "@/app/projects/[projectId]/_components/github-showcase-import";

/**
 * 결과물이 빈 팀에게는 GitHub 링크 한 칸짜리 시작 단계만 보인다. "repository가 없어요" 를 누르면 편집 화면(children)으로 간다.
 * shortcut: 그 선택은 저장하지 않아 저장 없이 나간 학생은 다음에 한 번 더 누른다, 불편 신고가 있으면 기억 추가.
 */
// show 가 false 여도 같은 요소로 남아, 첫 저장 뒤 새로 고침에서 편집 화면이 다시 마운트되지 않는다(쓰던 입력 보존).
export function FirstUploadGate({ show, teamId, allowSkip, children }: { show: boolean; teamId: string; allowSkip: boolean; children: ReactNode }) {
  const [skipped, setSkipped] = useState(false);
  if (!show || skipped) return <>{children}</>;
  return <GithubShowcaseImport variant="start" teamId={teamId} onSkip={allowSkip ? () => setSkipped(true) : undefined} />;
}
