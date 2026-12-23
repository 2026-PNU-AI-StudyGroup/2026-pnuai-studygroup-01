// @vitest-environment node
import "dotenv/config";

import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";

const runIntegration = process.env.PROGRAM_APPLICATION_INTEGRATION_TEST === "true" ? it : it.skip;

// 1x1 PNG
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));

const definition = {
  fields: [
    { id: "item", label: "아이템명", type: "SHORT_TEXT", scope: "TEAM", required: true },
    { id: "status", label: "창업 여부", type: "SINGLE_CHOICE", scope: "PERSON", required: true, options: ["미창업", "창업"] },
  ],
  consents: [{ id: "c1", title: "수집", body: "「{프로그램명}」 동의", required: true }],
};

describe("화면 입력 신청서 PostgreSQL", () => {
  let prisma: PrismaClient | undefined;

  beforeAll(async () => {
    if (!process.env.PROGRAM_APPLICATION_INTEGRATION_TEST) return;
    ({ prisma } = await import("@/shared/infrastructure/database/prisma"));
  });

  afterAll(async () => {
    await prisma?.$disconnect();
  });

  async function setup(client: PrismaClient, endsAt: Date | null = new Date(Date.now() + 86_400_000)) {
    const suffix = randomUUID().slice(0, 8);
    const ids = ["a", "b", "c", "d"].map((key) => `apply-${key}-${suffix}`);
    const programId = randomUUID();
    const past = new Date(Date.now() - 86_400_000);
    const future = new Date(Date.now() + 86_400_000);
    await client.user.createMany({
      data: ids.map((id, index) => ({ id, name: `신청 ${index}`, email: `${id}@pusan.ac.kr`, role: "STUDENT" as const, department: "정보컴퓨터공학부", studentNumber: `2026${suffix}${index}`, grade: 3 })),
    });
    await client.projectProgram.create({
      data: {
        id: programId,
        name: `신청 검증 ${suffix}`,
        category: "신청 검증",
        recruitmentStartsAt: past,
        recruitmentEndsAt: future,
        startsAt: past,
        endsAt: future,
        projectRegistrationStartsAt: past,
        projectRegistrationEndsAt: future,
        executionStartsAt: past,
        executionEndsAt: future,
        applicationFormEnabled: true,
        applicationFormEndsAt: endsAt,
        applicationMode: "BOTH",
        applicationTeamMin: 2,
        applicationTeamMax: 3,
        applicationFields: definition.fields,
        applicationConsents: definition.consents,
      },
    });
    const actor = (index: number) => ({ id: ids[index], role: "STUDENT" as const });
    const cleanup = async () => {
      await client.projectProgram.deleteMany({ where: { id: programId } });
      await client.notification.deleteMany({ where: { recipientId: { in: ids } } });
      await client.emailDelivery.deleteMany({ where: { recipientUserId: { in: ids } } });
      await client.user.deleteMany({ where: { id: { in: ids } } });
    };
    return { ids, programId, actor, cleanup, emails: ids.map((id) => `${id}@pusan.ac.kr`) };
  }

  const sign = { consents: { c1: true }, signaturePng: PNG, fingerprint: "" };

  /** 화면에서 본 내용 그대로 서명한다(지금 신청서 지문을 실어 보낸다). */
  async function signNow(actor: { id: string; role: "STUDENT" }, entryId: string, over: Partial<typeof sign> = {}) {
    const store = await import("./prisma-application-entries");
    const view = await store.loadEntryView(prisma!, { userId: actor.id, isAdmin: false }, entryId);
    return store.signApplication(prisma!, actor, entryId, { ...sign, fingerprint: view?.fingerprint ?? "", ...over });
  }

  runIntegration("한 사람은 한 프로그램에서 신청서 하나에만 들어간다", async () => {
    const client = prisma!;
    const store = await import("./prisma-application-entries");
    const { programId, actor, cleanup, emails } = await setup(client);
    try {
      const first = await store.startApplication(client, actor(0), programId, "TEAM");
      const second = await store.startApplication(client, actor(1), programId, "TEAM");
      if (!first.ok || !second.ok) throw new Error("start failed");
      expect(await store.inviteMember(client, actor(0), first.entryId, emails[2])).toMatchObject({ ok: true });
      expect(await store.inviteMember(client, actor(1), second.entryId, emails[2])).toMatchObject({ ok: true });
      expect(await store.respondInvite(client, actor(2), first.entryId, true)).toMatchObject({ ok: true });
      expect(await store.respondInvite(client, actor(2), second.entryId, true)).toMatchObject({ ok: false });
      // 팀에 들어간 사람이 개인 신청을 시작하면 지금 신청서로 간다.
      expect(await store.startApplication(client, actor(2), programId, "INDIVIDUAL")).toEqual({ ok: true, entryId: first.entryId });
      // 다른 신청서 대표도 초대할 수 없다.
      expect(await store.inviteMember(client, actor(0), first.entryId, emails[1])).toMatchObject({ ok: false });
    } finally {
      await cleanup();
    }
  });

  runIntegration("대표가 서명 뒤 팀 내용을 고치면 모든 서명이 지워진다", async () => {
    const client = prisma!;
    const store = await import("./prisma-application-entries");
    const { programId, actor, cleanup, emails } = await setup(client);
    try {
      const started = await store.startApplication(client, actor(0), programId, "TEAM");
      if (!started.ok) throw new Error("start failed");
      const entryId = started.entryId;
      await store.inviteMember(client, actor(0), entryId, emails[1]);
      await store.respondInvite(client, actor(1), entryId, true);
      await store.saveTeamAnswers(client, actor(0), entryId, { item: "앱" });
      await store.saveMyPart(client, actor(0), entryId, { personal: { name: "가", department: "a", studentNumber: "1", grade: "3", phone: "010", email: "a@pusan.ac.kr" }, answers: { status: "미창업" } });
      await store.saveMyPart(client, actor(1), entryId, { personal: { name: "나", department: "a", studentNumber: "2", grade: "3", phone: "010", email: "b@pusan.ac.kr" }, answers: { status: "창업" } });
      // 팀원은 대표 서명 전에는 서명할 수 없다.
      expect(await signNow(actor(1), entryId)).toMatchObject({ ok: false });
      expect(await signNow(actor(0), entryId)).toMatchObject({ ok: true });
      expect(await signNow(actor(1), entryId)).toMatchObject({ ok: true });
      let entry = await client.programApplicationEntry.findUniqueOrThrow({ where: { id: entryId }, include: { members: true } });
      expect(entry.status).toBe("SUBMITTED");
      expect(entry.submittedAt).not.toBeNull();
      expect((entry.snapshot as { programName: string }).programName).toContain("신청 검증");
      expect(entry.members.every(({ contentHash }) => contentHash?.length === 64)).toBe(true);

      // 서명 그림은 관리자와 본인만. 같은 팀 팀원도 못 본다. 신청서 한 장도 남은 못 본다.
      expect(await store.loadSignature(client, { userId: actor(1).id, isAdmin: false }, entryId, actor(1).id)).not.toBeNull();
      expect(await store.loadSignature(client, { userId: actor(1).id, isAdmin: false }, entryId, actor(0).id)).toBeNull();
      expect(await store.loadSignature(client, { userId: "admin", isAdmin: true }, entryId, actor(0).id)).not.toBeNull();
      expect(await store.loadEntryView(client, { userId: actor(3).id, isAdmin: false }, entryId)).toBeNull();
      const memberView = await store.loadEntryView(client, { userId: actor(1).id, isAdmin: false }, entryId);
      expect(memberView?.members.find(({ userId }) => userId === actor(0).id)?.personal.phone).toBe("");

      // 제출 완료 뒤에는 고칠 수 없다.
      expect(await store.saveTeamAnswers(client, actor(0), entryId, { item: "웹" })).toMatchObject({ ok: false });

      // 취소 뒤 새 신청서로 다시. 서명 대기 상태에서 대표가 고치면 무효.
      expect(await store.cancelApplication(client, actor(0), entryId)).toMatchObject({ ok: true });
      const again = await store.startApplication(client, actor(0), programId, "TEAM");
      if (!again.ok) throw new Error("restart failed");
      expect(again.entryId).not.toBe(entryId);
      await store.inviteMember(client, actor(0), again.entryId, emails[1]);
      await store.inviteMember(client, actor(0), again.entryId, emails[2]);
      await store.respondInvite(client, actor(1), again.entryId, true);
      await store.respondInvite(client, actor(2), again.entryId, true);
      await store.saveTeamAnswers(client, actor(0), again.entryId, { item: "앱" });
      for (const index of [0, 1, 2]) {
        await store.saveMyPart(client, actor(index), again.entryId, { personal: { name: "x", department: "a", studentNumber: `${index}`, grade: "3", phone: "010", email: "x@pusan.ac.kr" }, answers: { status: "미창업" } });
      }
      await signNow(actor(0), again.entryId);
      await signNow(actor(1), again.entryId);
      entry = await client.programApplicationEntry.findUniqueOrThrow({ where: { id: again.entryId }, include: { members: true } });
      expect(entry.status).toBe("AWAITING_SIGNATURES");
      expect(await store.saveTeamAnswers(client, actor(0), again.entryId, { item: "웹" })).toMatchObject({ ok: true });
      entry = await client.programApplicationEntry.findUniqueOrThrow({ where: { id: again.entryId }, include: { members: true } });
      expect(entry.status).toBe("DRAFT");
      expect(entry.snapshot).toBeNull();
      expect(entry.members.every(({ signedAt, signaturePng, contentHash }) => !signedAt && !signaturePng && !contentHash)).toBe(true);

      // 거절도 명단이 바뀐 것이라 무효.
      await signNow(actor(0), again.entryId);
      expect(await store.removeMember(client, actor(0), again.entryId, actor(2).id)).toMatchObject({ ok: true });
      entry = await client.programApplicationEntry.findUniqueOrThrow({ where: { id: again.entryId }, include: { members: true } });
      expect(entry.status).toBe("DRAFT");
    } finally {
      await cleanup();
    }
  });

  runIntegration("필수 동의, 최소 인원, 마감을 서버에서 막는다", async () => {
    const client = prisma!;
    const store = await import("./prisma-application-entries");
    const { programId, actor, cleanup } = await setup(client);
    try {
      const team = await store.startApplication(client, actor(0), programId, "TEAM");
      if (!team.ok) throw new Error("start failed");
      await store.saveTeamAnswers(client, actor(0), team.entryId, { item: "앱" });
      await store.saveMyPart(client, actor(0), team.entryId, { personal: { name: "가", department: "a", studentNumber: "1", grade: "3", phone: "010", email: "a@pusan.ac.kr" }, answers: { status: "미창업" } });
      expect(await signNow(actor(0), team.entryId)).toMatchObject({ ok: false }); // 2명 이상

      const solo = await store.startApplication(client, actor(3), programId, "INDIVIDUAL");
      if (!solo.ok) throw new Error("start failed");
      await store.saveTeamAnswers(client, actor(3), solo.entryId, { item: "앱" });
      await store.saveMyPart(client, actor(3), solo.entryId, { personal: { name: "라", department: "a", studentNumber: "4", grade: "3", phone: "010", email: "d@pusan.ac.kr" }, answers: { status: "미창업" } });
      expect(await signNow(actor(3), solo.entryId, { consents: { c1: false } })).toMatchObject({ ok: false });
      expect(await signNow(actor(3), solo.entryId, { signaturePng: new Uint8Array([1, 2, 3]) })).toMatchObject({ ok: false });

      await client.projectProgram.update({ where: { id: programId }, data: { applicationFormEndsAt: new Date(Date.now() - 1000) } });
      expect(await signNow(actor(3), solo.entryId)).toMatchObject({ ok: false });
      expect(await store.saveTeamAnswers(client, actor(3), solo.entryId, { item: "웹" })).toMatchObject({ ok: false });

      await client.projectProgram.update({ where: { id: programId }, data: { applicationFormEndsAt: new Date(Date.now() + 86_400_000) } });
      expect(await signNow(actor(3), solo.entryId)).toMatchObject({ ok: true });
      const entry = await client.programApplicationEntry.findUniqueOrThrow({ where: { id: solo.entryId } });
      expect(entry.status).toBe("SUBMITTED");
    } finally {
      await cleanup();
    }
  });

  runIntegration("본 내용과 다르면 서명을 막고, 아무것도 안 바꾼 저장은 서명을 지우지 않는다", async () => {
    const client = prisma!;
    const store = await import("./prisma-application-entries");
    const { programId, actor, cleanup, emails } = await setup(client);
    try {
      const started = await store.startApplication(client, actor(0), programId, "TEAM");
      if (!started.ok) throw new Error("start failed");
      const entryId = started.entryId;
      await store.inviteMember(client, actor(0), entryId, emails[1]);
      await store.respondInvite(client, actor(1), entryId, true);
      await store.saveTeamAnswers(client, actor(0), entryId, { item: "앱" });
      const mine = { personal: { name: "가", department: "a", studentNumber: "1", grade: "3", phone: "010", email: "a@pusan.ac.kr" }, answers: { status: "미창업" } };
      await store.saveMyPart(client, actor(0), entryId, mine);
      await store.saveMyPart(client, actor(1), entryId, { ...mine, personal: { ...mine.personal, name: "나" } });

      const leaderView = await store.loadEntryView(client, { userId: actor(0).id, isAdmin: false }, entryId);
      expect(await store.signApplication(client, actor(0), entryId, { ...sign, fingerprint: "stale" })).toMatchObject({ ok: false });
      expect(await store.signApplication(client, actor(0), entryId, { ...sign, fingerprint: leaderView!.fingerprint })).toMatchObject({ ok: true });

      // 팀원이 본 화면(사본 1) 뒤에 대표가 고치고 다시 서명하면, 옛 화면으로 낸 서명은 막힌다.
      const memberSaw = (await store.loadEntryView(client, { userId: actor(1).id, isAdmin: false }, entryId))!.fingerprint;
      // 아무것도 안 바꾼 저장은 서명을 지우지 않는다.
      await store.saveTeamAnswers(client, actor(0), entryId, { item: "앱" });
      let entry = await client.programApplicationEntry.findUniqueOrThrow({ where: { id: entryId } });
      expect(entry.status).toBe("AWAITING_SIGNATURES");
      await store.saveTeamAnswers(client, actor(0), entryId, { item: "웹" });
      const again = await store.loadEntryView(client, { userId: actor(0).id, isAdmin: false }, entryId);
      await store.signApplication(client, actor(0), entryId, { ...sign, fingerprint: again!.fingerprint });
      expect(await store.signApplication(client, actor(1), entryId, { ...sign, fingerprint: memberSaw })).toMatchObject({ ok: false });
      const fresh = (await store.loadEntryView(client, { userId: actor(1).id, isAdmin: false }, entryId))!.fingerprint;
      expect(await store.signApplication(client, actor(1), entryId, { ...sign, fingerprint: fresh })).toMatchObject({ ok: true });
      entry = await client.programApplicationEntry.findUniqueOrThrow({ where: { id: entryId } });
      expect(entry.status).toBe("SUBMITTED");
    } finally {
      await cleanup();
    }
  });

  runIntegration("항목이 없는 신청서는 시작하지 못한다", async () => {
    const client = prisma!;
    const store = await import("./prisma-application-entries");
    const { programId, actor, cleanup } = await setup(client);
    try {
      await client.projectProgram.update({ where: { id: programId }, data: { applicationFields: [], applicationConsents: [] } });
      expect(await store.startApplication(client, actor(0), programId, "INDIVIDUAL")).toMatchObject({ ok: false });
    } finally {
      await cleanup();
    }
  });
});
