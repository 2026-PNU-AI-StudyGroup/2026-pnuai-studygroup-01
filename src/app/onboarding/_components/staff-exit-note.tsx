"use client";

import { useSignOut } from "@/modules/identity/ui/use-sign-out";
import { UiText } from "@/modules/translation/ui/i18n-provider";

/**
 * 교수·관리자 권한이 회수되면 학생으로 내려와 이 화면에 온다. 학번이 없는 교직원은
 * 통과할 수 없으니, 갇힌 줄 모르고 헤매지 않게 문의 안내와 로그아웃을 둔다.
 */
export function StaffExitNote() {
  const { signOut, isPending, message } = useSignOut();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[0.8125rem] text-[var(--muted)]">
      <p><UiText>{"학번이 없는 교직원은 운영진에게 권한을 문의해 주세요."}</UiText></p>
      <button type="button" onClick={signOut} disabled={isPending} className="button-secondary button-compact">
        <UiText>{isPending ? "로그아웃 중…" : "로그아웃"}</UiText>
      </button>
      {message ? <p role="alert" className="w-full text-[var(--danger)]"><UiText>{message}</UiText></p> : null}
    </div>
  );
}
