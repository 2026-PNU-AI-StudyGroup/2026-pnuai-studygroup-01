import { GetObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";

import { buildZip, withZipSlot, safeFileName, uniqueZipName, ZIP_FETCH_CONCURRENCY, type ZipEntry } from "@/app/api/teams/[teamId]/submissions/_lib/zip";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { applicationEntryName } from "@/modules/program-application/domain/application-form";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { objectStorageBucket, s3 } from "@/shared/infrastructure/object-storage/s3";

// 참가 신청서 전체를 학번_이름.확장자 로 묶는다. 임시 계정이 낸 것은 뺀다.
async function buildApplicationsZip(_request: Request, { params }: { params: Promise<{ programId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) return NextResponse.json({ message: "인증이 필요합니다." }, { status: 401 });
  if (actor.role !== "ADMIN") return new Response(null, { status: 404 });
  const { programId } = await params;
  const program = await prisma.projectProgram.findUnique({ where: { id: programId }, select: { name: true } });
  if (!program) return NextResponse.json({ message: "프로그램을 찾을 수 없습니다." }, { status: 404 });

  const applications = await prisma.programApplication.findMany({
    where: { programId, user: { isTestAccount: false } },
    select: {
      user: { select: { name: true, studentNumber: true } },
      file: { select: { objectKey: true, originalName: true } },
    },
  });
  if (applications.length === 0) return NextResponse.json({ message: "내려받을 신청서가 없습니다." }, { status: 404 });

  const taken = new Set<string>();
  const entries: ZipEntry[] = [];
  for (let index = 0; index < applications.length; index += ZIP_FETCH_CONCURRENCY) {
    await Promise.all(applications.slice(index, index + ZIP_FETCH_CONCURRENCY).map(async ({ user, file }) => {
      const object = await s3.send(new GetObjectCommand({ Bucket: objectStorageBucket, Key: file.objectKey }));
      const data = await object.Body?.transformToByteArray();
      if (!data) return;
      entries.push({ name: uniqueZipName(taken, safeFileName(applicationEntryName(user, file.originalName))), data });
    }));
  }
  entries.sort((left, right) => left.name.localeCompare(right.name));
  const zip = buildZip(entries);
  const downloadName = `${program.name}-신청서.zip`;
  return new Response(new Uint8Array(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Length": String(zip.length),
      "Content-Disposition": `attachment; filename="applications.zip"; filename*=UTF-8''${encodeURIComponent(downloadName)}`,
    },
  });
}

export function GET(_request: Request, { params }: { params: Promise<{ programId: string }> }) {
  return withZipSlot(() => buildApplicationsZip(_request, { params }));
}
