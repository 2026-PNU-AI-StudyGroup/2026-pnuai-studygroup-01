import type { Metadata } from "next";

import { TeamPeoplePanel } from "@/app/projects/[projectId]/_components/team-people-panel";
import { WorkspacePageHeader } from "@/app/projects/[projectId]/_components/workspace-page-header";
import { loadActiveTeamWorkspace } from "@/app/projects/[projectId]/_lib/team-workspace-data";
import { getLocalizedMetadata } from "@/modules/translation/infrastructure/localized-metadata";
import { PrismaProjectTeamInvitationRepository } from "@/modules/project-team/infrastructure/prisma-project-team-invitation-repository";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { Pill } from "@/modules/project-program/ui/work-screen";

export async function generateMetadata(): Promise<Metadata> {
  return getLocalizedMetadata("팀 관리");
}

export default async function TeamManagementPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const { actor, workspace } = await loadActiveTeamWorkspace(projectId);
  // 보낸 초대는 초대를 다룰 수 있는 사람에게만 보여 준다. 남의 주소가 팀원 전체에게
  // 보일 이유가 없다.
  const canManageMembers = workspace.access.canSupervise || workspace.access.isTeamLeader;
  // 관리자·담당 교수·조교는 끝난 프로젝트도 고친다. 시험 삼아 지은 이름이 카드에 남는 일을 운영에서 바로잡기 위해서다.
  const canRenameTeam = workspace.access.canSupervise || (workspace.access.isTeamLeader && workspace.status === "IN_PROGRESS");
  const invitations = canManageMembers
    ? await new PrismaProjectTeamInvitationRepository(prisma, actor).listPending(workspace.id)
    : [];

  return (
    <section aria-labelledby="team-management-title" className="mx-auto grid max-w-6xl gap-5">
      <WorkspacePageHeader
        title="팀 관리"
        titleId="team-management-title"
        finding={(
          <span className="inline-flex flex-wrap items-center gap-2">
            <Pill tone="strong">{`팀원 ${workspace.members.length}명`}</Pill>
            {invitations.length ? <Pill tone="accent">{`초대 대기 ${invitations.length}건`}</Pill> : null}
            {workspace.status !== "IN_PROGRESS" ? <Pill tone="warning">{"팀원 변경 불가"}</Pill> : null}
          </span>
        )}
      />
      <TeamPeoplePanel
        advisorEnabled={workspace.advisorEnabled}
        personalProject={workspace.personalProject}
        professor={workspace.professor}
        assistants={workspace.assistants}
        members={workspace.members}
        projectId={workspace.topicId}
        projectTeamId={workspace.id}
        actorId={actor.id}
        membershipChangesEnabled={workspace.status === "IN_PROGRESS"}
        canManageMembers={canManageMembers}
        invitations={invitations}
        teamName={workspace.name}
        canRenameTeam={canRenameTeam}
      />
    </section>
  );
}
