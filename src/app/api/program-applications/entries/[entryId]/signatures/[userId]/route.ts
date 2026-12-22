import { NextResponse } from "next/server";

import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { loadSignature } from "@/modules/program-application/infrastructure/prisma-application-entries";
import { prisma } from "@/shared/infrastructure/database/prisma";

// 신청서 서명 그림. 관리자와 서명한 본인만 본다. 그 밖에는 있는지도 알리지 않는다.
export async function GET(_request: Request, { params }: { params: Promise<{ entryId: string; userId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) return NextResponse.json({ message: "인증이 필요합니다." }, { status: 401 });
  const { entryId, userId } = await params;
  const png = await loadSignature(prisma, { userId: actor.id, isAdmin: actor.role === "ADMIN" }, entryId, userId);
  if (!png) return new Response(null, { status: 404 });
  return new Response(Buffer.from(png), {
    headers: {
      "Content-Type": "image/png",
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
