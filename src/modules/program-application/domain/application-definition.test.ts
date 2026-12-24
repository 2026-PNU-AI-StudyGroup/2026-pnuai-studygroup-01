import { describe, expect, it } from "vitest";

import { APPLICATION_PRESETS } from "@/modules/program-application/domain/application-presets";
import {
  isAnswerField,
  mergeAnswers,
  parseApplicationDefinition,
  splitSections,
  pruneAnswers,
  renderProgramName,
  validateAnswers,
  validateDefinition,
  withProgramName,
  type ApplicationField,
} from "@/modules/program-application/domain/application-definition";

const field = (over: Partial<ApplicationField>): ApplicationField => ({
  id: "f1", label: "아이템명", type: "SHORT_TEXT", scope: "TEAM", required: true, ...over,
});

describe("validateAnswers", () => {
  it("최종 제출만 필수를 본다", () => {
    expect(validateAnswers([field({})], "TEAM", {}, { final: true })).toEqual(["필수 항목을 입력해 주세요: 아이템명"]);
    expect(validateAnswers([field({})], "TEAM", {}, { final: false })).toEqual([]);
  });

  it("긴 글 글자 수, 고르기 보기, 날짜 형식을 본다", () => {
    const long = field({ id: "l", label: "요약", type: "LONG_TEXT", maxLength: 1000 });
    expect(validateAnswers([long], "TEAM", { l: "가".repeat(1001) }, { final: false })).toHaveLength(1);
    expect(validateAnswers([long], "TEAM", { l: "가".repeat(1000) }, { final: false })).toEqual([]);

    const single = field({ id: "s", label: "창업 여부", type: "SINGLE_CHOICE", options: ["미창업", "창업"] });
    expect(validateAnswers([single], "TEAM", { s: "모름" }, { final: false })).toHaveLength(1);
    expect(validateAnswers([{ ...single, allowOther: true }], "TEAM", { s: "기타:휴학 중 창업" }, { final: false })).toEqual([]);

    const multi = field({ id: "m", label: "서비스 형태", type: "MULTI_CHOICE", options: ["웹", "모바일 앱"] });
    expect(validateAnswers([multi], "TEAM", { m: [] }, { final: true })).toHaveLength(1);
    expect(validateAnswers([multi], "TEAM", { m: ["웹"] }, { final: true })).toEqual([]);

    const date = field({ id: "d", label: "창업 예정일", type: "DATE", required: false });
    expect(validateAnswers([date], "TEAM", { d: "2026-13-01" }, { final: false })).toHaveLength(1);
    expect(validateAnswers([date], "TEAM", { d: "2027-03-01" }, { final: false })).toEqual([]);
  });

  it("고른 범위의 항목만 본다", () => {
    const person = field({ id: "p", label: "창업 여부", scope: "PERSON" });
    expect(validateAnswers([person], "TEAM", {}, { final: true })).toEqual([]);
    expect(validateAnswers([person], "PERSON", {}, { final: true })).toHaveLength(1);
  });
});

describe("양식 정의", () => {
  it("지운 항목의 답은 버린다", () => {
    expect(pruneAnswers([field({})], { f1: "앱", gone: "x" })).toEqual({ f1: "앱" });
  });

  it("id 중복과 보기 없는 고르기를 잡는다", () => {
    const errors = validateDefinition({
      fields: [field({}), field({ label: "다른 것" }), field({ id: "c", label: "고르기", type: "SINGLE_CHOICE", options: [] })],
      consents: [],
    });
    expect(errors.length).toBeGreaterThanOrEqual(2);
  });

  it("DB 값이 깨져 있으면 버리고 읽는다", () => {
    expect(parseApplicationDefinition({ fields: [{ id: 1 }], consents: "x" })).toEqual({ fields: [], consents: [] });
    expect(parseApplicationDefinition(null)).toEqual({ fields: [], consents: [] });
  });

  it("프로그램명 자리를 채운다", () => {
    expect(renderProgramName("「{프로그램명}」에 신청", "AI 창업캠프")).toBe("「AI 창업캠프」에 신청");
  });
});

describe("기본 묶음", () => {
  it("창업캠프는 첨부 양식 항목과 필수 동의 셋", () => {
    const startup = APPLICATION_PRESETS.find(({ key }) => key === "startup")!.definition;
    expect(startup.fields.map(({ label, scope }) => [label, scope])).toEqual([
      ["생년월일", "PERSON"],
      ["창업 여부", "PERSON"],
      ["창업 희망 업종", "PERSON"],
      ["창업 예정일", "PERSON"],
      ["아이템명", "TEAM"],
      ["서비스 형태", "TEAM"],
      ["창업 아이디어 요약", "TEAM"],
      ["창업 관련 참여 프로그램", "PERSON"],
    ]);
    expect(startup.consents).toHaveLength(3);
    expect(startup.consents.every(({ required }) => required)).toBe(true);
    expect(validateDefinition(startup)).toEqual([]);
  });

  it("해커톤 묶음도 정의가 바르다", () => {
    const hackathon = APPLICATION_PRESETS.find(({ key }) => key === "hackathon")!.definition;
    expect(validateDefinition(hackathon)).toEqual([]);
    expect(hackathon.consents).toHaveLength(2);
  });
});

describe("구글 폼 블록", () => {
  it("드롭다운, 섹션, 제목 및 설명, 이미지를 읽고 그림 번호와 머리 정보를 지킨다", () => {
    const def = parseApplicationDefinition({
      title: "참가 신청서", description: "안내", confirmationMessage: "접수되었습니다.", recipient: "원장 귀중",
      fields: [
        { id: "s1", label: "신청 내용", type: "SECTION", scope: "TEAM", required: false },
        { id: "d", label: "트랙", type: "DROPDOWN", scope: "TEAM", required: true, options: ["A", "B"], imageId: "img-1" },
        { id: "t", label: "안내", type: "TEXT", scope: "TEAM", required: false, help: "설명" },
        { id: "i", label: "[별표1]", type: "IMAGE", scope: "TEAM", required: false, imageId: "img-2" },
      ],
      consents: [],
    });
    expect(def.fields.map(({ type }) => type)).toEqual(["SECTION", "DROPDOWN", "TEXT", "IMAGE"]);
    expect(def.fields[1].imageId).toBe("img-1");
    expect(def).toMatchObject({ title: "참가 신청서", description: "안내", confirmationMessage: "접수되었습니다.", recipient: "원장 귀중" });
  });

  it("답이 없는 블록은 검증에서 빠지고 드롭다운은 옵션만 받는다", () => {
    const fields = parseApplicationDefinition({ fields: [
      { id: "t", label: "안내", type: "TEXT", scope: "TEAM", required: true },
      { id: "d", label: "트랙", type: "DROPDOWN", scope: "TEAM", required: true, options: ["A", "B"] },
    ] }).fields;
    expect(isAnswerField(fields[0])).toBe(false);
    expect(validateAnswers(fields, "TEAM", { d: "A" }, { final: true })).toEqual([]);
    expect(validateAnswers(fields, "TEAM", { d: "C" }, { final: true })).toHaveLength(1);
  });

  it("섹션으로 나눈다. 첫 섹션 앞 블록은 이름 없는 첫 섹션에 든다", () => {
    const fields = parseApplicationDefinition({ fields: [
      { id: "a", label: "아이템명", type: "SHORT_TEXT", scope: "TEAM", required: true },
      { id: "s2", label: "추가 정보", type: "SECTION", scope: "TEAM", required: false },
      { id: "b", label: "역할", type: "SHORT_TEXT", scope: "PERSON", required: false },
    ] }).fields;
    const sections = splitSections(fields);
    expect(sections.map(({ section, items }) => [section?.label ?? null, items.map(({ id }) => id)])).toEqual([[null, ["a"]], ["추가 정보", ["b"]]]);
  });

  it("섹션별 저장은 그 섹션 질문만 덮어쓴다", () => {
    expect(mergeAnswers({ a: "1", b: "2" }, { b: "3" }, ["b"])).toEqual({ a: "1", b: "3" });
    expect(mergeAnswers({ a: "1", b: "2" }, {}, ["b"])).toEqual({ a: "1" });
  });
});

describe("withProgramName", () => {
  it("제목, 설명, 질문, 동의, 확인 메시지의 {프로그램명}을 바꾸고 옵션(답으로 저장되는 값)은 그대로 둔다. 바꾸는 대상: 현재 프로그램 이름으로 바꾼다", () => {
    const def = withProgramName({
      title: "{프로그램명} 신청", description: "「{프로그램명}」 안내", confirmationMessage: "{프로그램명} 접수 완료",
      fields: [{ id: "a", label: "{프로그램명} 참가 동기", type: "SINGLE_CHOICE", scope: "TEAM", required: true, help: "{프로그램명} 관련", options: ["{프로그램명} 처음"] }],
      consents: [{ id: "c", title: "{프로그램명} 동의", body: "「{프로그램명}」에 신청", required: true }],
    }, "AI 창업캠프");
    expect(def.title).toBe("AI 창업캠프 신청");
    expect(def.description).toBe("「AI 창업캠프」 안내");
    expect(def.confirmationMessage).toBe("AI 창업캠프 접수 완료");
    expect(def.fields[0]).toMatchObject({ label: "AI 창업캠프 참가 동기", help: "AI 창업캠프 관련", options: ["{프로그램명} 처음"] });
    expect(def.consents[0]).toMatchObject({ title: "AI 창업캠프 동의", body: "「AI 창업캠프」에 신청" });
  });
});

describe("hasQuestions", () => {
  it("섹션·제목 및 설명·이미지만 있으면 질문이 없다", async () => {
    const { hasQuestions } = await import("@/modules/program-application/domain/application-definition");
    expect(hasQuestions([])).toBe(false);
    expect(hasQuestions([{ id: "s", label: "안내", type: "TEXT", scope: "TEAM", required: false }])).toBe(false);
    expect(hasQuestions([{ id: "q", label: "이름", type: "SHORT_TEXT", scope: "TEAM", required: true }])).toBe(true);
    expect(hasQuestions("x")).toBe(false);
  });
});
