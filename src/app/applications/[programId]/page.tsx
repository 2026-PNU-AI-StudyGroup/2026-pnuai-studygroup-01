import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AppShell } from "@/app/_components/app-shell";
import { AnswerView } from "@/app/applications/_components/answer-view";
import {
  CancelForm,
  InviteForm,
  MyPartForm,
  RemoveMemberButton,
  RespondForm,
  SignForm,
  StartForm,
  TeamAnswersForm,
} from "@/app/applications/_components/entry-forms";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { ENTRY_STATUS_LABEL } from "@/modules/program-application/domain/application-export";
import { loadMyApplication } from "@/modules/program-application/infrastructure/prisma-application-entries";
import { cardClass, CardHead, Pill } from "@/modules/project-program/ui/work-screen";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiDate, UiText } from "@/modules/translation/ui/i18n-provider";
import { UiSection } from "@/modules/translation/ui/localized-elements";
import { prisma } from "@/shared/infrastructure/database/prisma";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("참가 신청");
}

export default async function ApplyPage({ params }: { params: Promise<{ programId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  const { programId } = await params;
  if (actor.role === "ADMIN") redirect(`/topics/manage/${programId}/applications`);
  if (actor.role !== "STUDENT") notFound();
  const data = await loadMyApplication(prisma, actor, programId);
  if (!data) notFound();
  const { program, entry, invitations } = data;
  const kinds: Array<"INDIVIDUAL" | "TEAM"> = program.mode === "BOTH" ? ["INDIVIDUAL", "TEAM"] : [program.mode];

  const me = entry?.members.find(({ userId }) => userId === actor.id);
  const isLeader = entry?.leaderId === actor.id;
  const editable = Boolean(entry && program.open && entry.status !== "SUBMITTED");
  const teamFields = (entry?.definition ?? program.definition).fields.filter(({ scope }) => scope === "TEAM");
  const personFields = (entry?.definition ?? program.definition).fields.filter(({ scope }) => scope === "PERSON");
  // 팀원은 대표가 서명해 사본이 생긴 뒤에 서명한다. 대표는 언제든.
  const canSign = Boolean(entry && me && !me.signed && editable && (isLeader || entry.snapshot));
  const activeMembers = entry?.members.filter(({ invite }) => invite !== "DECLINED") ?? [];

  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath={`/applications/${programId}`} crumbs={[{ label: program.name, href: `/topics?programId=${encodeURIComponent(programId)}` }, { label: "참가 신청" }]}>
      <section aria-labelledby="apply-title" className="mx-auto grid w-full max-w-3xl gap-4">
        <header className="grid gap-1.5">
          <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{program.name}</UiText></p>
          <h1 id="apply-title" className="text-2xl font-bold tracking-[-0.02em]"><UiText>{"참가 신청서"}</UiText></h1>
          <span className="flex flex-wrap items-center gap-2">
            {entry ? <Pill tone={entry.status === "SUBMITTED" ? "success" : "accent"}>{ENTRY_STATUS_LABEL[entry.status]}</Pill> : null}
            {entry ? <Pill tone="plain">{entry.kind === "TEAM" ? "팀 신청" : "개인 신청"}</Pill> : null}
            {program.endsAt ? <Pill tone="plain"><UiDate value={program.endsAt} mode="dateTime" />{" "}<UiText>{"마감"}</UiText></Pill> : null}
            {!program.open ? <Pill tone="warning">{"신청 기간 아님"}</Pill> : null}
          </span>
        </header>

        {invitations.map((invitation) => (
          <UiSection key={invitation.entryId} aria-label="받은 초대" className={`${cardClass} px-5 py-4`}>
            <RespondForm programId={programId} entryId={invitation.entryId} leaderName={invitation.leaderName} />
          </UiSection>
        ))}

        {!entry ? (
          <section aria-labelledby="apply-start" className={`${cardClass} grid gap-3 px-5 py-5`}>
            <h2 id="apply-start" className="text-base font-semibold"><UiText>{"신청하기"}</UiText></h2>
            {program.open
              ? <StartForm programId={programId} kinds={kinds} />
              : <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{"지금은 신청을 받지 않습니다."}</UiText></p>}
          </section>
        ) : null}

        {entry && me ? (
          <>
            {teamFields.length ? (
              <section aria-labelledby="apply-team" className={cardClass}>
                <CardHead id="apply-team" title={<UiText>{entry.kind === "TEAM" ? "팀 공통" : "신청 내용"}</UiText>} />
                <div className="px-5 pb-5">
                  {isLeader && editable
                    ? <TeamAnswersForm entryId={entry.id} fields={teamFields} answers={entry.teamAnswers} note={entry.status !== "DRAFT" ? <p className="text-[0.8125rem] text-[var(--warning)]"><UiText>{"고치면 받은 서명을 모두 다시 받습니다."}</UiText></p> : undefined} />
                    : <AnswerView fields={teamFields} answers={entry.teamAnswers} />}
                </div>
              </section>
            ) : null}

            <section aria-labelledby="apply-me" className={cardClass}>
              <CardHead id="apply-me" title={<UiText>{"내 정보"}</UiText>} />
              <div className="px-5 pb-5">
                {editable
                  ? <MyPartForm entryId={entry.id} fields={personFields} answers={me.answers} personal={me.personal} note={me.signed ? <p className="text-[0.8125rem] text-[var(--warning)]"><UiText>{"고치면 내 서명을 다시 해야 합니다."}</UiText></p> : undefined} />
                  : <AnswerView fields={personFields} answers={me.answers} />}
              </div>
            </section>

            {entry.kind === "TEAM" ? (
              <section aria-labelledby="apply-members" className={cardClass}>
                <CardHead id="apply-members" title={<UiText>{"팀원"}</UiText>} count={<UiText>{`${activeMembers.length}명`}</UiText>} />
                <ul className="px-5 pb-3">
                  {activeMembers.map((member) => (
                    <li key={member.userId} className="flex flex-wrap items-center gap-2 py-2 text-sm [&+li]:border-t [&+li]:border-[var(--line)]">
                      <span className="min-w-0 flex-1 font-medium">{member.name}{member.role === "LEADER" ? <> <Pill tone="accent">{"대표"}</Pill></> : null}</span>
                      <Pill tone={member.signed ? "success" : member.invite === "PENDING" ? "warning" : "plain"}>{member.signed ? "서명함" : member.invite === "PENDING" ? "초대 대기" : "서명 전"}</Pill>
                      {isLeader && editable && member.role === "MEMBER" ? <RemoveMemberButton programId={programId} entryId={entry.id} userId={member.userId} name={member.name} /> : null}
                    </li>
                  ))}
                </ul>
                {isLeader && editable ? <div className="border-t border-[var(--line)] px-5 py-4"><InviteForm programId={programId} entryId={entry.id} /></div> : null}
              </section>
            ) : null}

            <section aria-labelledby="apply-sign" className={cardClass}>
              <CardHead id="apply-sign" title={<UiText>{"확인과 서명"}</UiText>} />
              <div className="grid gap-3 px-5 pb-5">
                {me.signed ? (
                  <p className="text-sm"><UiText>{"서명했습니다."}</UiText>{" "}<Link href={`/applications/entries/${entry.id}`} className="text-[var(--primary)] hover:underline"><UiText>{"신청서 보기"}</UiText></Link></p>
                ) : canSign ? (
                  <SignForm entryId={entry.id} fingerprint={entry.fingerprint} consents={entry.definition.consents} programName={entry.programName} isLeader={isLeader} />
                ) : (
                  <p className="text-[0.8125rem] text-[var(--muted)]"><UiText>{isLeader || !editable ? "지금은 서명할 수 없습니다." : "대표가 먼저 서명하면 서명할 수 있습니다."}</UiText></p>
                )}
              </div>
            </section>

            {isLeader && program.open && entry.status !== "CANCELED" ? <div className="flex justify-end"><CancelForm programId={programId} entryId={entry.id} /></div> : null}
          </>
        ) : null}
      </section>
    </AppShell>
  );
}
