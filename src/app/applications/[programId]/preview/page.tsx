import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AppShell } from "@/app/_components/app-shell";
import { ApplicationStepper } from "@/app/applications/_components/application-stepper";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { withProgramName } from "@/modules/program-application/domain/application-definition";
import { EMPTY_PERSONAL } from "@/modules/program-application/domain/application-entry";
import { loadApplicationSetup } from "@/modules/program-application/infrastructure/prisma-application-admin";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { prisma } from "@/shared/infrastructure/database/prisma";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("신청서 미리보기");
}

/** 관리자 미리보기. 응답자가 보는 화면 그대로, 섹션을 넘기며 입력해 볼 수 있지만 저장하지 않는다. 저장된 질문 기준. */
export default async function ApplicationPreviewPage({ params }: { params: Promise<{ programId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  if (actor.role !== "ADMIN") notFound();
  const { programId } = await params;
  const [program, setup] = await Promise.all([
    prisma.projectProgram.findUnique({ where: { id: programId }, select: { name: true } }),
    loadApplicationSetup(prisma, programId),
  ]);
  if (!program || !setup) notFound();
  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath={`/topics/manage/${programId}/applications`} crumbs={[{ label: program.name, href: `/topics/manage/${programId}/applications` }, { label: "미리보기" }]}>
      <div className="mx-auto grid w-full max-w-3xl gap-3">
        <p className="rounded-[var(--radius-control)] bg-[var(--warning-subtle)] px-4 py-2.5 text-[0.8125rem] font-medium text-[var(--warning-ink)]">
          <UiText>{"미리보기 · 저장된 질문 기준이며 입력한 내용은 저장되지 않습니다."}</UiText>
        </p>
        <ApplicationStepper
          entryId={null}
          programName={program.name}
          definition={withProgramName(setup.definition, program.name)}
          teamAnswers={{}}
          myAnswers={{}}
          personal={{ ...EMPTY_PERSONAL, name: "홍길동", department: "정보컴퓨터공학부", studentNumber: "202612345", grade: "3", email: "student@pusan.ac.kr" }}
          isLeader
          editable
          preview
          sign={{ canSign: false, fingerprint: "", notice: null }}
        />
      </div>
    </AppShell>
  );
}
