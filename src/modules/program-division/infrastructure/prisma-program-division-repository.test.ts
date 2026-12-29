import { describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { PrismaProgramDivisionRepository } from "@/modules/program-division/infrastructure/prisma-program-division-repository";

describe("PrismaProgramDivisionRepository.delete", () => {
  it("확인한 뒤 분과 전용 채점표 수가 달라졌으면 다시 확인을 받는다", async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: "program-1" }]),
      programDivision: {
        findUnique: vi.fn().mockResolvedValue({ id: "division-1", programId: "program-1", name: "창업", position: 0, _count: { topics: 0 } }),
        count: vi.fn().mockResolvedValue(2),
      },
      projectTeam: { findMany: vi.fn().mockResolvedValue([]) },
      rubricDefinition: { findMany: vi.fn().mockResolvedValue([{ id: "rubric-1" }]) },
      rubricScore: { findFirst: vi.fn().mockResolvedValue(null) },
      advisorEvaluation: { findFirst: vi.fn().mockResolvedValue(null) },
      projectVote: { count: vi.fn().mockResolvedValue(0) },
      programVotingPolicy: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    const client = { $transaction: (run: (value: typeof tx) => unknown) => run(tx) } as unknown as PrismaClient;

    await expect(new PrismaProgramDivisionRepository(client).delete("division-1", "admin-1", true, {
      projectCount: 0,
      voteCount: 0,
      rubricCount: 0,
      switchesVotingScope: false,
    })).resolves.toBe("CONFIRMATION_REQUIRED");
  });
});
