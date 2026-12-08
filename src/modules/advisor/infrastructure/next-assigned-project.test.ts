import { describe, expect, it } from "vitest";

import { nextAssignedProject } from "@/modules/advisor/infrastructure/prisma-advisor-workspace-query";

const projects = ["a", "b", "c"].map((id) => ({ id, team: { id: `team-${id}` } }));
const progress = (scored: Record<string, number>) => new Map(projects.map(({ team }) => [team.id, { rubrics: 1, scored: scored[team.id] ?? 1 }]));

describe("nextAssignedProject", () => {
  it("뒤쪽에서 채점이 남은 프로젝트를 먼저, 끝에 닿으면 앞으로 돌아간다", () => {
    expect(nextAssignedProject(projects, "b", progress({ "team-a": 0 }))).toEqual({ project: projects[0], unscored: true });
  });

  it("다 채점했으면 그냥 다음 프로젝트, 마지막이면 없음", () => {
    expect(nextAssignedProject(projects, "a", progress({}))).toEqual({ project: projects[1], unscored: false });
    expect(nextAssignedProject(projects, "c", progress({}))).toBeNull();
  });
});
