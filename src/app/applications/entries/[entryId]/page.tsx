import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AppShell } from "@/app/_components/app-shell";
import { AnswerSheet, AnswerView } from "@/app/applications/_components/answer-view";
import { PrintButton } from "@/app/applications/_components/print-button";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { DEFAULT_RECIPIENT, renderProgramName } from "@/modules/program-application/domain/application-definition";
import { ENTRY_STATUS_LABEL } from "@/modules/program-application/domain/application-export";
import { loadEntryView } from "@/modules/program-application/infrastructure/prisma-application-entries";
import { Pill } from "@/modules/project-program/ui/work-screen";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { prisma } from "@/shared/infrastructure/database/prisma";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("참가 신청서");
}

const PERSONAL_ROWS = [["name", "이름"], ["department", "학과"], ["studentNumber", "학번"], ["grade", "학년"], ["phone", "연락처"], ["email", "메일"]] as const;

/** 신청서 한 장. 서명 당시 사본 기준. 관리자는 전부, 팀원은 자기 것과 팀 공통만. 인쇄해 PDF 로 남긴다. */
export default async function ApplicationEntryPage({ params }: { params: Promise<{ entryId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  const { entryId } = await params;
  const entry = await loadEntryView(prisma, { userId: actor.id, isAdmin: actor.role === "ADMIN" }, entryId);
  if (!entry) notFound();
  const teamFields = entry.definition.fields.filter(({ scope }) => scope === "TEAM");
  const personFields = entry.definition.fields.filter(({ scope }) => scope === "PERSON");
  const members = entry.members.filter(({ invite }) => invite !== "DECLINED");
  const backHref = actor.role === "ADMIN" ? `/topics/manage/${entry.programId}/applications` : `/applications/${entry.programId}`;

  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath={backHref} crumbs={[{ label: entry.programName, href: backHref }, { label: "참가 신청서" }]}>
      <article aria-labelledby="entry-title" className="mx-auto grid w-full max-w-3xl gap-6 bg-[var(--surface)] p-6 print:max-w-none print:p-0 sm:p-10">
        <header className="grid gap-2 text-center">
          <h1 id="entry-title" className="text-2xl font-bold"><UiText>{entry.definition.title ?? `${entry.programName} 참가 신청서`}</UiText></h1>
          <span className="flex flex-wrap items-center justify-center gap-2 print:hidden">
            <Pill tone={entry.status === "SUBMITTED" ? "success" : "accent"}>{ENTRY_STATUS_LABEL[entry.status]}</Pill>
            <Pill tone="plain">{entry.kind === "TEAM" ? "팀 신청" : "개인 신청"}</Pill>
            <PrintButton />
          </span>
          {entry.submittedAt ? <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"제출"}</UiText>{" "}<UiDate value={entry.submittedAt} mode="dateTime" /></p> : null}
        </header>

        {teamFields.length ? (
          <section aria-labelledby="entry-team" className="grid gap-2">
            <h2 id="entry-team" className="border-b border-[var(--line-strong)] pb-1 text-base font-semibold"><UiText>{entry.kind === "TEAM" ? "팀 공통" : "신청 내용"}</UiText></h2>
            <AnswerSheet fields={entry.definition.fields} answers={entry.teamAnswers} />
          </section>
        ) : null}

        {members.map((member) => {
          const self = actor.role === "ADMIN" || member.userId === actor.id;
          return (
            <section key={member.userId} aria-label={member.name} className="grid gap-2 break-inside-avoid">
              <h2 className="border-b border-[var(--line-strong)] pb-1 text-base font-semibold">
                {member.name}{" "}<span className="text-[0.8125rem] font-normal text-[var(--muted)]"><UiText>{member.role === "LEADER" ? (entry.kind === "TEAM" ? "대표" : "신청자") : "팀원"}</UiText></span>
              </h2>
              {self ? (
                <>
                  <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                    {PERSONAL_ROWS.map(([key, label]) => (
                      <div key={key} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2 py-1">
                        <dt className="text-[var(--muted)]"><UiText>{label}</UiText></dt>
                        <dd className="[overflow-wrap:anywhere]">{member.personal[key] || "-"}</dd>
                      </div>
                    ))}
                  </dl>
                  <AnswerView fields={personFields} answers={member.answers} />
                  <ul className="grid gap-1 text-sm">
                    {entry.definition.consents.map((consent) => (
                      <li key={consent.id} className="flex justify-between gap-3">
                        <span>{consent.title}</span>
                        <span className="font-medium"><UiText>{consent.id in member.consents ? (member.consents[consent.id] ? "동의함" : "동의하지 않음") : "-"}</UiText></span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              <div className="flex items-end justify-end gap-3 text-sm">
                {member.signedAt ? <span className="text-[var(--muted)]"><UiDate value={member.signedAt} mode="dateTime" /></span> : <span className="text-[var(--muted)]"><UiText>{"서명 전"}</UiText></span>}
                <span><UiText>{"신청자"}</UiText>{" "}{member.name}</span>
                {self && member.hasSignature
                  // eslint-disable-next-line @next/next/no-img-element -- 인증된 사람만 받는 작은 서명 그림이라 next/image 최적화 대상이 아니다.
                  ? <img src={`/api/program-applications/entries/${entry.id}/signatures/${encodeURIComponent(member.userId)}`} alt={`${member.name} 서명`} className="h-14 w-auto" />
                  : <span className="text-[var(--muted)]"><UiText>{member.signed ? "(서명함)" : "(서명)"}</UiText></span>}
              </div>
            </section>
          );
        })}

        {entry.snapshot ? (
          <section aria-labelledby="entry-consents" className="grid gap-2 break-before-page">
            <h2 id="entry-consents" className="border-b border-[var(--line-strong)] pb-1 text-base font-semibold"><UiText>{"동의 문구 (서명 당시)"}</UiText></h2>
            {entry.definition.consents.map((consent) => (
              <div key={consent.id} className="grid gap-1">
                <h3 className="text-sm font-semibold">{consent.title}</h3>
                <p className="whitespace-pre-line text-[0.8125rem] leading-6">{renderProgramName(consent.body, entry.programName)}</p>
              </div>
            ))}
          </section>
        ) : null}

        <footer className="pt-4 text-center text-lg font-semibold"><UiText>{entry.definition.recipient ?? DEFAULT_RECIPIENT}</UiText></footer>
      </article>
    </AppShell>
  );
}
