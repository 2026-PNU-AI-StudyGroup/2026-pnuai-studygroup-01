import type { UserRole } from "@/modules/identity/domain/user-role";

export type QuickReferenceTask = { role: UserRole; task: string; path: string; caution: string };

const SECTION_ROLE: Record<string, UserRole> = { "학생": "STUDENT", "교수": "PROFESSOR", "관리자": "ADMIN", "외부 심사위원": "ADVISOR" };

/** 빠른 참조 표의 "할 일 | 버튼 순서" 줄을 역할별로 뽑는다. */
export function parseQuickReferenceTasks(markdown: string): QuickReferenceTask[] {
  const tasks: QuickReferenceTask[] = [];
  let role: UserRole | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    const heading = /^## (.+)$/.exec(line);
    if (heading) role = SECTION_ROLE[heading[1].trim()] ?? null;
    if (!role || !line.startsWith("|")) continue;
    const [task, path, caution = ""] = line.split("|").slice(1).map((cell) => cell.trim());
    if (!task || !path || task === "할 일" || /^-+$/.test(task)) continue;
    tasks.push({ role, task, path, caution });
  }
  return tasks;
}

const normalize = (text: string) => text.replace(/\s+/g, " ");

/** 답에 그대로 옮겨진 버튼 순서로 어떤 기능을 물었는지 찾는다. 앞 네 단계(짧은 길은 전부)가 맞아야 센다. */
export function matchTasks(answer: string, role: UserRole, tasks: QuickReferenceTask[]): string[] {
  return matchedTasks(answer, [role], tasks).map((task) => task.task);
}

function matchedTasks(answer: string, roles: UserRole[], tasks: QuickReferenceTask[]): QuickReferenceTask[] {
  const text = normalize(answer);
  const matched = tasks
    .filter((task) => roles.includes(task.role))
    .filter((task) => {
      // 앞 세 단계는 여러 기능이 함께 쓴다(예: 프로젝트 현황 > (프로그램) > 진행 현황).
      const steps = normalize(task.path).split(" > ");
      return text.includes(steps.slice(0, Math.min(steps.length, 4)).join(" > "));
    });
  // "내 프로젝트 > (프로젝트)" 처럼 다른 길의 앞부분일 뿐인 기능은 뺀다.
  return matched
    .filter((task) => !matched.some((other) => other !== task && normalize(other.path).startsWith(`${normalize(task.path)} >`)));
}

/** 모델이 자주 빠뜨리는 주의 칸을 답에 옮긴 버튼 순서를 보고 붙인다. "되돌릴 수 없음" 같은 말이 빠지면 안 된다. */
export function withCautions(answer: string, roles: UserRole[], tasks: QuickReferenceTask[]): string {
  const text = normalize(answer);
  const matched = matchedTasks(answer, roles, tasks);
  // 여러 줄을 나열한 답(예: AI로 할 수 있는 일)에는 붙이지 않는다. 주의가 줄줄이 달려 읽기 어렵다.
  if (matched.length !== 1) return answer;
  const cautions = [matched[0].caution]
    .filter((caution) => caution && !text.includes(normalize(caution)));
  return cautions.length ? `${answer}\n${cautions.map((caution) => `주의: ${caution}`).join("\n")}` : answer;
}

/** 질문한 화면 주소를 왼쪽 메뉴 이름으로 묶는다. */
export function menuForPage(page: string | null, role: UserRole): string {
  const section = page?.split("/")[1] ?? "";
  switch (section) {
    case "topics": return role === "ADMIN" ? "프로젝트 현황" : "프로젝트 찾기";
    case "dashboard": return role === "PROFESSOR" ? "지도 현황" : "내 프로젝트";
    case "projects": return "프로젝트 안쪽 화면";
    case "recruitments":
    case "teams": return "팀 모집";
    case "announcements": return "공지사항";
    case "project-approvals": return "프로젝트 승인";
    case "admin": return "운영 관리";
    case "professor": return "프로젝트 관리";
    case "advisor": return "심사";
    case "account": return "내 계정";
    case "notifications": return "알림";
    default: return "기타";
  }
}

/** 이름별 건수를 많은 순으로. */
export function rank(names: string[], limit = 8): Array<{ name: string; count: number }> {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit);
}
