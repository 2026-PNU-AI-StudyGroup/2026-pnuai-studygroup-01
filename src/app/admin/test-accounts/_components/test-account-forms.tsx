"use client";

import { useActionState, useState } from "react";

import {
  createTestAccountAction,
  issueTestAccountLinkAction,
  revokeTestAccountLinksAction,
  type TestAccountActionState,
} from "@/app/admin/test-accounts/_actions/test-account-actions";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { TextInput } from "@/shared/ui/form-system";

const initialState: TestAccountActionState = { status: "idle", message: "" };

function Message({ state }: { state: TestAccountActionState }) {
  if (!state.message) return null;
  return <p aria-live="polite" className={`text-[0.8125rem] ${state.status === "error" ? "text-[var(--danger)]" : "text-[var(--success)]"}`}><UiText>{state.message}</UiText></p>;
}

export function CreateTestAccountForm() {
  const [state, action, pending] = useActionState(createTestAccountAction, initialState);
  return (
    <form action={action} className="grid gap-2 px-5 pb-4 sm:grid-cols-[minmax(0,26rem)_auto] sm:items-end sm:justify-start sm:gap-x-3">
      <label className="grid gap-2 text-sm font-medium"><UiText>{"임시 학생 계정 이름"}</UiText><TextInput name="name" maxLength={40} placeholder="예: 임시 학생 (김교수님)" required /></label>
      <button type="submit" disabled={pending} className="button-primary max-sm:w-full"><UiText>{pending ? "만드는 중" : "임시 학생 계정 만들기"}</UiText></button>
      <div className="sm:col-span-2"><Message state={state} /></div>
    </form>
  );
}

export function TestAccountLinkControls({ userId, hasActiveLink }: { userId: string; hasActiveLink: boolean }) {
  const [issueState, issue, issuing] = useActionState(issueTestAccountLinkAction, initialState);
  const [revokeState, revoke, revoking] = useActionState(revokeTestAccountLinksAction, initialState);
  const [copied, setCopied] = useState(false);
  const link = issueState.linkPath ? `${window.location.origin}${issueState.linkPath}` : null;

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap justify-end gap-2">
        <form action={issue}>
          <input type="hidden" name="userId" value={userId} />
          <button type="submit" disabled={issuing} className="button-secondary button-compact"><UiText>{issuing ? "만드는 중" : hasActiveLink ? "새 링크 받기" : "로그인 링크 받기"}</UiText></button>
        </form>
        {hasActiveLink ? (
          <form action={revoke}>
            <input type="hidden" name="userId" value={userId} />
            <button type="submit" disabled={revoking} className="button-secondary button-compact"><UiText>{revoking ? "회수 중" : "링크 회수"}</UiText></button>
          </form>
        ) : null}
      </div>
      {link ? (
        <div className="flex items-center gap-2">
          <TextInput readOnly value={link} aria-label="임시 학생 계정 로그인 링크" className="min-w-0 flex-1 text-xs" onFocus={(event) => event.currentTarget.select()} />
          <button type="button" className="button-secondary button-compact shrink-0" onClick={() => { void navigator.clipboard?.writeText(link).then(() => setCopied(true)); }}>
            <UiText>{copied ? "복사됨" : "복사"}</UiText>
          </button>
        </div>
      ) : null}
      <Message state={issueState.linkPath ? issueState : revokeState.message ? revokeState : issueState} />
    </div>
  );
}
