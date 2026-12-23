"use client";

import { useState } from "react";

import { answerName, OTHER_CHOICE, otherName } from "@/app/applications/_lib/answer-form-data";
import { OTHER_PREFIX, type AnswerValue, type ApplicationField } from "@/modules/program-application/domain/application-definition";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { CustomSelect } from "@/shared/ui/custom-select";
import { ChoiceCard, FormField, Textarea, TextInput } from "@/shared/ui/form-system";

const otherText = (value: string) => value.startsWith(OTHER_PREFIX) ? value.slice(OTHER_PREFIX.length) : "";

/** 신청 항목 하나의 입력 칸. 이름은 a:{id}, 기타 직접 입력은 o:{id}. */
export function AnswerInput({ field, value, disabled }: { field: ApplicationField; value: AnswerValue | undefined; disabled?: boolean }) {
  const id = `answer-${field.id}`;
  const initial = Array.isArray(value) ? value : value ? [value] : [];
  const [chosen, setChosen] = useState<string[]>(initial.map((item) => item.startsWith(OTHER_PREFIX) ? OTHER_CHOICE : item));
  const [other, setOther] = useState(otherText(initial.find((item) => item.startsWith(OTHER_PREFIX)) ?? ""));
  const choice = field.type === "SINGLE_CHOICE" || field.type === "MULTI_CHOICE";
  const image = field.imageId
    // eslint-disable-next-line @next/next/no-img-element -- 로그인한 사람만 받는 신청서 이미지라 next/image 최적화 대상이 아니다.
    ? <img src={`/api/program-applications/images/${field.imageId}`} alt="" className="max-h-80 max-w-full rounded-[var(--radius-control)] border border-[var(--line)]" />
    : null;

  return (
    <FormField id={id} label={field.label} description={field.help} required={field.required} optional={!field.required}>
      {image}
      {field.type === "DROPDOWN" ? <CustomSelect id={id} name={answerName(field.id)} ariaLabel={field.label} options={(field.options ?? []).map((option) => ({ value: option, label: option }))} defaultValue={typeof value === "string" ? value : ""} placeholder="선택" disabled={disabled} /> : null}
      {field.type === "SHORT_TEXT" ? <TextInput id={id} name={answerName(field.id)} defaultValue={typeof value === "string" ? value : ""} maxLength={200} disabled={disabled} /> : null}
      {field.type === "LONG_TEXT" ? (
        <>
          <Textarea id={id} name={answerName(field.id)} rows={6} defaultValue={typeof value === "string" ? value : ""} maxLength={field.maxLength} disabled={disabled} />
          {field.maxLength ? <span className="text-xs text-[var(--muted)]"><UiText>{`${field.maxLength}자 이내`}</UiText></span> : null}
        </>
      ) : null}
      {field.type === "DATE" ? <TextInput id={id} type="date" name={answerName(field.id)} defaultValue={typeof value === "string" ? value : ""} disabled={disabled} /> : null}
      {choice ? (
        <div id={id} className="grid gap-1.5" role="group" aria-label={field.label}>
          {[...(field.options ?? []), ...(field.allowOther ? [OTHER_CHOICE] : [])].map((option) => (
            <ChoiceCard
              key={option}
              variant="inline"
              type={field.type === "MULTI_CHOICE" ? "checkbox" : "radio"}
              name={answerName(field.id)}
              value={option}
              label={option === OTHER_CHOICE ? "기타" : option}
              checked={chosen.includes(option)}
              disabled={disabled}
              onChange={(event) => setChosen(field.type === "MULTI_CHOICE"
                ? event.target.checked ? [...chosen, option] : chosen.filter((item) => item !== option)
                : [option])}
            />
          ))}
          {field.allowOther && chosen.includes(OTHER_CHOICE) ? (
            <TextInput name={otherName(field.id)} aria-label={`${field.label} 기타`} value={other} maxLength={100} disabled={disabled} onChange={(event) => setOther(event.target.value)} />
          ) : null}
        </div>
      ) : null}
    </FormField>
  );
}
