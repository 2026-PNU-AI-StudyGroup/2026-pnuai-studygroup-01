import { describe, expect, it } from "vitest";

import { ARTIFACT_MAX_BYTES, InvalidUploadError, matchesDeclaredImageType, validateUpload } from "@/modules/file/domain/upload-policy";

const valid = {
  purpose: "REPORT" as const,
  originalName: " report.pdf ",
  contentType: "application/pdf",
  size: 1024,
  sha256: "a".repeat(64),
};

describe("파일 업로드 정책", () => {
  it("보고서 파일 정보를 정규화한다", () => {
    expect(validateUpload(valid).originalName).toBe("report.pdf");
  });

  it.each([
    { ...valid, contentType: "text/html" },
    { ...valid, size: 0 },
    { ...valid, size: 25 * 1024 * 1024 + 1 },
    { ...valid, sha256: "invalid" },
  ])("허용 범위를 벗어난 보고서 파일을 거부한다", (input) => {
    expect(() => validateUpload(input)).toThrow(InvalidUploadError);
  });

  it.each(["../../evil.pdf", "a/b.pdf", "a\\b.pdf", "a\0b.pdf", "..pdf"])("경로로 읽히는 파일 이름 %j 을 거부한다", (originalName) => {
    expect(() => validateUpload({ ...valid, originalName })).toThrow(InvalidUploadError);
  });

  it("이름 가운데 점 두 개는 받는다", () => {
    expect(validateUpload({ ...valid, originalName: "final..v2.pdf" }).originalName).toBe("final..v2.pdf");
  });

  it("공지 첨부는 형식을 제한하지 않고 비어 있는 MIME을 보정한다", () => {
    expect(validateUpload({
      purpose: "ANNOUNCEMENT",
      consumer: "ANNOUNCEMENT",
      originalName: "installer.unknown",
      contentType: "",
      size: 500 * 1024 * 1024,
      sha256: "b".repeat(64),
    })).toMatchObject({ contentType: "application/octet-stream" });
  });

  it.each([0, 500 * 1024 * 1024 + 1])("공지 첨부의 용량 제한을 적용한다", (size) => {
    expect(() => validateUpload({
      purpose: "ANNOUNCEMENT",
      consumer: "ANNOUNCEMENT",
      originalName: "file.bin",
      contentType: "application/octet-stream",
      size,
      sha256: "b".repeat(64),
    })).toThrow(InvalidUploadError);
  });

  it.each([ARTIFACT_MAX_BYTES, ARTIFACT_MAX_BYTES + 1])("일반 결과물은 최대 100MB로 제한한다", (size) => {
    const validation = () => validateUpload({
      purpose: "ARTIFACT",
      consumer: "ARTIFACT",
      originalName: "artifact.zip",
      contentType: "application/zip",
      size,
      sha256: "c".repeat(64),
    });
    if (size === ARTIFACT_MAX_BYTES) expect(validation).not.toThrow();
    else expect(validation).toThrow(InvalidUploadError);
  });

  // Windows 의 Chrome·Edge 는 레지스트리를 따라 .zip 을 application/x-zip-compressed 로
  // 보고한다. 허용 목록에 application/zip 만 있어서 Windows 학생은 소스 코드 zip 을 아예
  // 올릴 수 없었다.
  it.each([
    ["application/x-zip-compressed", "application/zip"],
    ["application/x-zip", "application/zip"],
    ["APPLICATION/ZIP", "application/zip"],
    ["image/jpg", "image/jpeg"],
  ])("브라우저가 보고하는 %s 를 %s 로 받아들인다", (reported, stored) => {
    expect(validateUpload({
      purpose: "ARTIFACT",
      consumer: "ARTIFACT",
      originalName: "artifact.zip",
      contentType: reported,
      size: 1024,
      sha256: "d".repeat(64),
    })).toMatchObject({ contentType: stored });
  });

  it("정규화해도 허용 목록에 없는 타입은 그대로 막는다", () => {
    expect(() => validateUpload({
      purpose: "ARTIFACT",
      consumer: "ARTIFACT",
      originalName: "artifact.exe",
      contentType: "application/x-msdownload",
      size: 1024,
      sha256: "e".repeat(64),
    })).toThrow(InvalidUploadError);
  });
});

describe("matchesDeclaredImageType", () => {
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const svg = new TextEncoder().encode("<svg xmlns=\"http://www.w3.org/2000/svg\">");

  it("이미지라고 올린 파일은 내용도 그 형식이어야 한다", () => {
    expect(matchesDeclaredImageType("image/png", png)).toBe(true);
    expect(matchesDeclaredImageType("image/png", svg)).toBe(false);
    expect(matchesDeclaredImageType("image/jpeg", png)).toBe(false);
  });

  it("이미지가 아닌 파일은 내용을 보지 않는다", () => {
    expect(matchesDeclaredImageType("application/pdf", svg)).toBe(true);
  });
});

describe("프로그램 배너", () => {
  const base = { purpose: "PROGRAM_BANNER" as const, originalName: "banner.png", sha256: "f".repeat(64) };

  it("PNG·JPEG·WebP 5MB 이하만 받는다", () => {
    expect(() => validateUpload({ ...base, contentType: "image/png", size: 1024 * 1024 })).not.toThrow();
    expect(() => validateUpload({ ...base, contentType: "image/png", size: 6 * 1024 * 1024 })).toThrow(InvalidUploadError);
    expect(() => validateUpload({ ...base, contentType: "application/pdf", size: 1024 })).toThrow(InvalidUploadError);
  });
});
