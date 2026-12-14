import { NextResponse } from "next/server";
import { z } from "zod";

import { askHelp, HELP_QUESTION_MAX, HelpBusyError, HelpUnavailableError, takeHelpQuota } from "@/modules/help-assistant/infrastructure/pickle-help";
import { recordHelpQuestion } from "@/modules/help-assistant/infrastructure/prisma-help-question-log";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { adminHasProfessorAccess } from "@/modules/identity/infrastructure/professor-access-lookup";
import { readLimitedJson } from "@/shared/http/read-limited-json";
import { prisma } from "@/shared/infrastructure/database/prisma";

const inputSchema = z.object({
  question: z.string().trim().min(1).max(HELP_QUESTION_MAX),
  // 어느 화면에서 막혔는지 보려고 경로만 받는다. 쿼리는 버린다.
  page: z.string().max(200).regex(/^\//).transform((value) => value.split("?")[0]).optional().catch(undefined),
});

/** 도움말 챗봇. 질문과 역할만 피클에 보내고 이름, 이메일은 보내지 않는다. */
export async function POST(request: Request) {
  const actor = await getCurrentActor();
  if (!actor) return NextResponse.json({ message: "로그인이 필요합니다." }, { status: 401 });
  const parsed = inputSchema.safeParse(await readLimitedJson(request, 8 * 1_024).catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: `질문은 ${HELP_QUESTION_MAX}자 안으로 적어 주세요.` }, { status: 400 });
  if (!takeHelpQuota(actor.id)) return NextResponse.json({ message: "오늘 질문 횟수를 다 썼습니다. 내일 다시 이용해 주세요." }, { status: 429 });
  const { question, page = null } = parsed.data;
  try {
    const professorAccess = actor.role === "ADMIN" && await adminHasProfessorAccess(prisma, actor.id);
    const answer = await askHelp(actor.role, question, professorAccess);
    await recordHelpQuestion({ role: actor.role, page, question, answer, failed: false });
    return NextResponse.json({ answer });
  } catch (error) {
    await recordHelpQuestion({ role: actor.role, page, question, answer: null, failed: true });
    if (error instanceof HelpBusyError) return NextResponse.json({ message: error.message }, { status: 503 });
    if (error instanceof HelpUnavailableError) return NextResponse.json({ message: error.message }, { status: 503 });
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      return NextResponse.json({ message: "답변이 너무 오래 걸립니다. 잠시 뒤 다시 시도해 주세요." }, { status: 504 });
    }
    console.error("[help] Pickle request failed", error);
    return NextResponse.json({ message: "도움말 챗봇에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요." }, { status: 502 });
  }
}
