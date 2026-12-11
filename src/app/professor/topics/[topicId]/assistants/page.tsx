import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { ProjectAssistantManagementPanel } from "@/app/_components/project-assistant-management";
import { AppShell } from "@/app/_components/app-shell";
import { ProfessorSidebar } from "@/app/_components/professor-sidebar";
import { ProfessorWorkspace } from "@/app/_components/professor-workspace";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { ProjectAssistantOperationError, ProjectAssistantQueryService } from "@/modules/project-assistant/application/manage-project-assistants";
import { PrismaProjectAssistantRepository } from "@/modules/project-assistant/infrastructure/prisma-project-assistant-repository";
import {
  GetManagedTopicService,
  ManagedTopicNotFoundError,
} from "@/modules/topic/application/get-managed-topic";
import { Pill } from "@/modules/project-program/ui/work-screen";
import { PrismaTopicQueryRepository } from "@/modules/topic/infrastructure/prisma-topic-query-repository";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { prisma } from "@/shared/infrastructure/database/prisma";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("조교 관리");
}

export default async function ProjectAssistantManagementPage({
  params,
}: {
  params: Promise<{ topicId: string }>;
}) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");

  const { topicId } = await params;
  let topic;
  let management;
  try {
    [topic, management] = await Promise.all([
      new GetManagedTopicService(
        new PrismaTopicQueryRepository(prisma),
      ).execute(actor, topicId),
      new ProjectAssistantQueryService(
        new PrismaProjectAssistantRepository(prisma),
      ).getManagement(actor, topicId),
    ]);
  } catch (error) {
    if (error instanceof ManagedTopicNotFoundError || error instanceof ProjectAssistantOperationError) notFound();
    throw error;
  }
  const assistantCount = management.assistants.length;
  const pendingCount = management.pendingInvitations.length;

  return (
    <AppShell
      role={actor.role}
      userId={actor.id}
      userName={actor.name}
      currentPath="/professor/topics"
      crumbs={[{ label: topic.title, href: `/professor/topics/${topic.id}` }, { label: "조교 관리" }]}
      panel={<ProfessorSidebar currentPath="/professor/topics" role={actor.role} />}
    >
      <ProfessorWorkspace
        eyebrow={topic.title}
        title="조교 관리"
        description={assistantCount || pendingCount
          ? (
            <span className="inline-flex flex-wrap items-center gap-2">
              <Pill tone="plain">{`조교 ${assistantCount}명`}</Pill>
              {pendingCount ? <Pill tone="warning">{`응답 대기 ${pendingCount}`}</Pill> : null}
            </span>
          )
          : <UiText>{"이메일로 초대하면 수락 후 함께 관리합니다."}</UiText>}
        actions={<Link href={`/professor/topics/${topic.id}`} className="button-secondary button-compact"><UiText>{"프로젝트 상세"}</UiText></Link>}
      >
        <ProjectAssistantManagementPanel management={management} />
      </ProfessorWorkspace>
    </AppShell>
  );
}
