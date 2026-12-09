import { NextResponse } from "next/server";

import { serveStoredFile } from "@/app/api/files/_lib/serve-stored-file";
import { resolveFileLink } from "@/app/api/mcp/_lib/file-link";
import { downloadProgramSubmissions } from "@/app/api/programs/[programId]/submissions/_lib/download-program-submissions";
import { downloadProjectSubmissions } from "@/app/api/projects/[projectId]/submissions/_lib/download-project-submissions";

// get_download_link 가 준 링크. 웹 내려받기와 같은 함수가 같은 권한 규칙으로 내려준다.
export async function GET(request: Request) {
  const link = await resolveFileLink(new URL(request.url));
  if (!link) return NextResponse.json({ message: "링크가 만료되었거나 맞지 않습니다. AI 도구에서 다시 받으세요." }, { status: 403 });
  const { payload, actor } = link;
  if (payload.kind === "file") return serveStoredFile(payload.id, actor);
  if (payload.kind === "project") return downloadProjectSubmissions(payload.id, actor);
  if (payload.kind === "program") return downloadProgramSubmissions(payload.id, payload.teams ? payload.teams.split(",") : null, actor);
  return NextResponse.json({ message: "링크가 맞지 않습니다." }, { status: 403 });
}
