"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { helpAnswerMarkdown } from "@/modules/help-assistant/domain/help-answer-format";
import type { SiteLocale } from "@/modules/translation/domain/site-locale";
import { Textarea } from "@/shared/ui/form-system";
import { renderMarkdown } from "@/shared/ui/render-markdown";

type Message = { from: "me" | "bot"; text: string; failed?: boolean };

const QUESTION_MAX = 500;

/** 오른쪽 아래 동그라미. 누르면 빠른 참조를 근거로 답하는 도움말 채팅창이 열린다. */
export function HelpChat({ locale, userId }: { locale: SiteLocale; userId: string }) {
  const copy = locale === "ko"
    ? { open: "도움말 열기", close: "도움말 닫기", title: "도움말", hint: "어떤 버튼을 눌러야 할지 물어보세요.", example: "예: 보고서는 어디서 내나요?", placeholder: "질문을 입력하세요", send: "보내기", waiting: "답변을 만드는 중…", failed: "연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요.", note: "답이 틀릴 수 있습니다. 중요한 일은 관리자에게 확인하세요." }
    : { open: "Open help", close: "Close help", title: "Help", hint: "Ask which buttons to press.", example: "e.g. Where do I submit a report?", placeholder: "Type a question", send: "Send", waiting: "Writing an answer…", failed: "Could not connect. Please try again shortly.", note: "Answers can be wrong. Check important steps with an administrator." };
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const panelId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  // 창을 닫거나 화면을 옮겨도 대화가 남게 탭 저장소에 둔다. 탭을 닫으면 지워지고, 계정마다 따로 둔다.
  const storageKey = `help-chat:${userId}`;
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]") as Message[];
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 서버 렌더와 맞추려고 저장소는 붙은 뒤에 읽는다.
      if (Array.isArray(saved)) setMessages(saved);
    } catch {
      // 깨진 기록은 버리고 새로 시작한다.
    }
    setRestored(true);
  }, [storageKey]);

  useEffect(() => {
    if (restored) sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
  }, [messages, restored, storageKey]);

  useEffect(() => {
    if (!open) return;
    formRef.current?.querySelector("textarea")?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView({ block: "end" });
  }, [messages, pending]);

  async function ask(event?: FormEvent) {
    event?.preventDefault();
    const text = question.trim();
    if (!text || pending) return;
    setMessages((current) => [...current, { from: "me", text }]);
    setQuestion("");
    setPending(true);
    try {
      const response = await fetch("/api/help/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: text, page: window.location.pathname }) });
      const data = (await response.json().catch(() => ({}))) as { answer?: string; message?: string };
      setMessages((current) => [...current, response.ok && data.answer ? { from: "bot", text: data.answer } : { from: "bot", text: data.message ?? copy.failed, failed: true }]);
    } catch {
      setMessages((current) => [...current, { from: "bot", text: copy.failed, failed: true }]);
    } finally {
      setPending(false);
      formRef.current?.querySelector("textarea")?.focus();
    }
  }

  return (
    <>
      {open ? (
        <section id={panelId} aria-label={copy.title} className="fixed bottom-[9.5rem] right-4 z-40 flex h-[min(32rem,calc(100dvh-12rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-[var(--radius-panel)] border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow-float)] lg:bottom-24 lg:right-6">
          <header className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
            <h2 className="text-[0.9375rem] font-semibold text-[var(--ink)]">{copy.title}</h2>
            <button type="button" onClick={() => { setOpen(false); buttonRef.current?.focus(); }} aria-label={copy.close} className="grid size-8 place-items-center rounded-[var(--radius-control)] text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink)]">
              <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M5 5l10 10M15 5L5 15" /></svg>
            </button>
          </header>
          <ol ref={listRef} aria-live="polite" className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-4 py-3 text-[0.875rem] leading-relaxed">
            <li className="max-w-[85%] self-start rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-3 py-2 text-[var(--ink)]">
              {copy.hint}<br /><span className="text-[var(--muted)]">{copy.example}</span>
            </li>
            {messages.map((message, index) => (
              message.from === "bot" && !message.failed ? (
                // 버튼 순서는 번호 목록, 주의는 노란 상자. 점검표처럼 한 단계씩 읽히게 한다.
                <li key={index} className="max-w-[90%] space-y-2 self-start break-words rounded-[var(--radius-panel)] bg-[var(--surface-subtle)] px-3 py-2 text-[var(--ink)] [&_blockquote]:rounded-[var(--radius-control)] [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--warning-ink)] [&_blockquote]:bg-[var(--warning-subtle)] [&_blockquote]:px-2.5 [&_blockquote]:py-1.5 [&_blockquote]:text-[var(--warning-ink)] [&_li]:leading-6 [&_ol]:space-y-0.5 [&_ol]:pl-5 [&_p]:leading-6">
                  {renderMarkdown(helpAnswerMarkdown(message.text), { allowExternalImages: false })}
                </li>
              ) : (
                <li key={index} className={`max-w-[85%] whitespace-pre-wrap break-words rounded-[var(--radius-panel)] px-3 py-2 ${message.from === "me" ? "self-end bg-[var(--primary)] text-white" : "self-start bg-[var(--warning-subtle)] text-[var(--warning-ink)]"}`}>
                  {message.text}
                </li>
              )
            ))}
            {pending ? <li className="self-start px-1 text-[var(--muted)]">{copy.waiting}</li> : null}
          </ol>
          <form ref={formRef} onSubmit={ask} className="border-t border-[var(--line)] p-3">
            <div className="flex items-end gap-2">
              <Textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  // 한글 조합 중 Enter 는 글자 확정이라 보내지 않는다.
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) void ask(event);
                }}
                rows={2}
                maxLength={QUESTION_MAX}
                placeholder={copy.placeholder}
                aria-label={copy.placeholder}
                className="min-h-11 flex-1 resize-none text-[0.875rem]"
              />
              <button type="submit" disabled={pending || !question.trim()} className="button-primary button-compact">{copy.send}</button>
            </div>
            <p className="mt-2 text-xs text-[var(--muted)]">{copy.note}</p>
          </form>
        </section>
      ) : null}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={open ? copy.close : copy.open}
        className="fixed bottom-20 right-4 z-40 grid size-14 place-items-center rounded-full bg-[var(--primary)] text-white shadow-[var(--shadow-float)] transition-colors hover:bg-[var(--primary-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] lg:bottom-6 lg:right-6"
      >
        {open
          ? <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
          : <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v9a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 4V16h0A1.5 1.5 0 0 1 4 14.5z" /><path d="M10 8.5a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2M12 13.5h.01" /></svg>}
      </button>
    </>
  );
}
