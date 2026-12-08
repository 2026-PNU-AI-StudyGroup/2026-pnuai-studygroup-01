import type { ProgramIconKey } from "@/modules/project-program/domain/program-icon";
import type {
  TopicDetails,
} from "@/modules/topic/domain/topic-policy";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";

export type TopicDraft = TopicDetails &
  {
    programId: string;
    divisionId?: string | null;
    authorId: string;
  };

export interface TopicCreator {
  createPublished(topic: TopicDraft, registeredAt: Date): Promise<{ id: string } | null>;
}

export type TopicUpdateOutcome =
  | "UPDATED"
  | "NOT_FOUND"
  | "CLOSED"
  | "PROGRAM_UNAVAILABLE"
  | "APPLICATION_FORM_LOCKED"
  | "CAPACITY_TOO_SMALL";

export interface TopicEditor {
  update(
    id: string,
    actor: CurrentActor,
    topic: Omit<TopicDraft, "authorId" | "divisionId">,
  ): Promise<TopicUpdateOutcome>;
}

type TopicApplicationQuestionSummary = {
  id: string;
  label: string;
  maxLength: number;
  required: boolean;
};

export type TopicSummary = Omit<TopicDraft, "applicationQuestions"> & {
  id: string;
  recruitmentEnabled: boolean;
  applicationQuestions: TopicApplicationQuestionSummary[];
  authorName: string;
  authorRole: "STUDENT" | "PROFESSOR" | "ADMIN";
  status: "PENDING_APPROVAL" | "REJECTED" | "ACTIVE";
  effectiveStatus: "PENDING_APPROVAL" | "REJECTED" | "FORMING" | "IN_PROGRESS" | "COMPLETED" | "CANCELED";
  publishedAt: Date | null;
  programName: string;
  programIcon: ProgramIconKey;
  programCategory: string;
  divisionId?: string | null;
  divisionName?: string | null;
  programStatus: "DRAFT" | "OPEN" | "CLOSED";
  advisorEnabled: boolean;
  studentProjectCreationEnabled: boolean;
  studentProjectInstantPublish: boolean;
  projectTeamMinSize?: number;
  projectTeamMaxSize?: number;
  programRecruitmentStartsAt: Date | null;
  programRecruitmentEndsAt: Date | null;
  programExecutionStartsAt: Date;
  programExecutionEndsAt: Date;
  programVotingStartsAt: Date | null;
  programVotingEndsAt: Date | null;
};

export type ManagedTopicSummary = TopicSummary & {
  managerId: string | null;
  pendingApplicationCount: number;
  openRecruitmentPostCount: number;
};

export type ManagedTopicPage = {
  items: ManagedTopicSummary[];
  page: number;
  totalPages: number;
  total: number;
};

export interface TopicLister {
  listByManager(managerId: string): Promise<ManagedTopicSummary[]>;
  listAll(): Promise<ManagedTopicSummary[]>;
  listForActor(actor: CurrentActor): Promise<ManagedTopicSummary[]>;
  listPageForActor(actor: CurrentActor, page: number, pageSize: number): Promise<ManagedTopicPage>;
}

export interface ManagedTopicReader {
  findManaged(id: string, actor: CurrentActor): Promise<ManagedTopicSummary | null>;
}

export type TopicStateRecord = {
  id: string;
  programId?: string;
  authorId: string;
  managerId: string | null;
  assistantIds: string[];
  status: "PENDING_APPROVAL" | "REJECTED" | "ACTIVE";
  recruitmentEnabled: boolean;
};

export interface TopicStateRepository {
  findState(id: string): Promise<TopicStateRecord | null>;
  closeRecruitment(id: string, actor: CurrentActor, closedAt: Date): Promise<boolean>;
}

export type PublicTopicSummary = TopicSummary & {
  authorName: string;
  professorName: string | null;
  sourceUrl?: string | null;
  serviceUrl?: string | null;
  showcaseIntro?: string | null;
  thumbnailPath?: string | null;
  posterPath?: string | null;
  artifacts: Array<{
    id: string;
    type: "PRESENTATION_VIDEO" | "SOURCE_CODE" | "POSTER" | "OTHER" | "IMAGE";
    title: string;
    fileId?: string;
    externalUrl?: string;
    position: number;
  }>;
  startYear: number;
  /** 팀을 꾸린 뒤 붙은 이름. 아직 팀이 없는 주제는 null 이다. */
  teamName?: string | null;
  memberCount: number;
  teamMembers?: Array<{ userId: string; name: string; role: "LEADER" | "MEMBER" }>;
  ownApplicationStatus: "PENDING" | "ACCEPTED" | "REJECTED" | "WITHDRAWN" | null;
};

export type PublicTopicQuery = {
  viewerId?: string;
  programId?: string;
  /** 투표 기간에는 사람마다 다른 순서로 보여 노출 이득을 흩는다. */
  shuffleSeed?: string;
  divisionId?: string | "UNASSIGNED";
  query: string;
  page: number;
  pageSize: number;
  now: Date;
};

export type AdminTopicPreviewQuery = PublicTopicQuery & {
  topicIds?: string[];
};

export type PublicTopicPage = {
  items: PublicTopicSummary[];
  page: number;
  totalPages: number;
  total: number;
};

export interface PublicTopicLister {
  listPublished(query: PublicTopicQuery): Promise<PublicTopicPage>;
  findPublished(id: string, viewerId?: string): Promise<PublicTopicSummary | null>;
}

// 프로젝트 목록은 한 화면에 다 늘어놓는다. 나눠 담으면 뒷장에 실린 프로젝트가
// 그만큼 덜 읽히고, 투표 기간에는 그 차이가 곧 표 차이가 된다.
// 그래도 끝을 열어 두지는 않는다. 이보다 많아지면 다시 장이 나뉜다.
export const PROJECT_LIST_PAGE_SIZE = 300;

export interface AdminTopicPreviewLister {
  listPublishedForAdmin(query: AdminTopicPreviewQuery): Promise<PublicTopicPage>;
  findPublishedForAdmin(id: string): Promise<PublicTopicSummary | null>;
}
