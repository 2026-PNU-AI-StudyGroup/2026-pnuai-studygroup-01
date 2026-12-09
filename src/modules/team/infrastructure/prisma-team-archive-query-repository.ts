import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type {
  ArchivedProject,
  ArchivedProjectReader,
  ArchiveFilters,
  PublicArchivedProject,
} from "@/modules/team/application/archive-projects";
import { HIDDEN_GRADUATION_PROGRAM_CATEGORY } from "@/modules/project-program/domain/hidden-graduation-program";
import { getProgramStartYear } from "@/modules/project-program/domain/project-program-policy";
import { orderArchivedTeamIds } from "@/modules/team/domain/archive-order";
import { resolveShowcaseRepository } from "@/modules/team/domain/showcase-repository";
import {
  canShowPopularAward,
  pickPopularAwardTopicIds,
} from "@/modules/project-voting/domain/project-voting-policy";

const archivedProjectSelect = {
  id: true,
  name: true,
  number: true,
  showcaseIntro: true,
  award: true,
  archivedVoteCount: true,
  archivedMemberNames: true,
  project: { select: {
    id: true,
    title: true,
    description: true,
    advisorRole: true,
    sourceUrl: true,
    serviceUrl: true,
    thumbnailPath: true,
    posterPath: true,
    divisionId: true,
    division: { select: { name: true } },
    program: { select: { id: true, name: true, category: true, icon: true, advisorEnabled: true, startsAt: true, votingPolicy: { select: { endsAt: true, resultsVisibleAfterVoting: true } } } },
    manager: { select: { name: true } },
  } },
  memberships: {
    where: { endedAt: null },
    orderBy: { joinedAt: "asc" as const },
    select: { role: true, user: { select: { name: true } } },
  },
  artifacts: {
    orderBy: [{ position: "asc" as const }, { createdAt: "asc" as const }],
    select: {
      id: true,
      type: true,
      title: true,
      fileId: true,
      externalUrl: true,
      position: true,
      file: { select: { originalName: true } },
    },
  },
} satisfies Prisma.ProjectTeamSelect;

type ArchivedProjectRow = Prisma.ProjectTeamGetPayload<{
  select: typeof archivedProjectSelect;
}>;

// 공개 아카이브가 읽는 칸. 이름이 들어가는 칸(회원, 담당자, 작성자, 소개 글)은 고르지 않는다.
// 화면에서 실수로 꺼내 쓸 길을 조회 단계에서 막아 둔다.
const publicArchivedProjectSelect = {
  id: true,
  name: true,
  number: true,
  award: true,
  project: { select: {
    title: true,
    description: true,
    sourceUrl: true,
    program: { select: { id: true, name: true, category: true, startsAt: true, archiveAwardFirst: true } },
  } },
  artifacts: {
    where: { type: "SOURCE_CODE" as const },
    orderBy: [{ position: "asc" as const }, { createdAt: "asc" as const }],
    select: { id: true, type: true, externalUrl: true },
  },
} satisfies Prisma.ProjectTeamSelect;

type PublicArchivedProjectRow = Prisma.ProjectTeamGetPayload<{
  select: typeof publicArchivedProjectSelect;
}>;

export class PrismaTeamArchiveQueryRepository
  implements ArchivedProjectReader
{
  constructor(
    private readonly client: PrismaClient,
    private readonly audience: "STUDENT" | "FACULTY" | "ADMIN" = "STUDENT",
  ) {}

  async listProgramCategories(): Promise<string[]> {
    const programs = await this.client.projectProgram.findMany({
      where: {
        ...programVisibilityWhere(this.audience),
        endsAt: { lte: new Date() },
        topics: { some: { projectTeam: { confirmedAt: { not: null } } } },
      },
      distinct: ["category"],
      orderBy: { category: "asc" },
      select: { category: true },
    });
    return programs.map(({ category }) => category);
  }

  async listPrograms() {
    const programs = await this.client.projectProgram.findMany({
      where: {
        ...programVisibilityWhere(this.audience),
        endsAt: { lte: new Date() },
        topics: { some: { projectTeam: { confirmedAt: { not: null } } } },
      },
      orderBy: [
        { startsAt: "desc" },
        { name: "asc" },
      ],
      select: {
        id: true,
        name: true,
        category: true,
        icon: true,
        startsAt: true,
        endsAt: true,
        projectRegistrationStartsAt: true,
        projectRegistrationEndsAt: true,
        votingPolicy: { select: { startsAt: true, endsAt: true } },
        divisions: { orderBy: { position: "asc" }, select: { id: true, name: true } },
      },
    });
    return programs.map((program) => ({
      ...program,
      startYear: getProgramStartYear(program.startsAt),
    }));
  }

  async countClosed(filters: ArchiveFilters): Promise<number> {
    return this.client.projectTeam.count({
      where: closedProjectWhere(filters, this.audience),
    });
  }

  async listClosed(input: {
    offset: number;
    limit: number;
    filters: ArchiveFilters;
  }): Promise<ArchivedProject[]> {
    // 차례를 DB 로 못 정한다. 상 이름이 자유 문자열이라 등급을 CASE 없이 셀 수 없고,
    // 팀 번호도 칸이 아니라 이름 앞에 붙은 글자라 숫자로 세려면 잘라 내야 한다.
    // 조건에 맞는 id 를 먼저 받아 순서를 정하고 그 쪽만 다시 읽는다. 한 행사의 팀 수는
    // 수십 개라 id 목록을 받는 비용이 작다. 투표 기간 셔플이 쓰는 방법과 같다.
    const where = closedProjectWhere(input.filters, this.audience);
    const candidates = await this.client.projectTeam.findMany({
      where,
      select: { id: true, name: true, number: true, award: true, project: { select: { program: { select: { startsAt: true, archiveAwardFirst: true } } } } },
    });
    const pageIds = orderArchivedTeamIds(candidates.map((team) => ({
      id: team.id,
      teamName: team.name,
      teamNumber: team.number,
      award: team.award,
      programStartsAt: team.project.program.startsAt,
      awardFirst: team.project.program.archiveAwardFirst,
    }))).slice(input.offset, input.offset + input.limit);
    if (pageIds.length === 0) return [];
    const rows = await this.client.projectTeam.findMany({
      where: { id: { in: pageIds } },
      select: archivedProjectSelect,
    });
    // in 조회는 순서를 보장하지 않는다. 정한 차례로 다시 세운다.
    const byId = new Map(rows.map((team) => [team.id, team]));
    const teams = pageIds.flatMap((id) => { const team = byId.get(id); return team ? [team] : []; });
    const popular = await this.popularAwardTopicIds(teams);
    return teams.map((team) => toArchivedProject(team, this.audience, popular));
  }

  /**
   * 인기상을 받는 주제를 프로그램별로 골라 둔다.
   *
   * 수상 내역에 적힌 값이 아니라 표에서 뽑는다. 손으로 넣어 두면 표가 바뀔 때마다 따라
   * 고쳐야 하고, 그 일이 곧 3차 피드백에서 지적받은 "부수적인 업무"가 된다.
   *
   * 투표를 돌린 프로그램은 그 설정을 따른다. 투표가 끝나고 결과를 공개하기로 한 곳에서만
   * 붙인다. 옮겨 온 지난 대회는 설정이 없는 대신 이미 끝난 행사이고, 여기 오는 프로그램은
   * 모두 종료된 것들이라 그대로 쓴다.
   *
   * 표를 세는 곳이 두 군데다. 이 시스템에서 투표한 대회는 `ProjectVote` 에 한 장씩 남고,
   * 옮겨 온 대회는 팀에 합계(`archivedVoteCount`)만 적혀 있다. 둘 다 봐야 한다.
   */
  private async popularAwardTopicIds(teams: ArchivedProjectRow[]): Promise<Set<string>> {
    const programIds = [...new Set(teams.map((team) => team.project.program.id))];
    if (programIds.length === 0) return new Set();

    const now = new Date();
    const policies = await this.client.programVotingPolicy.findMany({
      where: { programId: { in: programIds } },
      select: {
        programId: true,
        startsAt: true,
        endsAt: true,
        voteLimit: true,
        selfVotingAllowed: true,
        resultsVisibleDuringVoting: true,
        resultsVisibleAfterVoting: true,
      },
    });
    const policyByProgram = new Map(policies.map((policy) => [policy.programId, policy]));
    const eligible = programIds.filter((programId) => {
      const policy = policyByProgram.get(programId);
      return policy ? canShowPopularAward(policy, now) : true;
    });
    if (eligible.length === 0) return new Set();

    // 화면에 보이는 팀만이 아니라 프로그램 전체를 세야 순위가 맞는다. 목록은 쪽으로 나뉜다.
    const [tallies, archived] = await Promise.all([
      this.client.projectVote.groupBy({
        by: ["programId", "topicId"],
        where: { programId: { in: eligible } },
        _count: { _all: true },
      }),
      this.client.projectTeam.findMany({
        where: {
          confirmedAt: { not: null },
          archivedVoteCount: { not: null },
          project: { programId: { in: eligible } },
        },
        select: { archivedVoteCount: true, project: { select: { id: true, programId: true } } },
      }),
    ]);

    const byProgram = new Map<string, Map<string, number>>();
    const put = (programId: string, topicId: string, votes: number) => {
      const entries = byProgram.get(programId) ?? new Map<string, number>();
      entries.set(topicId, votes);
      byProgram.set(programId, entries);
    };
    for (const team of archived) put(team.project.programId, team.project.id, team.archivedVoteCount!);
    // 실제로 들어온 표가 있으면 그쪽이 이긴다. 보관 합계는 옮겨 올 때 한 번 적힌 값이다.
    for (const row of tallies) put(row.programId, row.topicId, row._count._all);

    const picked = new Set<string>();
    for (const entries of byProgram.values()) {
      const rows = [...entries].map(([topicId, votes]) => ({ topicId, votes }));
      for (const topicId of pickPopularAwardTopicIds(rows)) picked.add(topicId);
    }
    return picked;
  }

  async findClosed(id: string): Promise<ArchivedProject | null> {
    const team = await this.client.projectTeam.findFirst({
      where: {
        projectId: id,
        confirmedAt: { not: null },
        project: { program: { ...programVisibilityWhere(this.audience), endsAt: { lte: new Date() } } },
      },
      select: archivedProjectSelect,
    });
    if (!team) return null;
    return toArchivedProject(team, this.audience, await this.popularAwardTopicIds([team]));
  }

  /**
   * 로그인 없이 보는 공개 아카이브 목록.
   *
   * 학생에게 보이는 범위(공개, 종료, 확정 팀)에서 숨김 졸업과제 분류를 뺀다.
   * 차례는 지난 프로젝트 목록과 같다. 최근 프로그램이 먼저, 그 안에서 상 받은 팀, 팀 번호 순.
   */
  async listPublic(): Promise<PublicArchivedProject[]> {
    // ponytail: 한 번에 다 읽는다. 수백 건 수준이다. 천 건을 넘기면 대분류별로 나눠 읽는다.
    const rows = await this.client.projectTeam.findMany({
      where: {
        confirmedAt: { not: null },
        project: {
          program: {
            isPublic: true,
            endsAt: { lte: new Date() },
            category: { not: HIDDEN_GRADUATION_PROGRAM_CATEGORY },
          },
          // 임시 학생 계정이 만든 프로젝트는 공개 아카이브와 첫 화면 숫자에서 뺀다.
          author: { isTestAccount: false },
        },
      },
      select: publicArchivedProjectSelect,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return orderArchivedTeamIds(rows.map((row) => ({
      id: row.id,
      teamName: row.name,
      teamNumber: row.number,
      award: row.award,
      programStartsAt: row.project.program.startsAt,
      awardFirst: row.project.program.archiveAwardFirst,
    }))).map((id) => toPublicArchivedProject(byId.get(id)!));
  }
}

function toArchivedProject(
  team: ArchivedProjectRow,
  audience: "STUDENT" | "FACULTY" | "ADMIN",
  popularAwardTopicIds: Set<string>,
): ArchivedProject {
  return {
    id: team.project.id,
    topicId: team.project.id,
    startYear: getProgramStartYear(team.project.program.startsAt),
    teamName: team.name,
    teamNumber: team.number,
    programId: team.project.program.id,
    programName: team.project.program.name,
    programIcon: team.project.program.icon,
    programCategory: team.project.program.category,
    divisionId: team.project.divisionId,
    divisionName: team.project.division?.name ?? null,
    topicTitle: team.project.title,
    topicDescription: team.project.description,
    professorName: team.project.manager!.name,
    advisorRole: team.project.advisorRole,
    advisorEnabled: team.project.program.advisorEnabled,
    // 화면은 첫 사람을 팀장으로 보여 준다. 승인 시 모든 구성원의 합류 시각이 같아
    // 들어온 순서만으로는 팀장이 앞에 온다는 보장이 없다. 팀장을 앞으로 끌어 둔다.
    // 계정 없이 옮겨 넣은 팀은 적어 둔 이름을 쓴다. 일부만 계정으로 이은 팀은 잇지 못한 이름을 뒤에 붙인다.
    memberNames: mergeMemberNames(
      [...team.memberships]
        .sort((left, right) => Number(right.role === "LEADER") - Number(left.role === "LEADER"))
        .map(({ user }) => user.name),
      team.archivedMemberNames,
    ),
    leaderListed: team.memberships.some(({ role }) => role === "LEADER"),
    sourceUrl: team.project.sourceUrl ?? undefined,
    serviceUrl: team.project.serviceUrl ?? undefined,
    thumbnailPath: team.project.thumbnailPath ?? undefined,
    posterPath: team.project.posterPath ?? undefined,
    showcaseIntro: team.showcaseIntro ?? undefined,
    award: team.award ?? undefined,
    // 손으로 이미 적어 둔 팀에는 겹쳐 붙이지 않는다. 같은 상이 두 번 뜬다.
    popularAward: popularAwardTopicIds.has(team.project.id) && !(team.award ?? "").includes("인기상"),
    archivedVoteCount: canSeeVoteCount(team.project.program.votingPolicy, audience)
      ? team.archivedVoteCount ?? undefined
      : undefined,
    artifacts: team.artifacts.map(({ file, ...artifact }) => ({
      id: artifact.id,
      type: artifact.type,
      title: artifact.title,
      fileId: artifact.fileId ?? undefined,
      fileName: file?.originalName,
      externalUrl: artifact.externalUrl ?? undefined,
      position: artifact.position,
    })),
  };
}

function toPublicArchivedProject(row: PublicArchivedProjectRow): PublicArchivedProject {
  return {
    id: row.id,
    programId: row.project.program.id,
    programName: row.project.program.name,
    programCategory: row.project.program.category,
    startYear: getProgramStartYear(row.project.program.startsAt),
    teamName: row.name,
    teamNumber: row.number,
    title: row.project.title,
    description: row.project.description,
    award: row.award,
    repositoryUrl: resolveShowcaseRepository({ artifacts: row.artifacts, sourceUrl: row.project.sourceUrl })?.url ?? null,
  };
}

// 득표수는 관리자에게 항상 보이고, 그 밖에는 프로그램의 "마감 후 득표 공개" 설정을 따른다.
// 이관한 지난 대회는 투표 설정이 없어 관리자만 본다.
function canSeeVoteCount(
  policy: { endsAt: Date; resultsVisibleAfterVoting: boolean } | null,
  audience: "STUDENT" | "FACULTY" | "ADMIN",
): boolean {
  if (audience === "ADMIN") return true;
  if (!policy) return false;
  return policy.resultsVisibleAfterVoting && policy.endsAt <= new Date();
}

function closedProjectWhere(
  filters: ArchiveFilters,
  audience: "STUDENT" | "FACULTY" | "ADMIN" = "STUDENT",
): Prisma.ProjectTeamWhereInput {
  const conditions: Prisma.ProjectTeamWhereInput[] = [];
  // 임시 학생 계정이 만든 프로젝트는 지난 프로젝트 목록에서 뺀다. 관리자는 정리하려면 봐야 하므로 그대로 둔다.
  if (audience !== "ADMIN") conditions.push({ project: { author: { isTestAccount: false } } });
  if (filters.programId) {
    conditions.push({ project: { programId: filters.programId } });
  }
  if (filters.programCategory) {
    conditions.push({
      project: { program: { category: filters.programCategory } },
    });
  }
  if (filters.divisionId === "UNASSIGNED") {
    conditions.push({ project: { divisionId: null } });
  } else if (filters.divisionId) {
    conditions.push({ project: { divisionId: filters.divisionId } });
  }
  if (filters.query) {
    const query = filters.query;
    conditions.push({ OR: [
      { name: { contains: query, mode: "insensitive" } },
      {
        project: {
          author: { name: { contains: query, mode: "insensitive" } },
          program: { advisorEnabled: true },
        },
      },
      { project: { title: { contains: query, mode: "insensitive" } } },
      { project: { description: { contains: query, mode: "insensitive" } } },
      { artifacts: { some: { title: { contains: query, mode: "insensitive" } } } },
    ] });
  }
  return {
    confirmedAt: { not: null },
    project: { program: { ...programVisibilityWhere(audience), endsAt: { lte: new Date() } } },
    AND: conditions,
  };
}

function programVisibilityWhere(audience: "STUDENT" | "FACULTY" | "ADMIN") {
  if (audience === "ADMIN") return {};
  return { isPublic: true };
}

/** 계정 팀원 이름 뒤에 적어 둔 이름 중 아직 없는 것을 붙인다. */
export function mergeMemberNames(accountNames: string[], archivedNames: string[]) {
  return [...accountNames, ...archivedNames.filter((name) => !accountNames.includes(name))];
}
