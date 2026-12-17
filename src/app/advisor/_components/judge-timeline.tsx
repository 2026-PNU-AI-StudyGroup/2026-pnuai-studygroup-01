import type { JudgeRubricStatus } from "@/modules/advisor/domain/judge-task";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { UiOl } from "@/modules/translation/ui/localized-elements";

type Point = { key: string; title?: string; label: string; at: Date; done: boolean };

/** 채점표마다 마감과 확정, 마지막에 프로그램 종료. 지난 점은 채움, 현재는 굵은 테두리, 다음은 빈 점. */
export function JudgeTimeline({ rubrics, programEndsAt, now }: { rubrics: JudgeRubricStatus[]; programEndsAt: Date; now: Date }) {
  const points: Point[] = [
    ...rubrics.flatMap((rubric): Point[] => [
      { key: `${rubric.rubricId}:due`, title: rubric.title, label: "마감", at: rubric.gradingDueAt, done: rubric.phase !== "SCORING" },
      { key: `${rubric.rubricId}:final`, title: rubric.title, label: "확정", at: rubric.gradingDueAt, done: rubric.phase === "FINAL" },
    ]),
    { key: "end", label: "프로그램 종료", at: programEndsAt, done: now > programEndsAt },
  ];
  const current = points.findIndex(({ done }) => !done);
  return (
    <UiOl aria-label="심사 흐름" className="flex flex-wrap gap-x-6 gap-y-2 px-1 text-xs text-[var(--muted)]">
      {points.map((point, index) => (
        <li key={point.key} aria-current={index === current ? "step" : undefined} className={`flex items-center gap-1.5 ${index === current ? "font-semibold text-[var(--ink)]" : ""}`}>
          <span aria-hidden="true" className={`size-2.5 rounded-full border ${point.done ? "border-[var(--primary)] bg-[var(--primary)]" : index === current ? "border-2 border-[var(--primary)] bg-white" : "border-[var(--line)] bg-white"}`} />
          {point.title ? <UiText>{point.title}</UiText> : null}<UiText>{point.label}</UiText>
          {point.key.endsWith(":final") ? null : <UiDate value={point.at} mode="date" />}
        </li>
      ))}
    </UiOl>
  );
}
