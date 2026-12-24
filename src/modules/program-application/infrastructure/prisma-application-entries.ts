import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import type { OutboxEmailEvent } from "@/modules/email/application/email-delivery-ports";
import { enqueueEmailEvents } from "@/modules/email/infrastructure/email-events";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { detectRasterImageType } from "@/modules/file/domain/upload-policy";
import {
  mergeAnswers,
  parseAnswers,
  parseApplicationDefinition,
  hasQuestions,
  pruneAnswers,
  validateAnswers,
  withProgramName,
  type Answers,
  type ApplicationDefinition,
} from "@/modules/program-application/domain/application-definition";
import {
  canLeaderSign,
  contentHash,
  EMPTY_PERSONAL,
  nextStatus,
  sameContent,
  validateConsents,
  viewFingerprint,
  visibleEntryFor,
  type EntryKind,
  type EntrySnapshot,
  type EntryStatus,
  type PersonalInfo,
  type ViewerMember,
} from "@/modules/program-application/domain/application-entry";
import { isApplicationFormOpen } from "@/modules/program-application/domain/application-form";
import { isInstitutionEmail, normalizeInvitationEmail } from "@/modules/project-team/domain/project-team-invitation-policy";

export type EntryResult = { ok: true; entryId: string } | { ok: false; message: string };
type Tx = Prisma.TransactionClient;

export const SIGNATURE_MAX_BYTES = 204_800;
const PERSONAL_MAX = 100;
const CLOSED = "신청 기간이 아닙니다.";
const NOT_FOUND = "신청서를 찾을 수 없습니다.";
const LOCKED = "제출을 마친 신청서는 고칠 수 없습니다. 취소하고 다시 내 주세요.";
const LEADER_ONLY = "대표만 할 수 있습니다.";
const NOT_READY = "신청 항목이 아직 준비되지 않았습니다.";
const CHANGED = "그 사이 신청 내용이 바뀌었습니다. 새로 고친 뒤 다시 확인하고 서명해 주세요.";
const fail = (message: string): EntryResult => ({ ok: false, message });

const programSelect = {
  id: true,
  name: true,
  applicationFormEnabled: true,
  applicationFormEndsAt: true,
  applicationMode: true,
  applicationTeamMin: true,
  applicationTeamMax: true,
  applicationFields: true,
  applicationConsents: true,
  applicationMeta: true,
} as const;

type ProgramRow = Prisma.ProjectProgramGetPayload<{ select: typeof programSelect }>;
const entryInclude = { members: { include: { user: { select: { name: true } } }, orderBy: { createdAt: "asc" as const } } } as const;
type EntryRow = Prisma.ProgramApplicationEntryGetPayload<{ include: typeof entryInclude }>;

export function programDefinition(program: Pick<ProgramRow, "applicationFields" | "applicationConsents" | "applicationMeta">): ApplicationDefinition {
  const meta = program.applicationMeta && typeof program.applicationMeta === "object" && !Array.isArray(program.applicationMeta) ? program.applicationMeta : {};
  return parseApplicationDefinition({ ...meta, fields: program.applicationFields, consents: program.applicationConsents });
}

export function parseSnapshot(value: unknown): EntrySnapshot | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (typeof record.programName !== "string" || typeof record.signedAt !== "string") return null;
  return {
    programName: record.programName,
    signedAt: record.signedAt,
    definition: parseApplicationDefinition(record.definition),
    memberNames: Array.isArray(record.memberNames) ? record.memberNames.filter((name): name is string => typeof name === "string") : [],
  };
}

export function parsePersonal(value: unknown): PersonalInfo {
  const record = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return Object.fromEntries(Object.keys(EMPTY_PERSONAL).map((key) => [key, typeof record[key] === "string" ? record[key] : ""])) as PersonalInfo;
}

function parseConsentValues(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, given]) => typeof given === "boolean")) as Record<string, boolean>;
}

async function lockProgram(transaction: Tx, programId: string): Promise<ProgramRow | null> {
  await transaction.$queryRaw(Prisma.sql`SELECT "id" FROM "project_program" WHERE "id" = ${programId} FOR UPDATE`);
  return transaction.projectProgram.findUnique({ where: { id: programId }, select: programSelect });
}

/** 이 프로그램에서 이 사람이 들어가 있는(거절 안 한, 취소 안 된) 신청서. */
function activeMembership(transaction: Tx, programId: string, userId: string, exceptEntryId?: string) {
  return transaction.programApplicationMember.findFirst({
    where: {
      userId,
      invite: "ACCEPTED",
      entry: { programId, status: { not: "CANCELED" }, ...(exceptEntryId ? { id: { not: exceptEntryId } } : {}) },
    },
    select: { entryId: true },
  });
}

/** 서명한 내용과 달라졌다. 모든 동의, 서명, 사본을 지우고 작성 중으로 돌린다. */
export async function invalidateSignatures(transaction: Prisma.TransactionClient, entryId: string) {
  await transaction.programApplicationMember.updateMany({
    where: { entryId },
    data: { consents: {}, signaturePng: null, signedAt: null, contentHash: null },
  });
  await transaction.programApplicationEntry.update({
    where: { id: entryId },
    data: { status: "DRAFT", snapshot: Prisma.DbNull, submittedAt: null },
  });
}

async function refreshStatus(transaction: Tx, entryId: string, now: Date) {
  const entry = await transaction.programApplicationEntry.findUniqueOrThrow({ where: { id: entryId }, include: entryInclude });
  const status = nextStatus(entry.kind, entry.members.map(memberState));
  await transaction.programApplicationEntry.update({
    where: { id: entryId },
    data: { status, submittedAt: status === "SUBMITTED" ? entry.submittedAt ?? now : null },
  });
  return status;
}

function memberState(member: EntryRow["members"][number]) {
  return { userId: member.userId, role: member.role, invite: member.invite, signedAt: member.signedAt };
}

/**
 * 신청서를 잠그고 다룬다. 프로그램 행을 잠가 같은 프로그램 안의 쓰기를 한 줄로 세운다(한 사람 한 신청서를 지키려고).
 * 마감이 지났거나 취소된 신청서는 손대지 않는다.
 */
async function withEntry(
  client: PrismaClient,
  actor: CurrentActor,
  entryId: string,
  work: (transaction: Tx, context: { program: ProgramRow; entry: EntryRow; now: Date }) => Promise<EntryResult>,
): Promise<EntryResult> {
  if (actor.role !== "STUDENT") return fail(NOT_FOUND);
  const found = await client.programApplicationEntry.findUnique({ where: { id: entryId }, select: { programId: true } });
  if (!found) return fail(NOT_FOUND);
  return client.$transaction(async (transaction) => {
    const now = new Date();
    const program = await lockProgram(transaction, found.programId);
    if (!program || !isApplicationFormOpen(program, now)) return fail(CLOSED);
    const entry = await transaction.programApplicationEntry.findUnique({ where: { id: entryId }, include: entryInclude });
    if (!entry || entry.status === "CANCELED") return fail(NOT_FOUND);
    return work(transaction, { program, entry, now });
  });
}

function personalFromUser(user: { name: string; department: string | null; studentNumber: string | null; grade: number | null; phoneNumber: string | null; contactEmail: string | null; email: string }): PersonalInfo {
  return {
    name: user.name,
    department: user.department ?? "",
    studentNumber: user.studentNumber ?? "",
    grade: user.grade === null ? "" : String(user.grade),
    phone: user.phoneNumber ?? "",
    email: user.contactEmail ?? user.email,
  };
}

const userPersonalSelect = { name: true, department: true, studentNumber: true, grade: true, phoneNumber: true, contactEmail: true, email: true, isTestAccount: true } as const;

export function startApplication(client: PrismaClient, actor: CurrentActor, programId: string, kind: EntryKind): Promise<EntryResult> {
  if (actor.role !== "STUDENT") return Promise.resolve(fail(NOT_FOUND));
  return client.$transaction(async (transaction) => {
    const program = await lockProgram(transaction, programId);
    if (!program || !isApplicationFormOpen(program, new Date())) return fail(CLOSED);
    const existing = await activeMembership(transaction, programId, actor.id);
    if (existing) return { ok: true, entryId: existing.entryId };
    if (!hasQuestions(programDefinition(program).fields)) return fail(NOT_READY);
    const allowed = program.applicationMode === "BOTH" || program.applicationMode === kind;
    if (!allowed) return fail(kind === "TEAM" ? "이 프로그램은 팀 신청을 받지 않습니다." : "이 프로그램은 개인 신청을 받지 않습니다.");
    const user = await transaction.user.findUniqueOrThrow({ where: { id: actor.id }, select: userPersonalSelect });
    const entry = await transaction.programApplicationEntry.create({
      data: {
        programId,
        kind,
        leaderId: actor.id,
        members: { create: { userId: actor.id, role: "LEADER", invite: "ACCEPTED", personal: personalFromUser(user) } },
      },
      select: { id: true },
    });
    return { ok: true, entryId: entry.id };
  });
}

/** 팀 공통 답 저장. fieldIds 를 주면(섹션 하나 저장) 그 질문만 바꾸고 나머지 답은 둔다. */
export function saveTeamAnswers(client: PrismaClient, actor: CurrentActor, entryId: string, answers: Answers, fieldIds?: string[]): Promise<EntryResult> {
  return withEntry(client, actor, entryId, async (transaction, { program, entry }) => {
    if (entry.leaderId !== actor.id) return fail(LEADER_ONLY);
    if (entry.status === "SUBMITTED") return fail(LOCKED);
    const { fields } = programDefinition(program);
    const errors = validateAnswers(fields, "TEAM", answers, { final: false });
    if (errors.length) return fail(errors[0]);
    const teamFields = fields.filter(({ scope }) => scope === "TEAM");
    const targets = fieldIds ? teamFields.filter(({ id }) => fieldIds.includes(id)) : teamFields;
    // 지금 양식에 없는 질문의 답도 지우지 않는다. 관리자가 질문을 되살리면 그대로 돌아오고, 서명할 때 정리된다.
    const teamAnswers = mergeAnswers(parseAnswers(entry.teamAnswers), answers, targets.map(({ id }) => id));
    // 아무것도 안 바꾼 저장은 받은 서명을 지우지 않는다.
    if (sameContent(teamAnswers, parseAnswers(entry.teamAnswers))) return { ok: true, entryId };
    if (entry.status !== "DRAFT") await invalidateSignatures(transaction, entryId);
    await transaction.programApplicationEntry.update({ where: { id: entryId }, data: { teamAnswers } });
    return { ok: true, entryId };
  });
}

function cleanPersonal(personal: PersonalInfo): PersonalInfo | null {
  const cleaned = parsePersonal(personal);
  for (const key of Object.keys(cleaned) as Array<keyof PersonalInfo>) {
    cleaned[key] = cleaned[key].trim();
    if (cleaned[key].length > PERSONAL_MAX) return null;
  }
  return cleaned;
}

/** 인적 사항과 개인별 답 저장. fieldIds 를 주면(섹션 하나 저장) 그 질문만 바꾼다. personal 을 빼면 인적 사항은 그대로. */
export function saveMyPart(client: PrismaClient, actor: CurrentActor, entryId: string, input: { personal?: PersonalInfo; answers: Answers; fieldIds?: string[] }): Promise<EntryResult> {
  return withEntry(client, actor, entryId, async (transaction, { program, entry, now }) => {
    const me = entry.members.find(({ userId, invite }) => userId === actor.id && invite === "ACCEPTED");
    if (!me) return fail(NOT_FOUND);
    if (entry.status === "SUBMITTED") return fail(LOCKED);
    const personal = input.personal ? cleanPersonal(input.personal) : parsePersonal(me.personal);
    if (!personal) return fail("인적 사항은 칸마다 100자까지 쓸 수 있습니다.");
    const snapshot = parseSnapshot(entry.snapshot);
    const { fields } = me.role === "MEMBER" && snapshot ? snapshot.definition : programDefinition(program);
    const errors = validateAnswers(fields, "PERSON", input.answers, { final: false });
    if (errors.length) return fail(errors[0]);
    const personFields = fields.filter(({ scope }) => scope === "PERSON");
    const targets = input.fieldIds ? personFields.filter(({ id }) => input.fieldIds!.includes(id)) : personFields;
    const answers = mergeAnswers(parseAnswers(me.answers), input.answers, targets.map(({ id }) => id));
    if (sameContent({ personal, answers }, { personal: parsePersonal(me.personal), answers: parseAnswers(me.answers) })) return { ok: true, entryId };
    if (me.role === "LEADER" && entry.status !== "DRAFT") {
      await invalidateSignatures(transaction, entryId);
    } else if (me.signedAt) {
      await transaction.programApplicationMember.update({ where: { id: me.id }, data: { consents: {}, signaturePng: null, signedAt: null, contentHash: null } });
    }
    await transaction.programApplicationMember.update({ where: { id: me.id }, data: { personal, answers } });
    if (me.role === "MEMBER" && me.signedAt) await refreshStatus(transaction, entryId, now);
    return { ok: true, entryId };
  });
}

export function inviteMember(client: PrismaClient, actor: CurrentActor, entryId: string, rawEmail: string): Promise<EntryResult> {
  return withEntry(client, actor, entryId, async (transaction, { program, entry, now }) => {
    if (entry.leaderId !== actor.id) return fail(LEADER_ONLY);
    if (entry.kind !== "TEAM") return fail("개인 신청에는 팀원을 초대할 수 없습니다.");
    if (entry.status === "SUBMITTED") return fail(LOCKED);
    const email = normalizeInvitationEmail(rawEmail);
    if (!isInstitutionEmail(email)) return fail("부산대학교 메일만 초대할 수 있습니다.");
    const invitee = await transaction.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" }, role: "STUDENT", accountStatus: "ACTIVE" },
      select: { id: true, name: true, isTestAccount: true },
    });
    if (!invitee) return fail("PMS 에 가입한 학생의 학교 메일만 초대할 수 있습니다.");
    const leader = await transaction.user.findUniqueOrThrow({ where: { id: actor.id }, select: { name: true, isTestAccount: true } });
    if (leader.isTestAccount !== invitee.isTestAccount) return fail("임시 계정과 실제 계정은 한 팀이 될 수 없습니다.");
    const current = entry.members.find(({ userId }) => userId === invitee.id);
    if (current && current.invite !== "DECLINED") return fail("이미 초대한 사람입니다.");
    if (await activeMembership(transaction, entry.programId, invitee.id, entryId)) return fail("이미 다른 신청서에 들어가 있는 사람입니다.");
    const active = entry.members.filter(({ invite }) => invite !== "DECLINED").length;
    if (program.applicationTeamMax !== null && active >= program.applicationTeamMax) return fail(`팀은 ${program.applicationTeamMax}명 이하여야 합니다.`);

    if (current) {
      await transaction.programApplicationMember.update({ where: { id: current.id }, data: { invite: "PENDING", personal: {}, answers: {}, consents: {}, signaturePng: null, signedAt: null, contentHash: null } });
    } else {
      await transaction.programApplicationMember.create({ data: { entryId, userId: invitee.id, role: "MEMBER", invite: "PENDING" } });
    }
    if (entry.status !== "DRAFT") await invalidateSignatures(transaction, entryId);

    const href = `/applications/${entry.programId}`;
    const title = `${program.name} 참가 신청 팀원 초대`;
    const body = `${leader.name} 님이 ${program.name} 팀 신청에 초대했습니다. 내용을 확인하고 서명해 주세요.`;
    const dedupeKey = `program-application-invite:${entryId}:${invitee.id}:${now.getTime()}`;
    await transaction.notification.upsert({
      where: { dedupeKey },
      create: { recipientId: invitee.id, type: "SYSTEM", title, body, href, dedupeKey, createdAt: now },
      update: {},
    });
    const event: OutboxEmailEvent = {
      kind: "TEAM_INVITATION",
      recipientId: invitee.id,
      title,
      body,
      titleEn: "Program application team invitation",
      bodyEn: `${leader.name} invited you to a team application for ${program.name}. Review it and sign in PMS.`,
      href,
      idempotencyKey: dedupeKey,
      createdAt: now,
    };
    await enqueueEmailEvents(transaction, [event]);
    return { ok: true, entryId };
  });
}

export function removeMember(client: PrismaClient, actor: CurrentActor, entryId: string, memberUserId: string): Promise<EntryResult> {
  return withEntry(client, actor, entryId, async (transaction, { entry }) => {
    if (entry.leaderId !== actor.id) return fail(LEADER_ONLY);
    if (entry.status === "SUBMITTED") return fail(LOCKED);
    const target = entry.members.find(({ userId, role }) => userId === memberUserId && role === "MEMBER");
    if (!target) return fail(NOT_FOUND);
    await transaction.programApplicationMember.delete({ where: { id: target.id } });
    if (entry.status !== "DRAFT") await invalidateSignatures(transaction, entryId);
    return { ok: true, entryId };
  });
}

export function respondInvite(client: PrismaClient, actor: CurrentActor, entryId: string, accept: boolean): Promise<EntryResult> {
  return withEntry(client, actor, entryId, async (transaction, { entry }) => {
    const me = entry.members.find(({ userId, invite }) => userId === actor.id && invite === "PENDING");
    if (!me) return fail(NOT_FOUND);
    if (!accept) {
      await transaction.programApplicationMember.update({ where: { id: me.id }, data: { invite: "DECLINED" } });
      if (entry.status !== "DRAFT") await invalidateSignatures(transaction, entryId);
      return { ok: true, entryId };
    }
    if (await activeMembership(transaction, entry.programId, actor.id, entryId)) return fail("이미 다른 신청서에 들어가 있습니다. 그 신청서를 취소하거나 나온 뒤 수락해 주세요.");
    const user = await transaction.user.findUniqueOrThrow({ where: { id: actor.id }, select: userPersonalSelect });
    await transaction.programApplicationMember.update({ where: { id: me.id }, data: { invite: "ACCEPTED", personal: personalFromUser(user) } });
    return { ok: true, entryId };
  });
}

export function signApplication(
  client: PrismaClient,
  actor: CurrentActor,
  entryId: string,
  input: { consents: Record<string, boolean>; signaturePng: Uint8Array; fingerprint: string },
): Promise<EntryResult> {
  return withEntry(client, actor, entryId, async (transaction, { program, entry, now }) => {
    const me = entry.members.find(({ userId, invite }) => userId === actor.id && invite === "ACCEPTED");
    if (!me) return fail(NOT_FOUND);
    if (entry.status === "SUBMITTED") return fail(LOCKED);
    if (me.signedAt) return fail("이미 서명했습니다.");
    if (input.signaturePng.length === 0 || input.signaturePng.length > SIGNATURE_MAX_BYTES || detectRasterImageType(input.signaturePng) !== "image/png") {
      return fail("서명을 다시 그려 주세요.");
    }

    let snapshot = parseSnapshot(entry.snapshot);
    const isLeader = me.role === "LEADER";
    if (!isLeader && !snapshot) return fail("대표가 먼저 서명해야 합니다.");
    const definition = isLeader ? programDefinition(program) : snapshot!.definition;
    if (!hasQuestions(definition.fields)) return fail(NOT_READY);
    // 화면이 보여 준 내용과 지금 내용이 같아야 한다. 그 사이 대표가 고쳤거나 관리자가 문구를 바꿨으면 받지 않는다.
    const current = viewFingerprint({ definition, teamAnswers: parseAnswers(entry.teamAnswers), snapshotSignedAt: isLeader ? null : snapshot!.signedAt });
    if (input.fingerprint !== current) return fail(CHANGED);
    const consentError = validateConsents(definition.consents, input.consents);
    if (consentError) return fail(consentError);
    const teamAnswers = parseAnswers(entry.teamAnswers);
    const answers = pruneAnswers(definition.fields, parseAnswers(me.answers));
    const errors = [
      ...(isLeader ? validateAnswers(definition.fields, "TEAM", teamAnswers, { final: true }) : []),
      ...validateAnswers(definition.fields, "PERSON", answers, { final: true }),
    ];
    if (errors.length) return fail(errors[0]);
    const personal = parsePersonal(me.personal);
    if (!personal.name || !personal.email) return fail("이름과 메일을 입력해 주세요.");

    if (isLeader) {
      const accepted = entry.members.filter(({ invite }) => invite === "ACCEPTED");
      const blocked = canLeaderSign({
        kind: entry.kind,
        memberCount: accepted.length,
        pendingInvites: entry.members.filter(({ invite }) => invite === "PENDING").length,
        min: program.applicationTeamMin,
        max: program.applicationTeamMax,
      });
      if (blocked) return fail(blocked);
      snapshot = { programName: program.name, definition, memberNames: accepted.map(({ user }) => user.name), signedAt: now.toISOString() };
      await transaction.programApplicationEntry.update({ where: { id: entryId }, data: { snapshot } });
    }

    const consents = Object.fromEntries(definition.consents.map(({ id }) => [id, input.consents[id] === true]));
    await transaction.programApplicationMember.update({
      where: { id: me.id },
      data: {
        answers,
        consents,
        signaturePng: Buffer.from(input.signaturePng),
        signedAt: now,
        contentHash: contentHash({ snapshot, teamAnswers, personal, answers, consents }),
      },
    });
    await refreshStatus(transaction, entryId, now);
    return { ok: true, entryId };
  });
}

export function cancelApplication(client: PrismaClient, actor: CurrentActor, entryId: string): Promise<EntryResult> {
  return withEntry(client, actor, entryId, async (transaction, { entry }) => {
    if (entry.leaderId !== actor.id) return fail(LEADER_ONLY);
    await transaction.programApplicationEntry.update({ where: { id: entryId }, data: { status: "CANCELED" } });
    return { ok: true, entryId };
  });
}

export type EntryView = {
  id: string;
  programId: string;
  kind: EntryKind;
  status: EntryStatus;
  leaderId: string;
  programName: string;
  definition: ApplicationDefinition;
  snapshot: EntrySnapshot | null;
  teamAnswers: Answers;
  submittedAt: Date | null;
  members: ViewerMember[];
  /** 서명 화면이 실어 보내는 지문. 대표 서명 전에는 지금 양식, 뒤에는 사본 기준. */
  fingerprint: string;
};

/** 보는 사람에 맞춰 줄인 신청서 한 장. 사본이 있으면 사본 양식, 없으면 지금 양식. 볼 수 없으면 null. */
export async function loadEntryView(client: PrismaClient, viewer: { userId: string; isAdmin: boolean }, entryId: string): Promise<EntryView | null> {
  const entry = await client.programApplicationEntry.findUnique({
    where: { id: entryId },
    include: { ...entryInclude, program: { select: programSelect } },
  });
  if (!entry || (entry.status === "CANCELED" && !viewer.isAdmin)) return null;
  const visible = visibleEntryFor(viewer, {
    teamAnswers: parseAnswers(entry.teamAnswers),
    members: entry.members.map((member) => ({
      ...memberState(member),
      name: member.user.name,
      personal: parsePersonal(member.personal),
      answers: parseAnswers(member.answers),
      consents: parseConsentValues(member.consents),
      hasSignature: member.signaturePng !== null,
    })),
  });
  if (!visible) return null;
  const snapshot = parseSnapshot(entry.snapshot);
  const definition = snapshot?.definition ?? programDefinition(entry.program);
  // 대표는 언제나 지금 양식으로 서명하고(서명하면 사본이 새로 생긴다), 팀원은 사본으로 서명한다.
  const isLeaderViewer = viewer.userId === entry.leaderId;
  const signDefinition = isLeaderViewer ? programDefinition(entry.program) : definition;
  return {
    id: entry.id,
    programId: entry.programId,
    kind: entry.kind,
    status: entry.status,
    leaderId: entry.leaderId,
    programName: snapshot?.programName ?? entry.program.name,
    // 화면에는 {프로그램명} 을 이름으로 바꿔 보여 준다. 지문은 원문으로 계산한다(아래).
    definition: withProgramName(definition, snapshot?.programName ?? entry.program.name),
    snapshot,
    fingerprint: viewFingerprint({ definition: signDefinition, teamAnswers: parseAnswers(entry.teamAnswers), snapshotSignedAt: isLeaderViewer ? null : snapshot?.signedAt ?? null }),
    teamAnswers: visible.teamAnswers,
    submittedAt: entry.submittedAt,
    members: visible.members,
  };
}

/** 학생 신청 화면에 필요한 것: 프로그램 설정, 내 신청서(있으면), 받은 초대. */
export async function loadMyApplication(client: PrismaClient, actor: CurrentActor, programId: string) {
  const program = await client.projectProgram.findUnique({ where: { id: programId }, select: programSelect });
  if (!program) return null;
  const [membership, invitations] = await Promise.all([
    client.programApplicationMember.findFirst({
      where: { userId: actor.id, invite: "ACCEPTED", entry: { programId, status: { not: "CANCELED" } } },
      select: { entryId: true },
    }),
    client.programApplicationMember.findMany({
      where: { userId: actor.id, invite: "PENDING", entry: { programId, status: { not: "CANCELED" } } },
      select: { entryId: true, entry: { select: { leader: { select: { name: true } } } } },
    }),
  ]);
  return {
    program: {
      id: program.id,
      name: program.name,
      open: isApplicationFormOpen(program, new Date()),
      endsAt: program.applicationFormEndsAt,
      mode: program.applicationMode,
      teamMin: program.applicationTeamMin,
      teamMax: program.applicationTeamMax,
      definition: withProgramName(programDefinition(program), program.name),
    },
    entry: membership ? await loadEntryView(client, { userId: actor.id, isAdmin: false }, membership.entryId) : null,
    invitations: invitations.map(({ entryId, entry }) => ({ entryId, leaderName: entry.leader.name })),
  };
}

/** 서명 그림. 관리자와 본인만. 취소한 신청서는 관리자만. */
export async function loadSignature(client: PrismaClient, viewer: { userId: string; isAdmin: boolean }, entryId: string, userId: string): Promise<Uint8Array | null> {
  if (!viewer.isAdmin && viewer.userId !== userId) return null;
  const member = await client.programApplicationMember.findUnique({
    where: { entryId_userId: { entryId, userId } },
    select: { signaturePng: true, entry: { select: { status: true } } },
  });
  if (!member?.signaturePng) return null;
  if (!viewer.isAdmin && member.entry.status === "CANCELED") return null;
  return member.signaturePng;
}

/** 프로그램 화면 신청 카드에 쓰는 가벼운 상태. 내 신청서(취소 제외)와 받은 초대가 있는지. */
export async function loadApplicationCardState(client: PrismaClient, userId: string, programId: string) {
  const [membership, invited] = await Promise.all([
    client.programApplicationMember.findFirst({
      where: { userId, invite: "ACCEPTED", entry: { programId, status: { not: "CANCELED" } } },
      select: { entry: { select: { status: true, members: { where: { invite: { not: "DECLINED" } }, select: { signedAt: true } } } } },
    }),
    client.programApplicationMember.count({ where: { userId, invite: "PENDING", entry: { programId, status: { not: "CANCELED" } } } }),
  ]);
  return {
    status: membership?.entry.status ?? null,
    waiting: membership ? membership.entry.members.filter(({ signedAt }) => !signedAt).length : 0,
    invited: invited > 0,
  };
}
