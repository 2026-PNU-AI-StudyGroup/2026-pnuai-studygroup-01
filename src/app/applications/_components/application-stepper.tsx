"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, type ReactNode } from "react";

import { saveSectionAction } from "@/app/applications/_actions/application-entry-actions";
import { AnswerInput } from "@/app/applications/_components/answer-input";
import { SignForm } from "@/app/applications/_components/entry-forms";
import { PERSONAL_KEYS } from "@/app/applications/_lib/answer-form-data";
import { initialEntryActionState, type EntryActionState } from "@/app/applications/_lib/entry-action-state";
import {
  isAnswerField,
  splitSections,
  type Answers,
  type ApplicationDefinition,
  type ApplicationField,
} from "@/modules/program-application/domain/application-definition";
import type { PersonalInfo } from "@/modules/program-application/domain/application-entry";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton } from "@/modules/translation/ui/localized-elements";
import { ConfirmationDialog } from "@/shared/ui/confirmation-dialog";
import { FormField, TextInput } from "@/shared/ui/form-system";

const PERSONAL_LABEL: Record<keyof PersonalInfo, string> = { name: "이름", department: "학과", studentNumber: "학번", grade: "학년", phone: "연락처", email: "메일" };
const card = "rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] px-6 py-5";

function BlockView({ field }: { field: ApplicationField }) {
  return (
    <div className={`${card} grid gap-2`}>
      {field.label ? <p className="font-semibold">{field.label}</p> : null}
      {field.help ? <p className="whitespace-pre-line text-sm text-[var(--muted)]">{field.help}</p> : null}
      {field.imageId ? (
        // eslint-disable-next-line @next/next/no-img-element -- 로그인한 사람만 받는 신청서 이미지라 next/image 최적화 대상이 아니다.
        <img src={`/api/program-applications/images/${field.imageId}`} alt={field.label} className="max-w-full rounded-[var(--radius-control)] border border-[var(--line)]" />
      ) : null}
    </div>
  );
}

function ReadOnlyAnswer({ field, value }: { field: ApplicationField; value: Answers[string] | undefined }) {
  const text = Array.isArray(value) ? value.join(", ") : value ?? "";
  return (
    <div className={`${card} grid gap-1.5`}>
      <p className="font-medium">{field.label}{field.required ? <span className="text-[var(--danger)]">{" *"}</span> : null}</p>
      <p className="whitespace-pre-line text-sm [overflow-wrap:anywhere]">{text || <span className="text-[var(--muted)]">-</span>}</p>
      <p className="text-xs text-[var(--muted)]"><UiText>{"팀 공통 응답 · 대표가 작성"}</UiText></p>
    </div>
  );
}

/**
 * 구글 폼처럼 섹션마다 한 페이지. "다음"은 그 섹션 답을 저장하고 넘어간다. 마지막 페이지는 동의 및 서명.
 * preview 는 관리자 미리보기: 입력은 되지만 저장하지 않는다.
 */
export function ApplicationStepper({ entryId, programName, definition, teamAnswers, myAnswers, personal, isLeader, editable, preview = false, sign }: {
  entryId: string | null;
  programName: string;
  definition: ApplicationDefinition;
  teamAnswers: Answers;
  myAnswers: Answers;
  personal: PersonalInfo;
  isLeader: boolean;
  editable: boolean;
  preview?: boolean;
  /** 마지막 페이지에 들어갈 것. canSign 이면 서명 칸, 아니면 안내. */
  sign: { canSign: boolean; fingerprint: string; notice: ReactNode };
}) {
  const sections = splitSections(definition.fields);
  const total = sections.length + 1;
  const [step, setStep] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const router = useRouter();
  const [state, action, pending] = useActionState(async (previous: EntryActionState, formData: FormData) => {
    const result = await saveSectionAction(previous, formData);
    // '이전'도 저장한 뒤 넘어간다. 안 그러면 이 쪽에 적던 답이 사라진다.
    const move = formData.get("nav") === "back" ? -1 : 1;
    if (result.status === "success") { setDirty(false); setStep((current) => Math.max(0, current + move)); window.scrollTo({ top: 0 }); }
    return result;
  }, initialEntryActionState);

  // 답은 '다음'을 눌러야 저장된다. 그 전에 창을 닫거나 다른 화면으로 가면 묻는다.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    // beforeunload 는 화면 안 링크 이동을 못 잡아서, 링크 누름을 먼저 가로챈다.
    const intercept = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest?.("a[href]");
      if (!(anchor instanceof HTMLAnchorElement) || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveTo(url.pathname + url.search + url.hash);
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", intercept, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", intercept, true);
    };
  }, [dirty]);
  const leaveDialog = (
    <ConfirmationDialog
      open={leaveTo !== null}
      description="저장하지 않은 답이 있습니다. '다음'을 눌러야 저장됩니다. 그래도 나갈까요?"
      confirmLabel="나가기"
      onConfirm={() => { const href = leaveTo; setDirty(false); setLeaveTo(null); if (href) router.push(href); }}
      onCancel={() => setLeaveTo(null)}
    />
  );

  const back = () => { setStep(Math.max(0, step - 1)); window.scrollTo({ top: 0 }); };
  const progress = (
    <div className="grid gap-1.5">
      <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{`섹션 ${step + 1}/${total}`}</UiText></p>
      <div className="h-1.5 rounded-full bg-[var(--surface-subtle)]"><div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${((step + 1) / total) * 100}%` }} /></div>
    </div>
  );

  if (step >= sections.length) {
    return (
      <div className="grid gap-3">
        {progress}
        <section className={`${card} border-t-[10px] border-t-[var(--accent)]`}>
          <h2 className="text-xl font-semibold"><UiText>{"동의 및 서명"}</UiText></h2>
          <p className="mt-1 text-sm text-[var(--muted)]"><UiText>{"동의 항목에 응답한 뒤 서명하십시오."}</UiText></p>
        </section>
        <section className={card}>
          {preview ? (
            <>
              <SignForm entryId="preview" fingerprint={"0".repeat(64)} consents={definition.consents} programName={programName} isLeader={isLeader} />
              <p className="mt-3 text-[0.8125rem] font-medium text-[var(--warning)]"><UiText>{"미리보기에서는 제출되지 않습니다."}</UiText></p>
            </>
          ) : sign.canSign && entryId ? (
            <SignForm entryId={entryId} fingerprint={sign.fingerprint} consents={definition.consents} programName={programName} isLeader={isLeader} />
          ) : sign.notice}
        </section>
        <div className="flex justify-between">
          <UiButton type="button" className="button-secondary min-h-10 px-4" onClick={back}><UiText>{"이전"}</UiText></UiButton>
        </div>
      </div>
    );
  }

  const { section, items } = sections[step];
  const answerIds = items.filter((field) => isAnswerField(field) && (field.scope === "PERSON" || isLeader)).map(({ id }) => id);
  const saving = !(preview || !editable || !entryId);
  const form = (children: ReactNode) => !saving
    ? <form onSubmit={(event) => { event.preventDefault(); setStep(step + 1); window.scrollTo({ top: 0 }); }} className="grid gap-3">{children}</form>
    : <form action={action} onInput={() => setDirty(true)} onChange={() => setDirty(true)} className="grid gap-3"><input type="hidden" name="entryId" value={entryId} /><input type="hidden" name="fieldIds" value={answerIds.join(",")} />{children}</form>;

  return <>{form(
    <>
      {progress}
      {step === 0 ? (
        <section className={`${card} border-t-[10px] border-t-[var(--accent)]`}>
          <h2 className="text-2xl font-bold tracking-[-0.02em]">{definition.title ?? `${programName} 참가 신청서`}</h2>
          {definition.description ? <p className="mt-1.5 whitespace-pre-line text-sm text-[var(--muted)]">{definition.description}</p> : null}
          <p className="mt-3 text-[0.8125rem] text-[var(--danger)]"><UiText>{"* 표시는 필수 질문입니다."}</UiText></p>
        </section>
      ) : null}
      {section ? (
        <section className={`${card} border-t-[10px] border-t-[var(--accent)]`}>
          <h2 className="text-xl font-semibold">{section.label}</h2>
          {section.help ? <p className="mt-1 whitespace-pre-line text-sm text-[var(--muted)]">{section.help}</p> : null}
        </section>
      ) : null}
      {step === 0 ? (
        <section className={`${card} grid gap-3`}>
          <p className="font-medium"><UiText>{"인적 사항"}</UiText></p>
          <div className="grid gap-3 sm:grid-cols-2">
            {PERSONAL_KEYS.map((key) => (
              <FormField key={key} id={`personal-${key}`} label={PERSONAL_LABEL[key]} required={key === "name" || key === "email"}>
                <TextInput id={`personal-${key}`} name={editable && !preview ? `p:${key}` : undefined} defaultValue={personal[key]} maxLength={100} disabled={!editable && !preview} />
              </FormField>
            ))}
          </div>
        </section>
      ) : null}
      {items.map((field) => {
        if (!isAnswerField(field)) return <BlockView key={field.id} field={field} />;
        if (field.scope === "TEAM" && !isLeader && !preview) return <ReadOnlyAnswer key={field.id} field={field} value={teamAnswers[field.id]} />;
        const value = field.scope === "TEAM" ? teamAnswers[field.id] : myAnswers[field.id];
        return <div key={field.id} className={card}><AnswerInput field={field} value={value} disabled={(!editable && !preview) || pending} /></div>;
      })}
      {state.status === "error" ? <p role="alert" className="text-sm font-medium text-[var(--danger)]"><UiText>{state.message}</UiText></p> : null}
      <div className="flex flex-row-reverse justify-between gap-2">
        {/* Enter 는 첫 제출 단추를 누른다. 다음을 앞에 두고 row-reverse 로 자리만 바꾼다. */}
        <UiButton type="submit" className="button-primary min-h-10 px-5" disabled={pending}><UiText>{pending ? "저장 중" : "다음"}</UiText></UiButton>
        {step > 0
          ? saving
            ? <UiButton type="submit" name="nav" value="back" className="button-secondary min-h-10 px-4" disabled={pending}><UiText>{"이전"}</UiText></UiButton>
            : <UiButton type="button" className="button-secondary min-h-10 px-4" onClick={back}><UiText>{"이전"}</UiText></UiButton>
          : <span />}
      </div>
    </>,
  )}{leaveDialog}</>;
}
