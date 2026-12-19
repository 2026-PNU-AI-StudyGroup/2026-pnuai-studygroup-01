import { NextResponse } from "next/server";
import { z } from "zod";

import { uploadService } from "@/app/api/uploads/_lib/upload-service";
import { UploadNotFoundError } from "@/modules/file/application/manage-upload";
import { InvalidUploadError } from "@/modules/file/domain/upload-policy";
import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { readLimitedJson, RequestBodyTooLargeError } from "@/shared/http/read-limited-json";

const maximumRequestBytes = 16 * 1_024;

const inputSchema = z.object({
  teamId: z.string().uuid().optional(),
  programId: z.string().uuid().optional(),
  purpose: z.enum(["REPORT", "ARTIFACT", "ANNOUNCEMENT", "APPLICATION_FORM", "PROGRAM_BANNER"]),
  consumer: z.enum(["REPORT", "ARTIFACT", "ANNOUNCEMENT", "APPLICATION_FORM", "PROGRAM_BANNER"]),
  originalName: z.string(),
  contentType: z.string(),
  size: z.number(),
  sha256: z.string(),
}).superRefine((value, context) => {
  const validScope = value.purpose === "ANNOUNCEMENT"
    ? value.teamId === undefined && value.programId === undefined
    : value.purpose === "APPLICATION_FORM" || value.purpose === "PROGRAM_BANNER"
      ? value.teamId === undefined && value.programId !== undefined
      : value.teamId !== undefined && value.programId === undefined;
  if (!validScope || value.consumer !== value.purpose) {
    context.addIssue({ code: "custom", message: "업로드 범위를 확인해 주세요." });
  }
});

export async function POST(request: Request) {
  const actor = await getCurrentActor();
  if (!actor) return NextResponse.json({ message: "인증이 필요합니다." }, { status: 401 });
  let body: unknown;
  try {
    body = await readLimitedJson(request, maximumRequestBytes);
  } catch (error) {
    if (error instanceof RequestBodyTooLargeError) {
      return NextResponse.json({ message: error.message }, { status: 413 });
    }
    return NextResponse.json({ message: "올바른 JSON 요청이 아닙니다." }, { status: 400 });
  }
  const parsed = inputSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ message: "업로드할 파일 정보를 다시 확인해 주세요." }, { status: 400 });
  try {
    return NextResponse.json(await uploadService().create(actor, parsed.data));
  } catch (error) {
    if (error instanceof InvalidUploadError) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }
    if (error instanceof UploadNotFoundError) {
      return NextResponse.json({ message: error.message }, { status: 404 });
    }
    throw error;
  }
}
