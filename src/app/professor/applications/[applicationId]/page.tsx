import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { ReceivedApplicationDetail } from "@/app/professor/applications/_components/received-application-detail";
import { ProfessorSidebar } from "@/app/_components/professor-sidebar";
import { professorView } from "@/modules/identity/domain/current-actor";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import {
  GetReceivedTopicApplicationService,
  ReceivedTopicApplicationNotFoundError,
} from "@/modules/topic-application/application/get-received-topic-application";
import { ListReceivedTopicApplicationsService } from "@/modules/topic-application/application/list-received-topic-applications";
import { PrismaTopicApplicationQueryRepository } from "@/modules/topic-application/infrastructure/prisma-topic-application-query-repository";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { AppShell } from "@/app/_components/app-shell";
import { ExplorerLayout } from "@/shared/ui/explorer-layout";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("지원서 상세");
}

export default async function ProfessorApplicationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ applicationId: string }>;
  searchParams: Promise<{ q?: string | string[]; status?: string | string[] }>;
}) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  const { applicationId } = await params;
  let application;
  try {
    application = await new GetReceivedTopicApplicationService(
      new PrismaTopicApplicationQueryRepository(prisma),
    ).execute(actor, applicationId);
  } catch (error) {
    if (error instanceof ReceivedTopicApplicationNotFoundError) notFound();
    throw error;
  }
  // 목록에서 걸어 둔 조건을 그대로 돌려준다. 상태 값은 아는 것만 받는다.
  const search = await searchParams;
  const query = (Array.isArray(search.q) ? search.q[0] : search.q)?.trim().slice(0, 100) ?? "";
  const rawStatus = Array.isArray(search.status) ? search.status[0] : search.status;
  const listParams = new URLSearchParams();
  if (query) listParams.set("q", query);
  if (rawStatus && ["PENDING", "ACCEPTED", "REJECTED", "WITHDRAWN"].includes(rawStatus)) listParams.set("status", rawStatus);
  const listSearch = listParams.size ? `?${listParams}` : "";
  // 여러 건을 이어서 보도록, 검토를 기다리는 다른 지원 하나를 다음으로 건넨다.
  const pendingPage = await new ListReceivedTopicApplicationsService(new PrismaTopicApplicationQueryRepository(prisma)).execute(professorView(actor), 1, 2, "PENDING", query);
  const nextPending = pendingPage.items.find(({ id }) => id !== application.id);

  return (
    <AppShell
      role={actor.role}
      userId={actor.id}
      userName={actor.name}
      currentPath="/professor/applications"
      crumbs={[{ label: "지원 검토", href: `/professor/applications${listSearch}` }, { label: application.studentName }]}
      panel={<ProfessorSidebar currentPath="/professor/applications" role={actor.role} />}
    >
      <ExplorerLayout>
        <ReceivedApplicationDetail application={application} listHref={`/professor/applications${listSearch}`} nextHref={nextPending ? `/professor/applications/${nextPending.id}${listSearch}` : undefined} />
      </ExplorerLayout>
    </AppShell>
  );
}
