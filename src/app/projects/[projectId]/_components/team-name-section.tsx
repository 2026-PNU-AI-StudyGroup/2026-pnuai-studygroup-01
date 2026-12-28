"use client";

import { useActionState, useState, type ReactNode } from "react";

import {
  renameTeamAction,
  type TeamProjectInfoActionState,
} from "@/app/projects/[projectId]/_actions/team-project-info-actions";
import { CardHead } from "@/modules/project-program/ui/work-screen";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton, UiInput } from "@/modules/translation/ui/localized-elements";
import { IconButton } from "@/shared/ui/icon-button";
import { EditIcon } from "@/shared/ui/workspace-icons";

const initialState: TeamProjectInfoActionState = { status: "idle", message: "" };

/** 팀원 카드 머리. 팀 이름을 제목으로 두고, 바꿀 수 있는 사람에게만 연필을 보인다. */
export function TeamNameHead({
  id,
  projectTeamId,
  teamName,
  canRename,
  count,
}: {
  id: string;
  projectTeamId: string;
  teamName: string;
  canRename: boolean;
  count: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(async (previous: TeamProjectInfoActionState, formData: FormData) => {
    const next = await renameTeamAction(previous, formData);
    if (next.status === "success") setEditing(false);
    return next;
  }, initialState);

  if (!editing) {
    return (
      <CardHead
        id={id}
        title={
          <span className="inline-flex items-center gap-1">
            <span className="min-w-0 break-words">{teamName}</span>
            {canRename ? (
              <IconButton type="button" aria-label="팀 이름 바꾸기" title="팀 이름 바꾸기" className="-my-2" onClick={() => setEditing(true)}>
                <EditIcon className="size-4" />
              </IconButton>
            ) : null}
          </span>
        }
        count={count}
      />
    );
  }

  return (
    <div className="px-5 pb-3 pt-4">
      <h2 id={id} className="sr-only"><UiText>{"팀 이름"}</UiText></h2>
      <form action={action} className="grid gap-2">
        <input type="hidden" name="teamId" value={projectTeamId} />
        <UiInput
          name="name"
          required
          maxLength={80}
          defaultValue={teamName}
          aria-label="팀 이름"
          autoFocus
          disabled={pending}
          onKeyDown={(event) => { if (event.key === "Escape") setEditing(false); }}
          className="form-control min-h-10 py-2 text-sm"
        />
        <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"프로젝트 제목과 같게 두면 카드에 팀장 이름이 보입니다"}</UiText></p>
        {state.status === "error" ? (
          <p role="alert" className="text-[0.8125rem] font-medium text-[var(--danger)]"><UiText>{state.message}</UiText></p>
        ) : null}
        <div className="flex justify-end gap-2">
          <UiButton type="button" className="button-quiet button-compact min-h-8 px-3" disabled={pending} onClick={() => setEditing(false)}>
            <UiText>{"취소"}</UiText>
          </UiButton>
          <UiButton type="submit" className="button-primary button-compact min-h-8 px-3 font-medium" disabled={pending}>
            <UiText>{pending ? "저장 중" : "팀 이름 저장"}</UiText>
          </UiButton>
        </div>
      </form>
    </div>
  );
}
