import { describe, expect, it } from "vitest";

import {
  canLeaderSign,
  contentHash,
  nextStatus,
  validateConsents,
  visibleEntryFor,
  type MemberState,
} from "@/modules/program-application/domain/application-entry";

const signed = new Date("2026-12-22T00:00:00Z");
const member = (over: Partial<MemberState>): MemberState => ({ userId: "u", role: "MEMBER", invite: "ACCEPTED", signedAt: null, ...over });

describe("nextStatus", () => {
  it("개인은 본인 서명으로 제출 완료", () => {
    expect(nextStatus("INDIVIDUAL", [member({ role: "LEADER" })])).toBe("DRAFT");
    expect(nextStatus("INDIVIDUAL", [member({ role: "LEADER", signedAt: signed })])).toBe("SUBMITTED");
  });

  it("팀은 수락한 모두가 서명해야 제출 완료, 거절은 빠진다", () => {
    const leader = member({ userId: "l", role: "LEADER", signedAt: signed });
    expect(nextStatus("TEAM", [leader, member({ userId: "a", signedAt: signed }), member({ userId: "b" })])).toBe("AWAITING_SIGNATURES");
    expect(nextStatus("TEAM", [leader, member({ userId: "a", signedAt: signed }), member({ userId: "b", invite: "PENDING" })])).toBe("AWAITING_SIGNATURES");
    expect(nextStatus("TEAM", [leader, member({ userId: "a", signedAt: signed }), member({ userId: "b", invite: "DECLINED" })])).toBe("SUBMITTED");
    expect(nextStatus("TEAM", [member({ userId: "l", role: "LEADER" }), member({ userId: "a", signedAt: signed })])).toBe("DRAFT");
  });
});

describe("canLeaderSign", () => {
  it("최소 인원과 응답 대기를 본다", () => {
    expect(canLeaderSign({ kind: "TEAM", memberCount: 2, pendingInvites: 0, min: 3, max: 5 })).not.toBeNull();
    expect(canLeaderSign({ kind: "TEAM", memberCount: 3, pendingInvites: 1, min: 3, max: 5 })).not.toBeNull();
    expect(canLeaderSign({ kind: "TEAM", memberCount: 3, pendingInvites: 0, min: 3, max: 5 })).toBeNull();
    expect(canLeaderSign({ kind: "INDIVIDUAL", memberCount: 1, pendingInvites: 0, min: 3, max: 5 })).toBeNull();
  });
});

describe("validateConsents", () => {
  const consents = [{ id: "c1", title: "수집", body: "본문", required: true }, { id: "c2", title: "선택", body: "본문", required: false }];
  it("필수 동의를 하지 않으면 막는다", () => {
    expect(validateConsents(consents, { c1: false, c2: true })).toBe("필수 동의 항목에 동의해야 제출할 수 있습니다.");
    expect(validateConsents(consents, {})).not.toBeNull();
    expect(validateConsents(consents, { c1: true })).toBeNull();
  });
});

describe("visibleEntryFor", () => {
  const personal = (name: string, phone: string) => ({ name, department: "정보컴퓨터공학부", studentNumber: "2020", grade: "3", phone, email: `${name}@pusan.ac.kr` });
  const entry = {
    teamAnswers: { itemName: "앱" },
    members: [
      { ...member({ userId: "a", role: "LEADER", signedAt: signed }), name: "가", personal: personal("가", "010-1"), answers: { x: "1" }, consents: { c1: true }, hasSignature: true },
      { ...member({ userId: "b" }), name: "나", personal: personal("나", "010-2"), answers: { x: "2" }, consents: {} as Record<string, boolean>, hasSignature: false },
    ],
  };

  it("팀원은 다른 팀원의 개인 정보와 답을 못 본다", () => {
    const view = visibleEntryFor({ userId: "b", isAdmin: false }, entry)!;
    const other = view.members.find(({ userId }) => userId === "a")!;
    expect(other.name).toBe("가");
    expect(other.personal.phone).toBe("");
    expect(other.answers).toEqual({});
    expect(other.consents).toEqual({});
    expect(other.hasSignature).toBe(false);
    expect(other.signed).toBe(true);
    const self = view.members.find(({ userId }) => userId === "b")!;
    expect(self.personal.phone).toBe("010-2");
    expect(view.teamAnswers).toEqual({ itemName: "앱" });
  });

  it("관리자는 전부, 남은 못 본다", () => {
    expect(visibleEntryFor({ userId: "admin", isAdmin: true }, entry)!.members[0].personal.phone).toBe("010-1");
    expect(visibleEntryFor({ userId: "z", isAdmin: false }, entry)).toBeNull();
  });
});

describe("contentHash", () => {
  it("내용이 한 글자라도 바뀌면 달라진다", () => {
    const base = { snapshot: { a: 1 }, teamAnswers: { t: "앱" }, personal: { name: "가" }, answers: {}, consents: { c1: true } };
    expect(contentHash(base)).toBe(contentHash({ ...base }));
    expect(contentHash(base)).not.toBe(contentHash({ ...base, teamAnswers: { t: "웹" } }));
    expect(contentHash(base)).toMatch(/^[0-9a-f]{64}$/);
  });
});
