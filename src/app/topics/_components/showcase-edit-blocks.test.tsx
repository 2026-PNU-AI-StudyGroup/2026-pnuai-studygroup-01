import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { ProjectArtifactSection } from "@/app/_components/project-showcase-sections";
import { EditableIntro, EditableServiceLink, EmptySlot, ShowcaseViewSwitch } from "@/app/topics/_components/showcase-edit-blocks";
import type { ShowcaseEditContext } from "@/app/_lib/showcase-edit-context";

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
  const artifacts = [{ id: "a1", type: "POSTER" as const, title: "발표 자료", fileId: "f1", position: 0 }];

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

describe("진행 중과 끝난 상세가 같이 쓰는 편집 감싸개", () => {
  const context: ShowcaseEditContext = {
    teamId: "t1", topicId, firstUpload: false, serviceUrl: null, thumbnailPath: null, intro: "",
    artifacts: [], showcaseImages: [], showcaseVideo: undefined, githubUrl: undefined, githubArtifactId: undefined, renderedAt: "1",
  };

  it("편집 중이면 소개 글 연필과 빈 자리를, 아니면 글만 그린다", () => {
    const { unmount } = render(<EditableIntro context={context} editing hasText={false}><p>본문</p></EditableIntro>);
    expect(screen.getByRole("button", { name: "소개 글 고치기" })).toBeInTheDocument();
    expect(screen.getByText("비어 있음")).toBeInTheDocument();
    unmount();

    render(<EditableIntro context={context} editing={false} hasText><p>본문</p></EditableIntro>);
    expect(screen.queryByRole("button", { name: "소개 글 고치기" })).not.toBeInTheDocument();
    expect(screen.getByText("본문")).toBeInTheDocument();
  });

  it("고칠 수 없으면(컨텍스트 없음) 편집 중이어도 연필이 없다", () => {
    render(<EditableServiceLink context={null} editing button={<a href="https://example.com">서비스 바로가기</a>} />);
    expect(screen.queryByRole("button", { name: "서비스 링크 고치기" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "서비스 바로가기" })).toBeInTheDocument();
  });

  it("서비스 링크가 비어 있으면 편집 중에 추가 단추가 보인다", () => {
    render(<EditableServiceLink context={context} editing button={null} />);
    expect(screen.getByRole("button", { name: "서비스 링크 고치기" })).toHaveTextContent("서비스 링크 추가");
  });
});
