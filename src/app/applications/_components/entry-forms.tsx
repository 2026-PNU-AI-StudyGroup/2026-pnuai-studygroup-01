"use client";

import { useActionState, useState, type ReactNode } from "react";

import {
  cancelApplicationAction,
  inviteMemberAction,
  removeMemberAction,
  respondInviteAction,
  saveMyPartAction,
  saveTeamAnswersAction,
  signApplicationAction,
  startApplicationAction,
} from "@/app/applications/_actions/application-entry-actions";
import { AnswerInput } from "@/app/applications/_components/answer-input";
import { PERSONAL_KEYS } from "@/app/applications/_lib/answer-form-data";
import { initialEntryActionState, type EntryActionState } from "@/app/applications/_lib/entry-action-state";
import type { Answers, ApplicationConsent, ApplicationField } from "@/modules/program-application/domain/application-definition";
import type { PersonalInfo } from "@/modules/program-application/domain/application-entry";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton } from "@/modules/translation/ui/localized-elements";
import { ConfirmSubmitButton } from "@/shared/ui/confirm-submit-button";
import { ChoiceCard, FormField, TextInput } from "@/shared/ui/form-system";
import { SignaturePad } from "@/shared/ui/signature-pad";

const PERSONAL_LABEL: Record<keyof PersonalInfo, string> = {
  name: "이름",
  department: "학과",
  studentNumber: "학번",
  grade: "학년",
  phone: "연락처",
  email: "메일",
};

function Message({ state }: { state: EntryActionState }) {
  if (!state.message) return null;
  return <p role={state.status === "error" ? "alert" : "status"} className={`text-[0.8125rem] font-medium ${state.status === "error" ? "text-[var(--danger)]" : "text-[var(--success)]"}`}><UiText>{state.message}</UiText></p>;
}

function SubmitRow({ state, pending, label, disabled }: { state: EntryActionState; pending: boolean; label: string; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <Message state={state} />
      <UiButton type="submit" className="button-primary button-compact min-h-9 px-4" disabled={pending || disabled}><UiText>{pending ? "저장 중" : label}</UiText></UiButton>
    </div>
  );
}

export function StartForm({ programId, kinds }: { programId: string; kinds: Array<"INDIVIDUAL" | "TEAM"> }) {
  const [state, action, pending] = useActionState(startApplicationAction, initialEntryActionState);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="programId" value={programId} />
      <div className="flex flex-wrap gap-2">
        {kinds.map((kind) => (
          <UiButton key={kind} type="submit" name="kind" value={kind} className="button-primary min-h-11 px-5" disabled={pending}>
            <UiText>{kind === "TEAM" ? "팀으로 신청" : "개인으로 신청"}</UiText>
          </UiButton>
        ))}
      </div>
      <Message state={state} />
    </form>
  );
}

export function RespondForm({ programId, entryId, leaderName }: { programId: string; entryId: string; leaderName: string }) {
  const [state, action, pending] = useActionState(respondInviteAction, initialEntryActionState);
  return (
    <form action={action} className="flex flex-wrap items-center justify-between gap-3">
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="entryId" value={entryId} />
      <p className="text-sm"><UiText>{`${leaderName} 님이 팀 신청에 초대했습니다`}</UiText></p>
      <span className="flex gap-2">
        <UiButton type="submit" name="intent" value="DECLINE" className="button-secondary button-compact min-h-9 px-3" disabled={pending}><UiText>{"거절"}</UiText></UiButton>
        <UiButton type="submit" name="intent" value="ACCEPT" className="button-primary button-compact min-h-9 px-3" disabled={pending}><UiText>{"수락"}</UiText></UiButton>
      </span>
      <Message state={state} />
    </form>
  );
}

export function TeamAnswersForm({ entryId, fields, answers, note }: { entryId: string; fields: ApplicationField[]; answers: Answers; note?: ReactNode }) {
  const [state, action, pending] = useActionState(saveTeamAnswersAction, initialEntryActionState);
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="entryId" value={entryId} />
      {fields.map((field) => <AnswerInput key={field.id} field={field} value={answers[field.id]} disabled={pending} />)}
      {note}
      <SubmitRow state={state} pending={pending} label="저장" />
    </form>
  );
}

export function MyPartForm({ entryId, fields, answers, personal, note }: { entryId: string; fields: ApplicationField[]; answers: Answers; personal: PersonalInfo; note?: ReactNode }) {
  const [state, action, pending] = useActionState(saveMyPartAction, initialEntryActionState);
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="entryId" value={entryId} />
      <div className="grid gap-3 sm:grid-cols-2">
        {PERSONAL_KEYS.map((key) => (
          <FormField key={key} id={`personal-${key}`} label={PERSONAL_LABEL[key]} required={key === "name" || key === "email"}>
            <TextInput id={`personal-${key}`} name={`p:${key}`} defaultValue={personal[key]} maxLength={100} disabled={pending} />
          </FormField>
        ))}
      </div>
      {fields.map((field) => <AnswerInput key={field.id} field={field} value={answers[field.id]} disabled={pending} />)}
      {note}
      <SubmitRow state={state} pending={pending} label="저장" />
    </form>
  );
}

export function InviteForm({ programId, entryId }: { programId: string; entryId: string }) {
  const [state, action, pending] = useActionState(inviteMemberAction, initialEntryActionState);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="entryId" value={entryId} />
      <div className="flex flex-wrap items-end gap-2">
        <FormField id="invite-email" label="팀원 학교 메일" className="min-w-64 flex-1">
          <TextInput id="invite-email" name="email" type="email" placeholder="student@pusan.ac.kr" required disabled={pending} />
        </FormField>
        <UiButton type="submit" className="button-secondary min-h-10 px-4" disabled={pending}><UiText>{"초대"}</UiText></UiButton>
      </div>
      <Message state={state} />
    </form>
  );
}

export function RemoveMemberButton({ programId, entryId, userId, name }: { programId: string; entryId: string; userId: string; name: string }) {
  const [state, action, pending] = useActionState(removeMemberAction, initialEntryActionState);
  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="entryId" value={entryId} />
      <input type="hidden" name="userId" value={userId} />
      <ConfirmSubmitButton className="button-quiet button-compact min-h-8 px-2 text-[var(--danger)]" disabled={pending} confirmMessage={`${name} 님을 명단에서 뺄까요? 받은 서명은 모두 다시 받아야 합니다.`}>
        <UiText>{"빼기"}</UiText>
      </ConfirmSubmitButton>
      {state.status === "error" ? <Message state={state} /> : null}
    </form>
  );
}

/** 확인과 서명. 동의 문구마다 동의함/동의하지 않음, 그 아래 서명 칸. 필수 동의와 서명이 있어야 제출 단추가 켜진다. */
export function SignForm({ entryId, fingerprint, consents, programName, isLeader }: { entryId: string; fingerprint: string; consents: ApplicationConsent[]; programName: string; isLeader: boolean }) {
  const [state, action, pending] = useActionState(signApplicationAction, initialEntryActionState);
  const [agreed, setAgreed] = useState<Record<string, boolean>>({});
  const [inked, setInked] = useState(false);
  const ready = inked && consents.every(({ id, required }) => !required || agreed[id] === true);
  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="entryId" value={entryId} />
      {/* 이 화면이 보여 준 내용의 지문. 그 사이 내용이 바뀌면 서버가 서명을 받지 않는다. */}
      <input type="hidden" name="fingerprint" value={fingerprint} />
      {consents.map((consent) => (
        <fieldset key={consent.id} className="grid gap-2">
          <legend className="text-sm font-semibold">{consent.title}{consent.required ? <span className="text-[var(--danger)]">{" *"}</span> : null}</legend>
          <div className="max-h-56 overflow-y-auto whitespace-pre-line rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-3 text-[0.8125rem] leading-6">
            {consent.body.replaceAll("{프로그램명}", programName)}
          </div>
          <div className="flex flex-wrap gap-2">
            <ChoiceCard variant="inline" name={`c:${consent.id}`} value="AGREE" label="동의함" checked={agreed[consent.id] === true} onChange={() => setAgreed({ ...agreed, [consent.id]: true })} />
            <ChoiceCard variant="inline" name={`c:${consent.id}`} value="DISAGREE" label="동의하지 않음" checked={agreed[consent.id] === false} onChange={() => setAgreed({ ...agreed, [consent.id]: false })} />
          </div>
        </fieldset>
      ))}
      <div className="grid gap-2">
        <p className="text-sm font-semibold"><UiText>{"서명"}</UiText></p>
        <SignaturePad name="signature" label="서명" onChange={setInked} />
      </div>
      {isLeader ? <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"서명한 뒤 팀 내용이나 명단을 바꾸면 모든 팀원의 서명을 다시 받습니다."}</UiText></p> : null}
      <SubmitRow state={state} pending={pending} label={isLeader ? "서명하고 제출" : "서명"} disabled={!ready} />
    </form>
  );
}

export function CancelForm({ programId, entryId }: { programId: string; entryId: string }) {
  const [state, action, pending] = useActionState(cancelApplicationAction, initialEntryActionState);
  return (
    <form action={action} className="inline-flex flex-wrap items-center gap-2">
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="entryId" value={entryId} />
      <ConfirmSubmitButton className="button-quiet button-compact min-h-8 px-3 text-[var(--danger)]" disabled={pending} confirmMessage="신청을 취소할까요? 마감 전이면 새로 낼 수 있습니다.">
        <UiText>{"신청 취소"}</UiText>
      </ConfirmSubmitButton>
      {state.status === "error" ? <Message state={state} /> : null}
    </form>
  );
}
