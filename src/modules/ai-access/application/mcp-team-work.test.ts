import { describe, expect, it } from "vitest";

import { McpProjectNotFoundError, type McpProjectReader } from "@/modules/ai-access/application/mcp-projects";
import { McpTeamWorkService, type McpTeamWorkPort } from "@/modules/ai-access/application/mcp-team-work";
import type { McpProjectRecord } from "@/modules/ai-access/domain/mcp-project-view";
import type { TeamWorkspace } from "@/modules/team/application/team-workspace-ports";

const student = { id: "student", role: "STUDENT" as const };
const record = { projectId: "p1", teamId: "t1" } as McpProjectRecord;

function setup() {
  const calls: unknown[][] = [];
  const reader: McpProjectReader = { findActiveUser: async () => student, listAccessibleProjects: async () => [record] };
  const port = {
    reports: async () => ({ reports: [{ id: "r1", title: "중간", dueAt: new Date("2026-12-20T00:00:00Z"), required: true, submissionEnabled: true, position: 0, versions: [], feedback: [] }], artifacts: [] }),
    submitReport: async (_actor, input) => { calls.push(["submit", input]); return { version: 2 }; },
    addReportFeedback: async (_actor, input) => { calls.push(["feedback", input]); },
    workspace: async () => ({
      name: "팀",
      professorName: "교수",
      members: [{ id: "u1", name: "가", role: "LEADER", email: "a@pusan.ac.kr", phoneNumber: "010" }],
      tasks: [{ id: "k1", title: "발표", dueAt: new Date("2026-12-20T00:00:00Z"), status: "TODO", completedAt: null, assignees: [] }],
      discussionPosts: [],
    }) as unknown as TeamWorkspace,
    createTask: async (_actor, input) => { calls.push(["task", input]); return { id: "k2" }; },
    setTaskDone: async (_actor, taskId, done) => { calls.push(["done", taskId, done]); },
    postDiscussion: async () => ({ id: "d1" }),
    notifications: async () => [{ title: "피드백", body: "", href: "/projects/p1/reports", readAt: null, createdAt: new Date("2026-12-01T00:00:00Z") }],
  } satisfies McpTeamWorkPort;
  return { service: new McpTeamWorkService(reader, port, "https://aipms.test"), calls };
}

describe("McpTeamWorkService", () => {
  it("보고서를 낼 때 팀 id 로 넘기고, 다른 프로젝트 보고서는 막는다", async () => {
    const { service, calls } = setup();
    const result = await service.submitReport(student, { projectId: "p1", reportId: "r1", uploadId: "up", description: "" });
    expect(result.version).toBe(2);
    expect(calls).toEqual([["submit", { teamId: "t1", reportId: "r1", uploadId: "up", description: "" }]]);
    await expect(service.submitReport(student, { projectId: "p1", reportId: "other", uploadId: "up", description: "" })).rejects.toThrow("get_reports");
    await expect(service.submitReport(student, { projectId: "nope", reportId: "r1", uploadId: "up", description: "" })).rejects.toBeInstanceOf(McpProjectNotFoundError);
  });

  it("팀 정보에서 연락처를 빼고, 남의 할 일은 바꾸지 않는다", async () => {
    const { service, calls } = setup();
    const team = await service.getTeam(student, "p1");
    expect(team.members).toEqual([{ userId: "u1", name: "가", role: "LEADER" }]);
    expect(JSON.stringify(team)).not.toContain("pusan.ac.kr");
    expect(await service.setTaskDone(student, { projectId: "p1", taskId: "k1", done: true })).toMatchObject({ before: "TODO", after: "DONE" });
    await expect(service.setTaskDone(student, { projectId: "p1", taskId: "x", done: true })).rejects.toThrow("get_team");
    expect(calls).toEqual([["done", "k1", true]]);
  });

  it("마감일이 날짜가 아니면 할 일을 만들지 않고, 알림 주소는 절대 주소로 준다", async () => {
    const { service, calls } = setup();
    await expect(service.addTask(student, { projectId: "p1", title: "a", dueAt: "내일" })).rejects.toThrow("ISO");
    expect(calls).toEqual([]);
    expect((await service.notifications(student))[0]).toMatchObject({ url: "https://aipms.test/projects/p1/reports", read: false });
  });
});
