import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

// 로그인이 필요한 화면을 로그인 없이 열면(메일 알림 링크 등) 첫 화면으로 보내되 가려던 주소를 붙인다.
// 화면마다 있는 redirect("/sign-in") 은 그대로 두고, 쿠키가 아예 없는 경우만 여기서 먼저 받는다.
// shortcut: 쿠키는 있는데 만료된 세션은 예전처럼 첫 화면으로만 간다. 자주 보이면 화면 쪽 redirect 도 next 를 붙인다.
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  const target = new URL("/", request.url);
  target.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(target);
}

export const config = {
  matcher: [
    "/projects/:path*",
    "/topics/:path*",
    "/dashboard/:path*",
    "/professor/:path*",
    "/advisor/:path*",
    "/announcements/:path*",
    "/notifications/:path*",
    "/account/:path*",
    "/teams/:path*",
    "/recruitments/:path*",
    "/admin/:path*",
    "/project-approvals/:path*",
  ],
};
