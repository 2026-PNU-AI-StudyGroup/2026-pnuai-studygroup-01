"use client";

import { useActionState } from "react";

import { removeArtifactAction, type ReportActionState } from "@/app/projects/[projectId]/_actions/team-report-actions";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { ConfirmSubmitButton } from "@/shared/ui/confirm-submit-button";

const initialState: ReportActionState = { status: "idle", message: "" };

/** 연결된 GitHub 저장소 자료를 지운다. 주소를 바꾸려면 끊고 아래에서 새로 등록한다. */
export function GithubDisconnectForm({ teamId, artifactId, url }: { teamId: string; artifactId: string; url: string }) {
  const [state, action, pending] = useActionState(removeArtifactAction, initialState);
  return (
    <form action={action} className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--line)] px-4 py-3">
      <input type="hidden" name="teamId" value={teamId} />
      <input type="hidden" name="artifactId" value={artifactId} />
      <a href={url} target="_blank" rel="noreferrer" className="min-w-0 truncate text-sm font-medium text-[var(--ink)] hover:text-[var(--primary)]">{url}</a>
      <ConfirmSubmitButton className="button-secondary button-compact shrink-0" disabled={pending} confirmMessage="GitHub 저장소 연결을 끊을까요?">
        <UiText>{pending ? "끊는 중" : "연결 끊기"}</UiText>
      </ConfirmSubmitButton>
      {state.status === "error" ? <p role="alert" className="basis-full text-sm font-semibold text-[var(--danger)]"><UiText>{state.message}</UiText></p> : null}
    </form>
  );
}
