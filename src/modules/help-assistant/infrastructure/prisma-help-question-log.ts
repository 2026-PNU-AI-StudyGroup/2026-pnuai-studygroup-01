import { matchTasks, menuForPage, parseQuickReferenceTasks, rank } from "@/modules/help-assistant/domain/help-usage";
import { quickReference } from "@/modules/help-assistant/infrastructure/pickle-help";
import type { UserRole } from "@/modules/identity/domain/user-role";
import { prisma } from "@/shared/infrastructure/database/prisma";

/** 빠른 참조로 답하지 못했을 때 모델이 쓰도록 지시한 문구. 관리자 화면에서 따로 센다. */
export const NOT_IN_REFERENCE = "빠른 참조에 없는";

export const HELP_QUESTION_PAGE_SIZE = 50;

/** 질문 기록. 저장에 실패해도 답은 그대로 돌려줘야 하므로 오류를 삼킨다. */
export async function recordHelpQuestion(entry: { role: UserRole; page: string | null; question: string; answer: string | null; failed: boolean }) {
  try {
    await prisma.helpQuestion.create({ data: entry });
  } catch (error) {
    console.error("[help] question log failed", error);
  }
}

export async function listHelpQuestions(page: number) {
  const where = {};
  const [total, unanswered, failed, items] = await Promise.all([
    prisma.helpQuestion.count({ where }),
    prisma.helpQuestion.count({ where: { answer: { contains: NOT_IN_REFERENCE } } }),
    prisma.helpQuestion.count({ where: { failed: true } }),
    prisma.helpQuestion.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * HELP_QUESTION_PAGE_SIZE, take: HELP_QUESTION_PAGE_SIZE }),
  ]);
  return { total, unanswered, failed, items, page, totalPages: Math.max(1, Math.ceil(total / HELP_QUESTION_PAGE_SIZE)) };
}

/**
 * 사용 현황. 많이 물어본 기능, 질문이 나온 메뉴, 답하지 못한 질문이 나온 메뉴.
 * shortcut: 기록 전체를 읽어 메모리에서 센다. 수만 건이 넘으면 기간을 두거나 DB 집계로 옮긴다.
 */
export async function summarizeHelpQuestions() {
  const [rows, reference] = await Promise.all([
    prisma.helpQuestion.findMany({ select: { role: true, page: true, answer: true, failed: true } }),
    quickReference().catch(() => ""),
  ]);
  const tasks = parseQuickReferenceTasks(reference);
  const answered = rows.filter((row) => !row.failed && row.answer && !row.answer.includes(NOT_IN_REFERENCE));
  const unanswered = rows.filter((row) => !row.failed && row.answer?.includes(NOT_IN_REFERENCE));
  return {
    topTasks: rank(answered.flatMap((row) => matchTasks(row.answer!, row.role, tasks))),
    topMenus: rank(rows.map((row) => menuForPage(row.page, row.role))),
    unansweredMenus: rank(unanswered.map((row) => menuForPage(row.page, row.role)), 5),
  };
}
