import type { PrismaClient } from "@/generated/prisma/client";
import { hasQuestions, parseAnswers, withProgramName, type ApplicationDefinition } from "@/modules/program-application/domain/application-definition";
import { detectRasterImageType } from "@/modules/file/domain/upload-policy";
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

const setupSelect = {
  applicationFormEnabled: true, applicationFormEndsAt: true, applicationMode: true, applicationTeamMin: true, applicationTeamMax: true,
  applicationFields: true, applicationConsents: true, applicationMeta: true,
} as const;

export async function loadApplicationSetup(client: PrismaClient, programId: string): Promise<ApplicationSetup | null> {
  const program = await client.projectProgram.findUnique({ where: { id: programId }, select: setupSelect });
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

/** 질문 탭 저장. 제목·설명과 질문·동의 항목. 이미 서명한 신청서는 사본을 들고 있어 바뀌지 않는다. 확인 메시지·수신처는 설정 탭 값을 지킨다. */
export async function saveApplicationQuestions(client: PrismaClient, programId: string, definition: ApplicationDefinition): Promise<boolean> {
  const current = await client.projectProgram.findUnique({ where: { id: programId }, select: { applicationMeta: true } });
  if (!current) return false;
  const meta = current.applicationMeta && typeof current.applicationMeta === "object" && !Array.isArray(current.applicationMeta) ? current.applicationMeta as Record<string, unknown> : {};
  const fields = await adoptForeignImages(client, programId, definition.fields);
  const updated = await client.projectProgram.updateMany({
    where: { id: programId },
    data: {
      applicationFields: fields,
      applicationConsents: definition.consents,
      applicationMeta: { ...meta, title: definition.title ?? null, description: definition.description ?? null },
      // 질문을 다 지우면 응답 받기도 끈다. 켜 둔 채 비면 학생에게 마감으로 보인다.
      ...(hasQuestions(definition.fields) ? {} : { applicationFormEnabled: false }),
    },
  });
  return updated.count === 1;
}

/** 다른 프로그램에서 가져온 질문의 이미지는 이 프로그램 것으로 복사한다. 원본 프로그램을 지우면 이미지도 지워지기 때문이다. */
async function adoptForeignImages(client: PrismaClient, programId: string, fields: ApplicationDefinition["fields"]) {
  const imageIds = [...new Set(fields.flatMap((field) => field.imageId ? [field.imageId] : []))];
  if (!imageIds.length) return fields;
  const foreign = await client.programApplicationImage.findMany({
    where: { id: { in: imageIds }, programId: { not: programId } },
    select: { id: true, bytes: true, contentType: true, createdById: true },
  });
  if (!foreign.length) return fields;
  const copied = new Map<string, string>();
  for (const image of foreign) {
    const copy = await client.programApplicationImage.create({
      data: { programId, bytes: image.bytes, contentType: image.contentType, createdById: image.createdById },
      select: { id: true },
    });
    copied.set(image.id, copy.id);
  }
  return fields.map((field) => field.imageId && copied.has(field.imageId) ? { ...field, imageId: copied.get(field.imageId) } : field);
}

export type ApplicationSettings = {
  endsAt: Date | null;
  mode: "INDIVIDUAL" | "TEAM" | "BOTH";
  teamMin: number | null;
  teamMax: number | null;
  confirmationMessage: string | null;
  recipient: string | null;
};

/** 설정 탭 저장. */
export async function saveApplicationSettings(client: PrismaClient, programId: string, settings: ApplicationSettings): Promise<boolean> {
  const current = await client.projectProgram.findUnique({ where: { id: programId }, select: { applicationMeta: true } });
  if (!current) return false;
  const meta = current.applicationMeta && typeof current.applicationMeta === "object" && !Array.isArray(current.applicationMeta) ? current.applicationMeta as Record<string, unknown> : {};
  const updated = await client.projectProgram.updateMany({
    where: { id: programId },
    data: {
      applicationFormEndsAt: settings.endsAt,
      applicationMode: settings.mode,
      applicationTeamMin: settings.teamMin,
      applicationTeamMax: settings.teamMax,
      applicationMeta: { ...meta, confirmationMessage: settings.confirmationMessage, recipient: settings.recipient },
    },
  });
  return updated.count === 1;
}

/** 응답 받기 스위치. 질문이 없으면 켤 수 없다(빈 신청서 방지). */
export async function setApplicationOpen(client: PrismaClient, programId: string, enabled: boolean): Promise<"ok" | "no-questions" | "not-found"> {
  const program = await client.projectProgram.findUnique({ where: { id: programId }, select: setupSelect });
  if (!program) return "not-found";
  if (enabled && !hasQuestions(programDefinition(program).fields)) return "no-questions";
  await client.projectProgram.update({ where: { id: programId }, data: { applicationFormEnabled: enabled } });
  return "ok";
}

export const APPLICATION_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

/** 신청서에 넣을 이미지를 저장한다. 첫 바이트로 PNG·JPEG·WEBP 인지 본다. */
export async function saveApplicationImage(client: PrismaClient, programId: string, createdById: string, bytes: Uint8Array): Promise<string | null> {
  const contentType = detectRasterImageType(bytes);
  if (!contentType || bytes.length === 0 || bytes.length > APPLICATION_IMAGE_MAX_BYTES) return null;
  const image = await client.programApplicationImage.create({ data: { programId, createdById, contentType, bytes: Buffer.from(bytes) }, select: { id: true } });
  return image.id;
}

export function loadApplicationImage(client: PrismaClient, imageId: string) {
  return client.programApplicationImage.findUnique({ where: { id: imageId }, select: { bytes: true, contentType: true } });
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
  const program = await client.projectProgram.findUnique({ where: { id: programId }, select: { name: true, applicationFields: true, applicationConsents: true, applicationMeta: true } });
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
    // 열 이름과 요약의 {프로그램명} 을 실제 이름으로 바꾼다.
    definition: ((snapshot) => snapshot ? withProgramName(snapshot.definition, snapshot.programName) : withProgramName(current, program.name))(parseSnapshot(entry.snapshot)),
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
