import { describe, expect, it } from "vitest";

import { signMcpFileLink, verifyMcpFileLink } from "@/modules/ai-access/domain/mcp-file-link";

const secret = "s".repeat(32);
const now = 1_000_000;

function read(url: string, kind?: string) {
  const parsed = new URL(url);
  const query = parsed.searchParams;
  return {
    kind: kind ?? query.get("kind"),
    id: query.get("id") ?? parsed.pathname.split("/").pop() ?? null,
    userId: query.get("u"),
    teams: query.get("teams"),
    expiresAt: query.get("e"),
    signature: query.get("s"),
  };
}

describe("MCP 파일 링크", () => {
  const url = signMcpFileLink(secret, "https://aipms.test", { kind: "program", id: "prog", userId: "admin", teams: "a,b", expiresAt: now + 60_000 });

  it("서명한 그대로면 통과한다", () => {
    expect(verifyMcpFileLink(secret, read(url), now)).toEqual({ kind: "program", id: "prog", userId: "admin", teams: "a,b", expiresAt: now + 60_000 });
  });

  it("올리기 링크는 경로의 uploadId 로 확인한다", () => {
    const upload = signMcpFileLink(secret, "https://aipms.test", { kind: "upload", id: "up1", userId: "student", expiresAt: now + 60_000 });
    expect(new URL(upload).pathname).toBe("/api/mcp/uploads/up1");
    expect(verifyMcpFileLink(secret, read(upload, "upload"), now)?.id).toBe("up1");
  });

  it("사람, 대상, 팀을 바꾸거나 만료되면 막는다", () => {
    expect(verifyMcpFileLink(secret, { ...read(url), userId: "other" }, now)).toBeNull();
    expect(verifyMcpFileLink(secret, { ...read(url), id: "other" }, now)).toBeNull();
    expect(verifyMcpFileLink(secret, { ...read(url), teams: "a,b,c" }, now)).toBeNull();
    expect(verifyMcpFileLink(secret, read(url), now + 120_000)).toBeNull();
    expect(verifyMcpFileLink("x".repeat(32), read(url), now)).toBeNull();
  });

  it("칸 경계를 옮겨 다른 링크의 서명을 쓸 수 없다", () => {
    const forged = signMcpFileLink(secret, "https://aipms.test", { kind: "file", id: "file1\nvictim\n", userId: "attacker", expiresAt: now + 60_000 });
    const sig = new URL(forged).searchParams.get("s");
    expect(verifyMcpFileLink(secret, { kind: "file", id: "file1", userId: "victim", teams: "\nattacker\n", expiresAt: String(now + 60_000), signature: sig }, now)).toBeNull();
  });
});
