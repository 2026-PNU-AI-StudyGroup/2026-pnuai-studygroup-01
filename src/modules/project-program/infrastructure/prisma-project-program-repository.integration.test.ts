import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { PrismaProjectProgramRepository } from "@/modules/project-program/infrastructure/prisma-project-program-repository";

const runIntegration = process.env.PROJECT_PROGRAM_INTEGRATION_TEST === "true" ? it : it.skip;

describe("PrismaProjectProgramRepository 투표 정책 변경 PostgreSQL", () => {
  let prisma: PrismaClient | undefined;

  beforeAll(async () => {
    if (!process.env.PROJECT_PROGRAM_INTEGRATION_TEST) return;
    ({ prisma } = await import("@/shared/infrastructure/database/prisma"));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  runIntegration("한도를 올려도 이미 던진 표를 지우지 않는다", async () => {
    const client = prisma;
    if (!client) throw new Error("DATABASE_URL 환경변수가 필요합니다.");

    const suffix = randomUUID().slice(0, 8);
    const adminId = `admin-${suffix}`;
    const voterId = `voter-${suffix}`;
    const authorId = `author-${suffix}`;
    const programId = randomUUID();
    const topicAId = randomUUID();
    const topicBId = randomUUID();
    const past = new Date(Date.now() - 86_400_000);
    const future = new Date(Date.now() + 86_400_000);

    const cleanup = async () => {
      await client.projectVote.deleteMany({ where: { programId } });
      await client.topic.deleteMany({ where: { programId } });
      await client.programVotingPolicy.deleteMany({ where: { programId } });
      await client.projectProgram.deleteMany({ where: { id: programId } });
      await client.user.deleteMany({ where: { id: { in: [adminId, voterId, authorId] } } });
    };

    await cleanup();
    try {
      await client.user.createMany({
        data: [
          { id: adminId, name: "정책 검증 관리자", email: `admin-${suffix}@pusan.ac.kr`, role: "ADMIN" },
          { id: voterId, name: "정책 검증 투표자", email: `voter-${suffix}@pusan.ac.kr`, role: "STUDENT" },
          { id: authorId, name: "정책 검증 교수", email: `author-${suffix}@pusan.ac.kr`, role: "PROFESSOR" },
        ],
      });
      const base = {
        name: `정책 검증 프로그램 ${suffix}`,
        category: "정책 검증",
        startsAt: past,
        endsAt: future,
        projectRegistrationStartsAt: past,
        projectRegistrationEndsAt: future,
        recruitmentStartsAt: past,
        recruitmentEndsAt: future,
        executionStartsAt: past,
        executionEndsAt: future,
      };
      await client.projectProgram.create({
        data: {
          id: programId,
          ...base,
          isPublic: true,
          votingPolicy: { create: { startsAt: past, endsAt: future, voteLimit: 2, staffVoteLimit: 3 } },
          topics: {
            create: [
              { id: topicAId, authorId, title: "프로젝트 A", description: "A", capacity: 4, status: "ACTIVE", publishedAt: past },
              { id: topicBId, authorId, title: "프로젝트 B", description: "B", capacity: 4, status: "ACTIVE", publishedAt: past },
            ],
          },
        },
      });
      await client.projectVote.createMany({
        data: [topicAId, topicBId].map((topicId) => ({ programId, topicId, voterId, createdAt: new Date() })),
      });

      const repository = new PrismaProjectProgramRepository(client);
      const outcome = await repository.updateSettings(programId, {
        ...base,
        isPublic: true,
        votingPolicy: { startsAt: past, endsAt: future, voteLimit: 5, staffVoteLimit: 5, voteLimitScope: "PROGRAM", selfVotingAllowed: false, resultsVisibleDuringVoting: false, resultsVisibleAfterVoting: false },
      }, adminId);

      expect(outcome).toBe("UPDATED");
      expect(await client.projectVote.count({ where: { programId } })).toBe(2);
      expect((await client.programVotingPolicy.findUnique({ where: { programId } }))?.voteLimit).toBe(5);
    } finally {
      await cleanup();
    }
  }, 30_000);

  runIntegration("새 프로그램은 같은 대분류 최근 프로그램의 담당 관리자를 이어받는다", async () => {
    const client = prisma;
    if (!client) throw new Error("DATABASE_URL 환경변수가 필요합니다.");

    const suffix = randomUUID().slice(0, 8);
    const category = `담당 이어받기 ${suffix}`;
    const [activeId, suspendedId] = [`mgr-a-${suffix}`, `mgr-s-${suffix}`];
    const oldId = randomUUID();
    const recentId = randomUUID();
    let createdId: string | undefined;
    const day = 86_400_000;
    const at = (offset: number) => new Date(Date.now() + offset * day);
    const dates = (offset: number) => ({
      startsAt: at(offset), endsAt: at(offset + 30),
      projectRegistrationStartsAt: at(offset), projectRegistrationEndsAt: at(offset + 30),
      recruitmentStartsAt: at(offset), recruitmentEndsAt: at(offset + 30),
      executionStartsAt: at(offset), executionEndsAt: at(offset + 30),
    });

    const cleanup = async () => {
      await client.projectProgram.deleteMany({ where: { category } });
      await client.user.deleteMany({ where: { id: { in: [activeId, suspendedId] } } });
    };

    await cleanup();
    try {
      await client.user.createMany({
        data: [
          { id: activeId, name: "이어받기 담당", email: `${activeId}@pusan.ac.kr`, role: "ADMIN" },
          { id: suspendedId, name: "이어받기 정지", email: `${suspendedId}@pusan.ac.kr`, role: "ADMIN", accountStatus: "DISABLED" },
        ],
      });
      await client.projectProgram.create({ data: { id: oldId, name: `옛 회차 ${suffix}`, category, ...dates(-400), managers: { create: [{ userId: suspendedId, isPrimary: true }] } } });
      await client.projectProgram.create({ data: { id: recentId, name: `최근 회차 ${suffix}`, category, ...dates(-30), managers: { create: [{ userId: suspendedId, isPrimary: true }, { userId: activeId }] } } });

      const result = await new PrismaProjectProgramRepository(client).create({
        createdById: activeId,
        icon: "FOLDER",
        name: `새 회차 ${suffix}`,
        category,
        ...dates(300),
        advisorEnabled: false,
        studentProjectCreationEnabled: false,
        votingPolicy: null,
      });
      if (result === "DUPLICATE") throw new Error("중복");
      createdId = result;

      const managers = await client.programManager.findMany({ where: { programId: createdId }, select: { userId: true, isPrimary: true } });
      expect(managers).toEqual([{ userId: activeId, isPrimary: true }]);
    } finally {
      await cleanup();
    }
  });

  runIntegration("교수 권한 관리자가 직접 등록한 프로젝트에 넣은 표도 자기 표로 잡는다", async () => {
    const client = prisma;
    if (!client) throw new Error("DATABASE_URL 환경변수가 필요합니다.");

    const suffix = randomUUID().slice(0, 8);
    const profAdminId = `prof-admin-${suffix}`;
    const plainAdminId = `plain-admin-${suffix}`;
    const email = `${profAdminId}@pusan.ac.kr`;
    const programId = randomUUID();
    const ownTopicId = randomUUID();
    const past = new Date(Date.now() - 86_400_000);
    const future = new Date(Date.now() + 86_400_000);
    const base = {
      name: `자기 표 검증 ${suffix}`, category: "자기 표 검증", startsAt: past, endsAt: future,
      projectRegistrationStartsAt: past, projectRegistrationEndsAt: future, recruitmentStartsAt: past,
      recruitmentEndsAt: future, executionStartsAt: past, executionEndsAt: future,
    };
    const policy = { startsAt: past, endsAt: future, voteLimit: 3, staffVoteLimit: 3, voteLimitScope: "PROGRAM" as const, resultsVisibleDuringVoting: false, resultsVisibleAfterVoting: false };

    const cleanup = async () => {
      await client.projectVote.deleteMany({ where: { programId } });
      await client.topic.deleteMany({ where: { programId } });
      await client.programVotingPolicy.deleteMany({ where: { programId } });
      await client.projectProgram.deleteMany({ where: { id: programId } });
      await client.professorAllowlist.deleteMany({ where: { email } });
      await client.user.deleteMany({ where: { id: { in: [profAdminId, plainAdminId] } } });
    };

    await cleanup();
    try {
      await client.user.createMany({
        data: [
          { id: profAdminId, name: "교수 겸 관리자", email, role: "ADMIN" },
          { id: plainAdminId, name: "관리자", email: `${plainAdminId}@pusan.ac.kr`, role: "ADMIN" },
        ],
      });
      await client.professorAllowlist.create({ data: { email, createdById: plainAdminId } });
      await client.projectProgram.create({
        data: {
          id: programId, ...base, isPublic: true,
          votingPolicy: { create: { ...policy, selfVotingAllowed: true } },
          topics: { create: [{ id: ownTopicId, authorId: profAdminId, title: "직접 등록", description: "A", capacity: 4, status: "ACTIVE", publishedAt: past }] },
        },
      });
      await client.projectVote.create({ data: { programId, topicId: ownTopicId, voterId: profAdminId, createdAt: new Date() } });

      const outcome = await new PrismaProjectProgramRepository(client).updateSettings(programId, {
        ...base, isPublic: true, votingPolicy: { ...policy, selfVotingAllowed: false },
      }, plainAdminId);

      expect(outcome).toBe("SELF_VOTE_CONFLICT");
    } finally {
      await cleanup();
    }
  }, 30_000);
});
