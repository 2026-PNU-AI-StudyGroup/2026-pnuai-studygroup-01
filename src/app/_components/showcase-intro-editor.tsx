"use client";

import { SHOWCASE_INTRO_MAX_LENGTH } from "@/modules/report/domain/report-policy";
import { useActionState, useId, useState } from "react";

import { saveShowcaseIntroAction, type ReportActionState } from "@/app/_actions/team-report-actions";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiTextarea } from "@/modules/translation/ui/localized-elements";
import { renderMarkdown } from "@/shared/ui/render-markdown";
import { FormSection, rowActionClass } from "@/app/_components/workspace-page-header";

const initialState: ReportActionState = { status: "idle", message: "" };

export function ShowcaseIntroEditor({ teamId, intro = "", canManage }: {
  teamId: string;
  intro?: string;
  canManage: boolean;
}) {
  const titleId = useId();
  const [state, action, pending] = useActionState(saveShowcaseIntroAction, initialState);
  const [draft, setDraft] = useState(intro);
  const [preview, setPreview] = useState(false);
  // README 다시 불러오기처럼 다른 곳에서 소개 글이 저장되면 칸도 그 글로 바꾼다.
  // 예전 글이 남아 있으면 "방문자 화면" 단추가 방금 저장한 글을 덮어쓴다.
  const [savedIntro, setSavedIntro] = useState(intro);
  if (intro !== savedIntro) {
    setSavedIntro(intro);
    setDraft(intro);
  }

  return (
    <FormSection
      id={titleId}
      title={<UiText>{"소개 글"}</UiText>}
      description={<UiText>{"마크다운 사용 가능"}</UiText>}
      aside={canManage && draft.trim() ? (
        <button type="button" className={rowActionClass} onClick={() => setPreview((current) => !current)}>
          <UiText>{preview ? "이어서 작성" : "미리보기"}</UiText>
        </button>
      ) : null}
    >

      {!canManage ? (
        intro.trim()
          ? <div className="space-y-3 text-sm leading-6 text-[var(--ink)]">{renderMarkdown(intro, { allowHtml: true })}</div>
          : <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"팀이 프로젝트 소개를 작성하면 이곳에 표시됩니다."}</UiText></p>
      ) : (
        // 미리보기로 바꿔도 폼은 그대로 둔다. 고친 글이 있을 때만 "방문자 화면" 전환이 이 폼의 값을 읽어 간다.
        <form action={action} data-showcase-form={draft !== intro ? "" : undefined} className="grid min-w-0 gap-3">
          <input type="hidden" name="teamId" value={teamId} />
          {preview ? (
            <>
              <div className="min-w-0 max-h-[60vh] space-y-3 overflow-auto rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-3 text-sm leading-6 text-[var(--ink)] [&_img]:max-w-full [&_img]:h-auto">
                {renderMarkdown(draft, { allowHtml: true })}
              </div>
              <input type="hidden" name="intro" value={draft} />
            </>
          ) : (
            <UiTextarea
              name="intro"
              className="form-control min-h-48 bg-[var(--surface)] text-sm leading-6"
              maxLength={SHOWCASE_INTRO_MAX_LENGTH}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="어떤 문제를 풀었는지, 무엇을 만들었는지 적어 주세요. ## 제목, **굵게**, - 목록을 쓸 수 있습니다."
            />
          )}
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p aria-live="polite" className={`mr-auto text-[0.8125rem] font-medium ${state.status === "error" ? "text-[var(--danger)]" : "text-[var(--success)]"}`}>
              {state.message ? <UiText>{state.message}</UiText> : null}
            </p>
            <button type="submit" className={`${rowActionClass} shrink-0`} disabled={pending}>
              <UiText>{pending ? "저장 중" : "소개 저장"}</UiText>
            </button>
          </div>
        </form>
      )}
    </FormSection>
  );
}
