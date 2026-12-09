import { describe, expect, it, vi } from "vitest";

import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { ArtifactManagementService, ReportOperationNotAllowedError } from "@/modules/report/application/manage-reports";
import type { ArtifactWriter } from "@/modules/report/application/report-ports";
import { InvalidTeamProjectInfoError } from "@/modules/team/domain/team-project-info-policy";

const actor = { id: "student-1", role: "STUDENT" } as CurrentActor;

function service(allowed = true) {
  const setServiceUrl = vi.fn(async () => allowed);
  return { setServiceUrl, value: new ArtifactManagementService({ setServiceUrl } as unknown as ArtifactWriter) };
}

describe("서비스 링크 저장", () => {
  it("http, https 주소만 받고 비우면 지운다", async () => {
    const { setServiceUrl, value } = service();
    await value.setServiceUrl(actor, { teamId: "team-1", serviceUrl: " https://indoor.example.com " });
    expect(setServiceUrl).toHaveBeenLastCalledWith(expect.objectContaining({ teamId: "team-1", serviceUrl: "https://indoor.example.com/" }));
    await value.setServiceUrl(actor, { teamId: "team-1", serviceUrl: "  " });
    expect(setServiceUrl).toHaveBeenLastCalledWith(expect.objectContaining({ serviceUrl: null }));
    await expect(value.setServiceUrl(actor, { teamId: "team-1", serviceUrl: "javascript:alert(1)" })).rejects.toBeInstanceOf(InvalidTeamProjectInfoError);
    await expect(value.setServiceUrl(actor, { teamId: "team-1", serviceUrl: "indoor.example.com" })).rejects.toBeInstanceOf(InvalidTeamProjectInfoError);
  });

  it("결과물 권한이 없으면 거절한다", async () => {
    await expect(service(false).value.setServiceUrl(actor, { teamId: "team-1", serviceUrl: "https://a.example.com" })).rejects.toBeInstanceOf(ReportOperationNotAllowedError);
  });
});
