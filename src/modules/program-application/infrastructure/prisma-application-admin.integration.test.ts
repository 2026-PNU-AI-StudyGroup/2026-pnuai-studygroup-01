// @vitest-environment node
import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";

const runIntegration = process.env.PROGRAM_APPLICATION_INTEGRATION_TEST === "true" ? it : it.skip;

describe("신청서 질문 저장 PostgreSQL", () => {
  let prisma: PrismaClient | undefined;

  beforeAll(async () => {
    if (!process.env.PROGRAM_APPLICATION_INTEGRATION_TEST) return;
    ({ prisma } = await import("@/shared/infrastructure/database/prisma"));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  async function createProgram(client: PrismaClient, name: string) {
    const id = randomUUID();
    const start = new Date();
    const end = new Date(start.getTime() + 86_400_000);
    await client.projectProgram.create({
      data: {
        id, name, category: "질문 이미지 검증",
        recruitmentStartsAt: start, recruitmentEndsAt: end, startsAt: start, endsAt: end,
        projectRegistrationStartsAt: start, projectRegistrationEndsAt: end, executionStartsAt: start, executionEndsAt: end,
      },
    });
    return id;
  }

  runIntegration("다른 프로그램에서 가져온 질문 이미지는 복사해 두어 원본을 지워도 남는다", async () => {
    const client = prisma!;
    const { saveApplicationQuestions } = await import("./prisma-application-admin");
    const sourceId = await createProgram(client, `원본 ${randomUUID().slice(0, 8)}`);
    const targetId = await createProgram(client, `가져온 쪽 ${randomUUID().slice(0, 8)}`);
    try {
      const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
      const sourceImage = await client.programApplicationImage.create({ data: { programId: sourceId, contentType: "image/png", bytes: png } });
      const ownImage = await client.programApplicationImage.create({ data: { programId: targetId, contentType: "image/png", bytes: png } });
      const fields = [
        { id: "q1", label: "가져온 질문", type: "TEXT", scope: "TEAM", required: false, imageId: sourceImage.id },
        { id: "q2", label: "직접 올린 질문", type: "TEXT", scope: "TEAM", required: false, imageId: ownImage.id },
      ];

      expect(await saveApplicationQuestions(client, targetId, { fields, consents: [] } as never)).toBe(true);
      await client.projectProgram.delete({ where: { id: sourceId } });

      const saved = await client.projectProgram.findUniqueOrThrow({ where: { id: targetId }, select: { applicationFields: true } });
      const [imported, own] = saved.applicationFields as Array<{ imageId: string }>;
      expect(imported.imageId).not.toBe(sourceImage.id);
      expect(own.imageId).toBe(ownImage.id);
      const copy = await client.programApplicationImage.findUniqueOrThrow({ where: { id: imported.imageId } });
      expect(copy.programId).toBe(targetId);
      expect(Buffer.from(copy.bytes)).toEqual(png);
    } finally {
      await client.projectProgram.deleteMany({ where: { id: { in: [sourceId, targetId] } } });
    }
  });
});
