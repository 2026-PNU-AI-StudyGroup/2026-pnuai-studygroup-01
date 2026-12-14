import { describe, expect, it } from "vitest";

import { applicationEntryName, isApplicationFormOpen } from "@/modules/program-application/domain/application-form";
import { isApplicationFormBytes, validateUpload } from "@/modules/file/domain/upload-policy";

describe("참가 신청서", () => {
  const now = new Date("2026-12-14T00:00:00Z");

  it("켜져 있고 마감 전이면 받는다", () => {
    expect(isApplicationFormOpen({ applicationFormEnabled: true, applicationFormEndsAt: null }, now)).toBe(true);
    expect(isApplicationFormOpen({ applicationFormEnabled: true, applicationFormEndsAt: new Date("2026-12-15T00:00:00Z") }, now)).toBe(true);
    expect(isApplicationFormOpen({ applicationFormEnabled: true, applicationFormEndsAt: now }, now)).toBe(false);
    expect(isApplicationFormOpen({ applicationFormEnabled: false, applicationFormEndsAt: null }, now)).toBe(false);
  });

  it("zip 이름은 학번_이름.확장자", () => {
    expect(applicationEntryName({ name: "김부산", studentNumber: "202612345" }, "신청서 최종.HWPX")).toBe("202612345_김부산.hwpx");
    expect(applicationEntryName({ name: "김부산", studentNumber: null }, "form")).toBe("김부산");
  });

  it("한컴이 깔린 Windows 의 hwpx 형식 이름도 받는다", () => {
    for (const contentType of ["application/haansofthwpx", "application/haansofthwp", ""]) {
      expect(() => validateUpload({ purpose: "APPLICATION_FORM", originalName: "form.hwpx", contentType, size: 100, sha256: "a".repeat(64) })).not.toThrow();
    }
  });

  it("한글, PDF 첫 바이트만 받는다", () => {
    expect(isApplicationFormBytes(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0]))).toBe(true);
    expect(isApplicationFormBytes(new Uint8Array([0x50, 0x4b, 0x03, 0x04]))).toBe(true);
    expect(isApplicationFormBytes(new TextEncoder().encode("%PDF-1.7"))).toBe(true);
    expect(isApplicationFormBytes(new TextEncoder().encode("<html>"))).toBe(false);
  });
});
