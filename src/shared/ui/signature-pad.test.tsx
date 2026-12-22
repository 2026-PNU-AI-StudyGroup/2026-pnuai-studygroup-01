import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SignaturePad } from "@/shared/ui/signature-pad";

describe("SignaturePad", () => {
  beforeEach(() => {
    const context = { beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), clearRect: vi.fn(), setTransform: vi.fn(), lineCap: "", lineJoin: "", lineWidth: 0, strokeStyle: "" };
    HTMLCanvasElement.prototype.getContext = vi.fn(() => context) as unknown as HTMLCanvasElement["getContext"];
    HTMLCanvasElement.prototype.toDataURL = vi.fn(() => "data:image/png;base64,AAAA");
    HTMLCanvasElement.prototype.setPointerCapture = vi.fn();
  });

  it("그리면 서명 값이 차고, 다시 그리기로 비운다", () => {
    const onChange = vi.fn();
    const { container } = render(<SignaturePad name="signature" label="서명" onChange={onChange} />);
    const hidden = container.querySelector<HTMLInputElement>('input[name="signature"]')!;
    expect(hidden.value).toBe("");

    const canvas = screen.getByRole("img", { name: "서명" });
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 40, clientY: 30, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(hidden.value).toMatch(/^data:image\/png;base64,/);
    expect(onChange).toHaveBeenLastCalledWith(true);

    fireEvent.click(screen.getByRole("button", { name: "다시 그리기" }));
    expect(hidden.value).toBe("");
    expect(onChange).toHaveBeenLastCalledWith(false);
  });
});
