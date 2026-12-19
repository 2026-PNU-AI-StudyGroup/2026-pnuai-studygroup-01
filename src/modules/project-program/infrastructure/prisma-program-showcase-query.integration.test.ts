import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { loadProgramShowcase } from "@/modules/project-program/infrastructure/prisma-program-showcase-query";

const runIntegration = process.env.PROJECT_PROGRAM_INTEGRATION_TEST === "true" ? it : it.skip;

describe("loadProgramShowcase PostgreSQL", () => {
  let prisma: PrismaClient | undefined;

  beforeAll(async () => {
    if (!process.env.PROJECT_PROGRAM_INTEGRATION_TEST) return;
    ({ prisma } = await import("@/shared/infrastructure/database/prisma"));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  runIntegration("학생·관리자·심사위원이 보는 범위와 내 프로그램", async () => {
    const client = prisma;
    if (!client) throw new Error("DATABASE_URL 환경변수가 필요합니다.");

    const suffix = randomUUID().slice(0, 8);
    const studentId = `stu-${suffix}`;
    const adminId = `adm-${suffix}`;
    const profId = `prof-${suffix}`;
    const authorId = `aut-${suffix}`;
    const [p1, p2, p3, p4] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    const topics = { p1: randomUUID(), p3: randomUUID(), p4: randomUUID() };
    const teams = { p1: randomUUID(), p3: randomUUID(), p4: randomUUID() };
    const past = new Date(Date.now() - 86_400_000);
    const future = new Date(Date.now() + 86_400_000);
    const programIds: string[] = [p1, p2, p3, p4];

    const cleanup = async () => {
      await client.programApplication.deleteMany({ where: { programId: { in: programIds } } });
      await client.projectTeamMembership.deleteMany({ where: { userId: studentId } });
      await client.projectTeam.deleteMany({ where: { id: { in: Object.values(teams) } } });
      await client.topic.deleteMany({ where: { programId: { in: programIds } } });
      await client.programJudge.deleteMany({ where: { programId: { in: programIds } } });
      await client.programManager.deleteMany({ where: { programId: { in: programIds } } });
      await client.projectProgram.deleteMany({ where: { id: { in: programIds } } });
      await client.storedFile.deleteMany({ where: { ownerId: studentId } });
      await client.user.deleteMany({ where: { id: { in: [studentId, adminId, profId, authorId] } } });
    };

    await cleanup();
    try {
      await client.user.createMany({
        data: [
          { id: studentId, name: "첫화면 학생", email: `stu-${suffix}@pusan.ac.kr`, role: "STUDENT" },
          { id: adminId, name: "첫화면 관리자", email: `adm-${suffix}@pusan.ac.kr`, role: "ADMIN" },
          { id: profId, name: "첫화면 교수", email: `prof-${suffix}@pusan.ac.kr`, role: "PROFESSOR" },
          { id: authorId, name: "첫화면 작성자", email: `aut-${suffix}@pusan.ac.kr`, role: "PROFESSOR" },
        ],
      });
      const base = {
        category: `첫화면 ${suffix}`,
        startsAt: past,
        endsAt: future,
        projectRegistrationStartsAt: past,
        projectRegistrationEndsAt: future,
        recruitmentStartsAt: past,
        recruitmentEndsAt: future,
        executionStartsAt: past,
        executionEndsAt: future,
      };
      await client.projectProgram.createMany({
        data: [
          { id: p1, name: `P1 ${suffix}`, isPublic: true, ...base },
          { id: p2, name: `P2 ${suffix}`, isPublic: true, ...base },
          { id: p3, name: `P3 ${suffix}`, isPublic: false, ...base },
          { id: p4, name: `P4 ${suffix}`, isPublic: true, ...base },
        ],
      });
      for (const [key, programId] of [["p1", p1], ["p3", p3], ["p4", p4]] as const) {
        await client.topic.create({
          data: {
            id: topics[key], programId, authorId, title: `주제 ${key}`, description: "d",
            capacity: 4, status: "ACTIVE", publishedAt: past,
            projectTeam: { create: { id: teams[key], name: `팀 ${key}` } },
          },
        });
      }
      await client.projectTeamMembership.createMany({
        data: [
          { projectTeamId: teams.p1, userId: studentId },
          { projectTeamId: teams.p3, userId: studentId },
          { projectTeamId: teams.p4, userId: studentId, endedAt: past, endReason: "LEFT" },
        ],
      });
      const file = await client.storedFile.create({
        data: {
          ownerId: studentId, purpose: "APPLICATION_FORM", consumer: "APPLICATION_FORM", originalName: "a.pdf",
          contentType: "application/pdf", size: 1, objectKey: `showcase-${suffix}`,
          uploadObjectKey: `staging/showcase-up-${suffix}`, sha256: "0".repeat(64), status: "READY", readyAt: past,
          expiresAt: future, cleanupAfter: new Date(future.getTime() + 2 * 86_400_000),
        },
      });
      await client.programApplication.create({ data: { programId: p2, userId: studentId, fileId: file.id } });
      await client.programManager.create({ data: { programId: p3, userId: adminId } });
      await client.programJudge.create({ data: { programId: p1, userId: profId, assignedById: adminId } });

      const mine = (ids: string[]) => ids.filter((id) => programIds.includes(id)).sort();

      const student = await loadProgramShowcase(client, { id: studentId, role: "STUDENT" });
      expect(mine(student.programs.map((p) => p.id))).toEqual([p1, p2, p4].sort());
      expect(mine([...student.myProgramIds])).toEqual([p1, p2].sort());

      const admin = await loadProgramShowcase(client, { id: adminId, role: "ADMIN" });
      expect(mine(admin.programs.map((p) => p.id))).toEqual([p1, p2, p3, p4].sort());
      expect(mine([...admin.myProgramIds])).toEqual([p3]);

      const prof = await loadProgramShowcase(client, { id: profId, role: "PROFESSOR" });
      expect(mine([...prof.myProgramIds])).toEqual([p1]);
    } finally {
      await cleanup();
    }
  });
});
