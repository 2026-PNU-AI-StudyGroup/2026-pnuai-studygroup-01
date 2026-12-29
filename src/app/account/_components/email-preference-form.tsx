"use client";

import { useActionState } from "react";

import { saveEmailPreferenceAction, type StudentProfileActionState } from "@/app/account/_actions/account-actions";
import { SaveBar } from "@/app/account/_components/account-section-layout";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiInput } from "@/modules/translation/ui/localized-elements";

const initialState: StudentProfileActionState = { status: "idle", message: "" };

type EmailPreference = { reportActivityEnabled: boolean; discussionEnabled: boolean; programActivityEnabled: boolean; deadlineEnabled: boolean };

const options: Array<{ name: keyof EmailPreference; title: string; description: string }> = [
  { name: "reportActivityEnabled", title: "보고서 제출, 검토", description: "제출되거나 검토될 때" },
  { name: "discussionEnabled", title: "프로젝트 토론 활동", description: "새 글이 올라올 때" },
  { name: "programActivityEnabled", title: "프로그램 운영 알림", description: "등록 검토 요청 · 내 등록 접수·승인·반려" },
  { name: "deadlineEnabled", title: "마감 알림", description: "수행 기간·할 일·보고서 마감 전 발송 · 팀별 발송" },
];

export function EmailPreferenceForm({ preference }: { preference: EmailPreference | null }) {
  const [state, action, pending] = useActionState(saveEmailPreferenceAction, initialState);
  return (
    <form action={action} aria-busy={pending}>
      <fieldset className="px-5 py-1">
        <legend className="sr-only"><UiText>{"선택 이메일 수신 설정"}</UiText></legend>
        {options.map((option) => (
          <label key={option.name} className="flex cursor-pointer items-start justify-between gap-5 py-3 [&+label]:border-t [&+label]:border-[var(--line)]">
            <span className="min-w-0">
              <strong className="block text-sm font-medium text-[var(--ink)]"><UiText>{option.title}</UiText></strong>
              <span className="mt-0.5 block text-[0.8125rem] leading-5 text-[var(--muted)]"><UiText>{option.description}</UiText></span>
            </span>
            <UiInput name={option.name} type="checkbox" value="on" defaultChecked={preference?.[option.name] ?? false} className="mt-0.5 flex-none" />
          </label>
        ))}
      </fieldset>
      <SaveBar state={state} pending={pending} label="이메일 수신 설정 저장" />
    </form>
  );
}
