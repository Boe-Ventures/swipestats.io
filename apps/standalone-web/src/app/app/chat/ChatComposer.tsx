"use client";
import { ArrowRight, ArrowUp, Sparkles, Square } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
export function UpgradeNotice() {
  return (
    <div className="bg-muted/30 rounded-2xl border p-4 text-sm">
      <p className="font-medium">Your next insight starts here.</p>
      <p className="text-muted-foreground mt-1 text-xs leading-5">
        Ask SwipeStats is included with Plus and Elite.
      </p>
      <Link
        href="/app/account"
        className="mt-3 inline-flex items-center gap-2 text-xs font-semibold text-rose-600"
      >
        Explore your plan <ArrowRight className="size-3.5" />
      </Link>
    </div>
  );
}
export function FooterNote() {
  return (
    <p className="text-muted-foreground mt-3 text-center text-[10px] leading-4">
      AI can make mistakes. Check the linked data. Your chats are saved to your
      account.
    </p>
  );
}

export function Composer({
  onSend,
  busy,
  disabled = false,
  onStop,
  compact = false,
  draft,
}: {
  onSend: (text: string) => void;
  busy: boolean;
  disabled?: boolean;
  onStop?: () => void;
  compact?: boolean;
  draft?: { id: string; text: string };
}) {
  const [value, setValue] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!draft) return;
    setValue(draft.text);
    input.current?.focus();
  }, [draft]);
  useEffect(() => {
    if (!input.current) return;
    input.current.style.height = "auto";
    input.current.style.height = `${Math.min(input.current.scrollHeight, 160)}px`;
  }, [value]);
  function submit() {
    if (!value.trim() || busy || disabled) return;
    onSend(value.trim());
    setValue("");
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="bg-card rounded-[22px] border p-3 shadow-[0_4px_24px_-12px_rgba(0,0,0,0.18)] transition-shadow focus-within:border-rose-300 focus-within:ring-2 focus-within:ring-rose-100 dark:focus-within:ring-rose-950"
      onClick={(event) => {
        if (
          !(event.target instanceof Element) ||
          !event.target.closest("button,a")
        )
          input.current?.focus();
      }}
    >
      <textarea
        ref={input}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        maxLength={8000}
        rows={2}
        aria-label="Message SwipeStats"
        placeholder="Ask anything about your dating data..."
        disabled={disabled}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            if (!event.repeat) submit();
          }
        }}
        className="placeholder:text-muted-foreground/70 block max-h-40 min-h-14 w-full resize-none bg-transparent px-2 pt-1.5 text-[13px] leading-6 outline-none disabled:opacity-50"
      />
      <div className="mt-2 flex items-center justify-between px-1">
        <span className="bg-muted/70 text-muted-foreground flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px]">
          <Sparkles className="size-3 text-rose-500" /> SwipeStats AI
        </span>
        <div className="flex items-center gap-3">
          {!compact && (
            <span className="text-muted-foreground/70 hidden text-[10px] sm:block">
              {busy ? "You can draft your next question" : "Enter to send"}
            </span>
          )}
          {busy && onStop ? (
            <button
              type="button"
              aria-label="Stop generating"
              onClick={onStop}
              className="bg-foreground text-background grid size-9 place-items-center rounded-full"
            >
              <Square className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send message"
              disabled={!value.trim() || disabled || busy}
              className="disabled:bg-muted disabled:text-muted-foreground grid size-9 place-items-center rounded-full bg-rose-600 text-white transition-colors hover:bg-rose-700"
            >
              <ArrowUp className="size-4" />
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
