import { NextResponse } from "next/server";

import { serveStoredFile } from "@/app/api/files/_lib/serve-stored-file";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ fileId: string }> },
) {
  const actor = await getCurrentActor();
  if (!actor) return NextResponse.json({ message: "인증이 필요합니다." }, { status: 401 });
  const { fileId } = await params;
  return serveStoredFile(fileId, actor);
}
