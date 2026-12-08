"use client";

import { UiTextarea } from "@/modules/translation/ui/localized-elements";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { useActionState, useEffect, useId, useRef, useState } from "react";

import { decideReportAction } from "@/app/projects/[projectId]/_actions/team-report-actions";
import {
  reportDialogClassName,
  ReportFormDialogHeader,
} from "@/app/projects/[projectId]/_components/report-form-layout";
import { initialReportActionState } from "@/app/projects/[projectId]/_lib/report-form-shared";
import { rowActionClass } from "@/app/projects/[projectId]/_components/workspace-page-header";
import { SuccessToast } from "@/shared/ui/success-toast";
import { useDialogSuccessToast } from "@/shared/ui/use-dialog-success-toast";

const MAX_COMMENT_LENGTH = 2_000;
type PendingDecision = "APPROVED" | "REVISION_REQUESTED";

export function ReportDecisionForm({
  teamId,
  reportVersionId,
  triggerClassName = rowActionClass,
  openOnLoad = false,
}: {
  teamId: string;
  reportVersionId: string;
  triggerClassName?: string;
  /** 대시보드 검토 목록에서 바로 넘어오면 검토 창을 열어 둔다. */
  openOnLoad?: boolean;
}) {
  const [state, action, pending] = useActionState(
    decideReportAction,
    initialReportActionState,
  );
  const [comment, setComment] = useState("");
  const [pendingDecision, setPendingDecision] = useState<PendingDecision | null>(null);
  const editorDialogRef = useRef<HTMLDialogElement>(null);
  const confirmationDialogRef = useRef<HTMLDialogElement>(null);
  const dialogTitleId = useId();
  const editorTitleId = useId();
  const toastMessage = useDialogSuccessToast(state, editorDialogRef);

  useEffect(() => {
    if (!openOnLoad || editorDialogRef.current?.open) return;
    editorDialogRef.current?.showModal();
    // 새로 고침해도 다시 열리지 않게 주소의 open 을 지운다.
    window.history.replaceState(null, "", window.location.pathname + window.location.hash);
  }, [openOnLoad]);

  useEffect(() => {
    if (state.status === "success") confirmationDialogRef.current?.close();
  }, [state]);

  function openConfirmation(decision: PendingDecision) {
    setPendingDecision(decision);
    confirmationDialogRef.current?.showModal();
  }

  function closeConfirmation() {
    confirmationDialogRef.current?.close();
    setPendingDecision(null);
  }

  return (
    <>
      <button type="button" className={triggerClassName} onClick={() => editorDialogRef.current?.showModal()}>
        <UiText>{"보고서 검토"}</UiText>
      </button>
      <dialog
        ref={editorDialogRef}
        aria-labelledby={editorTitleId}
        onCancel={(event) => { if (pending) event.preventDefault(); }}
        className={`${reportDialogClassName} max-w-2xl`}
      >
        <ReportFormDialogHeader
          title="보고서 검토"
          description="검토 의견은 학생 화면에 그대로 표시되며, 수정 요청에는 의견이 필요합니다."
          titleId={editorTitleId}
          closeLabel="보고서 검토 닫기"
          pending={pending}
          onClose={() => editorDialogRef.current?.close()}
        />
      <form action={action} className="grid gap-4 px-5 py-6 sm:px-7">
        <input type="hidden" name="teamId" value={teamId} />
        <input type="hidden" name="reportVersionId" value={reportVersionId} />
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-3 text-sm">
            <label
              htmlFor={`report-comment-${reportVersionId}`}
              className="font-semibold"
            >
              <UiText>{"학생에게 전달할 검토 의견"}</UiText>
            </label>
            <span className="shrink-0 text-xs font-normal tabular-nums text-[var(--muted)]">
              {comment.length} / {MAX_COMMENT_LENGTH}<UiText>{"자"}</UiText>
            </span>
          </div>
          <UiTextarea
            id={`report-comment-${reportVersionId}`}
            name="comment"
            maxLength={MAX_COMMENT_LENGTH}
            rows={4}
            disabled={pending}
            value={comment}
            onChange={(event) => setComment(event.currentTarget.value)}
            placeholder="잘된 점과 보완할 내용을 구체적으로 남겨 주세요."
            className="form-control min-h-28 resize-y"
          />
        </div>
        {state.message ? (
          <p
            role={state.status === "error" ? "alert" : "status"}
            className={`text-sm font-semibold ${
              state.status === "error"
                ? "text-[var(--danger)]"
                : "text-[var(--success)]"
            }`}
          >
            <UiText>{state.message}</UiText>
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={pending || comment.trim().length === 0}
            className="button-secondary"
            onClick={() => openConfirmation("REVISION_REQUESTED")}
          >
            <UiText>{pending ? "저장 중" : "수정 요청하기"}</UiText>
          </button>
          <button
            type="button"
            disabled={pending}
            className="button-primary"
            onClick={() => openConfirmation("APPROVED")}
          >
            <UiText>{pending ? "저장 중" : "승인하기"}</UiText>
          </button>
        </div>
        <dialog
          ref={confirmationDialogRef}
          aria-labelledby={dialogTitleId}
          onCancel={(event) => {
            if (pending) event.preventDefault();
          }}
          className={`${reportDialogClassName} max-w-lg`}
        >
          <ReportFormDialogHeader
            title={pendingDecision === "REVISION_REQUESTED" ? "수정 요청 확인" : "보고서 승인 확인"}
            description="검토 결과는 저장 후 변경할 수 없습니다."
            titleId={dialogTitleId}
            closeLabel="검토 확인 닫기"
            pending={pending}
            onClose={closeConfirmation}
          />
          <div className="grid gap-5 px-5 py-6 sm:px-7">
            <div className="rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-4 py-4">
              <p className="text-xs font-semibold text-[var(--muted)]"><UiText>{"학생에게 전달되는 검토 의견"}</UiText></p>
              <p className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-[var(--ink)]">
                <UiText>{comment.trim() || "등록된 검토 의견이 없습니다."}</UiText>
              </p>
            </div>
            {state.status === "error" ? (
              <p role="alert" className="text-sm font-semibold text-[var(--danger)]">
                <UiText>{state.message}</UiText>
              </p>
            ) : null}
            <div className="flex flex-col-reverse gap-2 border-t border-[var(--line)] pt-5 sm:flex-row sm:justify-end">
              <button type="button" disabled={pending} className="button-quiet" onClick={closeConfirmation}>
                <UiText>{"돌아가서 수정"}</UiText>
              </button>
              <button
                type="submit"
                name="decision"
                value={pendingDecision ?? ""}
                disabled={pending || pendingDecision === null}
                className={pendingDecision === "REVISION_REQUESTED" ? "button-secondary" : "button-primary"}
              >
                <UiText>{pending
                  ? "저장 중"
                  : pendingDecision === "REVISION_REQUESTED"
                    ? "수정 요청 보내기"
                    : "승인 확정"}</UiText>
              </button>
            </div>
          </div>
        </dialog>
      </form>
      </dialog>
      <SuccessToast message={toastMessage} />
    </>
  );
}
