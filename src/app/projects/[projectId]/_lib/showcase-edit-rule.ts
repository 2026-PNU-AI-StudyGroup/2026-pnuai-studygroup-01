import type { UserRole } from "@/modules/identity/domain/user-role";

/**
 * 결과물(공개 화면에 실리는 사진, 영상, 소개 글, 자료)을 고칠 수 있는지. 결과물 탭과 공개 화면 편집이 같이 쓴다.
 * 관리자는 끝난 행사를 지난 프로젝트로 옮겨 넣고 자료를 나중에 붙이므로 끝난 뒤에도 고친다. 학생은 수행 기간 안에서만.
 */
export function canEditShowcase(input: {
  role: UserRole;
  status: "FORMING" | "IN_PROGRESS" | "COMPLETED" | "CANCELED";
  canContribute: boolean;
  executionStartsAt: Date;
  executionEndsAt: Date;
  now: Date;
}): boolean {
  if (input.role === "ADMIN") return input.status === "IN_PROGRESS" || input.status === "COMPLETED";
  return input.status === "IN_PROGRESS"
    && input.canContribute
    && input.now >= input.executionStartsAt
    && input.now <= input.executionEndsAt;
}
