import { verifyMcpFileLink } from "@/modules/ai-access/domain/mcp-file-link";
import type { CurrentActor } from "@/modules/identity/domain/current-actor";
import { auth } from "@/modules/identity/infrastructure/auth";
import { prisma } from "@/shared/infrastructure/database/prisma";

/** 서명된 링크를 확인하고 그 링크를 받은 사람으로 행동한다. 계정이 멈췄으면 막는다. */
export async function resolveFileLink(url: URL, kind?: "upload", pathId?: string) {
  const { secret } = await auth.$context;
  const query = url.searchParams;
  const payload = verifyMcpFileLink(secret, {
    kind: kind ?? query.get("kind"),
    id: pathId ?? query.get("id"),
    userId: query.get("u"),
    teams: query.get("teams"),
    expiresAt: query.get("e"),
    signature: query.get("s"),
  });
  if (!payload) return null;
  const user = await prisma.user.findFirst({
    where: { id: payload.userId, accountStatus: "ACTIVE" },
    select: { id: true, role: true },
  });
  if (!user) return null;
  const actor: CurrentActor = { id: user.id, role: user.role };
  return { payload, actor };
}
