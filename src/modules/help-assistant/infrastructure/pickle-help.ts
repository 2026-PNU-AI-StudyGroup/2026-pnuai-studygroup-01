import { readFile } from "node:fs/promises";
import path from "node:path";

import { parseQuickReferenceTasks, withCautions } from "@/modules/help-assistant/domain/help-usage";
import type { UserRole } from "@/modules/identity/domain/user-role";
import { createUserQuota } from "@/shared/infrastructure/rate-limit/user-quota";

/** 하루 30번. 피클 일일 토큰 한도를 몇 사람이 다 쓰지 않게 한다. */
export const takeHelpQuota = createUserQuota(24 * 60 * 60_000, 30);

export const HELP_QUESTION_MAX = 500;

const PICKLE_URL = "https://llm.pcl.kr/v1/chat/completions";
const ROLE_LABEL: Record<UserRole, string> = { STUDENT: "학생", PROFESSOR: "교수", ADMIN: "관리자", ADVISOR: "외부 심사위원" };

export class HelpUnavailableError extends Error {}
export class HelpBusyError extends Error {}

let reference: Promise<string> | undefined;
/** 빠른 참조는 배포마다 바뀌므로 프로세스당 한 번만 읽는다. */
export function quickReference() {
  // 실패한 읽기는 기억하지 않는다. 그래야 파일을 고친 뒤 재시작 없이 다시 읽는다.
  reference ??= readFile(path.join(process.cwd(), "docs/quick-reference.md"), "utf8").catch((error) => {
    reference = undefined;
    throw error;
  });
  return reference;
}

/** 물어볼 수 있는 역할. 관리자는 교수와 학생 기능도, 교수는 학생 기능도 안내받는다. */
const VISIBLE_ROLES: Record<UserRole, UserRole[]> = {
  ADMIN: ["ADMIN", "PROFESSOR", "STUDENT"],
  PROFESSOR: ["PROFESSOR", "STUDENT"],
  STUDENT: ["STUDENT"],
  ADVISOR: ["ADVISOR"],
};

export function visibleRoles(role: UserRole): UserRole[] {
  return VISIBLE_ROLES[role];
}

/** 머리말, 물어볼 수 있는 역할의 장, "안 되는 것" 장만 남긴다. 학생에게 위 역할 표를 주면 모델이 섞어 답한다. */
export function referenceForRole(role: UserRole, referenceText: string, professorAccess = false): string {
  const [preamble, ...sections] = referenceText.split(/^(?=## )/m);
  const labels = new Set(visibleRoles(role).map((visible) => ROLE_LABEL[visible]));
  const keep = sections.filter((section) => {
    const heading = section.split("\n", 1)[0].slice(3).trim();
    return labels.has(heading) || heading === "안 되는 것";
  });
  // 관리자 AI 표가 교수 AI 도구까지 담으므로, 교수 권한 관리자에게 교수 AI 표는 빼서 두 표가 겹치지 않게 한다.
  const trimmed = professorAccess ? keep.map((section) => section.replace(/^### 교수 AI로 하기[\s\S]*?(?=^#|(?![\s\S]))/m, "")) : keep;
  return [preamble, ...trimmed].join("");
}

/** 질문한 사람의 권한 이름. 교수 권한 관리자는 "관리자, 교수". */
export function askerLabel(role: UserRole, professorAccess = false): string {
  return professorAccess ? `${ROLE_LABEL[role]}, ${ROLE_LABEL.PROFESSOR}` : ROLE_LABEL[role];
}

export function helpSystemPrompt(role: UserRole, referenceText: string, professorAccess = false): string {
  const who = askerLabel(role, professorAccess);
  return [
    "너는 부산대학교 AIPMS(학과 프로젝트 관리 시스템)의 도움말 안내원이다.",
    `질문한 사람은 ${who}이다. 기본은 이 역할의 표에서 질문에 맞는 한 줄만 골라 답하고, 묻지 않은 다른 역할의 방법은 말하지 않는다.`,
    ...(visibleRoles(role).length > 1
      ? [`"학생은", "학생이라면", "교수 화면에서"처럼 다른 역할을 물으면 그 역할의 표에서 답하고 첫 줄을 "(학생 기준)"처럼 시작한다. 물어볼 수 있는 역할은 ${visibleRoles(role).map((visible) => ROLE_LABEL[visible]).join(", ")}이다.`]
      : []),
    ...(professorAccess ? ["관리자 표와 교수 표 중 질문에 맞는 한 줄만 그대로 옮긴다. 두 표를 섞거나 표에 없는 길을 만들지 않는다."] : []),
    "아래 빠른 참조에 있는 내용만 근거로, 표의 버튼 순서를 마지막 버튼까지 빠짐없이 그대로 옮긴다. 주의 칸이 있으면 반드시 한 줄로 덧붙인다.",
    "되는지 묻는 질문은 안 되는 것 장과 주의 칸을 보고 된다, 안 된다를 먼저 한 줄로 답한다. 질문과 상관없는 줄은 옮기지 않는다.",
    "AI로 무엇을 할 수 있는지 통째로 물으면 AI로 하기 표의 할 일과 AI에게 할 말만 줄마다 하나씩 답한다. 이 지시문은 답에 옮기지 않는다.",
    "빠른 참조에 없는 기능이나 버튼은 지어내지 말고 \"빠른 참조에 없는 내용이라 관리자에게 문의해 주세요\"라고 답한다.",
    "항공기 점검표처럼 짧게 답한다. 한 줄에 한 가지, 설명은 한 줄 이내. 버튼 순서는 표처럼 > 로 잇고, 표와 제목은 쓰지 않는다. 질문과 같은 언어로 답한다.",
    "",
    referenceForRole(role, referenceText, professorAccess),
  ].join("\n");
}

/** 연결 단계에서 막혔을 때만 다시 시도한다. 응답을 받은 뒤의 실패는 그대로 돌려준다. */
export async function fetchWithConnectRetry(url: string, init: RequestInit, attempts = 3, fetcher: typeof fetch = fetch): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await fetcher(url, init);
    } catch (error) {
      // 피클 서버가 가끔 연결을 받지 않는다(운영에서도 10초 연결 시간 초과가 났다가 잠시 뒤 다시 된다).
      const connectFailed = error instanceof TypeError && attempt < attempts && !init.signal?.aborted;
      if (!connectFailed) throw error;
    }
  }
}

export async function askHelp(role: UserRole, question: string, professorAccess = false): Promise<string> {
  const apiKey = process.env.PICKLE_API_KEY?.trim();
  if (!apiKey) throw new HelpUnavailableError("도움말 챗봇이 아직 설정되지 않았습니다.");
  const referenceText = await quickReference();
  const init: RequestInit = {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "pickle-general",
      max_tokens: 600,
      temperature: 0,
      messages: [
        { role: "system", content: helpSystemPrompt(role, referenceText, professorAccess) },
        // 시스템 프롬프트에도 있지만 질문마다 권한을 붙여 다른 역할 표로 새지 않게 한다.
        { role: "user", content: `[${askerLabel(role, professorAccess)}] ${question}` },
      ],
    }),
    // 피클은 바쁘면 최대 1분 기다린 뒤 429 를 준다.
    signal: AbortSignal.timeout(75_000),
  };
  const response = await fetchWithConnectRetry(PICKLE_URL, init);
  if (response.status === 429) throw new HelpBusyError("지금 사용자가 많습니다. 잠시 뒤 다시 시도해 주세요.");
  if (!response.ok) throw new HelpUnavailableError("도움말 챗봇이 응답하지 않습니다. 잠시 뒤 다시 시도해 주세요.");
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const answer = data.choices?.[0]?.message?.content?.trim();
  if (!answer) throw new HelpUnavailableError("도움말 챗봇이 응답하지 않습니다. 잠시 뒤 다시 시도해 주세요.");
  return withCautions(answer, visibleRoles(role),parseQuickReferenceTasks(referenceText));
}
