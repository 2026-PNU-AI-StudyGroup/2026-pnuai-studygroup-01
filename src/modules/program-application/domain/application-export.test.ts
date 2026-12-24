import { describe, expect, it } from "vitest";

import type { ApplicationDefinition } from "@/modules/program-application/domain/application-definition";
import { buildApplicationCsv, summarizeChoices, type ExportEntry } from "@/modules/program-application/domain/application-export";

const current: ApplicationDefinition = {
  fields: [{ id: "item", label: "아이템명", type: "SHORT_TEXT", scope: "TEAM", required: true }],
  consents: [{ id: "c1", title: "수집 동의", body: "본문", required: true }],
};
// 대표가 서명할 때는 "창업 여부" 가 있었고, 지금 양식에서는 지워졌다.
const snapshotDefinition: ApplicationDefinition = {
  fields: [...current.fields, { id: "status", label: "창업 여부", type: "SINGLE_CHOICE", scope: "PERSON", required: true, options: ["미창업", "창업"] }],
  consents: current.consents,
};
const personal = (name: string) => ({ name, department: "학과", studentNumber: "1", grade: "3", phone: "010", email: `${name}@pusan.ac.kr` });

const entries: ExportEntry[] = [
  {
    id: "e1", kind: "TEAM", status: "SUBMITTED", definition: snapshotDefinition, teamAnswers: { item: "=1+1" },
    members: [
      { role: "LEADER", personal: personal("가"), answers: { status: "미창업" }, consents: { c1: true }, signedAt: new Date("2026-12-22T01:00:00Z") },
      { role: "MEMBER", personal: personal("나"), answers: { status: "창업" }, consents: { c1: true }, signedAt: new Date("2026-12-22T02:00:00Z") },
    ],
  },
  {
    id: "e2", kind: "INDIVIDUAL", status: "DRAFT", definition: current, teamAnswers: { item: "웹" },
    members: [{ role: "LEADER", personal: personal("다"), answers: {}, consents: {}, signedAt: null }],
  },
];

describe("buildApplicationCsv", () => {
  const csv = buildApplicationCsv(entries);
  const lines = csv.replace(/^\uFEFF/, "").split("\r\n").filter(Boolean);

  it("한 줄이 한 사람이고 사본에만 있는 항목도 열로 나온다", () => {
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toContain("창업 여부");
    expect(lines[0]).toContain("수집 동의");
    expect(lines[1]).toContain("미창업");
    expect(lines[2]).toContain("창업");
  });

  it("팀 공통 답은 팀원마다 같이 적고, 수식처럼 보이는 값은 막는다", () => {
    expect(lines[1]).toContain("'=1+1");
    expect(lines[2]).toContain("'=1+1");
    expect(lines[3]).toContain("웹");
  });
});

describe("summarizeChoices", () => {
  it("제출 완료된 신청서의 객관식·체크박스·드롭다운 응답을 옵션별로 센다", () => {
    const def: ApplicationDefinition = {
      fields: [
        { id: "kind", label: "서비스 형태", type: "MULTI_CHOICE", scope: "TEAM", required: true, options: ["웹", "모바일 앱"] },
        { id: "status", label: "창업 여부", type: "SINGLE_CHOICE", scope: "PERSON", required: true, options: ["미창업", "창업"] },
      ],
      consents: [],
    };
    const person = { name: "가", department: "", studentNumber: "", grade: "", phone: "", email: "" };
    const summary = summarizeChoices([
      { id: "e1", kind: "TEAM", status: "SUBMITTED", definition: def, teamAnswers: { kind: ["웹", "모바일 앱"] }, members: [
        { role: "LEADER", personal: person, answers: { status: "미창업" }, consents: {}, signedAt: null },
        { role: "MEMBER", personal: person, answers: { status: "창업" }, consents: {}, signedAt: null },
      ] },
      { id: "e2", kind: "INDIVIDUAL", status: "DRAFT", definition: def, teamAnswers: { kind: ["웹"] }, members: [] },
    ]);
    expect(summary).toEqual([
      { label: "서비스 형태", total: 1, counts: [{ option: "웹", count: 1 }, { option: "모바일 앱", count: 1 }] },
      { label: "창업 여부", total: 2, counts: [{ option: "미창업", count: 1 }, { option: "창업", count: 1 }] },
    ]);
  });
});

describe("CSV 열 이름이 겹칠 때", () => {
  it("이름이 같은 질문 두 개를 따로 적고, 서명 시각은 한국 시간이다", () => {
    const csv = buildApplicationCsv([{
      id: "e1", kind: "INDIVIDUAL", status: "SUBMITTED",
      definition: { fields: [
        { id: "a", label: "기타 의견", type: "SHORT_TEXT", scope: "PERSON", required: false },
        { id: "b", label: "기타 의견", type: "SHORT_TEXT", scope: "PERSON", required: false },
      ], consents: [] },
      teamAnswers: {},
      members: [{ role: "LEADER", personal: { name: "가", department: "", studentNumber: "", grade: "", phone: "", email: "" }, answers: { a: "첫째", b: "둘째" }, consents: {}, signedAt: new Date("2026-12-24T03:00:00Z") }],
    }]);
    const [header, row] = csv.replace("\uFEFF", "").trim().split("\r\n");
    expect(header).toContain("기타 의견,기타 의견 (2)");
    expect(row).toContain("첫째,둘째");
    expect(row).toContain("2026-12-24 12:00:00");
  });
});
