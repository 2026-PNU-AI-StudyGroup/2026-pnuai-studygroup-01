import { describe, expect, it } from "vitest";
import { mixesTestAndRealAccounts } from "./test-account-mixing";

const client = (flags: Record<string, boolean>) => ({
  user: { findMany: async ({ where }: { where: { id: { in: string[] } } }) => where.id.in.map((id) => ({ isTestAccount: flags[id]! })) },
}) as never;

describe("임시 계정과 실제 계정 섞임", () => {
  it("한쪽만 임시 계정이면 섞인 것이다", async () => {
    expect(await mixesTestAndRealAccounts(client({ owner: false, test: true }), "owner", ["test"])).toBe(true);
    expect(await mixesTestAndRealAccounts(client({ owner: true, real: false }), "owner", ["real"])).toBe(true);
  });

  it("모두 같은 쪽이면 섞이지 않았다", async () => {
    expect(await mixesTestAndRealAccounts(client({ owner: false, a: false, b: false }), "owner", ["a", "b"])).toBe(false);
    expect(await mixesTestAndRealAccounts(client({ owner: true, a: true }), "owner", ["a"])).toBe(false);
  });
});
