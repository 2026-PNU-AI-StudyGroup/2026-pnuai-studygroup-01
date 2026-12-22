import type { PrismaClient } from "@/generated/prisma/client";
import { parseAnswers, type ApplicationDefinition } from "@/modules/program-application/domain/application-definition";
import type { EntryKind, EntryStatus } from "@/modules/program-application/domain/application-entry";
import type { ExportEntry } from "@/modules/program-application/domain/application-export";
import { parsePersonal, parseSnapshot, programDefinition } from "@/modules/program-application/infrastructure/prisma-application-entries";

export type ApplicationSetup = {
  enabled: boolean;
  endsAt: Date | null;
  mode: "INDIVIDUAL" | "TEAM" | "BOTH";
  teamMin: number | null;
  teamMax: number | null;
  definition: ApplicationDefinition;
};

export async function loadApplicationSetup(client: PrismaClient, programId: string): Promise<ApplicationSetup | null> {
  const program = await client.projectProgram.findUnique({
    where: { id: programId },
    select: { applicationFormEnabled: true, applicationFormEndsAt: true, applicationMode: true, applicationTeamMin: true, applicationTeamMax: true, applicationFields: true, applicationConsents: true },
  });
  if (!program) return null;
  return {
    enabled: program.applicationFormEnabled,
    endsAt: program.applicationFormEndsAt,
    mode: program.applicationMode,
    teamMin: program.applicationTeamMin,
    teamMax: program.applicationTeamMax,
    definition: programDefinition(program),
  };
}

/** 관리자가 고친 양식을 저장한다. 이미 서명한 신청서는 사본을 들고 있어 바뀌지 않는다. */
export async function saveApplicationSetup(client: PrismaClient, programId: string, setup: ApplicationSetup): Promise<boolean> {
  const updated = await client.projectProgram.updateMany({
    where: { id: programId },
    data: {
      applicationFormEnabled: setup.enabled,
      applicationFormEndsAt: setup.endsAt,
      applicationMode: setup.mode,
      applicationTeamMin: setup.teamMin,
      applicationTeamMax: setup.teamMax,
      applicationFields: setup.definition.fields,
      applicationConsents: setup.definition.consents,
    },
  });
  return updated.count === 1;
}

export type AdminEntryRow = {
  id: string;
  kind: EntryKind;
  status: EntryStatus;
  leaderName: string;
  isTestAccount: boolean;
  memberCount: number;
  signedCount: number;
  submittedAt: Date | null;
  updatedAt: Date;
  /** 마감이 지났는데 제출을 마치지 못했다. */
  closedIncomplete: boolean;
};

export async function listApplicationEntries(client: PrismaClient, programId: string, now: Date): Promise<AdminEntryRow[]> {
  const [program, entries] = await Promise.all([
    client.projectProgram.findUnique({ where: { id: programId }, select: { applicationFormEndsAt: true } }),
    client.programApplicationEntry.findMany({
      where: { programId },
      orderBy: [{ submittedAt: { sort: "desc", nulls: "last" } }, { updatedAt: "desc" }],
      select: {
        id: true, kind: true, status: true, submittedAt: true, updatedAt: true,
        leader: { select: { name: true, isTestAccount: true } },
        members: { where: { invite: { not: "DECLINED" } }, select: { signedAt: true } },
      },
    }),
  ]);
  const closed = Boolean(program?.applicationFormEndsAt && program.applicationFormEndsAt <= now);
  return entries.map((entry) => ({
    id: entry.id,
    kind: entry.kind,
    status: entry.status,
    leaderName: entry.leader.name,
    isTestAccount: entry.leader.isTestAccount,
    memberCount: entry.members.length,
    signedCount: entry.members.filter(({ signedAt }) => signedAt).length,
    submittedAt: entry.submittedAt,
    updatedAt: entry.updatedAt,
    closedIncomplete: closed && entry.status !== "SUBMITTED" && entry.status !== "CANCELED",
  }));
}

/** CSV 로 내보낼 신청서 전부(취소 제외, 임시 계정 제외). 사본이 있으면 사본 양식 기준. */
export async function loadApplicationExport(client: PrismaClient, programId: string): Promise<ExportEntry[]> {
  const program = await client.projectProgram.findUnique({ where: { id: programId }, select: { applicationFields: true, applicationConsents: true } });
  if (!program) return [];
  const current = programDefinition(program);
  const entries = await client.programApplicationEntry.findMany({
    where: { programId, status: { not: "CANCELED" }, leader: { isTestAccount: false } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true, kind: true, status: true, teamAnswers: true, snapshot: true,
      members: { where: { invite: "ACCEPTED" }, orderBy: { createdAt: "asc" }, select: { role: true, personal: true, answers: true, consents: true, signedAt: true } },
    },
  });
  return entries.map((entry) => ({
    id: entry.id,
    kind: entry.kind,
    status: entry.status,
    definition: parseSnapshot(entry.snapshot)?.definition ?? current,
    teamAnswers: parseAnswers(entry.teamAnswers),
    members: entry.members.map((member) => ({
      role: member.role,
      personal: parsePersonal(member.personal),
      answers: parseAnswers(member.answers),
      consents: member.consents && typeof member.consents === "object" ? member.consents as Record<string, boolean> : {},
      signedAt: member.signedAt,
    })),
  }));
}
