import type { Prisma } from "@/generated/prisma/client";
import { adminProfessorOwnTopicWhere } from "@/modules/project-assistant/infrastructure/project-supervisor-authorization";

type AllowlistClient = Pick<Prisma.TransactionClient, "professorAllowlist">;

// 교수 권한 목록에 지금 올라 있는 이메일. 관리자는 역할이 그대로라 이 목록으로 교수 권한을 안다.
export async function activeProfessorAccessEmails(client: AllowlistClient): Promise<Set<string>> {
  const rows = await client.professorAllowlist.findMany({ where: { revokedAt: null }, select: { email: true } });
  return new Set(rows.map(({ email }) => email));
}

// 교수로 고를 수 있는 계정: 교수, 그리고 교수 권한도 가진 관리자.
export async function professorAccountWhere(client: AllowlistClient): Promise<Prisma.UserWhereInput> {
  const emails = [...await activeProfessorAccessEmails(client)];
  return {
    accountStatus: "ACTIVE",
    OR: [{ role: "PROFESSOR" }, ...(emails.length ? [{ role: "ADMIN" as const, email: { in: emails } }] : [])],
  };
}

/** 담당자 판단에 필요한 주제 필드. directSupervisorIds 와 같이 쓴다. */
export const supervisedProjectSelect = {
  authorId: true,
  managerId: true,
  manager: { select: { role: true, email: true } },
  approvalRequests: { where: { route: "PROFESSOR" }, select: { requestedProfessorId: true } },
} satisfies Prisma.TopicSelect;

// 관리자가 교수 권한 목록에도 올라 있는지. 관리자가 아니면 거짓.
export async function adminHasProfessorAccess(
  client: Pick<Prisma.TransactionClient, "user" | "professorAllowlist">,
  userId: string,
): Promise<boolean> {
  const user = await client.user.findUnique({ where: { id: userId }, select: { role: true, email: true } });
  if (user?.role !== "ADMIN") return false;
  return await client.professorAllowlist.count({ where: { email: user.email, revokedAt: null } }) > 0;
}

// 계정이 지금 맡고 있는 진행 중 주제 수(비활성화, 탈퇴, 권한 회수 전에 확인한다).
// 교수는 담당 주제 전부, 교수 권한 관리자는 직접 맡은 주제만 센다. 그 밖의 관리자는 0.
export async function activeResponsibilityTopicCount(
  client: Pick<Prisma.TransactionClient, "user" | "professorAllowlist" | "topic">,
  user: { id: string; role: string },
  topicWhere: Prisma.TopicWhereInput = {},
): Promise<number> {
  if (user.role === "PROFESSOR") {
    return client.topic.count({ where: { ...topicWhere, managerId: user.id, status: "ACTIVE" } });
  }
  if (user.role !== "ADMIN" || !await adminHasProfessorAccess(client, user.id)) return 0;
  return client.topic.count({ where: { ...topicWhere, status: "ACTIVE", ...adminProfessorOwnTopicWhere(user.id) } });
}
