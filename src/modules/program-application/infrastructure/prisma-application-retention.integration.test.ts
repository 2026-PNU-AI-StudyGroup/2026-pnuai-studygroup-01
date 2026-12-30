// @vitest-environment node
import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";

const runIntegration = process.env.PROGRAM_APPLICATION_INTEGRATION_TEST === "true" ? it : it.skip;
const DAY = 86_400_000;

describe("신청서 보관과 탈퇴 PostgreSQL", () => {
  let prisma: PrismaClient | undefined;

  beforeAll(async () => {
    if (!process.env.PROGRAM_APPLICATION_INTEGRATION_TEST) return;
    ({ prisma } = await import("@/shared/infrastructure/database/prisma"));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  async function setup(client: PrismaClient, endsAt: Date) {
    const suffix = randomUUID().slice(0, 8);
    const ids = ["a", "b", "c"].map((key) => `keep-${key}-${suffix}`);
    const programId = randomUUID();
    const past = new Date(endsAt.getTime() - 30 * DAY);
    await client.user.createMany({ data: ids.map((id, index) => ({ id, name: `보관 ${index}`, email: `${id}@pusan.ac.kr`, role: "STUDENT" as const })) });
    await client.projectProgram.create({
      data: {
        id: programId, name: `보관 검증 ${suffix}`, category: "보관 검증",
        recruitmentStartsAt: past, recruitmentEndsAt: endsAt, startsAt: past, endsAt,
        projectRegistrationStartsAt: past, projectRegistrationEndsAt: endsAt, executionStartsAt: past, executionEndsAt: endsAt,
      },
    });
    const cleanup = async () => {
      await client.projectProgram.deleteMany({ where: { id: programId } });
      await client.user.deleteMany({ where: { id: { in: ids } } });
    };
    return { ids, programId, cleanup };
  }

  runIntegration("탈퇴하면 낸 신청서는 남기고, 쓰다 만 것은 정리한다", async () => {
    const client = prisma!;
    const { withdrawFromApplications } = await import("./prisma-application-retention");
    const { ids, programId, cleanup } = await setup(client, new Date(Date.now() + 30 * DAY));
    try {
      const signedAt = new Date();
      const png = Buffer.from([137, 80, 78, 71]);
      // 가 가 대표인 제출 완료 개인 신청서
      const submitted = await client.programApplicationEntry.create({ data: { programId, kind: "INDIVIDUAL", leaderId: ids[0], status: "SUBMITTED", submittedAt: signedAt, snapshot: { programName: "x", signedAt: signedAt.toISOString(), definition: {}, memberNames: [] }, members: { create: { userId: ids[0], role: "LEADER", invite: "ACCEPTED", signaturePng: png, signedAt, contentHash: "a".repeat(64) } } } });
      // 나 가 대표인 쓰다 만 팀 신청서, 가 는 팀원으로 서명함, 다 는 서명함
      const team = await client.programApplicationEntry.create({ data: { programId, kind: "TEAM", leaderId: ids[1], status: "AWAITING_SIGNATURES", snapshot: { programName: "x", signedAt: signedAt.toISOString(), definition: {}, memberNames: [] }, members: { create: [
        { userId: ids[1], role: "LEADER", invite: "ACCEPTED", signaturePng: png, signedAt, contentHash: "b".repeat(64) },
        { userId: ids[2], role: "MEMBER", invite: "ACCEPTED", signaturePng: png, signedAt, contentHash: "c".repeat(64) },
      ] } } });
      // 다 가 대표인 작성 중 신청서
      const draft = await client.programApplicationEntry.create({ data: { programId, kind: "TEAM", leaderId: ids[2], members: { create: { userId: ids[2], role: "LEADER", invite: "ACCEPTED" } } } });

      // 다 가 탈퇴: 자기가 대표인 작성 중 신청서는 지우고(인적 사항이 남지 않게), 팀원으로 있던 신청서에서는 빠지고 남은 서명은 무효.
      await client.$transaction((transaction) => withdrawFromApplications(transaction, ids[2]));
      expect(await client.programApplicationEntry.findUnique({ where: { id: draft.id } })).toBeNull();
      const teamAfter = await client.programApplicationEntry.findUniqueOrThrow({ where: { id: team.id }, include: { members: true } });
      expect(teamAfter.status).toBe("DRAFT");
      expect(teamAfter.snapshot).toBeNull();
      expect(teamAfter.members.map(({ userId }) => userId)).toEqual([ids[1]]);
      expect(teamAfter.members[0].signedAt).toBeNull();

      // 가 가 탈퇴: 낸 신청서는 서명까지 그대로.
      await client.$transaction((transaction) => withdrawFromApplications(transaction, ids[0]));
      const kept = await client.programApplicationEntry.findUniqueOrThrow({ where: { id: submitted.id }, include: { members: true } });
      expect(kept.status).toBe("SUBMITTED");
      expect(kept.members[0].signaturePng).not.toBeNull();
    } finally {
      await cleanup();
    }
  });

  runIntegration("프로그램이 끝나고 1년이 지난 신청서만 지운다", async () => {
    const client = prisma!;
    const { purgeExpiredApplications } = await import("./prisma-application-retention");
    const now = new Date();
    const old = await setup(client, new Date(now.getTime() - 366 * DAY));
    const recent = await setup(client, new Date(now.getTime() - 300 * DAY));
    try {
      const make = (programId: string, leaderId: string) => client.programApplicationEntry.create({ data: { programId, kind: "INDIVIDUAL", leaderId, status: "SUBMITTED", members: { create: { userId: leaderId, role: "LEADER", invite: "ACCEPTED" } } } });
      const gone = await make(old.programId, old.ids[0]);
      const stays = await make(recent.programId, recent.ids[0]);
      expect(await purgeExpiredApplications(client, now)).toBeGreaterThanOrEqual(1);
      expect(await client.programApplicationEntry.findUnique({ where: { id: gone.id } })).toBeNull();
      expect(await client.programApplicationMember.count({ where: { entryId: gone.id } })).toBe(0);
      expect(await client.programApplicationEntry.findUnique({ where: { id: stays.id } })).not.toBeNull();
    } finally {
      await old.cleanup();
      await recent.cleanup();
    }
  });

  runIntegration("마감 30일이 지나면 제출하지 않은 신청서만 지운다", async () => {
    const client = prisma!;
    const { purgeExpiredApplications } = await import("./prisma-application-retention");
    const now = new Date();
    const closed = await setup(client, new Date(now.getTime() + 60 * DAY));
    const open = await setup(client, new Date(now.getTime() + 60 * DAY));
    try {
      await client.projectProgram.update({ where: { id: closed.programId }, data: { applicationFormEnabled: true, applicationFormEndsAt: new Date(now.getTime() - 31 * DAY) } });
      await client.projectProgram.update({ where: { id: open.programId }, data: { applicationFormEnabled: true, applicationFormEndsAt: new Date(now.getTime() - 29 * DAY) } });
      const make = (programId: string, leaderId: string, status: "DRAFT" | "SUBMITTED" | "CANCELED" | "AWAITING_SIGNATURES") => client.programApplicationEntry.create({ data: { programId, kind: "INDIVIDUAL", leaderId, status, members: { create: { userId: leaderId, role: "LEADER", invite: "ACCEPTED" } } } });
      const draft = await make(closed.programId, closed.ids[0], "DRAFT");
      const awaiting = await make(closed.programId, closed.ids[1], "AWAITING_SIGNATURES");
      const submitted = await make(closed.programId, closed.ids[2], "SUBMITTED");
      const recentDraft = await make(open.programId, open.ids[0], "DRAFT");
      expect(await purgeExpiredApplications(client, now)).toBeGreaterThanOrEqual(2);
      expect(await client.programApplicationEntry.findUnique({ where: { id: draft.id } })).toBeNull();
      expect(await client.programApplicationEntry.findUnique({ where: { id: awaiting.id } })).toBeNull();
      expect(await client.programApplicationMember.count({ where: { entryId: draft.id } })).toBe(0);
      expect(await client.programApplicationEntry.findUnique({ where: { id: submitted.id } })).not.toBeNull();
      expect(await client.programApplicationEntry.findUnique({ where: { id: recentDraft.id } })).not.toBeNull();
    } finally {
      await closed.cleanup();
      await open.cleanup();
    }
  });
});
