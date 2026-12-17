import { describe, expect, it, vi } from "vitest";

import { AdvisorReviewService, AdvisorOperationError } from "@/modules/advisor/application/advisor-review";

const advisor = { id: "adv-1", role: "ADVISOR" as const };
const programEndsAt = new Date("2026-12-31T00:00:00Z");
const gradingDueAt = new Date("2026-09-30T00:00:00Z");
const now = new Date("2026-08-14T00:00:00Z");
const full = [{ criterionId: "c1", points: 10 }, { criterionId: "c2", points: 20 }];

function repository(overrides = {}) {
  return {
    findAssignment: vi.fn().mockResolvedValue({
      teamId: "team-1",
      scorable: true,
      programEndsAt,
      rubrics: [
        { id: "rubric-1", gradingDueAt, finalizedAt: null, criteria: [{ id: "c1", maxPoints: 30 }, { id: "c2", maxPoints: 70 }] },
        { id: "rubric-2", gradingDueAt: new Date("2026-08-01T00:00:00Z"), finalizedAt: null, criteria: [{ id: "d1", maxPoints: 50 }] },
      ],
    }),
    saveScores: vi.fn().mockResolvedValue(true),
    saveCell: vi.fn().mockResolvedValue(undefined),
    saveNote: vi.fn().mockResolvedValue(undefined),
    addFeedback: vi.fn().mockResolvedValue(true),
    ...overrides,
  };
}

function scoreInput(scores = full, rubricId = "rubric-1") {
  return { topicId: "t", rubricId, scores };
}

describe("AdvisorReviewService", () => {
  it("배점 초과 점수는 거부한다", async () => {
    const service = new AdvisorReviewService(repository());
    await expect(service.saveScores(advisor, scoreInput([{ criterionId: "c1", points: 31 }, { criterionId: "c2", points: 0 }]), now))
      .rejects.toBeInstanceOf(AdvisorOperationError);
  });

  it("확정 후 채점은 거부한다", async () => {
    const base = await repository().findAssignment("adv-1", "t");
    const rubrics = base.rubrics.map((rubric: { id: string }) => rubric.id === "rubric-1" ? { ...rubric, finalizedAt: new Date("2026-10-02T00:00:00Z") } : rubric);
    const repo = repository({ findAssignment: vi.fn().mockResolvedValue({ ...base, rubrics }) });
    await expect(new AdvisorReviewService(repo).saveScores(advisor, scoreInput(), new Date("2026-10-03T00:00:00Z")))
      .rejects.toThrow("확정된 채점표입니다.");
    expect(repo.saveScores).not.toHaveBeenCalled();
  });

  it("마감이 지나도 확정 전이면 폼 저장을 받는다", async () => {
    const repo = repository();
    await expect(new AdvisorReviewService(repo).saveScores(advisor, scoreInput(), new Date("2026-10-01T00:00:00Z"))).resolves.toBeUndefined();
    expect(repo.saveScores).toHaveBeenCalledWith(expect.objectContaining({ phase: "MEETING" }));
  });

  it("채점표 마감 시각 정각까지는 채점할 수 있다", async () => {
    const repo = repository();
    await new AdvisorReviewService(repo).saveScores(advisor, scoreInput(), gradingDueAt);
    expect(repo.saveScores).toHaveBeenCalledTimes(1);
  });

  it("채점표마다 단계가 따로 적용된다", async () => {
    const repo = repository();
    await new AdvisorReviewService(repo).saveScores(advisor, scoreInput([{ criterionId: "d1", points: 10 }], "rubric-2"), now);
    expect(repo.saveScores).toHaveBeenCalledWith(expect.objectContaining({ rubricId: "rubric-2", phase: "MEETING" }));
  });

  it("팀이 확정되지 않았거나 공개 전인 프로젝트는 채점을 막고 의견은 받는다", async () => {
    const base = await repository().findAssignment("adv-1", "t");
    const repo = repository({ findAssignment: vi.fn().mockResolvedValue({ ...base, scorable: false }) });
    const service = new AdvisorReviewService(repo);
    await expect(service.saveScores(advisor, scoreInput(), now)).rejects.toThrow("팀이 확정된 공개 프로젝트만 채점할 수 있습니다.");
    expect(repo.saveScores).not.toHaveBeenCalled();
    await expect(service.addFeedback(advisor, { topicId: "t", body: "좋아요" }, now)).resolves.toBeUndefined();
  });

  it("비할당 프로젝트는 거부한다", async () => {
    const service = new AdvisorReviewService(repository({ findAssignment: vi.fn().mockResolvedValue(null) }));
    await expect(service.addFeedback(advisor, { topicId: "t", body: "좋아요" }, now))
      .rejects.toBeInstanceOf(AdvisorOperationError);
  });

  it("프로그램 종료 후 피드백은 거부한다", async () => {
    const service = new AdvisorReviewService(repository());
    await expect(service.addFeedback(advisor, { topicId: "t", body: "좋아요" }, new Date("2027-01-01T00:00:00Z")))
      .rejects.toBeInstanceOf(AdvisorOperationError);
  });

  it("정상 점수는 팀·채점표와 함께 저장한다", async () => {
    const repo = repository();
    await new AdvisorReviewService(repo).saveScores(advisor, scoreInput(), now);
    expect(repo.saveScores).toHaveBeenCalledWith({
      teamId: "team-1",
      advisorId: "adv-1",
      rubricId: "rubric-1",
      scores: full,
      phase: "SCORING",
    });
  });

  it("심사하는 프로그램의 프로젝트가 아니면 거부한다", async () => {
    const repo = repository();
    repo.findAssignment.mockResolvedValue(null);
    await expect(new AdvisorReviewService(repo).saveScores({ id: "u-1", role: "STUDENT" }, scoreInput(), now))
      .rejects.toBeInstanceOf(AdvisorOperationError);
    expect(repo.saveScores).not.toHaveBeenCalled();
  });

  it("심사위원으로 지정된 교수도 같은 길로 채점한다", async () => {
    const repo = repository();
    await new AdvisorReviewService(repo).saveScores({ id: "prof-1", role: "PROFESSOR" }, scoreInput(), now);
    expect(repo.findAssignment).toHaveBeenCalledWith("prof-1", expect.any(String));
    expect(repo.saveScores).toHaveBeenCalled();
  });

  it("배정되지 않은 채점표는 거부한다", async () => {
    const repo = repository();
    await expect(new AdvisorReviewService(repo).saveScores(advisor, scoreInput(full, "rubric-x"), now))
      .rejects.toBeInstanceOf(AdvisorOperationError);
    expect(repo.saveScores).not.toHaveBeenCalled();
  });

  it("알 수 없는 채점 항목은 거부한다", async () => {
    const repo = repository();
    await expect(new AdvisorReviewService(repo).saveScores(advisor, scoreInput([{ criterionId: "c1", points: 10 }, { criterionId: "d1", points: 10 }]), now))
      .rejects.toBeInstanceOf(AdvisorOperationError);
    expect(repo.saveScores).not.toHaveBeenCalled();
  });

  it("일부 항목만 제출하면 거부한다", async () => {
    const repo = repository();
    await expect(new AdvisorReviewService(repo).saveScores(advisor, scoreInput([{ criterionId: "c1", points: 10 }]), now))
      .rejects.toBeInstanceOf(AdvisorOperationError);
    expect(repo.saveScores).not.toHaveBeenCalled();
  });

  it("채점표가 없으면 거부한다", async () => {
    const repo = repository({ findAssignment: vi.fn().mockResolvedValue({ teamId: "team-1", scorable: true, programEndsAt, rubrics: [] }) });
    await expect(new AdvisorReviewService(repo).saveScores(advisor, scoreInput(), now))
      .rejects.toThrow("채점표가 준비되지 않았습니다.");
  });

  it("빈 피드백과 4000자 초과 피드백은 거부한다", async () => {
    const service = new AdvisorReviewService(repository());
    await expect(service.addFeedback(advisor, { topicId: "t", body: "   " }, now))
      .rejects.toBeInstanceOf(AdvisorOperationError);
    await expect(service.addFeedback(advisor, { topicId: "t", body: "가".repeat(4001) }, now))
      .rejects.toBeInstanceOf(AdvisorOperationError);
  });

  it("저장에 실패하면 에러를 던진다", async () => {
    const scoreService = new AdvisorReviewService(repository({ saveScores: vi.fn().mockResolvedValue(false) }));
    await expect(scoreService.saveScores(advisor, scoreInput(), now)).rejects.toBeInstanceOf(AdvisorOperationError);
    const feedbackService = new AdvisorReviewService(repository({ addFeedback: vi.fn().mockResolvedValue(false) }));
    await expect(feedbackService.addFeedback(advisor, { topicId: "t", body: "좋아요" }, now)).rejects.toBeInstanceOf(AdvisorOperationError);
  });

  it("칸 하나만 저장할 수 있다", async () => {
    const repo = repository();
    await new AdvisorReviewService(repo).saveCell(advisor, { topicId: "t", rubricId: "rubric-1", criterionId: "c1", points: 7 }, now);
    expect(repo.saveCell).toHaveBeenCalledWith({ teamId: "team-1", advisorId: "adv-1", rubricId: "rubric-1", criterionId: "c1", points: 7, phase: "SCORING" });
  });

  it("칸 비우기는 null 로 넘긴다", async () => {
    const repo = repository();
    await new AdvisorReviewService(repo).saveCell(advisor, { topicId: "t", rubricId: "rubric-1", criterionId: "c1", points: null }, now);
    expect(repo.saveCell).toHaveBeenCalledWith(expect.objectContaining({ points: null }));
  });

  it("칸 저장도 배점을 넘으면 거부한다", async () => {
    const repo = repository();
    await expect(new AdvisorReviewService(repo).saveCell(advisor, { topicId: "t", rubricId: "rubric-1", criterionId: "c1", points: 31 }, now))
      .rejects.toBeInstanceOf(AdvisorOperationError);
    expect(repo.saveCell).not.toHaveBeenCalled();
  });

  it("없는 항목 칸은 거부한다", async () => {
    await expect(new AdvisorReviewService(repository()).saveCell(advisor, { topicId: "t", rubricId: "rubric-1", criterionId: "zz", points: 1 }, now))
      .rejects.toThrow("채점 항목을 확인해 주세요.");
  });

  it("프로그램이 끝나면 칸 저장을 거부한다", async () => {
    await expect(new AdvisorReviewService(repository()).saveCell(advisor, { topicId: "t", rubricId: "rubric-1", criterionId: "c1", points: 1 }, new Date("2027-01-01T00:00:00Z")))
      .rejects.toBeInstanceOf(AdvisorOperationError);
  });

  it("메모는 500자를 넘으면 거부한다", async () => {
    const repo = repository();
    await expect(new AdvisorReviewService(repo).saveNote(advisor, { topicId: "t", rubricId: "rubric-1", note: "가".repeat(501) }, now))
      .rejects.toBeInstanceOf(AdvisorOperationError);
    expect(repo.saveNote).not.toHaveBeenCalled();
  });

  it("메모는 공백을 자르고 빈 메모는 null 로 저장한다", async () => {
    const repo = repository();
    const service = new AdvisorReviewService(repo);
    await service.saveNote(advisor, { topicId: "t", rubricId: "rubric-1", note: "  " }, now);
    expect(repo.saveNote).toHaveBeenLastCalledWith({ teamId: "team-1", advisorId: "adv-1", rubricId: "rubric-1", note: null });
    await service.saveNote(advisor, { topicId: "t", rubricId: "rubric-1", note: " 좋음 " }, now);
    expect(repo.saveNote).toHaveBeenLastCalledWith(expect.objectContaining({ note: "좋음" }));
  });

  it("확정된 채점표는 칸 저장을 거부한다", async () => {
    const base = await repository().findAssignment("adv-1", "t");
    const rubrics = base.rubrics.map((rubric: { id: string }) => ({ ...rubric, finalizedAt: new Date("2026-10-02T00:00:00Z") }));
    const repo = repository({ findAssignment: vi.fn().mockResolvedValue({ ...base, rubrics }) });
    await expect(new AdvisorReviewService(repo).saveCell(advisor, { topicId: "t", rubricId: "rubric-1", criterionId: "c1", points: 1 }, now))
      .rejects.toThrow("확정된 채점표입니다.");
    expect(repo.saveCell).not.toHaveBeenCalled();
  });

  it("확정된 채점표는 메모도 거부한다", async () => {
    const base = await repository().findAssignment("adv-1", "t");
    const rubrics = base.rubrics.map((rubric: { id: string }) => ({ ...rubric, finalizedAt: new Date("2026-10-02T00:00:00Z") }));
    const repo = repository({ findAssignment: vi.fn().mockResolvedValue({ ...base, rubrics }) });
    await expect(new AdvisorReviewService(repo).saveNote(advisor, { topicId: "t", rubricId: "rubric-1", note: "x" }, now))
      .rejects.toThrow("확정된 채점표입니다.");
  });
});
