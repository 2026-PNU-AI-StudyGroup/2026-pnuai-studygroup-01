"use client";

import { useEffect, useRef, useState } from "react";

import { UiText } from "@/shared/i18n/i18n-provider";
import { UiButton } from "@/shared/i18n/localized-elements";

const HEIGHT = 160;

/**
 * 손가락이나 마우스로 그리는 서명 칸. 그린 그림은 PNG data URL 로 숨은 입력에 담겨 폼과 함께 간다.
 * 새 라이브러리 없이 canvas 와 pointer 이벤트만 쓴다.
 */
export function SignaturePad({ name, label, onChange }: { name: string; label: string; onChange?: (hasInk: boolean) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [value, setValue] = useState("");

  // 화면 폭에 맞추고 고해상도 화면에서도 선이 흐리지 않게 실제 픽셀 크기를 키운다.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ratio = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 480;
    canvas.width = width * ratio;
    canvas.height = HEIGHT * ratio;
    const context = canvas.getContext("2d");
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);
  }, []);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const stroke = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineWidth = 2.4;
    context.strokeStyle = "#111827";
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  };

  const finish = () => {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    const next = canvasRef.current?.toDataURL("image/png") ?? "";
    setValue(next);
    onChange?.(Boolean(next));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    canvas?.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    setValue("");
    onChange?.(false);
  };

  return (
    <div className="grid gap-2">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        className="h-40 w-full touch-none rounded-[var(--radius-control)] border border-[var(--line-strong)] bg-white"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          drawing.current = true;
          last.current = point(event);
        }}
        onPointerMove={(event) => {
          if (!drawing.current || !last.current) return;
          const next = point(event);
          stroke(last.current, next);
          last.current = next;
        }}
        onPointerUp={finish}
        onPointerLeave={finish}
        onPointerCancel={finish}
      />
      <input type="hidden" name={name} value={value} />
      <div className="flex items-center justify-between gap-3 text-[0.8125rem] text-[var(--muted)]">
        <span><UiText>{"손가락이나 마우스로 서명해 주세요"}</UiText></span>
        <UiButton type="button" className="button-quiet button-compact min-h-8 px-3" onClick={clear}>
          <UiText>{"다시 그리기"}</UiText>
        </UiButton>
      </div>
    </div>
  );
}
