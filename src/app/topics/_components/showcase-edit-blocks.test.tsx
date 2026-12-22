import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProjectArtifactSection } from "@/app/_components/project-showcase-sections";
import { EmptySlot, ShowcaseViewSwitch } from "@/app/topics/_components/showcase-edit-blocks";

const topicId = "50000000-0000-4000-8000-000000000001";

describe("ShowcaseViewSwitch", () => {
  it("방문자 화면에서 편집은 같은 주소에 edit=1 을 붙인다", () => {
    render(<ShowcaseViewSwitch topicId={topicId} mode="visitor" firstUpload={false} />);
    expect(screen.getByRole("link", { name: "편집" })).toHaveAttribute("href", `/topics/${topicId}?view=public&edit=1`);
  });

  it("아무것도 안 올린 팀의 편집은 처음 올리기로 간다", () => {
    render(<ShowcaseViewSwitch topicId={topicId} mode="visitor" firstUpload />);
    expect(screen.getByRole("link", { name: "편집" })).toHaveAttribute("href", `/projects/${topicId}/artifacts`);
  });

  it("편집 중에는 방문자 화면으로 돌아가는 링크가 있다", () => {
    render(<ShowcaseViewSwitch topicId={topicId} mode="edit" firstUpload={false} />);
    expect(screen.getByRole("link", { name: "방문자 화면" })).toHaveAttribute("href", `/topics/${topicId}?view=public`);
  });
});

describe("편집 모드의 자료 목록", () => {
  const artifacts = [{ id: "a1", type: "POSTER" as const, title: "발표 자료", fileId: "f1", externalUrl: null }];

  it("줄마다 수정 자리를 붙이고 목록 끝에 추가 자리를 둔다", () => {
    render(
      <ProjectArtifactSection
        artifacts={artifacts}
        embeddedIds={new Set()}
        galleryIds={new Set()}
        renderRowAction={(id) => <button type="button">{`수정 ${id}`}</button>}
        footer={<button type="button">자료 추가</button>}
      />,
    );
    expect(screen.getByRole("button", { name: "수정 a1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "자료 추가" })).toBeInTheDocument();
  });

  it("방문자 화면에서는 수정 자리가 없다", () => {
    render(<ProjectArtifactSection artifacts={artifacts} embeddedIds={new Set()} galleryIds={new Set()} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("비어 있어도 추가 자리가 있으면 카드를 접지 않는다", () => {
    render(<ProjectArtifactSection artifacts={[]} embeddedIds={new Set()} galleryIds={new Set()} repositoryShownAbove footer={<button type="button">자료 추가</button>} />);
    expect(screen.getByRole("button", { name: "자료 추가" })).toBeInTheDocument();
  });
});

describe("EmptySlot", () => {
  it("비어 있음 표시와 안의 내용을 그린다", () => {
    render(<EmptySlot>소개 글</EmptySlot>);
    expect(screen.getByText("비어 있음")).toBeInTheDocument();
    expect(screen.getByText("소개 글")).toBeInTheDocument();
  });
});
