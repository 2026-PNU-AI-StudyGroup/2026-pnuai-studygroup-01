"use client";

import { useActionState } from "react";

import {
  renameTeamAction,
  type TeamProjectInfoActionState,
} from "@/app/projects/[projectId]/_actions/team-project-info-actions";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton, UiInput } from "@/modules/translation/ui/localized-elements";

const initialState: TeamProjectInfoActionState = { status: "idle", message: "" };

export function TeamNameSection({ projectTeamId, teamName }: { projectTeamId: string; teamName: string }) {
  const [state, action, pending] = useActionState(renameTeamAction, initialState);

  return (
    <div className="px-5 pb-4">
      <form action={action} className="grid gap-2">
        <input type="hidden" name="teamId" value={projectTeamId} />
        <UiInput
          name="name"
          required
          maxLength={80}
          defaultValue={teamName}
          aria-label="팀 이름"
          disabled={pending}
          className="form-control min-h-10 py-2 text-sm"
        />
        <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"프로젝트 제목과 같게 두면 카드에 팀장 이름이 보입니다"}</UiText></p>
        <UiButton type="submit" className="button-secondary button-compact min-h-8 px-3 font-medium justify-self-end" disabled={pending}>
          <UiText>{pending ? "저장 중" : "팀 이름 저장"}</UiText>
        </UiButton>
      </form>
      {state.message ? (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className={`mt-2 text-[0.8125rem] font-medium ${state.status === "error" ? "text-[var(--danger)]" : "text-[var(--muted)]"}`}
        >
          <UiText>{state.message}</UiText>
        </p>
      ) : null}
    </div>
  );
}
