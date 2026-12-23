import { createHash } from "node:crypto";

import type { Answers, ApplicationConsent, ApplicationDefinition } from "@/modules/program-application/domain/application-definition";

export type EntryKind = "INDIVIDUAL" | "TEAM";
export type EntryStatus = "DRAFT" | "AWAITING_SIGNATURES" | "SUBMITTED" | "CANCELED";
export type PersonalInfo = { name: string; department: string; studentNumber: string; grade: string; phone: string; email: string };
export type EntrySnapshot = { programName: string; definition: ApplicationDefinition; memberNames: string[]; signedAt: string };
export type MemberState = { userId: string; role: "LEADER" | "MEMBER"; invite: "PENDING" | "ACCEPTED" | "DECLINED"; signedAt: Date | null };

export const EMPTY_PERSONAL: PersonalInfo = { name: "", department: "", studentNumber: "", grade: "", phone: "", email: "" };

/** 대표가 서명하지 않았으면 작성 중. 대표 서명 뒤 수락한 팀원이 모두 서명하고 응답 대기도 없어야 제출 완료. 거절한 사람은 빠진다. */
export function nextStatus(kind: EntryKind, members: MemberState[]): EntryStatus {
  const leader = members.find(({ role }) => role === "LEADER");
  if (!leader?.signedAt) return "DRAFT";
  if (kind === "INDIVIDUAL") return "SUBMITTED";
  const active = members.filter(({ invite }) => invite !== "DECLINED");
  return active.every(({ invite, signedAt }) => invite === "ACCEPTED" && signedAt) ? "SUBMITTED" : "AWAITING_SIGNATURES";
}

/** 대표가 서명(제출 시작)할 수 있는지. 안 되면 이유 문구. memberCount 는 대표를 포함한 수락 인원. */
export function canLeaderSign(input: { kind: EntryKind; memberCount: number; pendingInvites: number; min: number | null; max: number | null }): string | null {
  if (input.kind === "INDIVIDUAL") return null;
  if (input.pendingInvites > 0) return "초대에 아직 답하지 않은 팀원이 있습니다.";
  if (input.min !== null && input.memberCount < input.min) return `팀은 ${input.min}명 이상이어야 합니다.`;
  if (input.max !== null && input.memberCount > input.max) return `팀은 ${input.max}명 이하여야 합니다.`;
  return null;
}

export function validateConsents(consents: ApplicationConsent[], given: Record<string, boolean>): string | null {
  return consents.some(({ id, required }) => required && given[id] !== true)
    ? "필수 동의 항목에 동의해야 제출할 수 있습니다."
    : null;
}

type EntryMember = MemberState & { name: string; personal: PersonalInfo; answers: Answers; consents: Record<string, boolean>; hasSignature: boolean };
export type ViewerMember = EntryMember & { signed: boolean };
export type ViewerEntry = { teamAnswers: Answers; members: ViewerMember[] };

/**
 * 보는 사람에 맞춰 줄인 신청서. 관리자는 전부, 팀원(대표 포함)은 팀 공통 답과 팀원 이름·서명 여부, 자기 것만.
 * 거절하지 않은 명단에 없는 사람은 null(화면은 404).
 */
export function visibleEntryFor(viewer: { userId: string; isAdmin: boolean }, entry: { teamAnswers: Answers; members: EntryMember[] }): ViewerEntry | null {
  const withSigned = entry.members.map((member) => ({ ...member, signed: member.signedAt !== null }));
  if (viewer.isAdmin) return { teamAnswers: entry.teamAnswers, members: withSigned };
  if (!entry.members.some(({ userId, invite }) => userId === viewer.userId && invite !== "DECLINED")) return null;
  return {
    teamAnswers: entry.teamAnswers,
    members: withSigned.map((member) => member.userId === viewer.userId ? member : {
      ...member,
      personal: { ...EMPTY_PERSONAL, name: member.name },
      answers: {},
      consents: {},
      hasSignature: false,
    }),
  };
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify((value as Record<string, unknown>)[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** 서명한 내용의 지문. 사본, 팀 공통 답, 본인 인적 사항·답·동의를 한데 묶어 sha256. 나중에 한 글자라도 바뀌면 달라진다. */
export function contentHash(input: { snapshot: unknown; teamAnswers: unknown; personal: unknown; answers: unknown; consents: unknown }): string {
  return createHash("sha256").update(stableStringify(input)).digest("hex");
}

/** 두 값이 같은 내용인지(키 순서 무시). 아무것도 안 바꾼 저장이 서명을 지우지 않게 한다. */
export function sameContent(left: unknown, right: unknown): boolean {
  return stableStringify(left) === stableStringify(right);
}

/**
 * 서명 화면이 보여 준 내용의 지문. 양식(항목, 동의 문구), 팀 공통 답, 사본 시각을 묶는다.
 * 서명할 때 화면이 보낸 지문과 지금 지문이 다르면 그 사이에 내용이 바뀐 것이라 서명을 받지 않는다.
 */
export function viewFingerprint(input: { definition: ApplicationDefinition; teamAnswers: Answers; snapshotSignedAt: string | null }): string {
  return createHash("sha256").update(stableStringify(input)).digest("hex");
}
