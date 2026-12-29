import { describe, expect, it, vi } from "vitest";

import type { PrismaClient } from "@/generated/prisma/client";
import { PrismaProjectVotingRepository } from "@/modules/project-voting/infrastructure/prisma-project-voting-repository";

type ResultTopic = {
  id: string;
  title: string;
  description: string;
  projectTeam: { name: string } | null;
  divisionId: string | null;
  division: { name: string; position: number } | null;
  _count: { votes: number };
};

function client(topics: ResultTopic[] = [{
  id: "topic-1",
  title: "프로젝트",
  description: "설명",
  projectTeam: { name: "알파팀" },
  divisionId: null,
  division: null,
  _count: { votes: 1 },
}]) {
  return {
    projectProgram: {
      findUnique: vi.fn().mockResolvedValue({
        id: "program-1",
        name: "캡스톤",
        votingPolicy: {
          startsAt: new Date("2026-08-01T00:00:00Z"),
          endsAt: new Date("2026-08-31T00:00:00Z"),
          voteLimit: 3,
          voteLimitScope: "PROGRAM",
          selfVotingAllowed: false,
          resultsVisibleDuringVoting: false,
          resultsVisibleAfterVoting: true,
        },
      }),
    },
    topic: {
      findMany: vi.fn().mockResolvedValue(topics),
    },
    projectVote: {
      count: vi.fn().mockResolvedValue(1),
      groupBy: vi.fn().mockResolvedValue([{ voterId: "voter-1" }]),
      findMany: vi.fn().mockResolvedValue([{ topicId: "topic-1", voter: { id: "voter-1", name: "김학생", email: "student@example.com", role: "STUDENT" } }]),
    },
  } as unknown as PrismaClient;
}

function voteClient(role: string, voteLimit: number, staffVoteLimit: number, options: {
  currentTopicIds?: string[];
  targetPublishedAt?: Date | null;
  /** 지금도 후보인 프로젝트. 기본은 던진 표 전부. */
  votableTopicIds?: string[];
  /** 자문위원이 이 프로그램에 불려 있는지. 기본은 초대돼 있다고 본다. */
  advisorInvited?: boolean;
} = {}) {
  const currentTopicIds = options.currentTopicIds ?? ["topic-1"];
  const votableTopicIds = options.votableTopicIds ?? currentTopicIds;
  const transaction = {
    $queryRaw: vi.fn()
      .mockResolvedValueOnce([{ id: "voter-1", role }])
      .mockResolvedValueOnce([{
        programId: "program-1",
        startsAt: new Date("2026-08-01T00:00:00Z"),
        endsAt: new Date("2026-08-31T00:00:00Z"),
        voteLimit,
        staffVoteLimit,
        voteLimitScope: "PROGRAM",
        selfVotingAllowed: false,
        resultsVisibleDuringVoting: false,
        resultsVisibleAfterVoting: true,
      }])
      .mockResolvedValueOnce(currentTopicIds.map((topicId) => ({ topicId }))),
    topic: {
      findFirst: vi.fn().mockResolvedValue({
        id: "topic-2",
        divisionId: null,
        authorId: "professor-1",
        managerId: "professor-1",
        publishedAt: options.targetPublishedAt === undefined ? new Date("2026-07-01T00:00:00Z") : options.targetPublishedAt,
        status: "ACTIVE",
        division: null,
        program: { endsAt: new Date("2026-12-31T00:00:00Z") },
        assistants: [],
        approvalRequests: [],
        projectTeam: null,
      }),
      // setVote 는 topic.findMany 를 두 번 부른다. 분과를 알아내는 조회와, 그 중 지금도
      // 후보인 것만 고르는 조회다. 후자에는 후보 조건(publishedAt 등)이 붙는다.
      findMany: vi.fn().mockImplementation(({ where }: { where: { id: { in: string[] }; publishedAt?: unknown } }) => {
        const ids = where.id.in;
        return Promise.resolve(where.publishedAt === undefined
          ? ids.map((id) => ({ id, divisionId: null }))
          : ids.filter((id) => votableTopicIds.includes(id)).map((id) => ({ id })));
      }),
    },
    projectVote: {
      create: vi.fn().mockResolvedValue({ id: "vote-1" }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    programAdvisorInvitation: {
      findFirst: vi.fn().mockResolvedValue((options.advisorInvited ?? true) ? { id: "invitation-1" } : null),
    },
  };
  const client = { $transaction: vi.fn(async (run: (value: typeof transaction) => unknown) => run(transaction)) };
  return { client: client as unknown as PrismaClient, transaction };
}

describe("PrismaProjectVotingRepository 표 반영", () => {
  const addInput = { programId: "program-1", voterId: "voter-1", topicId: "topic-2", intent: "ADD" as const, votedAt: new Date("2026-08-10T00:00:00Z") };
  const removeInput = { ...addInput, intent: "REMOVE" as const };

  it("외부 심사위원에게는 staffVoteLimit을 적용해 한 표 더 받는다", async () => {
    const { client, transaction } = voteClient("ADVISOR", 1, 5);
    await expect(new PrismaProjectVotingRepository(client).setVote(addInput)).resolves.toMatchObject({
      status: "SAVED",
      voted: true,
      selectedTopicIds: ["topic-1", "topic-2"],
      remainingVotes: 3,
    });
    expect(transaction.projectVote.create).toHaveBeenCalled();
  });

  // 화면에서 감추는 것만으로는 부족하다. 링크를 아는 위원이 다른 프로그램에 직접 요청을
  // 보낼 수 있으므로 표를 쓰는 자리에서 초대를 다시 확인한다.
  it("초대받지 않은 프로그램에서는 외부 심사위원의 표를 받지 않는다", async () => {
    const { client, transaction } = voteClient("ADVISOR", 1, 5, { advisorInvited: false });
    await expect(new PrismaProjectVotingRepository(client).setVote(addInput))
      .resolves.toEqual({ status: "NOT_INVITED" });
    expect(transaction.projectVote.create).not.toHaveBeenCalled();
    expect(transaction.projectVote.deleteMany).not.toHaveBeenCalled();
  });

  it("임시 학생 계정의 표는 받지 않는다", async () => {
    const { client, transaction } = voteClient("STUDENT", 1, 5);
    transaction.$queryRaw.mockReset().mockResolvedValueOnce([{ id: "voter-1", role: "STUDENT", isTestAccount: true }]);
    await expect(new PrismaProjectVotingRepository(client).setVote(addInput))
      .resolves.toEqual({ status: "TEST_ACCOUNT" });
    expect(transaction.projectVote.create).not.toHaveBeenCalled();
  });

  // 운영진이 프로젝트를 비공개로 내리면 후보 목록에서 빠지지만 표는 남는다. 그런데 한도가
  // 남은 표를 전부 세고 있어서, 화면에 카드가 없는 표가 자리를 계속 차지했다. 취소 버튼이
  // 놓일 카드가 없으니 투표자는 그 자리를 되찾을 수 없었고 이유도 알 수 없었다.
  it("후보에서 내려간 프로젝트의 표는 한도를 차지하지 않는다", async () => {
    // 학생 한도 1표. topic-1 에 이미 던졌지만 그 프로젝트가 후보에서 내려갔다.
    const { client, transaction } = voteClient("STUDENT", 1, 5, {
      currentTopicIds: ["topic-1"],
      votableTopicIds: [],
    });
    await expect(new PrismaProjectVotingRepository(client).setVote(addInput)).resolves.toMatchObject({
      status: "SAVED",
      voted: true,
      selectedTopicIds: ["topic-2"],
      remainingVotes: 0,
    });
    expect(transaction.projectVote.create).toHaveBeenCalled();
  });

  it("후보로 남아 있는 표는 그대로 한도를 차지한다", async () => {
    const { client } = voteClient("STUDENT", 1, 5, {
      currentTopicIds: ["topic-1"],
      votableTopicIds: ["topic-1"],
    });
    await expect(new PrismaProjectVotingRepository(client).setVote(addInput)).resolves.toMatchObject({
      status: "VOTE_LIMIT_REACHED",
      voteLimit: 1,
    });
  });

  it("학생은 기존 voteLimit을 넘기면 한도 초과로 돌려준다", async () => {
    const { client, transaction } = voteClient("STUDENT", 1, 5);
    await expect(new PrismaProjectVotingRepository(client).setVote(addInput)).resolves.toMatchObject({
      status: "VOTE_LIMIT_REACHED",
      voteLimit: 1,
    });
    expect(transaction.projectVote.create).not.toHaveBeenCalled();
  });

  it("지금 던져 둔 표는 저장소가 직접 읽는다", async () => {
    // 화면이 계산한 집합을 받지 않는다. 그 집합은 트랜잭션 밖에서 만들어지므로
    // 탭 두 개가 겹치면 먼저 저장된 표를 지운다.
    const { client, transaction } = voteClient("STUDENT", 5, 5, { currentTopicIds: ["topic-9"] });
    await expect(new PrismaProjectVotingRepository(client).setVote(addInput)).resolves.toMatchObject({
      status: "SAVED",
      selectedTopicIds: ["topic-9", "topic-2"],
    });
    const lockedRead = transaction.$queryRaw.mock.calls[2][0] as { strings: string[] };
    expect(lockedRead.strings.join("")).toContain("FOR UPDATE");
  });

  it("이미 던진 표는 후보 자격을 다시 묻지 않고 취소한다", async () => {
    // 프로젝트가 비공개로 바뀐 뒤에도 자기 표는 뺄 수 있어야 한다.
    const { client, transaction } = voteClient("STUDENT", 1, 5, { currentTopicIds: ["topic-2"], targetPublishedAt: null });
    await expect(new PrismaProjectVotingRepository(client).setVote(removeInput)).resolves.toMatchObject({
      status: "SAVED",
      voted: false,
      selectedTopicIds: [],
      remainingVotes: 1,
    });
    expect(transaction.projectVote.deleteMany).toHaveBeenCalled();
    expect(transaction.projectVote.create).not.toHaveBeenCalled();
  });

  it("이미 던진 표에 다시 넣기를 요청하면 그대로 둔다", async () => {
    // 탭 두 개가 같은 "투표하기" 를 누르면 나중 요청도 넣기로 온다. 뒤집으면 표가 사라진다.
    const { client, transaction } = voteClient("STUDENT", 5, 5, { currentTopicIds: ["topic-2"] });
    await expect(new PrismaProjectVotingRepository(client).setVote(addInput)).resolves.toMatchObject({
      status: "SAVED",
      voted: true,
      selectedTopicIds: ["topic-2"],
    });
    expect(transaction.projectVote.create).not.toHaveBeenCalled();
    expect(transaction.projectVote.deleteMany).not.toHaveBeenCalled();
  });

  it("공개된 적 없는 프로젝트에는 새 표를 받지 않는다", async () => {
    const { client } = voteClient("STUDENT", 5, 5, { targetPublishedAt: null });
    await expect(new PrismaProjectVotingRepository(client).setVote(addInput)).resolves.toMatchObject({
      status: "INVALID_CANDIDATE",
    });
  });
});

describe("PrismaProjectVotingRepository 결과 조회", () => {
  it("비공개 프로그램의 투표 용지를 제공하지 않는다", async () => {
    const value = client();
    value.projectProgram.findUnique = vi.fn().mockResolvedValue({
      id: "program-1",
      name: "캡스톤",
      isPublic: false,
      endsAt: new Date("2026-12-31T00:00:00Z"),
      votingPolicy: {
        startsAt: new Date("2026-08-01T00:00:00Z"),
        endsAt: new Date("2026-08-31T00:00:00Z"),
        voteLimit: 3,
        voteLimitScope: "PROGRAM",
        selfVotingAllowed: false,
        resultsVisibleDuringVoting: false,
        resultsVisibleAfterVoting: true,
      },
    });

    await expect(new PrismaProjectVotingRepository(value).findBallot("program-1", "voter-1", "STUDENT", new Date("2026-08-10T00:00:00Z"))).resolves.toBeNull();
    expect(value.topic.findMany).not.toHaveBeenCalled();
  });

  it("운영 종료 프로그램도 공개 상태이고 투표 기간이면 실시간 득표와 함께 투표 용지를 제공한다", async () => {
    const value = client();
    value.projectProgram.findUnique = vi.fn().mockResolvedValue({
      id: "program-1",
      name: "지난 캡스톤",
      isPublic: true,
      endsAt: new Date("2026-07-31T00:00:00Z"),
      votingPolicy: {
        startsAt: new Date("2026-08-01T00:00:00Z"),
        endsAt: new Date("2026-08-31T00:00:00Z"),
        voteLimit: 3,
        voteLimitScope: "PROGRAM",
        selfVotingAllowed: false,
        resultsVisibleDuringVoting: true,
        resultsVisibleAfterVoting: true,
      },
    });
    value.topic.findMany = vi.fn().mockResolvedValue([{
      id: "topic-1",
      title: "프로젝트",
      description: "설명",
      divisionId: null,
      division: null,
      authorId: "professor-1",
      managerId: "professor-1",
      assistants: [],
      approvalRequests: [],
      projectTeam: { memberships: [] },
    }]);
    value.projectVote.findMany = vi.fn().mockResolvedValue([]);
    value.projectVote.groupBy = vi.fn().mockResolvedValue([{ topicId: "topic-1", _count: { topicId: 4 } }]);

    const ballot = await new PrismaProjectVotingRepository(value).findBallot(
      "program-1",
      "voter-1",
      "STUDENT",
      new Date("2026-08-10T00:00:00Z"),
    );

    expect(ballot?.phase).toBe("OPEN");
    expect(ballot?.candidates[0].voteCount).toBe(4);
  });

  it("결과가 비공개인 투표 용지는 득표 집계를 조회하지 않고 후보 득표수를 null로 반환한다", async () => {
    const value = client();
    value.projectProgram.findUnique = vi.fn().mockResolvedValue({
      id: "program-1",
      name: "캡스톤",
      isPublic: true,
      votingPolicy: {
        startsAt: new Date("2026-08-01T00:00:00Z"),
        endsAt: new Date("2026-08-31T00:00:00Z"),
        voteLimit: 3,
        voteLimitScope: "PROGRAM",
        selfVotingAllowed: false,
        resultsVisibleDuringVoting: false,
        resultsVisibleAfterVoting: true,
      },
    });
    value.topic.findMany = vi.fn().mockResolvedValue([{
      id: "topic-1",
      title: "프로젝트",
      description: "설명",
      divisionId: null,
      division: null,
      authorId: "professor-1",
      managerId: "professor-1",
      assistants: [],
      approvalRequests: [],
      projectTeam: { memberships: [] },
    }]);
    value.projectVote.findMany = vi.fn().mockResolvedValue([]);

    const ballot = await new PrismaProjectVotingRepository(value).findBallot(
      "program-1",
      "voter-1",
      "STUDENT",
      new Date("2026-08-10T00:00:00Z"),
    );

    expect(ballot?.candidates[0].voteCount).toBeNull();
    expect(value.projectVote.groupBy).not.toHaveBeenCalled();
  });

  it("공개 프로그램은 교수에게도 투표 용지를 제공한다", async () => {
    const value = client();
    value.projectProgram.findUnique = vi.fn().mockResolvedValue({
      id: "program-1",
      name: "공개 프로그램",
      isPublic: true,
      votingPolicy: {
        startsAt: new Date("2026-08-01T00:00:00Z"),
        endsAt: new Date("2026-08-31T00:00:00Z"),
        voteLimit: 3,
        voteLimitScope: "PROGRAM",
        selfVotingAllowed: false,
        resultsVisibleDuringVoting: false,
        resultsVisibleAfterVoting: true,
      },
    });
    value.topic.findMany = vi.fn().mockResolvedValue([]);
    value.projectVote.findMany = vi.fn().mockResolvedValue([]);
    value.projectVote.groupBy = vi.fn().mockResolvedValue([]);

    await expect(new PrismaProjectVotingRepository(value).findBallot(
      "program-1",
      "professor-1",
      "PROFESSOR",
      new Date("2026-08-10T00:00:00Z"),
    )).resolves.toEqual(expect.objectContaining({ programId: "program-1" }));
  });

  it("투표자 이름, 이메일과 역할을 프로젝트별 결과에 연결한다", async () => {
    const value = client();
    value.projectVote.findMany = vi.fn().mockResolvedValue([
      { topicId: "topic-1", voter: { id: "voter-2", name: "이학생", email: "second@example.com", role: "PROFESSOR" } },
      { topicId: "topic-1", voter: { id: "voter-1", name: "김학생", email: "student@example.com", role: "STUDENT" } },
    ]);

    const results = await new PrismaProjectVotingRepository(value).findResults("program-1", new Date("2026-08-10T00:00:00Z"));

    expect(value.projectVote.findMany).toHaveBeenCalledWith({
      where: { programId: "program-1" },
      select: { topicId: true, voter: { select: { id: true, name: true, email: true, role: true } } },
    });
    expect(results?.results[0].teamName).toBe("알파팀");
    expect(results?.results[0].voters).toEqual([
      { id: "voter-1", name: "김학생", email: "student@example.com", role: "STUDENT" },
      { id: "voter-2", name: "이학생", email: "second@example.com", role: "PROFESSOR" },
    ]);
  });

  it("결과 목록과 총 표 수는 같은 후보 조건으로 센다", async () => {
    const value = client();
    const now = new Date("2026-08-10T00:00:00Z");

    await new PrismaProjectVotingRepository(value).findResults("program-1", now);

    const listWhere = vi.mocked(value.topic.findMany).mock.calls[0]![0]!.where;
    const countWhere = vi.mocked(value.projectVote.count).mock.calls[0]![0]!.where!;
    expect(listWhere).toEqual({ programId: "program-1", ...(countWhere.topic as object) });
    expect(listWhere).toMatchObject({ author: { isTestAccount: false } });
  });

  it("분과별 결과와 투표 진행 순서를 설정된 분과 순서대로 반환한다", async () => {
    const value = client([
      { id: "topic-1", title: "가나다", description: "", projectTeam: { name: "가팀" }, divisionId: "division-2", division: { name: "융합", position: 1 }, _count: { votes: 3 } },
      { id: "topic-2", title: "라마바사", description: "", projectTeam: { name: "나팀" }, divisionId: "division-1", division: { name: "창업", position: 0 }, _count: { votes: 1 } },
      { id: "topic-3", title: "사아", description: "", projectTeam: null, divisionId: null, division: null, _count: { votes: 9 } },
    ]);
    value.projectProgram.findUnique = vi.fn().mockResolvedValue({
      id: "program-1",
      name: "캡스톤",
      votingPolicy: {
        startsAt: new Date("2026-08-01T00:00:00Z"),
        endsAt: new Date("2026-08-31T00:00:00Z"),
        voteLimit: 3,
        voteLimitScope: "DIVISION",
        selfVotingAllowed: false,
        resultsVisibleDuringVoting: false,
        resultsVisibleAfterVoting: true,
      },
    });

    const results = await new PrismaProjectVotingRepository(value).findResults("program-1", new Date("2026-08-10T00:00:00Z"));

    expect(results?.results.map(({ topicId }) => topicId)).toEqual(["topic-2", "topic-1", "topic-3"]);
  });

  it("공개 허용 시 투표자 정보를 조회하지 않고 집계와 순위만 반환한다", async () => {
    const value = client([
      { id: "topic-1", title: "가나다", description: "노출 금지 설명", projectTeam: { name: "가팀" }, divisionId: null, division: null, _count: { votes: 3 } },
      { id: "topic-2", title: "라마바사", description: "노출 금지 설명", projectTeam: null, divisionId: null, division: null, _count: { votes: 1 } },
    ]);
    value.projectProgram.findUnique = vi.fn().mockResolvedValue({
      id: "program-1",
      name: "캡스톤",
      isPublic: true,
      votingPolicy: {
        startsAt: new Date("2026-08-01T00:00:00Z"),
        endsAt: new Date("2026-08-31T00:00:00Z"),
        voteLimit: 3,
        voteLimitScope: "PROGRAM",
        selfVotingAllowed: false,
        resultsVisibleDuringVoting: true,
        resultsVisibleAfterVoting: true,
      },
    });
    value.projectVote.count = vi.fn().mockResolvedValue(4);

    const results = await new PrismaProjectVotingRepository(value).findPublicResults(
      "program-1",
      { id: "student-1", role: "STUDENT" },
      new Date("2026-08-10T00:00:00Z"),
    );

    expect(results).toEqual({
      programId: "program-1",
      programName: "캡스톤",
      phase: "OPEN",
      voteLimitScope: "PROGRAM",
      totalVotes: 4,
      results: [
        { topicId: "topic-1", title: "가나다", teamName: "가팀", divisionId: null, divisionName: null, divisionPosition: null, voteCount: 3, rank: 1 },
        { topicId: "topic-2", title: "라마바사", teamName: null, divisionId: null, divisionName: null, divisionPosition: null, voteCount: 1, rank: 2 },
      ],
    });
    expect(value.projectVote.findMany).not.toHaveBeenCalled();
    expect(value.projectVote.groupBy).not.toHaveBeenCalled();
  });

  it("프로그램 또는 결과가 비공개면 집계를 조회하지 않는다", async () => {
    const value = client();
    value.projectProgram.findUnique = vi.fn().mockResolvedValue({
      id: "program-1",
      name: "캡스톤",
      isPublic: false,
      votingPolicy: {
        startsAt: new Date("2026-08-01T00:00:00Z"),
        endsAt: new Date("2026-08-31T00:00:00Z"),
        voteLimit: 3,
        voteLimitScope: "PROGRAM",
        selfVotingAllowed: false,
        resultsVisibleDuringVoting: false,
        resultsVisibleAfterVoting: true,
      },
    });
    const repository = new PrismaProjectVotingRepository(value);

    await expect(repository.findPublicResults("program-1", { id: "student-1", role: "STUDENT" }, new Date("2026-08-10T00:00:00Z"))).resolves.toBeNull();
    await expect(repository.findPublicResults("program-1", { id: "prof-1", role: "PROFESSOR" }, new Date("2026-09-01T00:00:00Z"))).resolves.toBeNull();
    expect(value.topic.findMany).not.toHaveBeenCalled();
    expect(value.projectVote.count).not.toHaveBeenCalled();
  });
});
