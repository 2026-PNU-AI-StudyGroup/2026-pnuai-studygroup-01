import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import type {
  ManagedTopicReader,
  ManagedTopicPage,
  ManagedTopicSummary,
  AdminTopicPreviewLister,
  AdminTopicPreviewQuery,
  PublicTopicLister,
  PublicTopicPage,
  PublicTopicQuery,
  PublicTopicSummary,
  TopicLister,
} from "@/modules/topic/application/topic-ports";
import { topicSupervisorWhere } from "@/modules/project-assistant/infrastructure/project-supervisor-authorization";
import { getProgramStartYear } from "@/modules/project-program/domain/project-program-policy";
import { effectiveProjectStatus } from "@/modules/topic/domain/project-lifecycle";
import { orderShowcaseIds } from "@/modules/topic/domain/showcase-order";

const publicTopicInclude = {
  author: { select: { name: true, role: true } },
  manager: { select: { name: true } },
  division: { select: { id: true, name: true } },
  program: { select: { name: true, category: true, icon: true, isPublic: true, endsAt: true, advisorEnabled: true, studentProjectCreationEnabled: true, studentProjectInstantPublish: true, projectTeamMinSize: true, projectTeamMaxSize: true, startsAt: true, recruitmentStartsAt: true, recruitmentEndsAt: true, executionStartsAt: true, executionEndsAt: true, votingPolicy: { select: { startsAt: true, endsAt: true } } } },
  projectTeam: { select: { name: true, confirmedAt: true, showcaseIntro: true, _count: { select: { memberships: { where: { endedAt: null } } } }, memberships: { where: { endedAt: null }, orderBy: { joinedAt: "asc" as const }, select: { role: true, user: { select: { id: true, name: true } } } }, artifacts: { orderBy: [{ position: "asc" as const }, { createdAt: "asc" as const }], select: { id: true, type: true, title: true, fileId: true, externalUrl: true, position: true } } } },
  applicationQuestions: {
    orderBy: { position: "asc" as const },
    select: {
      id: true,
      label: true,
      maxLength: true,
      required: true,
      position: true,
    },
  },
} satisfies Prisma.TopicInclude;

const managedTopicSelect = {
  id: true,
  authorId: true,
  managerId: true,
  author: { select: { name: true, role: true } },
  title: true,
  description: true,
  programId: true,
  divisionId: true,
  division: { select: { id: true, name: true } },
  requiredSkills: true,
  preferredSkills: true,
  roleExpectations: true,
  availabilityRequirement: true,
  applicationMode: true,
  recruitmentEnabled: true,
  applicationQuestions: {
    orderBy: { position: "asc" },
    select: {
      id: true,
      label: true,
      maxLength: true,
      required: true,
      position: true,
    },
  },
  capacity: true,
  status: true,
  publishedAt: true,
  _count: {
    select: {
      applications: { where: { status: "PENDING" } },
    },
  },
  projectTeam: {
    select: {
      confirmedAt: true,
      _count: {
        select: {
          recruitmentPosts: { where: { status: "OPEN" } },
        },
      },
    },
  },
  program: { select: { name: true, category: true, icon: true, isPublic: true, endsAt: true, advisorEnabled: true, studentProjectCreationEnabled: true, studentProjectInstantPublish: true, projectTeamMinSize: true, projectTeamMaxSize: true, recruitmentStartsAt: true, recruitmentEndsAt: true, executionStartsAt: true, executionEndsAt: true, votingPolicy: { select: { startsAt: true, endsAt: true } } } },
} satisfies Prisma.TopicSelect;

type ManagedTopicRow = Prisma.TopicGetPayload<{
  select: typeof managedTopicSelect;
}>;
type PublicTopicRow = Prisma.TopicGetPayload<{
  include: typeof publicTopicInclude;
}>;

export class PrismaTopicQueryRepository
  implements TopicLister, ManagedTopicReader, PublicTopicLister, AdminTopicPreviewLister
{
  constructor(
    private readonly client: PrismaClient,
    private readonly audience: "STUDENT" | "FACULTY" | "ADMIN" = "STUDENT",
  ) {}

  listByManager(managerId: string): Promise<ManagedTopicSummary[]> {
    return this.list({ managerId });
  }

  listAll(): Promise<ManagedTopicSummary[]> {
    return this.list({});
  }

  listForActor(actor: CurrentActor): Promise<ManagedTopicSummary[]> {
    return this.list(topicSupervisorWhere(actor));
  }

  async listPageForActor(actor: CurrentActor, requestedPage: number, pageSize: number): Promise<ManagedTopicPage> {
    const where = topicSupervisorWhere(actor);
    const total = await this.client.topic.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(requestedPage, totalPages);
    const topics = await this.client.topic.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: managedTopicSelect,
    });
    return { items: topics.map(toTopicSummary), page, totalPages, total };
  }

  private list(where: Prisma.TopicWhereInput): Promise<ManagedTopicSummary[]> {
    return this.client.topic.findMany({
      where,
      orderBy: { createdAt: "desc" },
      select: managedTopicSelect,
    }).then((topics) => topics.map(toTopicSummary));
  }

  async findManaged(
    id: string,
    actor: CurrentActor,
  ): Promise<ManagedTopicSummary | null> {
    const topic = await this.client.topic.findFirst({
      where: {
        id,
        ...topicSupervisorWhere(actor),
      },
      select: managedTopicSelect,
    });
    return topic ? toTopicSummary(topic) : null;
  }

  listPublished(query: PublicTopicQuery): Promise<PublicTopicPage> {
    return this.listPublishedMatching(query, true);
  }

  listPublishedForAdmin(query: AdminTopicPreviewQuery): Promise<PublicTopicPage> {
    return this.listPublishedMatching(query, false);
  }

  private async listPublishedMatching(query: PublicTopicQuery | AdminTopicPreviewQuery, publicProgramsOnly: boolean): Promise<PublicTopicPage> {
    const escapedQuery = query.query.toLowerCase().replace(/[\\%_]/g, "\\$&");
    const skillTopicIds = query.query
      ? await this.client.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          SELECT "id" FROM "topic"
          WHERE lower(array_to_string("requiredSkills", ' ')) LIKE ${`%${escapedQuery}%`} ESCAPE '\'
             OR lower(array_to_string("preferredSkills", ' ')) LIKE ${`%${escapedQuery}%`} ESCAPE '\'
        `)
      : [];
    const search: Prisma.TopicWhereInput = query.query ? { OR: [
      { title: { contains: escapedQuery, mode: "insensitive" } },
      { description: { contains: escapedQuery, mode: "insensitive" } },
      { id: { in: skillTopicIds.map(({ id }) => id) } },
      {
        manager: { name: { contains: escapedQuery, mode: "insensitive" } },
        program: { advisorEnabled: true },
      },
      { program: { name: { contains: escapedQuery, mode: "insensitive" } } },
    ] } : {};
    const divisionWhere: Prisma.TopicWhereInput = query.divisionId === "UNASSIGNED" ? { divisionId: null } : query.divisionId ? { divisionId: query.divisionId } : {};
    const topicIdsWhere: Prisma.TopicWhereInput = "topicIds" in query && query.topicIds !== undefined
      ? { id: { in: query.topicIds } }
      : {};
    const visibilityWhere: Prisma.TopicWhereInput = publicProgramsOnly
      ? {
          status: "ACTIVE",
          programId: query.programId,
          program: programVisibilityWhere(this.audience),
        }
      : {
          programId: query.programId,
          OR: [
            { status: "ACTIVE" },
            { program: { endsAt: { lte: query.now } } },
          ],
        };
    const baseWhere: Prisma.TopicWhereInput = { AND: [
      visibilityWhere,
      // 임시 학생 계정이 만든 프로젝트는 프로젝트 찾기에서 뺀다. 만든 임시 학생 계정은 내 프로젝트에서 연다.
      publicProgramsOnly ? { author: { isTestAccount: false } } : {},
      topicIdsWhere,
      divisionWhere,
      search,
      publicProgramsOnly ? { OR: [
        { program: { endsAt: { gt: query.now } } },
        { projectTeam: { confirmedAt: { not: null } } },
      ] } : {},
    ] };
    const where = baseWhere;
    const total = await this.client.topic.count({ where });
    const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
    const page = Math.min(query.page, totalPages);
    // 투표 기간에는 사람마다 다른 순서로 보여야 한다. 정렬 키가 사람에 따라 달라지므로
    // DB 정렬로는 못 하고, 조건에 맞는 id 를 먼저 받아 순서를 정하고 그 쪽만 다시 읽는다.
    // 한 프로그램의 프로젝트 수는 수십 개라 id 목록을 받는 비용이 작다.
    const shuffledIds = query.shuffleSeed
      ? orderShowcaseIds(
        (await this.client.topic.findMany({ where, select: { id: true } })).map(({ id }) => id),
        query.shuffleSeed,
      )
      : null;
    const pageIds = shuffledIds?.slice((page - 1) * query.pageSize, page * query.pageSize);
    const rows = pageIds
      ? await this.client.topic.findMany({ where: { id: { in: pageIds } }, include: publicTopicInclude })
      : await this.client.topic.findMany({
        where,
        orderBy: listOrder(query.programId),
        skip: (page - 1) * query.pageSize,
        take: query.pageSize,
        include: publicTopicInclude,
      });
    // in 조회는 순서를 보장하지 않는다. 정한 순서로 다시 세운다.
    const topics = pageIds
      ? pageIds.flatMap((id) => rows.filter((row) => row.id === id))
      : rows;
    const ownApplications = query.viewerId && topics.length
      ? await this.client.topicApplication.findMany({
          where: {
            studentId: query.viewerId,
            topicId: { in: topics.map(({ id }) => id) },
          },
          select: { topicId: true, status: true },
        })
      : [];
    const ownStatusByTopic = new Map(
      ownApplications.map(({ topicId, status }) => [topicId, status]),
    );
    return {
      items: topics.map((topic) =>
        toPublicTopic(topic, ownStatusByTopic.get(topic.id) ?? null, this.audience)),
      page,
      totalPages,
      total,
    };
  }

  async findPublished(id: string, viewerId?: string): Promise<PublicTopicSummary | null> {
    const topic = await this.client.topic.findFirst({
      where: {
        id,
        status: "ACTIVE",
        program: programVisibilityWhere(this.audience),
        OR: [
          { program: { endsAt: { gt: new Date() } } },
          { projectTeam: { confirmedAt: { not: null } } },
        ],
        // 임시 학생 계정 프로젝트는 주소를 알아도 본인과 관리자만 연다.
        ...(this.audience === "ADMIN" ? {} : {
          AND: [{ OR: [{ author: { isTestAccount: false } }, ...(viewerId ? [{ authorId: viewerId }] : [])] }],
        }),
      },
      include: publicTopicInclude,
    });
    if (!topic) return null;
    const ownApplication = viewerId
      ? await this.client.topicApplication.findFirst({ where: { studentId: viewerId, topicId: id }, select: { status: true } })
      : null;
    return toPublicTopic(topic, ownApplication?.status ?? null, this.audience);
  }

  async findPublishedForAdmin(id: string): Promise<PublicTopicSummary | null> {
    const topic = await this.client.topic.findFirst({
      where: {
        id,
        OR: [
          { status: "ACTIVE" },
          { program: { endsAt: { lte: new Date() } } },
        ],
      },
      include: publicTopicInclude,
    });
    return topic ? toPublicTopic(topic, null, this.audience) : null;
  }
}

/**
 * 목록 정렬.
 *
 * 프로그램 하나를 보고 있으면 관리자가 매긴 분과 번호대로 묶는다. 표지 색도 분과로
 * 묶이므로 목록이 덩어리로 읽힌다. 분과 없는 주제는 NULL 이라 뒤로 밀리고, 분과를
 * 안 쓰는 프로그램은 전부 NULL 이라 예전처럼 최신순이다.
 *
 * 프로그램을 안 고른 전체 목록에서는 쓰지 않는다. 번호가 프로그램 안에서만 뜻이 있어
 * 여러 프로그램을 섞으면 1번끼리 뭉쳐 순서가 뒤죽박죽이 된다.
 */
function listOrder(programId?: string): Prisma.TopicOrderByWithRelationInput[] {
  const recent: Prisma.TopicOrderByWithRelationInput[] = [{ publishedAt: "desc" }, { id: "desc" }];
  return programId ? [{ division: { position: "asc" } }, ...recent] : recent;
}

function toTopicSummary(
  { author, program, division, _count, projectTeam, ...topic }: ManagedTopicRow,
): ManagedTopicSummary {
  return {
    ...topic,
    authorName: author.name,
    // 주제 작성자는 학생·교수·관리자만 화면에서 생성할 수 있어 ADVISOR가 올 수 없다.
    authorRole: author.role as "STUDENT" | "PROFESSOR" | "ADMIN",
    programName: program.name,
    programIcon: program.icon,
    programCategory: program.category,
    effectiveStatus: effectiveProjectStatus({ status: topic.status, programEndsAt: program.endsAt, confirmedAt: projectTeam?.confirmedAt ?? null }),
    divisionId: division?.id ?? null,
    divisionName: division?.name ?? null,
    programStatus: program.endsAt <= new Date() ? "CLOSED" : program.isPublic ? "OPEN" : "DRAFT",
    advisorEnabled: program.advisorEnabled,
    studentProjectCreationEnabled: program.studentProjectCreationEnabled,
    studentProjectInstantPublish: program.studentProjectInstantPublish,
    projectTeamMinSize: program.projectTeamMinSize,
    projectTeamMaxSize: program.projectTeamMaxSize,
    programRecruitmentStartsAt: program.recruitmentStartsAt,
    programRecruitmentEndsAt: program.recruitmentEndsAt,
    programExecutionStartsAt: program.executionStartsAt,
    programExecutionEndsAt: program.executionEndsAt,
    programVotingStartsAt: program.votingPolicy?.startsAt ?? null,
    programVotingEndsAt: program.votingPolicy?.endsAt ?? null,
    pendingApplicationCount: _count.applications,
    openRecruitmentPostCount: projectTeam?._count.recruitmentPosts ?? 0,
  };
}

function toPublicTopic(
  { author, manager, program, division, projectTeam, ...topic }: PublicTopicRow,
  ownApplicationStatus: PublicTopicSummary["ownApplicationStatus"] = null,
  audience: "STUDENT" | "FACULTY" | "ADMIN" = "STUDENT",
): PublicTopicSummary {
  return {
    ...topic,
    authorName: author.name,
    // 주제 작성자는 학생·교수·관리자만 화면에서 생성할 수 있어 ADVISOR가 올 수 없다.
    authorRole: author.role as "STUDENT" | "PROFESSOR" | "ADMIN",
    professorName: program.advisorEnabled ? manager?.name ?? null : null,
    startYear: getProgramStartYear(program.startsAt),
    programName: program.name,
    programIcon: program.icon,
    programCategory: program.category,
    effectiveStatus: effectiveProjectStatus({ status: topic.status, programEndsAt: program.endsAt, confirmedAt: projectTeam?.confirmedAt ?? null }),
    divisionId: division?.id ?? null,
    divisionName: division?.name ?? null,
    programStatus: program.endsAt <= new Date() ? "CLOSED" : isProgramVisibleTo(program, audience) ? "OPEN" : "DRAFT",
    advisorEnabled: program.advisorEnabled,
    studentProjectCreationEnabled: program.studentProjectCreationEnabled,
    studentProjectInstantPublish: program.studentProjectInstantPublish,
    projectTeamMinSize: program.projectTeamMinSize,
    projectTeamMaxSize: program.projectTeamMaxSize,
    programRecruitmentStartsAt: program.recruitmentStartsAt,
    programRecruitmentEndsAt: program.recruitmentEndsAt,
    programExecutionStartsAt: program.executionStartsAt,
    programExecutionEndsAt: program.executionEndsAt,
    programVotingStartsAt: program.votingPolicy?.startsAt ?? null,
    programVotingEndsAt: program.votingPolicy?.endsAt ?? null,
    showcaseIntro: projectTeam?.showcaseIntro ?? null,
    artifacts: (projectTeam?.artifacts ?? []).map(({ fileId, externalUrl, ...artifact }) => ({
      ...artifact,
      fileId: fileId ?? undefined,
      externalUrl: externalUrl ?? undefined,
    })),
    teamName: projectTeam?.name ?? null,
    memberCount: projectTeam?._count.memberships ?? 0,
    teamMembers: projectTeam?.memberships.map(({ role, user }) => ({ userId: user.id, name: user.name, role })) ?? [],
    ownApplicationStatus,
  };
}

function programVisibilityWhere(audience: "STUDENT" | "FACULTY" | "ADMIN"): Prisma.ProjectProgramWhereInput {
  if (audience === "ADMIN") return {};
  return { isPublic: true };
}

function isProgramVisibleTo(
  program: { isPublic: boolean },
  audience: "STUDENT" | "FACULTY" | "ADMIN",
) {
  return audience === "ADMIN" || program.isPublic;
}
