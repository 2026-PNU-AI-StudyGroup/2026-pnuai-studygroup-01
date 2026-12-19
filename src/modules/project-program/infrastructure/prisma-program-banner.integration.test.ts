import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { setProgramBanner } from "@/modules/project-program/infrastructure/prisma-program-banner";

const runIntegration = process.env.PROJECT_PROGRAM_INTEGRATION_TEST === "true" ? it : it.skip;

describe("프로그램 배너 PostgreSQL", () => {
  let prisma: PrismaClient | undefined;

  beforeAll(async () => {
    if (!process.env.PROJECT_PROGRAM_INTEGRATION_TEST) return;
    ({ prisma } = await import("@/shared/infrastructure/database/prisma"));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  runIntegration("바꾸거나 지우면 예전 파일 행이 지워지고, 다른 프로그램 파일은 붙지 않는다", async () => {
    const client = prisma;
    if (!client) throw new Error("DATABASE_URL 환경변수가 필요합니다.");

    const suffix = randomUUID().slice(0, 8);
    const adminId = `admin-${suffix}`;
    const programId = randomUUID();
    const otherProgramId = randomUUID();
    const past = new Date(Date.now() - 86_400_000);
    const future = new Date(Date.now() + 86_400_000);

    const readyBanner = (id: string, program: string) => client.storedFile.create({
      data: {
        id,
        ownerId: adminId,
        purpose: "PROGRAM_BANNER",
        consumer: "PROGRAM_BANNER",
        status: "READY",
        objectKey: `programs/${program}/banners/${adminId}/files/${id}`,
        uploadObjectKey: `staging/programs/${program}/banners/${adminId}/${id}`,
        originalName: "banner.png",
        contentType: "image/png",
        size: 3,
        sha256: "a".repeat(64),
        expiresAt: future,
        cleanupAfter: new Date(future.getTime() + 2 * 86_400_000),
        readyAt: past,
      },
    });

    const cleanup = async () => {
      await client.projectProgram.deleteMany({ where: { id: { in: [programId, otherProgramId] } } });
      await client.storedFile.deleteMany({ where: { ownerId: adminId } });
      await client.user.deleteMany({ where: { id: adminId } });
    };

    await cleanup();
    try {
      await client.user.create({
        data: { id: adminId, name: "배너 검증 관리자", email: `admin-${suffix}@pusan.ac.kr`, role: "ADMIN" },
      });
      const base = {
        category: "배너 검증",
        recruitmentStartsAt: past,
        recruitmentEndsAt: future,
        startsAt: past,
        endsAt: future,
        projectRegistrationStartsAt: past,
        projectRegistrationEndsAt: future,
        executionStartsAt: past,
        executionEndsAt: future,
      };
      await client.projectProgram.createMany({
        data: [
          { id: programId, name: `배너 검증 ${suffix}`, ...base },
          { id: otherProgramId, name: `배너 검증 다른 ${suffix}`, ...base },
        ],
      });
      const fileA = randomUUID();
      const fileB = randomUUID();
      const foreign = randomUUID();
      await readyBanner(fileA, programId);
      await readyBanner(fileB, programId);
      await readyBanner(foreign, otherProgramId);

      await expect(setProgramBanner(client, programId, { fileId: fileA, ownerId: adminId })).resolves.toBe(true);
      await expect(setProgramBanner(client, programId, { fileId: foreign, ownerId: adminId })).resolves.toBe(false);

      await expect(setProgramBanner(client, programId, { fileId: fileB, ownerId: adminId })).resolves.toBe(true);
      expect(await client.storedFile.findUnique({ where: { id: fileA } })).toBeNull();
      expect((await client.projectProgram.findUniqueOrThrow({ where: { id: programId } })).bannerFileId).toBe(fileB);

      await expect(setProgramBanner(client, programId, { fileId: null, ownerId: adminId })).resolves.toBe(true);
      expect(await client.storedFile.findUnique({ where: { id: fileB } })).toBeNull();
      expect((await client.projectProgram.findUniqueOrThrow({ where: { id: programId } })).bannerFileId).toBeNull();
    } finally {
      await cleanup();
    }
  });
});
