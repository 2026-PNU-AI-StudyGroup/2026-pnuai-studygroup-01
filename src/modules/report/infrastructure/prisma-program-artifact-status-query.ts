import type { PrismaClient } from "@/generated/prisma/client";

export type ProgramArtifactStatusRow = {
  teamId: string;
  projectId: string;
  projectTitle: string;
  teamName: string;
  thumbnail: boolean;
  intro: boolean;
  photos: number;
  video: boolean;
  /** 사진·영상을 뺀 자료(발표 자료, 포스터, 소스 코드 링크 등) 수 */
  documents: number;
  /** 대표 이미지·소개 글·사진·영상·자료 다섯 칸 중 빈 칸 수 */
  missing: number;
};

/**
 * 팀 x 결과물 현황.
 *
 * 해커톤 마감 직전 "아직 안 올린 팀"을 찾으려면 팀 공개 화면을 하나씩 열어야 했다.
 * 팀마다 공개 화면에 들어가는 결과물 다섯 칸을 세고, 빈 칸이 많은 팀을 위로 올린다.
 */
export async function programArtifactStatus(client: PrismaClient, programId: string): Promise<ProgramArtifactStatusRow[]> {
  const teams = await client.projectTeam.findMany({
    where: { project: { programId, status: "ACTIVE" } },
    orderBy: { project: { title: "asc" } },
    select: {
      id: true,
      name: true,
      showcaseIntro: true,
      project: { select: { id: true, title: true, thumbnailPath: true } },
      artifacts: { select: { type: true, fileId: true, externalUrl: true } },
    },
  });

  return teams.map((team) => {
    const present = team.artifacts.filter(({ fileId, externalUrl }) => fileId || externalUrl);
    const row = {
      teamId: team.id,
      projectId: team.project.id,
      projectTitle: team.project.title,
      teamName: team.name,
      thumbnail: Boolean(team.project.thumbnailPath),
      intro: Boolean(team.showcaseIntro?.trim()),
      photos: present.filter(({ type }) => type === "IMAGE").length,
      video: present.some(({ type }) => type === "PRESENTATION_VIDEO"),
      documents: present.filter(({ type }) => type !== "IMAGE" && type !== "PRESENTATION_VIDEO").length,
    };
    const missing = [row.thumbnail, row.intro, row.photos > 0, row.video, row.documents > 0].filter((filled) => !filled).length;
    return { ...row, missing };
  }).sort((a, b) => b.missing - a.missing);
}
