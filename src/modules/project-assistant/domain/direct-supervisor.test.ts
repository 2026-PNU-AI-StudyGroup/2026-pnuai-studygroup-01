import { describe, expect, it } from "vitest";
import { directSupervisorIds } from "@/modules/project-assistant/domain/direct-supervisor";

const emails = new Set(["dual@pusan.ac.kr"]);
const admin = { role: "ADMIN", email: "dual@pusan.ac.kr" };

describe("directSupervisorIds", () => {
  it("교수 담당자는 늘 지도교수다", () => {
    expect(directSupervisorIds({ authorId: "s", managerId: "p", manager: { role: "PROFESSOR", email: "p@x" } }, emails)).toEqual(["p"]);
  });
  it("교수 권한 관리자도 승인만 한 프로젝트는 빠진다", () => {
    expect(directSupervisorIds({ authorId: "s", managerId: "a", manager: admin, approvalRequests: [] }, emails)).toEqual([]);
  });
  it("교수 권한 관리자가 등록했거나 검토 교수로 고른 프로젝트는 지도한다", () => {
    expect(directSupervisorIds({ authorId: "a", managerId: "a", manager: admin }, emails)).toEqual(["a"]);
    expect(directSupervisorIds({ authorId: "s", managerId: "a", manager: admin, approvalRequests: [{ requestedProfessorId: "a" }] }, emails)).toEqual(["a"]);
  });
  it("교수 권한 없는 관리자는 직접 등록해도 지도교수가 아니다", () => {
    expect(directSupervisorIds({ authorId: "a", managerId: "a", manager: { role: "ADMIN", email: "other@x" } }, emails)).toEqual([]);
  });
});
