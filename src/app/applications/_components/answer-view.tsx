import { isAnswerField, type Answers, type ApplicationField } from "@/modules/program-application/domain/application-definition";
import { UiText } from "@/modules/translation/ui/i18n-provider";

function AnswerRow({ field, answers }: { field: ApplicationField; answers: Answers }) {
  const value = answers[field.id];
  const text = Array.isArray(value) ? value.join(", ") : value ?? "";
  return (
    <div className="grid gap-1 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)] [&+div]:border-t [&+div]:border-[var(--line)]">
      <dt className="text-[var(--muted)]"><UiText>{field.label}</UiText></dt>
      <dd className="whitespace-pre-line text-[var(--ink)] [overflow-wrap:anywhere]">{text || "-"}</dd>
    </div>
  );
}

/** 읽기 전용 답 목록. 답이 없는 블록(섹션, 제목 및 설명, 이미지)은 뺀다. */
export function AnswerView({ fields, answers }: { fields: ApplicationField[]; answers: Answers }) {
  const answerFields = fields.filter(isAnswerField);
  if (!answerFields.length) return null;
  return <dl className="grid gap-0 text-sm">{answerFields.map((field) => <AnswerRow key={field.id} field={field} answers={answers} />)}</dl>;
}

/**
 * 신청서 한 장의 팀 공통 부분. 양식 순서대로 섹션 제목, 제목 및 설명, 이미지와 팀 공통 답을 보여 준다.
 * 개인별 질문은 사람마다 따로 보여 주므로 여기서는 뺀다.
 */
export function AnswerSheet({ fields, answers }: { fields: ApplicationField[]; answers: Answers }) {
  const shown = fields.filter((field) => !isAnswerField(field) || field.scope === "TEAM");
  return (
    <div className="grid gap-2 text-sm">
      {shown.map((field) => {
        if (field.type === "SECTION") return <h3 key={field.id} className="mt-3 border-b border-[var(--line-strong)] pb-1 text-base font-semibold">{field.label}</h3>;
        if (field.type === "TEXT") return <div key={field.id} className="grid gap-0.5">{field.label ? <p className="font-medium">{field.label}</p> : null}{field.help ? <p className="whitespace-pre-line text-[var(--muted)]">{field.help}</p> : null}</div>;
        if (field.type === "IMAGE") return field.imageId ? (
          // eslint-disable-next-line @next/next/no-img-element -- 로그인한 사람만 받는 신청서 이미지라 next/image 최적화 대상이 아니다.
          <img key={field.id} src={`/api/program-applications/images/${field.imageId}`} alt={field.label} className="max-h-64 max-w-full break-inside-avoid" />
        ) : null;
        return <dl key={field.id}><AnswerRow field={field} answers={answers} /></dl>;
      })}
    </div>
  );
}
