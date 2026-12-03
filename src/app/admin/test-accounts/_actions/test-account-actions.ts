"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { TestAccountError, TestAccountService } from "@/modules/test-account/application/manage-test-accounts";
import { PrismaTestAccountRepository } from "@/modules/test-account/infrastructure/prisma-test-account-repository";
import { prisma } from "@/shared/infrastructure/database/prisma";

export type TestAccountActionState = {
  status: "idle" | "error" | "success";
  message: string;
  /** 새로 발급한 로그인 경로. 이때 한 번만 보인다. */
  linkPath?: string;
};

const userIdSchema = z.string().min(1).max(64);

async function actorAndService() {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  return { actor, service: new TestAccountService(new PrismaTestAccountRepository(prisma)) };
}

function failure(error: unknown): TestAccountActionState {
  if (error instanceof TestAccountError) return { status: "error", message: error.message };
  throw error;
}

export async function createTestAccountAction(_state: TestAccountActionState, formData: FormData): Promise<TestAccountActionState> {
  const { actor, service } = await actorAndService();
  try {
    await service.create(actor, String(formData.get("name") ?? ""));
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/test-accounts");
  return { status: "success", message: "임시 학생 계정을 만들었습니다. 로그인 링크를 받아 전달해 주세요." };
}

export async function issueTestAccountLinkAction(_state: TestAccountActionState, formData: FormData): Promise<TestAccountActionState> {
  const userId = userIdSchema.safeParse(formData.get("userId"));
  if (!userId.success) return { status: "error", message: "임시 학생 계정을 찾지 못했습니다." };
  const { actor, service } = await actorAndService();
  try {
    const { token } = await service.issueLink(actor, userId.data);
    revalidatePath("/admin/test-accounts");
    return { status: "success", message: "새 링크를 만들었습니다. 이전 링크는 더 이상 열리지 않습니다.", linkPath: `/test-access/${token}` };
  } catch (error) {
    return failure(error);
  }
}

export async function revokeTestAccountLinksAction(_state: TestAccountActionState, formData: FormData): Promise<TestAccountActionState> {
  const userId = userIdSchema.safeParse(formData.get("userId"));
  if (!userId.success) return { status: "error", message: "임시 학생 계정을 찾지 못했습니다." };
  const { actor, service } = await actorAndService();
  try {
    await service.revokeLinks(actor, userId.data);
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/admin/test-accounts");
  return { status: "success", message: "링크를 회수하고 로그인된 화면도 끊었습니다." };
}
