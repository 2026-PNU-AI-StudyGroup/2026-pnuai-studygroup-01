"use client";

import { useActionState, useId, useState } from "react";

import { setServiceUrlAction, type ReportActionState } from "@/app/projects/[projectId]/_actions/team-report-actions";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { TextInput } from "@/shared/ui/form-system";
import { FormSection, rowActionClass } from "@/app/projects/[projectId]/_components/workspace-page-header";

const initialState: ReportActionState = { status: "idle", message: "" };

/** 배포한 서비스 주소. 넣으면 프로젝트 상세와 심사 화면 맨 위에 바로가기 버튼이 생긴다. */
export function ServiceLinkCard({ teamId, serviceUrl, canManage }: { teamId: string; serviceUrl: string | null; canManage: boolean }) {
  const titleId = useId();
  const [state, action, pending] = useActionState(setServiceUrlAction, initialState);
  // 고쳤을 때만 "방문자 화면" 전체 저장이 함께 저장한다.
  const [edited, setEdited] = useState(false);

  return (
    <FormSection
      id={titleId}
      title={<UiText>{"서비스 링크"}</UiText>}
      description={<UiText>{"배포한 서비스 주소를 넣으면 프로젝트 상세와 심사 화면 맨 위에 서비스 바로가기 버튼이 생깁니다. 비우면 버튼이 사라집니다."}</UiText>}
      bodyClassName="grid gap-3 px-5 py-4"
    >
      {canManage ? (
        <form action={action} data-showcase-form={edited ? "" : undefined} className="grid gap-3">
          <input type="hidden" name="teamId" value={teamId} />
          <label className="grid gap-2 text-sm font-medium">
            <UiText>{"서비스 주소"}</UiText>
            <TextInput key={serviceUrl ?? ""} name="serviceUrl" type="url" maxLength={500} defaultValue={serviceUrl ?? ""} onChange={() => setEdited(true)} placeholder="https://" />
          </label>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p aria-live="polite" className={`mr-auto text-[0.8125rem] font-medium ${state.status === "error" ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>
              {state.message ? <UiText>{state.message}</UiText> : null}
            </p>
            <button type="submit" className={`${rowActionClass} shrink-0`} disabled={pending}>
              <UiText>{pending ? "저장 중" : "링크 저장"}</UiText>
            </button>
          </div>
        </form>
      ) : serviceUrl ? (
        <a href={serviceUrl} target="_blank" rel="noopener noreferrer" className="text-sm text-[var(--primary)] [overflow-wrap:anywhere] hover:underline">{serviceUrl}</a>
      ) : (
        <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"등록된 서비스 링크가 없습니다."}</UiText></p>
      )}
    </FormSection>
  );
}
