import { auth } from "@/modules/identity/infrastructure/auth";

// AI 도구가 OAuth 설정을 찾는 공개 주소. better-auth MCP 플러그인이 이 경로를 직접 응답한다.
export const GET = (request: Request) => auth.handler(request);
