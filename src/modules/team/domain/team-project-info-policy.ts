import type { CurrentActor } from "@/modules/identity/domain/current-actor";

export class InvalidTeamProjectInfoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidTeamProjectInfoError";
  }
}

/** 비우면 지운다. 링크로 바로 열리므로 http, https 주소만 받는다. */
export function normalizeServiceUrl(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;
  let url: URL | null = null;
  try {
    url = new URL(trimmed);
  } catch {
    url = null;
  }
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:") || trimmed.length > 500) {
    throw new InvalidTeamProjectInfoError("서비스 링크는 http:// 또는 https:// 로 시작하는 500자 이하 주소여야 합니다.");
  }
  return url.toString();
}

export function normalizeTeamProjectInfo(input: {
  title: string;
  description: string;
}): { title: string; description: string } {
  const title = input.title.trim();
  const description = input.description.trim();
  if (title.length < 1 || title.length > 200) {
    throw new InvalidTeamProjectInfoError("프로젝트명은 1자 이상 200자 이하여야 합니다.");
  }
  if (description.length < 1 || description.length > 8_000) {
    throw new InvalidTeamProjectInfoError("프로젝트 설명은 1자 이상 8,000자 이하여야 합니다.");
  }
  return { title, description };
}

export function normalizeTeamName(value: string): string {
  const name = value.trim();
  if (name.length < 1 || name.length > 80) {
    throw new InvalidTeamProjectInfoError("팀 이름은 1자 이상 80자 이하여야 합니다.");
  }
  return name;
}

export function canEditTeamProjectInfo(
  actor: CurrentActor,
  team: {
    professorId: string;
    assistantIds: string[];
    actorMemberRole: "LEADER" | "MEMBER" | null;
  },
): boolean {
  return actor.role === "ADMIN" ||
    team.professorId === actor.id ||
    team.assistantIds.includes(actor.id) ||
    team.actorMemberRole === "LEADER";
}
