"use client";

import { useActionState, useState } from "react";

import { loadProgramApplicationDefinitionAction, saveApplicationSetupAction } from "@/app/topics/_management/application-form-actions";
import { ActionBar } from "@/app/topics/_management/program-management-forms";
import { initialProgramActionState } from "@/app/topics/_management/program-form-state";
import formStyles from "@/app/topics/_management/program-form.module.css";
import styles from "@/app/topics/_management/program-management.module.css";
import type {
  ApplicationConsent,
  ApplicationDefinition,
  ApplicationField,
  ApplicationFieldType,
} from "@/modules/program-application/domain/application-definition";
import { APPLICATION_PRESETS } from "@/modules/program-application/domain/application-presets";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiButton } from "@/modules/translation/ui/localized-elements";
import { CustomSelect } from "@/shared/ui/custom-select";
import { koreanDateTimeInput } from "@/shared/ui/date-time-input-value";
import { ChoiceCard, DateTimeInput, FormField, Textarea, TextInput, Toggle } from "@/shared/ui/form-system";
import { IconButton } from "@/shared/ui/icon-button";
import { ChevronIcon, CloseIcon, EditIcon } from "@/shared/ui/workspace-icons";

const TYPE_LABEL: Record<ApplicationFieldType, string> = {
  SHORT_TEXT: "짧은 글",
  LONG_TEXT: "긴 글",
  SINGLE_CHOICE: "하나 고르기",
  MULTI_CHOICE: "여러 개 고르기",
  DATE: "날짜",
};
const typeOptions = Object.entries(TYPE_LABEL).map(([value, label]) => ({ value, label }));
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now() + Math.random())).slice(0, 8);

function move<T>(items: T[], index: number, delta: number): T[] {
  const next = [...items];
  const target = index + delta;
  if (target < 0 || target >= next.length) return items;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

function RowTools({ label, index, count, onMove, onEdit, onRemove }: { label: string; index: number; count: number; onMove: (delta: number) => void; onEdit: () => void; onRemove: () => void }) {
  return (
    <span className="flex shrink-0 items-center">
      <IconButton type="button" aria-label={`${label} 위로`} disabled={index === 0} onClick={() => onMove(-1)}><ChevronIcon className="size-4 -rotate-90" /></IconButton>
      <IconButton type="button" aria-label={`${label} 아래로`} disabled={index === count - 1} onClick={() => onMove(1)}><ChevronIcon className="size-4 rotate-90" /></IconButton>
      <IconButton type="button" aria-label={`${label} 고치기`} onClick={onEdit}><EditIcon className="size-4" /></IconButton>
      <IconButton type="button" aria-label={`${label} 지우기`} onClick={onRemove}><CloseIcon className="size-4" /></IconButton>
    </span>
  );
}

function FieldEditor({ field, onDone }: { field: ApplicationField; onDone: (next: ApplicationField) => void }) {
  const [draft, setDraft] = useState(field);
  const choice = draft.type === "SINGLE_CHOICE" || draft.type === "MULTI_CHOICE";
  return (
    <div className="grid gap-3 rounded-[var(--radius-control)] border border-[var(--line-strong)] p-4">
      <FormField id={`field-label-${field.id}`} label="항목 이름">
        <TextInput id={`field-label-${field.id}`} value={draft.label} maxLength={100} onChange={(event) => setDraft({ ...draft, label: event.target.value })} />
      </FormField>
      <FormField id={`field-type-${field.id}`} label="종류">
        <CustomSelect id={`field-type-${field.id}`} ariaLabel="종류" options={typeOptions} value={draft.type} onValueChange={(value) => setDraft({ ...draft, type: value as ApplicationFieldType, ...(value === "LONG_TEXT" && !draft.maxLength ? { maxLength: 1000 } : {}) })} />
      </FormField>
      <fieldset className={formStyles.radioGroup}>
        <legend><UiText>{"누가 쓰나"}</UiText></legend>
        <ChoiceCard variant="inline" name={`scope-${field.id}`} value="TEAM" checked={draft.scope === "TEAM"} onChange={() => setDraft({ ...draft, scope: "TEAM" })} label="팀 공통 (대표가 한 번)" />
        <ChoiceCard variant="inline" name={`scope-${field.id}`} value="PERSON" checked={draft.scope === "PERSON"} onChange={() => setDraft({ ...draft, scope: "PERSON" })} label="사람마다" />
      </fieldset>
      <Toggle label="필수" checked={draft.required} onChange={(event) => setDraft({ ...draft, required: event.target.checked })} />
      {draft.type === "LONG_TEXT" ? (
        <FormField id={`field-max-${field.id}`} label="최대 글자 수">
          <TextInput id={`field-max-${field.id}`} inputMode="numeric" value={String(draft.maxLength ?? "")} onChange={(event) => setDraft({ ...draft, maxLength: Number(event.target.value.replace(/\D/g, "")) || undefined })} />
        </FormField>
      ) : null}
      {choice ? (
        <>
          <FormField id={`field-options-${field.id}`} label="보기" description="한 줄에 하나">
            <Textarea id={`field-options-${field.id}`} rows={3} value={(draft.options ?? []).join("\n")} onChange={(event) => setDraft({ ...draft, options: event.target.value.split("\n") })} />
          </FormField>
          <Toggle label="기타 직접 입력 허용" checked={Boolean(draft.allowOther)} onChange={(event) => setDraft({ ...draft, allowOther: event.target.checked || undefined })} />
        </>
      ) : null}
      <FormField id={`field-help-${field.id}`} label="안내 문구" optional>
        <Textarea id={`field-help-${field.id}`} rows={2} value={draft.help ?? ""} onChange={(event) => setDraft({ ...draft, help: event.target.value || undefined })} />
      </FormField>
      <div className="flex justify-end">
        <UiButton type="button" className="button-secondary button-compact min-h-8 px-3" onClick={() => onDone({ ...draft, options: choice ? (draft.options ?? []).map((option) => option.trim()).filter(Boolean) : undefined })}>
          <UiText>{"완료"}</UiText>
        </UiButton>
      </div>
    </div>
  );
}

function ConsentEditor({ consent, onDone }: { consent: ApplicationConsent; onDone: (next: ApplicationConsent) => void }) {
  const [draft, setDraft] = useState(consent);
  return (
    <div className="grid gap-3 rounded-[var(--radius-control)] border border-[var(--line-strong)] p-4">
      <FormField id={`consent-title-${consent.id}`} label="제목">
        <TextInput id={`consent-title-${consent.id}`} value={draft.title} maxLength={100} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
      </FormField>
      <FormField id={`consent-body-${consent.id}`} label="내용" description="{프로그램명} 은 프로그램 이름으로 바뀝니다">
        <Textarea id={`consent-body-${consent.id}`} rows={8} value={draft.body} onChange={(event) => setDraft({ ...draft, body: event.target.value })} />
      </FormField>
      <Toggle label="필수 동의" checked={draft.required} onChange={(event) => setDraft({ ...draft, required: event.target.checked })} />
      <div className="flex justify-end">
        <UiButton type="button" className="button-secondary button-compact min-h-8 px-3" onClick={() => onDone(draft)}><UiText>{"완료"}</UiText></UiButton>
      </div>
    </div>
  );
}

const chip = "rounded-full bg-[var(--surface-subtle)] px-2 py-0.5 text-xs text-[var(--muted)]";

export function ApplicationSetupPanel({ programId, enabled, endsAt, mode, teamMin, teamMax, definition, otherPrograms }: {
  programId: string;
  enabled: boolean;
  endsAt: Date | null;
  mode: "INDIVIDUAL" | "TEAM" | "BOTH";
  teamMin: number | null;
  teamMax: number | null;
  definition: ApplicationDefinition;
  otherPrograms: Array<{ id: string; name: string }>;
}) {
  const [state, action, pending] = useActionState(saveApplicationSetupAction, initialProgramActionState);
  const [on, setOn] = useState(enabled);
  const [kind, setKind] = useState(mode);
  const [fields, setFields] = useState(definition.fields);
  const [consents, setConsents] = useState(definition.consents);
  const [editing, setEditing] = useState<string | null>(null);
  const [copyFrom, setCopyFrom] = useState("");
  const [copyMessage, setCopyMessage] = useState("");

  const apply = (next: ApplicationDefinition) => {
    setFields(next.fields.map((field) => ({ ...field })));
    setConsents(next.consents.map((consent) => ({ ...consent })));
    setEditing(null);
  };

  return (
    <form action={action} aria-busy={pending} className={styles.form}>
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="enabled" value={String(on)} />
      <input type="hidden" name="mode" value={kind} />
      <input type="hidden" name="definition" value={JSON.stringify({ fields, consents })} />
      <div className={styles.fields}>
        <Toggle label="신청 받기" description="켜면 학생이 프로그램 화면에서 신청합니다" checked={on} onChange={(event) => setOn(event.target.checked)} />
        <FormField id="application-ends-at" label="마감" description="비우면 끌 때까지 받습니다.">
          <DateTimeInput id="application-ends-at" name="endsAt" defaultValue={endsAt ? koreanDateTimeInput(endsAt) : ""} aria-label="신청서 마감" />
        </FormField>
        <fieldset className={formStyles.radioGroup}>
          <legend><UiText>{"신청 방식"}</UiText></legend>
          <ChoiceCard variant="inline" name="modeChoice" value="INDIVIDUAL" checked={kind === "INDIVIDUAL"} onChange={() => setKind("INDIVIDUAL")} label="개인만" />
          <ChoiceCard variant="inline" name="modeChoice" value="TEAM" checked={kind === "TEAM"} onChange={() => setKind("TEAM")} label="팀만" />
          <ChoiceCard variant="inline" name="modeChoice" value="BOTH" checked={kind === "BOTH"} onChange={() => setKind("BOTH")} label="개인과 팀 둘 다" />
        </fieldset>
        {kind !== "INDIVIDUAL" ? (
          <div className="grid grid-cols-2 gap-3">
            <FormField id="application-team-min" label="팀 최소 인원" optional>
              <TextInput id="application-team-min" name="teamMin" inputMode="numeric" defaultValue={teamMin ?? ""} />
            </FormField>
            <FormField id="application-team-max" label="팀 최대 인원" optional>
              <TextInput id="application-team-max" name="teamMax" inputMode="numeric" defaultValue={teamMax ?? ""} />
            </FormField>
          </div>
        ) : <><input type="hidden" name="teamMin" value="" /><input type="hidden" name="teamMax" value="" /></>}

        <section aria-labelledby="application-fields-title" className="grid gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="application-fields-title" className="text-sm font-semibold"><UiText>{"신청 항목"}</UiText></h3>
            <span className="flex flex-wrap items-center gap-2">
              {APPLICATION_PRESETS.map((preset) => (
                <UiButton key={preset.key} type="button" className="button-quiet button-compact min-h-8 px-3" onClick={() => apply(preset.definition)}>
                  <UiText>{`${preset.label} 불러오기`}</UiText>
                </UiButton>
              ))}
            </span>
          </div>
          <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"이름, 학과, 학번, 학년, 연락처, 메일은 항상 받습니다."}</UiText></p>
          {fields.length ? (
            <ul className="grid gap-1.5">
              {fields.map((field, index) => editing === field.id ? (
                <li key={field.id}><FieldEditor field={field} onDone={(next) => { setFields(fields.map((item) => item.id === field.id ? next : item)); setEditing(null); }} /></li>
              ) : (
                <li key={field.id} className="flex min-w-0 items-center gap-3 rounded-[var(--radius-control)] border border-[var(--line)] px-3 py-1.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{field.label || "(이름 없음)"}{field.required ? <span className="text-[var(--danger)]">{" *"}</span> : null}</span>
                    <span className="mt-0.5 flex flex-wrap gap-1.5">
                      <span className={chip}><UiText>{TYPE_LABEL[field.type]}</UiText></span>
                      <span className={chip}><UiText>{field.scope === "TEAM" ? "팀 공통" : "사람마다"}</UiText></span>
                    </span>
                  </span>
                  <RowTools label={field.label} index={index} count={fields.length} onMove={(delta) => setFields(move(fields, index, delta))} onEdit={() => setEditing(field.id)} onRemove={() => setFields(fields.filter(({ id }) => id !== field.id))} />
                </li>
              ))}
            </ul>
          ) : <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"아직 항목이 없습니다. 기본 묶음을 불러오거나 추가하세요."}</UiText></p>}
          <UiButton type="button" className="button-secondary button-compact min-h-8 justify-self-start px-3" onClick={() => {
            const field: ApplicationField = { id: newId(), label: "", type: "SHORT_TEXT", scope: "TEAM", required: false };
            setFields([...fields, field]);
            setEditing(field.id);
          }}><UiText>{"항목 추가"}</UiText></UiButton>
        </section>

        <section aria-labelledby="application-consents-title" className="grid gap-2">
          <h3 id="application-consents-title" className="text-sm font-semibold"><UiText>{"동의 문구"}</UiText></h3>
          {consents.length ? (
            <ul className="grid gap-1.5">
              {consents.map((consent, index) => editing === consent.id ? (
                <li key={consent.id}><ConsentEditor consent={consent} onDone={(next) => { setConsents(consents.map((item) => item.id === consent.id ? next : item)); setEditing(null); }} /></li>
              ) : (
                <li key={consent.id} className="flex min-w-0 items-center gap-3 rounded-[var(--radius-control)] border border-[var(--line)] px-3 py-1.5">
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{consent.title || "(제목 없음)"}{consent.required ? <span className="text-[var(--danger)]">{" *"}</span> : null}</span>
                  <RowTools label={consent.title} index={index} count={consents.length} onMove={(delta) => setConsents(move(consents, index, delta))} onEdit={() => setEditing(consent.id)} onRemove={() => setConsents(consents.filter(({ id }) => id !== consent.id))} />
                </li>
              ))}
            </ul>
          ) : null}
          <UiButton type="button" className="button-secondary button-compact min-h-8 justify-self-start px-3" onClick={() => {
            const consent: ApplicationConsent = { id: newId(), title: "", body: "", required: true };
            setConsents([...consents, consent]);
            setEditing(consent.id);
          }}><UiText>{"동의 문구 추가"}</UiText></UiButton>
        </section>

        {otherPrograms.length ? (
          <div className="flex flex-wrap items-end gap-2">
            <FormField id="application-copy-from" label="다른 프로그램에서 가져오기" optional className="min-w-64 flex-1">
              <CustomSelect id="application-copy-from" ariaLabel="다른 프로그램에서 가져오기" searchable options={otherPrograms.map(({ id, name }) => ({ value: id, label: name }))} value={copyFrom} onValueChange={setCopyFrom} />
            </FormField>
            <UiButton type="button" className="button-secondary button-compact min-h-10 px-3" disabled={!copyFrom} onClick={async () => {
              const copied = await loadProgramApplicationDefinitionAction(copyFrom);
              if (!copied || !copied.fields.length) { setCopyMessage("가져올 항목이 없습니다."); return; }
              apply(copied);
              setCopyMessage("가져왔습니다. 저장해야 반영됩니다.");
            }}><UiText>{"가져오기"}</UiText></UiButton>
            {copyMessage ? <p role="status" className="basis-full text-[0.8125rem] text-[var(--muted)]"><UiText>{copyMessage}</UiText></p> : null}
          </div>
        ) : null}
      </div>
      <ActionBar state={state} pending={pending} label="신청서 설정 저장" />
    </form>
  );
}
