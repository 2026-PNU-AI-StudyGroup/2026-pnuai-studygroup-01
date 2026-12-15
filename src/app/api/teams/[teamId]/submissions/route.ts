import { NextResponse } from "next/server";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { prisma } from "@/shared/infrastructure/database/prisma";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ teamId: string }> },
) {
  // 로그인 전에 팀 id 가 있는지, 어느 프로젝트인지 알려 주지 않는다.
  if (!(await getCurrentActor())) return NextResponse.json({ message: "인증이 필요합니다." }, { status: 401 });
  const { teamId } = await params;
  const projectTeam = await prisma.projectTeam.findUnique({
    where: { id: teamId },
    select: { projectId: true },
  });
  if (!projectTeam) {
    return NextResponse.json({ message: "프로젝트를 찾을 수 없습니다." }, { status: 404 });
  }
  return NextResponse.redirect(
    new URL(`/api/projects/${projectTeam.projectId}/submissions`, request.url),
    308,
  );
}
