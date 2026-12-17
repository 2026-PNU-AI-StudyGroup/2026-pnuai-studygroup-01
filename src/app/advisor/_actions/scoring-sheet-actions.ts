"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { AdvisorOperationError, AdvisorReviewService } from "@/modules/advisor/application/advisor-review";
import { PrismaAdvisorReviewRepository } from "@/modules/advisor/infrastructure/prisma-advisor-review-repository";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { prisma } from "@/shared/infrastructure/database/prisma";

type SheetSaveResult = { ok: true } | { ok: false; message: string };

const id = z.string().uuid();
const cellSchema = z.object({ topicId: id, rubricId: id, criterionId: id, points: z.number().int().nullable() });
const noteSchema = z.object({ topicId: id, rubricId: id, note: z.string() });

function service() {
  return new AdvisorReviewService(new PrismaAdvisorReviewRepository(prisma));
}

// 시트는 칸마다 저장한다. 화면 상태를 클라이언트가 들고 있어 경로를 다시 그리지 않는다.
export async function saveSheetCellAction(input: { topicId: string; rubricId: string; criterionId: string; points: number | null }): Promise<SheetSaveResult> {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  const parsed = cellSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "점수는 0부터 항목 배점까지만 입력할 수 있습니다." };
  try {
    await service().saveCell(actor, parsed.data);
    return { ok: true };
  } catch (error) {
    if (error instanceof AdvisorOperationError) return { ok: false, message: error.message };
    throw error;
  }
}

export async function saveSheetNoteAction(input: { topicId: string; rubricId: string; note: string }): Promise<SheetSaveResult> {
  const actor = await getCurrentActor();
  if (!actor) redirect("/sign-in");
  const parsed = noteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "채점표를 찾을 수 없습니다." };
  try {
    await service().saveNote(actor, parsed.data);
    return { ok: true };
  } catch (error) {
    if (error instanceof AdvisorOperationError) return { ok: false, message: error.message };
    throw error;
  }
}
