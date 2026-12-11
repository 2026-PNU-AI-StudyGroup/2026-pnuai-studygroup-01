// 담당자(managerId)가 실제로 지도하는 사람인지. 관리자 경로로 승인하면 승인한 관리자가 담당자로 남으므로
// 관리자는 교수 권한이 있고, 직접 등록했거나 학생이 검토 교수로 고른 경우에만 지도한다고 본다.
export type SupervisedProject = {
  authorId: string;
  managerId: string | null;
  manager?: { role: string; email: string } | null;
  approvalRequests?: ReadonlyArray<{ requestedProfessorId: string | null }>;
};

export function directSupervisorIds(project: SupervisedProject, professorAccessEmails: ReadonlySet<string>): string[] {
  const { managerId, manager } = project;
  if (!managerId || !manager) return [];
  if (manager.role === "PROFESSOR") return [managerId];
  if (manager.role !== "ADMIN" || !professorAccessEmails.has(manager.email)) return [];
  const chosen = project.authorId === managerId
    || (project.approvalRequests ?? []).some(({ requestedProfessorId }) => requestedProfessorId === managerId);
  return chosen ? [managerId] : [];
}
