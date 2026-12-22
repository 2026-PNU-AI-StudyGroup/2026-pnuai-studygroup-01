import type { Answers, ApplicationField } from "@/modules/program-application/domain/application-definition";
import { UiText } from "@/modules/translation/ui/i18n-provider";

/** 읽기 전용 답 목록. 빈 답은 줄표로. */
export function AnswerView({ fields, answers }: { fields: ApplicationField[]; answers: Answers }) {
  if (!fields.length) return null;
  return (
    <dl className="grid gap-0 text-sm">
      {fields.map((field) => {
        const value = answers[field.id];
        const text = Array.isArray(value) ? value.join(", ") : value ?? "";
        return (
          <div key={field.id} className="grid gap-1 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)] [&+div]:border-t [&+div]:border-[var(--line)]">
            <dt className="text-[var(--muted)]"><UiText>{field.label}</UiText></dt>
            <dd className="whitespace-pre-line text-[var(--ink)] [overflow-wrap:anywhere]">{text || "-"}</dd>
          </div>
        );
      })}
    </dl>
  );
}
