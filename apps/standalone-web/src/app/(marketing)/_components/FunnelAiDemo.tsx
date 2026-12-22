"use client";

import { useEffect, useRef, useState } from "react";

import {
  FunnelAiFlow,
  type FunnelAiPhase,
} from "@/app/app/insights/_shared/FunnelAiFlow";

// Rounded estimates from local AI passes over the demo profile's 1,265
// threads. Each real chat either went somewhere (a plan, or a move to
// another app) or faded out. No message data goes to the client.
const chats = 560;
const furthered = 260;

type DemoProps = {
  messages: number;
  swipes: number;
  theme: "light" | "dark";
};

/** The landing page's funnel: a short fake run that reveals demo numbers. */
export function FunnelAiDemo({ messages, swipes, theme }: DemoProps) {
  const panel = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<FunnelAiPhase>("idle");

  useEffect(() => {
    if (phase !== "loading") return;
    const timer = window.setTimeout(() => setPhase("ready"), 1200);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (phase !== "ready" || !panel.current) return;
    // Leave the page alone if the visitor scrolled away during the demo.
    const bounds = panel.current.getBoundingClientRect();
    if (bounds.top < 0 || bounds.top >= window.innerHeight) return;
    panel.current.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [phase]);

  function play() {
    if (phase !== "idle") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPhase(reduce.matches ? "ready" : "loading");
  }

  return (
    <div ref={panel}>
      <FunnelAiFlow
        messages={messages}
        swipes={swipes}
        theme={theme}
        chats={chats}
        furthered={furthered}
        phase={phase}
        onPlay={play}
      />
    </div>
  );
}
