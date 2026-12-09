import { NextResponse } from "next/server";

import { resolveFileLink } from "@/app/api/mcp/_lib/file-link";
import { uploadService } from "@/app/api/uploads/_lib/upload-service";
import { UploadNotFoundError } from "@/modules/file/application/manage-upload";
import { InvalidUploadError } from "@/modules/file/domain/upload-policy";

// AI 도구가 create_upload 로 받은 링크에 curl 로 파일을 올린다. 올리고 나서 검증까지 한 번에 끝낸다.
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ uploadId: string }> },
) {
  const { uploadId } = await params;
  const link = await resolveFileLink(new URL(request.url), "upload", uploadId);
  if (!link) return NextResponse.json({ message: "링크가 만료되었거나 맞지 않습니다. create_upload 로 다시 받으세요." }, { status: 403 });
  if (!request.body) return NextResponse.json({ message: "업로드할 파일 내용이 없습니다." }, { status: 400 });
  try {
    await uploadService().writeContent(link.actor, uploadId, request.body);
    await uploadService().complete(link.actor, uploadId);
  } catch (error) {
    if (error instanceof InvalidUploadError || error instanceof UploadNotFoundError) {
      return NextResponse.json({ message: "파일을 받지 못했습니다. 크기, 형식, sha256 이 create_upload 에 적은 값과 같은지 확인하세요." }, { status: 400 });
    }
    throw error;
  }
  return NextResponse.json({ uploadId, status: "ready" });
}
