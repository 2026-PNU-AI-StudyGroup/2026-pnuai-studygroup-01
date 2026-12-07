import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { matchTasks, menuForPage, parseQuickReferenceTasks, rank } from "@/modules/help-assistant/domain/help-usage";

const tasks = parseQuickReferenceTasks(readFileSync("docs/quick-reference.md", "utf8"));

describe("help usage", () => {
  it("빠른 참조 표를 역할별 할 일로 읽는다", () => {
    expect(tasks.find((task) => task.task === "보고서 제출")?.role).toBe("STUDENT");
    expect(tasks.find((task) => task.task === "프로젝트 삭제")?.role).toBe("ADMIN");
    expect(tasks.some((task) => task.task === "할 일")).toBe(false);
  });

  it("답에 옮겨진 버튼 순서로 기능을 찾는다", () => {
    expect(matchTasks("내 프로젝트 > (프로젝트) > 보고서 > 보고서 제출 > (파일) > 새 버전 제출", "STUDENT", tasks)).toEqual(["보고서 제출"]);
    expect(matchTasks("내 프로젝트 > (프로젝트) > 보고서 > 보고서 제출", "STUDENT", tasks)).toEqual(["보고서 제출"]);
    expect(matchTasks("프로젝트 현황 > (프로그램) > 진행 현황 > 프로젝트 삭제 > (삭제 사유, 프로젝트명) > 프로젝트 영구 삭제", "ADMIN", tasks)).toEqual(["프로젝트 삭제"]);
    expect(matchTasks("내 프로젝트 > (프로젝트) > 결과물 > README 다시 불러오기 > 가져오기 > (소개 글, 갤러리, 대표 이미지 고르기) > 저장", "STUDENT", tasks)).toEqual(["README 다시 가져오기"]);
    expect(matchTasks("빠른 참조에 없는 내용이라 관리자에게 문의해 주세요", "STUDENT", tasks)).toEqual([]);
  });

  it("화면 주소를 메뉴로 묶는다", () => {
    expect(menuForPage("/topics", "ADMIN")).toBe("프로젝트 현황");
    expect(menuForPage("/projects/abc/reports", "STUDENT")).toBe("프로젝트 안쪽 화면");
    expect(menuForPage(null, "STUDENT")).toBe("기타");
  });

  it("많은 순으로 센다", () => {
    expect(rank(["a", "b", "a"])).toEqual([{ name: "a", count: 2 }, { name: "b", count: 1 }]);
  });
});
