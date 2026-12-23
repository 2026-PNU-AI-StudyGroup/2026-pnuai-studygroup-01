import { NextResponse } from "next/server";

import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import { loadApplicationImage } from "@/modules/program-application/infrastructure/prisma-application-admin";
import { prisma } from "@/shared/infrastructure/database/prisma";

// 신청서 질문에 붙인 이미지. 개인정보가 아닌 양식 내용이라 로그인한 사람이면 본다.
export async function GET(_request: Request, { params }: { params: Promise<{ imageId: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) return NextResponse.json({ message: "인증이 필요합니다." }, { status: 401 });
  const { imageId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(imageId)) return new Response(null, { status: 404 });
  const image = await loadApplicationImage(prisma, imageId);
  if (!image) return new Response(null, { status: 404 });
  return new Response(Buffer.from(image.bytes), {
    headers: {
      "Content-Type": image.contentType,
      "Content-Disposition": "inline",
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
