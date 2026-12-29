import { NextResponse } from "next/server";

import { getCurrentActor } from "@/modules/identity/infrastructure/current-actor";
import {
  hasCompletedStudentOnboarding,
  requireCompletedStudentOnboarding,
} from "@/modules/identity/infrastructure/student-onboarding-guard";

export async function getCurrentOperationalActor() {
  const actor = await getCurrentActor();
  return actor ? requireCompletedStudentOnboarding(actor) : null;
}

// API 라우트용. fetch 호출자는 redirect 를 따라가지 않으므로 401·403 JSON 으로 돌려준다.
export async function getCurrentOperationalApiActor() {
  const actor = await getCurrentActor();
  if (!actor) return NextResponse.json({ message: "인증이 필요합니다." }, { status: 401 });
  if (!(await hasCompletedStudentOnboarding(actor))) {
    return NextResponse.json({ message: "개인정보 수집 동의와 가입 정보 입력을 먼저 마쳐 주세요." }, { status: 403 });
  }
  return actor;
}
