"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { AdvisorOperationError, AdvisorReviewService } from "@/modules/advisor/application/advisor-review";
import { PrismaAdvisorReviewRepository } from "@/modules/advisor/infrastructure/prisma-advisor-review-repository";
import { getCurrentOperationalActor } from "@/modules/identity/infrastructure/operational-actor";
import { prisma } from "@/shared/infrastructure/database/prisma";

type SheetSaveResult = { ok: true } | { ok: false; message: string };

const id = z.string().uuid();
const sheetSchema = z.object({
  rubricId: id,
  cells: z.array(z.object({ topicId: id, criterionId: id, points: z.number().int().nullable() })),
  notes: z.array(z.object({ topicId: id, note: z.string() })),
});

function service() {
  return new AdvisorReviewService(new PrismaAdvisorReviewRepository(prisma));
}

// 시트의 바뀐 칸과 메모를 한 번에 저장한다. 화면 상태는 클라이언트가 들고 있어 경로를 다시 그리지 않는다.
export async function saveSheetAction(input: z.input<typeof sheetSchema>): Promise<SheetSaveResult> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  const parsed = sheetSchema.safeParse(input);
  if (!parsed.success) {
    const badPoints = parsed.error.issues.some((issue) => issue.path.at(-1) === "points");
    return { ok: false, message: badPoints ? "점수는 0부터 항목 배점까지만 입력할 수 있습니다." : "채점표를 찾을 수 없습니다." };
  }
  try {
    const { rubricId, ...rest } = parsed.data;
    await service().saveSheet(actor, { rubricId, ...rest });
    return { ok: true };
  } catch (error) {
    if (error instanceof AdvisorOperationError) return { ok: false, message: error.message };
    throw error;
  }
}

// 최종 제출. 성공하면 화면이 완료 화면으로 바뀐다.
export async function submitSheetAction(rubricId: string): Promise<SheetSaveResult> {
  const actor = await getCurrentOperationalActor();
  if (!actor) redirect("/sign-in");
  if (!id.safeParse(rubricId).success) return { ok: false, message: "채점표를 찾을 수 없습니다." };
  try {
    await service().submitSheet(actor, { rubricId });
    return { ok: true };
  } catch (error) {
    if (error instanceof AdvisorOperationError) return { ok: false, message: error.message };
    throw error;
  }
}
