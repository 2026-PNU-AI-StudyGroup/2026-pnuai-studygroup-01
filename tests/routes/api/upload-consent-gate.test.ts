import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, getCurrentActor, create } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  getCurrentActor: vi.fn(),
  create: vi.fn(),
}));

vi.mock("@/modules/identity/infrastructure/current-actor", () => ({ getCurrentActor }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: { user: { findUnique } } }));
vi.mock("@/app/api/uploads/_lib/upload-service", () => ({ uploadService: () => ({ create }) }));

import { POST } from "@/app/api/uploads/presign/route";

describe("업로드 준비 API 동의 검사", () => {
  beforeEach(() => {
    findUnique.mockReset();
    create.mockReset();
    getCurrentActor.mockResolvedValue({ id: "student-1", role: "STUDENT", name: "김학생", email: "s@pusan.ac.kr", image: null });
  });

  it("개인정보 수집에 동의하지 않은 계정의 업로드를 403 으로 막는다", async () => {
    findUnique.mockResolvedValue({ privacyConsentAt: null, onboardingRequired: false, onboardingCompletedAt: null });

    const response = await POST(new Request("http://localhost/api/uploads/presign", { method: "POST", body: "{}" }));

    expect(response.status).toBe(403);
    expect(create).not.toHaveBeenCalled();
  });
});
