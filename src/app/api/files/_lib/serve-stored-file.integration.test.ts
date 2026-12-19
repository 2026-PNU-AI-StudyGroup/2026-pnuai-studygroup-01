// @vitest-environment node
import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { setProgramBanner } from "@/modules/project-program/infrastructure/prisma-program-banner";

// server-only 패키지가 설치돼 있지 않아 이 모듈을 통째로 대체한다.
vi.mock("@/modules/announcement/infrastructure/announcement-audience", () => ({ resolveAnnouncementAudience: async () => ({}) }));

vi.mock("@/shared/infrastructure/object-storage/s3", () => ({
  objectStorageBucket: "test-bucket",
  s3: { send: async () => ({ Body: { transformToWebStream: () => new Blob(["png"]).stream() } }) },
}));

const runIntegration = process.env.PROJECT_PROGRAM_INTEGRATION_TEST === "true" ? it : it.skip;

describe("프로그램 배너 내려받기 PostgreSQL", () => {
  let prisma: PrismaClient | undefined;

  beforeAll(async () => {
    if (!process.env.PROJECT_PROGRAM_INTEGRATION_TEST) return;
    ({ prisma } = await import("@/shared/infrastructure/database/prisma"));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  runIntegration("관리자는 inline 으로 받고, 학생은 공개 프로그램 배너만 받는다", async () => {
    const client = prisma;
    if (!client) throw new Error("DATABASE_URL 환경변수가 필요합니다.");
    const { serveStoredFile } = await import("./serve-stored-file");

    const suffix = randomUUID().slice(0, 8);
    const adminId = `admin-${suffix}`;
    const studentId = `student-${suffix}`;
    const programId = randomUUID();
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
      await client.projectProgram.deleteMany({ where: { id: programId } });
      await client.storedFile.deleteMany({ where: { ownerId: adminId } });
      await client.user.deleteMany({ where: { id: { in: [adminId, studentId] } } });
    };

    await cleanup();
    try {
      await client.user.createMany({
        data: [
          { id: adminId, name: "배너 검증 관리자", email: `admin-${suffix}@pusan.ac.kr`, role: "ADMIN" },
          { id: studentId, name: "배너 검증 학생", email: `student-${suffix}@pusan.ac.kr`, role: "STUDENT" },
        ],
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
      await client.projectProgram.create({ data: { id: programId, name: `배너 검증 ${suffix}`, ...base } });
      const fileA = randomUUID();
      await readyBanner(fileA, programId);
      await expect(setProgramBanner(client, programId, { fileId: fileA, ownerId: adminId })).resolves.toBe(true);

      const admin = { id: adminId, role: "ADMIN" as const };
      const student = { id: studentId, role: "STUDENT" as const };
      const adminResponse = await serveStoredFile(fileA, admin);
      expect(adminResponse.status).toBe(200);
      expect(adminResponse.headers.get("Content-Disposition")).toMatch(/^inline;/);
      expect(adminResponse.headers.get("X-Content-Type-Options")).toBe("nosniff");
      expect(adminResponse.headers.get("Cache-Control")).toBe("private, max-age=86400");
      expect((await serveStoredFile(fileA, student)).status).toBe(404);
      await client.projectProgram.update({ where: { id: programId }, data: { isPublic: true } });
      expect((await serveStoredFile(fileA, student)).status).toBe(200);
    } finally {
      await cleanup();
    }
  });
});
