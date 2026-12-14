export function isApplicationFormOpen(program: { applicationFormEnabled: boolean; applicationFormEndsAt: Date | null }, now: Date) {
  return program.applicationFormEnabled && (program.applicationFormEndsAt === null || program.applicationFormEndsAt > now);
}

/** zip 안 이름은 학번_이름.확장자. 학번이 없으면(교직원 시험 계정 등) 이름만 쓴다. */
export function applicationEntryName(student: { name: string; studentNumber: string | null }, originalName: string) {
  const dot = originalName.lastIndexOf(".");
  const extension = dot > 0 ? originalName.slice(dot).toLowerCase() : "";
  return `${student.studentNumber ? `${student.studentNumber}_` : ""}${student.name}${extension}`;
}
