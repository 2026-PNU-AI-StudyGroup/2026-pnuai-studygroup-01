export type FilePurpose = "REPORT" | "ARTIFACT" | "ANNOUNCEMENT" | "APPLICATION_FORM" | "PROGRAM_BANNER";
export type UploadConsumer = FilePurpose;

export const ANNOUNCEMENT_ATTACHMENT_MAX_BYTES = 500 * 1024 * 1024;
export const ANNOUNCEMENT_ATTACHMENT_MAX_COUNT = 5;
export const ARTIFACT_MAX_BYTES = 100 * 1024 * 1024;
export const SHOWCASE_IMAGE_MAX_BYTES = 20 * 1024 * 1024;
export const APPLICATION_FORM_MAX_BYTES = 20 * 1024 * 1024;
export const PROGRAM_BANNER_MAX_BYTES = 5 * 1024 * 1024;

const REPORT_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
// 신청서는 형식 칸을 보지 않는다. 한글 파일 형식 이름이 PC 마다 다르다(한컴이 깐 Windows 는
// application/haansofthwpx, 없는 PC 는 빈 값). 대신 complete 에서 첫 바이트를 본다(isApplicationFormBytes).
// 내려줄 때는 attachment 와 nosniff 라 형식 칸이 무엇이든 브라우저가 열어 실행하지 않는다.
const ARTIFACT_TYPES = new Set([
  ...REPORT_TYPES,
  "application/zip",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "image/png",
  "image/jpeg",
  "image/webp",
]);
// 브라우저가 같은 파일에 다른 MIME 타입을 보고한다. Windows 의 Chrome·Edge 는 레지스트리
// (HKCR\.zip 의 Content Type) 를 따라 .zip 을 application/x-zip-compressed 로 준다.
// 허용 목록에 application/zip 만 있어서 Windows 학생은 소스 코드 zip 을 아예 올릴 수 없었고,
// 오류 문구가 용량을 지목해 원인을 오해하게 만들었다.
//
// 검사 전에 표준 타입으로 바꾼다. 반환값도 정규화된 타입이라 저장·내려보내기까지 한 가지로
// 통일된다. 확장자는 보지 않는다 — 이름을 믿는 순간 다른 문제가 생긴다.
const CONTENT_TYPE_ALIASES = new Map([
  ["application/x-zip-compressed", "application/zip"],
  ["application/x-zip", "application/zip"],
  ["image/jpg", "image/jpeg"],
]);

const RASTER_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type RasterImageType = (typeof RASTER_IMAGE_TYPES)[number];

/**
 * 파일 앞부분 바이트로 실제 이미지 형식을 읽는다. 아니면 null.
 *
 * 형식 칸은 브라우저가 보낸 값이라 믿을 수 없다. png 로 속인 SVG 를 sharp 가 받으면
 * 내용을 보고 SVG 로 읽어 librsvg 까지 간다.
 */
export function detectRasterImageType(bytes: Uint8Array): RasterImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value)) return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) return "image/webp";
  return null;
}

/** 한글(HWP 는 OLE, HWPX 는 zip) 또는 PDF 의 첫 바이트인지 본다. */
export function isApplicationFormBytes(bytes: Uint8Array): boolean {
  const starts = (signature: number[]) => signature.every((value, index) => bytes[index] === value);
  return starts([0xd0, 0xcf, 0x11, 0xe0]) || starts([0x50, 0x4b, 0x03, 0x04]) || starts([0x25, 0x50, 0x44, 0x46]);
}

/** 이미지라고 올린 파일이면 내용도 그 형식이어야 한다. 이미지가 아니면 보지 않는다. */
export function matchesDeclaredImageType(contentType: string, prefix: Uint8Array): boolean {
  if (!(RASTER_IMAGE_TYPES as readonly string[]).includes(contentType)) return true;
  return detectRasterImageType(prefix) === contentType;
}

export function normalizeUploadContentType(contentType: string): string {
  const trimmed = contentType.trim().toLowerCase();
  return CONTENT_TYPE_ALIASES.get(trimmed) ?? trimmed;
}

export class InvalidUploadError extends Error {
  constructor(message = "허용되지 않은 파일입니다.") {
    super(message);
    this.name = "InvalidUploadError";
  }
}

export function validateUpload(input: {
  purpose: FilePurpose;
  consumer?: UploadConsumer;
  originalName: string;
  contentType: string;
  size: number;
  sha256: string;
}) {
  const originalName = input.originalName.trim();
  const consumer = input.consumer ?? input.purpose;
  const contentType = normalizeUploadContentType(input.contentType) || "application/octet-stream";
  const allowedTypes = consumer === "REPORT"
    ? REPORT_TYPES
    : consumer === "ARTIFACT"
      ? ARTIFACT_TYPES
      : consumer === "PROGRAM_BANNER"
        ? new Set<string>(RASTER_IMAGE_TYPES)
        : null;
  const maxSize = consumer === "REPORT"
    ? 25 * 1024 * 1024
    : consumer === "ARTIFACT"
      ? ARTIFACT_MAX_BYTES
      : consumer === "APPLICATION_FORM"
        ? APPLICATION_FORM_MAX_BYTES
        : consumer === "PROGRAM_BANNER"
          ? PROGRAM_BANNER_MAX_BYTES
          : ANNOUNCEMENT_ATTACHMENT_MAX_BYTES;
  const expectedPurpose: FilePurpose = consumer;
  if (
    originalName.length < 1 ||
    originalName.length > 255 ||
    // 이름은 압축 묶음 항목 경로로도 쓰인다. 폴더 구분자와 ../ 로 시작하는 이름은 받지 않는다.
    /[/\\\0]/.test(originalName) ||
    originalName.startsWith("..") ||
    input.purpose !== expectedPurpose ||
    contentType.length > 255 ||
    (allowedTypes !== null && !allowedTypes.has(contentType)) ||
    !Number.isSafeInteger(input.size) ||
    input.size < 1 ||
    input.size > maxSize ||
    !/^[0-9a-f]{64}$/.test(input.sha256)
  ) {
    throw new InvalidUploadError();
  }
  return { ...input, consumer, originalName, contentType };
}
