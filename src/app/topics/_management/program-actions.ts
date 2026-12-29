"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { ProgramDivisionSyncConfirmationRequiredError, ProgramVoteResetConfirmationRequiredError, ProjectProgramOperationError, ProjectProgramService, type ProgramDivisionSyncImpact, type ProgramVoteResetImpact } from "@/modules/project-program/application/manage-project-programs";
import { assertProgramAdmin, InvalidProjectProgramError } from "@/modules/project-program/domain/project-program-policy";
import { PROGRAM_ICON_KEYS } from "@/modules/project-program/domain/program-icon";
import { PrismaProjectProgramRepository } from "@/modules/project-program/infrastructure/prisma-project-program-repository";
import { programManagementHref } from "@/modules/project-program/ui/program-management-route";
import { ProgramTeamResultService } from "@/modules/team/application/manage-program-team-results";
import { PrismaProgramTeamResultRepository } from "@/modules/team/infrastructure/prisma-program-team-result-repository";
import { getCurrentOperationalActor } from "@/modules/identity/infrastructure/operational-actor";
import { koreanLocalDateTime } from "@/modules/topic/ui/create-topic-input";
import { prisma } from "@/shared/infrastructure/database/prisma";

export type ProgramActionState = { status: "idle" | "error" | "success" | "confirm"; message: string; voteResetImpact?: ProgramVoteResetImpact; divisionSyncImpact?: ProgramDivisionSyncImpact; savedVisibility?: "PRIVATE" | "PUBLIC"; savedAdvisorEnabled?: boolean };
async function actor() { const value = await getCurrentOperationalActor(); if (!value) redirect("/sign-in"); return value; }
const service = () => new ProjectProgramService(new PrismaProjectProgramRepository(prisma));

const programIconSchema = z.enum(PROGRAM_ICON_KEYS);
const programVisibilitySchema = z.enum(["PRIVATE", "PUBLIC"]);
const voteLimitScopeSchema = z.enum(["PROGRAM", "DIVISION"]);
const programCreateRubricSchema = z.object({
  divisionName: z.string().nullable(),
  title: z.string().trim().min(1).max(100),
  gradingDueAt: koreanLocalDateTime,
  audience: z.enum(["STAFF_ONLY", "TEAM_MEMBERS"]),
  criteria: z.array(z.object({ label: z.string().trim().min(1).max(60), maxPoints: z.coerce.number().int().min(1).max(100) })).min(1).max(50),
});
const programCreateDefinitionsSchema = z.object({
  rubricDefinitions: z.array(programCreateRubricSchema).max(30),
  reportDefinitions: z.array(z.object({ title: z.string().trim().min(1).max(100), dueAt: koreanLocalDateTime, required: z.boolean().default(true) })).max(30),
});

const programSettingsSchema = z.object({
  name: z.string(),
  category: z.string().trim().min(1),
  startsAt: koreanLocalDateTime,
  endsAt: koreanLocalDateTime,
  advisorEnabled: z.enum(["true", "false"]).transform((value) => value === "true"),
  projectRegistrationStartsAt: koreanLocalDateTime,
  projectRegistrationEndsAt: koreanLocalDateTime,
  recruitmentStartsAt: koreanLocalDateTime.optional(),
  recruitmentEndsAt: koreanLocalDateTime.optional(),
  executionStartsAt: koreanLocalDateTime,
  executionEndsAt: koreanLocalDateTime,
  votingEnabled: z.boolean(),
  votingStartsAt: koreanLocalDateTime.optional(),
  votingEndsAt: koreanLocalDateTime.optional(),
  voteLimit: z.coerce.number().int().min(1).optional(),
  staffVoteLimit: z.coerce.number().int().min(1).default(5),
  voteLimitScope: voteLimitScopeSchema.optional(),
  selfVotingAllowed: z.boolean(),
  resultsVisibleDuringVoting: z.boolean(),
  resultsVisibleAfterVoting: z.boolean(),
  confirmedVoteCount: z.coerce.number().int().min(1).optional(),
  confirmedVoteFromLimit: z.coerce.number().int().min(1).optional(),
  confirmedVoteFromScope: voteLimitScopeSchema.optional(),
  confirmedVoteLimit: z.coerce.number().int().min(1).optional(),
  confirmedVoteLimitScope: voteLimitScopeSchema.optional(),
}).superRefine((value, context) => {
  if (value.votingEnabled && (!value.votingStartsAt || !value.votingEndsAt || !value.voteLimit || !value.voteLimitScope)) {
    context.addIssue({ code: "custom", message: "투표 설정을 모두 입력해 주세요." });
  }
});

const programIdSchema = z.string().uuid();
const programCategoryRenameSchema = z.object({
  from: z.string().trim().min(1).max(100),
  to: z.string().trim().min(1).max(100),
});
const programBasicInfoSchema = z.object({
  name: z.string().trim().min(1).max(200),
  icon: programIconSchema,
  category: z.string().trim().min(1).max(100),
  visibility: programVisibilitySchema,
  divisionNames: z.string(),
  confirmedDivisionIds: z.string().optional(),
  confirmedDivisionProjectCount: z.coerce.number().int().min(0).optional(),
  confirmedDivisionVoteCount: z.coerce.number().int().min(0).optional(),
  confirmedDivisionRubricCount: z.coerce.number().int().min(0).optional(),
  confirmedDivisionSwitchesVotingScope: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
});
const programOperationSchema = z.object({
  advisorEnabled: z.enum(["true", "false"]).transform((value) => value === "true"),
  enabled: z.enum(["true", "false"]).transform((value) => value === "true"),
  projectTeamMinSize: z.coerce.number().int().min(1).max(100),
  projectTeamMaxSize: z.coerce.number().int().min(1).max(100),
  operationIntent: z.enum(["FULL", "ADVISOR_ONLY"]).default("FULL"),
});
const programScheduleSchema = z.object({
  startsAt: koreanLocalDateTime,
  endsAt: koreanLocalDateTime,
  projectRegistrationStartsAt: koreanLocalDateTime,
  projectRegistrationEndsAt: koreanLocalDateTime,
  recruitmentStartsAt: koreanLocalDateTime.optional(),
  recruitmentEndsAt: koreanLocalDateTime.optional(),
  executionStartsAt: koreanLocalDateTime,
  executionEndsAt: koreanLocalDateTime,
  targetMode: z.enum(["CURRENT", "DIRECT"]).default("CURRENT"),
});
const programVotingSchema = z.object({
  votingEnabled: z.boolean(),
  votingStartsAt: koreanLocalDateTime.optional(),
  votingEndsAt: koreanLocalDateTime.optional(),
  voteLimit: z.coerce.number().int().min(1).optional(),
  staffVoteLimit: z.coerce.number().int().min(1).default(5),
  voteLimitScope: voteLimitScopeSchema.optional(),
  selfVotingAllowed: z.boolean(),
  resultsVisibleDuringVoting: z.boolean(),
  resultsVisibleAfterVoting: z.boolean(),
  confirmedVoteCount: z.coerce.number().int().min(1).optional(),
  confirmedVoteFromLimit: z.coerce.number().int().min(1).optional(),
  confirmedVoteFromScope: voteLimitScopeSchema.optional(),
  confirmedVoteLimit: z.coerce.number().int().min(1).optional(),
  confirmedVoteLimitScope: voteLimitScopeSchema.optional(),
}).superRefine((value, context) => {
  if (value.votingEnabled && (!value.votingStartsAt || !value.votingEndsAt || !value.voteLimit || !value.voteLimitScope)) {
    context.addIssue({ code: "custom", message: "투표 설정을 모두 입력해 주세요." });
  }
});

function parseProgramSettings(formData: FormData) {
  const entries = Object.fromEntries(formData);
  return programSettingsSchema.safeParse({
    ...entries,
    votingEnabled: formData.get("votingEnabled") === "true",
    selfVotingAllowed: formData.get("selfVotingAllowed") === "true",
    resultsVisibleDuringVoting: parseExplicitBoolean(formData.get("resultsVisibleDuringVoting"), false),
    resultsVisibleAfterVoting: parseExplicitBoolean(formData.get("resultsVisibleAfterVoting"), true),
  });
}

function parseExplicitBoolean(value: FormDataEntryValue | null, fallback: boolean) {
  if (value === null) return fallback;
  if (value === "true") return true;
  if (value === "false") return false;
  return value;
}

function refreshManagement(programId: string, tab: Parameters<typeof programManagementHref>[1] = "settings") {
  revalidatePath("/topics");
  revalidatePath(programManagementHref(programId, tab));
  revalidatePath(programManagementHref(programId));
}

function managementFormData(formData: FormData) {
  return {
    ...Object.fromEntries(formData),
    votingEnabled: formData.get("votingEnabled") === "true",
    selfVotingAllowed: formData.get("selfVotingAllowed") === "true",
    resultsVisibleDuringVoting: parseExplicitBoolean(formData.get("resultsVisibleDuringVoting"), false),
    resultsVisibleAfterVoting: parseExplicitBoolean(formData.get("resultsVisibleAfterVoting"), true),
  };
}

export async function updateProgramBasicInfoAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const programId = programIdSchema.safeParse(formData.get("programId"));
  const input = programBasicInfoSchema.safeParse(Object.fromEntries(formData));
  if (!programId.success || !input.success) return { status: "error", message: "프로그램 기본 정보를 다시 확인해 주세요." };
  try {
    await service().updateBasicInfo(await actor(), programId.data, {
      name: input.data.name,
      category: input.data.category,
      isPublic: input.data.visibility === "PUBLIC",
      divisionNames: input.data.divisionNames.split(",").map((name) => name.trim()).filter(Boolean),
      confirmDivisionSync: input.data.confirmedDivisionIds !== undefined &&
        input.data.confirmedDivisionProjectCount !== undefined &&
        input.data.confirmedDivisionVoteCount !== undefined &&
        input.data.confirmedDivisionRubricCount !== undefined &&
        input.data.confirmedDivisionSwitchesVotingScope !== undefined
        ? {
            divisionIds: input.data.confirmedDivisionIds.split(",").filter(Boolean),
            divisionNames: [],
            projectCount: input.data.confirmedDivisionProjectCount,
            voteCount: input.data.confirmedDivisionVoteCount,
            rubricCount: input.data.confirmedDivisionRubricCount,
            switchesVotingScope: input.data.confirmedDivisionSwitchesVotingScope,
          }
        : undefined,
    });
    // 아이콘은 이미 있는 changeIcon 을 그대로 쓴다. 기본 정보 저장 한 번으로 같이 넘어간다.
    await service().changeIcon(await actor(), programId.data, input.data.icon);
  } catch (error) {
    if (error instanceof ProgramDivisionSyncConfirmationRequiredError) {
      return { status: "confirm", message: error.message, divisionSyncImpact: error.impact };
    }
    if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message };
    throw error;
  }
  refreshManagement(programId.data);
  return { status: "success", message: "기본 정보를 저장했습니다.", savedVisibility: input.data.visibility };
}

// 프로그램 담당 관리자를 지정한다. 프로그램 운영 알림은 여기 지정된 사람에게만 간다.
// 아무도 지정하지 않으면 예전처럼 관리자 전체에게 간다.
// 분류는 별도 테이블이 아니라 프로그램에 붙은 문자열이다. 이름을 바꾸려면 그 분류를 쓰는
// 프로그램을 모두 함께 고쳐야 한다. 이미 있는 이름을 넣으면 두 분류가 하나로 합쳐진다.
export async function renameProgramCategoryAction(formData: FormData): Promise<ProgramActionState> {
  const currentActor = await actor();
  if (currentActor.role !== "ADMIN") return { status: "error", message: "관리자만 프로그램 분류를 바꿀 수 있습니다." };
  const parsed = programCategoryRenameSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "분류 이름을 확인해 주세요." };
  const { from, to } = parsed.data;
  if (from === to) return { status: "error", message: "새 이름이 기존 이름과 같습니다." };

  const merging = await prisma.projectProgram.count({ where: { category: to } });
  // 화면에 세우는 차례는 분류 이름을 열쇠로 쓴다. 이름을 바꾸는 자리가 여기뿐이라
  // 같은 트랜잭션에서 함께 옮긴다. 따로 두면 이름을 바꾼 순간 차례가 사라진다.
  const [{ count }] = await prisma.$transaction([
    prisma.projectProgram.updateMany({ where: { category: from }, data: { category: to } }),
    ...(merging > 0
      // 합칠 때는 받는 쪽 차례를 그대로 두고 넘어오는 쪽 행만 버린다.
      ? [prisma.programCategoryOrder.deleteMany({ where: { name: from } })]
      // 이름만 바꿀 때도 받는 쪽 이름의 행이 남아 있을 수 있다. 이름이 기본키라 먼저 비운다.
      : [
        prisma.programCategoryOrder.deleteMany({ where: { name: to } }),
        prisma.programCategoryOrder.updateMany({ where: { name: from }, data: { name: to } }),
      ]),
  ]);
  if (count === 0) return { status: "error", message: "이미 사라진 분류입니다. 화면을 새로 고쳐 주세요." };

  revalidatePath("/topics");
  return {
    status: "success",
    message: merging > 0
      ? `프로그램 ${count}개를 ${to} 분류로 합쳤습니다.`
      : `프로그램 ${count}개의 분류를 ${to} 로 바꿨습니다.`,
  };
}

export async function updateProgramManagersAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const currentActor = await actor();
  if (currentActor.role !== "ADMIN") return { status: "error", message: "관리자만 담당 관리자를 지정할 수 있습니다." };
  const programId = programIdSchema.safeParse(formData.get("programId"));
  if (!programId.success) return { status: "error", message: "프로그램을 다시 확인해 주세요." };
  const requestedIds = [...new Set(formData.getAll("managerIds").filter((value): value is string => typeof value === "string" && value.length > 0))];
  // 탈퇴·정지된 계정이나 관리자가 아닌 사람이 담당자로 남지 않게 실제 계정을 다시 확인한다.
  const admins = requestedIds.length
    ? await prisma.user.findMany({ where: { id: { in: requestedIds }, role: "ADMIN", accountStatus: "ACTIVE" }, select: { id: true } })
    : [];
  // 대표를 고르지 않았거나 담당에서 뺀 사람을 골랐으면 첫 담당자가 대표다. 한 명뿐이면 그 사람이다.
  const requestedPrimary = formData.get("primaryManagerId");
  const primaryId = admins.some(({ id }) => id === requestedPrimary) ? requestedPrimary : admins[0]?.id;
  await prisma.$transaction([
    prisma.programManager.deleteMany({ where: { programId: programId.data } }),
    prisma.programManager.createMany({ data: admins.map(({ id }) => ({ programId: programId.data, userId: id, isPrimary: id === primaryId })) }),
  ]);
  refreshManagement(programId.data, "settings");
  return {
    status: "success",
    message: admins.length ? "담당 관리자를 저장했습니다." : "담당 관리자를 비웠습니다. 알림은 관리자 전체에게 갑니다.",
  };
}

/** 학교 계정 심사위원(교수, 관리자)을 통째로 바꾼다. 외부 심사위원은 초대 링크로 따로 부른다. */
export async function updateProgramJudgesAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const currentActor = await actor();
  if (currentActor.role !== "ADMIN") return { status: "error", message: "관리자만 심사위원을 지정할 수 있습니다." };
  const programId = programIdSchema.safeParse(formData.get("programId"));
  if (!programId.success) return { status: "error", message: "프로그램을 다시 확인해 주세요." };
  const requestedIds = [...new Set(formData.getAll("judgeIds").filter((value): value is string => typeof value === "string" && value.length > 0))];
  // 정지된 계정이나 학생이 심사위원으로 남지 않게 실제 계정을 다시 확인한다.
  const judges = requestedIds.length
    ? await prisma.user.findMany({ where: { id: { in: requestedIds }, role: { in: ["PROFESSOR", "ADMIN"] }, accountStatus: "ACTIVE" }, select: { id: true } })
    : [];
  // 점수는 심사위원 표(advisor_evaluation)에 사람별로 남아 있어, 지정을 풀었다 다시 지정해도 그대로 돌아온다.
  await prisma.$transaction([
    prisma.programJudge.deleteMany({ where: { programId: programId.data, userId: { notIn: judges.map(({ id }) => id) } } }),
    prisma.programJudge.createMany({ data: judges.map(({ id }) => ({ programId: programId.data, userId: id, assignedById: currentActor.id })), skipDuplicates: true }),
  ]);
  refreshManagement(programId.data, "advisors");
  revalidatePath("/advisor", "layout");
  return { status: "success", message: judges.length ? `학교 심사위원 ${judges.length}명을 저장했습니다.` : "학교 심사위원을 비웠습니다." };
}

export async function updateProgramOperationAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const programId = programIdSchema.safeParse(formData.get("programId"));
  const input = programOperationSchema.safeParse(Object.fromEntries(formData));
  if (!programId.success || !input.success) return { status: "error", message: "운영 설정과 팀 인원을 다시 확인해 주세요." };
  try {
    const currentActor = await actor();
    if (input.data.operationIntent === "ADVISOR_ONLY") {
      await service().updateAdvisorEnabled(currentActor, programId.data, input.data.advisorEnabled);
    } else {
      await service().updateOperation(currentActor, programId.data, {
        advisorEnabled: input.data.advisorEnabled,
        enabled: input.data.enabled,
        minSize: input.data.projectTeamMinSize,
        maxSize: input.data.projectTeamMaxSize,
      });
    }
  } catch (error) {
    if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message };
    throw error;
  }
  refreshManagement(programId.data);
  return input.data.operationIntent === "ADVISOR_ONLY"
    ? { status: "success", message: "지도교수 설정을 저장했습니다.", savedAdvisorEnabled: input.data.advisorEnabled }
    : { status: "success", message: "운영 설정을 저장했습니다." };
}

export async function updateProgramInstantPublishAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const programId = programIdSchema.safeParse(formData.get("programId"));
  const instantPublish = z.enum(["true", "false"]).safeParse(formData.get("instantPublish"));
  if (!programId.success || !instantPublish.success) return { status: "error", message: "설정 값을 확인해 주세요." };
  const enabled = instantPublish.data === "true";
  try {
    await service().updateInstantPublish(await actor(), programId.data, enabled);
  } catch (error) {
    if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message };
    throw error;
  }
  refreshManagement(programId.data);
  return { status: "success", message: enabled ? "개인 프로젝트 바로 공개를 켰습니다." : "개인 프로젝트 바로 공개를 껐습니다." };
}

export async function updateProgramRequireGithubAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const programId = programIdSchema.safeParse(formData.get("programId"));
  const requireGithub = z.enum(["true", "false"]).safeParse(formData.get("requireGithub"));
  if (!programId.success || !requireGithub.success) return { status: "error", message: "설정 값을 확인해 주세요." };
  const enabled = requireGithub.data === "true";
  try {
    await service().updateRequireGithubRepo(await actor(), programId.data, enabled);
  } catch (error) {
    if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message };
    throw error;
  }
  refreshManagement(programId.data);
  return { status: "success", message: enabled ? "GitHub repository를 필수로 했습니다." : "repository 없이도 올릴 수 있게 했습니다." };
}

export async function updateProgramAiAccessAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const programId = programIdSchema.safeParse(formData.get("programId"));
  const aiAccess = z.enum(["true", "false"]).safeParse(formData.get("aiAccess"));
  if (!programId.success || !aiAccess.success) return { status: "error", message: "설정 값을 확인해 주세요." };
  const enabled = aiAccess.data === "true";
  try {
    await service().updateAiAccess(await actor(), programId.data, enabled);
  } catch (error) {
    if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message };
    throw error;
  }
  refreshManagement(programId.data);
  return { status: "success", message: enabled ? "AI 연결을 켰습니다." : "AI 연결을 껐습니다." };
}

export async function updateProgramScheduleAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const programId = programIdSchema.safeParse(formData.get("programId"));
  const input = programScheduleSchema.safeParse(Object.fromEntries(formData));
  if (!programId.success || !input.success) return { status: "error", message: "운영·등록·수행 기간을 다시 확인해 주세요." };
  try {
    const currentActor = await actor();
    await service().updateSchedule(currentActor, programId.data, {
      startsAt: input.data.startsAt,
      endsAt: input.data.endsAt,
      projectRegistrationStartsAt: input.data.projectRegistrationStartsAt,
      projectRegistrationEndsAt: input.data.projectRegistrationEndsAt,
      recruitmentStartsAt: input.data.recruitmentStartsAt ?? null,
      recruitmentEndsAt: input.data.recruitmentEndsAt ?? null,
      executionStartsAt: input.data.executionStartsAt,
      executionEndsAt: input.data.executionEndsAt,
      transitionToDirect: input.data.targetMode === "DIRECT",
    });
  } catch (error) {
    if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message };
    throw error;
  }
  refreshManagement(programId.data);
  return { status: "success", message: "일정을 저장했습니다." };
}

export async function updateProgramVotingPolicyAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const programId = programIdSchema.safeParse(formData.get("programId"));
  const input = programVotingSchema.safeParse(managementFormData(formData));
  if (!programId.success || !input.success) return { status: "error", message: "투표 기간과 정책을 다시 확인해 주세요." };
  try {
    await service().updateVotingPolicy(await actor(), programId.data, {
      votingPolicy: input.data.votingEnabled ? {
        startsAt: input.data.votingStartsAt!,
        endsAt: input.data.votingEndsAt!,
        voteLimit: input.data.voteLimit!,
        staffVoteLimit: input.data.staffVoteLimit,
        voteLimitScope: input.data.voteLimitScope!,
        selfVotingAllowed: input.data.selfVotingAllowed,
        resultsVisibleDuringVoting: input.data.resultsVisibleDuringVoting,
        resultsVisibleAfterVoting: input.data.resultsVisibleAfterVoting,
      } : null,
      confirmVoteReset: input.data.confirmedVoteCount && input.data.confirmedVoteFromLimit && input.data.confirmedVoteFromScope && input.data.confirmedVoteLimit && input.data.confirmedVoteLimitScope ? {
        voteCount: input.data.confirmedVoteCount,
        from: { voteLimit: input.data.confirmedVoteFromLimit, voteLimitScope: input.data.confirmedVoteFromScope },
        to: { voteLimit: input.data.confirmedVoteLimit, voteLimitScope: input.data.confirmedVoteLimitScope },
      } : undefined,
    });
  } catch (error) {
    if (error instanceof ProgramVoteResetConfirmationRequiredError) return { status: "confirm", message: error.message, voteResetImpact: error.impact };
    if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message };
    throw error;
  }
  refreshManagement(programId.data, "votes");
  return { status: "success", message: "투표 정책을 저장했습니다." };
}

function parseJsonArray(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function createProgramAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const parsed = z.object({ name: z.string(), category: z.string(), divisionNames: z.string(), startsAt: koreanLocalDateTime, endsAt: koreanLocalDateTime, icon: programIconSchema, visibility: programVisibilitySchema, advisorEnabled: z.enum(["true", "false"]).transform((value) => value === "true"), studentProjectCreationEnabled: z.enum(["true", "false"]).transform((value) => value === "true"), projectTeamMinSize: z.coerce.number().int(), projectTeamMaxSize: z.coerce.number().int() }).safeParse({
    ...Object.fromEntries(formData),
  });
  const settings = parseProgramSettings(formData);
  const definitions = programCreateDefinitionsSchema.safeParse({
    rubricDefinitions: parseJsonArray(formData.get("rubricDefinitions")),
    reportDefinitions: parseJsonArray(formData.get("reportDefinitions")),
  });
  const switches = z.object({ instantPublish: z.enum(["true", "false"]).default("false"), requireGithub: z.enum(["true", "false"]).default("false"), aiAccess: z.enum(["true", "false"]).default("false") }).safeParse({
    instantPublish: formData.get("instantPublish") ?? undefined,
    requireGithub: formData.get("requireGithub") ?? undefined,
    aiAccess: formData.get("aiAccess") ?? undefined,
  });
  if (!parsed.success || !settings.success || !definitions.success || !switches.success) return { status: "error", message: "프로그램 내용과 일정·채점표·보고서 설정을 확인해 주세요." };
  if (!parsed.data.studentProjectCreationEnabled && (!settings.data.recruitmentStartsAt || !settings.data.recruitmentEndsAt)) {
    return { status: "error", message: "등록 프로젝트 직접 지원 방식에서는 프로젝트 모집 기간을 입력해 주세요." };
  }
  let programId: string;
  try {
    const { visibility, ...program } = parsed.data;
    programId = await service().create(await actor(), {
      ...program,
      isPublic: visibility === "PUBLIC",
      projectRegistrationStartsAt: settings.data.projectRegistrationStartsAt,
      projectRegistrationEndsAt: settings.data.projectRegistrationEndsAt,
      recruitmentStartsAt: parsed.data.studentProjectCreationEnabled ? null : settings.data.recruitmentStartsAt!,
      recruitmentEndsAt: parsed.data.studentProjectCreationEnabled ? null : settings.data.recruitmentEndsAt!,
      executionStartsAt: settings.data.executionStartsAt,
      executionEndsAt: settings.data.executionEndsAt,
      rubricDefinitions: definitions.data.rubricDefinitions,
      reportDefinitions: definitions.data.reportDefinitions,
      divisionNames: parsed.data.divisionNames.split(",").map((name) => name.trim()).filter(Boolean),
      votingPolicy: settings.data.votingEnabled ? {
        startsAt: settings.data.votingStartsAt!,
        endsAt: settings.data.votingEndsAt!,
        voteLimit: settings.data.voteLimit!,
        staffVoteLimit: settings.data.staffVoteLimit,
        voteLimitScope: settings.data.voteLimitScope!,
        selfVotingAllowed: settings.data.selfVotingAllowed,
        resultsVisibleDuringVoting: settings.data.resultsVisibleDuringVoting,
        resultsVisibleAfterVoting: settings.data.resultsVisibleAfterVoting,
      } : null,
    });
    // 관리 화면과 같은 저장 경로로 켠다. shortcut: 만들기와 한 트랜잭션이 아니어서 여기서 실패하면 프로그램은 남고 옵션만 꺼진 채 오류가 뜬다. 관리 화면에서 다시 켜면 된다.
    const currentActor = await actor();
    if (parsed.data.studentProjectCreationEnabled && switches.data.instantPublish === "true") await service().updateInstantPublish(currentActor, programId, true);
    if (switches.data.requireGithub === "true") await service().updateRequireGithubRepo(currentActor, programId, true);
    if (switches.data.aiAccess === "true") await service().updateAiAccess(currentActor, programId, true);
  }
  catch (error) { if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message }; throw error; }
  revalidatePath("/topics");
  revalidatePath(programManagementHref(programId));
  redirect(programManagementHref(programId));
}

export async function changeProgramStatusAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const parsed = z.object({
    programId: z.string().min(1).max(200),
    operation: z.enum(["SET_PUBLIC", "CLOSE"]),
    visible: z.enum(["true", "false"]).optional(),
  }).superRefine((value, context) => {
    if (value.operation === "SET_PUBLIC" && value.visible === undefined) context.addIssue({ code: "custom", message: "공개 설정을 확인해 주세요." });
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", message: "변경할 프로그램 상태를 다시 확인해 주세요." };
  try {
    const currentActor = await actor();
    if (parsed.data.operation === "CLOSE") await service().close(currentActor, parsed.data.programId);
    else await service().setVisibility(currentActor, parsed.data.programId, parsed.data.visible === "true");
  }
  catch (error) { if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message }; throw error; }
  revalidatePath("/topics");
  revalidatePath(programManagementHref(parsed.data.programId));
  return { status: "success", message: parsed.data.operation === "CLOSE" ? "프로그램 운영을 마감했습니다." : parsed.data.visible === "true" ? "공개했습니다." : "비공개로 전환했습니다." };
}


/** 집계표에서 보낸 팀별 칸. 이름은 `award:<팀 id>`, `number:<팀 id>` 로 온다. */
const AWARD_FIELD_PREFIX = "award:";
const NUMBER_FIELD_PREFIX = "number:";

/**
 * 팀 번호와 오프라인 심사 결과를 집계표에서 한 번에 적는다.
 *
 * 둘 다 그 표를 보고 정하므로 입력칸도 같은 표에 둔다. 팀 이름을 손으로 옮겨 적을 일이
 * 없어 `5 Guys` 와 `5Guys` 처럼 띄어쓰기가 어긋나 엉뚱한 팀에 값이 들어가는 사고가 안 난다.
 * 빈 칸은 지운다는 뜻이라 그대로 보낸다.
 */
export async function saveProgramTeamResultsAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const programId = z.string().min(1).max(200).safeParse(formData.get("programId"));
  if (!programId.success) return { status: "error", message: "저장할 프로그램을 찾을 수 없습니다." };
  const awardSchema = z.string().trim().max(60);
  // 번호는 행사에서 부르는 값이라 0 이나 음수를 쓰지 않는다.
  const numberSchema = z.coerce.number().int().min(1).max(9999);
  const numbers = new Map<string, number | null>();
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith(NUMBER_FIELD_PREFIX) || typeof value !== "string") continue;
    const teamId = key.slice(NUMBER_FIELD_PREFIX.length);
    if (value.trim() === "") { numbers.set(teamId, null); continue; }
    const number = numberSchema.safeParse(value);
    if (!number.success) return { status: "error", message: "팀 번호는 1부터 9999 사이의 숫자로 적어 주세요." };
    numbers.set(teamId, number.data);
  }
  const entries: Array<{ teamId: string; number: number | null; award: string | null }> = [];
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith(AWARD_FIELD_PREFIX) || typeof value !== "string") continue;
    const award = awardSchema.safeParse(value);
    if (!award.success) return { status: "error", message: "수상 내역은 60자까지 적을 수 있습니다." };
    const teamId = key.slice(AWARD_FIELD_PREFIX.length);
    entries.push({ teamId, number: numbers.get(teamId) ?? null, award: award.data || null });
  }
  if (entries.length === 0) return { status: "error", message: "저장할 팀이 없습니다." };
  try {
    await new ProgramTeamResultService(new PrismaProgramTeamResultRepository(prisma)).save(await actor(), programId.data, entries);
  } catch (error) {
    if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message };
    throw error;
  }
  refreshManagement(programId.data, "results");
  return { status: "success", message: "팀 번호와 수상 내역을 저장했습니다." };
}

/** 집계 환산 점수의 내부 심사 비율. 자문위원 비율은 100 에서 뺀 값이다. */
export async function saveScoreboardWeightAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const parsed = z.object({
    programId: z.string().min(1).max(200),
    staffWeight: z.coerce.number().int().min(0).max(100),
  }).safeParse({ programId: formData.get("programId"), staffWeight: formData.get("staffWeight") });
  if (!parsed.success) return { status: "error", message: "내부 심사 비율은 0부터 100 사이의 정수로 적어 주세요." };
  try {
    assertProgramAdmin(await actor());
  } catch (error) {
    if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message };
    throw error;
  }
  const { count } = await prisma.projectProgram.updateMany({ where: { id: parsed.data.programId }, data: { scoreboardStaffWeight: parsed.data.staffWeight } });
  if (count === 0) return { status: "error", message: "저장할 프로그램을 찾을 수 없습니다." };
  refreshManagement(parsed.data.programId, "results");
  return { status: "success", message: "환산 비율을 저장했습니다." };
}

/** 지난 프로젝트 목록 차례. 수상 팀 먼저, 또는 팀 번호순. */
export async function saveArchiveOrderAction(_state: ProgramActionState, formData: FormData): Promise<ProgramActionState> {
  const parsed = z.object({
    programId: z.string().min(1).max(200),
    order: z.enum(["AWARD_FIRST", "TEAM_NUMBER"]),
  }).safeParse({ programId: formData.get("programId"), order: formData.get("order") });
  if (!parsed.success) return { status: "error", message: "목록 순서를 다시 골라 주세요." };
  try {
    assertProgramAdmin(await actor());
  } catch (error) {
    if (error instanceof InvalidProjectProgramError || error instanceof ProjectProgramOperationError) return { status: "error", message: error.message };
    throw error;
  }
  const { count } = await prisma.projectProgram.updateMany({
    where: { id: parsed.data.programId },
    data: { archiveAwardFirst: parsed.data.order === "AWARD_FIRST" },
  });
  if (count === 0) return { status: "error", message: "저장할 프로그램을 찾을 수 없습니다." };
  refreshManagement(parsed.data.programId, "results");
  revalidatePath("/archive");
  return { status: "success", message: "목록 순서를 저장했습니다." };
}
