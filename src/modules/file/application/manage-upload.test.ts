import { describe, expect, it, vi } from "vitest";

import {
  type ObjectStorage,
  type UploadIntentRepository,
  UploadNotFoundError,
  UploadService,
} from "@/modules/file/application/manage-upload";
import { InvalidUploadError } from "@/modules/file/domain/upload-policy";

function dependencies() {
  const repository: UploadIntentRepository = {
    createForActor: vi.fn(async () => true),
    findPendingForOwner: vi.fn(),
    isCompletedForOwner: vi.fn(async () => false),
    markReady: vi.fn(async () => true),
    deletePending: vi.fn(async () => undefined),
    deleteExpiredPending: vi.fn(async () => undefined),
    deleteExpiredReady: vi.fn(async () => undefined),
    claimDeletionJobs: vi.fn(async () => []),
    completeDeletion: vi.fn(async () => undefined),
    failDeletion: vi.fn(async () => undefined),
  };
  const storage: ObjectStorage = {
    write: vi.fn(async () => undefined),
    inspect: vi.fn(),
    readPrefix: vi.fn(async () => new Uint8Array()),
    remove: vi.fn(async () => undefined),
    promote: vi.fn(async () => undefined),
  };
  return { repository, storage };
}

describe("파일 업로드", () => {
  it("권한 있는 팀원의 업로드 의도를 만들고 URL을 발급한다", async () => {
    const deps = dependencies();
    const service = new UploadService(deps.repository, deps.storage);
    const result = await service.create(
      { id: "student-1", role: "STUDENT" },
      {
        teamId: "team-1",
        purpose: "REPORT",
        originalName: "report.pdf",
        contentType: "application/pdf",
        size: 100,
        sha256: "a".repeat(64),
      },
      new Date("2026-01-01T00:00:00Z"),
    );
    expect(result.uploadUrl).toBe(`/api/uploads/${result.uploadId}/content`);
    expect(deps.repository.createForActor).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: { id: "student-1", role: "STUDENT" },
        objectKey: expect.stringMatching(/^teams\/team-1\/files\//),
        uploadObjectKey: expect.stringMatching(/^staging\/team-1\//),
      }),
    );
  });

  it("본문 전송은 소유자의 유효한 의도에만 스테이징 객체를 쓴다", async () => {
    const deps = dependencies();
    const intent = {
      id: "upload-1",
      objectKey: "teams/team-1/files/upload-1",
      uploadObjectKey: "staging/team-1/upload-1",
      contentType: "application/pdf",
      size: 100,
      sha256: "a".repeat(64),
      expiresAt: new Date("2026-01-01T00:15:00Z"),
      cleanupAfter: new Date("2026-01-02T02:15:00Z"),
    };
    vi.mocked(deps.repository.findPendingForOwner).mockResolvedValue(intent);
    const service = new UploadService(deps.repository, deps.storage);
    const actor = { id: "student-1", role: "STUDENT" } as const;
    const body = new ReadableStream<Uint8Array>();

    await service.writeContent(actor, "upload-1", body, new Date("2026-01-01T00:05:00Z"));
    expect(deps.storage.write).toHaveBeenCalledWith({
      objectKey: "staging/team-1/upload-1",
      body,
      contentType: "application/pdf",
      size: 100,
      sha256: "a".repeat(64),
    });

    await expect(
      service.writeContent(actor, "upload-1", body, new Date("2026-01-01T00:20:00Z")),
    ).rejects.toBeInstanceOf(UploadNotFoundError);

    vi.mocked(deps.repository.findPendingForOwner).mockResolvedValue(null);
    await expect(
      service.writeContent(actor, "upload-1", body, new Date("2026-01-01T00:05:00Z")),
    ).rejects.toBeInstanceOf(UploadNotFoundError);
    expect(deps.storage.write).toHaveBeenCalledTimes(1);
  });

  it("교수의 공지 첨부 업로드는 팀 없이 공지 전용 경로를 사용한다", async () => {
    const deps = dependencies();
    const service = new UploadService(deps.repository, deps.storage);
    await service.create(
      { id: "professor-1", role: "PROFESSOR" },
      {
        purpose: "ANNOUNCEMENT",
        consumer: "ANNOUNCEMENT",
        originalName: "notice.anything",
        contentType: "application/octet-stream",
        size: 100,
        sha256: "a".repeat(64),
      },
      new Date("2026-01-01T00:00:00Z"),
    );
    expect(deps.repository.createForActor).toHaveBeenCalledWith(expect.objectContaining({
      teamId: null,
      objectKey: expect.stringMatching(/^announcements\/professor-1\/files\//),
    }));
  });

  it("학생의 공지 첨부 업로드 예약을 거부한다", async () => {
    const deps = dependencies();
    const service = new UploadService(deps.repository, deps.storage);
    await expect(service.create(
      { id: "student-1", role: "STUDENT" },
      {
        purpose: "ANNOUNCEMENT",
        consumer: "ANNOUNCEMENT",
        originalName: "notice.bin",
        contentType: "application/octet-stream",
        size: 100,
        sha256: "a".repeat(64),
      },
    )).rejects.toBeInstanceOf(UploadNotFoundError);
    expect(deps.repository.createForActor).not.toHaveBeenCalled();
  });

  it("이미 완료된 동일 소유자의 재시도를 성공으로 처리한다", async () => {
    const deps = dependencies();
    vi.mocked(deps.repository.isCompletedForOwner).mockResolvedValue(true);
    const service = new UploadService(deps.repository, deps.storage);

    await expect(
      service.complete(
        { id: "student-1", role: "STUDENT" },
        "upload-1",
      ),
    ).resolves.toEqual({ uploadId: "upload-1" });
    expect(deps.storage.inspect).not.toHaveBeenCalled();
  });

  it("실제 파일 메타데이터가 다르면 예약을 유지하고 완료를 거부한다", async () => {
    const deps = dependencies();
    vi.mocked(deps.repository.findPendingForOwner).mockResolvedValue({
      id: "upload-1",
      objectKey: "teams/team-1/files/upload-1",
      uploadObjectKey: "staging/team-1/upload-1",
      contentType: "application/pdf",
      size: 100,
      sha256: "a".repeat(64),
      expiresAt: new Date("2026-01-02T00:00:00Z"),
      cleanupAfter: new Date("2026-01-03T00:00:00Z"),
    });
    vi.mocked(deps.storage.inspect).mockResolvedValue({
      contentType: "application/pdf",
      size: 99,
      sha256: "a".repeat(64),
    });
    const service = new UploadService(deps.repository, deps.storage);

    await expect(
      service.complete(
        { id: "student-1", role: "STUDENT" },
        "upload-1",
        new Date("2026-01-01T00:00:00Z"),
      ),
    ).rejects.toBeInstanceOf(UploadNotFoundError);
    expect(deps.storage.remove).not.toHaveBeenCalled();
    expect(deps.repository.deletePending).not.toHaveBeenCalled();
  });

  it("png 라고 올렸는데 내용이 png 가 아니면 완료를 거부한다", async () => {
    // 형식 칸은 브라우저가 보낸 값이다. png 로 속인 SVG 가 남으면 랜딩 벽의 sharp 가 SVG 로 읽는다.
    const deps = dependencies();
    const meta = { contentType: "image/png", size: 100, sha256: "a".repeat(64) };
    vi.mocked(deps.repository.findPendingForOwner).mockResolvedValue({
      id: "upload-1",
      objectKey: "teams/team-1/files/upload-1",
      uploadObjectKey: "staging/team-1/upload-1",
      ...meta,
      expiresAt: new Date("2026-01-02T00:00:00Z"),
      cleanupAfter: new Date("2026-01-03T00:00:00Z"),
    });
    vi.mocked(deps.storage.inspect).mockResolvedValue(meta);
    vi.mocked(deps.storage.readPrefix).mockResolvedValue(new TextEncoder().encode("<svg xmlns="));
    const service = new UploadService(deps.repository, deps.storage);

    await expect(
      service.complete({ id: "student-1", role: "STUDENT" }, "upload-1", new Date("2026-01-01T00:00:00Z")),
    ).rejects.toBeInstanceOf(UploadNotFoundError);
    expect(deps.storage.readPrefix).toHaveBeenCalledWith("staging/team-1/upload-1", 16);
    expect(deps.repository.markReady).not.toHaveBeenCalled();
  });

  it("신청서는 프로그램 경로에 두고, 한글 PDF 가 아닌 내용이면 완료를 거부한다", async () => {
    const deps = dependencies();
    const service = new UploadService(deps.repository, deps.storage);
    const meta = { contentType: "application/octet-stream", size: 100, sha256: "a".repeat(64) };
    await service.create(
      { id: "student-1", role: "STUDENT" },
      { programId: "program-1", purpose: "APPLICATION_FORM", consumer: "APPLICATION_FORM", originalName: "form.hwp", ...meta },
      new Date("2026-01-01T00:00:00Z"),
    );
    expect(deps.repository.createForActor).toHaveBeenCalledWith(expect.objectContaining({
      teamId: null,
      programId: "program-1",
      objectKey: expect.stringMatching(/^programs\/program-1\/applications\/student-1\/files\//),
    }));

    vi.mocked(deps.repository.findPendingForOwner).mockResolvedValue({
      id: "upload-1",
      objectKey: "programs/program-1/applications/student-1/files/upload-1",
      uploadObjectKey: "staging/programs/program-1/student-1/upload-1",
      ...meta,
      consumer: "APPLICATION_FORM",
      expiresAt: new Date("2026-01-02T00:00:00Z"),
      cleanupAfter: new Date("2026-01-03T00:00:00Z"),
    });
    vi.mocked(deps.storage.inspect).mockResolvedValue(meta);
    vi.mocked(deps.storage.readPrefix).mockResolvedValue(new TextEncoder().encode("<html>"));
    await expect(
      service.complete({ id: "student-1", role: "STUDENT" }, "upload-1", new Date("2026-01-01T00:00:00Z")),
    ).rejects.toBeInstanceOf(InvalidUploadError);
    expect(deps.repository.markReady).not.toHaveBeenCalled();
  });

  it("프로그램 배너는 관리자만 만들고 프로그램 배너 경로에 둔다", async () => {
    const deps = dependencies();
    const service = new UploadService(deps.repository, deps.storage);
    const input = {
      programId: "program-1",
      purpose: "PROGRAM_BANNER" as const,
      originalName: "banner.png",
      contentType: "image/png",
      size: 100,
      sha256: "a".repeat(64),
    };
    await expect(service.create({ id: "student-1", role: "STUDENT" }, input)).rejects.toBeInstanceOf(UploadNotFoundError);
    expect(deps.repository.createForActor).not.toHaveBeenCalled();

    await service.create({ id: "admin-1", role: "ADMIN" }, input);
    expect(deps.repository.createForActor).toHaveBeenCalledWith(expect.objectContaining({
      teamId: null,
      programId: "program-1",
      purpose: "PROGRAM_BANNER",
      objectKey: expect.stringMatching(/^programs\/program-1\/banners\/admin-1\/files\//),
      uploadObjectKey: expect.stringMatching(/^staging\/programs\/program-1\/banners\/admin-1\//),
    }));
  });

  it("PNG 로 속인 배너는 완료를 거부한다", async () => {
    const deps = dependencies();
    const meta = { contentType: "image/png", size: 100, sha256: "a".repeat(64) };
    vi.mocked(deps.repository.findPendingForOwner).mockResolvedValue({
      id: "upload-1",
      objectKey: "programs/program-1/banners/admin-1/files/upload-1",
      uploadObjectKey: "staging/programs/program-1/banners/admin-1/upload-1",
      ...meta,
      consumer: "PROGRAM_BANNER",
      expiresAt: new Date("2026-01-02T00:00:00Z"),
      cleanupAfter: new Date("2026-01-03T00:00:00Z"),
    });
    vi.mocked(deps.storage.inspect).mockResolvedValue(meta);
    vi.mocked(deps.storage.readPrefix).mockResolvedValue(new TextEncoder().encode("just text"));
    const service = new UploadService(deps.repository, deps.storage);

    await expect(
      service.complete({ id: "admin-1", role: "ADMIN" }, "upload-1", new Date("2026-01-01T00:00:00Z")),
    ).rejects.toBeInstanceOf(UploadNotFoundError);
    expect(deps.repository.markReady).not.toHaveBeenCalled();
  });

  it("스토리지 복사는 DB 트랜잭션 밖에서 먼저 끝내고 그다음 짧게 완료 표시한다", async () => {
    const deps = dependencies();
    const intent = {
      id: "upload-1",
      objectKey: "teams/team-1/files/upload-1",
      uploadObjectKey: "staging/team-1/upload-1",
      contentType: "application/pdf",
      size: 100,
      sha256: "a".repeat(64),
      expiresAt: new Date("2026-01-02T00:00:00Z"),
      cleanupAfter: new Date("2026-01-03T00:00:00Z"),
    };
    vi.mocked(deps.repository.findPendingForOwner).mockResolvedValue(intent);
    vi.mocked(deps.storage.inspect).mockResolvedValue({
      contentType: "application/pdf",
      size: 100,
      sha256: "a".repeat(64),
    });
    const service = new UploadService(deps.repository, deps.storage);
    const now = new Date("2026-01-01T00:00:00Z");

    await expect(
      service.complete({ id: "student-1", role: "STUDENT" }, "upload-1", now),
    ).resolves.toEqual({ uploadId: "upload-1" });

    expect(deps.storage.promote).toHaveBeenCalledWith(intent.uploadObjectKey, intent.objectKey);
    expect(deps.repository.markReady).toHaveBeenCalledWith("upload-1", "student-1", now);
    expect(vi.mocked(deps.storage.promote).mock.invocationCallOrder[0])
      .toBeLessThan(vi.mocked(deps.repository.markReady).mock.invocationCallOrder[0]);
  });

  it("완료 표시가 거절되면 복사해 둔 객체를 지운다", async () => {
    const deps = dependencies();
    vi.mocked(deps.repository.findPendingForOwner).mockResolvedValue({
      id: "upload-1",
      objectKey: "teams/team-1/files/upload-1",
      uploadObjectKey: "staging/team-1/upload-1",
      contentType: "application/pdf",
      size: 100,
      sha256: "a".repeat(64),
      expiresAt: new Date("2026-01-02T00:00:00Z"),
      cleanupAfter: new Date("2026-01-03T00:00:00Z"),
    });
    vi.mocked(deps.storage.inspect).mockResolvedValue({
      contentType: "application/pdf",
      size: 100,
      sha256: "a".repeat(64),
    });
    vi.mocked(deps.repository.markReady).mockResolvedValue(false);
    const service = new UploadService(deps.repository, deps.storage);

    await expect(
      service.complete({ id: "student-1", role: "STUDENT" }, "upload-1", new Date("2026-01-01T00:00:00Z")),
    ).rejects.toBeInstanceOf(UploadNotFoundError);
    expect(deps.storage.remove).toHaveBeenCalledWith("teams/team-1/files/upload-1");
  });

  it("만료 예약과 24시간 동안 첨부되지 않은 완료 파일을 정리한다", async () => {
    const deps = dependencies();
    const service = new UploadService(deps.repository, deps.storage);
    const now = new Date("2026-01-03T00:00:00Z");

    await service.cleanup(now);

    expect(deps.repository.deleteExpiredPending).toHaveBeenCalledWith(now, 100);
    expect(deps.repository.deleteExpiredReady).toHaveBeenCalledWith(
      new Date("2026-01-02T00:00:00Z"),
      100,
    );
  });
});
