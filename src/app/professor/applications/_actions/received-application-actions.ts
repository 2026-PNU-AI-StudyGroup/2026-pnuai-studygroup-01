"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentOperationalActor } from "@/modules/identity/infrastructure/operational-actor";
import {
  DecideTopicApplicationService,
  TopicApplicationDecisionConflictError,
  TopicApplicationDecisionForbiddenError,
  TopicApplicationNotFoundError,
  TopicApplicationReviewCommentError,
} from "@/modules/topic-application/application/decide-topic-application";
import { PrismaTopicApplicationDecisionRepository } from "@/modules/topic-application/infrastructure/prisma-topic-application-decision-repository";
import { prisma } from "@/shared/infrastructure/database/prisma";

export type DecisionActionState = {
  status: "idle" | "error" | "success";
  message: string;
};

export async function decideTopicApplicationAction(
  _previousState: DecisionActionState,
  formData: FormData,
): Promise<DecisionActionState> {
  const actor = await getCurrentOperationalActor();
  if (!actor) {
    redirect("/sign-in");
  }

  const parsed = z
    .object({
      applicationId: z.string().uuid(),
      decision: z.enum(["accept", "reject"]),
      reviewComment: z.string().max(2_000),
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { status: "error", message: "처리할 지원서와 선정 결과를 다시 확인해 주세요." };
  }

  const service = new DecideTopicApplicationService(
    new PrismaTopicApplicationDecisionRepository(prisma),
  );
  try {
    if (parsed.data.decision === "accept") {
      await service.accept(actor, parsed.data.applicationId, parsed.data.reviewComment);
    } else {
      await service.reject(actor, parsed.data.applicationId, parsed.data.reviewComment);
    }
  } catch (error) {
    if (
      error instanceof TopicApplicationNotFoundError ||
      error instanceof TopicApplicationDecisionForbiddenError ||
      error instanceof TopicApplicationDecisionConflictError ||
      error instanceof TopicApplicationReviewCommentError
    ) {
      return { status: "error", message: error.message };
    }
    throw error;
  }

  revalidatePath("/professor/applications");
  revalidatePath(`/professor/applications/${parsed.data.applicationId}`);
  return {
    status: "success",
    message: parsed.data.decision === "accept" ? "지원서를 선정했습니다." : "지원서를 미선정 처리했습니다.",
  };
}
