import { NextResponse } from "next/server";

import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { buildApplicationCsv } from "@/modules/program-application/domain/application-export";
import { loadApplicationExport } from "@/modules/program-application/infrastructure/prisma-application-admin";
import { prisma } from "@/shared/infrastructure/database/prisma";

// 화면 입력 신청서를 CSV 로. 관리자만, 임시 계정과 취소한 신청서는 뺀다.
export async function GET(_request: Request, { params }: { params: Promise<{ programId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) return NextResponse.json({ message: "인증이 필요합니다." }, { status: 401 });
  if (actor.role !== "ADMIN") return new Response(null, { status: 404 });
  const { programId } = await params;
  const program = await prisma.projectProgram.findUnique({ where: { id: programId }, select: { name: true } });
  if (!program) return new Response(null, { status: 404 });
  const csv = buildApplicationCsv(await loadApplicationExport(prisma, programId));
  const fileName = encodeURIComponent(`${program.name}-참가신청서.csv`);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename*=UTF-8''${fileName}`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
