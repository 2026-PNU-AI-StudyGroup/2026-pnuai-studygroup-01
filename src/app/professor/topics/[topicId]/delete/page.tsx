import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { AppShell } from "@/app/_components/app-shell";
import { ProfessorSidebar } from "@/app/_components/professor-sidebar";
import { ProjectDeleteForm } from "@/app/_components/project-delete-form";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { cardClass, CardHead, ObjectHeader } from "@/modules/project-program/ui/work-screen";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { UiText } from "@/modules/translation/ui/i18n-provider";
import { prisma } from "@/shared/infrastructure/database/prisma";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("프로젝트 삭제");
}

// 팀이 아직 없는(모집 중, 승인 대기) 프로젝트의 삭제 자리. 팀이 있으면 작업 공간의 삭제 화면을 쓴다.
export default async function ManagedTopicDeletePage({ params }: { params: Promise<{ topicId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  const { topicId } = await params;
  if (actor.role !== "ADMIN") redirect(`/professor/topics/${topicId}`);
  const topic = await prisma.topic.findUnique({
    where: { id: topicId },
    select: {
      id: true,
      title: true,
      program: { select: { name: true } },
      projectTeam: { select: { id: true } },
      _count: { select: { applications: true, approvalRequests: true } },
    },
  });
  if (!topic) notFound();
  if (topic.projectTeam) redirect(`/projects/${topic.id}/delete`);

  const records = [
    { label: "지원서", value: topic._count.applications, unit: "건" },
    { label: "등록 승인 요청", value: topic._count.approvalRequests, unit: "건" },
  ];

  return (
    <AppShell role={actor.role} userId={actor.id} userName={actor.name} currentPath="/professor/topics" crumbs={[{ label: topic.title, href: `/professor/topics/${topic.id}` }, { label: "프로젝트 삭제" }]} panel={<ProfessorSidebar currentPath="/professor/topics" role={actor.role} />}>
      <section aria-labelledby="topic-delete-title" className="mx-auto grid w-full max-w-6xl gap-3.5">
        <ObjectHeader
          id="topic-delete-title"
          title={<UiText>{"프로젝트 삭제"}</UiText>}
          meta={<><UiText>{topic.program.name}</UiText>, <UiText>{topic.title}</UiText></>}
        />
        <div className="grid items-start gap-3.5 md:grid-cols-[20rem_minmax(0,1fr)]">
          <section aria-labelledby="topic-delete-records-title" className={cardClass}>
            <CardHead id="topic-delete-records-title" title={<UiText>{"함께 삭제되는 기록"}</UiText>} />
            <dl className="text-[0.8125rem]">
              {records.map((record) => (
                <div key={record.label} className="flex min-h-10 items-center justify-between gap-3 border-t border-[var(--line)] px-5">
                  <dt className="text-[var(--ink)]"><UiText>{record.label}</UiText></dt>
                  <dd className="tabular-nums text-[var(--ink)]">{record.value.toLocaleString("ko-KR")}<span className="ml-0.5 text-[var(--muted)]"><UiText>{record.unit}</UiText></span></dd>
                </div>
              ))}
            </dl>
          </section>
          <ProjectDeleteForm topicId={topic.id} title={topic.title} note="지원서와 등록 승인 요청이 함께 삭제되며 되돌릴 수 없습니다. 무엇을 왜 지웠는지는 관리 이력에 남습니다." />
        </div>
      </section>
    </AppShell>
  );
}
