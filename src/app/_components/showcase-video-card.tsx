"use client";

import { useActionState, useId, useState } from "react";

import { removeArtifactAction, upsertShowcaseVideoAction, type ReportActionState } from "@/app/_actions/team-report-actions";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { TextInput } from "@/shared/ui/form-system";
import { ArtifactMedia } from "@/shared/ui/artifact-media";
import { ConfirmSubmitButton } from "@/shared/ui/confirm-submit-button";
import { VideoIcon } from "@/shared/ui/workspace-icons";
import { FormSection, rowActionClass } from "@/app/_components/workspace-page-header";

const initialState: ReportActionState = { status: "idle", message: "" };

export function ShowcaseVideoCard({
  teamId,
  video,
  canManage,
}: {
  teamId: string;
  video?: { id: string; title: string; externalUrl?: string };
  canManage: boolean;
}) {
  const titleId = useId();
  const [state, action, pending] = useActionState(upsertShowcaseVideoAction, initialState);
  const [removeState, removeAction, removePending] = useActionState(removeArtifactAction, initialState);
  // 링크를 고쳤을 때만 "공개 화면" 전환이 함께 저장한다.
  const [edited, setEdited] = useState(false);

  return (
    <FormSection
      id={titleId}
      title={<UiText>{"시연 영상"}</UiText>}
      description={<UiText>{"상세 화면에서 바로 재생됩니다"}</UiText>}
      bodyClassName="grid gap-4 px-5 py-4"
    >
      {/* 미리보기는 확인용이다. 편집 화면을 다 밀어낼 만큼 클 필요가 없다. */}
      <div className="max-w-md">
        {video?.externalUrl ? (
          <ArtifactMedia type="PRESENTATION_VIDEO" title={video.title} externalUrl={video.externalUrl} />
        ) : (
          <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-[var(--radius-control)] border border-dashed border-[var(--line-strong)] text-[var(--muted)]">
            <VideoIcon className="size-6" />
            <p className="text-[0.8125rem]"><UiText>{"등록된 영상이 없습니다"}</UiText></p>
          </div>
        )}
      </div>

      {canManage ? (
        <form action={action} data-showcase-form={edited ? "" : undefined} className="grid gap-3">
          <input type="hidden" name="teamId" value={teamId} />
          <input type="hidden" name="type" value="PRESENTATION_VIDEO" />
          <label className="grid gap-2 text-sm font-medium">
            <UiText>{"YouTube 링크"}</UiText>
            {/* README 에서 영상을 저장하면 저장된 주소로 다시 그린다. 예전 값이 "공개 화면" 단추로 되돌아가지 않게. */}
            <TextInput key={video?.externalUrl ?? ""} name="externalUrl" type="url" required defaultValue={video?.externalUrl} onChange={() => setEdited(true)} placeholder="https://www.youtube.com/watch?v=..." />
          </label>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p aria-live="polite" className={`mr-auto text-[0.8125rem] font-medium ${state.status === "error" ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>
              {state.message ? <UiText>{state.message}</UiText> : null}
            </p>
            <button type="submit" className={`${rowActionClass} shrink-0`} disabled={pending}>
              <UiText>{pending ? "저장 중" : video ? "링크 저장" : "링크 등록"}</UiText>
            </button>
          </div>
        </form>
      ) : null}
      {canManage && video ? (
        <form action={removeAction} className="flex flex-wrap items-center justify-end gap-3">
          <input type="hidden" name="teamId" value={teamId} />
          <input type="hidden" name="artifactId" value={video.id} />
          {removeState.status === "error" ? <p role="alert" className="mr-auto text-[0.8125rem] font-medium text-[var(--danger)]"><UiText>{removeState.message}</UiText></p> : null}
          <ConfirmSubmitButton className="button-secondary button-compact shrink-0" disabled={removePending} confirmMessage="시연 영상을 삭제할까요?">
            <UiText>{removePending ? "삭제 중" : "영상 삭제"}</UiText>
          </ConfirmSubmitButton>
        </form>
      ) : null}
    </FormSection>
  );
}
