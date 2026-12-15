import { createHmac, timingSafeEqual } from "node:crypto";

// AI 도구 안의 언어 모델은 MCP 토큰을 볼 수 없다. 그래서 파일을 올리고 받을 때는
// 사람 한 명, 대상 하나, 15분짜리 서명 링크를 따로 준다. curl 이나 브라우저로 바로 연다.

export type McpFileLinkKind = "upload" | "file" | "project" | "program";

export type McpFileLinkPayload = {
  kind: McpFileLinkKind;
  /** upload: uploadId, file: fileId, project: projectId, program: programId */
  id: string;
  userId: string;
  /** program 내려받기에서 고른 팀. 쉼표로 이은 id. */
  teams?: string;
  expiresAt: number;
};

export const MCP_FILE_LINK_TTL_MS = 15 * 60_000;

function signature(secret: string, payload: McpFileLinkPayload) {
  // 칸 경계가 섞이지 않게 JSON 배열로 묶는다.
  const message = JSON.stringify([payload.kind, payload.id, payload.userId, payload.teams ?? "", payload.expiresAt]);
  return createHmac("sha256", secret).update(message).digest("base64url");
}

export function signMcpFileLink(secret: string, baseUrl: string, payload: McpFileLinkPayload) {
  const path = payload.kind === "upload" ? `/api/mcp/uploads/${payload.id}` : "/api/mcp/files";
  const url = new URL(path, baseUrl);
  if (payload.kind !== "upload") {
    url.searchParams.set("kind", payload.kind);
    url.searchParams.set("id", payload.id);
  }
  if (payload.teams) url.searchParams.set("teams", payload.teams);
  url.searchParams.set("u", payload.userId);
  url.searchParams.set("e", String(payload.expiresAt));
  url.searchParams.set("s", signature(secret, payload));
  return url.toString();
}

/** 서명이 맞고 만료 전이면 내용을, 아니면 null. */
export function verifyMcpFileLink(
  secret: string,
  input: { kind: string | null; id: string | null; userId: string | null; teams: string | null; expiresAt: string | null; signature: string | null },
  now = Date.now(),
): McpFileLinkPayload | null {
  const kinds: McpFileLinkKind[] = ["upload", "file", "project", "program"];
  const kind = kinds.find((candidate) => candidate === input.kind);
  const expiresAt = Number(input.expiresAt);
  if (!kind || !input.id || !input.userId || !input.signature || !Number.isFinite(expiresAt) || expiresAt < now) return null;
  const payload: McpFileLinkPayload = { kind, id: input.id, userId: input.userId, expiresAt, ...(input.teams ? { teams: input.teams } : {}) };
  const expected = Buffer.from(signature(secret, payload));
  const actual = Buffer.from(input.signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual) ? payload : null;
}
