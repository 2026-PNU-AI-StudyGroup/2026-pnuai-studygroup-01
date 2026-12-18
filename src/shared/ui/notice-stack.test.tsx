import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NoticeStack } from "@/shared/ui/notice-stack";

const items = [{ id: "a", storageKey: "test:notice-a", title: "점검 안내" }];

describe("NoticeStack", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.sessionStorage.clear();
    window.localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it("같은 접속 안에서는 다른 화면으로 옮겨도 다시 뜨지 않는다", () => {
    const first = render(<NoticeStack items={items} placement="center" />);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText("점검 안내")).toBeInTheDocument();
    first.unmount();

    render(<NoticeStack items={items} placement="center" />);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText("점검 안내")).not.toBeInTheDocument();
  });
});
