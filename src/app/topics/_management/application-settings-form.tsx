"use client";

import { useActionState, useState } from "react";

import { saveApplicationSettingsAction } from "@/app/topics/_management/application-form-actions";
import { ActionBar } from "@/app/topics/_management/program-management-forms";
import { initialProgramActionState } from "@/app/topics/_management/program-form-state";
import { DEFAULT_RECIPIENT } from "@/modules/program-application/domain/application-definition";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { koreanDateTimeInput } from "@/shared/ui/date-time-input-value";
import { ChoiceCard, DateTimeInput, FormField, TextInput } from "@/shared/ui/form-system";

/** 설정 탭. 기본값만으로도 받을 수 있게 칸은 적게, 기본값은 미리 채운다. */
export function ApplicationSettingsForm({ programId, endsAt, mode, teamMin, teamMax, confirmationMessage, recipient }: {
  programId: string;
  endsAt: Date | null;
  mode: "INDIVIDUAL" | "TEAM" | "BOTH";
  teamMin: number | null;
  teamMax: number | null;
  confirmationMessage?: string;
  recipient?: string;
}) {
  const [state, action, pending] = useActionState(saveApplicationSettingsAction, initialProgramActionState);
  const [kind, setKind] = useState(mode);
  const row = "grid gap-2 border-t border-[var(--line)] py-4 first:border-t-0 sm:grid-cols-[14rem_minmax(0,1fr)] sm:items-center";
  return (
    <form action={action} className="grid gap-1 px-6 py-3">
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="mode" value={kind} />
      <div className={row}>
        <div><p className="font-medium"><UiText>{"신청 유형"}</UiText></p><p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"팀 신청은 팀원 전원 서명 후 제출 완료"}</UiText></p></div>
        <div className="flex flex-wrap gap-2">
          <ChoiceCard variant="inline" name="modeChoice" value="INDIVIDUAL" checked={kind === "INDIVIDUAL"} onChange={() => setKind("INDIVIDUAL")} label="개인 신청" />
          <ChoiceCard variant="inline" name="modeChoice" value="TEAM" checked={kind === "TEAM"} onChange={() => setKind("TEAM")} label="팀 신청" />
          <ChoiceCard variant="inline" name="modeChoice" value="BOTH" checked={kind === "BOTH"} onChange={() => setKind("BOTH")} label="개인·팀 모두" />
        </div>
      </div>
      {kind !== "INDIVIDUAL" ? (
        <div className={row}>
          <div><p className="font-medium"><UiText>{"팀 인원"}</UiText></p><p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"대표 포함"}</UiText></p></div>
          <div className="flex flex-wrap gap-3">
            <FormField id="application-team-min" label="최소"><TextInput id="application-team-min" name="teamMin" inputMode="numeric" defaultValue={teamMin ?? 2} className="w-24!" /></FormField>
            <FormField id="application-team-max" label="최대"><TextInput id="application-team-max" name="teamMax" inputMode="numeric" defaultValue={teamMax ?? 4} className="w-24!" /></FormField>
          </div>
        </div>
      ) : <><input type="hidden" name="teamMin" value="" /><input type="hidden" name="teamMax" value="" /></>}
      <div className={row}>
        <div><p className="font-medium"><UiText>{"응답 마감 일시"}</UiText></p><p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"비우면 응답 받기를 끌 때까지"}</UiText></p></div>
        <DateTimeInput name="endsAt" defaultValue={endsAt ? koreanDateTimeInput(endsAt) : ""} aria-label="응답 마감 일시" />
      </div>
      <div className={row}>
        <div><p className="font-medium"><UiText>{"제출 후 확인 메시지"}</UiText></p><p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"제출 완료 화면에 표시"}</UiText></p></div>
        <TextInput name="confirmationMessage" maxLength={500} defaultValue={confirmationMessage ?? ""} placeholder="신청이 접수되었습니다." aria-label="제출 후 확인 메시지" />
      </div>
      <div className={row}>
        <div><p className="font-medium"><UiText>{"신청서 수신처"}</UiText></p><p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"인쇄용 신청서 하단"}</UiText></p></div>
        <TextInput name="recipient" maxLength={100} defaultValue={recipient ?? ""} placeholder={DEFAULT_RECIPIENT} aria-label="신청서 수신처" />
      </div>
      <ActionBar state={state} pending={pending} label="저장" />
    </form>
  );
}
