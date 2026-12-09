import { describe, expect, it } from "vitest";

import type { McpProjectReader } from "@/modules/ai-access/application/mcp-projects";
import { McpReviewService, type McpReviewPort } from "@/modules/ai-access/application/mcp-review";
import type { McpTeamWorkPort } from "@/modules/ai-access/application/mcp-team-work";
import type { McpProjectRecord } from "@/modules/ai-access/domain/mcp-project-view";
import type { ProfessorTopicApplicationSummary } from "@/modules/topic-application/application/topic-application-ports";

const professor = { id: "prof", role: "PROFESSOR" as const };
const record = { projectId: "p1", teamId: "t1", title: "팀", reports: [{ submittedVersions: 2 }] } as McpProjectRecord;
const version = (id: string, number: number, decided: boolean) => ({
  id, version: number, fileId: `f${number}`, fileName: "a.pdf", description: "", submittedAt: new Date(`2026-12-0${number}T00:00:00Z`), submitterName: "가",
  ...(decided ? { decision: { decision: "APPROVED" as const, comment: "", decidedAt: new Date(), reviewerName: "교수" } } : {}),
});

function setup() {
  const calls: unknown[][] = [];
  const reader: McpProjectReader = { findActiveUser: async () => professor, listAccessibleProjects: async () => [record] };
  const teamWork = {
    reports: async () => ({
      reports: [
        { id: "r1", title: "중간", dueAt: new Date(), required: true, submissionEnabled: true, position: 0, feedback: [], versions: [version("v1", 1, true), version("v2", 2, false)] },
        { id: "r2", title: "최종", dueAt: new Date(), required: true, submissionEnabled: true, position: 1, feedback: [], versions: [version("v3", 1, true)] },
      ],
      artifacts: [],
    }),
  } as unknown as McpTeamWorkPort;
  const port: McpReviewPort = {
    listApplications: async () => [
      { id: "a1", topicId: "on", topicTitle: "켜짐", status: "PENDING", studentName: "가", applicationKind: "INDIVIDUAL", teamMemberCount: 1, createdAt: new Date() },
      { id: "a2", topicId: "off", topicTitle: "꺼짐", status: "PENDING", studentName: "나", applicationKind: "INDIVIDUAL", teamMemberCount: 1, createdAt: new Date() },
    ],
    getApplication: async (_actor, id) => ({ id, topicId: id === "a1" ? "on" : "off", topicTitle: "주제", status: "PENDING", studentName: "가", studentEmail: "a@pusan.ac.kr", teamMembers: [], answers: [], skills: [], createdAt: new Date() } as unknown as ProfessorTopicApplicationSummary),
    decideApplication: async (_actor, id, accept, comment) => { calls.push(["app", id, accept, comment]); },
    aiEnabledTopicIds: async (ids) => new Set(ids.filter((id) => id === "on")),
    decideReport: async (_actor, input) => { calls.push(["report", input]); },
  };
  return { service: new McpReviewService(reader, teamWork, port, "https://aipms.test"), calls };
}

describe("McpReviewService", () => {
  it("AI 연결이 꺼진 프로그램의 지원서는 보여 주지도 처리하지도 않고, 이메일은 넘기지 않는다", async () => {
    const { service, calls } = setup();
    expect((await service.listApplications(professor, "PENDING")).map((item) => item.applicationId)).toEqual(["a1"]);
    expect(JSON.stringify(await service.getApplication(professor, "a1"))).not.toContain("pusan.ac.kr");
    await expect(service.decideApplication(professor, { applicationId: "a2", decision: "ACCEPT", comment: "" })).rejects.toThrow("AI 연결");
    expect(await service.decideApplication(professor, { applicationId: "a1", decision: "REJECT", comment: "정원" })).toMatchObject({ after: "REJECTED" });
    expect(calls).toEqual([["app", "a1", false, "정원"]]);
  });

  it("승인 대기 목록에는 마지막 버전이 아직 결정되지 않은 보고서만 들어간다", async () => {
    const { service } = setup();
    expect((await service.reviewQueue(professor)).map((item) => item.reportVersionId)).toEqual(["v2"]);
  });

  it("수정 요청은 의견이 있어야 하고, 담당 프로젝트 밖의 버전은 막는다", async () => {
    const { service, calls } = setup();
    await expect(service.decideReport(professor, { projectId: "p1", reportVersionId: "v2", decision: "REVISION_REQUESTED", comment: " " })).rejects.toThrow("의견");
    await expect(service.decideReport(professor, { projectId: "p1", reportVersionId: "zz", decision: "APPROVED", comment: "" })).rejects.toThrow("list_review_queue");
    await service.decideReport(professor, { projectId: "p1", reportVersionId: "v2", decision: "APPROVED", comment: "" });
    expect(calls).toEqual([["report", { reportVersionId: "v2", decision: "APPROVED", comment: "" }]]);
  });
});
