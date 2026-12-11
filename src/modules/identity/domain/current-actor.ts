import type { UserRole } from "@/modules/identity/domain/user-role";

export type CurrentActor = {
  id: string;
  role: UserRole;
  /** 교수 권한 목록에도 오른 관리자. 관리자 메뉴에 교수 메뉴(지도 현황, 주제 관리)가 더해진다. */
  professorAccess?: boolean;
  /** 교수 권한을 가진 관리자를 교수 화면으로 볼 때 붙는 표시. "내 프로젝트"를 직접 맡은 것만으로 좁힌다. */
  adminProfessor?: boolean;
};

export type CurrentUser = CurrentActor & {
  name: string;
  email: string;
  image: string | null;
};

/**
 * 교수 화면(지도 현황, 주제 관리, 지원 검토)에서 쓸 사람. 교수 권한을 가진 관리자는 교수로 바꿔
 * "전체" 대신 직접 맡은 프로젝트만 보게 한다. 권한 검사에는 쓰지 말고 목록을 고를 때만 쓴다.
 */
export function professorView<T extends CurrentActor>(actor: T): T {
  if (actor.role !== "ADMIN" || !actor.professorAccess) return actor;
  return { ...actor, role: "PROFESSOR", adminProfessor: true };
}
