import Link from "next/link";

import { ApplicationEntriesTable } from "@/app/topics/_management/application-entries-table";
import { ApplicationFormEditor } from "@/app/topics/_management/application-form-editor";
import { ApplicationOpenSwitch } from "@/app/topics/_management/application-open-switch";
import { ApplicationSettingsForm } from "@/app/topics/_management/application-settings-form";
import { summarizeChoices } from "@/modules/program-application/domain/application-export";
import { listApplicationEntries, loadApplicationExport, loadApplicationSetup } from "@/modules/program-application/infrastructure/prisma-application-admin";
import { listProgramApplications } from "@/modules/program-application/infrastructure/prisma-program-applications";
import { cardClass, CardHead, Pill } from "@/modules/project-program/ui/work-screen";
import { hasQuestions } from "@/modules/program-application/domain/application-definition";
import { programManagementHref } from "@/modules/project-program/ui/program-management-route";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { UiNav, UiSection } from "@/modules/translation/ui/localized-elements";
import { prisma } from "@/shared/infrastructure/database/prisma";

export type ApplicationView = "questions" | "responses" | "settings";

const VIEWS: Array<{ key: ApplicationView; label: string }> = [
  { key: "questions", label: "질문" },
  { key: "responses", label: "응답" },
  { key: "settings", label: "설정" },
];

function viewHref(programId: string, view: ApplicationView) {
  const base = programManagementHref(programId, "applications");
  return view === "questions" ? base : `${base}/${view}`;
}

/** 프로그램 관리 > 신청서. 구글 폼처럼 질문 | 응답 | 설정 탭, 위에 응답 받기 스위치와 미리보기. */
export async function ApplicationFormWorkspace({ program, view }: { program: { id: string; name: string }; view: ApplicationView }) {
  const [setup, entries] = await Promise.all([
    loadApplicationSetup(prisma, program.id),
    listApplicationEntries(prisma, program.id, new Date()),
  ]);
  if (!setup) return null;
  const responseCount = entries.filter(({ status, isTestAccount }) => status !== "CANCELED" && !isTestAccount).length;

  let body;
  if (view === "settings") {
    body = (
      <UiSection aria-label="설정" className={cardClass}>
        <ApplicationSettingsForm
          programId={program.id}
          endsAt={setup.endsAt}
          mode={setup.mode}
          teamMin={setup.teamMin}
          teamMax={setup.teamMax}
          confirmationMessage={setup.definition.confirmationMessage}
          recipient={setup.definition.recipient}
        />
      </UiSection>
    );
  } else if (view === "responses") {
    const [exported, oldFiles] = await Promise.all([loadApplicationExport(prisma, program.id), listProgramApplications(prisma, program.id)]);
    const count = (status: string) => entries.filter((entry) => entry.status === status && !entry.isTestAccount && !entry.closedIncomplete).length;
    const stats: Array<[string, number]> = [
      ["제출 완료", count("SUBMITTED")],
      ["서명 대기", count("AWAITING_SIGNATURES")],
      ["작성 중", count("DRAFT")],
      ["미완료(마감 후)", entries.filter(({ closedIncomplete, isTestAccount }) => closedIncomplete && !isTestAccount).length],
    ];
    const summary = summarizeChoices(exported);
    body = (
      <div className="grid gap-3.5">
        <UiSection aria-label="응답 요약" className={`${cardClass} px-5 py-4`}>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {stats.map(([label, value]) => (
              <div key={label} className="rounded-[var(--radius-control)] bg-[var(--surface-subtle)] px-4 py-3">
                <p className="text-2xl font-bold tabular-nums">{value}</p>
                <p className="text-xs text-[var(--muted)]"><UiText>{label}</UiText></p>
              </div>
            ))}
          </div>
        </UiSection>
        <section aria-labelledby="application-entries-title" className={cardClass}>
          <CardHead
            id="application-entries-title"
            title={<UiText>{"개별 보기"}</UiText>}
            count={<UiText>{`응답 ${responseCount}개`}</UiText>}
            action={entries.length ? <a href={`/api/programs/${encodeURIComponent(program.id)}/application-entries`} className="button-secondary button-compact min-h-8 px-3 font-medium" download><UiText>{"스프레드시트(CSV) 다운로드"}</UiText></a> : undefined}
          />
          <ApplicationEntriesTable rows={entries} />
        </section>
        {summary.length ? (
          <section aria-labelledby="application-summary-title" className={cardClass}>
            <CardHead id="application-summary-title" title={<UiText>{"요약"}</UiText>} count={<UiText>{"제출 완료 기준"}</UiText>} />
            <div className="grid gap-5 px-5 pb-5">
              {summary.map((row) => {
                const max = Math.max(1, ...row.counts.map(({ count: value }) => value));
                return (
                  <div key={row.label} className="grid gap-2">
                    <p className="text-sm font-medium">{row.label} <span className="font-normal text-[var(--muted)]"><UiText>{`응답 ${row.total}개`}</UiText></span></p>
                    <div className="grid grid-cols-[minmax(6rem,10rem)_minmax(0,1fr)_2.5rem] items-center gap-x-3 gap-y-1.5 text-[0.8125rem]">
                      {row.counts.map(({ option, count: value }) => (
                        <div key={option} className="contents">
                          <span className="truncate">{option}</span>
                          <span className="h-2.5 rounded-full bg-[var(--surface-subtle)]"><span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${(value / max) * 100}%` }} /></span>
                          <span className="text-right tabular-nums">{value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ) : null}
        {oldFiles.length ? (
          <section aria-labelledby="application-old-files" className={cardClass}>
            <CardHead id="application-old-files" title={<UiText>{"예전 파일 신청서"}</UiText>} count={<UiText>{`${oldFiles.length}건`}</UiText>} action={<a href={`/api/programs/${encodeURIComponent(program.id)}/applications`} className="button-secondary button-compact min-h-8 px-3 font-medium" download><UiText>{"전체 다운로드"}</UiText></a>} />
            <ul className="px-5 pb-4 text-[0.8125rem]">
              {oldFiles.map((file) => (
                <li key={file.id} className="flex flex-wrap gap-3 border-t border-[var(--line)] py-2 first:border-t-0">
                  <span className="font-medium">{file.user.name}</span>
                  <span className="text-[var(--muted)]">{file.user.studentNumber ?? "-"}</span>
                  <a href={`/api/files/${file.file.id}`} className="text-[var(--primary)] hover:underline">{file.file.originalName}</a>
                  <span className="ml-auto tabular-nums text-[var(--muted)]"><UiDate value={file.submittedAt} mode="dateTime" /></span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    );
  } else {
    const otherPrograms = await prisma.projectProgram.findMany({ where: { id: { not: program.id } }, orderBy: { createdAt: "desc" }, select: { id: true, name: true } });
    body = <ApplicationFormEditor key={JSON.stringify(setup.definition)} programId={program.id} programName={program.name} definition={setup.definition} otherPrograms={otherPrograms} />;
  }

  return (
    <div className="grid gap-3.5">
      <header className={`${cardClass} grid gap-3 px-5 pt-4`}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="mr-auto text-base font-semibold"><UiText>{setup.definition.title ?? `${program.name} 참가 신청서`}</UiText></h2>
          {setup.enabled && !hasQuestions(setup.definition.fields) ? <Pill tone="warning"><UiText>{"질문이 없어 학생에게 보이지 않습니다"}</UiText></Pill> : null}
          {setup.endsAt ? <Pill tone="plain"><UiText>{"마감"}</UiText>{" "}<UiDate value={setup.endsAt} mode="dateTime" /></Pill> : null}
          <Link href={`/applications/${program.id}/preview`} target="_blank" className="button-secondary button-compact min-h-8 gap-1.5 px-3 font-medium"><UiText>{"미리보기"}</UiText></Link>
          <ApplicationOpenSwitch programId={program.id} enabled={setup.enabled} />
        </div>
        <UiNav aria-label="신청서 탭" className="flex justify-center gap-7">
          {VIEWS.map(({ key, label }) => (
            <Link
              key={key}
              href={viewHref(program.id, key)}
              aria-current={view === key ? "page" : undefined}
              className={`border-b-[3px] px-1 pb-2.5 text-sm ${view === key ? "border-[var(--accent)] font-bold text-[var(--accent)]" : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"}`}
            >
              <UiText>{label}</UiText>
              {key === "responses" && responseCount ? <span className="ml-1.5 rounded-full bg-[var(--accent)] px-1.5 text-xs text-white tabular-nums">{responseCount}</span> : null}
            </Link>
          ))}
        </UiNav>
      </header>
      {body}
    </div>
  );
}
