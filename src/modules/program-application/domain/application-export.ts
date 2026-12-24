import { isAnswerField, type Answers, type AnswerValue, type ApplicationDefinition, type ApplicationField } from "@/modules/program-application/domain/application-definition";
import type { EntryKind, EntryStatus, PersonalInfo } from "@/modules/program-application/domain/application-entry";
import { csvCell } from "@/shared/csv";

export type ExportEntry = {
  id: string;
  kind: EntryKind;
  status: EntryStatus;
  /** 사본이 있으면 사본 양식, 없으면 지금 양식. */
  definition: ApplicationDefinition;
  teamAnswers: Answers;
  members: Array<{ role: "LEADER" | "MEMBER"; personal: PersonalInfo; answers: Answers; consents: Record<string, boolean>; signedAt: Date | null }>;
};

export const ENTRY_STATUS_LABEL: Record<EntryStatus, string> = {
  DRAFT: "작성 중",
  AWAITING_SIGNATURES: "서명 대기",
  SUBMITTED: "제출 완료",
  CANCELED: "취소",
};

/** 양식 안에서 이름이 겹치는 질문(복사한 질문 등)은 "이름 (2)" 처럼 열 이름을 따로 준다. 안 그러면 한쪽 답이 빠진다. */
function answerColumns(definition: ApplicationDefinition): Array<[string, ApplicationField]> {
  const seen = new Map<string, number>();
  return definition.fields.filter(isAnswerField).map((field) => {
    const count = (seen.get(field.label) ?? 0) + 1;
    seen.set(field.label, count);
    return [count === 1 ? field.label : `${field.label} (${count})`, field];
  });
}

/** 서명 시각은 한국 시간으로 적는다(엑셀에서 9시간 어긋나지 않게). */
const koreanTime = (date: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "medium" }).format(date);

const answerText = (value: AnswerValue | undefined) => Array.isArray(value) ? value.join(", ") : value ?? "";

/**
 * 받은 신청서 CSV. 한 줄이 한 사람이다. 항목 열은 신청서마다의 양식(사본) 이름을 모아 만들고, 같은 이름은 같은 열에 둔다.
 * 관리자가 항목을 지워도 이미 서명한 신청서의 답이 사라지지 않게 하려는 것이다.
 */
export function buildApplicationCsv(entries: ExportEntry[]): string {
  const fieldLabels: string[] = [];
  const consentTitles: string[] = [];
  for (const { definition } of entries) {
    for (const [label] of answerColumns(definition)) if (!fieldLabels.includes(label)) fieldLabels.push(label);
    for (const { title } of definition.consents) if (!consentTitles.includes(title)) consentTitles.push(title);
  }
  const header = ["신청서", "방식", "상태", "역할", "이름", "학과", "학번", "학년", "연락처", "메일", ...fieldLabels, ...consentTitles, "서명 시각"];
  const lines = entries.flatMap((entry) => entry.members.map((member) => {
    const byLabel = new Map(answerColumns(entry.definition));
    const consentByTitle = new Map(entry.definition.consents.map((consent) => [consent.title, consent]));
    return [
      entry.id,
      entry.kind === "TEAM" ? "팀" : "개인",
      ENTRY_STATUS_LABEL[entry.status],
      member.role === "LEADER" ? (entry.kind === "TEAM" ? "대표" : "본인") : "팀원",
      member.personal.name,
      member.personal.department,
      member.personal.studentNumber,
      member.personal.grade,
      member.personal.phone,
      member.personal.email,
      ...fieldLabels.map((label) => {
        const field = byLabel.get(label);
        if (!field) return "";
        return answerText(field.scope === "TEAM" ? entry.teamAnswers[field.id] : member.answers[field.id]);
      }),
      ...consentTitles.map((title) => {
        const consent = consentByTitle.get(title);
        if (!consent || !(consent.id in member.consents)) return "";
        return member.consents[consent.id] ? "동의" : "동의 안 함";
      }),
      member.signedAt ? koreanTime(member.signedAt) : "",
    ];
  }));
  return `\uFEFF${[header, ...lines].map((cells) => cells.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export type ChoiceSummary = { label: string; total: number; counts: Array<{ option: string; count: number }> };

/**
 * 응답 탭 요약: 제출 완료된 신청서의 객관식 질문·체크박스·드롭다운 응답을 옵션별로 센다.
 * 팀 공통 질문은 신청서마다 한 번, 개인별 질문은 사람마다 센다. 같은 이름의 질문은 한 줄로 모은다.
 */
export function summarizeChoices(entries: ExportEntry[]): ChoiceSummary[] {
  const byLabel = new Map<string, { total: number; counts: Map<string, number> }>();
  const bump = (label: string, options: string[], value: AnswerValue | undefined) => {
    const row = byLabel.get(label) ?? { total: 0, counts: new Map(options.map((option) => [option, 0])) };
    byLabel.set(label, row);
    const values = Array.isArray(value) ? value : value ? [value] : [];
    if (!values.length) return;
    row.total += 1;
    for (const item of values) row.counts.set(item, (row.counts.get(item) ?? 0) + 1);
  };
  for (const entry of entries.filter(({ status }) => status === "SUBMITTED")) {
    for (const [label, field] of answerColumns(entry.definition)) {
      if (field.type !== "SINGLE_CHOICE" && field.type !== "MULTI_CHOICE" && field.type !== "DROPDOWN") continue;
      if (field.scope === "TEAM") bump(label, field.options ?? [], entry.teamAnswers[field.id]);
      else for (const member of entry.members) bump(label, field.options ?? [], member.answers[field.id]);
    }
  }
  return [...byLabel].map(([label, { total, counts }]) => ({ label, total, counts: [...counts].map(([option, count]) => ({ option, count })) }));
}
