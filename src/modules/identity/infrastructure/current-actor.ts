import { headers } from "next/headers";
import { cache } from "react";

import type { CurrentUser } from "@/modules/identity/domain/current-actor";
import { auth } from "@/modules/identity/infrastructure/auth";
import { prisma } from "@/shared/infrastructure/database/prisma";

export const getCurrentActor = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session || session.user.accountStatus !== "ACTIVE") {
    return null;
  }

  // 관리자도 교수 권한 목록에 올라 있으면 교수 일을 함께 한다. 교수 권한 부여와 회수가 그대로 켜고 끈다.
  const professorAccess = session.user.role === "ADMIN"
    && await prisma.professorAllowlist.count({ where: { email: session.user.email, revokedAt: null } }) > 0;

  return {
    id: session.user.id,
    role: session.user.role,
    name: session.user.name,
    email: session.user.email,
    image: session.user.image ?? null,
    ...(professorAccess ? { professorAccess } : {}),
  };
});
