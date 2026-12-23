"use client";

import { useActionState, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import {
  loadProgramApplicationDefinitionAction,
  saveApplicationQuestionsAction,
  uploadApplicationImageAction,
} from "@/app/topics/_management/application-form-actions";
import { initialProgramActionState } from "@/app/topics/_management/program-form-state";
import type {
  ApplicationConsent,
  ApplicationDefinition,
  ApplicationField,
  ApplicationFieldType,
  ApplicationQuestionType,
} from "@/modules/program-application/domain/application-definition";
import { APPLICATION_PRESETS } from "@/modules/program-application/domain/application-presets";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { UiAside, UiButton, UiSection } from "@/modules/translation/ui/localized-elements";
import { CustomSelect } from "@/shared/ui/custom-select";
import { FileInput, Textarea, TextInput, Toggle } from "@/shared/ui/form-system";
import { IconButton } from "@/shared/ui/icon-button";
import { CloseIcon } from "@/shared/ui/workspace-icons";

/** 구글 폼 질문 유형 이름 그대로. */
export const QUESTION_TYPE_LABEL: Record<ApplicationQuestionType, string> = {
  SHORT_TEXT: "단답형",
  LONG_TEXT: "장문형",
  SINGLE_CHOICE: "객관식 질문",
  MULTI_CHOICE: "체크박스",
  DROPDOWN: "드롭다운",
  DATE: "날짜",
};
const BLOCK_LABEL: Record<Exclude<ApplicationFieldType, ApplicationQuestionType>, string> = {
  SECTION: "섹션",
  TEXT: "제목 및 설명",
  IMAGE: "이미지",
};
const typeOptions = Object.entries(QUESTION_TYPE_LABEL).map(([value, label]) => ({ value, label }));
const isQuestion = (type: ApplicationFieldType): type is ApplicationQuestionType => type in QUESTION_TYPE_LABEL;
const isChoice = (type: ApplicationFieldType) => type === "SINGLE_CHOICE" || type === "MULTI_CHOICE" || type === "DROPDOWN";
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}${Math.random()}`).replaceAll("-", "").slice(0, 10);
const imageSrc = (id: string) => `/api/program-applications/images/${id}`;

type Item = { kind: "field"; field: ApplicationField } | { kind: "consent"; consent: ApplicationConsent };

function Icon({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}
const ICONS = {
  add: "M12 7v10M7 12h10M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z",
  import: "M4 12h11M11 8l4 4-4 4M20 5v14",
  text: "M5 6h14M9 6v12M14 12h5M14 16h5",
  image: "M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM21 16l-5-5-8 8M9 10.5a1.5 1.5 0 1 0 0-.01",
  section: "M4 4h16v6H4zM4 14h16v6H4z",
  consent: "M9 12l2 2 4-4M4 7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z",
  copy: "M8 8h12v12H8zM16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13",
  up: "M6 15l6-6 6 6",
  down: "M6 9l6 6 6-6",
  desc: "M5 7h14M5 12h14M5 17h8",
};

function ToolButton({ label, icon, onClick, disabled }: { label: string; icon: keyof typeof ICONS; onClick: () => void; disabled?: boolean }) {
  return <IconButton type="button" aria-label={label} title={label} className="size-10!" onClick={onClick} disabled={disabled}><Icon d={ICONS[icon]} /></IconButton>;
}

/** 이미지 고르기. 고르면 바로 올리고 번호를 돌려준다. variant 는 아이콘 단추(질문 옆) 또는 큰 자리(이미지 블록). */
function ImagePicker({ programId, onUploaded, variant }: { programId: string; onUploaded: (imageId: string) => void; variant: "icon" | "area" }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <FileInput
        ref={inputRef}
        className="sr-only"
        accept="image/png,image/jpeg,image/webp"
        aria-label="이미지 파일"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setBusy(true);
          setError("");
          const data = new FormData();
          data.set("programId", programId);
          data.set("file", file);
          const result = await uploadApplicationImageAction(data);
          setBusy(false);
          if (result.ok) onUploaded(result.imageId);
          else setError(result.message);
        }}
      />
      {variant === "icon"
        ? <ToolButton label="이미지 추가" icon="image" onClick={() => inputRef.current?.click()} disabled={busy} />
        : <UiButton type="button" className="button-secondary min-h-24 border-dashed" onClick={() => inputRef.current?.click()} disabled={busy}><UiText>{busy ? "올리는 중" : "이미지 선택 (PNG, JPEG, WEBP · 2MB)"}</UiText></UiButton>}
      {error ? <p role="alert" className="text-[0.8125rem] text-[var(--danger)]"><UiText>{error}</UiText></p> : null}
    </>
  );
}

function ImageView({ imageId, onRemove }: { imageId: string; onRemove?: () => void }) {
  return (
    <div className="relative mt-3 inline-block max-w-full">
      {/* eslint-disable-next-line @next/next/no-img-element -- 로그인한 사람만 받는 신청서 이미지라 next/image 최적화 대상이 아니다. */}
      <img src={imageSrc(imageId)} alt="" className="max-h-80 max-w-full rounded-[var(--radius-control)] border border-[var(--line)]" />
      {onRemove ? <IconButton type="button" aria-label="이미지 삭제" className="absolute right-1 top-1 size-8! rounded-full bg-[var(--surface)] shadow-sm" onClick={onRemove}><CloseIcon className="size-4" /></IconButton> : null}
    </div>
  );
}

/** 접힌 질문 카드: 응답자가 보는 모양. */
function QuestionPreview({ field }: { field: ApplicationField }) {
  const marker = field.type === "MULTI_CHOICE" ? "rounded-[4px]" : "rounded-full";
  return (
    <div className="grid gap-2">
      <p className="font-medium">{field.label || <span className="text-[var(--muted)]"><UiText>{"제목 없는 질문"}</UiText></span>}{field.required ? <span className="text-[var(--danger)]">{" *"}</span> : null}</p>
      {field.help ? <p className="whitespace-pre-line text-[0.8125rem] text-[var(--muted)]">{field.help}</p> : null}
      {field.imageId ? <ImageView imageId={field.imageId} /> : null}
      {isChoice(field.type) ? (
        <ul className="grid gap-1.5 text-sm">
          {(field.type === "DROPDOWN" ? (field.options ?? []).slice(0, 3) : field.options ?? []).map((option, index) => (
            <li key={`${option}-${index}`} className="flex items-center gap-2.5">
              {field.type === "DROPDOWN" ? <span className="w-4 text-right text-[var(--muted)]">{index + 1}.</span> : <span className={`size-4 border-2 border-[var(--line-strong)] ${marker}`} />}
              {option}
            </li>
          ))}
          {field.allowOther ? <li className="flex items-center gap-2.5 text-[var(--muted)]"><span className={`size-4 border-2 border-[var(--line-strong)] ${marker}`} /><UiText>{"기타..."}</UiText></li> : null}
        </ul>
      ) : (
        <p className="w-3/5 border-b border-dotted border-[var(--line-strong)] pb-1.5 text-sm text-[var(--muted)]">
          <UiText>{field.type === "LONG_TEXT" ? "장문형 텍스트" : field.type === "DATE" ? "연도. 월. 일" : "단답형 텍스트"}</UiText>
        </p>
      )}
      <p className="text-xs text-[var(--muted)]"><UiText>{field.scope === "TEAM" ? "팀 공통 응답" : "개인별 응답"}</UiText></p>
    </div>
  );
}

function QuestionEditor({ field, programId, onChange }: { field: ApplicationField; programId: string; onChange: (next: ApplicationField) => void }) {
  const [showHelp, setShowHelp] = useState(Boolean(field.help));
  const options = field.options ?? [];
  const marker = field.type === "MULTI_CHOICE" ? "rounded-[4px]" : "rounded-full";
  return (
    <div className="grid gap-3">
      <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_13rem] sm:items-center">
        <TextInput aria-label="질문" placeholder="질문" value={field.label} maxLength={200} autoFocus={!field.label} onChange={(event) => onChange({ ...field, label: event.target.value })} className="border-0! border-b-2! border-[var(--accent)]! bg-[var(--surface-subtle)]! text-base!" />
        <ImagePicker programId={programId} variant="icon" onUploaded={(imageId) => onChange({ ...field, imageId })} />
        <CustomSelect ariaLabel="질문 유형" options={typeOptions} value={field.type} onValueChange={(value) => onChange({
          ...field,
          type: value as ApplicationQuestionType,
          ...(isChoice(value as ApplicationFieldType) && !options.length ? { options: ["옵션 1"] } : {}),
          ...(value === "LONG_TEXT" && !field.maxLength ? { maxLength: 1000 } : {}),
        })} />
      </div>
      {showHelp ? <Textarea aria-label="설명" placeholder="설명" rows={2} value={field.help ?? ""} onChange={(event) => onChange({ ...field, help: event.target.value || undefined })} /> : null}
      {field.imageId ? <ImageView imageId={field.imageId} onRemove={() => onChange({ ...field, imageId: undefined })} /> : null}
      {isChoice(field.type) ? (
        <ul className="grid gap-1.5">
          {options.map((option, index) => (
            <li key={index} className="flex items-center gap-2.5">
              {field.type === "DROPDOWN" ? <span className="w-5 text-right text-sm text-[var(--muted)]">{index + 1}.</span> : <span className={`size-4 shrink-0 border-2 border-[var(--line-strong)] ${marker}`} />}
              <TextInput aria-label={`옵션 ${index + 1}`} value={option} maxLength={100} onChange={(event) => onChange({ ...field, options: options.map((item, at) => at === index ? event.target.value : item) })} className="border-0! border-b! border-[var(--line)]! bg-transparent! px-0!" />
              <IconButton type="button" aria-label={`옵션 ${index + 1} 삭제`} className="size-8!" disabled={options.length <= 1} onClick={() => onChange({ ...field, options: options.filter((_, at) => at !== index) })}><CloseIcon className="size-4" /></IconButton>
            </li>
          ))}
          {field.allowOther ? (
            <li className="flex items-center gap-2.5 text-sm text-[var(--muted)]">
              <span className={`size-4 shrink-0 border-2 border-[var(--line-strong)] ${marker}`} /><span className="flex-1 border-b border-dotted border-[var(--line)] pb-1"><UiText>{"기타..."}</UiText></span>
              <IconButton type="button" aria-label="'기타' 삭제" className="size-8!" onClick={() => onChange({ ...field, allowOther: undefined })}><CloseIcon className="size-4" /></IconButton>
            </li>
          ) : null}
          <li className="flex items-center gap-2.5 text-sm">
            <span className="size-4 shrink-0" />
            <UiButton type="button" className="text-[var(--muted)] hover:underline" onClick={() => onChange({ ...field, options: [...options, `옵션 ${options.length + 1}`] })}><UiText>{"옵션 추가"}</UiText></UiButton>
            {field.type !== "DROPDOWN" && !field.allowOther ? <><span className="text-[var(--muted)]"><UiText>{"또는"}</UiText></span><UiButton type="button" className="font-medium text-[var(--accent)] hover:underline" onClick={() => onChange({ ...field, allowOther: true })}><UiText>{"'기타' 추가"}</UiText></UiButton></> : null}
          </li>
        </ul>
      ) : field.type === "LONG_TEXT" ? (
        <label className="flex items-center gap-2 text-sm text-[var(--muted)]">
          <UiText>{"최대 글자 수"}</UiText>
          <TextInput inputMode="numeric" aria-label="최대 글자 수" value={String(field.maxLength ?? "")} onChange={(event) => onChange({ ...field, maxLength: Number(event.target.value.replace(/\D/g, "")) || undefined })} className="w-28!" />
        </label>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3 text-[0.8125rem]">
        <span className="mr-auto inline-flex items-center gap-2 text-[var(--muted)]">
          <UiText>{"응답 단위"}</UiText>
          <span className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--line-strong)]">
            {(["TEAM", "PERSON"] as const).map((scope) => (
              <UiButton key={scope} type="button" aria-pressed={field.scope === scope} className={`px-3 py-1 ${field.scope === scope ? "bg-[var(--accent)] text-white" : "text-[var(--ink)]"}`} onClick={() => onChange({ ...field, scope })}>
                <UiText>{scope === "TEAM" ? "팀 공통" : "개인별"}</UiText>
              </UiButton>
            ))}
          </span>
        </span>
        <ToolButton label={showHelp ? "설명 숨기기" : "설명 추가"} icon="desc" onClick={() => { if (showHelp) onChange({ ...field, help: undefined }); setShowHelp(!showHelp); }} />
        <span className="mx-1 h-6 w-px bg-[var(--line-strong)]" />
        <Toggle label="필수" checked={field.required} onChange={(event) => onChange({ ...field, required: event.target.checked })} />
      </div>
    </div>
  );
}

function BlockEditor({ field, programId, onChange }: { field: ApplicationField; programId: string; onChange: (next: ApplicationField) => void }) {
  return (
    <div className="grid gap-2.5">
      <TextInput aria-label={field.type === "SECTION" ? "섹션 제목" : "제목"} placeholder={field.type === "SECTION" ? "섹션 제목" : "제목"} value={field.label} maxLength={200} onChange={(event) => onChange({ ...field, label: event.target.value })} className="border-0! border-b-2! border-[var(--accent)]! bg-[var(--surface-subtle)]! text-base! font-semibold" />
      {field.type !== "IMAGE" ? <Textarea aria-label="설명" placeholder="설명 (선택사항)" rows={3} value={field.help ?? ""} onChange={(event) => onChange({ ...field, help: event.target.value || undefined })} /> : null}
      {field.type === "IMAGE" ? (
        field.imageId
          ? <ImageView imageId={field.imageId} onRemove={() => onChange({ ...field, imageId: undefined })} />
          : <ImagePicker programId={programId} variant="area" onUploaded={(imageId) => onChange({ ...field, imageId })} />
      ) : null}
    </div>
  );
}

function ConsentEditor({ consent, onChange }: { consent: ApplicationConsent; onChange: (next: ApplicationConsent) => void }) {
  return (
    <div className="grid gap-2.5">
      <TextInput aria-label="동의 항목 제목" placeholder="동의 항목 제목" value={consent.title} maxLength={100} onChange={(event) => onChange({ ...consent, title: event.target.value })} className="border-0! border-b-2! border-[var(--accent)]! bg-[var(--surface-subtle)]! text-base!" />
      <Textarea aria-label="동의 내용" placeholder="동의 내용. {프로그램명} 은 프로그램 이름으로 바뀝니다." rows={8} value={consent.body} onChange={(event) => onChange({ ...consent, body: event.target.value })} />
      <div className="flex justify-end border-t border-[var(--line)] pt-3"><Toggle label="필수" checked={consent.required} onChange={(event) => onChange({ ...consent, required: event.target.checked })} /></div>
    </div>
  );
}

export function ApplicationFormEditor({ programId, programName, definition, otherPrograms }: {
  programId: string;
  programName: string;
  definition: ApplicationDefinition;
  otherPrograms: Array<{ id: string; name: string }>;
}) {
  const [state, action, pending] = useActionState(saveApplicationQuestionsAction, initialProgramActionState);
  const initial = useMemo(() => JSON.stringify(definition), [definition]);
  const [title, setTitle] = useState(definition.title ?? "");
  const [description, setDescription] = useState(definition.description ?? "");
  const [fields, setFields] = useState(definition.fields);
  const [consents, setConsents] = useState(definition.consents);
  const [active, setActive] = useState<string | null>("head");
  const [importOpen, setImportOpen] = useState(false);
  const [copyFrom, setCopyFrom] = useState("");
  const [importMessage, setImportMessage] = useState("");

  const current: ApplicationDefinition = { ...(title.trim() ? { title } : {}), ...(description.trim() ? { description } : {}), fields, consents };
  const serialized = JSON.stringify(current);
  const comparable = JSON.stringify({ ...(definition.title ? { title: definition.title } : {}), ...(definition.description ? { description: definition.description } : {}), fields: definition.fields, consents: definition.consents });
  const dirty = serialized !== comparable;

  // 저장하지 않고 나가면 묻는다.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const reset = () => {
    const original = JSON.parse(initial) as ApplicationDefinition;
    setTitle(original.title ?? "");
    setDescription(original.description ?? "");
    setFields(original.fields);
    setConsents(original.consents);
    setActive("head");
  };
  const apply = (next: ApplicationDefinition) => {
    setFields(next.fields.map((field) => ({ ...field, id: newId() })));
    setConsents(next.consents.map((consent) => ({ ...consent, id: newId() })));
    setActive(null);
  };

  /** 펼친 카드 바로 아래에 새 블록을 넣는다(구글 폼과 같음). 동의 항목은 동의 섹션에. */
  const insertField = (field: ApplicationField) => {
    const at = fields.findIndex(({ id }) => id === active);
    setFields(at < 0 ? [...fields, field] : [...fields.slice(0, at + 1), field, ...fields.slice(at + 1)]);
    setActive(field.id);
  };
  const addQuestion = () => insertField({ id: newId(), label: "", type: "SINGLE_CHOICE", scope: "TEAM", required: false, options: ["옵션 1"] });
  const addBlock = (type: "SECTION" | "TEXT" | "IMAGE") => insertField({ id: newId(), label: "", type, scope: "TEAM", required: false });
  const addConsent = () => {
    const consent: ApplicationConsent = { id: newId(), title: "", body: "", required: true };
    const at = consents.findIndex(({ id }) => id === active);
    setConsents(at < 0 ? [...consents, consent] : [...consents.slice(0, at + 1), consent, ...consents.slice(at + 1)]);
    setActive(consent.id);
  };

  const moveField = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= fields.length) return;
    const next = [...fields];
    [next[index], next[target]] = [next[target], next[index]];
    setFields(next);
  };
  const moveConsent = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= consents.length) return;
    const next = [...consents];
    [next[index], next[target]] = [next[target], next[index]];
    setConsents(next);
  };

  const sectionCount = 1 + fields.filter(({ type }) => type === "SECTION").length + 1;
  let sectionNumber = 1;
  const items: Item[] = [...fields.map((field) => ({ kind: "field" as const, field })), ...consents.map((consent) => ({ kind: "consent" as const, consent }))];
  const empty = fields.length === 0 && consents.length === 0;

  const card = (id: string, children: ReactNode, tools?: ReactNode, extraClass = "") => (
    <section
      key={id}
      className={`relative rounded-[var(--radius-panel)] border bg-[var(--surface)] px-6 py-5 ${active === id ? "border-[var(--line)] border-l-[6px] border-l-[var(--accent)] shadow-[0_6px_24px_rgba(16,40,72,.10)]" : "cursor-pointer border-[var(--line)] hover:border-[var(--line-strong)]"} ${extraClass}`}
      onClick={() => { if (active !== id) setActive(id); }}
    >
      {children}
      {active === id && tools ? <div className="mt-3 flex justify-end gap-1 text-[var(--muted)]">{tools}</div> : null}
    </section>
  );

  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="programId" value={programId} />
      <input type="hidden" name="definition" value={serialized} />
      <div className="grid justify-center gap-3.5 md:grid-cols-[minmax(0,48rem)_3.25rem]">
        <div className="grid min-w-0 gap-3">
          {empty ? (
            <section className="rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-6">
              <h3 className="text-base font-semibold"><UiText>{"새 신청서 만들기"}</UiText></h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <UiButton type="button" className="grid min-h-28 place-items-center rounded-[var(--radius-control)] border border-dashed border-[var(--line-strong)] text-sm hover:border-[var(--accent)]" onClick={() => { addQuestion(); }}>
                  <span className="grid justify-items-center gap-1"><Icon d={ICONS.add} /><UiText>{"빈 양식"}</UiText></span>
                </UiButton>
                {APPLICATION_PRESETS.map((preset) => (
                  <UiButton key={preset.key} type="button" className="grid min-h-28 place-items-center rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--accent-subtle)] text-sm font-medium hover:border-[var(--accent)]" onClick={() => apply(preset.definition)}>
                    <UiText>{preset.label}</UiText>
                  </UiButton>
                ))}
              </div>
            </section>
          ) : null}

          <span className="justify-self-start rounded-t-[10px] bg-[var(--accent)] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-white"><UiText>{`섹션 1/${sectionCount}`}</UiText></span>
          {card("head", active === "head" ? (
            <div className="grid gap-2.5">
              <TextInput aria-label="신청서 제목" placeholder={`${programName} 참가 신청서`} value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)} className="border-0! border-b-2! border-[var(--accent)]! bg-transparent! text-2xl! font-bold" />
              <Textarea aria-label="신청서 설명" placeholder="신청서 설명" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
              <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"제목을 비우면 프로그램 이름을 따라 자동으로 바뀝니다 · 질문·설명·동의 항목에 {프로그램명} 을 쓰면 지금 프로그램 이름으로 바뀝니다"}</UiText></p>
            </div>
          ) : (
            <div>
              <h3 className="text-2xl font-bold tracking-[-0.02em]">{(title || `${programName} 참가 신청서`).replaceAll("{프로그램명}", programName)}</h3>
              {description ? <p className="mt-1.5 whitespace-pre-line text-sm text-[var(--muted)]">{description}</p> : null}
            </div>
          ), undefined, "border-t-[10px]! border-t-[var(--accent)]!")}

          {items.map((item, index) => {
            if (item.kind === "consent") {
              const consentIndex = index - fields.length;
              const consent = item.consent;
              const header = consentIndex === 0 ? (
                <div key="consent-section" className="grid gap-3">
                  <span className="justify-self-start rounded-t-[10px] bg-[var(--accent)] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-white"><UiText>{`섹션 ${sectionCount}/${sectionCount}`}</UiText></span>
                  <section className="rounded-[var(--radius-panel)] border border-[var(--line)] border-t-[10px] border-t-[var(--accent)] bg-[var(--surface)] px-6 py-5">
                    <h3 className="text-xl font-semibold"><UiText>{"동의 및 서명"}</UiText></h3>
                    <p className="mt-1 text-sm text-[var(--muted)]"><UiText>{"동의 항목에 응답한 뒤 서명합니다. 팀 신청은 팀원 각자 응답하고 서명합니다."}</UiText></p>
                  </section>
                </div>
              ) : null;
              return (
                <div key={consent.id} className="grid gap-3">
                  {header}
                  {card(consent.id, active === consent.id
                    ? <ConsentEditor consent={consent} onChange={(next) => setConsents(consents.map((item2) => item2.id === consent.id ? next : item2))} />
                    : (
                      <div className="grid gap-2">
                        <p className="font-medium">{consent.title || <span className="text-[var(--muted)]"><UiText>{"제목 없는 동의 항목"}</UiText></span>}{consent.required ? <span className="text-[var(--danger)]">{" *"}</span> : null}</p>
                        <p className="line-clamp-3 whitespace-pre-line rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-3 py-2 text-[0.8125rem] text-[var(--muted)]">{consent.body.replaceAll("{프로그램명}", programName)}</p>
                        <p className="text-xs text-[var(--muted)]"><UiText>{"동의함 / 동의하지 않음 · 개인별 응답"}</UiText></p>
                      </div>
                    ), (
                    <>
                      <ToolButton label="위로" icon="up" onClick={() => moveConsent(consentIndex, -1)} disabled={consentIndex === 0} />
                      <ToolButton label="아래로" icon="down" onClick={() => moveConsent(consentIndex, 1)} disabled={consentIndex === consents.length - 1} />
                      <ToolButton label="복사" icon="copy" onClick={() => { const copy = { ...consent, id: newId() }; setConsents([...consents.slice(0, consentIndex + 1), copy, ...consents.slice(consentIndex + 1)]); setActive(copy.id); }} />
                      <ToolButton label="삭제" icon="trash" onClick={() => { setConsents(consents.filter(({ id }) => id !== consent.id)); setActive(null); }} />
                    </>
                  ))}
                </div>
              );
            }
            const field = item.field;
            const tools = (
              <>
                <ToolButton label="위로" icon="up" onClick={() => moveField(index, -1)} disabled={index === 0} />
                <ToolButton label="아래로" icon="down" onClick={() => moveField(index, 1)} disabled={index === fields.length - 1} />
                <ToolButton label="복사" icon="copy" onClick={() => { const copy = { ...field, id: newId() }; setFields([...fields.slice(0, index + 1), copy, ...fields.slice(index + 1)]); setActive(copy.id); }} />
                <ToolButton label="삭제" icon="trash" onClick={() => { setFields(fields.filter(({ id }) => id !== field.id)); setActive(null); }} />
              </>
            );
            if (field.type === "SECTION") {
              sectionNumber += 1;
              return (
                <div key={field.id} className="mt-3 grid gap-3">
                  <span className="justify-self-start rounded-t-[10px] bg-[var(--accent)] px-3.5 py-1.5 text-[0.8125rem] font-semibold text-white"><UiText>{`섹션 ${sectionNumber}/${sectionCount}`}</UiText></span>
                  {card(field.id, active === field.id
                    ? <BlockEditor field={field} programId={programId} onChange={(next) => setFields(fields.map((item2) => item2.id === field.id ? next : item2))} />
                    : <div><h3 className="text-xl font-semibold">{field.label || <span className="text-[var(--muted)]"><UiText>{"제목 없는 섹션"}</UiText></span>}</h3>{field.help ? <p className="mt-1 whitespace-pre-line text-sm text-[var(--muted)]">{field.help}</p> : null}</div>,
                  tools, "border-t-[10px]! border-t-[var(--accent)]!")}
                </div>
              );
            }
            return card(field.id, active === field.id
              ? (isQuestion(field.type)
                ? <QuestionEditor field={field} programId={programId} onChange={(next) => setFields(fields.map((item2) => item2.id === field.id ? next : item2))} />
                : <BlockEditor field={field} programId={programId} onChange={(next) => setFields(fields.map((item2) => item2.id === field.id ? next : item2))} />)
              : isQuestion(field.type)
                ? <QuestionPreview field={field} />
                : (
                  <div className="grid gap-1">
                    {field.label ? <p className="font-semibold">{field.label}</p> : null}
                    {field.help ? <p className="whitespace-pre-line text-sm text-[var(--muted)]">{field.help}</p> : null}
                    {field.imageId ? <ImageView imageId={field.imageId} /> : null}
                    {!field.label && !field.help && !field.imageId ? <p className="text-sm text-[var(--muted)]"><UiText>{BLOCK_LABEL[field.type as "TEXT" | "IMAGE"]}</UiText></p> : null}
                  </div>
                ), tools);
          })}

          <section className="rounded-[var(--radius-panel)] border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-6 py-5 text-sm text-[var(--muted)]">
            <p className="font-medium text-[var(--ink)]"><UiText>{"서명"}</UiText><span className="text-[var(--danger)]">{" *"}</span></p>
            <p className="mt-1"><UiText>{"응답자가 직접 그리는 서명 · 개인별 · 항상 마지막"}</UiText></p>
            <p className="mt-1"><UiText>{"인적 사항(이름, 학과, 학번, 학년, 연락처, 메일)은 첫 섹션에서 항상 받습니다."}</UiText></p>
          </section>
        </div>

        <UiAside aria-label="추가" className="sticky top-24 hidden h-fit gap-0.5 rounded-[10px] border border-[var(--line)] bg-[var(--surface)] p-1.5 shadow-[0_4px_16px_rgba(16,40,72,.08)] md:grid">
          <ToolButton label="질문 추가" icon="add" onClick={addQuestion} />
          <ToolButton label="질문 가져오기" icon="import" onClick={() => setImportOpen(!importOpen)} />
          <ToolButton label="제목 및 설명 추가" icon="text" onClick={() => addBlock("TEXT")} />
          <ToolButton label="이미지 추가" icon="image" onClick={() => addBlock("IMAGE")} />
          <ToolButton label="섹션 추가" icon="section" onClick={() => addBlock("SECTION")} />
          <ToolButton label="동의 항목 추가" icon="consent" onClick={addConsent} />
        </UiAside>
      </div>

      {/* 좁은 화면에서는 도구 막대를 아래 한 줄로 */}
      <div className="flex flex-wrap justify-center gap-1 md:hidden">
        <ToolButton label="질문 추가" icon="add" onClick={addQuestion} />
        <ToolButton label="질문 가져오기" icon="import" onClick={() => setImportOpen(!importOpen)} />
        <ToolButton label="제목 및 설명 추가" icon="text" onClick={() => addBlock("TEXT")} />
        <ToolButton label="이미지 추가" icon="image" onClick={() => addBlock("IMAGE")} />
        <ToolButton label="섹션 추가" icon="section" onClick={() => addBlock("SECTION")} />
        <ToolButton label="동의 항목 추가" icon="consent" onClick={addConsent} />
      </div>

      {importOpen ? (
        <UiSection aria-label="질문 가져오기" className="mx-auto grid w-full max-w-3xl gap-3 rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] p-5">
          <div className="flex items-center justify-between"><h3 className="font-semibold"><UiText>{"질문 가져오기"}</UiText></h3><IconButton type="button" aria-label="닫기" onClick={() => setImportOpen(false)}><CloseIcon className="size-4" /></IconButton></div>
          <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"가져오면 지금 질문과 동의 항목을 바꿉니다. 저장해야 반영됩니다."}</UiText></p>
          <div className="flex flex-wrap gap-2">
            {APPLICATION_PRESETS.map((preset) => (
              <UiButton key={preset.key} type="button" className="button-secondary button-compact min-h-9 px-3" onClick={() => { apply(preset.definition); setImportOpen(false); }}><UiText>{preset.label}</UiText></UiButton>
            ))}
          </div>
          {otherPrograms.length ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="min-w-64 flex-1"><CustomSelect ariaLabel="다른 프로그램" searchable placeholder="다른 프로그램 선택" options={otherPrograms.map(({ id, name }) => ({ value: id, label: name }))} value={copyFrom} onValueChange={setCopyFrom} /></div>
              <UiButton type="button" className="button-secondary min-h-10 px-3" disabled={!copyFrom} onClick={async () => {
                const copied = await loadProgramApplicationDefinitionAction(copyFrom);
                if (!copied || (!copied.fields.length && !copied.consents.length)) { setImportMessage("가져올 질문이 없습니다."); return; }
                apply(copied);
                setImportOpen(false);
              }}><UiText>{"가져오기"}</UiText></UiButton>
              {importMessage ? <p role="status" className="basis-full text-[0.8125rem] text-[var(--muted)]"><UiText>{importMessage}</UiText></p> : null}
            </div>
          ) : null}
        </UiSection>
      ) : null}

      {dirty || state.message ? (
        <div className="sticky bottom-4 z-10 mx-auto flex items-center gap-3 rounded-[12px] bg-[var(--ink)] px-4 py-2.5 text-sm whitespace-nowrap text-white shadow-[0_12px_32px_rgba(0,0,0,.22)]">
          {dirty
            ? <span><UiText>{"저장하지 않은 변경사항이 있습니다"}</UiText></span>
            : <span role={state.status === "error" ? "alert" : "status"}><UiText>{state.message}</UiText></span>}
          {dirty ? <UiButton type="button" className="px-2 text-[#cfd6df] hover:text-white" onClick={reset} disabled={pending}><UiText>{"변경 취소"}</UiText></UiButton> : null}
          {dirty ? <UiButton type="submit" className="rounded-[8px] bg-white px-4 py-1.5 font-bold text-[var(--ink)]" disabled={pending}><UiText>{pending ? "저장 중" : "저장"}</UiText></UiButton> : null}
          {dirty && state.status === "error" ? <span role="alert" className="text-[#ffb4b4]"><UiText>{state.message}</UiText></span> : null}
        </div>
      ) : null}
    </form>
  );
}
